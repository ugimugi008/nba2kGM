/**
 * Darkroom draft: 13 rounds, 5 face-down cards per round. Each card shows a real
 * season stat line with some numbers covered by the dealer. Both GMs pick one card
 * per round (snake order: A,B · B,A · A,B …); picked cards flip at once, the other
 * three flip when the round ends. After the draft both rosters go to the normal
 * Hardwood lineup screen and SimCast.
 *
 * The dealer is deliberately sneaky. Every card gets a hidden role:
 *  - bait:    weaker player, the covers hide his bad numbers and leave the shiny ones
 *  - sleeper: strong player, the covers hide his best numbers
 *  - double:  a great player dealt (almost) fully open — it looks too good to be true
 *  - twin:    two cards with near-identical visible lines but very different OVR
 *  - mirage:  era clues (3P%, steals, blocks, age) covered so 1965 and 2016 look alike
 *  - blind:   most numbers covered
 *  - honest:  a few random covers
 * Roles are only shown after a card flips.
 */
import type { PlayerCard, Position } from '../types/game';
import { createSeededRng } from './simEngine';
import { normalizePlayerName } from './spinDraft';

// ---------------------------------------------------------------- stat lines

export const DARKROOM_STAT_KEYS = [
  'ppg',
  'rpg',
  'apg',
  'spg',
  'bpg',
  'tsPct',
  'threePct',
  'gp',
  'age',
  'record',
] as const;
export type DarkroomStatKey = (typeof DARKROOM_STAT_KEYS)[number];

/** One real NBA regular season for one card (that team's stint when traded). */
export interface SeasonStatLine {
  gp: number;
  ppg: number;
  rpg: number | null; // not tracked before 1950-51
  apg: number;
  spg: number | null; // not tracked before 1973-74
  bpg: number | null; // not tracked before 1973-74
  tsPct: number | null;
  threePct: number | null; // no 3-point line before 1979-80; null also when 0 attempts
  threePa: number | null; // attempts per game
  age: number | null;
  teamW: number | null;
  teamL: number | null;
}

/** What a face-down card shows: covered keys are simply absent. */
export type VisibleStatLine = Partial<Record<DarkroomStatKey, number | string | null>>;

export function statValue(line: SeasonStatLine, key: DarkroomStatKey): number | null {
  switch (key) {
    case 'record':
      return line.teamW !== null && line.teamL !== null && line.teamW + line.teamL > 0
        ? line.teamW / (line.teamW + line.teamL)
        : null;
    default:
      return line[key] as number | null;
  }
}

export function visibleLine(line: SeasonStatLine, hidden: DarkroomStatKey[]): VisibleStatLine {
  const out: VisibleStatLine = {};
  for (const key of DARKROOM_STAT_KEYS) {
    if (hidden.includes(key)) continue;
    if (key === 'record') {
      out.record = line.teamW !== null && line.teamL !== null ? `${line.teamW}-${line.teamL}` : null;
    } else {
      out[key] = line[key] as number | null;
    }
  }
  return out;
}

// ---------------------------------------------------------------- rounds

export type DarkroomSlot = 'PG' | 'SG' | 'SF' | 'PF' | 'C' | 'ANY';

export const DARKROOM_ROUNDS: { slot: DarkroomSlot; label: string }[] = [
  { slot: 'PG', label: 'Guard' },
  { slot: 'SG', label: 'Guard' },
  { slot: 'SF', label: 'Wing' },
  { slot: 'PF', label: 'Forward' },
  { slot: 'C', label: 'Big' },
  { slot: 'PG', label: 'Guard' },
  { slot: 'SG', label: 'Guard' },
  { slot: 'SF', label: 'Wing' },
  { slot: 'PF', label: 'Forward' },
  { slot: 'C', label: 'Big' },
  { slot: 'ANY', label: 'Wildcard' },
  { slot: 'ANY', label: 'Wildcard' },
  { slot: 'ANY', label: 'Wildcard' },
];
export const DARKROOM_TOTAL_ROUNDS = DARKROOM_ROUNDS.length;
export const DARKROOM_PACK_SIZE = 5;
const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
export type DarkroomLetter = (typeof LETTERS)[number];

