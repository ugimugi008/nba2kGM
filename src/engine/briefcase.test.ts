import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import { BREF_BY_CARD, FACTS } from '../data/briefcaseFacts';
import './briefcaseDataStatic';
import type { PlayerCard } from '../types/game';
import {
  BRIEFCASE_CASES,
  BRIEFCASE_ROUNDS,
  applyBriefcaseAction,
  briefcaseActor,
  briefcaseView,
  cpuBriefcaseAction,
  dealBriefcase,
  dealCases,
  factsForCard,
  ownerOf,
  type BriefcaseAction,
  type BriefcaseDeal,
  type Side,
} from './briefcase';

const map = new Map(BASE_PLAYERS.map((c) => [c.id, c]));
const byId = (id: string) => map.get(id);

function act(d: BriefcaseDeal, side: Side, a: BriefcaseAction): BriefcaseDeal {
  const r = applyBriefcaseAction(d, side, a, BASE_PLAYERS, byId);
  if ('error' in r) throw new Error(r.error);
  return r.deal;
}

test('hint data: nearly every card has a player behind it, with lots of facts each', () => {
  const mapped = BASE_PLAYERS.filter((c) => BREF_BY_CARD[c.id]).length;
  assert.ok(mapped / BASE_PLAYERS.length > 0.97, `mapped ${mapped}/${BASE_PLAYERS.length}`);
  const counts = Object.values(FACTS).map((s) => s.split('|').length);
  const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
  assert.ok(avg >= 18, `average facts per player ${avg.toFixed(1)}`);
  // Spot checks against what we know.
  const lebron = BASE_PLAYERS.find((c) => c.name === 'LeBron James')!;
  const texts = factsForCard(lebron).map((f) => f.text);
  for (const t of ['No. 1 overall pick', 'Part of the 2003 draft class', '4-time MVP', 'Olympic gold medalist']) {
    assert.ok(texts.includes(t), `LeBron: ${t}`);
  }
  const harden = BASE_PLAYERS.find((c) => c.name === 'James Harden')!;
  assert.ok(factsForCard(harden).some((f) => f.text === 'Played college ball at Arizona State'));
  const thabeetLike = Object.values(FACTS).some((s) => s.includes('Drafted ahead of James Harden'));
  assert.ok(thabeetLike, 'someone was drafted ahead of James Harden');
  const nash = BASE_PLAYERS.find((c) => c.name === 'Steve Nash')!;
  assert.ok(factsForCard(nash).some((f) => f.text === 'Born outside the United States'));
});

test('a round: 12 different players, one true hint each, mostly different kinds of hints', () => {
  for (let s = 1; s <= 20; s++) {
    const cases = dealCases(s * 977, BASE_PLAYERS, new Set());
    assert.equal(cases.length, BRIEFCASE_CASES);
    const names = cases.map((c) => byId(c.cardId)!.name);
    assert.equal(new Set(names).size, BRIEFCASE_CASES, 'no player twice');
    for (const c of cases) {
      const card = byId(c.cardId)!;
      assert.ok(factsForCard(card).some((f) => f.text === c.hint.text), `${card.name}: ${c.hint.text}`);
    }
    assert.ok(new Set(cases.map((c) => c.hint.type)).size >= 8, `hint variety ${cases.map((c) => c.hint.type)}`);
    const ovrs = cases.map((c) => byId(c.cardId)!.ovr);
    assert.ok(Math.min(...ovrs) < 85 && Math.max(...ovrs) >= 75, `spread ${ovrs}`);
  }
  // Same seed, same cases (both party screens agree).
  assert.deepEqual(dealCases(42, BASE_PLAYERS, new Set()), dealCases(42, BASE_PLAYERS, new Set()));
  // Busts show up over many rounds.
  const all = Array.from({ length: 30 }, (_, i) => dealCases(i + 5000, BASE_PLAYERS, new Set())).flat();
  assert.ok(all.some((c) => byId(c.cardId)!.ovr < 75), 'busts appear');
  assert.ok(all.some((c) => byId(c.cardId)!.ovr >= 92), 'superstars appear');
});

