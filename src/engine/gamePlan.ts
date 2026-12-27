import type { DefensePlan, GamePlan, OffensePlan, PacePlan, PlayerCard, SimGameResult, TeamLineup } from '../types/game';
import { attributesOf } from './playerAttributes';

export const BALANCED_PLAN: GamePlan = { pace: 'balanced', offense: 'balanced', defense: 'balanced', doubleStar: false };

const PACES: PacePlan[] = ['grind', 'balanced', 'run'];
const OFFENSES: OffensePlan[] = ['post', 'balanced', 'threes', 'pnr', 'motion', 'iso', 'fiveOut', 'hub'];
const DEFENSES: DefensePlan[] = ['paint', 'balanced', 'pressure', 'switch', 'drop', 'blitz', 'zone', 'box'];

/** Any stored or received plan, cleaned up (unknown values become Balanced). */
export function normalizePlan(raw: unknown): GamePlan {
  if (!raw || typeof raw !== 'object') return { ...BALANCED_PLAN };
  const p = raw as Partial<GamePlan>;
  return {
    pace: PACES.includes(p.pace as PacePlan) ? (p.pace as PacePlan) : 'balanced',
    offense: OFFENSES.includes(p.offense as OffensePlan) ? (p.offense as OffensePlan) : 'balanced',
    defense: DEFENSES.includes(p.defense as DefensePlan) ? (p.defense as DefensePlan) : 'balanced',
    doubleStar: Boolean(p.doubleStar),
  };
}

export function isBalancedPlan(p: GamePlan | undefined | null): boolean {
  return !p || (p.pace === 'balanced' && p.offense === 'balanced' && p.defense === 'balanced' && !p.doubleStar);
}

export function samePlan(a: GamePlan | undefined | null, b: GamePlan | undefined | null): boolean {
  const x = normalizePlan(a);
  const y = normalizePlan(b);
  return x.pace === y.pace && x.offense === y.offense && x.defense === y.defense && x.doubleStar === y.doubleStar;
}

/** A dominant post scorer: real post game plus the strength or size to use it. */
export function isDominantPost(card: PlayerCard): boolean {
  const a = attributesOf(card);
  return a.values.postControl >= 78 && (a.values.strength >= 80 || (a.heightIn ?? 79) >= 83);
}

/**
 * A team's star: its best player who plays real minutes, if he is the kind a defense doubles
 * (93+ overall, or a dominant post scorer at 88+). Null when nobody qualifies.
 */
export function starOf(lineup: TeamLineup, playersMap: Record<string, PlayerCard>): string | null {
  const ids = [...lineup.starters, ...lineup.bench].filter((id) => (lineup.minutes[id] ?? 0) >= 20);
  let best: PlayerCard | null = null;
  for (const id of ids) {
    const c = playersMap[id];
    if (!c) continue;
    if (!best || c.ovr > best.ovr) best = c;
  }
  if (!best) return null;
  if (best.ovr >= 93 || (best.ovr >= 88 && isDominantPost(best))) return best.id;
  return null;
}

// ---------------------------------------------------------------------------------------------
// Scouting and suggestions: plain-language reads of both rosters, matching how the engine uses plans.
// ---------------------------------------------------------------------------------------------

export interface TeamTraits {
  /** Minutes-weighted Speed of the rotation. */
  speed: number;
  /** Average OVR of the first four bench players. */
  benchQuality: number;
  /** Starters who are real three-point shooters (Three-Point 78+ and they take them). */
  shooters: number;
  /** The best inside scorer among the starting bigs (max of Post Game and Finishing; 0 if under 84). */
  bestInside: number;
  bestInsideName: string | null;
  /** Average Ball Handle of the starters. */
  avgHandle: number;
  star: string | null;
  starName: string | null;
  /** The star's passing (Court Vision and Pass Accuracy). */
  starPassing: number;
}

