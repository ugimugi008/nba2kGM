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
