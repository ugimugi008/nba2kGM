/**
 * Briefcase: twelve cases, one player in each, a hint on each case.
 *
 * Rounds alternate between the two GMs (10 rounds, 5 players each). In a round the GM picks a
 * case (its hint shows), then three times: picks a challenger case (its hint shows) and keeps
 * his case or switches. The case he gives up opens. After the third duel his case opens: that
 * player joins his team. Then streetball, Blacktop rules.
 *
 * Every hint is a true fact about the player (Basketball-Reference: draft, college, awards,
 * MVP voting, titles, teams, jerseys, contests, Olympics, nicknames...) or about the card's
 * season. A hint's strength is judged by how many players in the game it fits, and each case in
 * a round gets a different kind of hint, so no two games look alike.
 */
import type { PlayerCard } from '../types/game';
import type { SeasonStatLine } from './darkroom';

/**
 * The hint data (about 1.5 MB) and season lines are handed in rather than imported, so the site
 * only downloads them when someone plays Briefcase (see briefcaseData.ts / briefcaseDataStatic.ts).
 */
export interface BriefcaseData {
  BREF_BY_CARD: Record<string, string>;
  FACTS: Record<string, string>;
  getSeasonStats: (cardId: string) => SeasonStatLine | null;
}
let DATA: BriefcaseData | null = null;
export function setBriefcaseData(d: BriefcaseData) {
  DATA = d;
  playerFactCache.clear();
  factCache.clear();
  keyCounts = null;
}
export const briefcaseDataReady = () => DATA !== null;
function data(): BriefcaseData {
  if (!DATA) throw new Error('Briefcase data is not loaded yet');
  return DATA;
}

export type Side = 'A' | 'B';
export const otherSide = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export const BRIEFCASE_CASES = 12;
export const BRIEFCASE_TEAM_SIZE = 5;
export const BRIEFCASE_ROUNDS = BRIEFCASE_TEAM_SIZE * 2;
export const BRIEFCASE_DUELS = 3;

