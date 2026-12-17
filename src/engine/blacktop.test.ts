import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import type { PlayerCard } from '../types/game';
import {
  BLACKTOP_BUDGET,
  applyBlacktopAction,
  blacktopActor,
  blacktopView,
  buildBlacktopDeck,
  cpuBlacktopAction,
  dealBlacktop,
  openerOf,
  type BlacktopDeal,
  type BlacktopPoolType,
  type Side,
} from './blacktop';
import { simulateBlacktop } from './blacktopSim';

const map: Record<string, PlayerCard> = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
const card = (id: string) => map[id];

function act(deal: BlacktopDeal, side: Side, a: Parameters<typeof applyBlacktopAction>[2]): BlacktopDeal {
  const r = applyBlacktopAction(deal, side, a);
  if ('error' in r) throw new Error(r.error);
  return r.deal;
}

test('decks: 10 different players, and each pool type keeps its promise', () => {
  const types: BlacktopPoolType[] = ['unicorn', 'stars', 'split', 'frontLoaded', 'backLoaded', 'flat', 'chaos'];
  for (const t of types) {
    for (let seed = 1; seed <= 5; seed++) {
      const { deck, poolType } = buildBlacktopDeck(seed * 101, BASE_PLAYERS, t);
      assert.equal(poolType, t);
      assert.equal(deck.length, 10);
      assert.equal(new Set(deck.map((id) => card(id).name)).size, 10, 'no player twice');
      const ovrs = deck.map((id) => card(id).ovr);
      assert.ok(Math.min(...ovrs) >= 79, `nobody under 79: ${ovrs}`);
      if (t === 'unicorn') {
        assert.equal(ovrs.filter((o) => o >= 90).length, 1, `one star: ${ovrs}`);
      }
      if (t === 'flat') assert.ok(ovrs.every((o) => o >= 79 && o <= 85), `around 80: ${ovrs}`);
      if (t === 'stars') assert.ok(ovrs.every((o) => o >= 83), `stars: ${ovrs}`);
      if (t === 'frontLoaded') assert.ok(Math.min(...ovrs.slice(0, 5)) > Math.max(...ovrs.slice(5)), `front: ${ovrs}`);
      if (t === 'backLoaded') assert.ok(Math.min(...ovrs.slice(5)) > Math.max(...ovrs.slice(0, 5)), `back: ${ovrs}`);
    }
  }
  // Same seed, same deck (both party screens agree).
  assert.deepEqual(buildBlacktopDeck(42, BASE_PLAYERS), buildBlacktopDeck(42, BASE_PLAYERS));
});

test('bidding: the opener is in at $1, nobody can dump a card, the opener alternates', () => {
  let d = dealBlacktop(7, BASE_PLAYERS);
  const first = d.firstOpener;
  const second: Side = first === 'A' ? 'B' : 'A';
  assert.equal(d.mode, 'bidding');
  assert.equal(d.highBid, 1);
  assert.equal(d.highBidder, first);
  assert.equal(d.toAct, second);
  // The opener can't act out of turn; the other GM passes: the opener pays $1.
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'pass' }));
  d = act(d, second, { kind: 'pass' });
  assert.equal(d.rosters[first].length, 1);
  assert.equal(d.money[first], BLACKTOP_BUDGET - 1);
  assert.equal(openerOf(d, 1), second);
  assert.equal(d.highBidder, second, 'next card: the other GM opens');

  // A bidding war: raise must beat the high bid and fit your money.
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'bid', amount: 1 }));
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'bid', amount: 99 }));
  d = act(d, first, { kind: 'bid', amount: 5 });
  assert.equal(d.toAct, second);
  d = act(d, second, { kind: 'bid', amount: 6 });
  d = act(d, first, { kind: 'pass' });
  assert.equal(d.rosters[second].length, 1);
  assert.equal(d.money[second], BLACKTOP_BUDGET - 6);
  assert.equal(d.history.length, 2);
  assert.deepEqual(d.history[1], { cardId: d.deck[1], winner: second, price: 6, how: 'bid' });
});

test('a bid the other side cannot top sells the card at once', () => {
  let d = dealBlacktop(9, BASE_PLAYERS);
  const first = d.firstOpener;
  const second: Side = first === 'A' ? 'B' : 'A';
  d = act(d, second, { kind: 'bid', amount: 20 });
  assert.equal(d.money[second], 0);
  assert.equal(d.rosters[second].length, 1);
  // Now only `first` has money: they decide every card (keep or give, free).
  // The card comes face down: the GM without money flips it first.
  assert.equal(d.mode, 'decide');
  assert.equal(d.decider, first);
  assert.equal(blacktopView(d).currentCardId, null, 'face down');
  assert.equal(blacktopView(d).faceDown, true);
  assert.equal(blacktopActor(d), second);
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'decide', choice: 'keep' }), 'no deciding before the flip');
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'flip' }), 'the decider does not flip');
  d = act(d, second, { kind: 'flip' });
  assert.equal(blacktopView(d).currentCardId, d.deck[1]);
  assert.equal(blacktopActor(d), first);
  assert.ok('error' in applyBlacktopAction(d, second, { kind: 'decide', choice: 'keep' }));
  d = act(d, first, { kind: 'decide', choice: 'give' });
  assert.equal(d.rosters[second].length, 2);
  assert.equal(d.money[first], BLACKTOP_BUDGET, 'keep/give costs nothing');
  assert.equal(d.history[1].how, 'given');
});

