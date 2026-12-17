import test from 'node:test';
import assert from 'node:assert/strict';
import { createPartyService } from './partyService.js';
import { handlePartyRequest } from './partyHandler.js';
import { HALFTIME_FORCE_AFTER_MS, TIPOFF_COUNTDOWN_MS, applyHalftime, applyTipoff } from './partyLogic.js';
import type { RoomState } from '../src/types/game.js';
import {
  createMemoryStorage,
  createTcpRedisStorage,
  createUpstashStorage,
  type RoomStorage,
} from './storage.js';

const backends: { name: string; make: () => Promise<RoomStorage> }[] = [
  { name: 'memory', make: async () => createMemoryStorage() },
];
if (process.env.TEST_REDIS_URL) {
  backends.push({ name: 'redis', make: () => createTcpRedisStorage(process.env.TEST_REDIS_URL!) });
}
if (process.env.TEST_UPSTASH_URL) {
  backends.push({
    name: 'upstash',
    make: () => createUpstashStorage(process.env.TEST_UPSTASH_URL!, process.env.TEST_UPSTASH_TOKEN || 'test'),
  });
}

const HOST = 'token_host_1';
const GUEST = 'token_guest_2';
const spin = (nonce: number, ids: string[], extra: Record<string, unknown> = {}) => ({
  phase: 'spun' as const,
  teamAbbr: 'BOS',
  year: 1986,
  candidateIds: ids,
  spinNonce: nonce,
  rerollsLeftA: 2,
  rerollsLeftB: 2,
  ...extra,
});

