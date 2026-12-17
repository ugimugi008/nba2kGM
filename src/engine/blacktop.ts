/**
 * Blacktop: a blind auction for two 5-man streetball teams.
 *
 * Ten cards come off a hidden, shuffled deck one at a time. Each GM starts with $20.
 * Whoever's turn it is must open at $1 (the opener alternates), then you take turns raising or
 * passing; nobody can dump a card, every card goes to someone. When one GM is out of money, the
 * other decides for each card whether to keep it or give it away (free). When both are out of
 * money, the GM whose turn it is decides. Once a team has 5, the rest go to the other team.
 *
 * The deck is built from a secret pool type (one star among role players, all stars, all around
 * 80, ...), revealed when the auction ends. The full deal stays on the server in a party; clients
 * only see the view (no future cards).
 */
import type { PlayerCard, Position, TeamLineup } from '../types/game';

/** Mulberry32 (same as the game engine's), kept here so the party server doesn't pull in the engine. */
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

export const BLACKTOP_BUDGET = 20;
export const BLACKTOP_TEAM_SIZE = 5;
export const BLACKTOP_DECK_SIZE = BLACKTOP_TEAM_SIZE * 2;
export const BLACKTOP_TARGET = 50;

export type Side = 'A' | 'B';
export const otherSide = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export type BlacktopPoolType = 'unicorn' | 'stars' | 'split' | 'frontLoaded' | 'backLoaded' | 'flat' | 'chaos';

export const POOL_TYPE_TEXT: Record<BlacktopPoolType, { name: string; detail: string }> = {
  unicorn: { name: 'One Unicorn', detail: 'Nine solid players (around 80) and one superstar.' },
  stars: { name: 'All-Star Run', detail: 'Every card was a star.' },
  split: { name: 'Half and Half', detail: 'Five stars and five around-80 players, shuffled.' },
  frontLoaded: { name: 'Front-Loaded', detail: 'The stars came first; the back half was around 80.' },
  backLoaded: { name: 'Saved the Best for Last', detail: 'Around-80 players first; the stars came at the end.' },
  flat: { name: 'Everybody Is 80', detail: 'No stars at all: every card was around 80.' },
  chaos: { name: 'Chaos', detail: 'Anything from 79 to 99.' },
};

export type LotHow = 'bid' | 'kept' | 'given' | 'auto';

export interface BlacktopLot {
  cardId: string;
  winner: Side;
  price: number;
  how: LotHow;
}

export interface BlacktopBid {
  side: Side;
  amount: number;
}

export interface BlacktopDeal {
  seed: number;
  poolType: BlacktopPoolType;
  /** The whole deck in order. Hidden from clients. */
  deck: string[];
  /** The card on the block (index into deck); deck length once the auction is over. */
  index: number;
  money: Record<Side, number>;
  rosters: Record<Side, string[]>;
  /** Who opened the first card; the opener alternates after that. */
  firstOpener: Side;
  /**
   * 'bidding': raise or pass. 'decide': someone is out of money; the card comes face down, the
   * other GM flips it, then the decider keeps or gives it. 'reveal': one team is full; the other
   * flips each remaining card to see who they get. 'done': teams are set.
   */
  mode: 'bidding' | 'decide' | 'reveal' | 'done';
  /** 'decide': has the face-down card been flipped? */
  revealed: boolean;
  /** 'reveal': who gets (and flips) the remaining cards. */
  receiver: Side | null;
  highBid: number;
  highBidder: Side | null;
  /** Who must raise or pass now (bidding). */
  toAct: Side | null;
  /** Who keeps or gives the current card (decide). */
  decider: Side | null;
  /** Bids on the current card, in order. */
  bids: BlacktopBid[];
  history: BlacktopLot[];
}

/** What a client may see: everything but the cards still to come (and the pool type, until the end). */
export interface BlacktopView extends Omit<BlacktopDeal, 'deck' | 'poolType' | 'seed'> {
  total: number;
  /** The card on the block; null while it is face down (or when the auction is over). */
  currentCardId: string | null;
  /** The card on the block is face down, waiting to be flipped. */
  faceDown: boolean;
  poolType: BlacktopPoolType | null;
}

export function isFaceDown(d: Pick<BlacktopDeal, 'mode' | 'revealed'>): boolean {
  return d.mode === 'reveal' || (d.mode === 'decide' && !d.revealed);
}