export function eligiblePositions(card: PlayerCard): Position[] {
  return [card.pos, ...(card.secondaryPositions ?? []).filter((p) => p !== card.pos)];
}

export function fitsSlot(card: PlayerCard, slot: DarkroomSlot): boolean {
  return slot === 'ANY' || eligiblePositions(card).includes(slot);
}

/** Snake order: P1 then P2 in round 1, P2 then P1 in round 2, and so on. */
export function darkroomDraftOrder(): ('A' | 'B')[] {
  const order: ('A' | 'B')[] = [];
  for (let r = 0; r < DARKROOM_TOTAL_ROUNDS; r++) {
    order.push(...((r % 2 === 0 ? ['A', 'B'] : ['B', 'A']) as ('A' | 'B')[]));
  }
  return order;
}

// ---------------------------------------------------------------- the deal

export type DealRole = 'bait' | 'sleeper' | 'double' | 'twin' | 'mirage' | 'blind' | 'honest';
export type DealTheme = 'classic' | 'twins' | 'mirage' | 'ambush' | 'blind' | 'minefield';

export interface DarkroomDealtCard {
  letter: DarkroomLetter;
  cardId: string;
  hidden: DarkroomStatKey[];
  role: DealRole;
}

export interface DarkroomPack {
  round: number;
  slot: DarkroomSlot;
  theme: DealTheme;
  cards: DarkroomDealtCard[];
}

/** Full deal, kept on the server (party) or in local state (solo). Never sent to a client as-is. */
export interface DarkroomDeal {
  seed: number;
  packs: DarkroomPack[];
}

export const ROLE_LABELS: Record<DealRole, string> = {
  bait: 'Bait',
  sleeper: 'Sleeper',
  double: 'Double bluff',
  twin: 'Twin',
  mirage: 'Era mirage',
  blind: 'Blind',
  honest: 'Straight deal',
};

export const THEME_LABELS: Record<DealTheme, string> = {
  classic: 'Mixed bag',
  twins: 'Lookalikes',
  mirage: 'Era mirage',
  ambush: 'Superstar ambush',
  blind: 'Lights out',
  minefield: 'Minefield',
};

interface PoolCard {
  card: PlayerCard;
  line: SeasonStatLine;
  norm: string;
}

type Rng = () => number;

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickOne<T>(arr: T[], rng: Rng): T | undefined {
  return arr.length ? arr[Math.floor(rng() * arr.length)] : undefined;
}

/** Percentile (0..1) of each stat across every card, so "good" and "bad" numbers are era-blind. */
export function buildPercentiles(lines: SeasonStatLine[]): (key: DarkroomStatKey, v: number | null) => number {
  const sorted = new Map<DarkroomStatKey, number[]>();
  for (const key of DARKROOM_STAT_KEYS) {
    const vals = lines.map((l) => statValue(l, key)).filter((v): v is number => v !== null);
    sorted.set(key, vals.sort((a, b) => a - b));
  }
  return (key, v) => {
    if (v === null) return 0.5;
    const arr = sorted.get(key)!;
    if (arr.length === 0) return 0.5;
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo / arr.length;
  };
}

/** Keys whose value says something about quality (age and games played are neutral clues). */
const QUALITY_KEYS: DarkroomStatKey[] = ['ppg', 'rpg', 'apg', 'spg', 'bpg', 'tsPct', 'threePct', 'record'];
const ERA_KEYS: DarkroomStatKey[] = ['threePct', 'spg', 'bpg'];

function lineDistance(a: SeasonStatLine, b: SeasonStatLine): number {
  const d = (x: number | null, y: number | null, s: number) => (x === null || y === null ? 0.6 : Math.abs(x - y) / s);
  return d(a.ppg, b.ppg, 4) + d(a.rpg, b.rpg, 2.5) + d(a.apg, b.apg, 2) + d(a.tsPct, b.tsPct, 5) * 0.6;
}

function randomCoverCount(rng: Rng): number {
  const r = rng();
  if (r < 0.06) return 0;
  if (r < 0.36) return 1;
  if (r < 0.7) return 2;
  if (r < 0.88) return 3;
  if (r < 0.96) return 4;
  return 5;
}