for (const backend of backends) {
  test(`[${backend.name}] full party flow: create → join → draft → lineup → series`, async () => {
    const svc = createPartyService(await backend.make());

    const created = await svc.createRoom({
      hostToken: HOST,
      hostName: 'Dimash',
      draftMode: 'spin',
      includeHistoric: true,
      selectedYears: [2016, 2025],
      seriesMode: 'bo7',
    });
    assert.ok(created.room);
    const code = created.room.id;
    assert.equal(code.length, 6);
    assert.equal(created.room.rev, 1);
    assert.equal(created.room.status, 'lobby');

    const startPayload = {
      draftMode: 'spin' as const,
      includeHistoric: true,
      selectedYears: [2016, 2025],
      seriesMode: 'bo7' as const,
      poolIds: [],
      draftOrder: ['A', 'B'] as ('A' | 'B')[],
    };
    assert.equal((await svc.startDraft(code, HOST, startPayload)).status, 400, 'cannot start alone');

    // lower-case code works too
    const joined = await svc.joinRoom(code.toLowerCase(), GUEST, 'Alex');
    assert.equal(joined.room?.guestName, 'Alex');
    assert.equal(joined.room?.rev, 2);

    // re-join (refresh) is a no-op, third player is rejected
    assert.equal((await svc.joinRoom(code, GUEST, 'Alex')).room?.rev, 2);
    assert.equal((await svc.joinRoom(code, 'token_intruder_3', 'X')).status, 409);
    assert.equal((await svc.startDraft(code, GUEST, startPayload)).status, 403, 'guest cannot start');

    assert.equal((await svc.startDraft(code, HOST, startPayload)).room?.status, 'drafting');

    assert.equal((await svc.spinReels(code, GUEST, spin(1, ['bird_86']))).status, 403, 'wrong turn');
    assert.equal((await svc.pickPlayer(code, HOST, 'bird_86')).status, 400, 'must spin first');
    assert.equal((await svc.spinReels(code, HOST, spin(5, ['bird_86']))).status, 409, 'stale nonce');

    const s1 = await svc.spinReels(code, HOST, spin(1, ['bird_86', 'mchale_86']));
    assert.equal(s1.room?.spinState.teamAbbr, 'BOS');
    // re-spin consumes a reroll even if the client lies about it
    const s2 = await svc.spinReels(code, HOST, spin(2, ['bird_86', 'mchale_86'], { rerollsLeftA: 2 }));
    assert.equal(s2.room?.spinState.rerollsLeftA, 1);

    assert.equal((await svc.pickPlayer(code, HOST, 'not_on_roster')).status, 400);
    const p1 = await svc.pickPlayer(code, HOST, 'bird_86');
    assert.deepEqual(p1.room?.teamARoster, ['bird_86']);

    await svc.spinReels(code, GUEST, spin(3, ['magic_87'], { teamAbbr: 'LAL' }));
    const p2 = await svc.pickPlayer(code, GUEST, 'magic_87');
    assert.equal(p2.room?.status, 'lineup');

    // Both lock lineups AT THE SAME TIME — neither lock may be lost.
    const [lockA, lockB] = await Promise.all([
      svc.lockLineup(code, HOST, {
        starters: ['bird_86'],
        bench: [],
        minutes: { bird_86: 240 },
        locked: true,
        plan: { defense: 'pressure', pace: 'warp' },
        halftimePlan: { pace: 'run' },
      }),
      svc.lockLineup(code, GUEST, { starters: ['magic_87'], bench: [], minutes: { magic_87: 240 }, locked: true }),
    ]);
    // The game plan is kept (cleaned up); a halftime change can't sneak in with the lineup.
    const planned = (await svc.getRoom(code)).room!.teamALineup;
    assert.deepEqual(planned.plan, { pace: 'balanced', offense: 'balanced', defense: 'pressure', doubleStar: false });
    assert.equal(planned.halftimePlan, undefined);
    assert.ok(lockA.room && lockB.room);
    // Ready check: both locked starts the tip-off countdown; nothing starts early.
    const counting = (await svc.getRoom(code)).room!;
    assert.equal(counting.status, 'lineup');
    assert.ok(counting.tipoffAt && counting.tipoffAt > Date.now());
    assert.equal((await svc.tipoff(code, HOST)).room?.status, 'lineup');
    // Unticking during the countdown cancels it; ticking again restarts it.
    const unlocked = (await svc.lockLineup(code, GUEST, { starters: ['magic_87'], bench: [], minutes: { magic_87: 240 }, locked: false })).room!;
    assert.equal(unlocked.tipoffAt, null);
    await svc.lockLineup(code, GUEST, { starters: ['magic_87'], bench: [], minutes: { magic_87: 240 }, locked: true });
    const realNow = Date.now;
    Date.now = () => realNow() + TIPOFF_COUNTDOWN_MS + 100;
    try {
      const [t1, t2] = await Promise.all([svc.tipoff(code, GUEST), svc.tipoff(code, HOST)]);
      assert.ok(t1.room && t2.room);
    } finally {
      Date.now = realNow;
    }
    assert.equal((await svc.tipoff(code, 'stranger')).status, 403);
    const afterLock = (await svc.getRoom(code)).room!;
    assert.equal(afterLock.status, 'simulating');
    assert.equal(afterLock.tipoffAt, null);
    assert.ok(afterLock.teamALineup.locked && afterLock.teamBLineup.locked);
    assert.ok(afterLock.simSeed >= 100_000);

    // Halftime: each side sends its second-half plan once; play resumes when both are in,
    // or when one has waited long enough and restarts it alone.
    const ht1 = (await svc.halftime(code, HOST, { pace: 'run', offense: 'bogus' }, 1)).room!;
    assert.equal(ht1.halftime?.done, false);
    assert.ok(ht1.halftime?.A);
    assert.deepEqual(ht1.teamALineup.halftimePlan, { pace: 'run', offense: 'balanced', defense: 'balanced', doubleStar: false });
    assert.equal((await svc.halftime(code, HOST, { pace: 'grind' }, 1)).room!.teamALineup.halftimePlan?.pace, 'run', 'one halftime plan per side');
    assert.equal((await svc.halftime(code, HOST, null, 1, true)).room!.halftime?.done, false, 'too early to restart alone');
    assert.equal((await svc.halftime(code, GUEST, {}, 2)).room!.halftime?.B ?? null, null, 'a stale game number is ignored');
    assert.equal((await svc.halftime(code, 'stranger', {}, 1)).status, 403);
    {
      const realNow2 = Date.now;
      Date.now = () => realNow2() + HALFTIME_FORCE_AFTER_MS + 100;
      try {
        assert.equal((await svc.halftime(code, GUEST, null, 1, true)).room!.halftime?.done, false, 'only a ready player may restart');
        assert.equal((await svc.halftime(code, HOST, null, 1, true)).room!.halftime?.done, true);
      } finally {
        Date.now = realNow2;
      }
    }
    const lateGuest = (await svc.halftime(code, GUEST, { defense: 'paint' }, 1)).room!;
    assert.equal(lateGuest.teamBLineup.halftimePlan, undefined, 'too late once play resumed');

    assert.equal(afterLock.simSpeed, 1);
    assert.equal(afterLock.simPaused, false);
    // Either player can change shared SimCast playback
    assert.equal((await svc.simControl(code, GUEST, { simSpeed: 16 })).room?.simSpeed, 16);
    const paused = (await svc.simControl(code, HOST, { simPaused: true })).room!;
    assert.equal(paused.simPaused, true);
    assert.equal(paused.simSpeed, 16);
    const jumped = (await svc.simControl(code, GUEST, { simJumpFinal: true })).room!;
    assert.equal(jumped.simJumpFinal, true);
    assert.equal(jumped.simPaused, false, 'jump-to-final unpauses');
    assert.equal((await svc.simControl(code, 'stranger', { simPaused: true })).status, 403);

    // Ready check for the next game: one ready player moves nobody on, and can take it back.
    const oneReady = (await svc.nextSeriesGame(code, HOST, 1, 'A')).room!;
    assert.equal(oneReady.status, 'simulating');
    assert.deepEqual(oneReady.nextReady, { A: true, B: false });
    assert.deepEqual((await svc.nextSeriesGame(code, HOST, 1, 'A', false)).room!.nextReady, { A: false, B: false });
    // Both press Ready at the same moment — the next game starts once, one win counted.
    const [g2a, g2b] = await Promise.all([
      svc.nextSeriesGame(code, HOST, 1, 'A'),
      svc.nextSeriesGame(code, GUEST, 1, 'A'),
    ]);
    assert.ok(g2a.room && g2b.room);
    const afterNext = (await svc.getRoom(code)).room!;
    assert.equal(afterNext.teamAWins, 1);
    assert.equal(afterNext.gameNumber, 2);
    assert.equal(afterNext.status, 'lineup');
    assert.equal(afterNext.nextReady, null);
    assert.equal(afterNext.simSpeed, 1, 'playback resets for the next game');
    assert.equal(afterNext.simJumpFinal, false);

    // Polling: unchanged rev → 204, changed → room
    const rev = afterNext.rev!;
    const same = await handlePartyRequest({ method: 'GET', segments: [code], body: null, query: { since: String(rev) } }, svc);
    assert.equal(same.status, 204);
    const older = await handlePartyRequest({ method: 'GET', segments: [code], body: null, query: { since: String(rev - 1) } }, svc);
    assert.equal(older.status, 200);

    // Leaving ends the party; nobody else can join afterwards
    assert.equal((await svc.finishRoom(code, 'stranger')).status, 403);
    assert.equal((await svc.finishRoom(code, GUEST)).room?.status, 'finished');
    assert.equal((await svc.joinRoom(code, 'late', 'Late')).status, 410);
  });

  test(`[${backend.name}] unknown and malformed codes`, async () => {
    const svc = createPartyService(await backend.make());
    assert.equal((await svc.joinRoom('ZZZZZZ', GUEST)).status, 404);
    assert.equal((await svc.getRoom('no')).status, 400);
    const r = await handlePartyRequest({ method: 'GET', segments: ['ZZZZZZ'], body: null, query: { since: '3' } }, svc);
    assert.equal(r.status, 404);
  });
}

