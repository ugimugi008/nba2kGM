import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import { getSeasonStats, SEASON_STATS_CARD_COUNT } from '../data/seasonStats';
import {
  DARKROOM_ROUNDS,
  buildDarkroomView,
  cpuPickDarkroomLetter,
  darkroomDraftOrder,
  dealDarkroom,
  fitsSlot,
  applyDarkroomPick,
  applyDarkroomStep,
  type DarkroomDeal,
} from './darkroom';
import { createSeededRng } from './simEngine';
import { normalizePlayerName } from './spinDraft';

const SRC = { cards: BASE_PLAYERS, statsFor: getSeasonStats };
const byId = new Map(BASE_PLAYERS.map((p) => [p.id, p]));

test('every card has a real season line', () => {
  assert.equal(SEASON_STATS_CARD_COUNT, BASE_PLAYERS.length);
  for (const p of BASE_PLAYERS) assert.ok(getSeasonStats(p.id), p.id);
  const curry = getSeasonStats('curry_2k16')!;
  assert.equal(curry.ppg, 30.1);
  assert.equal(curry.teamW, 73);
  assert.equal(curry.teamL, 9);
  const wilt = getSeasonStats('scr_wilt_sfw_1963')!;
  assert.equal(wilt.ppg, 44.8);
  assert.equal(wilt.spg, null); // steals not tracked in 1962-63
  assert.equal(wilt.threePct, null);
});

test('pick order: P1 then P2, and the first pick alternates every round', () => {
  const order = darkroomDraftOrder();
  assert.equal(order.length, 26);
  assert.deepEqual(order.slice(0, 6), ['A', 'B', 'B', 'A', 'A', 'B']);
});

test('deals 13 rounds of 5 cards that fit the round and never repeat a player', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const deal = dealDarkroom(seed, SRC);
    assert.equal(deal.packs.length, 13);
    const names = new Set<string>();
    deal.packs.forEach((pack, i) => {
      assert.equal(pack.slot, DARKROOM_ROUNDS[i].slot);
      assert.equal(pack.cards.length, 5);
      for (const c of pack.cards) {
        const card = byId.get(c.cardId)!;
        assert.ok(fitsSlot(card, pack.slot), `${card.name} in ${pack.slot}`);
        const n = normalizePlayerName(card.name);
        assert.ok(!names.has(n), `${card.name} dealt twice`);
        names.add(n);
        // A card always shows at least two numbers.
        assert.ok(c.hidden.length <= 8);
      }
    });
  }
  assert.deepEqual(dealDarkroom(77, SRC), dealDarkroom(77, SRC));
});

test('the round-9 forward slot accepts combo forwards and multi-position players', () => {
  const pf = DARKROOM_ROUNDS[8].slot;
  assert.equal(pf, 'PF');
  const lebron = BASE_PLAYERS.find((p) => p.name === 'LeBron James')!;
  assert.ok(fitsSlot(lebron, 'PF') && fitsSlot(lebron, 'SG'));
});

type Room = { darkroom: DarkroomDeal; pickIndex: number; draftOrder: ('A' | 'B')[]; teamARoster: string[]; teamBRoster: string[] };
const newRoom = (seed: number): Room => ({
  darkroom: dealDarkroom(seed, SRC),
  pickIndex: 0,
  draftOrder: darkroomDraftOrder(),
  teamARoster: [],
  teamBRoster: [],
});
const pick = (room: Room, letter: string): Room => {
  const r = applyDarkroomPick(room, letter);
  if (r.error !== undefined) throw new Error(r.error);
  return { ...room, ...r } as Room;
};
const step = (room: Room, s: 'reveal' | 'next'): Room => {
  const r = applyDarkroomStep(room.darkroom, s, room.darkroom.round);
  if (r.error !== undefined) throw new Error(r.error);
  return { ...room, darkroom: r.darkroom };
};
const viewOf = (room: Room) => buildDarkroomView(room.darkroom, room, getSeasonStats);