test('once a team has 5, every card left goes to the other team; both broke: the opener decides', () => {
  let d = dealBlacktop(11, BASE_PLAYERS);
  const first = d.firstOpener;
  const second: Side = first === 'A' ? 'B' : 'A';
  // Both spend everything on one card each.
  d = act(d, second, { kind: 'bid', amount: 20 }); // second buys card 0 for $20
  // Card 1: first has $20, second $0 -> first decides; keep it, then spend on nothing...
  assert.equal(d.mode, 'decide');
  // Fill first's team by keeping: 5 keeps (each card flipped by the other GM first).
  for (let i = 0; i < 5; i++) {
    d = act(d, second, { kind: 'flip' });
    d = act(d, first, { kind: 'decide', choice: 'keep' });
  }
  assert.equal(d.rosters[first].length, 5);
  // The rest go to the other team: face down, they flip each one to see who they get.
  assert.equal(d.mode, 'reveal');
  assert.equal(d.receiver, second);
  assert.equal(blacktopView(d).currentCardId, null);
  assert.ok('error' in applyBlacktopAction(d, first, { kind: 'flip' }));
  for (let i = 0; i < 4; i++) d = act(d, second, { kind: 'flip' });
  assert.equal(d.mode, 'done');
  assert.equal(d.rosters[second].length, 5);
  assert.ok(d.history.slice(-4).every((l) => l.how === 'auto'));

  // Both broke: the opener of each card decides.
  let e = dealBlacktop(12, BASE_PLAYERS);
  const o1 = e.firstOpener;
  const o2: Side = o1 === 'A' ? 'B' : 'A';
  e = act(e, o2, { kind: 'bid', amount: 20 }); // o2 broke, owns card 0
  e = act(e, o2, { kind: 'flip' });
  e = act(e, o1, { kind: 'decide', choice: 'keep' }); // card 1 kept by o1 (o1 still $20)
  e = { ...e, money: { A: 0, B: 0 } };
  const r = applyBlacktopAction({ ...e, mode: 'decide', revealed: true, decider: openerOf(e, e.index) }, openerOf(e, e.index), { kind: 'decide', choice: 'give' });
  assert.ok(!('error' in r));
});

test('the view never shows cards still to come; the pool type appears at the end', () => {
  const d = dealBlacktop(21, BASE_PLAYERS);
  const v = blacktopView(d);
  assert.equal((v as unknown as { deck?: string[] }).deck, undefined);
  assert.equal(v.currentCardId, d.deck[0]);
  assert.equal(v.poolType, null);
  assert.equal(v.total, 10);
});

test('computer GMs finish every auction with 5 each, and a game to 50 is decided by 2', () => {
  for (let i = 0; i < 25; i++) {
    let d = dealBlacktop(500 + i, BASE_PLAYERS);
    let n = 0;
    while (d.mode !== 'done') {
      assert.ok(n++ < 200, 'auction ends');
      const v = blacktopView(d);
      const side = blacktopActor(v)!;
      const a = cpuBlacktopAction(v, side, card, Math.random, i % 3 === 0 ? 'aggressive' : i % 3 === 1 ? 'balanced' : 'saver');
      assert.ok(a);
      d = act(d, side, a);
    }
    assert.equal(d.rosters.A.length, 5);
    assert.equal(d.rosters.B.length, 5);
    assert.ok(d.money.A >= 0 && d.money.B >= 0);
    const r = simulateBlacktop(d.rosters.A, d.rosters.B, map, 99 + i);
    const hi = Math.max(r.finalScoreA, r.finalScoreB);
    const lo = Math.min(r.finalScoreA, r.finalScoreB);
    assert.ok(hi >= 50 && hi - lo >= 2 && (hi === 50 || hi === 51 || hi - lo === 2 || hi - lo === 3), `${hi}-${lo}`);
    assert.equal(r.format, 'blacktop');
    const sum = (t: 'A' | 'B') => r.finalBoxScores.filter((b) => b.team === t).reduce((a, b) => a + b.pts, 0);
    assert.equal(sum('A'), r.finalScoreA);
    assert.equal(sum('B'), r.finalScoreB);
    assert.ok(r.finalBoxScores.every((b) => b.fta === 0 && (b.pf ?? 0) === 0), 'no fouls, no free throws');
    // Same seed, same game.
    assert.deepEqual(simulateBlacktop(d.rosters.A, d.rosters.B, map, 99 + i).finalScoreA, r.finalScoreA);
  }
});