export function teamTraits(lineup: TeamLineup, playersMap: Record<string, PlayerCard>): TeamTraits {
  const card = (id: string) => playersMap[id];
  const attrs = (id: string) => attributesOf(card(id));
  const starters = lineup.starters.filter((id) => card(id));
  const rotation = [...lineup.starters, ...lineup.bench].filter((id) => card(id) && (lineup.minutes[id] ?? 0) > 0);
  let w = 0;
  let sp = 0;
  for (const id of rotation) {
    const m = lineup.minutes[id] ?? 0;
    w += m;
    sp += m * attrs(id).values.speed;
  }
  const bench = lineup.bench.filter((id) => card(id)).slice(0, 4);
  let bestInside = 0;
  let bestInsideName: string | null = null;
  for (const id of starters) {
    const c = card(id);
    const a = attrs(id);
    if (!(c.pos === 'PF' || c.pos === 'C' || (a.heightIn ?? 79) >= 81)) continue;
    const v = Math.max(a.values.postControl, a.values.finishing);
    if (v >= 84 && v > bestInside) {
      bestInside = v;
      bestInsideName = c.name;
    }
  }
  const star = starOf(lineup, playersMap);
  const sa = star ? attrs(star).values : null;
  return {
    speed: w > 0 ? sp / w : 72,
    benchQuality: bench.length ? bench.reduce((t, id) => t + card(id).ovr, 0) / bench.length : 70,
    shooters: starters.filter((id) => attrs(id).values.threePoint >= 78 && card(id).threePtTendency >= 30).length,
    bestInside,
    bestInsideName,
    avgHandle: starters.length ? starters.reduce((t, id) => t + attrs(id).values.ballHandle, 0) / starters.length : 70,
    star,
    starName: star ? card(star).name : null,
    starPassing: sa ? sa.vision * 0.6 + sa.passAccuracy * 0.4 : 0,
  };
}

export interface PlanSuggestion {
  plan: GamePlan;
  /** Why each dial was suggested, in plain words. */
  why: { pace: string; offense: string; defense: string; doubleStar: string | null };
}

const r0 = (n: number) => Math.round(n);

export function suggestGamePlan(me: TeamTraits, them: TeamTraits): PlanSuggestion {
  // Pace
  let pace: PacePlan = 'balanced';
  let paceWhy = 'Neither team has a real speed edge.';
  const edge = me.speed - them.speed;
  if (edge >= 3 && me.benchQuality >= 76) {
    pace = 'run';
    paceWhy = `You're faster (Speed ${r0(me.speed)} vs ${r0(them.speed)}) and your bench can handle the miles.`;
  } else if (edge <= -3) {
    pace = 'grind';
    paceWhy = `They're faster (Speed ${r0(them.speed)} vs ${r0(me.speed)}) — slow it down and take away their breaks.`;
  } else if (me.benchQuality < 76) {
    pace = 'grind';
    paceWhy = 'Your bench is thin — a slower game saves your starters’ legs.';
  } else if (edge >= 3) {
    paceWhy = 'You’re faster, but your bench is too thin to run all night.';
  }

  // Offense
  let offense: OffensePlan = 'balanced';
  let offenseWhy = 'No clear edge to lean on — mix it up.';
  const eliteInside = me.bestInside >= 93;
  if (me.shooters >= 4 && !(eliteInside && me.bestInside >= 96)) {
    offense = 'threes';
    offenseWhy = `${me.shooters} shooters in your starting five — space the floor and let it fly.`;
  } else if (eliteInside) {
    offense = 'post';
    offenseWhy = `${me.bestInsideName} is an elite inside scorer — run the offense through him.`;
  } else if (me.shooters <= 1) {
    offenseWhy = `Only ${me.shooters} real shooter${me.shooters === 1 ? '' : 's'} — don't live behind the arc.`;
  }

  // Defense
  let defense: DefensePlan = 'balanced';
  let defenseWhy = 'They have no obvious weakness to attack.';
  if (them.avgHandle < 70) {
    defense = 'pressure';
    defenseWhy = `Their ball handlers are shaky (average Ball Handle ${r0(them.avgHandle)}) — get into them.`;
  } else if (them.shooters <= 1) {
    defense = 'paint';
    defenseWhy = `They have ${them.shooters === 0 ? 'no' : 'one'} real shooter — pack the paint and dare them.`;
  } else if (them.shooters >= 4) {
    defenseWhy = `${them.shooters} shooters — don't sag off them, stay home.`;
  }

  // Double their star
  let doubleStar = false;
  let doubleWhy: string | null = null;
  if (them.star) {
    if (them.starPassing < 78 && them.shooters <= 2) {
      doubleStar = true;
      doubleWhy = `${them.starName} isn't a great passer and they lack shooters — send two at him.`;
    } else if (them.starPassing >= 85) {
      doubleWhy = `${them.starName} is a great passer — doubling him leaves shooters open.`;
    } else {
      doubleWhy = `${them.starName} has shooters around him — a double is a gamble.`;
    }
  }

  return { plan: { pace, offense, defense, doubleStar }, why: { pace: paceWhy, offense: offenseWhy, defense: defenseWhy, doubleStar: doubleWhy } };
}