test('lock in, flip both picks, reveal the rest, next round', () => {
  let room = newRoom(9);
  let v = viewOf(room);
  assert.equal(v.stage, 'picking');
  assert.equal(v.packs.length, 1);
  for (const c of v.packs[0].cards) {
    assert.equal(c.cardId, null);
    for (const k of c.hidden) assert.ok(!(k in c.line), `covered ${k} leaked`);
  }
  assert.ok(!('role' in v.packs[0].cards[0]), 'dealer tricks are never shown');

  // P1 locks in: still face-down for everyone, not in a roster yet.
  room = pick(room, 'C');
  v = viewOf(room);
  const locked = v.packs[0].cards.find((c) => c.letter === 'C')!;
  assert.equal(locked.pickedBy, 'A');
  assert.equal(locked.cardId, null);
  assert.equal(room.teamARoster.length, 0);
  assert.equal(applyDarkroomPick(room, 'C').error, 'That card was already taken.');

  // P2 picks: both flip, the other three stay dark.
  room = pick(room, 'A');
  v = viewOf(room);
  assert.equal(v.stage, 'chosen');
  assert.equal(room.teamARoster.length, 1);
  assert.equal(room.teamBRoster.length, 1);
  assert.deepEqual(v.packs[0].cards.filter((c) => c.revealed).map((c) => c.letter).sort(), ['A', 'C']);
  assert.ok(applyDarkroomPick(room, 'B').error, 'no picks while both cards are showing');

  // Duplicate presses from two GMs count once.
  assert.equal((applyDarkroomStep(room.darkroom, 'next', 0) as { changed: boolean }).changed, false);
  room = step(room, 'reveal');
  assert.equal((applyDarkroomStep(room.darkroom, 'reveal', 0) as { changed: boolean }).changed, false);
  v = viewOf(room);
  assert.ok(v.packs[0].cards.every((c) => c.revealed && c.cardId));
  room = step(room, 'next');
  assert.equal((applyDarkroomStep(room.darkroom, 'next', 0) as { changed: boolean }).changed, false);
  v = viewOf(room);
  assert.equal(v.currentRound, 1);
  assert.equal(v.stage, 'picking');
  assert.equal(v.packs[1].firstPicker, 'B');
  assert.equal(room.draftOrder[room.pickIndex], 'B');
  assert.ok(v.packs[1].cards.every((c) => c.cardId === null));
});

test('a full darkroom draft ends with 13 players each', () => {
  let room = newRoom(31);
  let finished = false;
  for (let i = 0; i < 200 && !finished; i++) {
    const d = room.darkroom;
    if (d.stage === 'picking') {
      const open = viewOf(room).packs[d.round].cards.find((c) => !c.pickedBy)!;
      room = pick(room, open.letter);
    } else {
      const r = applyDarkroomStep(d, d.stage === 'chosen' ? 'reveal' : 'next', d.round);
      if (r.error !== undefined) throw new Error(r.error);
      finished = r.finished;
      room = { ...room, darkroom: r.darkroom };
    }
  }
  assert.ok(finished);
  assert.equal(room.teamARoster.length, 13);
  assert.equal(room.teamBRoster.length, 13);
  assert.equal(new Set([...room.teamARoster, ...room.teamBRoster]).size, 26);
});

test('CPU reading only visible numbers beats random picking', () => {
  let cpu = 0;
  let rnd = 0;
  for (let g = 0; g < 40; g++) {
    let room = newRoom(500 + g);
    const rng = createSeededRng(g);
    for (let r = 0; r < 13; r++) {
      for (let k = 0; k < 2; k++) {
        const pack = viewOf(room).packs[r];
        const side = room.draftOrder[room.pickIndex];
        const open = pack.cards.filter((c) => !c.pickedBy);
        const letter = side === 'A' ? cpuPickDarkroomLetter(pack, rng)! : open[Math.floor(rng() * open.length)].letter;
        const id = room.darkroom.packs[r].cards.find((c) => c.letter === letter)!.cardId;
        room = pick(room, letter);
        if (side === 'A') cpu += byId.get(id)!.ovr;
        else rnd += byId.get(id)!.ovr;
      }
      room = step(step(room, 'reveal'), 'next');
    }
  }
  assert.ok(cpu > rnd, `cpu ${cpu} vs random ${rnd}`);
});