// Draft-rule enforcement (ported from the AI Studio partyStore tests)
async function openPoolRoom(
  backend: (typeof backends)[number],
  flags: { spiralMode?: boolean; ceiling85Mode?: boolean; ceiling80Mode?: boolean },
  poolIds: string[],
  draftOrder: ('A' | 'B')[]
) {
  const svc = createPartyService(await backend.make());
  const code = (await svc.createRoom({ hostToken: HOST, draftMode: 'open', ...flags })).room!.id;
  await svc.joinRoom(code, GUEST, 'Guest');
  const started = await svc.startDraft(code, HOST, {
    draftMode: 'open', ...flags, includeHistoric: true, seriesMode: 'single', poolIds, draftOrder,
  });
  assert.equal(started.room?.status, 'drafting');
  return { svc, code, room: started.room! };
}

for (const backend of backends) {
  test(`[${backend.name}] keeps the whole Open Pool, historic and 2K cards together`, async () => {
    const { BASE_PLAYERS } = await import('../src/data/players.js');
    const ids = BASE_PLAYERS.map((p) => p.id);
    const { room } = await openPoolRoom(backend, {}, ids, ['A', 'B']);
    assert.equal(room.poolIds.length, ids.length);
    const kept = new Set(room.poolIds);
    assert.ok(BASE_PLAYERS.some((p) => p.isHistoric && kept.has(p.id)));
    assert.ok(BASE_PLAYERS.some((p) => !p.isHistoric && kept.has(p.id)));
  });
}