// ---------------------------------------------------------------------------------------------
// Words for the screen: option labels, "good when / risky when", warnings, the after-game read.
// ---------------------------------------------------------------------------------------------

export interface PlanOptionText {
  label: string;
  good: string;
  risky: string;
}

export const PACE_TEXT: Record<PacePlan, PlanOptionText> = {
  grind: { label: 'Grind it out', good: 'They are faster, or your bench is thin.', risky: 'You are the faster team: you give up your own fast breaks.' },
  balanced: { label: 'Balanced', good: 'Always safe: no change.', risky: '' },
  run: { label: 'Run and gun', good: 'You are faster and have a real bench.', risky: 'They are faster, or your bench is thin: legs go late.' },
};
export const OFFENSE_TEXT: Record<OffensePlan, PlanOptionText> = {
  pnr: {label:'Pick & roll',good:'A skilled handler can find a strong finisher or pull up against drop.',risky:'Switches and traps disrupt your first option.'},
  motion: {label:'Motion',good:'Passers find cutters and off-ball shooters.',risky:'Weak passers turn it over under pressure.'},
  iso: {label:'Isolation',good:'An elite creator can beat a single defender.',risky:'Help defenders crowd the ball and cut off teammates.'},
  fiveOut: {label:'Five out',good:'Four or five shooters clear driving lanes.',risky:'Non-shooters clog the floor and fewer players crash the glass.'},
  hub: {label:'Point center',good:'A passing big finds cutters and shooters.',risky:'A big with poor vision stalls the attack.'},
  post: { label: 'Feed the post', good: 'You have an elite inside scorer.', risky: 'No dominant big: the offense stalls.' },
  balanced: { label: 'Balanced', good: 'Always safe: no change.', risky: '' },
  threes: { label: 'Let it fly', good: '4 or more shooters in the lineup.', risky: '2 or fewer shooters: bricks and long rebounds.' },
};
export const DEFENSE_TEXT: Record<DefensePlan, PlanOptionText> = {
  switch: {label:'Switch all',good:'Mobile defenders can trade screen assignments.',risky:'Slow centers and small guards get caught in mismatches.'},
  drop: {label:'Drop',good:'Keep a big near the rim to contain rolls.',risky:'Guards have room for pull-up jumpers.'},
  blitz: {label:'Blitz',good:'Trap the handler to force rushed passes.',risky:'A good passer finds the open roller or corner shooter.'},
  zone: {label:'2–3 zone',good:'Close the paint against driving teams.',risky:'Quick passes create open threes and weak-side rebounds.'},
  box: {label:'Box & one',good:'Deny the top scorer touches.',risky:'Other scorers get more space.'},
  paint: { label: 'Pack the paint', good: 'They can’t shoot.', risky: 'They have shooters: open threes.' },
  balanced: { label: 'Balanced', good: 'Always safe: no change.', risky: '' },
  pressure: { label: 'Pressure the ball', good: 'Their ball handlers are shaky.', risky: 'Good handlers blow by you, and you foul more.' },
};
export const DOUBLE_TEXT: PlanOptionText = {
  label: 'Double their star',
  good: 'He’s not a great passer and has few shooters around him.',
  risky: 'He’s a great passer: his teammates get open looks.',
};