export interface Fact {
  type: string;
  key: string;
  text: string;
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// Facts
// ---------------------------------------------------------------------------------------------

const playerFactCache = new Map<string, Fact[]>();
function playerFacts(brefId: string): Fact[] {
  let f = playerFactCache.get(brefId);
  if (f) return f;
  const raw = data().FACTS[brefId] ?? '';
  f = raw
    ? raw.split('|').map((s) => {
        const [type, key, text] = s.split('~');
        return { type, key, text };
      })
    : [];
  playerFactCache.set(brefId, f);
  return f;
}

const FRANCHISE_BY_ABBR: Record<string, string> = {
  ATL: 'Hawks', STL: 'Hawks', MLH: 'Hawks', BOS: 'Celtics', BKN: 'Nets', BRK: 'Nets', NJN: 'Nets', CHA: 'Hornets',
  CHO: 'Hornets', CHH: 'Hornets', CHI: 'Bulls', CLE: 'Cavaliers', DAL: 'Mavericks', DEN: 'Nuggets', DET: 'Pistons',
  GSW: 'Warriors', SFW: 'Warriors', PHW: 'Warriors', HOU: 'Rockets', IND: 'Pacers', LAC: 'Clippers', LAL: 'Lakers',
  MNL: 'Lakers', MEM: 'Grizzlies', VAN: 'Grizzlies', MIA: 'Heat', MIL: 'Bucks', MIN: 'Timberwolves', NOP: 'Pelicans',
  NOH: 'Hornets', NYK: 'Knicks', OKC: 'Thunder', SEA: 'SuperSonics', ORL: 'Magic', PHI: '76ers', SYR: 'Nationals',
  PHX: 'Suns', PHO: 'Suns', POR: 'Trail Blazers', SAC: 'Kings', KCK: 'Kings', CIN: 'Royals', ROC: 'Royals',
  SAS: 'Spurs', TOR: 'Raptors', UTA: 'Jazz', NOJ: 'Jazz', WAS: 'Wizards', WSB: 'Bullets', BAL: 'Bullets',
  CAP: 'Bullets', BUF: 'Braves', SDC: 'Clippers', SDR: 'Rockets', KCO: 'Kings',
};

const seasonLabel = (year: number) => `${year - 1}-${String(year % 100).padStart(2, '0')}`;

/** Facts about the card's own season (team, numbers, age, team record). */
function cardFacts(card: PlayerCard): Fact[] {
  const out: Fact[] = [];
  out.push({ type: 'season', key: `season:${card.year}`, text: `This card is from the ${seasonLabel(card.year)} season` });
  const fr = FRANCHISE_BY_ABBR[card.teamAbbr];
  if (fr) out.push({ type: 'season', key: `steam:${fr}`, text: `On the ${fr} in this card's season` });
  const st = data().getSeasonStats(card.id);
  if (st) {
    if (st.ppg >= 27) out.push({ type: 'stats', key: 'ppg27', text: 'Averaged 27+ points in this card\u2019s season' });
    else if (st.ppg >= 20) out.push({ type: 'stats', key: 'ppg20', text: 'Averaged 20+ points in this card\u2019s season' });
    else if (st.ppg < 8) out.push({ type: 'stats', key: 'ppglow', text: 'Scored under 8 a game in this card\u2019s season' });
    if (st.rpg != null && st.rpg >= 11) out.push({ type: 'stats', key: 'rpg11', text: 'Averaged a double-digit rebound total in this card\u2019s season' });
    if (st.apg >= 8) out.push({ type: 'stats', key: 'apg8', text: 'Averaged 8+ assists in this card\u2019s season' });
    if (st.bpg != null && st.bpg >= 2.2) out.push({ type: 'stats', key: 'bpg', text: 'Blocked 2+ shots a game in this card\u2019s season' });
    if (st.age != null) {
      if (st.age <= 21) out.push({ type: 'stats', key: 'young', text: `Was ${st.age} in this card\u2019s season` });
      else if (st.age >= 34) out.push({ type: 'stats', key: 'old', text: `Was ${st.age} in this card\u2019s season` });
    }
    if (st.teamW != null && st.teamL != null) {
      if (st.teamW >= 60) out.push({ type: 'stats', key: 'w60', text: 'His team won 60+ games that season' });
      else if (st.teamW + st.teamL >= 60 && st.teamW / (st.teamW + st.teamL) < 0.33)
        out.push({ type: 'stats', key: 'losing', text: 'His team lost 2 of every 3 games that season' });
    }
  }
  return out;
}

const factCache = new Map<string, Fact[]>();
export function factsForCard(card: PlayerCard): Fact[] {
  let f = factCache.get(card.id);
  if (f) return f;
  const bid = data().BREF_BY_CARD[card.id];
  f = [...(bid ? playerFacts(bid) : []), ...cardFacts(card)];
  factCache.set(card.id, f);
  return f;
}

let keyCounts: Map<string, number> | null = null;
/** How many players (or cards, for season facts) each fact key fits. */
function countOf(key: string, cards: PlayerCard[]): number {
  if (!keyCounts) {
    keyCounts = new Map();
    for (const raw of Object.values(data().FACTS)) {
      const seen = new Set<string>();
      for (const s of raw.split('|')) {
        const k = s.split('~')[1];
        if (k && !seen.has(k)) {
          seen.add(k);
          keyCounts.set(k, (keyCounts.get(k) ?? 0) + 1);
        }
      }
    }
    for (const c of cards) for (const f of cardFacts(c)) keyCounts.set(f.key, (keyCounts.get(f.key) ?? 0) + 1);
  }
  return keyCounts.get(key) ?? 1;
}

/** How good a hint is: not a giveaway, not useless. */
function hintWeight(f: Fact, count: number): number {
  const UNIQUE_OK = ['draftrel', 'mvpvote', 'contest', 'olympics', 'jersey'];
  let w = count <= 1 ? (UNIQUE_OK.includes(f.type) || f.key.includes('year') ? 0.7 : 0.35) : count <= 40 ? 1 : count <= 150 ? 0.55 : 0.15;
  if (f.type === 'name') w *= 0.5;
  if (f.type === 'nickname') w *= 0.6;
  if (f.type === 'position' || f.type === 'season') w *= 0.5;
  return w;
}

/** Roughly how good a player a hint suggests (the computer GM uses it to keep or switch). */
export function hintPrestige(f: Fact): number {
  const k = f.key;
  if (/^(mvp|fmvp|hof|nba75|as10|allnba1|champ5)/.test(k) || /^mvpyear|^mvpdec/.test(k)) return 0.92;
  if (/^(as5-9|allnba|mvptop5|mvp2|dpoy|ptsc|astc|trbc|ppg27|gold|asmvp)/.test(k)) return 0.78;
  if (/^(as2-4|champ|roy|pick:[1-3]$|top5|ppg20|aa1|col:|alldef|apg8|rpg11|w60)/.test(k)) return 0.62;
  if (/^(undrafted|round2|as0long|journey|ppglow|ringless|losing)/.test(k)) return 0.32;
  if (/^as1$|^lottery|^mcd|^smoy|^mip/.test(k)) return 0.55;
  return 0.47;
}

// ---------------------------------------------------------------------------------------------
// Dealing a round
// ---------------------------------------------------------------------------------------------

export interface BriefcaseCase {
  cardId: string;
  hint: Fact;
}

/** Rating mix of a round: busts, role players, starters, stars, superstars. */
const BANDS: [number, number, number][] = [
  [65, 74, 0.22],
  [75, 80, 0.28],
  [81, 86, 0.24],
  [87, 91, 0.14],
  [92, 99, 0.12],
];

export function dealCases(seed: number, cards: PlayerCard[], excludeNames: Set<string>): BriefcaseCase[] {
  const rng = createSeededRng(seed);
  const map = data().BREF_BY_CARD;
  const usable = cards.filter((c) => map[c.id] && !excludeNames.has(c.name.toLowerCase()));
  const used = new Set<string>();
  const picked: PlayerCard[] = [];
  for (let i = 0; i < BRIEFCASE_CASES; i++) {
    let r = rng() * BANDS.reduce((t, b) => t + b[2], 0);
    let band = BANDS[0];
    for (const b of BANDS) {
      r -= b[2];
      if (r <= 0) {
        band = b;
        break;
      }
    }
    let pool = usable.filter((c) => c.ovr >= band[0] && c.ovr <= band[1] && !used.has(c.name.toLowerCase()));
    if (pool.length === 0) pool = usable.filter((c) => !used.has(c.name.toLowerCase()));
    const card = pool[Math.floor(rng() * pool.length)];
    used.add(card.name.toLowerCase());
    picked.push(card);
  }
  // One hint per case; each case in the round gets a different kind of hint.
  const usedTypes = new Map<string, number>();
  const usedKeys = new Set<string>();
  return picked.map((card) => {
    const all = factsForCard(card).filter((f) => !usedKeys.has(f.key));
    const fresh = all.filter((f) => (usedTypes.get(f.type) ?? 0) === 0);
    const candidates = fresh.length ? fresh : all;
    const weights = candidates.map((f) => hintWeight(f, countOf(f.key, cards)));
    let r = rng() * weights.reduce((t, w) => t + w, 0);
    let hint = candidates[0] ?? { type: 'season', key: 'none', text: `A ${card.pos}` };
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        hint = candidates[i];
        break;
      }
    }
    usedTypes.set(hint.type, (usedTypes.get(hint.type) ?? 0) + 1);
    usedKeys.add(hint.key);
    return { cardId: card.id, hint };
  });
}