function coversFor(
  pc: PoolCard,
  role: DealRole,
  rng: Rng,
  pct: (key: DarkroomStatKey, v: number | null) => number,
  twinKeys: DarkroomStatKey[] = []
): DarkroomStatKey[] {
  const ranked = QUALITY_KEYS.filter((k) => statValue(pc.line, k) !== null).sort(
    (a, b) => pct(a, statValue(pc.line, a)) - pct(b, statValue(pc.line, b))
  ); // worst → best
  const hidden = new Set<DarkroomStatKey>();
  const addRandom = (n: number) => {
    for (const k of shuffle([...DARKROOM_STAT_KEYS], rng)) {
      if (hidden.size >= n) break;
      hidden.add(k);
    }
  };
  switch (role) {
    case 'bait': {
      const n = 2 + Math.floor(rng() * 3);
      ranked.slice(0, n).forEach((k) => hidden.add(k));
      if (rng() < 0.5) hidden.add('age');
      break;
    }
    case 'sleeper': {
      const n = 2 + Math.floor(rng() * 2);
      [...ranked].reverse().slice(0, n).forEach((k) => hidden.add(k));
      if (rng() < 0.4) hidden.add('record');
      break;
    }
    case 'double':
      if (rng() < 0.5) hidden.add(rng() < 0.5 ? 'age' : 'gp');
      break;
    case 'twin':
      twinKeys.forEach((k) => hidden.add(k));
      if (rng() < 0.5) hidden.add('age');
      break;
    case 'mirage':
      ERA_KEYS.forEach((k) => hidden.add(k));
      hidden.add('age');
      if (rng() < 0.5) hidden.add(pickOne(['tsPct', 'record', 'gp'] as DarkroomStatKey[], rng)!);
      break;
    case 'blind':
      addRandom(5 + Math.floor(rng() * 3));
      break;
    default:
      addRandom(randomCoverCount(rng));
  }
  // A dash where steals/blocks/3P% should be gives the era away; usually cover it.
  if (role !== 'double') {
    for (const k of ERA_KEYS) {
      if (statValue(pc.line, k) === null && rng() < 0.7) hidden.add(k);
    }
  }
  // Never cover everything: a card always shows at least two numbers.
  const shown = DARKROOM_STAT_KEYS.filter((k) => !hidden.has(k));
  if (shown.length < 2) {
    for (const k of ['ppg', 'rpg', 'apg'] as DarkroomStatKey[]) {
      hidden.delete(k);
      if (DARKROOM_STAT_KEYS.filter((x) => !hidden.has(x)).length >= 2) break;
    }
  }
  return DARKROOM_STAT_KEYS.filter((k) => hidden.has(k));
}

function chooseTheme(rng: Rng, slot: DarkroomSlot): DealTheme {
  const r = rng();
  if (r < 0.33) return 'classic';
  if (r < 0.53) return 'twins';
  if (r < 0.67) return 'mirage';
  if (r < 0.8) return slot === 'ANY' ? 'ambush' : rng() < 0.75 ? 'ambush' : 'classic';
  if (r < 0.9) return 'blind';
  return 'minefield';
}

const tierOf = (ovr: number) => (ovr >= 90 ? 'A' : ovr >= 85 ? 'B' : ovr >= 80 ? 'C' : ovr >= 74 ? 'D' : 'E');