test('packs vary how many cards share the top: none, 2, 3, 4 or all 5', () => {
  const near: Record<number, number> = {};
  let starless = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (const pack of dealDarkroom(seed, SRC).packs) {
      const ovrs = pack.cards.map((c) => byId.get(c.cardId)!.ovr).sort((a, b) => b - a);
      const n = ovrs.filter((o) => ovrs[0] - o <= 3).length;
      near[n] = (near[n] ?? 0) + 1;
      if (ovrs[0] <= 84) starless++;
      assert.ok(n >= 2 || ovrs[0] - ovrs[1] <= 4, `pack with a lone standout: ${ovrs}`);
    }
  }
  for (const n of [2, 3, 4, 5]) assert.ok((near[n] ?? 0) >= 30, `only ${near[n] ?? 0} packs with ${n} cards at the top`);
  assert.ok(starless >= 15, `only ${starless} star-less packs`);
});

// ---------------------------------------------------------------- Rookie Mayhem

import { getRookieLine, getRookiePrimeCards, getRookieSeason, rookiePoolSource } from '../data/rookieStats';

test('rookie lines: every card has one, and each player is dealt at his prime', () => {
  for (const p of BASE_PLAYERS) if (!p.isCustom) assert.ok(getRookieLine(p.id), p.id);
  const jordan = BASE_PLAYERS.find((p) => p.name === 'Michael Jordan')!;
  assert.equal(getRookieLine(jordan.id)!.ppg, 28.2);
  assert.deepEqual(getRookieSeason(jordan.id), { year: 1985, team: 'CHI', league: 'NBA' });
  const erving = BASE_PLAYERS.find((p) => p.name === 'Julius Erving')!;
  assert.equal(getRookieSeason(erving.id)!.league, 'ABA');
  // A token first season (Lowry played 10 games in 2006-07) gives way to the first real one.
  assert.equal(getRookieSeason(BASE_PLAYERS.find((p) => p.name === 'Kyle Lowry')!.id)!.year, 2008);
  // Two players named Mike Dunleavy keep their own rookie years.
  const dun = BASE_PLAYERS.filter((p) => p.name === 'Mike Dunleavy').map((p) => getRookieSeason(p.id)!.year);
  assert.deepEqual([...new Set(dun)].sort(), [1977, 2003]);

  const primes = getRookiePrimeCards();
  for (const prime of primes) {
    for (const c of BASE_PLAYERS) {
      if (c.name === prime.name && !c.isCustom && (c.name !== 'Mike Dunleavy' || (c.year < 2000) === (prime.year < 2000))) {
        assert.ok(c.ovr <= prime.ovr, `${c.id} (${c.ovr}) beats prime ${prime.id} (${prime.ovr})`);
      }
    }
  }
  assert.equal(primes.find((p) => p.name === 'Michael Jordan')!.ovr, 99);
});

test('a full Rookie Mayhem draft: prime cards only, rookie lines on the cards, CPU beats random', () => {
  const src = rookiePoolSource();
  const primeIds = new Set(src.cards.map((c) => c.id));
  let cpu = 0;
  let rnd = 0;
  for (let g = 0; g < 30; g++) {
    let room: Room = { ...newRoom(0), darkroom: dealDarkroom(900 + g, src, 'rookie') };
    assert.equal(room.darkroom.variant, 'rookie');
    const rng = createSeededRng(g);
    const view = () => buildDarkroomView(room.darkroom, room, getRookieLine);
    for (let r = 0; r < 13; r++) {
      const v = view().packs[r];
      for (const c of v.cards) {
        const dealt = room.darkroom.packs[r].cards.find((x) => x.letter === c.letter)!;
        assert.ok(primeIds.has(dealt.cardId));
        if (typeof c.line.ppg === 'number') assert.equal(c.line.ppg, getRookieLine(dealt.cardId)!.ppg);
      }
      for (let k = 0; k < 2; k++) {
        const pack = view().packs[r];
        const side = room.draftOrder[room.pickIndex];
        const open = pack.cards.filter((c) => !c.pickedBy);
        const letter =
          side === 'A' ? cpuPickDarkroomLetter(pack, rng, 'rookie')! : open[Math.floor(rng() * open.length)].letter;
        const id = room.darkroom.packs[r].cards.find((c) => c.letter === letter)!.cardId;
        room = pick(room, letter);
        if (side === 'A') cpu += byId.get(id)!.ovr;
        else rnd += byId.get(id)!.ovr;
      }
      room = step(step(room, 'reveal'), 'next');
    }
    const names = [...room.teamARoster, ...room.teamBRoster].map((id) => byId.get(id)!.name);
    assert.equal(new Set(names).size, 26);
  }
  assert.ok(cpu > rnd, `cpu ${cpu} vs random ${rnd}`);
});

