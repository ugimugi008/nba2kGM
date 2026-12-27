import { fitReport, cleanRoles } from './roles';
import { tendencies } from './tendencies';
import { OFFENSE_TEXT, DEFENSE_TEXT } from './gamePlan';
import {
  ChemistryReport,
  GamePlan,
  HalfStats,
  MatchupLine,
  PlayerBoxScore,
  PlayerCard,
  Position,
  SimGameResult,
  SimPlayEvent,
  TeamLineup,
} from '../types/game';
import { canPlayPosition, getPositionMismatchPenalty } from '../data/positions';
import { getPlayerFtPct } from '../data/freeThrows';
import type { AttributeKey } from '../data/attributes';
import { attributesOf, penalizedAttributes } from './playerAttributes';
import { normalizePlan, starOf } from './gamePlan';

/** Every order of five defenders (for matchup assignments). */
const PERMS_5: number[][] = (() => {
  const out: number[][] = [];
  const go = (rest: number[], acc: number[]) => {
    if (rest.length === 0) out.push(acc);
    for (let i = 0; i < rest.length; i++) go([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, rest[i]]);
  };
  go([0, 1, 2, 3, 4], []);
  return out;
})();

const STARTER_SLOTS_ORDER: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

function buildEffectivePlayerMap(
  lineup: TeamLineup,
  playersMap: Record<string, PlayerCard>
): Record<string, PlayerCard> {
  const effective: Record<string, PlayerCard> = { ...playersMap };
  lineup.starters.forEach((pid, idx) => {
    const card = playersMap[pid];
    const slotPos = STARTER_SLOTS_ORDER[idx];
    if (!card || !slotPos) return;
    const penalty = getPositionMismatchPenalty(card, slotPos);
    if (penalty > 0) {
      effective[pid] = {
        ...card,
        ovr: Math.max(40, card.ovr - penalty),
        inside: Math.max(35, card.inside - penalty),
        shooting: Math.max(35, card.shooting - penalty),
        playmaking: Math.max(35, card.playmaking - penalty),
        defense: Math.max(35, card.defense - penalty),
        rebounding: Math.max(35, card.rebounding - penalty),
      };
    }
  });
  return effective;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) so both connected devices
 * replay the exact same SimCast sequence from a shared room seed.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateAlternatingDraftOrder(
  firstTeam: 'A' | 'B' = 'A',
  totalPicks = 26
): ('A' | 'B')[] {
  const order: ('A' | 'B')[] = [];
  const secondTeam: 'A' | 'B' = firstTeam === 'A' ? 'B' : 'A';
  for (let i = 0; i < totalPicks; i++) {
    order.push(i % 2 === 0 ? firstTeam : secondTeam);
  }
  return order;
}

export function generateSnakeDraftOrder(firstTeam: 'A' | 'B' = 'A', totalPicks = 26): ('A' | 'B')[] {
  const order: ('A' | 'B')[] = [];
  const secondTeam: 'A' | 'B' = firstTeam === 'A' ? 'B' : 'A';
  for (let i = 0; i < totalPicks; i++) {
    const round = Math.floor(i / 2);
    const pickInRound = i % 2;
    if (round % 2 === 0) {
      order.push(pickInRound === 0 ? firstTeam : secondTeam);
    } else {
      order.push(pickInRound === 0 ? secondTeam : firstTeam);
    }
  }
  return order;
}

export function buildDefaultLineup(
  rosterIds: string[],
  playersMap: Record<string, PlayerCard>
): TeamLineup {
  const cards = rosterIds
    .map((id) => playersMap[id])
    .filter((c): c is PlayerCard => Boolean(c));

  const positionsOrder: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const used = new Set<string>();
  const starters: string[] = [];

  // Fill each starting slot with primary natural fit first, then secondary position fit, then OVR fallback
  for (const targetPos of positionsOrder) {
    const primaryCandidates = cards
      .filter((c) => !used.has(c.id) && c.pos === targetPos)
      .sort((a, b) => b.ovr - a.ovr);
    if (primaryCandidates.length > 0) {
      starters.push(primaryCandidates[0].id);
      used.add(primaryCandidates[0].id);
      continue;
    }

    const secondaryCandidates = cards
      .filter((c) => !used.has(c.id) && canPlayPosition(c, targetPos))
      .sort((a, b) => b.ovr - a.ovr);
    if (secondaryCandidates.length > 0) {
      starters.push(secondaryCandidates[0].id);
      used.add(secondaryCandidates[0].id);
      continue;
    }

    const fallback = cards
      .filter((c) => !used.has(c.id))
      .sort((a, b) => b.ovr - a.ovr);
    if (fallback.length > 0) {
      starters.push(fallback[0].id);
      used.add(fallback[0].id);
    }
  }

  const bench = cards
    .filter((c) => !used.has(c.id))
    .sort((a, b) => b.ovr - a.ovr)
    .map((c) => c.id);

  const minutes: Record<string, number> = {};
  const starterMinTargets = [35, 34, 34, 33, 32]; // 168 min
  starters.forEach((id, idx) => {
    minutes[id] = starterMinTargets[idx] ?? 32;
  });

  // Remaining 72 minutes spread across top 4-5 bench players, deep reserves get 0-4
  const benchMinTargets = [20, 18, 16, 12, 6, 0, 0, 0];
  bench.forEach((id, idx) => {
    minutes[id] = benchMinTargets[idx] ?? 0;
  });

  // Ensure exact 240 total even if roster < 13
  normalizeMinutesTo240(minutes, [...starters, ...bench]);

  return {
    starters,
    bench,
    minutes,
    locked: false,
  };
}

export function normalizeMinutesTo240(
  minutes: Record<string, number>,
  orderedIds: string[]
): Record<string, number> {
  if (orderedIds.length === 0) return minutes;
  let sum = orderedIds.reduce((acc, id) => acc + Math.max(0, Math.round(minutes[id] ?? 0)), 0);
  if (sum === 240) return minutes;

  let idx = 0;
  let guard = 0;
  while (sum !== 240 && guard < 1000) {
    const id = orderedIds[idx % orderedIds.length];
    const current = minutes[id] ?? 0;
    if (sum < 240 && current < 46) {
      minutes[id] = current + 1;
      sum += 1;
    } else if (sum > 240 && current > 0) {
      minutes[id] = current - 1;
      sum -= 1;
    }
    idx += 1;
    guard += 1;
  }
  return minutes;
}

/**
 * How five players fit together on the floor, from their detailed attributes:
 *  - spacing: real shooters (Three-Point 78+ who actually shoot them) keep the paint open
 *  - ball handling: someone has to run the offense (Ball Handle + Court Vision)
 *  - rim protection: someone has to guard the paint (Interior D + Block)
 * Used for whichever five are on the floor, so bench units matter too.
 */
export interface UnitFit {
  shooters: number;
  bestHandler: number;
  rimProtection: number;
  bestPerimeterD: number;
  /** Added to the make chance of shots at the rim. */
  spacingDelta: number;
  /** Added to the turnover chance. */
  turnoverDelta: number;
  /** Added to the defense against shots at the rim (positive = harder to score). */
  rimDelta: number;
  /** Added to every shot's make chance: a real ball handler creates better looks. */
  shotQualityDelta: number;
}

export function computeUnitFit(players: { card: PlayerCard; a: Record<AttributeKey, number> }[]): UnitFit {
  if (players.length === 0) {
    return { shooters: 0, bestHandler: 0, rimProtection: 0, bestPerimeterD: 0, spacingDelta: 0, turnoverDelta: 0, rimDelta: 0, shotQualityDelta: 0 };
  }
  const shooters = players.filter((p) => p.a.threePoint >= 78 && p.card.threePtTendency >= 30).length;
  const bestHandler = Math.max(...players.map((p) => (p.a.ballHandle + p.a.vision) / 2));
  const rimProtection = Math.max(...players.map((p) => (p.a.interiorD + p.a.block) / 2));
  const bestPerimeterD = Math.max(...players.map((p) => p.a.perimeterD));
  const {creators,metrics} = fitReport(players.map(p=>p.card));
  const overlap = Math.max(0,creators-2);
  const support = Math.max(-0.025,Math.min(0.016,(metrics['Ball movement']-73)*0.001));
  const spacing = Math.max(-0.088, Math.min(0.048, (shooters-2)*0.035));
  return {
    shooters,
    bestHandler,
    rimProtection,
    bestPerimeterD,
    spacingDelta: spacing,
    turnoverDelta: overlap*0.009 + (bestHandler >= 85 ? -0.012 : bestHandler < 68 ? 0.055 : bestHandler < 74 ? 0.03 : 0),
    rimDelta: rimProtection >= 88 ? 0.04 : rimProtection < 72 ? -0.045 : 0,
    shotQualityDelta: support + spacing*0.22 - overlap*0.01 + (bestHandler >= 85 ? 0.01 : bestHandler < 68 ? -0.045 : bestHandler < 74 ? -0.025 : 0),
  };
}

function unitFitOf(ids: string[], playersMap: Record<string, PlayerCard>): UnitFit {
  return computeUnitFit(
    ids
      .map((id) => playersMap[id])
      .filter((c): c is PlayerCard => Boolean(c))
      .map((card) => ({ card, a: attributesOf(card).values }))
  );
}