export function blacktopView(deal: BlacktopDeal): BlacktopView {
  const { deck, poolType, seed: _seed, ...rest } = deal;
  const faceDown = isFaceDown(deal);
  return {
    ...rest,
    total: deck.length,
    currentCardId: deal.mode === 'done' || faceDown ? null : deck[deal.index] ?? null,
    faceDown,
    poolType: deal.mode === 'done' ? poolType : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Building the deck
// ---------------------------------------------------------------------------------------------

/** Nobody in a Blacktop deck is under this. */
export const BLACKTOP_MIN_OVR = 79;

type Band = [number, number];
const ROLE: Band = [79, 83];
const STAR: Band = [87, 99];
const SUPER: Band = [92, 99];
const FLAT: Band = [79, 82];
const ANY: Band = [79, 99];

const POOL_WEIGHTS: [BlacktopPoolType, number][] = [
  ['unicorn', 3],
  ['stars', 2],
  ['split', 3],
  ['frontLoaded', 2],
  ['backLoaded', 2],
  ['flat', 2],
  ['chaos', 3],
];

function bandsFor(type: BlacktopPoolType, rng: () => number): Band[] {
  const n = BLACKTOP_DECK_SIZE;
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  switch (type) {
    case 'unicorn': {
      const b: Band[] = Array.from({ length: n }, () => ROLE);
      b[Math.floor(rng() * n)] = SUPER;
      return b;
    }
    case 'stars':
      return Array.from({ length: n }, () => STAR);
    case 'split':
      return shuffle([...Array.from({ length: n / 2 }, () => STAR), ...Array.from({ length: n / 2 }, () => ROLE)]);
    case 'frontLoaded':
      return [...Array.from({ length: n / 2 }, () => STAR), ...Array.from({ length: n / 2 }, () => ROLE)];
    case 'backLoaded':
      return [...Array.from({ length: n / 2 }, () => ROLE), ...Array.from({ length: n / 2 }, () => STAR)];
    case 'flat':
      return Array.from({ length: n }, () => FLAT);
    case 'chaos':
    default:
      return Array.from({ length: n }, () => ANY);
  }
}

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

/** Two of each position, then a few swapped at random: some decks run short on guards or bigs. */
function positionsFor(rng: () => number): Position[] {
  const pos: Position[] = [...POSITIONS, ...POSITIONS];
  const swaps = Math.floor(rng() * 4);
  for (let k = 0; k < swaps; k++) pos[Math.floor(rng() * pos.length)] = POSITIONS[Math.floor(rng() * 5)];
  for (let i = pos.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pos[i], pos[j]] = [pos[j], pos[i]];
  }
  return pos;
}

export function buildBlacktopDeck(seed: number, cards: PlayerCard[], forcedType?: BlacktopPoolType): { poolType: BlacktopPoolType; deck: string[] } {
  const rng = createSeededRng(seed);
  let poolType: BlacktopPoolType = forcedType ?? 'chaos';
  if (!forcedType) {
    const total = POOL_WEIGHTS.reduce((t, [, w]) => t + w, 0);
    let r = rng() * total;
    for (const [t, w] of POOL_WEIGHTS) {
      r -= w;
      if (r < 0) {
        poolType = t;
        break;
      }
    }
  }
  const bands = bandsFor(poolType, rng);
  const positions = positionsFor(rng);
  const usedNames = new Set<string>();
  const deck: string[] = [];
  const pickFrom = (list: PlayerCard[]) => {
    const open = list.filter((c) => !usedNames.has(c.name.toLowerCase()));
    return open.length ? open[Math.floor(rng() * open.length)] : null;
  };
  for (let i = 0; i < BLACKTOP_DECK_SIZE; i++) {
    const [lo, hi] = bands[i];
    const floor = (v: number) => Math.max(BLACKTOP_MIN_OVR, v);
    const inBand = (c: PlayerCard, widen: number) => c.ovr >= floor(lo - widen) && c.ovr <= hi + widen;
    // Chaos: pick a rating first so 70s and 90s are equally likely, not weighted by how many cards exist.
    let target: Band = [lo, hi];
    if (poolType === 'chaos') {
      const r = lo + Math.floor(rng() * (hi - lo + 1));
      target = [Math.max(lo, r - 2), Math.min(hi, r + 2)];
    }
    let card: PlayerCard | null = null;
    for (let widen = 0; widen <= 12 && !card; widen += 3) {
      card =
        pickFrom(cards.filter((c) => c.pos === positions[i] && c.ovr >= floor(target[0] - widen) && c.ovr <= target[1] + widen)) ??
        pickFrom(cards.filter((c) => inBand(c, widen)));
    }
    if (!card) card = pickFrom(cards.filter((c) => c.ovr >= BLACKTOP_MIN_OVR));
    if (!card) break;
    usedNames.add(card.name.toLowerCase());
    deck.push(card.id);
  }
  return { poolType, deck };
}

// ---------------------------------------------------------------------------------------------
// The auction
// ---------------------------------------------------------------------------------------------

export function openerOf(deal: Pick<BlacktopDeal, 'firstOpener'>, index: number): Side {
  return index % 2 === 0 ? deal.firstOpener : otherSide(deal.firstOpener);
}

/** Sets up the card at deal.index: bidding, keep/give (face down first), or a flip for a full team's leftovers. */
function openLot(deal: BlacktopDeal): BlacktopDeal {
  const d: BlacktopDeal = {
    ...deal,
    bids: [],
    highBid: 0,
    highBidder: null,
    toAct: null,
    decider: null,
    revealed: false,
    receiver: null,
  };
  {
    const fullA = d.rosters.A.length >= BLACKTOP_TEAM_SIZE;
    const fullB = d.rosters.B.length >= BLACKTOP_TEAM_SIZE;
    if ((fullA && fullB) || d.index >= d.deck.length) return { ...d, mode: 'done' };
    if (fullA || fullB) {
      // One team is full: every card left goes to the other team, which flips them one by one.
      return { ...d, mode: 'reveal', receiver: fullA ? 'B' : 'A' };
    }
    const opener = openerOf(d, d.index);
    const canA = d.money.A >= 1;
    const canB = d.money.B >= 1;
    if (canA && canB) {
      return {
        ...d,
        mode: 'bidding',
        highBid: 1,
        highBidder: opener,
        toAct: otherSide(opener),
        bids: [{ side: opener, amount: 1 }],
      };
    }
    // Someone is out of money: the one with money decides; both broke, the opener decides.
    // The card comes face down: the other GM flips it first.
    return { ...d, mode: 'decide', decider: canA ? 'A' : canB ? 'B' : opener };
  }
}

export function dealBlacktop(seed: number, cards: PlayerCard[], forcedType?: BlacktopPoolType): BlacktopDeal {
  const { poolType, deck } = buildBlacktopDeck(seed, cards, forcedType);
  const firstOpener: Side = createSeededRng(seed ^ 0x5bd1e995)() < 0.5 ? 'A' : 'B';
  return openLot({
    seed,
    poolType,
    deck,
    index: 0,
    money: { A: BLACKTOP_BUDGET, B: BLACKTOP_BUDGET },
    rosters: { A: [], B: [] },
    firstOpener,
    mode: 'bidding',
    highBid: 0,
    highBidder: null,
    toAct: null,
    decider: null,
    bids: [],
    history: [],
    revealed: false,
    receiver: null,
  });
}

function award(deal: BlacktopDeal, winner: Side, price: number, how: LotHow): BlacktopDeal {
  const cardId = deal.deck[deal.index];
  return openLot({
    ...deal,
    money: { ...deal.money, [winner]: deal.money[winner] - price },
    rosters: { ...deal.rosters, [winner]: [...deal.rosters[winner], cardId] },
    history: [...deal.history, { cardId, winner, price, how }],
    index: deal.index + 1,
  });
}

export type BlacktopAction =
  | { kind: 'bid'; amount: number }
  | { kind: 'pass' }
  | { kind: 'flip' }
  | { kind: 'decide'; choice: 'keep' | 'give' };

export function applyBlacktopAction(deal: BlacktopDeal, side: Side, action: BlacktopAction): { deal: BlacktopDeal } | { error: string } {
  if (deal.mode === 'done') return { error: 'The auction is over.' };
  if (action.kind === 'bid' || action.kind === 'pass') {
    if (deal.mode !== 'bidding') return { error: 'No bidding on this card.' };
    if (deal.toAct !== side) return { error: 'Wait for your turn.' };
    if (action.kind === 'pass') return { deal: award(deal, deal.highBidder!, deal.highBid, 'bid') };
    const amount = Math.floor(Number(action.amount));
    if (!Number.isFinite(amount) || amount <= deal.highBid) return { error: `Bid more than $${deal.highBid}.` };
    if (amount > deal.money[side]) return { error: `You only have $${deal.money[side]}.` };
    const next: BlacktopDeal = {
      ...deal,
      highBid: amount,
      highBidder: side,
      toAct: otherSide(side),
      bids: [...deal.bids, { side, amount }],
    };
    // If the other side can't top it, the card is sold.
    if (deal.money[otherSide(side)] <= amount) return { deal: award(next, side, amount, 'bid') };
    return { deal: next };
  }
  if (action.kind === 'flip') {
    if (deal.mode === 'reveal') {
      if (deal.receiver !== side) return { error: 'The other GM flips these.' };
      return { deal: award(deal, side, 0, 'auto') };
    }
    if (deal.mode !== 'decide' || deal.revealed) return { error: 'Nothing to flip.' };
    if (side === deal.decider) return { error: 'The other GM flips this card.' };
    return { deal: { ...deal, revealed: true } };
  }
  if (deal.mode !== 'decide') return { error: 'This card is up for bids.' };
  if (!deal.revealed) return { error: 'Flip the card first.' };
  if (deal.decider !== side) return { error: 'The other GM decides this one.' };
  return { deal: award(deal, action.choice === 'keep' ? side : otherSide(side), 0, action.choice === 'keep' ? 'kept' : 'given') };
}

/** Whose move it is now (for the "waiting for…" line and for the computer). */
export function blacktopActor(d: Pick<BlacktopDeal, 'mode' | 'toAct' | 'decider' | 'revealed' | 'receiver'>): Side | null {
  if (d.mode === 'bidding') return d.toAct;
  if (d.mode === 'decide') return d.revealed ? d.decider : d.decider ? otherSide(d.decider) : null;
  if (d.mode === 'reveal') return d.receiver;
  return null;
}

// ---------------------------------------------------------------------------------------------
// The computer GM
// ---------------------------------------------------------------------------------------------

export type CpuStyle = 'aggressive' | 'balanced' | 'saver';
export const CPU_STYLE_TEXT: Record<CpuStyle, string> = {
  aggressive: 'bid aggressively',
  balanced: 'bid like a balanced GM',
  saver: 'saved its money',
};

export function cpuStyleOf(seed: number): CpuStyle {
  const r = createSeededRng(seed ^ 0x2545f491)();
  return r < 0.34 ? 'aggressive' : r < 0.67 ? 'balanced' : 'saver';
}

type Group = 'guard' | 'wing' | 'big';
const groupOf = (p: Position): Group => (p === 'PG' || p === 'SG' ? 'guard' : p === 'SF' ? 'wing' : 'big');

/** Share of its money the computer will spend on a card of this rating. */
function shareFor(ovr: number): number {
  if (ovr >= 94) return 0.75;
  if (ovr >= 91) return 0.6;
  if (ovr >= 88) return 0.45;
  if (ovr >= 85) return 0.32;
  if (ovr >= 82) return 0.2;
  if (ovr >= 78) return 0.12;
  return 0.06;
}

export function cpuBlacktopAction(
  view: BlacktopView,
  side: Side,
  cardById: (id: string) => PlayerCard | undefined,
  rnd: () => number,
  style: CpuStyle
): BlacktopAction | null {
  if (blacktopActor(view) !== side) return null;
  if (view.faceDown) return { kind: 'flip' };
  if (!view.currentCardId) return null;
  const card = cardById(view.currentCardId);
  if (!card) return view.mode === 'decide' ? { kind: 'decide', choice: 'keep' } : { kind: 'pass' };
  const mine = view.rosters[side].map(cardById).filter((c): c is PlayerCard => Boolean(c));
  const need = BLACKTOP_TEAM_SIZE - mine.length;
  const sameGroup = mine.filter((c) => groupOf(c.pos) === groupOf(card.pos)).length;
  const fitMult = sameGroup >= 2 ? 0.7 : sameGroup === 0 && need <= 3 ? 1.3 : 1;

  if (view.mode === 'decide') {
    const avg = mine.length ? mine.reduce((t, c) => t + c.ovr, 0) / mine.length : 80;
    const left = view.total - view.index;
    const otherNeed = BLACKTOP_TEAM_SIZE - view.rosters[otherSide(side)].length;
    // Must keep if the other team can't take it; otherwise keep the good ones and the needed positions.
    if (otherNeed === 0 || left <= need) return { kind: 'decide', choice: 'keep' };
    const keep = card.ovr >= Math.max(80, avg - 3) || (sameGroup === 0 && card.ovr >= 76) || rnd() < 0.15;
    return { kind: 'decide', choice: keep ? 'keep' : 'give' };
  }

  const money = view.money[side];
  const styleMult = style === 'aggressive' ? 1.3 : style === 'saver' ? 0.75 : 1;
  let worth = money * shareFor(card.ovr) * fitMult * styleMult * (0.8 + rnd() * 0.4);
  if (need === 1) worth = Math.max(worth, money * 0.9); // last spot: spend it
  const max = Math.min(money, Math.max(1, Math.round(worth)));
  if (max <= view.highBid) return { kind: 'pass' };
  const jump = style === 'aggressive' && rnd() < 0.3 ? 2 : 1;
  return { kind: 'bid', amount: Math.min(max, view.highBid + jump) };
}

const POS_ORDER: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

/** A 5-man blacktop team as a lineup (for the chemistry panel): ordered by listed position. */
export function blacktopLineup(ids: string[], playersMap: Record<string, Pick<PlayerCard, 'pos'>> | ((id: string) => Pick<PlayerCard, 'pos'> | undefined)): TeamLineup {
  const posOf = (id: string) => (typeof playersMap === 'function' ? playersMap(id) : playersMap[id])?.pos ?? 'SF';
  const starters = [...ids].sort((x, y) => POS_ORDER.indexOf(posOf(x)) - POS_ORDER.indexOf(posOf(y)));
  return { starters, bench: [], minutes: Object.fromEntries(starters.map((id) => [id, 48])), locked: true };
}
