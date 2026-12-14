/**
 * Darkroom draft: 13 rounds, 5 face-down cards per round. Each card shows a real
 * season stat line with some numbers covered by the dealer. Both GMs pick one card
 * per round (snake order: A,B · B,A · A,B …); picked cards flip at once, the other
 * three flip when the round ends. After the draft both rosters go to the normal
 * lineup screen and SimCast.
 *
 * The dealer is deliberately sneaky. Every card gets a hidden role:
 *  - bait:    weaker player, the covers hide his bad numbers and leave the shiny ones
 *  - sleeper: strong player, the covers hide his best numbers
 *  - double:  a great player dealt (almost) fully open — it looks too good to be true
 *  - twin:    two cards with near-identical visible lines but very different OVR
 *  - mirage:  era clues (3P%, steals, blocks, age) covered so 1965 and 2016 look alike
 *  - blind:   most numbers covered
 *  - honest:  a few random covers
 * Roles are never shown to the players — they have to read the cards themselves.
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

export const DARKROOM_ROUNDS: { slot: DarkroomSlot; label: string; short: string }[] = [
  { slot: 'PG', label: 'Point Guard', short: 'PG' },
  { slot: 'SG', label: 'Shooting Guard', short: 'SG' },
  { slot: 'SF', label: 'Small Forward', short: 'SF' },
  { slot: 'PF', label: 'Power Forward', short: 'PF' },
  { slot: 'C', label: 'Center', short: 'C' },
  { slot: 'PG', label: 'Point Guard', short: 'PG' },
  { slot: 'SG', label: 'Shooting Guard', short: 'SG' },
  { slot: 'SF', label: 'Small Forward', short: 'SF' },
  { slot: 'PF', label: 'Power Forward', short: 'PF' },
  { slot: 'C', label: 'Center', short: 'C' },
  { slot: 'ANY', label: 'Wildcard', short: 'WILD' },
  { slot: 'ANY', label: 'Wildcard', short: 'WILD' },
  { slot: 'ANY', label: 'Wildcard', short: 'WILD' },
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

/**
 * Where the current round stands:
 *  picking — the GMs lock in one card each, face-down (the first lock stays secret)
 *  chosen  — both picks are flipped for both GMs
 *  all     — someone pressed "reveal": the three cards nobody took flip too
 * Then someone presses "next round".
 */
export type DarkroomStage = 'picking' | 'chosen' | 'all';

/** Full deal, kept on the server (party) or in local state (solo). Never sent to a client as-is. */
/**
 * Darkroom shows each card's own season; Rookie Mayhem shows the player's rookie season;
 * Season Sniper shows the player's name and season only — no rating, no numbers.
 */
export type DarkroomVariant = 'darkroom' | 'rookie' | 'sniper';

/** Draft modes that run on the face-down card flow (Darkroom, Rookie Mayhem, Season Sniper). */
export function isDarkroomMode(mode: string | undefined | null): mode is DarkroomVariant {
  return mode === 'darkroom' || mode === 'rookie' || mode === 'sniper';
}

export interface DarkroomDeal {
  seed: number;
  /** Absent on deals made before Rookie Mayhem existed: treat as 'darkroom'. */
  variant?: DarkroomVariant;
  packs: DarkroomPack[];
  round: number;
  stage: DarkroomStage;
  /** Cards locked in this round but not yet flipped. */
  pending: { A: string | null; B: string | null };
}