/** A short name for a plan ("Run and gun · Pack the paint"); "Balanced" when nothing changes. */
export function planLabel(plan: GamePlan | undefined | null, starName?: string | null): string {
  const p = normalizePlan(plan);
  const parts: string[] = [];
  if (p.pace !== 'balanced') parts.push(PACE_TEXT[p.pace].label);
  if (p.offense !== 'balanced') parts.push(OFFENSE_TEXT[p.offense].label);
  if (p.defense !== 'balanced') parts.push(DEFENSE_TEXT[p.defense].label);
  if (p.doubleStar) parts.push(starName ? `Double ${starName}` : 'Double their star');
  return parts.length ? parts.join(' · ') : 'Balanced';
}

/** Warnings for a chosen plan that fights the rosters (shown next to the choice). */
export function planWarnings(plan: GamePlan, me: TeamTraits, them: TeamTraits): string[] {
  const out: string[] = [];
  if (plan.pace === 'run' && me.speed - them.speed <= -3) out.push('They’re faster: running plays into their hands.');
  if (plan.pace === 'run' && me.benchQuality < 76) out.push('Thin bench: your starters will tire.');
  if (plan.pace === 'grind' && me.speed - them.speed >= 3) out.push('You’re the faster team: grinding throws that away.');
  if (plan.offense === 'fiveOut' && me.shooters < 4) out.push('Five out needs at least four credible shooters.');
  if (plan.offense === 'motion' && me.avgHandle < 70) out.push('Ball pressure can disrupt your motion offense.');
  if (plan.defense === 'drop' && them.shooters >= 3) out.push('Their shooters can punish drop coverage.');
  if (plan.defense === 'zone' && them.shooters >= 4) out.push('Their spacing stretches your zone.');
  if (plan.offense === 'threes' && me.shooters <= 2) out.push(`Only ${me.shooters} real shooter${me.shooters === 1 ? '' : 's'}: risky.`);
  if (plan.offense === 'post' && me.bestInside < 90) out.push('No dominant big to feed.');
  if (plan.defense === 'paint' && them.shooters >= 3) out.push(`They have ${them.shooters} shooters: sagging leaves them open.`);
  if (plan.defense === 'pressure' && them.avgHandle >= 76) out.push('Their handlers are good: pressure gets beaten.');
  if (plan.doubleStar && them.star && them.starPassing >= 85) out.push(`${them.starName} is a great passer: expect open threes.`);
  return out;
}

type Range = 'game' | 'first' | 'second';
type TeamKey = 'fastBreakPts' | 'paintPts' | 'postPts' | 'possessions';

/**
 * What the plan did, in a sentence or two per choice, for one team ('A' = the team on the left of
 * this view). A choice used for the whole game is judged on the whole game; one changed at halftime
 * is judged on the half it was used in. Reads only the result, so it works on a mirrored party view.
 */