test('the flow: pick, three keep-or-switch calls, the case opens; rounds alternate; 5 each', () => {
  let d = dealBriefcase(123, BASE_PLAYERS);
  const first = d.firstOwner;
  const second: Side = first === 'A' ? 'B' : 'A';
  // Hidden until picked / opened.
  let v = briefcaseView(d);
  assert.ok(v.cases.every((c) => c.hint === null && c.cardId === null));
  assert.ok('error' in applyBriefcaseAction(d, second, { kind: 'pick', index: 0 }, BASE_PLAYERS, byId), 'not your round');
  d = act(d, first, { kind: 'pick', index: 0 });
  v = briefcaseView(d);
  assert.ok(v.cases[0].hint && v.cases[0].cardId === null, 'your hint shows, the player does not');
  assert.ok('error' in applyBriefcaseAction(d, first, { kind: 'pick', index: 0 }, BASE_PLAYERS, byId), 'not your own case');
  assert.ok('error' in applyBriefcaseAction(d, first, { kind: 'keep' }, BASE_PLAYERS, byId), 'pick a challenger first');
  d = act(d, first, { kind: 'pick', index: 5 });
  d = act(d, first, { kind: 'switch' });
  assert.equal(d.held, 5);
  assert.deepEqual(d.opened, [0]);
  assert.ok(briefcaseView(d).cases[0].cardId, 'the case you gave up opens');
  assert.ok('error' in applyBriefcaseAction(d, first, { kind: 'pick', index: 0 }, BASE_PLAYERS, byId), 'opened cases are out');
  d = act(d, first, { kind: 'pick', index: 7 });
  d = act(d, first, { kind: 'keep' });
  d = act(d, first, { kind: 'pick', index: 2 });
  d = act(d, first, { kind: 'keep' });
  assert.equal(d.phase, 'won');
  assert.deepEqual(d.rosters[first], [d.cases[5].cardId]);
  assert.equal(d.history[0].switches, 1);
  assert.ok(briefcaseView(d).cases.every((c) => c.cardId && c.hint), 'after the round every case shows');
  assert.equal(briefcaseActor(d), null);
  d = act(d, second, { kind: 'next' });
  assert.equal(ownerOf(d, d.round), second);
  assert.equal(d.phase, 'pick');

  // Play the rest with the computer logic.
  let guard = 0;
  while (d.phase !== 'done' && guard++ < 500) {
    if (d.phase === 'won') {
      d = act(d, first, { kind: 'next' });
      continue;
    }
    const s = briefcaseActor(d)!;
    d = act(d, s, cpuBriefcaseAction(d, s, Math.random)!);
  }
  assert.equal(d.phase, 'done');
  assert.equal(d.round, BRIEFCASE_ROUNDS);
  assert.equal(d.rosters.A.length, 5);
  assert.equal(d.rosters.B.length, 5);
  const names = [...d.rosters.A, ...d.rosters.B].map((id) => byId(id)!.name);
  assert.equal(new Set(names).size, 10, 'nobody on both teams');
  assert.deepEqual(
    d.history.map((h) => h.owner),
    Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? first : second))
  );
});

test('the computer keeps or switches by what the hints suggest', () => {
  let d = dealBriefcase(77, BASE_PLAYERS);
  const s = d.firstOwner;
  d = act(d, s, { kind: 'pick', index: 0 });
  d = act(d, s, { kind: 'pick', index: 1 });
  const strong = { type: 'award', key: 'mvp', text: '3-time MVP' };
  const weak = { type: 'draft', key: 'undrafted', text: 'Went undrafted' };
  let switches = 0;
  for (let i = 0; i < 50; i++) {
    const cases = d.cases.map((c, j) => (j === 0 ? { ...c, hint: weak } : j === 1 ? { ...c, hint: strong } : c));
    if (cpuBriefcaseAction({ ...d, cases }, s, Math.random)?.kind === 'switch') switches++;
  }
  assert.ok(switches >= 45, `switches toward the MVP hint ${switches}/50`);
  void (null as unknown as PlayerCard);
});
