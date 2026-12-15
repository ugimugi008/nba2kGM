import type { PlayerBoxScore, SimGameResult } from '../types/game';

const flip = <T extends string>(t: T): T => (t === 'A' ? 'B' : t === 'B' ? 'A' : t) as T;
const flipBox = (b: PlayerBoxScore): PlayerBoxScore => ({ ...b, team: flip(b.team) });

/**
 * The same game seen from Team B's bench: every A and B swapped, so the screens that
 * draw "A on the left" show the viewer's own team on the left. Pure; the result is
 * only for display (save and report the original).
 */
export function mirrorSimResult(r: SimGameResult): SimGameResult {
  return {
    ...r,
    finalScoreA: r.finalScoreB,
    finalScoreB: r.finalScoreA,
    quarterScoresA: r.quarterScoresB,
    quarterScoresB: r.quarterScoresA,
    winner: flip(r.winner),
    mvp: flipBox(r.mvp),
    finalBoxScores: r.finalBoxScores.map(flipBox),
    chemistryA: r.chemistryB,
    chemistryB: r.chemistryA,
    offRebA: r.offRebB,
    offRebB: r.offRebA,
    secondChancePtsA: r.secondChancePtsB,
    secondChancePtsB: r.secondChancePtsA,
    fastBreakPtsA: r.fastBreakPtsB,
    fastBreakPtsB: r.fastBreakPtsA,
    paintPtsA: r.paintPtsB,
    paintPtsB: r.paintPtsA,
    possessionsA: r.possessionsB,
    possessionsB: r.possessionsA,
    events: r.events.map((e) => ({
      ...e,
      scoreA: e.scoreB,
      scoreB: e.scoreA,
      momentum: -e.momentum,
      team: flip(e.team),
      onCourtA: e.onCourtB,
      onCourtB: e.onCourtA,
      boxScores: Object.fromEntries(Object.entries(e.boxScores).map(([id, b]) => [id, flipBox(b)])),
    })),
  };
}

/** Puts the real team names into the play-by-play text ("FINAL: Team A 101 – Team B 99"). */
export function nameTeamsInFeed(r: SimGameResult, nameA: string, nameB: string): SimGameResult {
  const put = (t: string) => t.replace(/\bTeam A\b/g, nameA).replace(/\bTeam B\b/g, nameB);
  return {
    ...r,
    events: r.events.map((e) => ({ ...e, headline: put(e.headline), subtext: put(e.subtext) })),
  };
}