function dealPack(
  round: number,
  slot: DarkroomSlot,
  pool: PoolCard[],
  usedNames: Set<string>,
  rng: Rng,
  pct: (key: DarkroomStatKey, v: number | null) => number
): DarkroomPack {
  const avail = shuffle(
    pool.filter((p) => !usedNames.has(p.norm) && fitsSlot(p.card, slot)),
    rng
  );
  const chosen: { pc: PoolCard; role: DealRole }[] = [];
  const chosenNames = new Set<string>();
  const take = (pc: PoolCard | undefined, role: DealRole) => {
    if (!pc || chosenNames.has(pc.norm) || chosen.length >= DARKROOM_PACK_SIZE) return false;
    chosen.push({ pc, role });
    chosenNames.add(pc.norm);
    return true;
  };
  const fromTiers = (tiers: string) =>
    avail.find((p) => !chosenNames.has(p.norm) && tiers.includes(tierOf(p.card.ovr)));
  // Bait: the flashiest box score among the weaker cards (volume scorers on bad teams…).
  const flashy = (pc: PoolCard) => pct('ppg', pc.line.ppg) * 2 + pct('apg', pc.line.apg) + pct('rpg', pc.line.rpg);
  const baitFrom = (tiers: string) =>
    avail
      .filter((p) => !chosenNames.has(p.norm) && tiers.includes(tierOf(p.card.ovr)))
      .slice(0, 40)
      .sort((a, b) => flashy(b) - flashy(a))[0];
  // Sleeper: the quietest box score among the strong cards (defenders, low-usage stars).
  const sleeperFrom = (tiers: string) =>
    avail
      .filter((p) => !chosenNames.has(p.norm) && tiers.includes(tierOf(p.card.ovr)))
      .slice(0, 30)
      .sort((a, b) => flashy(a) - flashy(b))[0];
  let theme = chooseTheme(rng, slot);

  if (theme === 'twins') {
    const anchor = avail.find((p) => 'BCD'.includes(tierOf(p.card.ovr)));
    const twin = anchor
      ? avail
          .filter((p) => p.norm !== anchor.norm && Math.abs(p.card.ovr - anchor.card.ovr) >= 6)
          .sort((a, b) => lineDistance(a.line, anchor.line) - lineDistance(b.line, anchor.line))[0]
      : undefined;
    if (anchor && twin && lineDistance(anchor.line, twin.line) < 2.2) {
      // Cover the numbers that would tell the two apart.
      const diffKeys = QUALITY_KEYS.filter(
        (k) => statValue(anchor.line, k) !== null && statValue(twin.line, k) !== null
      )
        .sort(
          (a, b) =>
            Math.abs(pct(b, statValue(anchor.line, b)) - pct(b, statValue(twin.line, b))) -
            Math.abs(pct(a, statValue(anchor.line, a)) - pct(a, statValue(twin.line, a)))
        )
        .slice(0, 2);
      take(anchor, 'twin');
      take(twin, 'twin');
      (chosen[0] as { twinKeys?: DarkroomStatKey[] }).twinKeys = diffKeys;
      (chosen[1] as { twinKeys?: DarkroomStatKey[] }).twinKeys = diffKeys;
      if (rng() < 0.5) take(sleeperFrom('AB'), 'sleeper');
      else take(fromTiers('AB'), 'honest');
      take(baitFrom('DE'), 'bait');
    } else {
      theme = 'classic';
    }
  }

  if (theme === 'mirage') {
    const old = avail.filter((p) => p.card.year <= 1985);
    const modern = avail.filter((p) => p.card.year >= 2000);
    if (old.length >= 2 && modern.length >= 3) {
      take(old.find((p) => 'AB'.includes(tierOf(p.card.ovr))) ?? old[0], 'mirage');
      take(old.find((p) => !chosenNames.has(p.norm) && 'DE'.includes(tierOf(p.card.ovr))) ?? old[1], 'mirage');
      take(modern.find((p) => 'AB'.includes(tierOf(p.card.ovr))), 'mirage');
      take(modern.find((p) => !chosenNames.has(p.norm) && 'CD'.includes(tierOf(p.card.ovr))), 'mirage');
    } else {
      theme = 'classic';
    }
  }

  if (theme === 'ambush') {
    const stars = avail.filter((p) => tierOf(p.card.ovr) === 'A');
    if (stars.length >= 2) {
      take(stars[0], 'double');
      take(stars[1], 'sleeper');
      take(baitFrom('CDE'), 'bait');
    } else {
      theme = 'classic';
    }
  }

  if (theme === 'minefield') {
    take(sleeperFrom('B'), 'sleeper');
    take(baitFrom('DE'), 'bait');
    take(baitFrom('CD'), 'bait');
  }

  if (theme === 'blind') {
    take(fromTiers('AB'), 'blind');
    take(fromTiers('DE'), 'blind');
    take(fromTiers('C'), rng() < 0.5 ? 'blind' : 'honest');
  }

  if (theme === 'classic') {
    const r = rng();
    if (r < 0.45) take(sleeperFrom('AB'), 'sleeper');
    else take(fromTiers('AB'), r < 0.7 ? 'double' : 'honest');
    take(baitFrom('DE'), 'bait');
    take(fromTiers('C'), 'honest');
  }

  // Fill the rest with a spread of tiers, then anything.
  const fillOrder = theme === 'minefield' ? ['C', 'BC', 'D'] : ['C', 'D', 'BC', 'E', 'AB'];
  for (const tiers of fillOrder) {
    if (chosen.length >= DARKROOM_PACK_SIZE) break;
    take(fromTiers(tiers), theme === 'mirage' ? 'mirage' : rng() < 0.25 ? 'blind' : 'honest');
  }
  for (const p of avail) {
    if (chosen.length >= DARKROOM_PACK_SIZE) break;
    take(p, 'honest');
  }

  const cards = shuffle(chosen, rng).map((c, i) => ({
    letter: LETTERS[i],
    cardId: c.pc.card.id,
    role: c.role,
    hidden: coversFor(c.pc, c.role, rng, pct, (c as { twinKeys?: DarkroomStatKey[] }).twinKeys),
  }));
  return { round, slot, theme, cards };
}

