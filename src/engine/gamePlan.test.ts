import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import type { GamePlan, PlayerCard, SimGameResult, TeamLineup } from '../types/game';
import { buildDefaultLineup, simulateMatchup } from './simEngine';
import {
  BALANCED_PLAN,
  cpuGamePlan,
  normalizePlan,
  planFeedback,
  planLabel,
  planWarnings,
  starOf,
  suggestGamePlan,
  teamTraits,
} from './gamePlan';

const playersMap: Record<string, PlayerCard> = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
const pick = (name: string, year: number) => {
  const found = BASE_PLAYERS.filter((p) => p.name === name).sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year));
  assert.ok(found.length > 0, `missing ${name}`);
  return found[0].id;
};

// Defenders vs scorers.
const stoppers = [
  pick('Gary Payton', 1996),
  pick('Scottie Pippen', 1996),
  pick('Dennis Rodman', 1996),
  pick('Shawn Kemp', 1996),
  pick('Dikembe Mutombo', 1996),
  pick('Ben Wallace', 2004),
  pick('Bruce Bowen', 2005),
  pick('Tony Allen', 2011),
  pick('Marcus Smart', 2019),
  pick('Rudy Gobert', 2019),
];
const scorers = [
  pick('Michael Jordan', 1996),
  pick('Stephen Curry', 2016),
  pick('Larry Bird', 1986),
  pick('Karl Malone', 1997),
  pick("Shaquille O'Neal", 2000),
  pick('Reggie Miller', 1998),
  pick('Ray Allen', 2001),
  pick('Steve Nash', 2007),
  pick('Dirk Nowitzki', 2007),
  pick('Kevin McHale', 1987),
];
const lineupOf = (ids: string[]) => buildDefaultLineup(ids, playersMap);

function many(planA: GamePlan, planB: GamePlan, games = 30, seed0 = 9100): SimGameResult[] {
  const la = lineupOf(stoppers);
  const lb = lineupOf(scorers);
  const out: SimGameResult[] = [];
  for (let i = 0; i < games; i++) {
    out.push(simulateMatchup(stoppers, { ...la, plan: planA }, scorers, { ...lb, plan: planB }, playersMap, seed0 + i));
  }
  return out;
}
const total = (rs: SimGameResult[], f: (r: SimGameResult) => number) => rs.reduce((t, r) => t + f(r), 0) / rs.length;
const teamSum = (r: SimGameResult, team: 'A' | 'B', k: 'tov' | 'tpa' | 'fga') =>
  r.finalBoxScores.filter((b) => b.team === team).reduce((t, b) => t + b[k], 0);

test('plans clean up: unknown values become Balanced', () => {
  assert.deepEqual(normalizePlan({ pace: 'warp', offense: 'threes', defense: 7, doubleStar: 'yes' }), {
    pace: 'balanced',
    offense: 'threes',
    defense: 'balanced',
    doubleStar: true,
  });
  assert.deepEqual(normalizePlan(null), BALANCED_PLAN);
  assert.equal(planLabel(BALANCED_PLAN), 'Balanced');
  assert.equal(planLabel({ pace: 'run', offense: 'balanced', defense: 'paint', doubleStar: true }, 'Shaq'), 'Run and gun · Pack the paint · Double Shaq');
});

test('matchup defense: the best perimeter stopper takes a perimeter star, and key matchups are reported', () => {
  const r = simulateMatchup(stoppers, lineupOf(stoppers), scorers, lineupOf(scorers), playersMap, 4242);
  assert.ok(r.matchups && r.matchups.length > 0);
  const payton = r.matchups.find((m) => m.defenderId === stoppers[0]);
  assert.ok(payton, 'Payton guards one of their main scorers');
  assert.ok(['PG', 'SG', 'SF'].includes(playersMap[payton.offenderId].pos), `Payton on a perimeter player, got ${payton.offenderName}`);
  for (const m of r.matchups) assert.ok(m.fga >= 4 && m.fgm <= m.fga && m.pts <= m.fgm * 3);
});