for (const backend of backends) {
  test(`[${backend.name}] rejects another version of an already-drafted player`, async () => {
    const { svc, code } = await openPoolRoom(backend, {}, ['durant_2k15', 'durant_2k18', 'curry_2k16'], ['A', 'B']);
    assert.equal((await svc.pickPlayer(code, HOST, 'durant_2k15')).error, undefined);
    assert.equal((await svc.pickPlayer(code, GUEST, 'durant_2k18')).status, 409);
    assert.equal((await svc.pickPlayer(code, GUEST, 'curry_2k16')).room?.status, 'lineup');
  });

  test(`[${backend.name}] enforces Spiral tier limits`, async () => {
    const { svc, code, room } = await openPoolRoom(
      backend, { spiralMode: true },
      ['curry_2k16', 'lebron_2k18', 'durant_2k18', 'klay_2k16'], ['A', 'B', 'A', 'B']
    );
    assert.equal(room.spiralMode, true);
    assert.equal((await svc.pickPlayer(code, HOST, 'curry_2k16')).error, undefined);
    assert.equal((await svc.pickPlayer(code, GUEST, 'lebron_2k18')).error, undefined);
    assert.equal((await svc.pickPlayer(code, HOST, 'durant_2k18')).status, 409, 'second 95+ blocked');
    assert.equal((await svc.pickPlayer(code, HOST, 'klay_2k16')).error, undefined);
  });

  test(`[${backend.name}] enforces Ceiling 85`, async () => {
    const { svc, code, room } = await openPoolRoom(
      backend, { ceiling85Mode: true }, ['curry_2k16', 'k16_barnes_gsw', 'bogut_2k16'], ['A', 'B']
    );
    assert.equal(room.ceiling85Mode, true);
    assert.equal((await svc.pickPlayer(code, HOST, 'curry_2k16')).status, 409);
    assert.equal((await svc.pickPlayer(code, HOST, 'k16_barnes_gsw')).room?.pickIndex, 1);
    assert.equal((await svc.pickPlayer(code, GUEST, 'bogut_2k16')).room?.status, 'lineup');
  });

  test(`[${backend.name}] enforces Ceiling 80 (and it overrides Ceiling 85)`, async () => {
    const { svc, code, room } = await openPoolRoom(
      backend, { ceiling80Mode: true, ceiling85Mode: true },
      ['iguodala_2k16', 'k13_harden_hou', 'k13_jkidd_nyk', 'k13_gortat_phx'], ['A', 'B']
    );
    assert.equal(room.ceiling80Mode, true);
    assert.equal(room.ceiling85Mode, false);
    assert.equal((await svc.pickPlayer(code, HOST, 'iguodala_2k16')).status, 409);
    assert.equal((await svc.pickPlayer(code, HOST, 'k13_harden_hou')).status, 409);
    assert.equal((await svc.pickPlayer(code, HOST, 'k13_jkidd_nyk')).room?.pickIndex, 1);
    assert.equal((await svc.pickPlayer(code, GUEST, 'k13_gortat_phx')).room?.status, 'lineup');
  });
}

