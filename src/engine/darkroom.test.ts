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
  resolveDarkroomPick,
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

test('face-down cards hide their identity until taken or until the round ends', () => {
  const deal = dealDarkroom(9, SRC);
  const progress = { pickIndex: 0, draftOrder: darkroomDraftOrder(), teamARoster: [] as string[], teamBRoster: [] as string[] };
  let view = buildDarkroomView(deal, progress, getSeasonStats);
  assert.equal(view.packs.length, 1);
  for (const c of view.packs[0].cards) {
    assert.equal(c.cardId, null);
    assert.equal(c.role, null);
    for (const k of c.hidden) assert.ok(!(k in c.line), `covered ${k} leaked`);
  }
  assert.equal(view.packs[0].theme, null);

  const first = resolveDarkroomPick(deal, progress, 'C');
  assert.ok(first.cardId);
  progress.teamARoster.push(first.cardId!);
  progress.pickIndex = 1;
  view = buildDarkroomView(deal, progress, getSeasonStats);
  const taken = view.packs[0].cards.find((c) => c.letter === 'C')!;
  assert.equal(taken.cardId, first.cardId);
  assert.equal(taken.pickedBy, 'A');
  assert.equal(view.packs[0].cards.filter((c) => c.cardId).length, 1);
  assert.equal(resolveDarkroomPick(deal, progress, 'C').error, 'That card was already taken.');

  progress.teamBRoster.push(resolveDarkroomPick(deal, progress, 'A').cardId!);
  progress.pickIndex = 2;
  view = buildDarkroomView(deal, progress, getSeasonStats);
  assert.equal(view.currentRound, 1);
  assert.ok(view.packs[0].cards.every((c) => c.cardId && c.role)); // round 1 fully developed
  assert.ok(view.packs[0].theme);
  assert.ok(view.packs[1].cards.every((c) => c.cardId === null));
});

test('CPU reading only visible numbers beats random picking', () => {
  let cpu = 0;
  let rnd = 0;
  for (let g = 0; g < 40; g++) {
    const deal = dealDarkroom(500 + g, SRC);
    const rng = createSeededRng(g);
    const progress = { pickIndex: 0, draftOrder: darkroomDraftOrder(), teamARoster: [] as string[], teamBRoster: [] as string[] };
    for (let i = 0; i < 26; i++) {
      const pack = buildDarkroomView(deal, progress, getSeasonStats).packs[Math.floor(i / 2)];
      const side = progress.draftOrder[i];
      const open = pack.cards.filter((c) => !c.pickedBy);
      const letter = side === 'A' ? cpuPickDarkroomLetter(pack, rng)! : open[Math.floor(rng() * open.length)].letter;
      const id = resolveDarkroomPick(deal, progress, letter).cardId!;
      (side === 'A' ? progress.teamARoster : progress.teamBRoster).push(id);
      if (side === 'A') cpu += byId.get(id)!.ovr;
      else rnd += byId.get(id)!.ovr;
      progress.pickIndex++;
    }
  }
  assert.ok(cpu > rnd, `cpu ${cpu} vs random ${rnd}`);
});