// ---------------------------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------------------------

export interface BriefcaseRoundResult {
  round: number;
  owner: Side;
  cardId: string;
  caseNo: number;
  switches: number;
}

export interface BriefcaseDeal {
  seed: number;
  firstOwner: Side;
  /** 0-based round; BRIEFCASE_ROUNDS when the teams are set. */
  round: number;
  /** The current round's cases (hidden from clients until opened). */
  cases: BriefcaseCase[];
  /** 'pick': choose your case. 'challenge': choose a case to face it. 'decide': keep or switch.
   *  'won': your case is open, the player is yours (everyone sees all twelve). 'done': teams set. */
  phase: 'pick' | 'challenge' | 'decide' | 'won' | 'done';
  held: number | null;
  challenger: number | null;
  duels: number;
  switches: number;
  /** Cases whose hint is showing. */
  shown: number[];
  /** Cases given up (opened). */
  opened: number[];
  rosters: Record<Side, string[]>;
  history: BriefcaseRoundResult[];
  /** Bumped on every move (a stale tap from a party client is ignored). */
  step: number;
}

export const ownerOf = (d: Pick<BriefcaseDeal, 'firstOwner'>, round: number): Side =>
  round % 2 === 0 ? d.firstOwner : otherSide(d.firstOwner);

function namesOnRosters(rosters: Record<Side, string[]>, cardById: (id: string) => PlayerCard | undefined): Set<string> {
  return new Set([...rosters.A, ...rosters.B].map((id) => cardById(id)?.name.toLowerCase() ?? ''));
}

export function dealBriefcase(seed: number, cards: PlayerCard[]): BriefcaseDeal {
  const firstOwner: Side = createSeededRng(seed ^ 0x9e3779b9)() < 0.5 ? 'A' : 'B';
  return {
    seed,
    firstOwner,
    round: 0,
    cases: dealCases(seed, cards, new Set()),
    phase: 'pick',
    held: null,
    challenger: null,
    duels: 0,
    switches: 0,
    shown: [],
    opened: [],
    rosters: { A: [], B: [] },
    history: [],
    step: 0,
  };
}

export type BriefcaseAction =
  | { kind: 'pick'; index: number }
  | { kind: 'keep' }
  | { kind: 'switch' }
  | { kind: 'next' };

/** Whose move it is ('next' after a round: either GM may press it). */
export function briefcaseActor(d: Pick<BriefcaseDeal, 'phase' | 'round' | 'firstOwner'>): Side | null {
  if (d.phase === 'done' || d.phase === 'won') return null;
  return ownerOf(d, d.round);
}

