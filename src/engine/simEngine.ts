import {
  ChemistryReport,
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
  return {
    shooters,
    bestHandler,
    rimProtection,
    bestPerimeterD,
    spacingDelta: Math.max(-0.065, Math.min(0.04, (shooters - 2) * 0.026)),
    turnoverDelta: bestHandler >= 85 ? -0.012 : bestHandler < 68 ? 0.045 : bestHandler < 74 ? 0.025 : 0,
    rimDelta: rimProtection >= 88 ? 0.03 : rimProtection < 60 ? -0.04 : 0,
    shotQualityDelta: bestHandler >= 85 ? 0.01 : bestHandler < 68 ? -0.045 : bestHandler < 74 ? -0.025 : 0,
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

  // ---- On-floor chemistry: whoever is actually out there, bench units included ----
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
    return base * sizeMult;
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

  const tipWinner: 'A' | 'B' = rng() < 0.5 ? 'A' : 'B';
  const tipLoser: 'A' | 'B' = tipWinner === 'A' ? 'B' : 'A';
  // The last possession's ending can start a fast break the other way.
  let transition: { kind: 'steal' | 'dreb'; by: string | null } | null = null;

  const isGarbageTime = (quarter: number, clock: number) =>
    quarter === 4 && clock <= 360 && Math.abs(scoreA - scoreB) >= 18;
  const pickFive = (lineup: TeamLineup, quarter: number, clock: number) =>
    selectActiveFive(lineup, boxMap, staminaMap, quarter, clock, foulsMap, FOUL_TROUBLE[quarter - 1], isGarbageTime(quarter, clock));
  let garbageAnnounced = false;
  const needsFoulSub = (ids: string[], quarter: number, clock: number) => {
    const crunch = quarter === 4 && clock <= 240;
    return ids.some((id) => (foulsMap[id] ?? 0) >= FOUL_OUT || (!crunch && (foulsMap[id] ?? 0) >= FOUL_TROUBLE[quarter - 1]));
  };

  for (let quarter = 1; quarter <= 4; quarter++) {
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
      const offPace = (offTeam === 'A' ? paceA : paceB) * 0.6 + gamePace * 0.4;
      const offSpeedAvg = avg(offCards, (c) => A(c).speed);
      const defSpeedAvg = avg(defCards, (c) => A(c).speed);
      let fastBreak = false;
      if (transition) {
        const base = transition.kind === 'steal' ? 0.52 : 0.17;
        const chance = Math.max(0.03, Math.min(0.75, base * (1 + (offSpeedAvg - defSpeedAvg) * 0.03 + (offSpeedAvg - 72) * 0.012)));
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
          : (HALFCOURT_SECONDS / offPace) * (0.65 + rng() * 0.7);
      duration = Math.min(duration, clock);
      const stealer = transition?.kind === 'steal' ? transition.by : null;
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
            staminaMap[id] = Math.max(15, staminaMap[id] - STAMINA_DRAIN_PER_SEC * dt * drain * heavyLegs * lateGame);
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
      // The defense's best rim protector helps on every drive.
      const rimProtector = defCards.reduce((best, c) => {
        const v = (A(c).interiorD + A(c).block) / 2;
        return v > best.v ? { c, v } : best;
      }, { c: defCards[0], v: -1 });
      const avgDefReb = avg(defCards, (c) => A(c).defReb);
      const avgOffReb = avg(offCards, (c) => A(c).offReb);

      // Offensive rebound share (NBA range ~20-33%): offensive boards vs defensive boards, five on five.
      const offRebProb = Math.max(0.14, Math.min(0.38, 0.245 + (avgOffReb - avgDefReb + 10) * 0.0045));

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
          const thief = stealer ? offCards.find((c) => c.id === stealer) : undefined;
          if (thief && rng() < 0.45) {
            shooter = thief;
          } else {
            const runWeights = offCards.map((c) => Math.pow(Math.max(20, A(c).speed - 40), 2) * (0.6 + A(c).finishing / 200));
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
            const usageBase = Math.max(2, (c.ovr - 64) * 0.5 + (scoringSkill - 62) * 0.65);
            return Math.pow(usageBase, 1.78) * (1 + heat * 0.14) * (stam < 50 ? 0.8 : 1.0);
          });
          shooterIdx = pickWeightedIndex(shooterWeights, rng);
          shooter = offCards[shooterIdx];
        }
        let sa = A(shooter);
        // Matchup: whoever guards his position (a versatile defender can take anyone).
        const findDefender = (c: PlayerCard) =>
          defCards.find((d) => d.pos === c.pos) ??
          defCards.find((d) => canPlayPosition(d, c.pos)) ??
          defCards[Math.min(Math.max(0, offCards.indexOf(c)), defCards.length - 1)];
        let primaryDefender = findDefender(shooter);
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
        const threeShare =
          isPutback || shooter.threePtTendency <= 3 ? 0 : Math.min(0.62, shooter.threePtTendency / 155);
        const postShare = Math.max(
          0,
          Math.min(0.5, (sa.postControl - 62) * 0.009 + (H(shooter) - 79) * 0.012 + (sa.strength - 70) * 0.003)
        );
        const rimShare = Math.max(
          0.28,
          Math.min(0.85, 0.52 + (sa.finishing - sa.midRange) * 0.011 + (H(shooter) - 78) * 0.012)
        );
        let shotType: 'three' | 'mid' | 'rim' | 'post';
        if (isPutback) shotType = 'rim';
        else if (isBreak) {
          const trailer = sa.threePoint >= 78 && shooter.threePtTendency >= 30;
          shotType = trailer && rng() < 0.2 ? 'three' : 'rim';
        } else if (rng() < threeShare) shotType = 'three';
        else if (rng() < postShare) shotType = 'post';
        else shotType = rng() < rimShare ? 'rim' : 'mid';

        // ---- Off a pass, or on his own? (decided before the shot: a good pass makes it easier) ----
        const teammatesOf = (c: PlayerCard) => offCards.filter((t) => t.id !== c.id);
        const passSkill = (c: PlayerCard) => A(c).vision * 0.6 + A(c).passAccuracy * 0.4;
        const pickPasser = (c: PlayerCard): PlayerCard | null => {
          const mates = teammatesOf(c);
          if (mates.length === 0) return null;
          const w = mates.map((t) => Math.pow(Math.max(20, passSkill(t) - 30), 2.5) * (t.pos === 'PG' ? 1.45 : passSkill(t) >= 86 ? 1.25 : 1));
          return mates[pickWeightedIndex(w, rng)];
        };
        let passer: PlayerCard | null = null;
        let openLook = false;
        let doubled = false;
        if (!isPutback) {
          const baseAssisted = isBreak ? 0.6 : shotType === 'three' ? 0.8 : shotType === 'rim' ? 0.56 : shotType === 'mid' ? 0.46 : 0.16;
          const assistedProb = Math.max(
            0.05,
            Math.min(0.9, baseAssisted + (avgOffVision - 70) * 0.004 + (offChem - 72) * 0.002 - Math.max(0, sa.ballHandle - 80) * 0.006)
          );
          if (rng() < assistedProb) passer = pickPasser(shooter);
        }

        // ---- Double-team: a dominant post scorer, or a star going one-on-one ----
        if (!isBreak && !isPutback && !passer) {
          const dominantPost = shotType === 'post' && sa.postControl >= 78 && (sa.strength >= 80 || H(shooter) >= 83);
          const starIso = shooter.ovr >= 94 || shooterHeat >= 2;
          const doubleChance = dominantPost ? 0.3 + (sa.postControl - 78) * 0.012 : starIso ? 0.16 : 0;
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
        if (!isPutback && rng() < (isBreak ? 0.03 : 0.045)) {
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
                (forcedIntoDouble ? 0.06 : 0) +
                shooterFatiguePenalty * 0.4
            )
          ) * (isPutback ? 0.35 : isBreak ? 0.55 : secondChance ? 0.7 : 1);

        if (rng() < tovProb) {
          // A bad pass is on the passer; otherwise the ball handler coughed it up.
          const culprit = passer && rng() < 0.55 ? passer : shooter;
          boxMap[culprit.id].tov += 1;
          const stealShare = Math.max(0.4, Math.min(0.78, 0.6 + (pressure - 61) * 0.005));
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
                ? Math.min(0.22, 0.11 + (sa.postControl - 75) * 0.0012 + (sa.strength - 70) * 0.0012 + starFoulDraw)
                : Math.min(
                    0.28,
                    0.115 + (sa.finishing - 80) * 0.0018 + (sa.strength - 67) * 0.0008 + starFoulDraw + (isPutback ? 0.03 : 0) + (isBreak ? 0.04 : 0)
                  );
        if (rng() < foulProb) {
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
        const openDelta = openLook ? 0.06 : 0;
        if (openLook) defenseDelta *= 0.5;
        const forcedDelta = forcedIntoDouble ? -0.08 : 0;
        const chemDelta = (offChem - defChem) * 0.0012 + offFit.shotQualityDelta;
        const heatDelta = shooterHeat * 0.022;
        // Score effects: a big lead breeds a little complacency, a big deficit some urgency.
        const lead = (offTeam === 'A' ? scoreA - scoreB : scoreB - scoreA);
        const scoreEffect = lead >= 10 ? -Math.min(0.05, (lead - 10) * 0.0032) : lead <= -10 ? Math.min(0.035, (-lead - 10) * 0.0025) : 0;

        const makeProb = Math.max(
          0.16,
          Math.min(
            0.82,
            baseMake + skillDelta - defenseDelta + chemDelta + heatDelta + creationDelta + openDelta + forcedDelta + scoreEffect -
              shooterFatiguePenalty + defenderFatigueBonus - clashFriction
          )
        );

        const isThree = shotType === 'three';
        boxMap[shooter.id].fga += 1;
        if (isThree) boxMap[shooter.id].tpa += 1;

        if (rng() < makeProb) {
          const pts = isThree ? 3 : 2;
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
              secondChance && offRebounder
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

        const isOffReb: boolean = rng() < offRebProb * (blockedBy ? 0.85 : 1) * (isBreak ? 0.7 : 1);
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
      transition = stolenBy ? { kind: 'steal', by: stolenBy } : defensiveRebound ? { kind: 'dreb', by: null } : null;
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
  };
}
