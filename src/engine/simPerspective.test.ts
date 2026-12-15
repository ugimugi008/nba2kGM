import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../data/players';
import { buildDefaultLineup, simulateMatchup } from './simEngine';
import { mirrorSimResult, nameTeamsInFeed } from './simPerspective';

test("mirrored game: Team B's view swaps every side, and mirroring twice gives the original", () => {
  const map = Object.fromEntries(BASE_PLAYERS.map((p) => [p.id, p]));
  const a = BASE_PLAYERS.slice(0, 13).map((p) => p.id);
  const b = BASE_PLAYERS.slice(100, 113).map((p) => p.id);
  const r = simulateMatchup(a, buildDefaultLineup(a, map), b, buildDefaultLineup(b, map), map, 4242);
  const m = mirrorSimResult(r);
  assert.equal(m.finalScoreA, r.finalScoreB);
  assert.equal(m.winner, r.winner === 'A' ? 'B' : 'A');
  const last = r.events[r.events.length - 1];
  const mLast = m.events[m.events.length - 1];
  assert.deepEqual([mLast.scoreA, mLast.scoreB], [last.scoreB, last.scoreA]);
  assert.deepEqual(mLast.onCourtA, last.onCourtB);
  assert.equal(mLast.momentum, -last.momentum);
  const id = a[0];
  assert.equal(r.finalBoxScores.find((x) => x.playerId === id)!.team, 'A');
  assert.equal(m.finalBoxScores.find((x) => x.playerId === id)!.team, 'B');
  assert.deepEqual(mirrorSimResult(m), r);
  const named = nameTeamsInFeed(r, 'Ugi', 'Dimash');
  assert.ok(named.events[named.events.length - 1].headline.startsWith('FINAL: Ugi '));
});

test('mirrored game: plans, stars and matchups swap sides', async () => {
  const { mirrorSimResult: mirror } = await import('./simPerspective');
  const r = {
    planA: { pace: 'run', offense: 'balanced', defense: 'balanced', doubleStar: false },
    halftimePlanB: { pace: 'grind', offense: 'post', defense: 'paint', doubleStar: true },
    starA: 'a1',
    matchups: [{ team: 'A', defenderId: 'd', defenderName: 'D', offenderId: 'o', offenderName: 'O', fga: 5, fgm: 2, pts: 4, tov: 1 }],
    finalScoreA: 1, finalScoreB: 2, quarterScoresA: [0, 0, 0, 1], quarterScoresB: [0, 0, 0, 2], winner: 'B',
    mvp: { team: 'B' }, finalBoxScores: [], events: [], chemistryA: {}, chemistryB: {}, offRebA: 0, offRebB: 0, secondChancePtsA: 0, secondChancePtsB: 0, fastBreakPtsA: 0, fastBreakPtsB: 0, paintPtsA: 0, paintPtsB: 0, possessionsA: 0, possessionsB: 0,
  } as never;
  const m = mirror(r) as unknown as Record<string, unknown>;
  assert.deepEqual(m.planB, { pace: 'run', offense: 'balanced', defense: 'balanced', doubleStar: false });
  assert.equal('planA' in m, false);
  assert.equal((m.halftimePlanA as { pace: string }).pace, 'grind');
  assert.equal('halftimePlanB' in m, false);
  assert.equal(m.starB, 'a1');
  assert.equal((m.matchups as { team: string }[])[0].team, 'B');
  assert.deepEqual(mirror(mirror(r)), r);
});