export function computeTeamChemistry(
  lineup: TeamLineup,
  playersMap: Record<string, PlayerCard>
): ChemistryReport {
  const effectiveMap = buildEffectivePlayerMap(lineup, playersMap);
  const starterCards = lineup.starters
    .map((id) => effectiveMap[id])
    .filter((c): c is PlayerCard => Boolean(c));
  const allCards = [...lineup.starters, ...lineup.bench]
    .map((id) => effectiveMap[id])
    .filter((c): c is PlayerCard => Boolean(c));

  if (starterCards.length === 0) {
    return {
      chemistryScore: 50,
      offenseRating: 70,
      defenseRating: 70,
      insideRating: 70,
      shootingRating: 70,
      playmakingRating: 70,
      reboundingRating: 70,
      modifiers: [],
    };
  }

  // Weighted averages by allocated minutes
  let totalWeight = 0;
  let wInside = 0;
  let wShooting = 0;
  let wPlaymaking = 0;
  let wDefense = 0;
  let wRebounding = 0;

  for (const card of allCards) {
    const w = Math.max(1, lineup.minutes[card.id] ?? 0);
    totalWeight += w;
    wInside += card.inside * w;
    wShooting += card.shooting * w;
    wPlaymaking += card.playmaking * w;
    wDefense += card.defense * w;
    wRebounding += card.rebounding * w;
  }

  const insideRating = Math.round(wInside / totalWeight);
  const shootingRating = Math.round(wShooting / totalWeight);
  const playmakingRating = Math.round(wPlaymaking / totalWeight);
  const defenseRating = Math.round(wDefense / totalWeight);
  const reboundingRating = Math.round(wRebounding / totalWeight);
  const offenseRating = Math.round(insideRating * 0.36 + shootingRating * 0.4 + playmakingRating * 0.24);

  let chem = 74;
  const modifiers: ChemistryReport['modifiers'] = [];

  // 1. Playmaking hub check
  const maxStarterPlaymaking = Math.max(...starterCards.map((c) => c.playmaking));
  if (maxStarterPlaymaking >= 88) {
    chem += 8;
    modifiers.push({
      label: 'Floor General Orchestration',
      impact: 'positive',
      detail: 'Elite primary playmaker unlocks cleaner looks (+4% AST, -2% TOV).',
    });
  } else if (maxStarterPlaymaking < 78) {
    chem -= 10;
    modifiers.push({
      label: 'No Primary Facilitator',
      impact: 'negative',
      detail: 'Starters lack a high-IQ ball-handler, increasing iso friction.',
    });
  }

  // 2. Floor spacing: real shooters among the starters (Three-Point 78+ who shoot them)
  const starterFit = unitFitOf(lineup.starters, playersMap);
  if (starterFit.shooters >= 3) {
    chem += 7;
    modifiers.push({
      label: 'Five-Out Spacing',
      impact: 'positive',
      detail: `${starterFit.shooters} real shooters keep driving lanes open.`,
    });
  } else if (starterFit.shooters <= 1) {
    chem -= 9;
    modifiers.push({
      label: 'Crowded Paint',
      impact: 'negative',
      detail: starterFit.shooters === 0 ? 'No real 3PT shooter: defenses pack the paint.' : 'One shooter: defenses pack the paint.',
    });
  }

  // 2b. Rim protection: someone has to guard the paint
  if (starterFit.rimProtection >= 88) {
    chem += 3;
    modifiers.push({
      label: 'Rim Protector',
      impact: 'positive',
      detail: 'An elite shot-blocker makes every drive a gamble.',
    });
  } else if (starterFit.rimProtection < 60) {
    chem -= 5;
    modifiers.push({
      label: 'Open Paint',
      impact: 'negative',
      detail: 'Nobody in the starting five protects the rim.',
    });
  }

  // 3. Defensive anchor & glass protection
  const anchors = starterCards.filter((c) => c.defense >= 88);
  if (anchors.length >= 2 && reboundingRating >= 75) {
    chem += 7;
    modifiers.push({
      label: 'Defensive Spine',
      impact: 'positive',
      detail: 'Multiple stoppers and strong rebounding anchor transition defense.',
    });
  } else if (anchors.length === 0) {
    chem -= 8;
    modifiers.push({
      label: 'Porous Point-of-Attack',
      impact: 'negative',
      detail: 'No elite stopper in the starting unit to slow hot scorers.',
    });
  }

  // 4. Ball-dominant overlap check (many high-OVR low-playmaking/low-defense scorers)
  const isoHeavy = starterCards.filter((c) => c.ovr >= 92 && c.playmaking < 80 && c.defense < 82);
  if (isoHeavy.length >= 3) {
    chem -= 7;
    modifiers.push({
      label: 'Usage Overlap',
      impact: 'negative',
      detail: 'Too many ball-dominant finishers competing for one basketball.',
    });
  }

  // 5. Bench rotation balance (fatigue resilience)
  const activeBenchCount = lineup.bench.filter((id) => (lineup.minutes[id] ?? 0) >= 10).length;
  if (activeBenchCount >= 3) {
    chem += 4;
    modifiers.push({
      label: 'Deep Rotation',
      impact: 'positive',
      detail: `${activeBenchCount} trusted reserves keep fourth-quarter legs fresh.`,
    });
  } else {
    chem -= 6;
    modifiers.push({
      label: 'Short Bench Risk',
      impact: 'negative',
      detail: 'Heavy starter workload increases late-game fatigue penalties.',
    });
  }

  // 5b. Second unit: the five bench players who play most have to fit together too
  const secondUnit = [...lineup.bench]
    .filter((id) => (lineup.minutes[id] ?? 0) > 0)
    .sort((x, y) => (lineup.minutes[y] ?? 0) - (lineup.minutes[x] ?? 0))
    .slice(0, 5);
  if (secondUnit.length >= 4) {
    const benchFit = unitFitOf(secondUnit, playersMap);
    if (benchFit.bestHandler < 70) {
      chem -= 6;
      modifiers.push({
        label: 'Bench Without a Handler',
        impact: 'negative',
        detail: 'When the starters sit, nobody can run the offense.',
      });
    } else if (benchFit.shooters >= 2 && benchFit.bestHandler >= 80) {
      chem += 5;
      modifiers.push({
        label: 'Second Unit Fits',
        impact: 'positive',
        detail: 'The bench has a ball handler and shooters around him.',
      });
    }
    if (benchFit.shooters === 0) {
      chem -= 4;
      modifiers.push({
        label: 'Bench Can’t Shoot',
        impact: 'negative',
        detail: 'No real shooter in the second unit.',
      });
    }
  }

  // 6. Positional slot fit (-3 OVR for 1 pos off, -4 OVR for 2+ pos off)
  const rawStarterPenalties = lineup.starters
    .map((id, idx) => {
      const rawCard = playersMap[id];
      const slotPos = STARTER_SLOTS_ORDER[idx];
      return rawCard && slotPos ? getPositionMismatchPenalty(rawCard, slotPos) : 0;
    })
    .filter((pen) => pen > 0);

  if (rawStarterPenalties.length > 0) {
    const totalDrop = rawStarterPenalties.reduce((a, b) => a + b, 0);
    chem -= Math.min(14, totalDrop);
    modifiers.push({
      label: 'Out-of-Position Penalty',
      impact: 'negative',
      detail: `${rawStarterPenalties.length} starter${rawStarterPenalties.length > 1 ? 's' : ''} penalized (${rawStarterPenalties.map((p) => `-${p}`).join(', ')} OVR).`,
    });
  }

  chem = Math.max(35, Math.min(99, chem));

  return {
    chemistryScore: chem,
    offenseRating,
    defenseRating,
    insideRating,
    shootingRating,
    playmakingRating,
    reboundingRating,
    modifiers,
  };
}

function createInitialBox(
  player: PlayerCard,
  team: 'A' | 'B'
): PlayerBoxScore {
  return {
    playerId: player.id,
    name: player.name,
    pos: player.pos,
    editionLabel: player.editionLabel,
    team,
    minutes: 0,
    pts: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tov: 0,
    fgm: 0,
    fga: 0,
    tpm: 0,
    tpa: 0,
    pf: 0,
    ftm: 0,
    fta: 0,
    plusMinus: 0,
    stamina: 100,
    heat: 0,
  };
}

function cloneBoxMap(map: Record<string, PlayerBoxScore>): Record<string, PlayerBoxScore> {
  const copy: Record<string, PlayerBoxScore> = {};
  for (const key of Object.keys(map)) {
    copy[key] = { ...map[key] };
  }
  return copy;
}

function pickWeightedIndex(weights: number[], rng: () => number): number {
  const total = weights.reduce((a, b) => a + Math.max(0.01, b), 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0.01, weights[i]);
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function selectActiveFive(
  lineup: TeamLineup,
  boxMap: Record<string, PlayerBoxScore>,
  staminaMap: Record<string, number>,
  quarter: number,
  clockSeconds: number,
  fouls: Record<string, number> = {},
  foulTroubleAt = 99,
  garbageTime = false
): string[] {
  const allIds = [...lineup.starters, ...lineup.bench];
  if (allIds.length <= 5) return allIds;

  // Crunch time (Q4 under 4:00): lean heavily on starters unless exhausted (< 38% stamina)
  const isCrunch = quarter === 4 && clockSeconds <= 240;

  const scored = allIds.map((id) => {
    const targetMin = lineup.minutes[id] ?? 0;
    const playedMin = boxMap[id]?.minutes ?? 0;
    const stamina = staminaMap[id] ?? 100;
    const isStarter = lineup.starters.includes(id);

    if (targetMin === 0 && allIds.filter((x) => (lineup.minutes[x] ?? 0) > 0).length >= 5) {
      return { id, priority: -999 };
    }

    const minutesRemainingRatio = targetMin > 0 ? (targetMin - playedMin) / Math.max(1, targetMin) : -0.5;
    let priority = minutesRemainingRatio * 55 + (stamina - 50) * 0.55;
    if (isStarter) priority += isCrunch ? 45 : 10;
    if (!isCrunch && !isStarter && lineup.roles?.sixth===id && playedMin<targetMin) priority+=9;
    if (isCrunch && lineup.roles?.closer===id && stamina>=38 && !garbageTime) priority+=95;
    if (stamina < 48) priority -= 35;
    // Fouled out players can't return; foul trouble sits a player (not in crunch time).
    const pf = fouls[id] ?? 0;
    if (pf >= 6) return { id, priority: -9999 };
    if (pf >= foulTroubleAt && !isCrunch) priority -= 80;
    // Garbage time: the game is decided, so the starters sit and the deep bench plays.
    if (garbageTime) priority += isStarter ? -120 : 60;
    if (playedMin >= targetMin + 4 && !isCrunch) priority -= 30;
    return { id, priority };
  });

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, 5).map((s) => s.id);
}

/**
 * Runs a full deterministic 4-quarter possession-by-possession NBA 2K GM simulation.
 * Models: 5 sub-ratings, team chemistry, 3PT tendency era fidelity, offense-vs-defense
 * clash friction, fatigue curves, and hot/cold player momentum streaks.
 */