test('a halftime change only changes the second half', () => {
  const la = lineupOf(stoppers);
  const lb = lineupOf(scorers);
  let secondHalfChanged = 0;
  for (let i = 0; i < 5; i++) {
    const seed = 777 + i;
    const base = simulateMatchup(stoppers, la, scorers, lb, playersMap, seed);
    const adj = simulateMatchup(stoppers, { ...la, halftimePlan: { ...BALANCED_PLAN, pace: 'run', defense: 'pressure' } }, scorers, lb, playersMap, seed);
    const half = base.events.findIndex((e) => e.quarter === 3 && e.tag === 'quarter');
    assert.ok(half > 0);
    assert.deepEqual(
      adj.events.slice(0, half + 1).map((e) => [e.headline, e.scoreA, e.scoreB, e.clockSeconds]),
      base.events.slice(0, half + 1).map((e) => [e.headline, e.scoreA, e.scoreB, e.clockSeconds])
    );
    if (adj.finalScoreA !== base.finalScoreA || adj.finalScoreB !== base.finalScoreB) secondHalfChanged++;
    assert.equal(adj.halftimePlanA?.pace, 'run');
    assert.equal(base.halftimePlanA, undefined);
  }
  assert.ok(secondHalfChanged >= 4);
});

test('each plan moves the game the way it says it does', () => {
  const base = many(BALANCED_PLAN, BALANCED_PLAN);
  const run = many({ ...BALANCED_PLAN, pace: 'run' }, BALANCED_PLAN);
  assert.ok(total(run, (r) => r.possessionsA ?? 0) > total(base, (r) => r.possessionsA ?? 0) + 2, 'running: more possessions');
  assert.ok(total(run, (r) => r.fastBreakPtsA ?? 0) > total(base, (r) => r.fastBreakPtsA ?? 0) + 2, 'running: more fast-break points');

  const grind = many({ ...BALANCED_PLAN, pace: 'grind' }, BALANCED_PLAN);
  assert.ok(total(grind, (r) => r.fastBreakPtsB ?? 0) < total(base, (r) => r.fastBreakPtsB ?? 0) - 1, 'grinding: fewer breaks against you');

  const pressure = many({ ...BALANCED_PLAN, defense: 'pressure' }, BALANCED_PLAN);
  assert.ok(total(pressure, (r) => teamSum(r, 'B', 'tov')) > total(base, (r) => teamSum(r, 'B', 'tov')) + 1, 'pressure forces turnovers');

  const paint = many({ ...BALANCED_PLAN, defense: 'paint' }, BALANCED_PLAN);
  assert.ok(total(paint, (r) => teamSum(r, 'B', 'tpa')) > total(base, (r) => teamSum(r, 'B', 'tpa')) + 1.5, 'sagging gives up threes');
  assert.ok(total(paint, (r) => r.paintPtsB ?? 0) < total(base, (r) => r.paintPtsB ?? 0) - 2, 'sagging protects the paint');

  const threes = many(BALANCED_PLAN, { ...BALANCED_PLAN, offense: 'threes' });
  assert.ok(total(threes, (r) => teamSum(r, 'B', 'tpa')) > total(base, (r) => teamSum(r, 'B', 'tpa')) + 4, 'let it fly: more threes');

  const post = many(BALANCED_PLAN, { ...BALANCED_PLAN, offense: 'post' });
  const shaq = scorers[4];
  // Touches that end with him: shots, trips to the line, and kick-outs out of his double-teams.
  const shaqTouches = (rs: SimGameResult[]) =>
    total(rs, (r) => {
      const b = r.finalBoxScores.find((x) => x.playerId === shaq);
      return (b?.fga ?? 0) + (b?.fta ?? 0) * 0.44 + (r.kickOutB?.fga ?? 0);
    });
  assert.ok(shaqTouches(post) > shaqTouches(base) + 1, 'feed the post: the offense runs through the big');
  assert.ok(total(post, (r) => r.postPtsB ?? 0) > total(base, (r) => r.postPtsB ?? 0) + 2, 'feed the post: more post-up points');

  const star = base[0].starB;
  assert.ok(star, 'the scorers have a star');
  const doubled = many({ ...BALANCED_PLAN, doubleStar: true }, BALANCED_PLAN);
  const starFga = (rs: SimGameResult[]) => total(rs, (r) => r.finalBoxScores.find((b) => b.playerId === star)?.fga ?? 0);
  assert.ok(starFga(doubled) < starFga(base), 'doubling the star takes shots away from him');
  assert.ok(total(doubled, (r) => r.kickOutB?.fga ?? 0) > total(base, (r) => r.kickOutB?.fga ?? 0) + 1, 'and creates kick-outs');
});