export interface DarkroomPoolSource {
  cards: PlayerCard[];
  statsFor: (cardId: string) => SeasonStatLine | null;
}

/** Cards that can be dealt: every card with a real season line (custom cards excluded). */
export function buildDarkroomPool(src: DarkroomPoolSource): PoolCard[] {
  const out: PoolCard[] = [];
  for (const card of src.cards) {
    if (card.isCustom) continue;
    const line = src.statsFor(card.id);
    if (!line || line.gp <= 0) continue;
    out.push({ card, line, norm: normalizePlayerName(card.name) });
  }
  return out;
}

let cachedPct: { key: unknown; fn: (key: DarkroomStatKey, v: number | null) => number } | null = null;

export function dealDarkroom(seed: number, src: DarkroomPoolSource): DarkroomDeal {
  const pool = buildDarkroomPool(src);
  if (!cachedPct || cachedPct.key !== src.cards) {
    cachedPct = { key: src.cards, fn: buildPercentiles(pool.map((p) => p.line)) };
  }
  const pct = cachedPct.fn;
  const rng = createSeededRng(seed);
  const used = new Set<string>();
  const packs: DarkroomPack[] = [];
  DARKROOM_ROUNDS.forEach((r, i) => {
    const pack = dealPack(i, r.slot, pool, used, rng, pct);
    const byId = new Map(pool.map((p) => [p.card.id, p]));
    pack.cards.forEach((c) => used.add(byId.get(c.cardId)!.norm));
    packs.push(pack);
  });
  return { seed, packs };
}

// ---------------------------------------------------------------- what clients see

export interface DarkroomCardView {
  letter: DarkroomLetter;
  /** Real card id once the card has flipped, null while face-down. */
  cardId: string | null;
  /** Position printed on the card (the round's slot); null in wildcard rounds. */
  shownPos: Position | null;
  line: VisibleStatLine;
  hidden: DarkroomStatKey[];
  pickedBy: 'A' | 'B' | null;
  /** Dealer's trick, revealed when the round ends. */
  role: DealRole | null;
}

export interface DarkroomPackView {
  round: number;
  slot: DarkroomSlot;
  label: string;
  theme: DealTheme | null;
  cards: DarkroomCardView[];
}

export interface DarkroomView {
  currentRound: number;
  totalRounds: number;
  packs: DarkroomPackView[];
}

export interface DarkroomProgress {
  pickIndex: number;
  draftOrder: ('A' | 'B')[];
  teamARoster: string[];
  teamBRoster: string[];
}

export function currentDarkroomRound(p: DarkroomProgress): number {
  return Math.floor(p.pickIndex / 2);
}