test('a full Season Sniper draft: names and seasons face-up, no numbers, traps dealt, CPU beats random', () => {
  let cpu = 0;
  let rnd = 0;
  let fallenStars = 0;
  let packs = 0;
  const careers = new Map<string, number>();
  for (const p of BASE_PLAYERS) careers.set(p.name, Math.max(careers.get(p.name) ?? 0, p.ovr));
  for (let g = 0; g < 30; g++) {
    let room: Room = { ...newRoom(0), darkroom: dealDarkroom(1300 + g, SRC, 'sniper') };
    assert.equal(room.darkroom.variant, 'sniper');
    const rng = createSeededRng(g);
    const view = () => buildDarkroomView(room.darkroom, room, getSeasonStats, (id) => byId.get(id));
    for (let r = 0; r < 13; r++) {
      const v = view().packs[r];
      packs++;
      assert.equal(v.cards.length, 5);
      for (const c of v.cards) {
        const dealt = room.darkroom.packs[r].cards.find((x) => x.letter === c.letter)!;
        const card = byId.get(dealt.cardId)!;
        // Face-down: who and which season, but no id, no rating, no numbers.
        assert.equal(c.cardId, null);
        assert.deepEqual(c.line, {});
        assert.deepEqual(c.hidden, []);
        assert.equal(c.face!.name, card.name);
        assert.equal(c.face!.year, card.year);
        assert.equal(c.face!.teamAbbr, card.teamAbbr);
        assert.equal((c.face as unknown as { ovr?: number }).ovr, undefined);
        if (careers.get(card.name)! >= 88 && careers.get(card.name)! - card.ovr >= 7) fallenStars++;
      }
      for (let k = 0; k < 2; k++) {
        const pack = view().packs[r];
        const side = room.draftOrder[room.pickIndex];
        const open = pack.cards.filter((c) => !c.pickedBy);
        const letter =
          side === 'A'
            ? cpuPickDarkroomLetter(pack, rng, 'sniper', BASE_PLAYERS)!
            : open[Math.floor(rng() * open.length)].letter;
        const id = room.darkroom.packs[r].cards.find((c) => c.letter === letter)!.cardId;
        room = pick(room, letter);
        if (side === 'A') cpu += byId.get(id)!.ovr;
        else rnd += byId.get(id)!.ovr;
      }
      // After the flip the cards show their real season line.
      room = step(room, 'reveal');
      const flipped = view().packs[r].cards;
      assert.ok(flipped.every((c) => c.revealed && c.cardId && typeof c.line.ppg === 'number'));
      room = step(room, 'next');
    }
    const names = [...room.teamARoster, ...room.teamBRoster].map((id) => byId.get(id)!.name);
    assert.equal(new Set(names).size, 26);
  }
  // Big names in the wrong season show up in most packs: that's the trap.
  assert.ok(fallenStars / packs > 0.6, `fallen stars per pack ${fallenStars / packs}`);
  assert.ok(cpu > rnd, `cpu ${cpu} vs random ${rnd}`);
  console.log(`sniper: cpu avg ${(cpu / 390).toFixed(1)} vs random ${(rnd / 390).toFixed(1)}, fallen per pack ${(fallenStars / packs).toFixed(2)}`);
});