export function planFeedback(r: SimGameResult, side: 'A' | 'B'): string[] {
  const other: 'A' | 'B' = side === 'A' ? 'B' : 'A';
  const p1 = normalizePlan(side === 'A' ? r.planA : r.planB);
  const p2 = normalizePlan((side === 'A' ? r.halftimePlanA : r.halftimePlanB) ?? p1);
  const htIdx = r.events.findIndex((e) => e.quarter === 3 && e.tag === 'quarter');
  const htBox = htIdx > 0 ? Object.values(r.events[htIdx].boxScores) : null;
  const half = r.firstHalf ?? null;

  const team = (key: TeamKey, t: 'A' | 'B', range: Range): number => {
    const full = (r[`${key}${t}` as keyof SimGameResult] as number | undefined) ?? 0;
    if (range === 'game' || !half) return full;
    const first = half[`${key}${t}` as keyof typeof half] as number;
    return range === 'first' ? first : full - first;
  };
  type BoxKey = 'tov' | 'stl' | 'pf' | 'tpm' | 'tpa' | 'pts' | 'fgm' | 'fga';
  const boxSum = (rows: SimGameResult['finalBoxScores'], t: 'A' | 'B', k: BoxKey, id?: string) =>
    rows.filter((b) => b.team === t && (!id || b.playerId === id)).reduce((acc, b) => acc + ((b[k] as number | undefined) ?? 0), 0);
  const box = (t: 'A' | 'B', k: BoxKey, range: Range, id?: string): number => {
    const full = boxSum(r.finalBoxScores, t, k, id);
    if (range === 'game' || !htBox) return full;
    const first = boxSum(htBox, t, k, id);
    return range === 'first' ? first : full - first;
  };
  const kick = (t: 'A' | 'B', range: Range) => {
    const full = (t === 'A' ? r.kickOutA : r.kickOutB) ?? { fga: 0, fgm: 0, pts: 0 };
    if (range === 'game' || !half) return full;
    const first = t === 'A' ? half.kickOutA : half.kickOutB;
    return range === 'first' ? first : { fga: full.fga - first.fga, fgm: full.fgm - first.fgm, pts: full.pts - first.pts };
  };
  const pct = (m: number, a: number) => (a > 0 ? Math.round((m / a) * 100) : 0);
  const tagOf = (range: Range) => (range === 'first' ? ' (1st half)' : range === 'second' ? ' (2nd half)' : '');

  const paceLine = (v: PacePlan, range: Range) => {
    const tag = tagOf(range);
    if (v === 'run') return `Running${tag} got you ${team('fastBreakPts', side, range)} fast-break points (they had ${team('fastBreakPts', other, range)}).`;
    if (v === 'grind') {
      const poss = Math.round((team('possessions', 'A', range) + team('possessions', 'B', range)) / 2);
      return `Grinding it out${tag} held them to ${team('fastBreakPts', other, range)} fast-break points over ${poss} possessions.`;
    }
    return null;
  };
  const offenseLine = (v: OffensePlan, range: Range) => {
    const tag = tagOf(range);
    if (['pnr','motion','iso','fiveOut','hub'].includes(v)) return OFFENSE_TEXT[v].label + tag + ' · ' + team('paintPts',side,range) + ' paint points, ' + box(side,'tpm',range) + ' made threes, ' + box(side,'tov',range) + ' turnovers.';
    if (v === 'threes') {
      const m = box(side, 'tpm', range);
      const a = box(side, 'tpa', range);
      return `Letting it fly${tag}: ${m} of ${a} from three (${pct(m, a)}%).`;
    }
    if (v === 'post') return `Feeding the post${tag}: ${team('postPts', side, range)} points on post-ups, ${team('paintPts', side, range)} in the paint.`;
    return null;
  };
  const defenseLine = (v: DefensePlan, range: Range) => {
    const tag = tagOf(range);
    if (['switch','drop','blitz','zone','box'].includes(v)) return DEFENSE_TEXT[v].label + tag + ' · Opponent scored ' + team('paintPts',other,range) + ' inside and made ' + box(other,'tpm',range) + ' of ' + box(other,'tpa',range) + ' threes.';
    if (v === 'pressure') {
      const pf = box(side, 'pf', range);
      const heavy = range === 'game' ? pf >= 23 : pf >= 13;
      return `Pressure${tag} forced ${box(other, 'tov', range)} turnovers (${box(side, 'stl', range)} steals)${heavy ? `, but cost you ${pf} fouls` : ''}.`;
    }
    if (v === 'paint') {
      const m = box(other, 'tpm', range);
      const a = box(other, 'tpa', range);
      return `Packing the paint${tag} held them to ${team('paintPts', other, range)} points inside; they went ${m} of ${a} from three.`;
    }
    return null;
  };
  const doubleLine = (on: boolean, range: Range) => {
    if (!on) return null;
    const starId = side === 'A' ? r.starB : r.starA;
    const star = starId ? r.finalBoxScores.find((b) => b.playerId === starId) : null;
    if (!star || !starId) return null;
    const ko = kick(other, range);
    return (
      `Doubling ${star.name}${tagOf(range)}: ${box(other, 'pts', range, starId)} points on ${box(other, 'fgm', range, starId)} of ${box(other, 'fga', range, starId)}` +
      (ko.fga > 0 ? `, and his teammates made ${ko.fgm} of ${ko.fga} after kick-outs.` : '.')
    );
  };

  const lines: string[] = [];
  const add = <T>(a: T, b: T, f: (v: T, range: Range) => string | null) => {
    if (a === b) {
      const l = f(a, 'game');
      if (l) lines.push(l);
      return;
    }
    for (const [v, range] of [[a, 'first'], [b, 'second']] as [T, Range][]) {
      const l = f(v, range);
      if (l) lines.push(l);
    }
  };
  add(p1.pace, p2.pace, paceLine);
  add(p1.offense, p2.offense, offenseLine);
  add(p1.defense, p2.defense, defenseLine);
  add(p1.doubleStar, p2.doubleStar, doubleLine);
  return lines;
}