test('darkroom party: server deals, keeps cards face-down for clients, picks by letter', async () => {
  const svc = createPartyService(createMemoryStorage());
  const created = await handlePartyRequest(
    { method: 'POST', segments: [], body: { hostToken: HOST, hostName: 'Ugi', draftMode: 'darkroom', spiralMode: true }, query: {} },
    svc
  );
  assert.equal(created.status, 201);
  const code = (created.body as { room: { id: string } }).room.id;
  await handlePartyRequest({ method: 'POST', segments: [code, 'join'], body: { guestToken: GUEST, guestName: 'Friend' }, query: {} }, svc);
  const started = await handlePartyRequest(
    {
      method: 'POST',
      segments: [code, 'start'],
      body: { playerToken: HOST, draftMode: 'darkroom', spiralMode: true, ceiling85Mode: true, draftOrder: ['A', 'B'] },
      query: {},
    },
    svc
  );
  assert.equal(started.status, 200);
  type ClientRoom = {
    darkroom?: unknown;
    spiralMode?: boolean;
    ceiling85Mode?: boolean;
    draftOrder: string[];
    status: string;
    teamARoster: string[];
    teamBRoster: string[];
    darkroomView: { currentRound: number; packs: { cards: { letter: string; cardId: string | null; pickedBy: string | null }[] }[] };
  };
  let room = (started.body as { room: ClientRoom }).room;
  assert.equal(room.darkroom, undefined, 'full deal must never reach a client');
  assert.equal(room.spiralMode, false);
  assert.equal(room.ceiling85Mode, false);
  assert.deepEqual(room.draftOrder.slice(0, 4), ['A', 'B', 'B', 'A']);
  assert.ok(room.darkroomView.packs[0].cards.every((c) => c.cardId === null));
  assert.ok(!JSON.stringify(started.body).includes('"cardId":"'), 'no card ids before any flip');

  type View = ClientRoom['darkroomView'] & { stage: string };
  const req = (action: string, body: Record<string, unknown>) =>
    handlePartyRequest({ method: 'POST', segments: [code, action], body, query: {} }, svc);
  const wrong = await req('pick', { playerToken: GUEST, letter: 'A' });
  assert.equal(wrong.status, 403);
  const tokens: Record<string, string> = { A: HOST, B: GUEST };
  for (let r = 0; r < 13; r++) {
    for (let k = 0; k < 2; k++) {
      const v = room.darkroomView as View;
      const side = room.draftOrder[r * 2 + k];
      const letter = v.packs[r].cards.find((c) => !c.pickedBy)!.letter;
      const res = await req('pick', { playerToken: tokens[side], letter });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      room = (res.body as { room: ClientRoom }).room;
      if (k === 0) {
        // First lock stays face-down for both GMs and out of the rosters.
        assert.ok(room.darkroomView.packs[r].cards.every((c) => c.cardId === null));
        assert.equal(room.teamARoster.length + room.teamBRoster.length, r * 2);
      }
    }
    assert.equal(room.darkroomView.packs[r].cards.filter((c) => c.cardId).length, 2);
    // Ready check: reveal / next happen only once BOTH GMs have ticked them.
    type Ready = { darkroomReady?: { A: boolean; B: boolean } | null };
    room = ((await req('darkroom', { playerToken: GUEST, step: 'reveal', round: r })).body as { room: ClientRoom }).room;
    assert.equal(room.darkroomView.packs[r].cards.filter((c) => c.cardId).length, 2, 'one tick must not reveal');
    assert.deepEqual((room as ClientRoom & Ready).darkroomReady, { A: false, B: true });
    if (r === 0) {
      // A tick can be taken back; a press for a step that isn't on screen does nothing.
      room = ((await req('darkroom', { playerToken: GUEST, step: 'reveal', round: r, ready: false })).body as { room: ClientRoom }).room;
      assert.deepEqual((room as ClientRoom & Ready).darkroomReady, { A: false, B: false });
      room = ((await req('darkroom', { playerToken: HOST, step: 'next', round: r })).body as { room: ClientRoom }).room;
      assert.deepEqual((room as ClientRoom & Ready).darkroomReady, { A: false, B: false });
      room = ((await req('darkroom', { playerToken: GUEST, step: 'reveal', round: r })).body as { room: ClientRoom }).room;
    }
    room = ((await req('darkroom', { playerToken: HOST, step: 'reveal', round: r })).body as { room: ClientRoom }).room;
    assert.equal(room.darkroomView.packs[r].cards.filter((c) => c.cardId).length, 5);
    assert.equal((room as ClientRoom & Ready).darkroomReady, null);
    room = ((await req('darkroom', { playerToken: HOST, step: 'next', round: r })).body as { room: ClientRoom }).room;
    if (r < 12) assert.equal((room.darkroomView as View).currentRound, r, 'one tick must not move on');
    room = ((await req('darkroom', { playerToken: GUEST, step: 'next', round: r })).body as { room: ClientRoom }).room;
    const dup = ((await req('darkroom', { playerToken: GUEST, step: 'next', round: r })).body as { room: ClientRoom }).room;
    assert.equal((dup.darkroomView as View).currentRound, Math.min(r + 1, 12));
  }
  assert.equal(room.status, 'lineup');
  assert.equal(room.teamARoster.length, 13);
  assert.equal(room.teamBRoster.length, 13);
  const again = await req('pick', { playerToken: HOST, letter: 'A' });
  assert.equal(again.status, 400);
});

test('rookie mayhem party: server deals prime cards with rookie lines, face-down', async () => {
  const svc = createPartyService(createMemoryStorage());
  const created = await handlePartyRequest(
    { method: 'POST', segments: [], body: { hostToken: HOST, hostName: 'Ugi', draftMode: 'rookie' }, query: {} },
    svc
  );
  const code = (created.body as { room: { id: string; draftMode: string } }).room.id;
  assert.equal((created.body as { room: { draftMode: string } }).room.draftMode, 'rookie');
  await handlePartyRequest({ method: 'POST', segments: [code, 'join'], body: { guestToken: GUEST, guestName: 'Friend' }, query: {} }, svc);
  const started = await handlePartyRequest(
    { method: 'POST', segments: [code, 'start'], body: { playerToken: HOST, draftMode: 'rookie', draftOrder: ['A', 'B'] }, query: {} },
    svc
  );
  assert.equal(started.status, 200);
  type ClientRoom = {
    darkroom?: unknown;
    draftMode: string;
    darkroomView: { packs: { cards: { letter: string; cardId: string | null; line: Record<string, unknown> }[] }[] };
  };
  let room = (started.body as { room: ClientRoom }).room;
  assert.equal(room.draftMode, 'rookie');
  assert.equal(room.darkroom, undefined);
  assert.ok(room.darkroomView.packs[0].cards.every((c) => c.cardId === null));
  const req = (action: string, body: Record<string, unknown>) =>
    handlePartyRequest({ method: 'POST', segments: [code, action], body, query: {} }, svc);
  room = ((await req('pick', { playerToken: HOST, letter: 'A' })).body as { room: ClientRoom }).room;
  room = ((await req('pick', { playerToken: GUEST, letter: 'B' })).body as { room: ClientRoom }).room;
  const flipped = room.darkroomView.packs[0].cards.filter((c) => c.cardId);
  assert.equal(flipped.length, 2);
  const { getRookieLine, getRookiePrimeCards } = await import('../src/data/rookieStats.js');
  const primes = new Set(getRookiePrimeCards().map((c) => c.id));
  for (const c of flipped) {
    assert.ok(primes.has(c.cardId!));
    assert.equal(c.line.ppg, getRookieLine(c.cardId!)!.ppg);
  }
});