test('suggestions read the rosters: shooters let it fly, an elite big gets fed, a faster team runs', () => {
  const warriors = [
    pick('Stephen Curry', 2016),
    pick('Klay Thompson', 2016),
    pick('Kevin Durant', 2017),
    pick('Ray Allen', 2001),
    pick('Dirk Nowitzki', 2007),
    pick('Andre Iguodala', 2016),
    pick('Shaun Livingston', 2016),
    pick('Andrew Bogut', 2016),
    pick('Harrison Barnes', 2016),
    pick('Reggie Miller', 1998),
  ];
  const bigs = [
    pick('Jason Kidd', 2002),
    pick('Kobe Bryant', 2001),
    pick('Scottie Pippen', 1996),
    pick('Tim Duncan', 2003),
    pick("Shaquille O'Neal", 2000),
    pick('Derek Fisher', 2001),
    pick('Robert Horry', 2002),
    pick('Ben Wallace', 2004),
    pick('Dennis Rodman', 1996),
    pick('Rick Fox', 2001),
  ];
  const tw = teamTraits(lineupOf(warriors), playersMap);
  const tb = teamTraits(lineupOf(bigs), playersMap);
  assert.ok(tw.shooters >= 4, `shooters ${tw.shooters}`);
  assert.equal(suggestGamePlan(tw, tb).plan.offense, 'threes');
  assert.equal(suggestGamePlan(tb, tw).plan.offense, 'post');
  // Against four-plus shooters, don't sag.
  assert.notEqual(suggestGamePlan(tb, tw).plan.defense, 'paint');

  const fast = { ...tw, speed: 82, benchQuality: 82 };
  const slow = { ...tb, speed: 74 };
  assert.equal(suggestGamePlan(fast, slow).plan.pace, 'run');
  assert.equal(suggestGamePlan(slow, fast).plan.pace, 'grind');

  // Warnings call out a plan that fights the roster.
  assert.ok(planWarnings({ ...BALANCED_PLAN, offense: 'threes' }, { ...tb, shooters: 1 }, tw).some((w) => w.includes('shooter')));
  assert.ok(planWarnings({ ...BALANCED_PLAN, defense: 'paint' }, tb, tw).some((w) => w.includes('shooters')));
  assert.deepEqual(planWarnings(BALANCED_PLAN, tb, tw), []);
});

test('the computer coach picks a valid plan and never doubles a team without a star', () => {
  let s = 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const noStar: TeamLineup = lineupOf(
    BASE_PLAYERS.filter((p) => p.ovr < 85).slice(0, 13).map((p) => p.id)
  );
  assert.equal(starOf(noStar, playersMap), null);
  for (let i = 0; i < 20; i++) {
    const p = cpuGamePlan(lineupOf(scorers), noStar, playersMap, rnd);
    assert.deepEqual(normalizePlan(p), p);
    assert.equal(p.doubleStar, false);
  }
});

test('after-game feedback speaks to the plan that was used', () => {
  const r = simulateMatchup(
    stoppers,
    { ...lineupOf(stoppers), plan: { pace: 'run', offense: 'balanced', defense: 'pressure', doubleStar: true } },
    scorers,
    lineupOf(scorers),
    playersMap,
    31337
  );
  const lines = planFeedback(r, 'A');
  assert.ok(lines.some((l) => l.startsWith('Running got you')));
  assert.ok(lines.some((l) => l.startsWith('Pressure forced')));
  assert.ok(lines.some((l) => l.startsWith('Doubling')));
  assert.deepEqual(planFeedback(r, 'B'), [], 'a Balanced team gets no plan notes');
});

test('a choice changed at halftime is judged on the half it was used in', () => {
  const r = simulateMatchup(
    stoppers,
    { ...lineupOf(stoppers), plan: { ...BALANCED_PLAN, pace: 'run' }, halftimePlan: { ...BALANCED_PLAN, pace: 'run', defense: 'pressure' } },
    scorers,
    lineupOf(scorers),
    playersMap,
    2024
  );
  assert.ok(r.firstHalf);
  const lines = planFeedback(r, 'A');
  assert.ok(lines.some((l) => l.startsWith('Running got you')), 'unchanged choice: whole game');
  const pressure = lines.find((l) => l.startsWith('Pressure (2nd half) forced'));
  assert.ok(pressure, lines.join(' / '));
  const forced = Number(/forced (\d+)/.exec(pressure)![1]);
  const fullTov = r.finalBoxScores.filter((b) => b.team === 'B').reduce((t, b) => t + b.tov, 0);
  assert.ok(forced <= fullTov && forced > 0);
  assert.ok(r.firstHalf.fastBreakPtsA <= (r.fastBreakPtsA ?? 0));
});