/**
 * The computer coach's plan: the suggestion for its roster against yours, with some variety
 * (a dial sometimes stays Balanced, and now and then it gambles on something else).
 */
export function cpuGamePlan(
  cpuLineup: TeamLineup,
  opponentLineup: TeamLineup,
  playersMap: Record<string, PlayerCard>,
  rnd: () => number
): GamePlan {
  const me = teamTraits(cpuLineup, playersMap);
  const them = teamTraits(opponentLineup, playersMap);
  const plan = { ...suggestGamePlan(me, them).plan };
  if (plan.pace !== 'balanced' && rnd() < 0.2) plan.pace = 'balanced';
  if (plan.offense !== 'balanced' && rnd() < 0.2) plan.offense = 'balanced';
  if (plan.defense !== 'balanced' && rnd() < 0.2) plan.defense = 'balanced';
  if (plan.doubleStar && rnd() < 0.2) plan.doubleStar = false;
  const starters = cpuLineup.starters.map(id=>playersMap[id]).filter(Boolean);
  if (rnd()<0.45) {
    if (starters.some(c=>(c.pos==='C'||c.pos==='PF') && attributesOf(c).values.vision>=85)) plan.offense='hub';
    else if (me.shooters>=4) plan.offense='fiveOut';
    else if (me.bestInside>=84 && me.avgHandle>=70) plan.offense='pnr';
    else if (me.star && me.starPassing<80) plan.offense='iso';
    else if (me.avgHandle>=75) plan.offense='motion';
    if (them.shooters<2) plan.defense='zone';
    else if (them.star && them.starPassing<75) plan.defense='box';
    else if (me.speed>=them.speed && them.shooters>=3) plan.defense='switch';
    else if (them.avgHandle<71) plan.defense='blitz';
    else if (them.shooters<3) plan.defense='drop';
  }
  if (rnd() < 0.12) {
    const dial = Math.floor(rnd() * 3);
    if (dial === 0) plan.pace = PACES[Math.floor(rnd() * 3)];
    else if (dial === 1) plan.offense = OFFENSES[Math.floor(rnd() * OFFENSES.length)];
    else plan.defense = DEFENSES[Math.floor(rnd() * DEFENSES.length)];
  }
  if (!them.star) plan.doubleStar = false;
  return plan;
}