test('season sniper party: faces show name and season only, flips show the rating', async () => {
  const svc = createPartyService(createMemoryStorage());
  const created = await handlePartyRequest(
    { method: 'POST', segments: [], body: { hostToken: HOST, hostName: 'Ugi', draftMode: 'sniper' }, query: {} },
    svc
  );
  const code = (created.body as { room: { id: string } }).room.id;
  await handlePartyRequest({ method: 'POST', segments: [code, 'join'], body: { guestToken: GUEST, guestName: 'Friend' }, query: {} }, svc);
  const started = await handlePartyRequest(
    { method: 'POST', segments: [code, 'start'], body: { playerToken: HOST, draftMode: 'sniper', draftOrder: ['A', 'B'] }, query: {} },
    svc
  );
  assert.equal(started.status, 200);
  type Face = { name: string; year: number; teamAbbr: string } & Record<string, unknown>;
  type ClientRoom = {
    darkroom?: unknown;
    draftMode: string;
    darkroomView: { packs: { cards: { letter: string; cardId: string | null; line: Record<string, unknown>; face?: Face }[] }[] };
  };
  let room = (started.body as { room: ClientRoom }).room;
  assert.equal(room.draftMode, 'sniper');
  assert.equal(room.darkroom, undefined);
  for (const c of room.darkroomView.packs[0].cards) {
    assert.equal(c.cardId, null);
    assert.deepEqual(c.line, {});
    assert.ok(c.face && c.face.name && c.face.year > 1940 && c.face.teamAbbr);
    assert.equal(c.face.ovr, undefined);
    assert.equal(c.face.id, undefined);
  }
  const req = (action: string, body: Record<string, unknown>) =>
    handlePartyRequest({ method: 'POST', segments: [code, action], body, query: {} }, svc);
  room = ((await req('pick', { playerToken: HOST, letter: 'C' })).body as { room: ClientRoom }).room;
  room = ((await req('pick', { playerToken: GUEST, letter: 'D' })).body as { room: ClientRoom }).room;
  const flipped = room.darkroomView.packs[0].cards.filter((c) => c.cardId);
  assert.deepEqual(flipped.map((c) => c.letter).sort(), ['C', 'D']);
  const { BASE_PLAYERS } = await import('../src/data/players.js');
  for (const c of flipped) {
    const card = BASE_PLAYERS.find((p) => p.id === c.cardId)!;
    assert.equal(c.face!.name, card.name);
    assert.equal(typeof c.line.ppg, 'number');
  }
});

test('rematch: both pick the same option — same teams, or back to the lobby for a new draft', async () => {
  const { buildNewRoom, applyJoin, applyRematch } = await import('./partyLogic.js');
  const make = () => {
    const room = buildNewRoom('ABCDEF', { hostToken: HOST, hostName: 'Ugi', seriesMode: 'bo7' }) as RoomState;
    applyJoin(room, GUEST, 'Friend');
    Object.assign(room, {
      status: 'simulating', gameNumber: 7, teamAWins: 3, teamBWins: 3, simSeed: 1234,
      teamARoster: ['bird_86'], teamBRoster: ['magic_87'],
      teamALineup: { starters: ['bird_86'], bench: [], minutes: { bird_86: 240 }, locked: true },
      teamBLineup: { starters: ['magic_87'], bench: [], minutes: { magic_87: 240 }, locked: true },
    });
    return room;
  };
  // Different picks: nothing happens; a stale game number is ignored; strangers are refused.
  let room = make();
  applyRematch(room, HOST, 'same', 7);
  applyRematch(room, GUEST, 'redraft', 7);
  assert.equal(room.status, 'simulating');
  assert.deepEqual(room.rematchVote, { A: 'same', B: 'redraft' });
  assert.equal(applyRematch(room, GUEST, 'same', 6).changed, false);
  assert.equal(applyRematch(room, 'stranger', 'same', 7).status, 403);
  // Run it back: same rosters and lineups (unlocked), series reset.
  applyRematch(room, GUEST, 'same', 7);
  assert.equal(room.status, 'lineup');
  assert.deepEqual([room.gameNumber, room.teamAWins, room.teamBWins], [1, 0, 0]);
  assert.deepEqual(room.teamARoster, ['bird_86']);
  assert.equal(room.teamALineup.locked, false);
  assert.deepEqual(room.teamBLineup.starters, ['magic_87']);
  assert.equal(room.rematchVote, null);
  // New draft: back to the lobby with the same two players, rosters cleared.
  room = make();
  applyRematch(room, GUEST, 'redraft', 7);
  applyRematch(room, HOST, 'redraft', 7);
  assert.equal(room.status, 'lobby');
  assert.equal(room.guestUid, GUEST);
  assert.deepEqual([room.teamARoster.length, room.teamBRoster.length, room.gameNumber], [0, 0, 1]);
  // Taking a pick back works.
  room = make();
  applyRematch(room, HOST, 'same', 7);
  applyRematch(room, HOST, null, 7);
  assert.deepEqual(room.rematchVote, { A: null, B: null });
});

