/**
 * Blacktop streetball: 5 on 5, first to 50 by 1s and 2s (a shot from deep counts 2), win by 2.
 * Loser's ball after a score. No fouls, no free throws, no bench, no clock, no game plans.
 * Everyone plays every possession, so stamina matters. There are no position penalties: how well
 * five players fit together (shooters, a ball handler, rim protection) decides it.
 */
import type { AttributeKey } from '../data/attributes';
import type { PlayerBoxScore, PlayerCard, SimGameResult, SimPlayEvent } from '../types/game';
import { attributesOf } from './playerAttributes';
import { computeTeamChemistry, computeUnitFit, createSeededRng } from './simEngine';
import { BLACKTOP_TARGET, blacktopLineup } from './blacktop';
export { blacktopLineup };

type Side = 'A' | 'B';
const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');
const MAX_POSSESSIONS = 600;

function newBox(c: PlayerCard, team: Side): PlayerBoxScore {
  return {
    playerId: c.id,
    name: c.name,
    pos: c.pos,
    editionLabel: c.editionLabel,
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

export function simulateBlacktop(
  teamAIds: string[],
  teamBIds: string[],
  playersMap: Record<string, PlayerCard>,
  seed: number
): SimGameResult {
  const rng = createSeededRng(seed);
  const pickOne = <T>(list: T[]) => list[Math.floor(rng() * list.length)];
  const weighted = <T>(items: T[], w: (t: T) => number): T => {
    const ws = items.map((t) => Math.max(0.0001, w(t)));
    let r = rng() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) {
      r -= ws[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  };

  const cardsOf = (ids: string[]) => ids.map((id) => playersMap[id]).filter((c): c is PlayerCard => Boolean(c));
  const teams: Record<Side, PlayerCard[]> = { A: cardsOf(teamAIds), B: cardsOf(teamBIds) };
  const attrs: Record<string, Record<AttributeKey, number>> = {};
  const height: Record<string, number> = {};
  for (const c of [...teams.A, ...teams.B]) {
    const a = attributesOf(c);
    attrs[c.id] = a.values;
    height[c.id] = a.heightIn ?? 79;
  }
  const A = (c: PlayerCard) => attrs[c.id];
  const H = (c: PlayerCard) => height[c.id];
  const fit = {
    A: computeUnitFit(teams.A.map((card) => ({ card, a: A(card) }))),
    B: computeUnitFit(teams.B.map((card) => ({ card, a: A(card) }))),
  };
  const lineupA = blacktopLineup(teamAIds, playersMap);
  const lineupB = blacktopLineup(teamBIds, playersMap);
  const chemistryA = computeTeamChemistry(lineupA, playersMap);
  const chemistryB = computeTeamChemistry(lineupB, playersMap);
  // Chemistry still matters on the blacktop, a little.
  const chemDelta = { A: (chemistryA.chemistryScore - 85) * 0.0008, B: (chemistryB.chemistryScore - 85) * 0.0008 };

  const box: Record<string, PlayerBoxScore> = {};
  for (const c of teams.A) box[c.id] = newBox(c, 'A');
  for (const c of teams.B) box[c.id] = newBox(c, 'B');
  const stamina: Record<string, number> = {};
  const heat: Record<string, number> = {};
  for (const id of Object.keys(box)) {
    stamina[id] = 100;
    heat[id] = 0;
  }
  const gassedNoted = new Set<string>();

  // Matchups: each defender takes the scorer he guards best, biggest threats first.
  const threat = (c: PlayerCard) => c.ovr * 0.5 + Math.max(c.inside, c.shooting) * 0.5;
  const isPerimeter = (c: PlayerCard) => c.pos === 'PG' || c.pos === 'SG' || c.pos === 'SF' || c.threePtTendency >= 35;
  const guardFit = (d: PlayerCard, o: PlayerCard) =>
    isPerimeter(o)
      ? A(d).perimeterD * 0.72 + A(d).speed * 0.28 - Math.max(0, H(o) - H(d) - 4) * 1.5
      : A(d).interiorD * 0.62 + A(d).strength * 0.2 + A(d).block * 0.18 - Math.max(0, H(o) - H(d) - 1) * 3;
  const assign: Record<Side, Map<string, PlayerCard>> = { A: new Map(), B: new Map() };
  for (const off of ['A', 'B'] as Side[]) {
    const free = [...teams[other(off)]];
    for (const o of [...teams[off]].sort((x, y) => threat(y) - threat(x))) {
      if (!free.length) break;
      let bi = 0;
      for (let i = 1; i < free.length; i++) if (guardFit(free[i], o) > guardFit(free[bi], o)) bi = i;
      assign[off].set(o.id, free[bi]);
      free.splice(bi, 1);
    }
  }
  const avg = (cs: PlayerCard[], f: (c: PlayerCard) => number) => cs.reduce((t, c) => t + f(c), 0) / Math.max(1, cs.length);
  const rimProtector = (cs: PlayerCard[]) => Math.max(...cs.map((c) => (A(c).interiorD + A(c).block) / 2));

  let scoreA = 0;
  let scoreB = 0;
  let momentum = 0;
  let possessions = { A: 0, B: 0 };
  let offReb = { A: 0, B: 0 };
  let putbackPts = { A: 0, B: 0 };
  const events: SimPlayEvent[] = [];
  let eventId = 1;
  const emit = (team: Side | 'NEUTRAL', tag: SimPlayEvent['tag'], headline: string, subtext: string) => {
    for (const id of Object.keys(box)) {
      box[id].stamina = Math.round(stamina[id]);
      box[id].heat = heat[id];
    }
    events.push({
      id: eventId++,
      quarter: 1,
      clockSeconds: 0,
      scoreA,
      scoreB,
      momentum: Math.round(momentum),
      headline,
      subtext,
      team,
      tag,
      onCourtA: teams.A.map((c) => c.id),
      onCourtB: teams.B.map((c) => c.id),
      staminaMap: { ...stamina },
      heatMap: { ...heat },
      boxScores: Object.fromEntries(Object.entries(box).map(([k, v]) => [k, { ...v }])),
    });
  };

  emit('NEUTRAL', 'quarter', 'Streetball: first to 50', `1s and 2s, win by 2, loser's ball. Chemistry ${chemistryA.chemistryScore} vs ${chemistryB.chemistryScore}.`);

  // Check for the ball: a coin flip.
  let ball: Side = rng() < 0.5 ? 'A' : 'B';
  let putback: PlayerCard | null = null;
  const finished = () => Math.max(scoreA, scoreB) >= BLACKTOP_TARGET && Math.abs(scoreA - scoreB) >= 2;
  let gamePointNoted = '';

  for (let n = 0; n < MAX_POSSESSIONS && !finished(); n++) {
    const off = ball;
    const def = other(off);
    possessions[off] += 1;
    const offCards = teams[off];
    const defCards = teams[def];
    const f = fit[off];

    // Everyone plays every possession: legs go, faster for low-Stamina players.
    for (const c of [...offCards, ...defCards]) {
      const drain = 0.4 * (1 + (78 - A(c).stamina) * 0.03);
      stamina[c.id] = Math.max(10, stamina[c.id] - Math.max(0.06, drain));
      if (stamina[c.id] < 45 && !gassedNoted.has(c.id)) {
        gassedNoted.add(c.id);
        emit(box[c.id].team, 'fatigue', `${c.name} is gassed`, 'No subs on the blacktop. His shots and his defense will suffer.');
      }
    }
    const tired = (c: PlayerCard) => Math.max(0, 70 - stamina[c.id]) * 0.0016;

    // Who takes it: stars take over on the blacktop.
    const isPutback = Boolean(putback);
    const shooter: PlayerCard = putback ?? weighted(offCards, (c) => Math.pow(Math.max(2, c.ovr * 0.55 + Math.max(c.inside, c.shooting) * 0.45 - 58), 2.0) * (1 + heat[c.id] * 0.15) * (stamina[c.id] < 50 ? 0.8 : 1));
    putback = null;
    const sa = A(shooter);
    const defender = assign[off].get(shooter.id) ?? pickOne(defCards);
    const da = A(defender);

    // Turnovers: weak handling (the unit's best handler matters), active hands on defense.
    const tovProb = Math.max(
      0.04,
      0.095 + f.turnoverDelta + (avg(defCards, (c) => A(c).steal) - 70) * 0.0016 - (sa.ballHandle - 75) * 0.0012 + tired(shooter) * 0.5
    );
    if (!isPutback && rng() < tovProb) {
      box[shooter.id].tov += 1;
      if (rng() < 0.62) {
        const thief = weighted(defCards, (c) => Math.pow(A(c).steal, 3) * (c.id === defender.id ? 2 : 1));
        box[thief.id].stl += 1;
        momentum += def === 'A' ? 6 : -6;
        if (rng() < 0.5) emit(def, 'clash', `${thief.name} picks ${shooter.name}'s pocket`, `Steal #${box[thief.id].stl} for ${thief.name}.`);
      }
      ball = def;
      continue;
    }

    // Shot selection.
    const deepShare = shooter.threePtTendency <= 3 || isPutback ? 0 : Math.min(0.7, (shooter.threePtTendency / 120) * (1 + f.spacingDelta * 2));
    const postShare = Math.max(0, Math.min(0.45, (sa.postControl - 62) * 0.009 + (H(shooter) - 79) * 0.012 + (sa.strength - 70) * 0.003));
    const rimShare = Math.max(0.28, Math.min(0.88, 0.52 + (sa.finishing - sa.midRange) * 0.011 + (H(shooter) - 78) * 0.012));
    let type: 'deep' | 'mid' | 'rim' | 'post';
    if (isPutback) type = 'rim';
    else if (rng() < deepShare) type = 'deep';
    else if (rng() < postShare * 0.6) type = 'post';
    else type = rng() < rimShare ? 'rim' : 'mid';

    // Assist: decided before the shot (a feed makes a better look).
    const passer: PlayerCard | null =
      !isPutback && rng() < (type === 'deep' ? 0.62 : type === 'post' ? 0.2 : type === 'rim' ? 0.42 : 0.32) * (shooter.ovr >= 92 ? 0.75 : 1)
        ? weighted(offCards.filter((c) => c.id !== shooter.id), (c) => Math.pow(A(c).vision, 3))
        : null;

    const rimProt = rimProtector(defCards);
    let make: number;
    if (type === 'deep') {
      make = 0.3 + (sa.threePoint - 80) * 0.0045 - (da.perimeterD - 75) * 0.002 + f.spacingDelta * 0.5;
    } else if (type === 'mid') {
      make = 0.39 + (sa.midRange - 80) * 0.004 - (da.perimeterD - 75) * 0.002;
    } else if (type === 'post') {
      make = 0.47 + (sa.postControl - 75) * 0.004 + (sa.strength - da.strength) * 0.002 + (H(shooter) - H(defender)) * 0.006 - (da.interiorD - 75) * 0.003;
    } else {
      make =
        0.56 + (sa.finishing - 80) * 0.0045 + (sa.vertical - 75) * 0.001 + (H(shooter) - H(defender)) * 0.005 - (rimProt - 75) * 0.003 + f.rimDelta + (isPutback ? 0.05 : 0);
    }
    make += f.shotQualityDelta + chemDelta[off] + heat[shooter.id] * 0.012 + (passer ? 0.03 + (A(passer).passAccuracy - 75) * 0.0006 : -0.01);
    // Streetball pride: the team that's down plays harder, the team that's up gets loose.
    const deficit = (off === 'A' ? scoreB - scoreA : scoreA - scoreB);
    if (deficit > 2) make += Math.min(0.08, (deficit - 2) * 0.012);
    else if (deficit < -4) make -= Math.min(0.04, (-deficit - 4) * 0.005);
    make -= tired(shooter) - tired(defender) * 0.6;
    make = Math.max(0.12, Math.min(0.85, make));

    box[shooter.id].fga += 1;
    if (type === 'deep') box[shooter.id].tpa += 1;

    if (rng() < make) {
      const pts = type === 'deep' ? 2 : 1;
      box[shooter.id].fgm += 1;
      box[shooter.id].pts += pts;
      if (type === 'deep') box[shooter.id].tpm += 1;
      if (passer) box[passer.id].ast += 1;
      if (isPutback) putbackPts[off] += pts;
      for (const c of offCards) box[c.id].plusMinus += pts;
      for (const c of defCards) box[c.id].plusMinus -= pts;
      if (off === 'A') scoreA += pts;
      else scoreB += pts;
      momentum = Math.max(-100, Math.min(100, momentum * 0.85 + (off === 'A' ? 1 : -1) * pts * 9));
      const before = heat[shooter.id];
      heat[shooter.id] = Math.min(3, heat[shooter.id] + (rng() < 0.45 ? 1 : 0));
      for (const c of defCards) if (heat[c.id] > 0 && rng() < 0.2) heat[c.id] -= 1;

      const d = defender.name;
      const s = shooter.name;
      const line =
        type === 'deep'
          ? pickOne([`${s} pulls up from deep`, `${s} drains it in ${d}'s face`, `${s} splashes a step-back over ${d}`, `${s} lets it fly and hits`])
          : type === 'mid'
            ? pickOne([`${s} hits the pull-up jumper`, `${s} fades away over ${d}`, `${s} rises and buries the elbow J`])
            : type === 'post'
              ? pickOne([`${s} backs down ${d} and scores`, `${s} spins baseline for the bucket`, `${s} bullies ${d} in the post`])
              : isPutback
                ? `${s} cleans up the miss`
                : sa.vertical >= 84 && rng() < 0.35
                  ? `${s} POSTERIZES ${d}!`
                  : sa.ballHandle >= 85 && rng() < 0.4
                    ? `${s} crosses up ${d} and finishes`
                    : pickOne([`${s} attacks the rim and finishes`, `${s} gets to the cup`, `${s} slices through for the layup`]);
      const sub =
        (passer ? `Dime from ${passer.name}. ` : '') + `${s} has ${box[shooter.id].pts}.`;
      const tag: SimPlayEvent['tag'] = before < 2 && heat[shooter.id] >= 2 ? 'hot' : 'score';
      emit(off, tag, `${line} (+${pts})`, tag === 'hot' ? `${s} is heating up. ${sub}` : sub);

      const lead = off === 'A' ? scoreA : scoreB;
      const trail = off === 'A' ? scoreB : scoreA;
      if (finished()) break;
      if (lead >= BLACKTOP_TARGET - 2 && lead - trail >= 1 && gamePointNoted !== `${off}${lead}`) {
        gamePointNoted = `${off}${lead}`;
        emit(off, 'clash', 'Game point', `${lead}–${trail}. ${lead >= BLACKTOP_TARGET ? 'Has to win by 2.' : 'One more bucket ends it.'}`);
      }
      // Loser's ball.
      ball = def;
      continue;
    }

    // Miss: no fouls, so defenders go for blocks.
    heat[shooter.id] = Math.max(-3, heat[shooter.id] - (rng() < 0.3 ? 1 : 0));
    if (type === 'rim' || type === 'post') {
      const blocker = weighted(defCards, (c) => Math.pow(A(c).block, 3) * (c.id === defender.id ? 1.5 : 1));
      const blockProb = 0.12 + (A(blocker).block - 70) * 0.003 + (H(blocker) - H(shooter)) * 0.004;
      if (rng() < Math.max(0.03, blockProb)) {
        box[blocker.id].blk += 1;
        momentum += def === 'A' ? 5 : -5;
        if (rng() < 0.6) emit(def, 'clash', `${blocker.name} sends ${shooter.name}'s shot into the fence`, `Block #${box[blocker.id].blk}. No refs, no foul.`);
      }
    }
    const offRebAvg = avg(offCards, (c) => A(c).offReb + (H(c) - 79) * 1.5);
    const defRebAvg = avg(defCards, (c) => A(c).defReb + (H(c) - 79) * 1.5);
    const orebProb = Math.max(0.12, Math.min(0.42, 0.26 + (offRebAvg - defRebAvg) * 0.005));
    if (rng() < orebProb) {
      const r = weighted(offCards, (c) => Math.pow(A(c).offReb + (H(c) - 79) * 2, 2.5));
      box[r.id].reb += 1;
      offReb[off] += 1;
      if (rng() < 0.45) putback = r;
      ball = off;
    } else {
      const r = weighted(defCards, (c) => Math.pow(A(c).defReb + (H(c) - 79) * 2, 2.5));
      box[r.id].reb += 1;
      ball = def;
    }
  }

  const winner: Side = scoreA > scoreB ? 'A' : 'B';
  const winnerName = winner === 'A' ? 'Team A' : 'Team B';
  emit(winner, 'quarter', `Game! ${winnerName} wins ${Math.max(scoreA, scoreB)}–${Math.min(scoreA, scoreB)}`, 'First to 50, by 2.');

  const finalBoxScores = Object.values(box);
  const mvp =
    finalBoxScores
      .filter((b) => b.team === winner)
      .sort((a, b) => b.pts + b.reb * 0.8 + b.ast * 1.0 + b.stl * 1.5 + b.blk * 1.5 - (a.pts + a.reb * 0.8 + a.ast * 1.0 + a.stl * 1.5 + a.blk * 1.5))[0] ??
    finalBoxScores[0];

  return {
    seed,
    format: 'blacktop',
    finalScoreA: scoreA,
    finalScoreB: scoreB,
    quarterScoresA: [scoreA, 0, 0, 0],
    quarterScoresB: [scoreB, 0, 0, 0],
    winner,
    mvp,
    events,
    finalBoxScores,
    chemistryA,
    chemistryB,
    offRebA: offReb.A,
    offRebB: offReb.B,
    secondChancePtsA: putbackPts.A,
    secondChancePtsB: putbackPts.B,
    possessionsA: possessions.A,
    possessionsB: possessions.B,
  };
}