export function applyBriefcaseAction(
  deal: BriefcaseDeal,
  side: Side,
  action: BriefcaseAction,
  cards: PlayerCard[],
  cardById: (id: string) => PlayerCard | undefined
): { deal: BriefcaseDeal } | { error: string } {
  const d = deal;
  if (d.phase === 'done') return { error: 'The teams are set.' };
  if (action.kind === 'next') {
    if (d.phase !== 'won') return { error: 'Finish the round first.' };
    const round = d.round + 1;
    if (round >= BRIEFCASE_ROUNDS) return { deal: { ...d, round, phase: 'done', step: d.step + 1 } };
    return {
      deal: {
        ...d,
        round,
        cases: dealCases((d.seed + round * 7919) >>> 0, cards, namesOnRosters(d.rosters, cardById)),
        phase: 'pick',
        held: null,
        challenger: null,
        duels: 0,
        switches: 0,
        shown: [],
        opened: [],
        step: d.step + 1,
      },
    };
  }
  if (ownerOf(d, d.round) !== side) return { error: 'It\u2019s the other GM\u2019s round.' };
  if (action.kind === 'pick') {
    const i = Math.floor(Number(action.index));
    if (!(i >= 0 && i < d.cases.length)) return { error: 'No such case.' };
    if (d.phase === 'pick') {
      return { deal: { ...d, held: i, shown: [i], phase: 'challenge', step: d.step + 1 } };
    }
    if (d.phase === 'challenge') {
      if (i === d.held || d.opened.includes(i)) return { error: 'Pick another case.' };
      return { deal: { ...d, challenger: i, shown: d.shown.includes(i) ? d.shown : [...d.shown, i], phase: 'decide', step: d.step + 1 } };
    }
    return { error: 'Keep or switch first.' };
  }
  if (d.phase !== 'decide' || d.held == null || d.challenger == null) return { error: 'Pick a challenger first.' };
  const sw = action.kind === 'switch';
  const held = sw ? d.challenger : d.held;
  const rejected = sw ? d.held : d.challenger;
  const duels = d.duels + 1;
  const next: BriefcaseDeal = {
    ...d,
    held,
    challenger: null,
    opened: [...d.opened, rejected],
    duels,
    switches: d.switches + (sw ? 1 : 0),
    step: d.step + 1,
  };
  if (duels < BRIEFCASE_DUELS) return { deal: { ...next, phase: 'challenge' } };
  // The last duel: your case opens, the player is yours.
  const cardId = d.cases[held].cardId;
  return {
    deal: {
      ...next,
      phase: 'won',
      rosters: { ...d.rosters, [side]: [...d.rosters[side], cardId] },
      history: [...d.history, { round: d.round, owner: side, cardId, caseNo: held + 1, switches: next.switches }],
    },
  };
}

// ---------------------------------------------------------------------------------------------
// What a client may see
// ---------------------------------------------------------------------------------------------

export interface BriefcaseCaseView {
  caseNo: number;
  /** The hint, once the case has been picked (yours or a challenger). */
  hint: string | null;
  /** The player, once the case is open (given up, or every case after the round). */
  cardId: string | null;
}

export interface BriefcaseView extends Omit<BriefcaseDeal, 'cases' | 'seed'> {
  cases: BriefcaseCaseView[];
  owner: Side | null;
}

export function briefcaseView(d: BriefcaseDeal): BriefcaseView {
  const { cases, seed: _seed, ...rest } = d;
  const allOpen = d.phase === 'won';
  return {
    ...rest,
    owner: d.phase === 'done' ? null : ownerOf(d, d.round),
    cases: cases.map((c, i) => ({
      caseNo: i + 1,
      hint: d.shown.includes(i) || allOpen ? c.hint.text : null,
      cardId: d.opened.includes(i) || allOpen ? c.cardId : null,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// The computer GM
// ---------------------------------------------------------------------------------------------

export function cpuBriefcaseAction(deal: BriefcaseDeal, side: Side, rnd: () => number): BriefcaseAction | null {
  if (briefcaseActor(deal) !== side) return null;
  const closed = deal.cases.map((_, i) => i).filter((i) => i !== deal.held && !deal.opened.includes(i));
  if (deal.phase === 'pick' || deal.phase === 'challenge') {
    return { kind: 'pick', index: closed[Math.floor(rnd() * closed.length)] };
  }
  if (deal.phase === 'decide' && deal.held != null && deal.challenger != null) {
    const mine = hintPrestige(deal.cases[deal.held].hint) + (rnd() - 0.5) * 0.3;
    const theirs = hintPrestige(deal.cases[deal.challenger].hint) + (rnd() - 0.5) * 0.3;
    return { kind: theirs > mine ? 'switch' : 'keep' };
  }
  return null;
}