test('halftime: both plans in resumes play; skipping to the final closes it; the next tip-off clears it', () => {
  const room = {
    status: 'simulating',
    gameNumber: 3,
    hostUid: 'h',
    guestUid: 'g',
    teamALineup: { starters: [], bench: [], minutes: {}, locked: true, plan: { pace: 'run', offense: 'balanced', defense: 'balanced', doubleStar: false } },
    teamBLineup: { starters: [], bench: [], minutes: {}, locked: true },
    halftime: null,
    simJumpFinal: false,
  } as unknown as RoomState;
  applyHalftime(room, 'h', { pace: 'run' }, 3);
  assert.equal(room.teamALineup.halftimePlan, undefined, 'same plan: no change stored');
  assert.equal(room.halftime?.done, false);
  applyHalftime(room, 'g', { doubleStar: true }, 3);
  assert.equal(room.halftime?.done, true);
  assert.equal(room.teamBLineup.halftimePlan?.doubleStar, true);

  const jumped = { ...room, halftime: null, simJumpFinal: true, teamBLineup: { ...room.teamBLineup } } as RoomState;
  delete jumped.teamBLineup.halftimePlan;
  assert.deepEqual(applyHalftime(jumped, 'g', { pace: 'grind' }, 3), { changed: false });

  const next = { ...room, status: 'lineup', tipoffAt: Date.now() - 1000 } as RoomState;
  next.teamALineup = { ...next.teamALineup, locked: true };
  next.teamBLineup = { ...next.teamBLineup, locked: true };
  applyTipoff(next, 'h');
  assert.equal(next.halftime, null);
  assert.equal(next.teamBLineup.halftimePlan, undefined);
});

test('blacktop party: the deck stays hidden, moves are checked, the game starts when teams are set', async () => {
  const { applyStart, applyJoin, applyBlacktop, applyBlacktopReady, applyRematch, buildNewRoom, roomForClient } = await import('./partyLogic.js');
  const room = buildNewRoom('BLKTOP', { hostToken: 'host-1', hostName: 'Host' }) as RoomState;
  applyJoin(room, 'guest-1', 'Guest');
  assert.deepEqual(applyStart(room, 'host-1', { draftMode: 'blacktop', seriesMode: 'bo7' } as never), {});
  assert.equal(room.draftMode, 'blacktop');
  assert.equal(room.seriesMode, 'single');
  assert.ok(room.blacktop && room.blacktop.deck.length === 10);
  const client = roomForClient(room);
  assert.equal(client.blacktop, undefined, 'the deck never leaves the server');
  assert.ok(client.blacktopView);
  assert.equal(JSON.stringify(client).includes(room.blacktop.deck[9]), false, 'the last card is not visible');

  const tokenOf = (s: 'A' | 'B') => (s === 'A' ? 'host-1' : 'guest-1');
  // Stale view: ignored.
  const deal = room.blacktop;
  const actor = deal.toAct!;
  assert.deepEqual(applyBlacktop(room, tokenOf(actor), { kind: 'pass' }, deal.index + 1, deal.bids.length), { changed: false });
  // Wrong player: refused.
  const notActor = actor === 'A' ? 'B' : 'A';
  assert.equal(applyBlacktop(room, tokenOf(notActor), { kind: 'pass' }, deal.index, deal.bids.length).status, 400);
  assert.equal(applyBlacktop(room, 'stranger', { kind: 'pass' }, 0, 1).status, 403);
  assert.equal(applyBlacktop(room, tokenOf(actor), { kind: 'steal' }, deal.index, deal.bids.length).status, 400);

  // Play it out: always pass (each opener pays $1).
  let guard = 0;
  while (room.blacktop?.mode !== 'done' && guard++ < 50) {
    const d: NonNullable<RoomState['blacktop']> = room.blacktop!;
    const who: 'A' | 'B' = d.mode === 'bidding' ? d.toAct! : d.mode === 'reveal' ? d.receiver! : d.decider!;
    const action: Record<string, string> =
      d.mode === 'bidding' ? { kind: 'pass' } : d.mode === 'reveal' ? { kind: 'take' } : { kind: 'decide', choice: 'keep' };
    assert.deepEqual(applyBlacktop(room, tokenOf(who), action, d.index, d.bids.length), {});
  }
  // Teams are set: nobody is rushed into the game; both press Ready.
  assert.equal(room.status, 'drafting');
  assert.equal(room.blacktop?.mode, 'done');
  assert.deepEqual(room.blacktopReady, { A: false, B: false });
  assert.deepEqual(applyBlacktopReady(room, 'host-1'), {});
  assert.deepEqual(applyBlacktopReady(room, 'host-1'), { changed: false });
  assert.equal(room.status, 'drafting');
  assert.equal(applyBlacktopReady(room, 'stranger').status, 403);
  assert.deepEqual(applyBlacktopReady(room, 'guest-1'), {});
  assert.equal(room.status, 'simulating');
  assert.equal(room.blacktopReady, null);
  assert.equal(room.teamARoster.length, 5);
  assert.equal(room.teamBRoster.length, 5);
  assert.equal(room.teamALineup.starters.length, 5);
  assert.ok(room.simSeed >= 100_000);
  assert.ok(roomForClient(room).blacktopView?.poolType, 'pool type revealed at the end');

  // Run it back: same teams, straight to a new game.
  const seed = room.simSeed;
  applyRematch(room, 'host-1', 'same', 1);
  applyRematch(room, 'guest-1', 'same', 1);
  assert.equal(room.status, 'simulating');
  assert.notEqual(room.simSeed, seed);
  assert.equal(room.teamARoster.length, 5);
});

