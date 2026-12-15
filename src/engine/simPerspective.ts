import type { PlayerBoxScore, SimGameResult } from '../types/game';

const flip = <T extends string>(t: T): T => (t === 'A' ? 'B' : t === 'B' ? 'A' : t) as T;
const flipBox = (b: PlayerBoxScore): PlayerBoxScore => ({ ...b, team: flip(b.team) });

/** Swaps two optional fields, leaving out any that are missing (so mirroring twice is exact). */
function swapPair<K1 extends keyof SimGameResult, K2 extends keyof SimGameResult>(r: SimGameResult, a: K1, b: K2): Partial<SimGameResult> {
  const out: Partial<SimGameResult> = {};
  if (r[b] !== undefined) (out as Record<string, unknown>)[a] = r[b];
  if (r[a] !== undefined) (out as Record<string, unknown>)[b] = r[a];
  return out;
}

/**
 * The same game seen from Team B's bench: every A and B swapped, so the screens that
 * draw "A on the left" show the viewer's own team on the left. Pure; the result is
 * only for display (save and report the original).
 */
export function mirrorSimResult(r: SimGameResult): SimGameResult {
  const {
    postPtsA: _1, postPtsB: _2, kickOutA: _3, kickOutB: _4, starA: _5, starB: _6,
    planA: _7, planB: _8, halftimePlanA: _9, halftimePlanB: _10, matchups: _11, firstHalf: _12,
    ...base
  } = r;
  return {
    ...base,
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
    ...swapPair(r, 'postPtsA', 'postPtsB'),
    ...swapPair(r, 'kickOutA', 'kickOutB'),
    ...swapPair(r, 'starA', 'starB'),
    ...swapPair(r, 'planA', 'planB'),
    ...swapPair(r, 'halftimePlanA', 'halftimePlanB'),
    ...(r.matchups ? { matchups: r.matchups.map((m) => ({ ...m, team: flip(m.team) })) } : {}),
    ...(r.firstHalf
      ? {
          firstHalf: {
            fastBreakPtsA: r.firstHalf.fastBreakPtsB,
            fastBreakPtsB: r.firstHalf.fastBreakPtsA,
            paintPtsA: r.firstHalf.paintPtsB,
            paintPtsB: r.firstHalf.paintPtsA,
            postPtsA: r.firstHalf.postPtsB,
            postPtsB: r.firstHalf.postPtsA,
            possessionsA: r.firstHalf.possessionsB,
            possessionsB: r.firstHalf.possessionsA,
            kickOutA: r.firstHalf.kickOutB,
            kickOutB: r.firstHalf.kickOutA,
          },
        }
      : {}),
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