export function simulateMatchup(
  teamAIds: string[],
  teamALineup: TeamLineup,
  teamBIds: string[],
  teamBLineup: TeamLineup,
  playersMap: Record<string, PlayerCard>,
  seed: number
): SimGameResult {
  const rng = createSeededRng(seed);
  const effectiveMapA = buildEffectivePlayerMap(teamALineup, playersMap);
  const effectiveMapB = buildEffectivePlayerMap(teamBLineup, playersMap);
  const chemistryA = computeTeamChemistry(teamALineup, playersMap);
  const chemistryB = computeTeamChemistry(teamBLineup, playersMap);

  const boxMap: Record<string, PlayerBoxScore> = {};
  const staminaMap: Record<string, number> = {};
  const heatMap: Record<string, number> = {};

  for (const id of teamAIds) {
    const card = effectiveMapA[id];
    if (card) {
      boxMap[id] = createInitialBox(card, 'A');
      staminaMap[id] = 100;
      heatMap[id] = 0;
    }
  }
  for (const id of teamBIds) {
    const card = effectiveMapB[id];
    if (card) {
      boxMap[id] = createInitialBox(card, 'B');
      staminaMap[id] = 100;
      heatMap[id] = 0;
    }
  }

  let onCourtA = teamALineup.starters.slice(0, 5);
  let onCourtB = teamBLineup.starters.slice(0, 5);
  let scoreA = 0;
  let scoreB = 0;
  let momentum = 0; // -100..100
  let offRebA = 0;
  let offRebB = 0;
  let secondChancePtsA = 0;
  let secondChancePtsB = 0;
  const quarterScoresA: [number, number, number, number] = [0, 0, 0, 0];
  const quarterScoresB: [number, number, number, number] = [0, 0, 0, 0];

  const events: SimPlayEvent[] = [];
  let eventId = 1;

  const emitEvent = (
    quarter: number,
    clockSeconds: number,
    team: 'A' | 'B' | 'NEUTRAL',
    tag: SimPlayEvent['tag'],
    headline: string,
    subtext: string
  ) => {
    for (const id of Object.keys(boxMap)) {
      boxMap[id].stamina = Math.round(staminaMap[id] ?? 100);
      boxMap[id].heat = heatMap[id] ?? 0;
    }
    events.push({
      id: eventId++,
      quarter,
      clockSeconds,
      scoreA,
      scoreB,
      momentum: Math.round(momentum),
      headline,
      subtext,
      team,
      tag,
      onCourtA: [...onCourtA],
      onCourtB: [...onCourtB],
      staminaMap: { ...staminaMap },
      heatMap: { ...heatMap },
      boxScores: cloneBoxMap(boxMap),
    });
  };

  // Tip-off event
  emitEvent(
    1,
    720,
    'NEUTRAL',
    'quarter',
    'Tip-Off at Neutral Court',
    `Chemistry Check: Team A (${chemistryA.chemistryScore}) vs Team B (${chemistryB.chemistryScore})`
  );

  // ---- Detailed attributes (out-of-position starters lose skill, not size or stamina) ----
  const attrById: Record<string, Record<AttributeKey, number>> = {};
  const heightById: Record<string, number> = {};
  const loadAttrs = (lineup: TeamLineup, ids: string[]) => {
    for (const id of ids) {
      const card = playersMap[id];
      if (!card) continue;
      const slot = lineup.starters.indexOf(id);
      const penalty = slot >= 0 && slot < 5 ? getPositionMismatchPenalty(card, STARTER_SLOTS_ORDER[slot]) : 0;
      const a = penalizedAttributes(card, penalty);
      attrById[id] = a.values;
      heightById[id] = a.heightIn ?? 79;
    }
  };
  loadAttrs(teamALineup, teamAIds);
  loadAttrs(teamBLineup, teamBIds);
  const A = (c: PlayerCard) => attrById[c.id] ?? attributesOf(c).values;
  const H = (c: PlayerCard) => heightById[c.id] ?? 79;
  const avg = (cards: PlayerCard[], f: (c: PlayerCard) => number) => cards.reduce((t, c) => t + f(c), 0) / cards.length;
  const isPerimeterPlayer = (c: PlayerCard) => c.pos === 'PG' || c.pos === 'SG' || c.pos === 'SF';
  // "Feed the post" goes through big men who score inside (post game or finishing).
  const isInsideThreat = (c: PlayerCard) =>
    (c.pos === 'PF' || c.pos === 'C' || H(c) >= 81) && Math.max(A(c).postControl, A(c).finishing) >= 84;

  // ---- On-floor chemistry: whoever is actually out there, bench units included ----
  const roles = {A:cleanRoles(teamALineup,teamALineup.roles),B:cleanRoles(teamBLineup,teamBLineup.roles)};
  const unitCache = new Map<string, UnitFit>();
  const unitFit = (cards: PlayerCard[]): UnitFit => {
    const key = cards.map((c) => c.id).sort().join('|');
    let fit = unitCache.get(key);
    if (!fit) {
      fit = computeUnitFit(cards.map((c) => ({ card: c, a: A(c) })));
      unitCache.set(key, fit);
    }
    return fit;
  };

  const getRebWeight = (c: PlayerCard, offensive: boolean) => {
    const r = offensive ? A(c).offReb : A(c).defReb;
    const base = Math.pow(Math.max(15, r - 22), 1.9);
    // Size matters on the glass: 6'2" ≈ 0.78, 6'8" ≈ 1.05, 7'0" ≈ 1.23.
    const sizeMult = 0.78 + Math.max(0, Math.min(14, H(c) - 74)) * 0.045;
    return base * sizeMult * tendencies(c).rebound * (roles.A.glass===c.id||roles.B.glass===c.id?1.38:1);
  };


  // ---- Game plans (Balanced = no change); a halftime change counts from the 3rd quarter ----
  const plans = {
    A: { first: normalizePlan(teamALineup.plan), second: teamALineup.halftimePlan ? normalizePlan(teamALineup.halftimePlan) : null },
    B: { first: normalizePlan(teamBLineup.plan), second: teamBLineup.halftimePlan ? normalizePlan(teamBLineup.halftimePlan) : null },
  };
  const planOf = (team: 'A' | 'B', quarter: number): GamePlan => {
    const p = plans[team];
    return quarter >= 3 && p.second ? p.second : p.first;
  };
  const stars: Record<'A' | 'B', string | null> = { A: starOf(teamALineup, playersMap), B: starOf(teamBLineup, playersMap) };

  // ---- Matchup defense: each defender takes the scorer he guards best, the biggest threats first ----
  const threatOf = (c: PlayerCard) => Math.pow(Math.max(4, c.ovr * 0.5 + Math.max(c.inside, c.shooting) * 0.5 - 62), 1.5);
  const guardFit = (d: PlayerCard, o: PlayerCard) => {
    const da = A(d);
    const oa = A(o);
    const heightGap = H(o) - H(d);
    if (isPerimeterPlayer(o) || o.threePtTendency >= 35) {
      return da.perimeterD * 0.72 + da.speed * 0.28 - Math.max(0, oa.speed - da.speed - 8) * 0.5 - Math.max(0, heightGap - 4) * 1.5;
    }
    return da.interiorD * 0.62 + da.strength * 0.2 + da.block * 0.18 - Math.max(0, heightGap - 1) * 3;
  };
  const assignCache = new Map<string, Map<string, PlayerCard>>();
  const assignDefense = (offCards: PlayerCard[], defCards: PlayerCard[]): Map<string, PlayerCard> => {
    const key = offCards.map((c) => c.id).join(',') + '|' + defCards.map((c) => c.id).join(',');
    let m = assignCache.get(key);
    if (m) return m;
    m = new Map();
    if (offCards.length === 5 && defCards.length === 5) {
      const w = offCards.map(threatOf);
      const fit = offCards.map((o) => defCards.map((d) => guardFit(d, o)));
      let bestPerm = PERMS_5[0];
      let bestScore = -Infinity;
      for (const perm of PERMS_5) {
        let score = 0;
        for (let i = 0; i < 5; i++) score += w[i] * fit[i][perm[i]];
        if (score > bestScore) {
          bestScore = score;
          bestPerm = perm;
        }
      }
      offCards.forEach((o, i) => m!.set(o.id, defCards[bestPerm[i]]));
    } else {
      const free = [...defCards];
      for (const o of [...offCards].sort((x, y) => threatOf(y) - threatOf(x))) {
        if (free.length === 0) break;
        let bi = 0;
        for (let i = 1; i < free.length; i++) if (guardFit(free[i], o) > guardFit(free[bi], o)) bi = i;
        m.set(o.id, free[bi]);
        free.splice(bi, 1);
      }
    }
    assignCache.set(key, m);
    return m;
  };
  const matchStats: Record<string, { team: 'A' | 'B'; defId: string; offId: string; fga: number; fgm: number; pts: number; tov: number }> = {};
  const trackMatchup = (defTeam: 'A' | 'B', d: PlayerCard, o: PlayerCard, fga: number, fgm: number, pts: number, tov: number) => {
    const k = d.id + '>' + o.id;
    const row = (matchStats[k] ??= { team: defTeam, defId: d.id, offId: o.id, fga: 0, fgm: 0, pts: 0, tov: 0 });
    row.fga += fga;
    row.fgm += fgm;
    row.pts += pts;
    row.tov += tov;
  };

  // ---- Game clock & pace ----
  // Possessions run on a real 12-minute clock. Each team plays at its own speed (its players'
  // Speed and their era); the game's pace is where the two meet. About 100 possessions a team.
  const HALFCOURT_SECONDS = 14.6;
  const STAMINA_DRAIN_PER_SEC = 0.105;
  const STAMINA_RECOVER_PER_SEC = 0.198;
  const eraPace = (year: number) => (year < 1976 ? 0.06 : year < 1991 ? 0.035 : year < 2006 ? -0.035 : year < 2016 ? -0.01 : 0.01);
  const teamPace = (lineup: TeamLineup) => {
    let w = 0;
    let t = 0;
    for (const id of [...lineup.starters, ...lineup.bench]) {
      const card = playersMap[id];
      const m = lineup.minutes[id] ?? 0;
      if (!card || m <= 0) continue;
      const spd = attrById[id]?.speed ?? 70;
      t += m * (1 + (spd - 72) * 0.004 + eraPace(card.year));
      w += m;
    }
    return w > 0 ? t / w : 1;
  };
  const paceA = teamPace(teamALineup);
  const paceB = teamPace(teamBLineup);
  const gamePace = (paceA + paceB) / 2;

  // ---- Personal fouls ----
  const foulsMap: Record<string, number> = {};
  for (const id of Object.keys(boxMap)) foulsMap[id] = 0;
  let teamFoulsA = 0;
  let teamFoulsB = 0;
  const FOUL_OUT = 6;
  // A player with this many fouls sits in that quarter (not in crunch time).
  const FOUL_TROUBLE: [number, number, number, number] = [2, 3, 4, 5];
  const pendingNotes: { team: 'A' | 'B'; headline: string; subtext: string }[] = [];
  const addFoul = (defender: PlayerCard, team: 'A' | 'B', countsForTeam: boolean) => {
    foulsMap[defender.id] = (foulsMap[defender.id] ?? 0) + 1;
    boxMap[defender.id].pf = foulsMap[defender.id];
    if (countsForTeam) {
      if (team === 'A') teamFoulsA += 1;
      else teamFoulsB += 1;
    }
    if (foulsMap[defender.id] === FOUL_OUT) {
      pendingNotes.push({ team, headline: `${defender.name} fouls out`, subtext: 'Six personal fouls — he is done for the night.' });
    }
  };
  // Help defenders foul too, and a player in foul trouble plays it safe (a teammate takes the foul).
  const whoFouls = (preferred: PlayerCard, defenders: PlayerCard[], quarter: number, clock: number): PlayerCard => {
    let fouler = preferred;
    if (defenders.length > 1 && rng() < 0.3) fouler = defenders[Math.floor(rng() * defenders.length)];
    const pf = foulsMap[fouler.id] ?? 0;
    const careful = pf >= 5 || (pf >= FOUL_TROUBLE[quarter - 1] && !(quarter === 4 && clock <= 240));
    if (careful && rng() < 0.6) {
      const others = defenders.filter((d) => d.id !== fouler.id && (foulsMap[d.id] ?? 0) < 5);
      if (others.length > 0) fouler = others[Math.floor(rng() * others.length)];
    }
    if ((foulsMap[fouler.id] ?? 0) >= FOUL_OUT) {
      // Already fouled out (he leaves at the next whistle): someone else commits it.
      const others = defenders.filter((d) => (foulsMap[d.id] ?? 0) < FOUL_OUT);
      if (others.length > 0) fouler = others[Math.floor(rng() * others.length)];
    }
    return fouler;
  };
  const inBonus = (defTeam: 'A' | 'B') => (defTeam === 'A' ? teamFoulsA : teamFoulsB) >= 5;

  let fastBreakPtsA = 0;
  let fastBreakPtsB = 0;
  let paintPtsA = 0;
  let paintPtsB = 0;
  let possessionsA = 0;
  let possessionsB = 0;
  let postPtsA = 0;
  let postPtsB = 0;
  const kickOut = { A: { fga: 0, fgm: 0, pts: 0 }, B: { fga: 0, fgm: 0, pts: 0 } };

  const tipWinner: 'A' | 'B' = rng() < 0.5 ? 'A' : 'B';
  const tipLoser: 'A' | 'B' = tipWinner === 'A' ? 'B' : 'A';
  // The last possession's ending can start a fast break the other way.
  type Transition = { kind: 'steal' | 'dreb'; by: string | null; long?: boolean };
  let transition = null as Transition | null;

  const isGarbageTime = (quarter: number, clock: number) =>
    quarter === 4 && clock <= 360 && Math.abs(scoreA - scoreB) >= 18;
  const pickFive = (lineup: TeamLineup, quarter: number, clock: number) =>
    selectActiveFive(lineup, boxMap, staminaMap, quarter, clock, foulsMap, FOUL_TROUBLE[quarter - 1], isGarbageTime(quarter, clock));
  let garbageAnnounced = false;
  const needsFoulSub = (ids: string[], quarter: number, clock: number) => {
    const crunch = quarter === 4 && clock <= 240;
    return ids.some((id) => (foulsMap[id] ?? 0) >= FOUL_OUT || (!crunch && (foulsMap[id] ?? 0) >= FOUL_TROUBLE[quarter - 1]));
  };

  let firstHalf: HalfStats | null = null;
  for (let quarter = 1; quarter <= 4; quarter++) {
    if (quarter === 3) {
      firstHalf = {
        fastBreakPtsA, fastBreakPtsB, paintPtsA, paintPtsB, postPtsA, postPtsB, possessionsA, possessionsB,
        kickOutA: { ...kickOut.A },
        kickOutB: { ...kickOut.B },
      };
    }
    let clock = 720;
    teamFoulsA = 0;
    teamFoulsB = 0;
    transition = null;
    let possessionTeam: 'A' | 'B' = quarter === 1 || quarter === 4 ? tipWinner : tipLoser;

    onCourtA = quarter === 1 ? teamALineup.starters.slice(0, 5) : pickFive(teamALineup, quarter, 720);
    onCourtB = quarter === 1 ? teamBLineup.starters.slice(0, 5) : pickFive(teamBLineup, quarter, 720);

    // Quarter break stamina recovery
    if (quarter > 1) {
      for (const id of Object.keys(staminaMap)) {
        staminaMap[id] = Math.min(100, staminaMap[id] + (quarter === 3 ? 22 : quarter === 4 ? 8 : 10));
      }
      emitEvent(
        quarter,
        720,
        'NEUTRAL',
        'quarter',
        `Start of Q${quarter}`,
        quarter === 3 ? 'Halftime reset — starters regain energy.' : `Q${quarter} underway.`
      );
    }

    let nextSubAt = 720 - 115;
    while (clock > 0) {
      const offTeam = possessionTeam;
      const defTeam: 'A' | 'B' = offTeam === 'A' ? 'B' : 'A';
      const offPlan = planOf(offTeam, quarter);
      const defPlan = planOf(defTeam, quarter);
      const duties = roles[offTeam];
      if (offTeam === 'A') possessionsA += 1;
      else possessionsB += 1;

      // Substitutions about every 2 game minutes, right away for foul trouble, and once garbage time starts.
      const garbageNow = isGarbageTime(quarter, clock) && !garbageAnnounced;
      if (garbageNow) {
        garbageAnnounced = true;
        emitEvent(quarter, Math.round(clock), 'NEUTRAL', 'quarter', 'Garbage time', 'The game is decided — both coaches empty the bench.');
      }
      const timeForSubs = clock <= nextSubAt || garbageNow;
      if (timeForSubs) nextSubAt -= 115;
      if (timeForSubs || needsFoulSub(onCourtA, quarter, clock)) {
        const before = new Set(onCourtA);
        onCourtA = pickFive(teamALineup, quarter, clock);
        for (const id of before) {
          if (!onCourtA.includes(id) && (foulsMap[id] ?? 0) >= FOUL_TROUBLE[quarter - 1] && (foulsMap[id] ?? 0) < FOUL_OUT && rng() < 0.7) {
            emitEvent(quarter, Math.round(clock), 'A', 'fatigue', `${boxMap[id].name} heads to the bench in foul trouble`, `${foulsMap[id]} fouls in Q${quarter}.`);
          }
        }
      }
      if (timeForSubs || needsFoulSub(onCourtB, quarter, clock)) {
        const before = new Set(onCourtB);
        onCourtB = pickFive(teamBLineup, quarter, clock);
        for (const id of before) {
          if (!onCourtB.includes(id) && (foulsMap[id] ?? 0) >= FOUL_TROUBLE[quarter - 1] && (foulsMap[id] ?? 0) < FOUL_OUT && rng() < 0.7) {
            emitEvent(quarter, Math.round(clock), 'B', 'fatigue', `${boxMap[id].name} heads to the bench in foul trouble`, `${foulsMap[id]} fouls in Q${quarter}.`);
          }
        }
      }

      const offCourtIds = offTeam === 'A' ? onCourtA : onCourtB;
      const defCourtIds = defTeam === 'A' ? onCourtA : onCourtB;
      const offMap = offTeam === 'A' ? effectiveMapA : effectiveMapB;
      const defMap = defTeam === 'A' ? effectiveMapA : effectiveMapB;
      const offChem = offTeam === 'A' ? chemistryA.chemistryScore : chemistryB.chemistryScore;
      const defChem = defTeam === 'A' ? chemistryA.chemistryScore : chemistryB.chemistryScore;
      const offCards = offCourtIds.map((id) => offMap[id]).filter(Boolean);
      const defCards = defCourtIds.map((id) => defMap[id]).filter(Boolean);
      if (offCards.length === 0 || defCards.length === 0) {
        clock = 0;
        break;
      }
      const offScore = offTeam === 'A' ? scoreA : scoreB;
      const defScore = offTeam === 'A' ? scoreB : scoreA;

      // ---- How long this possession takes ----
      const offPace =
        ((offTeam === 'A' ? paceA : paceB) * 0.6 + gamePace * 0.4) *
        (offPlan.pace === 'run' ? 1.08 : offPlan.pace === 'grind' ? 0.92 : 1) *
        (defPlan.pace === 'run' ? 1.02 : defPlan.pace === 'grind' ? 0.98 : 1);
      const offSpeedAvg = avg(offCards, (c) => A(c).speed);
      const defSpeedAvg = avg(defCards, (c) => A(c).speed);
      let fastBreak = false;
      if (transition) {
        const base = transition.kind === 'steal' ? 0.52 : transition.long ? 0.22 : 0.17;
        const speedEdge = offSpeedAvg - defSpeedAvg;
        const planMult =
          (offPlan.pace === 'run' ? 1.48 + Math.max(-0.2, Math.min(0.45, speedEdge * 0.06)) : offPlan.pace === 'grind' ? 0.6 : 1) *
          (defPlan.pace === 'grind' ? 0.72 : defPlan.pace === 'run' ? 1.12 : 1);
        const chance = Math.max(0.03, Math.min(0.8, base * planMult * (1 + (offSpeedAvg - defSpeedAvg) * 0.03 + (offSpeedAvg - 72) * 0.012)));
        fastBreak = rng() < chance;
      }
      const lateLead = quarter === 4 && clock <= 30 && offScore > defScore;
      const lead = offScore - defScore;
      const intentional = quarter === 4 && clock <= 40 && lead >= 3 && lead <= 9;
      let duration = intentional
        ? 1 + rng() * 2
        : fastBreak
        ? 5 + rng() * 3
        : lateLead
          ? Math.min(clock, 22 + rng() * 2)
          : (HALFCOURT_SECONDS / offPace) * (0.65 + rng() * 0.7) * (offPlan.offense === 'post' ? 1.06 : 1);
      duration = Math.min(duration, clock);
      const prevTransition = transition as Transition | null;
      const stealer: string | null = prevTransition && prevTransition.kind === 'steal' ? prevTransition.by : null;
      transition = null;

      // Minutes & stamina (Stamina attribute sets how fast legs go)
      const advanceClock = (dt: number) => {
        if (dt <= 0) return;
        const allActive = new Set([...onCourtA, ...onCourtB]);
        for (const id of Object.keys(boxMap)) {
          if (allActive.has(id)) {
            boxMap[id].minutes = boxMap[id].minutes + dt / 60;
            const staminaAttr = attrById[id]?.stamina ?? 85;
            const drain = Math.max(0.8, Math.min(1.3, 1 + (85 - staminaAttr) * 0.012));
            // Heavy legs: every minute past ~32 costs more, and the 4th quarter drains harder.
            const heavyLegs = 1 + Math.max(0, boxMap[id].minutes - 32) * 0.035;
            const lateGame = quarter === 4 ? 1.15 : 1;
            // Running and pressing cost legs; grinding saves them.
            const plan = planOf(boxMap[id].team, quarter);
            const planDrain = (plan.pace === 'run' ? 1.12 : plan.pace === 'grind' ? 0.9 : 1) * (plan.defense === 'pressure' ? 1.07 : 1);
            staminaMap[id] = Math.max(15, staminaMap[id] - STAMINA_DRAIN_PER_SEC * dt * drain * heavyLegs * lateGame * planDrain);
          } else {
            staminaMap[id] = Math.min(100, staminaMap[id] + STAMINA_RECOVER_PER_SEC * dt);
          }
        }
        clock = Math.max(0, clock - dt);
      };
      advanceClock(duration);
      const now = () => Math.round(clock);

      const offFit = unitFit(offCards);
      const defFit = unitFit(defCards);

      // Unit averages
      const tired = (c: PlayerCard) => {
        const st = staminaMap[c.id] ?? 100;
        return st < 45 ? 0.86 : st < 58 ? 0.92 : 1;
      };
      const avgDefDefense = avg(defCards, (c) => c.defense * tired(c));
      const avgDefPerimeter = avg(defCards, (c) => A(c).perimeterD * tired(c));
      const avgDefInterior = avg(defCards, (c) => A(c).interiorD * tired(c));
      const avgDefSteal = avg(defCards, (c) => A(c).steal * tired(c));
      const avgOffPassing = avg(offCards, (c) => A(c).passAccuracy);
      const avgOffVision = avg(offCards, (c) => A(c).vision);
      const attack = offPlan.offense;
      const coverage = defPlan.defense;
      const bestAt = (score:(c:PlayerCard)=>number) => offCards.reduce((x,y)=>score(x)>=score(y)?x:y);
      const handler = offCards.find(c=>c.id===duties.playmaker) ?? bestAt(c=>A(c).ballHandle*0.65 + A(c).vision*0.35);
      const screener = bestAt(c=>c===handler ? -1 : A(c).strength + A(c).finishing + H(c));
      const hub = bestAt(c=>A(c).vision + A(c).passAccuracy + (c.pos==='C'||c.pos==='PF'?100:0));
      const creator = offCards.find(c=>c.id===(quarter===4 && clock<=240 ? duties.closer : duties.first)) ?? bestAt(c=>c.ovr*0.6 + A(c).ballHandle*0.45 + tendencies(c).scoring*0.45);
      const target = offCards.find(c=>c.id===duties.first) ?? offCards.find(c=>c.id===stars[offTeam]) ?? creator;
      const stopper = defCards.find(c=>c.id===roles[defTeam].stopper);
      const switches = assignDefense(offCards,defCards);
      const assignment = stopper ? new Map(switches) : switches;
      if (stopper) {
        const previous = offCards.find(c=>switches.get(c.id)===stopper);
        const original = switches.get(target.id);
        if (previous && original) assignment.set(previous.id,original);
        assignment.set(target.id,stopper);
      }
      const hubSkill = (A(hub).vision+A(hub).passAccuracy)/2 - (hub.pos==='C'||hub.pos==='PF'?0:18);
      const bound = (v:number,limit=0.04)=>Math.min(limit,Math.max(-limit,v));
      // The defense's best rim protector helps on every drive.
      const rimProtector = defCards.reduce((best, c) => {
        const v = (A(c).interiorD + A(c).block) / 2;
        return v > best.v ? { c, v } : best;
      }, { c: defCards[0], v: -1 });
      const avgDefReb = avg(defCards, (c) => A(c).defReb);
      const avgOffReb = avg(offCards, (c) => A(c).offReb);

      // Offensive rebound share (NBA range ~20-33%): offensive boards vs defensive boards, five on five.
      const offRebProb = Math.max(
        0.12,
        Math.min(
          0.4,
          0.245 + (attack==='fiveOut' ? -0.042 : 0) + (coverage==='zone'?0.025:0) +
            (avgOffReb - avgDefReb + 10) * 0.0045 +
            (offPlan.pace === 'run' ? -0.025 : 0) +
            (defPlan.defense === 'paint' ? -0.015 : 0)
        )
      );

      const creditPoints = (pts: number, momentumStep: number, secondChance: boolean, kind: 'fastbreak' | 'paint' | 'other' = 'other') => {
        if (offTeam === 'A') {
          scoreA += pts;
          quarterScoresA[quarter - 1] += pts;
          momentum = Math.min(100, momentum + momentumStep);
          if (secondChance) secondChancePtsA += pts;
          if (kind === 'fastbreak') fastBreakPtsA += pts;
          if (kind === 'paint' || kind === 'fastbreak') paintPtsA += pts;
        } else {
          scoreB += pts;
          quarterScoresB[quarter - 1] += pts;
          momentum = Math.max(-100, momentum - momentumStep);
          if (secondChance) secondChancePtsB += pts;
          if (kind === 'fastbreak') fastBreakPtsB += pts;
          if (kind === 'paint' || kind === 'fastbreak') paintPtsB += pts;
        }
        for (const id of offCourtIds) boxMap[id].plusMinus += pts;
        for (const id of defCourtIds) boxMap[id].plusMinus -= pts;
      };

      // Free throws (real season FT%); a missed last one is a live rebound.
      const shootFreeThrows = (shooter: PlayerCard, numFT: number, fatigue: number, secondChance: boolean) => {
        const seasonFtPct = getPlayerFtPct(shooter);
        const ftPct = Math.max(0.35, Math.min(0.96, seasonFtPct / 100 - fatigue * 0.45));
        let made = 0;
        let lastMissed = false;
        for (let f = 0; f < numFT; f++) {
          boxMap[shooter.id].fta += 1;
          if (rng() < ftPct) {
            boxMap[shooter.id].ftm += 1;
            made += 1;
            lastMissed = false;
          } else {
            lastMissed = true;
          }
        }
        if (made > 0) {
          boxMap[shooter.id].pts += made;
          creditPoints(made, made * 2, secondChance);
        }
        let offensiveBoard = false;
        if (lastMissed) {
          offensiveBoard = rng() < 0.12;
          const pool = offensiveBoard ? offCards : defCards;
          const reb = pool[pickWeightedIndex(pool.map((c) => getRebWeight(c, offensiveBoard)), rng)];
          boxMap[reb.id].reb += 1;
          if (offensiveBoard) {
            if (offTeam === 'A') offRebA += 1;
            else offRebB += 1;
          }
        }
        return { made, seasonFtPct, offensiveBoard, lastMissed };
      };

      // ---- Late-game intentional foul: trailing by 3-9 with under 40 seconds, foul the worst FT shooter ----
      if (intentional) {
        const target = [...offCards].sort((x, y) => getPlayerFtPct(x) - getPlayerFtPct(y))[rng() < 0.6 ? 0 : 1] ?? offCards[0];
        const fouler = whoFouls(defCards[Math.floor(rng() * defCards.length)], defCards, quarter, clock);
        addFoul(fouler, defTeam, true);
        const ft = shootFreeThrows(target, 2, 0, false);
        emitEvent(
          quarter,
          now(),
          defTeam,
          'clash',
          `Intentional foul on ${target.name}`,
          `${fouler.name} sends him to the line (${ft.seasonFtPct}% FT) — ${ft.made}/2.`
        );
        possessionTeam = ft.offensiveBoard ? offTeam : defTeam;
        continue;
      }

      // One possession = first shot plus any second chances off offensive rebounds (max 3).
      let offRebounder: PlayerCard | null = null;
      let possessionOver = false;
      let defensiveRebound = false;
      let stolenBy: string | null = null;
      let longMiss = false;
      for (let attempt = 0; attempt < 4 && !possessionOver; attempt++) {
        const secondChance = attempt > 0;
        if (secondChance) advanceClock(Math.min(clock, 4 + rng() * 4));
        const isBreak = fastBreak && attempt === 0;

        // ---- Who shoots ----
        let shooter: PlayerCard | null = null;
        let shooterIdx = 0;
        let isPutback = false;
        if (offRebounder) {
          const ra = A(offRebounder);
          const putbackProb = Math.max(
            0.12,
            Math.min(0.6, 0.2 + (ra.finishing - 75) * 0.005 + (ra.offReb - 60) * 0.004)
          );
          if (rng() < putbackProb) {
            shooter = offRebounder;
            shooterIdx = Math.max(0, offCards.indexOf(offRebounder));
            isPutback = true;
          }
        }
        if (!shooter && isBreak) {
          // The fast players run it out; the man who made the steal often finishes it himself.
          const thief: PlayerCard | undefined = stealer ? offCards.find((c) => c.id === stealer) : undefined;
          if (thief && rng() < 0.45) {
            shooter = thief;
          } else {
            const runWeights = offCards.map((c) => Math.pow(Math.max(20, A(c).speed - 40), 2) * (0.6 + A(c).finishing / 200) * tendencies(c).transition * (duties.glass===c.id?0.65:1));
            shooter = offCards[pickWeightedIndex(runWeights, rng)];
          }
          shooterIdx = Math.max(0, offCards.indexOf(shooter));
        }
        if (!shooter) {
          // Primary shooter weighted by scoring skill + OVR + heat so alpha scorers take star volume
          const shooterWeights = offCards.map((c) => {
            const stam = staminaMap[c.id] ?? 100;
            const heat = heatMap[c.id] ?? 0;
            const scoringSkill =
              Math.max(c.inside, c.shooting) * 0.55 + ((c.inside + c.shooting) / 2) * 0.45;
            const usageBase = Math.max(2, (c.ovr - 64) * 0.25 + (scoringSkill - 62) * 0.87);
            const priority = c.id===duties.first ? 1.52 : c.id===duties.second ? (offCards.some(x=>x.id===duties.first)?1.22:1.48) : 1;
            const roleUsage = priority * (c.id===duties.sixth ? 1.15:1) *
              (c.id===duties.closer && quarter===4 && clock<=240 ? 1.75:1);
            const ca = A(c);
            const profile = tendencies(c);
            const systemWeight =
              attack==='pnr' ? (c===handler ? (coverage==='blitz'?0.65:1.85) : c===screener ? (coverage==='drop'?0.8:1.85) : 0.8) :
              attack==='iso' ? (c===creator ? 2.65 : 0.77) :
              attack==='motion' ? (1+profile.assisted*1.9+profile.gravity*0.25) :
              attack==='fiveOut' ? (c.threePtTendency>=30?1.2:0.76) :
              attack==='hub' ? (c===hub?0.68:1+profile.assisted) : 1;
            const planUsage = roleUsage * profile.usage * systemWeight * (coverage==='box' && c===target ? 0.53:1) *
            (offPlan.offense === 'post' && isInsideThreat(c) ? (ca.postControl>=90 ? 1.95 : 1.35) : 1) *
            (offPlan.offense === 'threes' && ca.threePoint >= 78 && c.threePtTendency >= 30 ? 1.15 : 1) *
            (defPlan.doubleStar && c.id === stars[offTeam] ? 0.88 : 1);
          return Math.pow(usageBase, 1.78) * (1 + heat * 0.14) * (stam < 50 ? 0.8 : 1.0) * planUsage;
          });
          shooterIdx = pickWeightedIndex(shooterWeights, rng);
          shooter = offCards[shooterIdx];
        }
        let sa = A(shooter);
        // Matchup: the man assigned to him (best defenders on the biggest threats).

        const findDefender = (c: PlayerCard) =>
          assignment.get(c.id) ??
          defCards.find((d) => d.pos === c.pos) ??
          defCards.find((d) => canPlayPosition(d, c.pos)) ??
          defCards[Math.min(Math.max(0, offCards.indexOf(c)), defCards.length - 1)];
        let primaryDefender = findDefender(shooter);
        const setPlay = !isBreak && !isPutback && !secondChance;
        const screen = setPlay && (attack==='pnr' || (attack==='motion' && rng()<0.45));
        if (screen && coverage==='switch' && (shooter===handler || shooter===screener)) {
          primaryDefender = findDefender(shooter===handler ? screener : handler);
        }
        let da = A(primaryDefender);

        const shooterStam = staminaMap[shooter.id] ?? 100;
        const defStam = staminaMap[primaryDefender.id] ?? 100;
        const shooterHeat = heatMap[shooter.id] ?? 0;
        const shooterFatiguePenalty = shooterStam < 68 ? (68 - shooterStam) * 0.0036 : 0;
        const defenderFatigueBonus = defStam < 68 ? (68 - defStam) * 0.0028 : 0;

        // Offense vs Defense Clash friction (elite scorer into elite defense)
        const shooterOffRating = (shooter.inside + shooter.shooting) / 2;
        const isHeavyClash = !isBreak && shooterOffRating >= 86 && avgDefDefense >= 86;
        const clashFriction = isHeavyClash ? 0.04 + Math.max(0, avgDefDefense - 86) * 0.0035 : 0;

        // ---- What kind of shot: three, post-up, drive to the rim, or mid-range ----
        const threeMult = tendencies(shooter).three * (duties.spot===shooter.id?1.48:1) *
          (coverage==='zone'?1.27:coverage==='drop' && shooter===handler?1.4:1) *
          (attack==='fiveOut'?1.32:attack==='iso'?0.88:1) *
          (offPlan.offense === 'threes'
            ? sa.threePoint >= 80 ? 1.5 : sa.threePoint >= 75 ? 1.35 : 1.3
            : offPlan.offense === 'post' ? (isInsideThreat(shooter) ? 0.5 : 0.85) : 1) *
          (defPlan.defense === 'paint' ? (sa.threePoint >= 75 ? 1.25 : 1.05) : 1);
        const threeShare =
          isPutback || shooter.threePtTendency <= 3 ? 0 : Math.min(0.74, (shooter.threePtTendency / 155) * threeMult);
        let postShare = Math.max(
          0,
          Math.min(0.5, (sa.postControl - 62) * 0.009 + (H(shooter) - 79) * 0.012 + (sa.strength - 70) * 0.003)
        );
        // Fed down low: a big gets deep position (more post-ups, fewer jumpers; the rest at the rim).
        const fedInside = offPlan.offense === 'post' && isInsideThreat(shooter);
        if (fedInside && sa.postControl >= 80) postShare = Math.min(0.6, postShare * 1.3 + 0.04);
        else if (offPlan.offense === 'threes') postShare *= 0.8;
        const rimShare = Math.max(
          0.28,
          Math.min(0.92, 0.52 - (coverage==='paint'?0.10:0) + tendencies(shooter).drive + (sa.finishing - sa.midRange) * 0.011 + (H(shooter) - 78) * 0.012 + (fedInside ? 0.2 : 0))
        );
        let shotType: 'three' | 'mid' | 'rim' | 'post';
        if (isPutback) shotType = 'rim';
        else if (isBreak) {
          const trailer: boolean = sa.threePoint >= 78 && shooter.threePtTendency >= 30;
          shotType = trailer && rng() < 0.2 ? 'three' : 'rim';
        } else if (screen && shooter===screener && attack==='pnr' && rng()<0.78) shotType='rim';
        else if (rng() < threeShare) shotType = 'three';
        else if (rng() < postShare) shotType = 'post';
        else shotType = rng() < rimShare ? 'rim' : 'mid';

        // ---- Off a pass, or on his own? (decided before the shot: a good pass makes it easier) ----
        const teammatesOf = (c: PlayerCard) => offCards.filter((t) => t.id !== c.id);
        const passSkill = (c: PlayerCard) => A(c).vision * 0.6 + A(c).passAccuracy * 0.4;
        const pickPasser = (c: PlayerCard): PlayerCard | null => {
          const mates = teammatesOf(c);
          if (mates.length === 0) return null;
          const w = mates.map((t) => (t.id===duties.playmaker?2.2:1) * tendencies(t).pass * Math.pow(Math.max(20, passSkill(t) - 30), 2.5) * (t.pos === 'PG' ? 1.45 : passSkill(t) >= 86 ? 1.25 : 1));
          return mates[pickWeightedIndex(w, rng)];
        };
        let passer: PlayerCard | null = null;
        let openLook = false;
        let doubled = false;
        if (!isPutback) {
          const baseAssisted = isBreak ? 0.6 : shotType === 'three' ? 0.8 : shotType === 'rim' ? 0.56 : shotType === 'mid' ? 0.46 : 0.16;
          const assistedProb = Math.max(
            0.05,
            Math.min(0.96, baseAssisted + tendencies(shooter).assisted + (duties.spot===shooter.id?0.23:0) +
              (setPlay ? attack==='iso' ? -0.35 : attack==='motion'||attack==='hub'?0.22:attack==='pnr' && shooter!==handler?0.2:0 : 0) + (avgOffVision - 70) * 0.004 + (offChem - 72) * 0.002 - Math.max(0, sa.ballHandle - 80) * 0.006)
          );
          if (rng() < assistedProb) {
            if (setPlay && attack==='hub' && shooter!==hub) passer=hub;
            else if (screen && attack==='pnr' && shooter!==handler) passer=handler;
            else passer=pickPasser(shooter);
          }
        }

        // ---- Double-team: a dominant post scorer, or a star going one-on-one ----
        const starTargeted = defPlan.doubleStar && shooter.id === stars[offTeam];
        if (!isBreak && !isPutback && (!passer || (starTargeted && rng() < 0.6))) {
          const dominantPost = shotType === 'post' && sa.postControl >= 78 && (sa.strength >= 80 || H(shooter) >= 83);
          const starIso = shooter.ovr >= 94 || shooterHeat >= 2;
          const plannedDouble = defPlan.doubleStar && shooter.id === stars[offTeam];
          const autoDouble = dominantPost ? 0.3 + (sa.postControl - 78) * 0.012 : starIso ? 0.16 : 0;
          const doubleChance = plannedDouble ? Math.max(autoDouble, 0.7) : autoDouble;
          if (doubleChance > 0 && rng() < doubleChance) {
            doubled = true;
            const kickOut = Math.max(0.2, Math.min(0.85, 0.3 + (sa.vision - 70) * 0.012 + (sa.passAccuracy - 70) * 0.006));
            const mates = teammatesOf(shooter);
            if (mates.length > 0 && rng() < kickOut) {
              // Kick out to the open man: shooters first.
              const w = mates.map((t) => {
                const ta = A(t);
                const shoots = ta.threePoint >= 75 && t.threePtTendency >= 20;
                return (shoots ? 4 : 1) * Math.max(5, ta.threePoint - 40);
              });
              const receiver = mates[pickWeightedIndex(w, rng)];
              passer = shooter;
              shooter = receiver;
              shooterIdx = Math.max(0, offCards.indexOf(receiver));
              sa = A(shooter);
              primaryDefender = findDefender(shooter);
              da = A(primaryDefender);
              openLook = true;
              shotType = shooter.threePtTendency >= 15 && rng() < 0.75 ? 'three' : sa.finishing >= sa.midRange ? 'rim' : 'mid';
              if (rng() < 0.35) {
                emitEvent(
                  quarter,
                  now(),
                  offTeam,
                  'clash',
                  `${passer.name} draws the double and kicks it out`,
                  `${shooter.name} has room${shotType === 'three' ? ' behind the arc' : ''}.`
                );
              }
            }
          }
        }
        const forcedIntoDouble = doubled && !openLook;

        // ---- Fouls away from the shot: reach-ins and holds (free throws once a team is in the bonus) ----
        const reachRate = (isBreak ? 0.03 : 0.045) * (defPlan.defense === 'pressure' ? 1.6 : defPlan.defense === 'paint' ? 0.85 : 1);
        if (!isPutback && rng() < reachRate) {
          const fw = defCards.map((d) => 1 + A(d).strength / 120 + (d.pos === 'C' || d.pos === 'PF' ? 0.35 : 0) + (d.id === primaryDefender.id ? 1.2 : 0));
          const fouler = whoFouls(defCards[pickWeightedIndex(fw, rng)], defCards, quarter, clock);
          const bonus = inBonus(defTeam);
          addFoul(fouler, defTeam, true);
          if (bonus) {
            const ft = shootFreeThrows(shooter, 2, shooterFatiguePenalty, secondChance);
            if (ft.made === 2 && rng() < 0.18) {
              emitEvent(quarter, now(), offTeam, 'score', `${shooter.name} cashes in at the line`, `In the bonus · ${ft.seasonFtPct}% season FT`);
            }
            if (ft.offensiveBoard) {
              offRebounder = null;
              continue;
            }
            defensiveRebound = ft.lastMissed;
            possessionOver = true;
            break;
          }
          advanceClock(Math.min(clock, 2));
        }

        // ---- Turnover: the defense's hands against the handler and the passer ----
        const ballSecurity = passer
          ? A(passer).passAccuracy * 0.45 + sa.ballHandle * 0.2 + avgOffPassing * 0.35
          : sa.ballHandle * 0.5 + avgOffPassing * 0.5;
        const pressure = avgDefSteal * 0.6 + da.steal * 0.4;
        // Ball pressure hurts shaky handlers most; elite ones barely notice.
        const handleSkill = passer ? A(passer).passAccuracy * 0.5 + sa.ballHandle * 0.5 : sa.ballHandle;
        const planTov =
          (setPlay && coverage==='blitz' ? 0.022 + bound((77-A(handler).passAccuracy)*0.0015,0.02) : 0) +
          (setPlay && attack==='motion' ? bound((76-avgOffPassing)*0.002) : 0) +
          (setPlay && attack==='hub' ? bound((78-hubSkill)*0.002) : 0) +
          (setPlay && attack==='iso' ? bound((83-sa.ballHandle)*0.001) : 0) +
          (defPlan.defense === 'pressure' ? 0.006 + Math.max(0, 78 - handleSkill) * 0.0028 : 0) +
          (offPlan.pace === 'run' ? 0.006 : offPlan.pace === 'grind' ? -0.008 : 0);
        const tovProb =
          Math.max(
            0.05,
            Math.min(
              0.24,
              0.142 +
                (pressure - 61) * 0.0016 -
                (ballSecurity - 68) * 0.0016 +
                (75 - offChem) * 0.001 +
                offFit.turnoverDelta +
                (isHeavyClash ? 0.015 : 0) +
                (forcedIntoDouble ? (defPlan.doubleStar ? 0.09 : 0.06) : 0) +
                planTov +
                shooterFatiguePenalty * 0.4
            )
          ) * (isPutback ? 0.35 : isBreak ? 0.55 : secondChance ? 0.7 : 1);

        if (rng() < tovProb) {
          // A bad pass is on the passer; otherwise the ball handler coughed it up.
          const culprit = passer && rng() < 0.55 ? passer : shooter;
          boxMap[culprit.id].tov += 1;
          if (!isBreak && !isPutback && culprit === shooter) trackMatchup(defTeam, primaryDefender, shooter, 0, 0, 0, 1);
          const stealShare = Math.max(0.4, Math.min(0.85, 0.6 + (pressure - 61) * 0.005 + (defPlan.defense === 'pressure' ? 0.08 : 0)));
          if (rng() < stealShare) {
            const stealerWeights = defCards.map((d) => Math.pow(Math.max(15, A(d).steal - 25), 1.7) * (d.id === primaryDefender.id ? 1.4 : 1));
            const thief = defCards[pickWeightedIndex(stealerWeights, rng)];
            boxMap[thief.id].stl += 1;
            stolenBy = thief.id;
            momentum = Math.max(-100, Math.min(100, momentum + (defTeam === 'A' ? 8 : -8)));
            if (isHeavyClash || rng() < 0.28) {
              emitEvent(
                quarter,
                now(),
                defTeam,
                'clash',
                culprit === passer ? `${thief.name} picks off ${culprit.name}'s pass!` : `${thief.name} strips ${culprit.name}!`,
                `Quick hands: ${thief.editionLabel} (${A(thief).steal} STL) jumps the play.`
              );
            }
          } else if (rng() < 0.28) {
            // Offensive foul: a personal foul on the ball handler (not a team foul).
            if ((foulsMap[culprit.id] ?? 0) < FOUL_OUT) addFoul(culprit, offTeam, false);
            if (rng() < 0.3) {
              emitEvent(quarter, now(), defTeam, 'clash', `Charge! ${primaryDefender.name} takes it`, `Offensive foul on ${culprit.name}.`);
            }
          }
          possessionOver = true;
          break;
        }

        // ---- Shooting foul: drives and post-ups draw contact, stars draw more ----
        const starFoulDraw = Math.max(0, shooter.ovr - 85) * 0.0032;
        const foulProb =
          shotType === 'three'
            ? 0.026 + starFoulDraw * 0.6
            : shotType === 'mid'
              ? 0.045 + starFoulDraw
              : shotType === 'post'
                ? Math.min(0.24, 0.11 + (sa.postControl - 75) * 0.0012 + (sa.strength - 70) * 0.0012 + starFoulDraw + (defPlan.defense === 'paint' ? 0.01 : 0) + (fedInside ? 0.03 : 0))
                : Math.min(
                    0.3,
                    0.115 + (sa.finishing - 80) * 0.0018 + (sa.strength - 67) * 0.0008 + starFoulDraw + (isPutback ? 0.03 : 0) + (isBreak ? 0.04 : 0) +
                      (defPlan.defense === 'pressure' && !isBreak ? 0.012 : 0) +
                      (fedInside && !openLook ? 0.02 : 0)
                  );
        if (rng() < foulProb + tendencies(shooter).contact * (shotType==='three'?0.4:1)) {
          const fouler = whoFouls(shotType === 'rim' && !isBreak && rng() < 0.3 ? rimProtector.c : primaryDefender, defCards, quarter, clock);
          addFoul(fouler, defTeam, true);
          const numFT = shotType === 'three' ? 3 : 2;
          const ft = shootFreeThrows(shooter, numFT, shooterFatiguePenalty, secondChance);
          if (ft.made === numFT || rng() < 0.45) {
            const ftHeadline =
              ft.made === numFT
                ? `${shooter.name} hits ${ft.made}/${numFT} FT`
                : ft.made > 0
                  ? `${shooter.name} splits ${ft.made} of ${numFT} at the line`
                  : `${shooter.name} misses ${numFT === 2 ? 'both' : `all ${numFT}`} FTs`;
            emitEvent(
              quarter,
              now(),
              offTeam,
              'score',
              ftHeadline,
              `Draws shooting foul on ${fouler.name} (${foulsMap[fouler.id]} PF) · ${ft.seasonFtPct}% season FT${isPutback ? ' (on the putback)' : isBreak ? ' (on the break)' : ''}`
            );
          }
          if (ft.offensiveBoard) {
            offRebounder = null;
            continue;
          }
          defensiveRebound = ft.lastMissed;
          possessionOver = true;
          break;
        }

        // ---- Make probability: the matching skill against the matching defense ----
        let baseMake: number;
        let skillDelta: number;
        let defenseDelta: number;
        if (isBreak && shotType === 'rim') {
          // Fast break: few defenders back; the fastest of them can still chase it down.
          const chaser = Math.max(...defCards.map((d) => A(d).speed));
          baseMake = 0.68;
          skillDelta = (sa.finishing - 80) * 0.003 + (sa.vertical - 73) * 0.001 + (sa.speed - chaser) * 0.002;
          defenseDelta = 0;
        } else if (shotType === 'three') {
          baseMake = 0.308;
          skillDelta = (sa.threePoint - 80) * 0.0042;
          defenseDelta = (da.perimeterD * 0.5 + avgDefPerimeter * 0.5 - 70) * 0.0026;
        } else if (shotType === 'mid') {
          const manD = isPerimeterPlayer(shooter) ? da.perimeterD : (da.perimeterD + da.interiorD) / 2;
          baseMake = 0.385;
          skillDelta = (sa.midRange - 80) * 0.0042 + offFit.spacingDelta * 0.4;
          defenseDelta = (manD * 0.55 + avgDefPerimeter * 0.45 - 70) * 0.0028;
        } else if (shotType === 'post') {
          // Post-up: Post Game, strength and size against the man on him.
          baseMake = 0.45;
          skillDelta =
            (sa.postControl - 75) * 0.0038 +
            (sa.strength - da.strength) * 0.0012 +
            (H(shooter) - H(primaryDefender)) * 0.006 +
            offFit.spacingDelta * 0.5;
          defenseDelta = (da.interiorD * 0.6 + rimProtector.v * 0.15 + avgDefInterior * 0.25 - 68) * 0.003;
        } else {
          baseMake = 0.548 + (isPutback ? 0.04 : 0);
          skillDelta =
            (sa.finishing - 82) * 0.0045 +
            (sa.vertical - 73) * 0.0008 +
            (sa.strength - da.strength) * 0.0006 +
            (H(shooter) - H(primaryDefender)) * 0.0035 +
            offFit.spacingDelta;
          defenseDelta =
            (da.interiorD * 0.4 + rimProtector.v * 0.35 + avgDefInterior * 0.25 - 66) * 0.0032 + defFit.rimDelta;
        }
        // A good pass makes the shot easier; going alone leans on the handle.
        const creationDelta = passer
          ? 0.025 + (passSkill(passer) - 75) * 0.0007 + (shotType === 'three' ? 0.01 : 0)
          : isPutback || isBreak
            ? 0
            : (sa.ballHandle - 75) * 0.0005 - 0.02;
        // The game plans: sagging into the paint leaves shooters open; pressure gets beaten off the dribble.
        let planDelta = 0;
        if (!isBreak && !isPutback) {
          const speedEdge = offSpeedAvg - defSpeedAvg;
          const inside = shotType==='rim'||shotType==='post';
          const gravity = offCards.reduce((v,c)=>v+(c===shooter?0:tendencies(c).gravity),0);
          if (inside) planDelta += Math.min(0.016,gravity*0.008);
          if (attack==='motion') planDelta += passer ? bound((avgOffPassing-70)*0.002) : -0.018;
          if (attack==='hub') planDelta += passer===hub ? bound((hubSkill-75)*0.0025) : -0.01;
          if (attack==='iso') planDelta += shooter===creator ? bound((sa.ballHandle-da.perimeterD)*0.0016) : -0.016;
          if (attack==='fiveOut') planDelta += bound((offFit.shooters-3.5)*(inside?0.026:0.012));
          if (screen && attack==='pnr') planDelta += bound((A(handler).vision+A(screener).finishing-155)*0.001);
          if (coverage==='switch') {
            if (screen) planDelta += bound((inside ? H(shooter)-H(primaryDefender) : (sa.speed-da.speed)*0.4)*0.005)-0.023;
            else planDelta += bound((76-avgDefPerimeter)*0.001,0.018);
          }
          if (coverage==='drop') planDelta += inside ? -0.045 : shooter===handler?0.05:0.012;
          if (coverage==='zone') planDelta += inside ? -0.055 : shotType==='three' && passer?0.036:0.009;
          if (coverage==='blitz') planDelta += shooter===handler ? -0.055 : passer ? 0.04 : 0.012;
          if (coverage==='box') planDelta += shooter===target ? -0.045 : 0.023;
          // Early offense: running beats a slower defense down the floor; grinding means late-clock shots,
          // and a grinding defense takes away a faster team's early looks.
          if (offPlan.pace === 'run') planDelta += Math.max(-0.025, Math.min(0.025, speedEdge * 0.003));
          else if (offPlan.pace === 'grind') planDelta -= 0.006;
          if (defPlan.pace === 'grind' && speedEdge > 0) planDelta -= Math.min(0.02, speedEdge * 0.003);
          // Let it fly: spacing pays off with real shooters on the floor and backfires without them.
          if (offPlan.offense === 'threes') planDelta += Math.max(-0.03, Math.min(0.03, (offFit.shooters - 2.5) * 0.012));
          // Feed the post: an elite big draws the defense in and the offense runs through him.
          if (offPlan.offense === 'post') {
            const bestInside = Math.max(0, ...offCards.filter(isInsideThreat).map((c) => Math.max(A(c).postControl, A(c).finishing)));
            const postFit = bestInside === 0 ? -0.018 : Math.max(-0.018, Math.min(0.025, (bestInside - 92) * 0.003));
            planDelta += defPlan.defense === 'paint' && postFit > 0 ? postFit * 0.5 : postFit;
          }
          if (shotType === 'three') {
            planDelta +=
              defPlan.defense === 'paint' ? 0.015 + Math.max(0, sa.threePoint - 75) * 0.0035 : defPlan.defense === 'pressure' ? -0.008 : 0;
            if (offPlan.offense === 'threes' && sa.threePoint < 75) planDelta -= 0.03;
          } else if (shotType === 'mid') {
            planDelta += defPlan.defense === 'paint' ? 0.005 : defPlan.defense === 'pressure' ? 0.005 + Math.max(0, sa.ballHandle - 75) * 0.001 : 0;
          } else if (shotType === 'post') {
            planDelta += defPlan.defense === 'paint' ? -0.05 : 0;
          } else {
            // Drives: the sag walls off the rim; pressure gets beaten off the dribble (worse against great handlers).
            planDelta += defPlan.defense === 'paint' ? -0.05 : defPlan.defense === 'pressure' ? 0.006 + Math.max(0, sa.ballHandle - 75) * 0.0025 : 0;
          }
        }
        const openDelta = openLook ? (defPlan.doubleStar ? 0.08 : 0.06) : 0;
        if (openLook) defenseDelta *= defPlan.doubleStar ? 0.4 : 0.5;
        const forcedDelta = forcedIntoDouble ? (defPlan.doubleStar ? -0.12 : -0.08) : 0;
        const chemDelta = (offChem - defChem) * 0.00155 + offFit.shotQualityDelta +
          (shotType==='three' && defFit.bestPerimeterD<75 ? 0.024:0);
        const heatDelta = shooterHeat * 0.022;
        // Score effects: a big lead breeds a little complacency, a big deficit some urgency.
        const lead = (offTeam === 'A' ? scoreA - scoreB : scoreB - scoreA);
        const scoreEffect = lead >= 10 ? -Math.min(0.05, (lead - 10) * 0.0032) : lead <= -10 ? Math.min(0.035, (-lead - 10) * 0.0025) : 0;

        const makeProb = Math.max(
          0.16,
          Math.min(
            0.82,
            baseMake + skillDelta - defenseDelta + chemDelta + heatDelta + creationDelta + openDelta + forcedDelta + scoreEffect + planDelta -
              shooterFatiguePenalty + defenderFatigueBonus - clashFriction
          )
        );

        const isThree: boolean = shotType === 'three';
        boxMap[shooter.id].fga += 1;
        if (isThree) boxMap[shooter.id].tpa += 1;
        const guarded = !isBreak && !isPutback && !openLook;
        if (openLook) kickOut[offTeam].fga += 1;

        if (rng() < makeProb) {
          const pts = isThree ? 3 : 2;
          if (guarded) trackMatchup(defTeam, primaryDefender, shooter, 1, 1, pts, 0);
          if (openLook) {
            kickOut[offTeam].fgm += 1;
            kickOut[offTeam].pts += pts;
          }
          if (shotType === 'post' && !isBreak) {
            if (offTeam === 'A') postPtsA += pts;
            else postPtsB += pts;
          }
          boxMap[shooter.id].fgm += 1;
          if (isThree) boxMap[shooter.id].tpm += 1;
          boxMap[shooter.id].pts += pts;
          const kind = isBreak ? 'fastbreak' : shotType === 'rim' || shotType === 'post' ? 'paint' : 'other';
          creditPoints(pts, isThree ? 11 : 7, secondChance, kind);
          if (passer) boxMap[passer.id].ast += 1;

          // And-1 (real season FT%)
          const andOneProb =
            shotType === 'three'
              ? 0.015
              : shotType === 'mid'
                ? 0.03
                : 0.1 + Math.max(0, sa.finishing - 82) * 0.002 + Math.max(0, sa.strength - 75) * 0.001 + (shotType === 'post' ? 0.01 : 0);
          let andOneLabel = '';
          if (rng() < andOneProb) {
            addFoul(whoFouls(primaryDefender, defCards, quarter, clock), defTeam, true);
            const ft = shootFreeThrows(shooter, 1, shooterFatiguePenalty, secondChance);
            andOneLabel = ft.made ? ' + AND-1 FT!' : ' (missed And-1 FT)';
            if (ft.offensiveBoard) {
              // rare: keep it simple, the defense still gets the ball next
            }
          }

          const prevHeat = heatMap[shooter.id] ?? 0;
          heatMap[shooter.id] = Math.min(3, prevHeat + 1);

          const shotWords = isBreak
            ? shotType === 'three'
              ? 'buries the trailing three in transition'
              : 'finishes the fast break'
            : shotType === 'three'
              ? openLook
                ? 'knocks down the open three'
                : 'drills a 3-pointer'
              : shotType === 'post'
                ? 'scores on the post-up'
                : shotType === 'mid'
                  ? 'hits the mid-range jumper'
                  : 'finishes at the rim';
          const justHeatedUp = prevHeat === 1 && heatMap[shooter.id] === 2;
          if (justHeatedUp) {
            emitEvent(
              quarter,
              now(),
              offTeam,
              'hot',
              `${shooter.name} is HEATING UP!${andOneLabel}`,
              `${shooter.editionLabel} catches fire${passer ? ` off a feed from ${passer.name}` : ''}.`
            );
          } else if (isPutback) {
            emitEvent(
              quarter,
              now(),
              offTeam,
              'score',
              `${shooter.name} cleans the glass and puts it back (+${pts})${andOneLabel}`,
              `Second-chance points · ${shooter.editionLabel} (${sa.offReb} OREB)`
            );
          } else if (isBreak) {
            emitEvent(
              quarter,
              now(),
              offTeam,
              'score',
              `Fast break! ${shooter.name} ${shotWords} (+${pts})${andOneLabel}`,
              passer ? `Ahead of the pack off ${passer.name}'s outlet.` : `${shooter.editionLabel} (${sa.speed} SPD) beats everyone down the floor.`
            );
          } else if (shooterStam < 42 && rng() < 0.35) {
            emitEvent(
              quarter,
              now(),
              offTeam,
              'fatigue',
              `${shooter.name} battles through fatigue (${Math.round(shooterStam)}%)`,
              `Drains the ${isThree ? 'deep 3PT' : 'contested bucket'} despite heavy minutes${andOneLabel}.`
            );
          } else if (isThree || shotType === 'post' || andOneLabel || secondChance || rng() < 0.42) {
            emitEvent(
              quarter,
              now(),
              offTeam,
              'score',
              `${shooter.name} ${shotWords} (+${pts})${andOneLabel}`,
              setPlay && (['pnr','motion','iso','fiveOut','hub'].includes(attack)||['switch','drop','zone','blitz','box'].includes(coverage))
                ? OFFENSE_TEXT[attack].label+' vs '+DEFENSE_TEXT[coverage].label+(passer?' · Assist by '+passer.name:' · Guarded by '+primaryDefender.name)
                : secondChance && offRebounder
                ? `Second chance after ${offRebounder.name}'s offensive rebound${passer ? ` · assisted by ${passer.name}` : ''}`
                : shotType === 'post'
                  ? `${shooter.editionLabel} (${sa.postControl} POST) works ${primaryDefender.name} down low${passer ? ` · entry from ${passer.name}` : ''}.`
                  : passer
                    ? `Assisted by ${passer.name} · ${shooter.editionLabel}`
                    : `${shooter.editionLabel} creates off the dribble.`
            );
          }
          possessionOver = true;
          break;
        }

        // ---- Miss: possible block, heat cool-down, rebound ----
        if (guarded) trackMatchup(defTeam, primaryDefender, shooter, 1, 0, 0, 0);
        const prevHeat = heatMap[shooter.id] ?? 0;
        heatMap[shooter.id] = Math.max(-3, prevHeat - 1);

        const bestBlock = Math.max(...defCards.map((d) => A(d).block));
        const blockChance: number =
          shotType === 'three'
            ? 0.012
            : isBreak
              ? 0.06
              : shotType === 'mid'
                ? Math.max(0.02, Math.min(0.09, 0.04 + (bestBlock - 70) * 0.0012))
                : shotType === 'post'
                  ? Math.max(0.04, Math.min(0.2, 0.09 + (bestBlock - 70) * 0.003 - (H(shooter) - 82) * 0.004))
                  : Math.max(
                      0.05,
                      Math.min(0.36, 0.185 + (bestBlock - 70) * 0.0045 - (sa.finishing - 80) * 0.0015 - (H(shooter) - 79) * 0.004)
                    );
        let blockedBy: PlayerCard | null = null;
        if (rng() < blockChance) {
          const blkWeights: number[] = defCards.map((d): number => {
            const db = A(d);
            if (isBreak) return Math.pow(Math.max(10, db.speed - 40), 2) * Math.max(10, db.block - 25);
            const near: number = shotType === 'rim' ? 1 : d.id === primaryDefender.id ? 2.2 : 0.6;
            return Math.pow(Math.max(8, db.block - 25), 2) * (0.7 + db.vertical / 230) * (0.8 + Math.max(0, H(d) - 74) * 0.03) * near;
          });
          blockedBy = defCards[pickWeightedIndex(blkWeights, rng)];
          boxMap[blockedBy.id].blk += 1;
        }

        // A double-team rotation leaves the glass open.
        const isOffReb: boolean = rng() < (offRebProb + (doubled ? 0.03 : 0)) * (blockedBy ? 0.85 : 1) * (isBreak ? 0.7 : 1);
        const rebPool: PlayerCard[] = isOffReb ? offCards : defCards;
        const rebWeights = rebPool.map((c) => getRebWeight(c, isOffReb));
        const rebounder: PlayerCard = rebPool[pickWeightedIndex(rebWeights, rng)];
        boxMap[rebounder.id].reb += 1;

        const justWentCold = prevHeat === -1 && heatMap[shooter.id] === -2;
        if (blockedBy) {
          momentum = Math.max(-100, Math.min(100, momentum + (defTeam === 'A' ? 7 : -7)));
          emitEvent(
            quarter,
            now(),
            defTeam,
            'clash',
            isBreak ? `${blockedBy.name} chases down ${shooter.name}!` : `${blockedBy.name} rejects ${shooter.name}!`,
            `${blockedBy.editionLabel} (${A(blockedBy).block} BLK) wins the ${shotType === 'rim' || shotType === 'post' ? 'rim clash' : 'contest'}.`
          );
        } else if (justWentCold) {
          emitEvent(
            quarter,
            now(),
            defTeam,
            'cold',
            `${shooter.name} goes ICE COLD`,
            `${primaryDefender.name}'s pressure forces another miss; ${rebounder.name} boards.`
          );
        } else if (forcedIntoDouble && rng() < 0.4) {
          emitEvent(quarter, now(), defTeam, 'clash', `The double-team gets ${shooter.name}`, `Forced into a tough look — ${rebounder.name} clears.`);
        } else if (isHeavyClash && rng() < 0.3) {
          emitEvent(
            quarter,
            now(),
            defTeam,
            'clash',
            `Lockdown stop by ${primaryDefender.name}`,
            `Elite defense forces tough ${isThree ? 'contested 3PT' : 'contested look'} — ${rebounder.name} clears.`
          );
        }

        if (!isOffReb) {
          defensiveRebound = true;
          longMiss = isThree && !blockedBy;
          possessionOver = true;
          break;
        }
        if (offTeam === 'A') offRebA += 1;
        else offRebB += 1;
        offRebounder = rebounder;
      }

      // Notes that came up during the play (foul-outs)
      while (pendingNotes.length > 0) {
        const n = pendingNotes.shift()!;
        emitEvent(quarter, now(), n.team, 'fatigue', n.headline, n.subtext);
      }

      // Next possession goes the other way; a steal or a defensive board can start a break.
      transition = stolenBy ? { kind: 'steal', by: stolenBy } : defensiveRebound ? { kind: 'dreb', by: null, long: longMiss } : null;
      possessionTeam = defTeam;
      if (clock < 1) clock = 0;
    }
  }

  // Tiebreaker clutch possession if tied after Q4
  if (scoreA === scoreB) {
    const winnerTeam: 'A' | 'B' = rng() < 0.5 ? 'A' : 'B';
    const clutchUnit = winnerTeam === 'A' ? onCourtA : onCourtB;
    const clutchCard =
      clutchUnit.map((id) => playersMap[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
    if (clutchCard) {
      boxMap[clutchCard.id].fga += 1;
      boxMap[clutchCard.id].fgm += 1;
      boxMap[clutchCard.id].pts += 2;
    }
    if (winnerTeam === 'A') {
      scoreA += 2;
      quarterScoresA[3] += 2;
    } else {
      scoreB += 2;
      quarterScoresB[3] += 2;
    }
    emitEvent(
      4,
      0,
      winnerTeam,
      'score',
      `BUZZER-BEATER! ${clutchCard?.name ?? 'Star'} seals it (+2)`,
      'Clutch final possession breaks the deadlock!'
    );
  }

  emitEvent(
    4,
    0,
    scoreA > scoreB ? 'A' : 'B',
    'quarter',
    `FINAL: Team A ${scoreA} – Team B ${scoreB}`,
    `Team ${scoreA > scoreB ? 'A' : 'B'} takes the neutral-floor victory.`
  );

  // Round minutes cleanly for box score display
  const finalBoxScores = Object.values(boxMap).map((b) => ({
    ...b,
    minutes: Math.round(b.minutes),
  }));

  // Key matchups: each team's two busiest scorers and the man who guarded them most.
  const matchups: MatchupLine[] = [];
  for (const team of ['A', 'B'] as const) {
    const rows = Object.values(matchStats).filter((r) => r.team === team);
    const byOffender = new Map<string, number>();
    for (const r of rows) byOffender.set(r.offId, (byOffender.get(r.offId) ?? 0) + r.fga + r.tov);
    const top = [...byOffender.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2);
    for (const [offId] of top) {
      const main = rows.filter((r) => r.offId === offId).sort((x, y) => y.fga + y.tov - (x.fga + x.tov))[0];
      if (!main || main.fga < 4) continue;
      matchups.push({
        team,
        defenderId: main.defId,
        defenderName: boxMap[main.defId]?.name ?? '',
        offenderId: offId,
        offenderName: boxMap[offId]?.name ?? '',
        fga: main.fga,
        fgm: main.fgm,
        pts: main.pts,
        tov: main.tov,
      });
    }
  }

  const winner: 'A' | 'B' = scoreA > scoreB ? 'A' : 'B';
  const winnerStats = finalBoxScores.filter((b) => b.team === winner);
  const mvp =
    winnerStats.sort(
      (a, b) =>
        b.pts + b.reb * 1.2 + b.ast * 1.4 + b.stl * 2 + b.blk * 2 -
        (a.pts + a.reb * 1.2 + a.ast * 1.4 + a.stl * 2 + a.blk * 2)
    )[0] ?? finalBoxScores[0];

  return {
    seed,
    finalScoreA: scoreA,
    finalScoreB: scoreB,
    quarterScoresA,
    quarterScoresB,
    winner,
    mvp,
    events,
    finalBoxScores,
    chemistryA,
    chemistryB,
    offRebA,
    offRebB,
    secondChancePtsA,
    secondChancePtsB,
    fastBreakPtsA,
    fastBreakPtsB,
    paintPtsA,
    paintPtsB,
    possessionsA,
    possessionsB,
    postPtsA,
    postPtsB,
    kickOutA: kickOut.A,
    kickOutB: kickOut.B,
    starA: stars.A,
    starB: stars.B,
    planA: plans.A.first,
    planB: plans.B.first,
    ...(plans.A.second ? { halftimePlanA: plans.A.second } : {}),
    ...(plans.B.second ? { halftimePlanB: plans.B.second } : {}),
    matchups,
    ...(firstHalf ? { firstHalf } : {}),
  };
}