/** The face-down view of a deal. Unflipped cards carry no id, name or rating. */
export function buildDarkroomView(
  deal: DarkroomDeal,
  progress: DarkroomProgress,
  statsFor: (cardId: string) => SeasonStatLine | null
): DarkroomView {
  const current = currentDarkroomRound(progress);
  const draftDone = progress.pickIndex >= progress.draftOrder.length;
  const a = new Set(progress.teamARoster);
  const b = new Set(progress.teamBRoster);
  const packs = deal.packs.slice(0, Math.min(current + 1, deal.packs.length)).map((pack) => {
    const roundOver = draftDone || pack.round < current;
    return {
      round: pack.round,
      slot: pack.slot,
      label: DARKROOM_ROUNDS[pack.round].label,
      theme: roundOver ? pack.theme : null,
      cards: pack.cards.map((c) => {
        const pickedBy = a.has(c.cardId) ? 'A' : b.has(c.cardId) ? 'B' : null;
        const flipped = roundOver || pickedBy !== null;
        const line = statsFor(c.cardId);
        return {
          letter: c.letter,
          cardId: flipped ? c.cardId : null,
          shownPos: pack.slot === 'ANY' ? null : (pack.slot as Position),
          // Once a card flips, every number is shown; `hidden` still says what was covered.
          line: line ? visibleLine(line, flipped ? [] : c.hidden) : {},
          hidden: c.hidden,
          pickedBy,
          // The dealer's trick is only revealed when the whole round develops.
          role: roundOver ? c.role : null,
        } as DarkroomCardView;
      }),
    };
  });
  return { currentRound: current, totalRounds: DARKROOM_TOTAL_ROUNDS, packs };
}

/** Resolve a letter in the current round to the real card id (server/solo only). */
export function resolveDarkroomPick(
  deal: DarkroomDeal,
  progress: DarkroomProgress,
  letter: string
): { cardId?: string; error?: string } {
  const round = currentDarkroomRound(progress);
  const pack = deal.packs[round];
  if (!pack) return { error: 'The darkroom draft is over.' };
  const card = pack.cards.find((c) => c.letter === letter);
  if (!card) return { error: 'No such card in this round.' };
  if (progress.teamARoster.includes(card.cardId) || progress.teamBRoster.includes(card.cardId)) {
    return { error: 'That card was already taken.' };
  }
  return { cardId: card.cardId };
}

// ---------------------------------------------------------------- CPU GM

/**
 * Reads only the numbers a human could see. Covered numbers count as league-average,
 * and the CPU is a little paranoid about cards that look too good while fully open.
 */
export function darkroomCardScore(line: VisibleStatLine): number {
  const n = (k: DarkroomStatKey, fallback: number) => {
    const v = line[k];
    return typeof v === 'number' ? v : fallback;
  };
  let winPct = 0.5;
  if (typeof line.record === 'string') {
    const [w, l] = line.record.split('-').map(Number);
    if (w + l > 0) winPct = w / (w + l);
  }
  return (
    n('ppg', 11) * 1.0 +
    n('rpg', 5) * 0.75 +
    n('apg', 2.6) * 1.0 +
    n('spg', 0.9) * 2.0 +
    n('bpg', 0.6) * 1.6 +
    (n('tsPct', 55) - 55) * 0.25 +
    (winPct - 0.5) * 10
  );
}

export function cpuPickDarkroomLetter(pack: DarkroomPackView, rng: Rng): DarkroomLetter | null {
  const open = pack.cards.filter((c) => c.pickedBy === null);
  if (open.length === 0) return null;
  const scored = open
    .map((c) => {
      let s = darkroomCardScore(c.line) + (rng() - 0.5) * 4;
      // Suspicion: a gaudy card with nothing covered smells like a trap… sometimes.
      if (c.hidden.length === 0 && s > 30 && rng() < 0.35) s -= 8;
      // Double-think: big scoring with efficiency and record covered might be empty calories.
      const ppg = c.line.ppg;
      if (typeof ppg === 'number' && ppg >= 17 && c.hidden.includes('tsPct') && rng() < 0.55) s -= 4;
      if (typeof ppg === 'number' && ppg >= 17 && c.hidden.includes('record') && rng() < 0.4) s -= 3;
      // …and a quiet line with lots of covers might be hiding a star.
      if (c.hidden.length >= 3 && rng() < 0.3) s += 3;
      return { c, s };
    })
    .sort((x, y) => y.s - x.s);
  return scored[0].c.letter;
}