interface PoolCard {
  card: PlayerCard;
  line: SeasonStatLine;
  norm: string;
  /** Season the shown line is from (the card's season, or the rookie season in Rookie Mayhem). */
  year: number;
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
/** Season still being played (its games-played and team record are partial). */
export const CURRENT_SEASON_YEAR = 2027;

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
  twinKeys: DarkroomStatKey[] = [],
  gentle = false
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
      const n = (gentle ? 1 : 2) + Math.floor(rng() * (gentle ? 2 : 3));
      ranked.slice(0, n).forEach((k) => hidden.add(k));
      if (rng() < 0.5) hidden.add('age');
      break;
    }
    case 'sleeper': {
      const n = (gentle ? 1 : 2) + Math.floor(rng() * 2);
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
      addRandom((gentle ? 4 : 5) + Math.floor(rng() * (gentle ? 2 : 3)));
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
  // A 2026-27 card is a season still in progress: 18 games and an 11-11 record give it away.
  if (pc.year === CURRENT_SEASON_YEAR) {
    if (rng() < 0.85) hidden.add('gp');
    if (rng() < 0.85) hidden.add('record');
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

/**
 * How many cards in a pack are of the same top calibre (within 3 OVR of the best card).
 *  none   — no star at all: the best card is 84 or lower
 *  pair   — two cards share the top
 *  trio / quad — three or four of them
 *  loaded — all five are stars of nearly the same rating
 * Varies from round to round so the shape of a pack gives nothing away.
 */
export type DealCalibre = 'none' | 'pair' | 'trio' | 'quad' | 'loaded';
const CALIBRE_TOP: Record<DealCalibre, number> = { none: 2, pair: 2, trio: 3, quad: 4, loaded: 5 };

function chooseCalibre(rng: Rng): DealCalibre {
  const r = rng();
  if (r < 0.13) return 'none';
  if (r < 0.43) return 'pair';
  if (r < 0.68) return 'trio';
  if (r < 0.86) return 'quad';
  return 'loaded';
}

const tierOf = (ovr: number) => (ovr >= 90 ? 'A' : ovr >= 85 ? 'B' : ovr >= 80 ? 'C' : ovr >= 74 ? 'D' : 'E');

/** Each player's career best (peak OVR), the year of it, and a fame score (peak + how many cards he has). */
const fameCache = new WeakMap<PoolCard[], Map<string, { peak: number; peakYear: number; fame: number }>>();
function sniperFame(pool: PoolCard[]) {
  let m = fameCache.get(pool);
  if (m) return m;
  m = new Map();
  for (const p of pool) {
    const cur = m.get(p.norm);
    if (!cur) m.set(p.norm, { peak: p.card.ovr, peakYear: p.card.year, fame: 0, n: 1 } as never);
    else {
      (cur as unknown as { n: number }).n++;
      if (p.card.ovr > cur.peak) {
        cur.peak = p.card.ovr;
        cur.peakYear = p.card.year;
      }
    }
  }
  for (const v of m.values()) v.fame = v.peak + Math.min(8, (v as unknown as { n: number }).n) * 0.75;
  fameCache.set(pool, m);
  return m;
}

function dealPack(
  round: number,
  slot: DarkroomSlot,
  pool: PoolCard[],
  usedNames: Set<string>,
  rng: Rng,
  pct: (key: DarkroomStatKey, v: number | null) => number,
  variant: DarkroomVariant = 'darkroom'
): DarkroomPack {
  const open = shuffle(
    pool.filter((p) => !usedNames.has(p.norm) && fitsSlot(p.card, slot)),
    rng
  );
  let calibre = chooseCalibre(rng);
  const modest = open.filter((p) => p.card.ovr <= 84);
  if (calibre === 'none' && modest.length < 12) calibre = 'pair';
  const avail = calibre === 'none' ? modest : open;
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
  // In Rookie Mayhem the rookie line is the only real clue, so the dealer doesn't go
  // hunting for the most misleading ones — a random weaker / stronger card plays the part.
  const hunt = variant !== 'rookie';
  const baitFrom = (tiers: string) =>
    avail
      .filter((p) => !chosenNames.has(p.norm) && tiers.includes(tierOf(p.card.ovr)))
      .slice(0, hunt ? 40 : 1)
      .sort((a, b) => flashy(b) - flashy(a))[0];
  // Sleeper: the quietest box score among the strong cards (defenders, low-usage stars).
  const sleeperFrom = (tiers: string) =>
    avail
      .filter((p) => !chosenNames.has(p.norm) && tiers.includes(tierOf(p.card.ovr)))
      .slice(0, hunt ? 30 : 1)
      .sort((a, b) => flashy(a) - flashy(b))[0];
  let theme = chooseTheme(rng, slot);

  if (variant === 'sniper') {
    // Season Sniper: names are face-up, so the trap is the season. Themes:
    //  classic   — a star at his peak or an unsung peak season, one fallen/raw big name, a filler
    //  ambush    — two big names, only one of them in his prime, plus an unsung peak
    //  minefield — two big names in the wrong season and one quiet peak season
    const famous = sniperFame(pool);
    const r = rng();
    theme = r < 0.5 ? 'classic' : r < 0.78 ? 'ambush' : 'minefield';
    const open = (pc: PoolCard) => !chosenNames.has(pc.norm);
    // Fallen or not-yet star: a big name (career best 88+) dealt 7+ below his best season.
    const fallen = () =>
      avail.find((p) => open(p) && (famous.get(p.norm)?.peak ?? 0) >= 88 && (famous.get(p.norm)!.peak - p.card.ovr) >= 7);
    // Star in his prime: within a point of his best season.
    const prime = () =>
      avail.find((p) => open(p) && p.card.ovr >= 88 && (famous.get(p.norm)!.peak - p.card.ovr) <= 1);
    // Unsung peak: a strong season from a player with few cards and a modest career best.
    const unsung = () =>
      avail
        .filter((p) => open(p) && p.card.ovr >= 82 && famous.get(p.norm)!.peak - p.card.ovr <= 1)
        .slice(0, 40)
        .sort((a, b) => famous.get(a.norm)!.fame - famous.get(b.norm)!.fame)[0];
    if (calibre !== 'loaded') {
      if (theme === 'classic') {
        take(rng() < 0.5 ? prime() : unsung(), 'sleeper');
        take(fallen(), 'bait');
        take(fromTiers('C'), 'honest');
      } else if (theme === 'ambush') {
        take(prime(), 'double');
        take(fallen(), 'bait');
        take(unsung(), 'sleeper');
      } else {
        take(fallen(), 'bait');
        take(fallen(), 'bait');
        take(unsung(), 'sleeper');
      }
    }
  } else if (calibre === 'loaded') {
    // Five stars within a couple of points of each other: every pick is a good one,
    // the covers decide who reads the room best.
    const anchors = avail.filter((p) => p.card.ovr >= 86);
    const anchor = pickOne(anchors, rng);
    const band = anchor ? avail.filter((p) => Math.abs(p.card.ovr - anchor.card.ovr) <= 2) : [];
    const names = new Set(band.map((p) => p.norm));
    if (anchor && names.size >= DARKROOM_PACK_SIZE) {
      theme = 'classic';
      const roles: DealRole[] = shuffle(['double', 'sleeper', 'sleeper', 'blind', 'honest'], rng);
      take(anchor, roles[0]);
      for (const p of band) take(p, roles[chosen.length] ?? 'honest');
    } else {
      calibre = 'quad';
    }
  }

  if (calibre === 'loaded' || variant === 'sniper') {
    // already dealt
  } else if (theme === 'twins') {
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

  if (calibre !== 'loaded' && variant !== 'sniper' && theme === 'mirage') {
    const old = avail.filter((p) => p.year <= 1985);
    const modern = avail.filter((p) => p.year >= 2000);
    if (old.length >= 2 && modern.length >= 3) {
      take(old.find((p) => 'AB'.includes(tierOf(p.card.ovr))) ?? old[0], 'mirage');
      take(old.find((p) => !chosenNames.has(p.norm) && 'DE'.includes(tierOf(p.card.ovr))) ?? old[1], 'mirage');
      take(modern.find((p) => 'AB'.includes(tierOf(p.card.ovr))), 'mirage');
      take(modern.find((p) => !chosenNames.has(p.norm) && 'CD'.includes(tierOf(p.card.ovr))), 'mirage');
    } else {
      theme = 'classic';
    }
  }

  if (calibre !== 'loaded' && variant !== 'sniper' && theme === 'ambush') {
    const stars = avail.filter((p) => tierOf(p.card.ovr) === 'A');
    if (stars.length >= 2) {
      take(stars[0], 'double');
      take(stars[1], 'sleeper');
      take(baitFrom('CDE'), 'bait');
    } else {
      theme = 'classic';
    }
  }

  if (calibre !== 'loaded' && variant !== 'sniper' && theme === 'minefield') {
    take(sleeperFrom('B'), 'sleeper');
    take(baitFrom('DE'), 'bait');
    take(baitFrom('CD'), 'bait');
  }

  if (calibre !== 'loaded' && variant !== 'sniper' && theme === 'blind') {
    take(fromTiers('AB'), 'blind');
    take(fromTiers('DE'), 'blind');
    take(fromTiers('C'), rng() < 0.5 ? 'blind' : 'honest');
  }

  if (calibre !== 'loaded' && variant !== 'sniper' && theme === 'classic') {
    const r = rng();
    if (r < 0.45) take(sleeperFrom('AB'), 'sleeper');
    else take(fromTiers('AB'), r < 0.7 ? 'double' : 'honest');
    take(baitFrom('DE'), 'bait');
    take(fromTiers('C'), 'honest');
  }

  // Make sure the pack has its calibre: k cards within 3 OVR of the best one, so
  // picking second still gets real value — and some rounds are stacked all the way.
  if (chosen.length === 0) take(fromTiers('ABC') ?? avail[0], 'honest');
  const wantTop = CALIBRE_TOP[calibre];
  const dropOrder: DealRole[] = ['honest', 'blind', 'bait', 'mirage', 'twin', 'sleeper', 'double'];
  const ensureTop = () => {
    for (let guard = 0; guard < 2 * DARKROOM_PACK_SIZE; guard++) {
      const best = Math.max(...chosen.map((c) => c.pc.card.ovr));
      if (chosen.filter((c) => best - c.pc.card.ovr <= 3).length >= wantTop) return;
      const costar = avail.find(
        (p) => !chosenNames.has(p.norm) && p.card.ovr <= best && best - p.card.ovr <= 3
      );
      if (!costar) {
        // Nobody close to the top card is left: take the top card out instead.
        if (chosen.length <= 1) return;
        const top = chosen.find((c) => c.pc.card.ovr === best)!;
        chosenNames.delete(top.pc.norm);
        chosen.splice(chosen.indexOf(top), 1);
        continue;
      }
      if (chosen.length >= DARKROOM_PACK_SIZE) {
        const out = chosen
          .filter((c) => best - c.pc.card.ovr > 3)
          .sort((x, y) => dropOrder.indexOf(x.role) - dropOrder.indexOf(y.role) || x.pc.card.ovr - y.pc.card.ovr)[0];
        if (!out) return;
        chosenNames.delete(out.pc.norm);
        chosen.splice(chosen.indexOf(out), 1);
      }
      const r = rng();
      take(costar, theme === 'mirage' ? 'mirage' : r < 0.4 ? 'sleeper' : r < 0.6 ? 'blind' : 'honest');
    }
  };
  ensureTop();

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
  // The fill may have brought in a new top card: check the calibre once more.
  ensureTop();
  // Top up (if the check took a card out) without bringing in a new top card.
  const top = Math.max(...chosen.map((c) => c.pc.card.ovr));
  for (const p of [...avail.filter((x) => x.card.ovr <= top), ...avail]) {
    if (chosen.length >= DARKROOM_PACK_SIZE) break;
    take(p, 'honest');
  }

  const cards = shuffle(chosen, rng).map((c, i) => ({
    letter: LETTERS[i],
    cardId: c.pc.card.id,
    role: c.role,
    // Season Sniper shows no numbers at all, so there is nothing to cover.
    // Rookie lines already mislead on their own (Kobe scored 7.6 as a rookie), so the
    // dealer covers a little less there.
    hidden:
      variant === 'sniper'
        ? []
        : coversFor(c.pc, c.role, rng, pct, (c as { twinKeys?: DarkroomStatKey[] }).twinKeys, variant === 'rookie'),
  }));
  if (variant !== 'sniper') balanceLooks(cards, new Map(chosen.map((c) => [c.pc.card.id, c.pc])), pct);
  return { round, slot, theme, cards };
}

/**
 * No card should be the obvious pick. While one card's visible line towers over the
 * third-best looking card, the dealer covers that card's most eye-catching number.
 */
function balanceLooks(
  cards: DarkroomDealtCard[],
  byId: Map<string, PoolCard>,
  pct: (key: DarkroomStatKey, v: number | null) => number
) {
  const weight: Partial<Record<DarkroomStatKey, number>> = { ppg: 1, rpg: 0.75, apg: 1, spg: 2, bpg: 1.6 };
  const avg: Partial<Record<DarkroomStatKey, number>> = { ppg: 11, rpg: 5, apg: 2.6, spg: 0.9, bpg: 0.6 };
  const lift = (line: SeasonStatLine, k: DarkroomStatKey) => {
    const v = statValue(line, k);
    if (v === null) return -99;
    if (k === 'tsPct') return (v - 55) * 0.25;
    if (k === 'record') return (v - 0.5) * 10;
    if (k === 'threePct') return pct(k, v) - 0.5;
    return (v - (avg[k] ?? 0)) * (weight[k] ?? 0);
  };
  for (let pass = 0; pass < 3; pass++) {
    const scored = cards
      .map((c) => ({ c, s: darkroomCardScore(visibleLine(byId.get(c.cardId)!.line, c.hidden)) }))
      .sort((a, b) => b.s - a.s);
    if (scored[0].s - scored[1].s <= 6) return;
    // First choice: let a rival show a strong number the dealer had covered…
    const rival = scored[1].c;
    const rivalLine = byId.get(rival.cardId)!.line;
    const uncover = rival.hidden
      .filter((k) => QUALITY_KEYS.includes(k) && lift(rivalLine, k) > 1.5)
      .sort((x, y) => lift(rivalLine, y) - lift(rivalLine, x))[0];
    if (uncover) {
      rival.hidden = rival.hidden.filter((k) => k !== uncover);
      continue;
    }
    // …otherwise cover the standout's most eye-catching number.
    const leader = scored[0].c;
    const line = byId.get(leader.cardId)!.line;
    const visible = QUALITY_KEYS.filter((k) => !leader.hidden.includes(k) && statValue(line, k) !== null);
    if (visible.length <= 3) return;
    const pick = visible.sort((x, y) => lift(line, y) - lift(line, x))[0];
    leader.hidden = DARKROOM_STAT_KEYS.filter((k) => k === pick || leader.hidden.includes(k));
  }
}

export interface DarkroomPoolSource {
  cards: PlayerCard[];
  statsFor: (cardId: string) => SeasonStatLine | null;
  /** Season each line is from; defaults to the card's own year. */
  yearFor?: (cardId: string) => number | null;
}

/** Cards that can be dealt: every card with a real season line (custom cards excluded). */
export function buildDarkroomPool(src: DarkroomPoolSource): PoolCard[] {
  const out: PoolCard[] = [];
  for (const card of src.cards) {
    if (card.isCustom) continue;
    const line = src.statsFor(card.id);
    if (!line || line.gp <= 0) continue;
    const norm = card.name === 'Mike Dunleavy' ? `mikedunleavy${card.year < 2000 ? 'sr' : 'jr'}` : normalizePlayerName(card.name);
    out.push({ card, line, norm, year: src.yearFor?.(card.id) ?? card.year });
  }
  return out;
}

const cachedPct = new Map<unknown, (key: DarkroomStatKey, v: number | null) => number>();

export function dealDarkroom(
  seed: number,
  src: DarkroomPoolSource,
  variant: DarkroomVariant = 'darkroom'
): DarkroomDeal {
  const pool = buildDarkroomPool(src);
  // Percentiles per card set (Darkroom and Rookie Mayhem each keep their own).
  if (!cachedPct.has(src.cards)) cachedPct.set(src.cards, buildPercentiles(pool.map((p) => p.line)));
  const pct = cachedPct.get(src.cards)!;
  const rng = createSeededRng(seed);
  const used = new Set<string>();
  const packs: DarkroomPack[] = [];
  DARKROOM_ROUNDS.forEach((r, i) => {
    const pack = dealPack(i, r.slot, pool, used, rng, pct, variant);
    const byId = new Map(pool.map((p) => [p.card.id, p]));
    pack.cards.forEach((c) => used.add(byId.get(c.cardId)!.norm));
    packs.push(pack);
  });
  return { seed, variant, packs, round: 0, stage: 'picking', pending: { A: null, B: null } };
}

// ---------------------------------------------------------------- what clients see

export interface DarkroomCardView {
  letter: DarkroomLetter;
  /** Real card id once the card is face-up, null while face-down. */
  cardId: string | null;
  /** Position printed on the card (the round's slot); null in wildcard rounds. */
  shownPos: Position | null;
  /** Face-down: only the uncovered numbers. Face-up: every number. */
  line: VisibleStatLine;
  /** Numbers the dealer covered (so a face-up card can show what was hidden). */
  hidden: DarkroomStatKey[];
  /** Who locked in / took this card. */
  pickedBy: 'A' | 'B' | null;
  revealed: boolean;
  /** Season Sniper: who and which season, shown face-down. No rating or numbers. */
  face?: SniperFace | null;
}

/** What a Season Sniper card shows before it flips. */
export interface SniperFace {
  name: string;
  /** Season end year (2016 = the 2015-16 season). */
  year: number;
  teamAbbr: string;
  isHistoric: boolean;
  /** For the photo only. */
  nbaId: string;
  jersey: string;
}

export function sniperFaceOf(card: PlayerCard): SniperFace {
  return {
    name: card.name,
    year: card.year,
    teamAbbr: card.teamAbbr,
    isHistoric: card.isHistoric,
    nbaId: card.nbaId,
    jersey: card.jersey,
  };
}

export interface DarkroomPackView {
  round: number;
  slot: DarkroomSlot;
  label: string;
  short: string;
  /** Who picks first this round. */
  firstPicker: 'A' | 'B';
  cards: DarkroomCardView[];
}

export interface DarkroomView {
  currentRound: number;
  totalRounds: number;
  stage: DarkroomStage;
  /** Every round dealt so far, current one last. */
  packs: DarkroomPackView[];
}

export interface DarkroomProgress {
  pickIndex: number;
  draftOrder: ('A' | 'B')[];
  teamARoster: string[];
  teamBRoster: string[];
}

export function firstPickerOfRound(round: number): 'A' | 'B' {
  return round % 2 === 0 ? 'A' : 'B';
}

/** The face-down view of a deal. Cards that are not face-up carry no id, name or rating. */
export function buildDarkroomView(
  deal: DarkroomDeal,
  progress: DarkroomProgress,
  statsFor: (cardId: string) => SeasonStatLine | null,
  /** Season Sniper needs the cards themselves to print name and season on the face. */
  cardFor?: (cardId: string) => PlayerCard | undefined
): DarkroomView {
  const sniper = deal.variant === 'sniper';
  const a = new Set(progress.teamARoster);
  const b = new Set(progress.teamBRoster);
  const packs = deal.packs.slice(0, Math.min(deal.round + 1, deal.packs.length)).map((pack) => {
    const isCurrent = pack.round === deal.round;
    return {
      round: pack.round,
      slot: pack.slot,
      label: DARKROOM_ROUNDS[pack.round].label,
      short: DARKROOM_ROUNDS[pack.round].short,
      firstPicker: firstPickerOfRound(pack.round),
      cards: pack.cards.map((c) => {
        let pickedBy: 'A' | 'B' | null = a.has(c.cardId) ? 'A' : b.has(c.cardId) ? 'B' : null;
        if (isCurrent && !pickedBy) {
          if (deal.pending.A === c.cardId) pickedBy = 'A';
          else if (deal.pending.B === c.cardId) pickedBy = 'B';
        }
        const revealed = !isCurrent || deal.stage === 'all' || (deal.stage === 'chosen' && pickedBy !== null);
        const line = statsFor(c.cardId);
        const card = sniper ? cardFor?.(c.cardId) : undefined;
        return {
          letter: c.letter,
          cardId: revealed ? c.cardId : null,
          shownPos: pack.slot === 'ANY' ? null : (pack.slot as Position),
          // Season Sniper shows no numbers until the card flips.
          line: line && (revealed || !sniper) ? visibleLine(line, revealed ? [] : c.hidden) : {},
          hidden: c.hidden,
          pickedBy,
          revealed,
          ...(sniper ? { face: card ? sniperFaceOf(card) : null } : {}),
        } as DarkroomCardView;
      }),
    };
  });
  return { currentRound: deal.round, totalRounds: DARKROOM_TOTAL_ROUNDS, stage: deal.stage, packs };
}

export interface DarkroomRoomFields extends DarkroomProgress {
  darkroom?: DarkroomDeal;
}

type StepResult<T> = { error: string; status?: number } | ({ error?: undefined } & T);

/**
 * Lock in a card (by letter) for the GM whose turn it is. The first lock stays
 * face-down; the second one flips both picks and adds them to the rosters.
 */
export function applyDarkroomPick(
  room: DarkroomRoomFields,
  letter: string
): StepResult<Pick<DarkroomRoomFields, 'darkroom' | 'pickIndex' | 'teamARoster' | 'teamBRoster'>> {
  const deal = room.darkroom;
  if (!deal) return { error: 'Darkroom deal is missing.', status: 500 };
  if (deal.stage !== 'picking') return { error: 'Both cards are in — reveal or move to the next round.', status: 409 };
  const side = room.draftOrder[room.pickIndex];
  if (!side) return { error: 'The darkroom draft is over.', status: 400 };
  const pack = deal.packs[deal.round];
  const card = pack?.cards.find((c) => c.letter === letter);
  if (!card) return { error: 'No such card in this round.', status: 400 };
  if (deal.pending.A === card.cardId || deal.pending.B === card.cardId) {
    return { error: 'That card was already taken.', status: 409 };
  }
  const pending = { ...deal.pending, [side]: card.cardId };
  let { teamARoster, teamBRoster } = room;
  let stage: DarkroomStage = 'picking';
  if (pending.A && pending.B) {
    teamARoster = [...teamARoster, pending.A];
    teamBRoster = [...teamBRoster, pending.B];
    stage = 'chosen';
    pending.A = null;
    pending.B = null;
  }
  return {
    darkroom: { ...deal, pending, stage },
    pickIndex: room.pickIndex + 1,
    teamARoster,
    teamBRoster,
  };
}

/**
 * "Reveal remaining cards" and "Next round" — either GM may press them. `round` is the
 * round the button was pressed in, so two presses at once count only once.
 * Returns changed=false for such a duplicate press, finished=true after the last round.
 */
export function applyDarkroomStep(
  deal: DarkroomDeal,
  step: 'reveal' | 'next',
  round: number
): StepResult<{ darkroom: DarkroomDeal; changed: boolean; finished: boolean }> {
  const same = { darkroom: deal, changed: false, finished: false };
  if (round !== deal.round) return same;
  if (step === 'reveal') {
    if (deal.stage !== 'chosen') return same;
    return { darkroom: { ...deal, stage: 'all' }, changed: true, finished: false };
  }
  if (deal.stage !== 'all') return same;
  if (deal.round + 1 >= deal.packs.length) {
    return { darkroom: deal, changed: true, finished: true };
  }
  return {
    darkroom: { ...deal, round: deal.round + 1, stage: 'picking', pending: { A: null, B: null } },
    changed: true,
    finished: false,
  };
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

/**
 * Rookie Mayhem: how a rookie line predicts the player's prime rating. A least-squares
 * fit over every player in the game (rookie season → best card): youth, steals, blocks
 * and playmaking say far more than raw rookie scoring does. Covered numbers count as average.
 */
/** How much each covered number lowers the CPU's trust in a rookie line (tuned in simulation). */
const ROOKIE_DOUBT = 0.2;
export function rookieCardScore(line: VisibleStatLine): number {
  const n = (k: DarkroomStatKey, fallback: number) => {
    const v = line[k];
    return typeof v === 'number' ? v : fallback;
  };
  let winPct = 0.47;
  if (typeof line.record === 'string') {
    const [w, l] = line.record.split('-').map(Number);
    if (w + l > 0) winPct = w / (w + l);
  }
  return (
    84.9 +
    0.42 * (n('ppg', 9.2) - 9.2) +
    0.12 * (n('rpg', 4.2) - 4.2) +
    0.58 * (n('apg', 2) - 2) +
    1.23 * (n('spg', 0.75) - 0.75) +
    1.59 * (n('bpg', 0.5) - 0.5) +
    0.023 * (n('tsPct', 51.8) - 51.8) +
    0.015 * (n('gp', 64) - 64) -
    0.81 * (n('age', 21.6) - 21.6) +
    9.3 * (winPct - 0.47)
  );
}

/**
 * Season Sniper: what a well-read fan would guess a card is worth from the name and the
 * season alone — the player's career best, minus a drop for every season away from it
 * (steeper before the peak than after, the way careers usually run).
 */
export function sniperGuess(face: SniperFace, careers: Map<string, { peak: number; peakYear: number }>): number {
  const c = careers.get(sniperNorm(face.name, face.year));
  if (!c) return 80;
  const d = face.year - c.peakYear;
  return c.peak - (d < 0 ? -d * 1.6 : d * 1.2);
}

function sniperNorm(name: string, year: number) {
  return name === 'Mike Dunleavy' ? `mikedunleavy${year < 2000 ? 'sr' : 'jr'}` : normalizePlayerName(name);
}

const careerCache = new WeakMap<PlayerCard[], Map<string, { peak: number; peakYear: number }>>();
/** Career best and its season for every player in a card list (what a fan "knows"). */
export function sniperCareers(cards: PlayerCard[]) {
  let m = careerCache.get(cards);
  if (m) return m;
  m = new Map();
  for (const card of cards) {
    if (card.isCustom) continue;
    const key = sniperNorm(card.name, card.year);
    const cur = m.get(key);
    if (!cur || card.ovr > cur.peak) m.set(key, { peak: card.ovr, peakYear: card.year });
  }
  careerCache.set(cards, m);
  return m;
}

export function cpuPickDarkroomLetter(
  pack: DarkroomPackView,
  rng: Rng,
  variant: DarkroomVariant = 'darkroom',
  /** Season Sniper: the card list the CPU "knows" careers from. */
  cards?: PlayerCard[]
): DarkroomLetter | null {
  const open = pack.cards.filter((c) => c.pickedBy === null && !c.revealed);
  if (open.length === 0) return null;
  if (variant === 'sniper') {
    const careers = cards ? sniperCareers(cards) : new Map();
    const best = open
      .map((c) => ({ c, s: (c.face ? sniperGuess(c.face, careers) : 80) + (rng() - 0.5) * 5 }))
      .sort((x, y) => y.s - x.s);
    return best[0].c.letter;
  }
  if (variant === 'rookie') {
    const best = open
      .map((c) => {
        // Read the dealer: the more numbers he covered, the less the visible ones can
        // be trusted (shiny lines with covers are often bait, quiet ones hide stars).
        const covered = c.hidden.filter((k) => k !== 'gp' && k !== 'record').length;
        const base = rookieCardScore(c.line);
        let s = 84.9 + (base - 84.9) * (1 - ROOKIE_DOUBT * covered) + (rng() - 0.5) * 2;
        return { c, s };
      })
      .sort((x, y) => y.s - x.s);
    return best[0].c.letter;
  }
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