test('briefcase party: case contents stay on the server, moves are checked, both ready to tip off', async () => {
  const { applyStart, applyJoin, applyBriefcase, applyBlacktopReady, buildNewRoom, roomForClient } = await import('./partyLogic.js');
  const { briefcaseActor, cpuBriefcaseAction } = await import('../src/engine/briefcase.js');
  const room = buildNewRoom('BRFCSE', { hostToken: 'host-1', hostName: 'Host' }) as RoomState;
  applyJoin(room, 'guest-1', 'Guest');
  assert.deepEqual(applyStart(room, 'host-1', { draftMode: 'briefcase' } as never), {});
  assert.equal(room.seriesMode, 'single');
  assert.ok(room.briefcase && room.briefcase.cases.length === 12);
  const client = roomForClient(room);
  assert.equal(client.briefcase, undefined, 'the cases never leave the server');
  assert.ok(client.briefcaseView!.cases.every((c) => c.cardId === null && c.hint === null));
  const tokenOf = (s: 'A' | 'B') => (s === 'A' ? 'host-1' : 'guest-1');
  const owner = briefcaseActor(room.briefcase!)!;
  const other = owner === 'A' ? 'B' : 'A';
  assert.equal(applyBriefcase(room, tokenOf(other), { kind: 'pick', index: 0 }, 0).status, 400, 'not your round');
  assert.deepEqual(applyBriefcase(room, tokenOf(owner), { kind: 'pick', index: 0 }, 5), { changed: false }, 'stale step');
  assert.equal(applyBriefcase(room, 'stranger', { kind: 'pick', index: 0 }, 0).status, 403);
  assert.equal(applyBriefcase(room, tokenOf(owner), { kind: 'pick', index: 99 }, 0).status, 400);
  let guard = 0;
  while (room.briefcase!.phase !== 'done' && guard++ < 400) {
    const d: NonNullable<RoomState['briefcase']> = room.briefcase!;
    const who: 'A' | 'B' = d.phase === 'won' ? 'A' : briefcaseActor(d)!;
    const action: unknown = d.phase === 'won' ? { kind: 'next' } : cpuBriefcaseAction(d, who, Math.random)!;
    assert.deepEqual(applyBriefcase(room, tokenOf(who), action, d.step), {});
  }
  assert.equal(room.briefcase!.phase, 'done');
  assert.equal(room.teamARoster.length, 5);
  assert.equal(room.teamBRoster.length, 5);
  assert.equal(room.status, 'drafting');
  assert.deepEqual(applyBlacktopReady(room, 'host-1'), {});
  assert.deepEqual(applyBlacktopReady(room, 'guest-1'), {});
  assert.equal(room.status, 'simulating');
  assert.equal(room.teamALineup.starters.length, 5);
});
