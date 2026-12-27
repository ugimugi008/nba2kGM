import { simulateMatchup as simulateSimple } from '../src/engine/simpleSim.js';
import {newRisk,riskMove,type RiskAction} from '../src/engine/risk.js';
import {cleanRoles} from '../src/engine/roles.js';
import { normalizePlan } from '../src/engine/gamePlan.js';
import { newAuction, auctionMove, type AuctionAction } from '../src/engine/auction.js';
import { budget, price, exchange, type Move } from '../src/engine/gmModes.js';
import { simulateMatchup } from '../src/engine/simEngine.js';
/**
 * Pure party-room rules. Every function receives a mutable copy of the room
 * and either mutates it (success) or returns an error. Storage and transport
 * live elsewhere so the same rules run on Express, Vercel, and in tests.
 */
import type {
  DraftMode,
  GamePlan,
  RematchChoice,
  RoomState,
  SeriesMode,
  SimSpeed,
  SpinState,
  TeamLineup,
} from '../src/types/game.js';
import { MAX_OPEN_POOL_SIZE, PARTY_TIPOFF_COUNTDOWN_MS } from '../src/types/game.js';
import { AVAILABLE_2K_YEARS, BASE_PLAYERS } from '../src/data/players.js';
import { getMaxOvrCap, normalizePlayerName } from '../src/engine/spinDraft.js';
import { canDraftInSpiral } from '../src/engine/spiralDraft.js';
import {
  buildDarkroomView,
  darkroomDraftOrder,
  dealDarkroom,
  applyDarkroomPick,
  applyDarkroomStep,
  isDarkroomMode,
  type DarkroomDeal,
} from '../src/engine/darkroom.js';
import { applyBlacktopAction, blacktopLineup, blacktopView, dealBlacktop, type BlacktopAction } from '../src/engine/blacktop.js';
import { applyBriefcaseAction, briefcaseView, dealBriefcase, type BriefcaseAction } from '../src/engine/briefcase.js';
import '../src/engine/briefcaseDataStatic.js';
import { getSeasonStats } from '../src/data/seasonStats.js';
import { getRookieLine, rookiePoolSource } from '../src/data/rookieStats.js';

/** Which stat lines a face-down deal shows: the card's season, or the player's rookie season. */
function statsForDeal(deal: DarkroomDeal) {
  return deal.variant === 'rookie' ? getRookieLine : getSeasonStats;
}

const CARD_BY_ID = new Map(BASE_PLAYERS.map((p) => [p.id, p]));
const PLAYER_NORM_NAME_BY_ID = new Map(BASE_PLAYERS.map((p) => [p.id, normalizePlayerName(p.name)]));
const PLAYER_OVR_BY_ID = new Map(BASE_PLAYERS.map((p) => [p.id, p.ovr]));

export interface ActionResult {
  error?: string;
  status?: number;
  /** false when the action was a no-op (nothing to persist). */
  changed?: boolean;
}

export const ROOM_TTL_SECONDS = 6 * 60 * 60;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_YEARS: number[] = [...AVAILABLE_2K_YEARS];
const MAX_ROSTER = 13;

export function normalizeCode(raw: string | undefined | null): string {
  return String(raw ?? '').trim().toUpperCase();
}

export function isValidCode(code: string): boolean {
  return /^[A-Z0-9_-]{4,12}$/.test(code);
}

export function generateCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function makeInitialSpinState(): SpinState {
  return {
    phase: 'ready',
    teamAbbr: '',
    year: 0,
    candidateIds: [],
    spinNonce: 0,
    rerollsLeftA: 2,
    rerollsLeftB: 2,
  };
}

function emptyLineup(): TeamLineup {
  return { starters: [], bench: [], minutes: {}, locked: false };
}

function parseDraftMode(raw: unknown): DraftMode {
  if (raw === 'risk') return 'risk';
  if (raw === 'auction') return 'auction';
  if (raw === 'salary') return 'salary';
  return raw === 'open'
    ? 'open'
    : raw === 'darkroom'
      ? 'darkroom'
      : raw === 'rookie'
        ? 'rookie'
        : raw === 'sniper'
          ? 'sniper'
          : raw === 'blacktop'
            ? 'blacktop'
            : raw === 'briefcase'
              ? 'briefcase'
              : 'spin';
}

function randomSeed(): number {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c?.getRandomValues) {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    if (buf[0]) return buf[0];
  }
  return Math.floor(Math.random() * 4_294_967_295) + 1;
}

/**
 * The room as a client may see it. In a Darkroom draft the full deal stays on the
 * server; clients get the face-down view, where unflipped cards carry no card id.
 */
export function roomForClient(room: RoomState): RoomState {
  let out = room;
  if (out.darkroom) {
    const { darkroom, ...rest } = out;
    out = { ...rest, darkroomView: buildDarkroomView(darkroom, room, statsForDeal(darkroom), (id) => CARD_BY_ID.get(id)) };
  }
  if (out.blacktop) {
    // Blacktop: the cards still to come stay on the server.
    const { blacktop, ...rest } = out;
    out = { ...rest, blacktopView: blacktopView(blacktop) };
  }
  if (out.briefcase) {
    // Briefcase: what's in the closed cases stays on the server.
    const { briefcase, ...rest } = out;
    out = { ...rest, briefcaseView: briefcaseView(briefcase) };
  }
  return out;
}

function cleanName(raw: unknown, fallback: string): string {
  const trimmed = String(raw ?? '').trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : fallback;
}

function cleanYears(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_YEARS];
  const years = raw
    .map((y) => Number(y))
    .filter((y) => Number.isInteger(y) && y >= 1946 && y <= 2100)
    .slice(0, 40);
  return years.length > 0 ? years : [...DEFAULT_YEARS];
}

function cleanIdList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v) => typeof v === 'string' && v.length > 0 && v.length <= 80)
    .slice(0, max) as string[];
}

export const cleanPlan = normalizePlan;

function cleanLineup(raw: unknown): TeamLineup | null {
  if (!raw || typeof raw !== 'object') return null;
  const l = raw as Partial<TeamLineup>;
  const starters = cleanIdList(l.starters, 5);
  const bench = cleanIdList(l.bench, 8);
  const minutes: Record<string, number> = {};
  if (l.minutes && typeof l.minutes === 'object') {
    for (const [id, mins] of Object.entries(l.minutes)) {
      const n = Number(mins);
      if (Number.isFinite(n)) minutes[id.slice(0, 80)] = Math.max(0, Math.min(240, n));
    }
  }
  const lineup: TeamLineup = { starters, bench, minutes, locked: Boolean(l.locked) };
  // The halftime change only comes through the halftime step.
  if (l.plan) lineup.plan = cleanPlan(l.plan);
  return lineup;
}

/** Draft rule toggles. Spiral and the OVR ceilings are mutually exclusive in the lobby. */
export interface DraftRuleFlags {
  spiralMode?: boolean;
  ceiling85Mode?: boolean;
  ceiling80Mode?: boolean;
}

function applyRuleFlags(room: RoomState, flags: DraftRuleFlags) {
  room.spiralMode = Boolean(flags.spiralMode);
  room.ceiling80Mode = Boolean(flags.ceiling80Mode);
  room.ceiling85Mode = Boolean(flags.ceiling85Mode) && !room.ceiling80Mode;
}

function resetPlayback(room: RoomState) {
  room.simSpeed = 1;
  room.simPaused = false;
  room.simJumpFinal = false;
}

export interface CreateRoomParams extends DraftRuleFlags {
  hostToken?: string;
  hostName?: string;
  draftMode?: DraftMode;
  includeHistoric?: boolean;
  selectedYears?: number[];
  simpleSim?: boolean;
  seriesMode?: SeriesMode;
}

export function buildNewRoom(code: string, params: CreateRoomParams): RoomState | ActionResult {
  const hostToken = String(params.hostToken ?? '');
  if (hostToken.length < 4 || hostToken.length > 128) {
    return { error: 'Missing player session token.', status: 400 };
  }
  const room: RoomState = {
    id: code,
    rev: 1,
    hostUid: hostToken,
    hostName: cleanName(params.hostName, 'Player 1'),
    guestUid: '',
    guestName: '',
    status: 'lobby',
    draftMode: parseDraftMode(params.draftMode),
    includeHistoric: Boolean(params.includeHistoric),
    selectedYears: cleanYears(params.selectedYears),
    poolIds: [],
    draftOrder: [],
    pickIndex: 0,
    spinState: makeInitialSpinState(),
    teamARoster: [],
    teamBRoster: [],
    teamALineup: emptyLineup(),
    teamBLineup: emptyLineup(),
    seriesMode: params.seriesMode === 'steal' ? 'steal' : params.seriesMode === 'bo7' ? 'bo7' : 'single',
    teamAWins: 0,
    teamBWins: 0,
    gameNumber: 1,
    simSeed: 0,
    simStartedAt: 0,
    simSpeed: 1,
    simPaused: false,
    simJumpFinal: false,
  };
  applyRuleFlags(room, params);
  return room;
}

function isMember(room: RoomState, token: string): boolean {
  return token.length > 0 && (token === room.hostUid || token === room.guestUid);
}

export function applyJoin(room: RoomState, guestToken: string, guestName?: string): ActionResult {
  if (!guestToken || guestToken.length < 4 || guestToken.length > 128) {
    return { error: 'Missing player session token.', status: 400 };
  }
  // Re-joining your own room (e.g. after a refresh) is a harmless no-op.
  if (isMember(room, guestToken)) return { changed: false };
  if (room.status === 'finished') {
    return { error: 'This party has already ended.', status: 410 };
  }
  if (room.guestUid) {
    return { error: 'This party room already has two players.', status: 409 };
  }
  if (room.status !== 'lobby') {
    return { error: 'This match has already started.', status: 409 };
  }
  room.guestUid = guestToken;
  room.guestName = cleanName(guestName, 'Player 2');
  return {};
}

export interface StartDraftPayload extends DraftRuleFlags {
  draftMode?: DraftMode;
  includeHistoric?: boolean;
  selectedYears?: number[];
  simpleSim?: boolean;
  seriesMode?: SeriesMode;
  poolIds?: string[];
  draftOrder?: ('A' | 'B')[];
}

export function applyStart(room: RoomState, token: string, payload: StartDraftPayload): ActionResult {
  if (room.hostUid !== token) {
    return { error: 'Only the party host can start the draft.', status: 403 };
  }
  if (!room.guestUid) {
    return { error: 'Waiting for your friend to join the party code first.', status: 400 };
  }
  if (room.status !== 'lobby') {
    return { error: 'Draft already started.', status: 409 };
  }
  const draftOrder = Array.isArray(payload.draftOrder)
    ? payload.draftOrder.filter((s) => s === 'A' || s === 'B').slice(0, MAX_ROSTER * 2)
    : [];
  if (draftOrder.length === 0 && payload.draftMode !== 'risk' && payload.draftMode !== 'auction' && payload.draftMode !== 'blacktop' && payload.draftMode !== 'briefcase') {
    return { error: 'Draft order is missing.', status: 400 };
  }

  room.status = 'drafting';
  room.draftMode = parseDraftMode(payload.draftMode);
  applyRuleFlags(room, payload);
  room.includeHistoric = Boolean(payload.includeHistoric);
  room.selectedYears = cleanYears(payload.selectedYears);
  room.simpleSim = payload.simpleSim === true;
  room.seriesMode = payload.seriesMode === 'steal' ? 'steal' : payload.seriesMode === 'bo7' ? 'bo7' : 'single';
  room.poolIds = cleanIdList(payload.poolIds, MAX_OPEN_POOL_SIZE);
  room.draftOrder = draftOrder;
  delete room.risk;
  if (room.draftMode==='risk') {
    room.risk=newRisk();
    room.draftOrder=Array.from({length:26},(_,i)=>i%2?'B':'A');
    room.poolIds=[];
    room.includeHistoric=true;
    room.spiralMode=room.ceiling80Mode=room.ceiling85Mode=false;
  }
  delete room.auction;
  if (room.draftMode === 'auction') {
    room.auction = newAuction();
    room.draftOrder = [];
    room.poolIds = [];
    room.includeHistoric = true;
    room.spiralMode = room.ceiling80Mode = room.ceiling85Mode = false;
  }
  if (room.draftMode === 'salary') {
    room.draftOrder = Array.from({length:26}, (_,i) => i % 2 ? 'B' : 'A');
    room.poolIds = []; // Full vault, resolved locally by both clients.
    room.includeHistoric = true;
    room.spiralMode = room.ceiling80Mode = room.ceiling85Mode = false;
  }
  room.pickIndex = 0;
  room.spinState = makeInitialSpinState();
  room.teamARoster = [];
  room.teamBRoster = [];
  delete room.darkroom;
  delete room.darkroomView;
  delete room.blacktop;
  delete room.blacktopView;
  delete room.briefcase;
  delete room.briefcaseView;
  room.blacktopReady = null;
  if (room.draftMode === 'briefcase') {
    // Briefcase: 10 rounds of 12 cases, then one game to 50. No series, Spiral or Ceiling.
    room.spiralMode = false;
    room.ceiling80Mode = false;
    room.ceiling85Mode = false;
    room.seriesMode = 'single';
    room.poolIds = [];
    room.draftOrder = [];
    room.briefcase = dealBriefcase(randomSeed(), BASE_PLAYERS);
  }
  if (room.draftMode === 'blacktop') {
    // Blacktop: a $20 auction for 5-man teams, then one game to 50. No series, Spiral or Ceiling.
    room.spiralMode = false;
    room.ceiling80Mode = false;
    room.ceiling85Mode = false;
    room.seriesMode = 'single';
    room.poolIds = [];
    room.draftOrder = [];
    room.blacktop = dealBlacktop(randomSeed(), BASE_PLAYERS);
  }
  if (isDarkroomMode(room.draftMode)) {
    // Darkroom / Rookie Mayhem use every card, its own pick order, and no Spiral / Ceiling caps.
    room.spiralMode = false;
    room.ceiling80Mode = false;
    room.ceiling85Mode = false;
    room.poolIds = [];
    room.draftOrder = darkroomDraftOrder();
    room.darkroom =
      room.draftMode === 'rookie'
        ? dealDarkroom(randomSeed(), rookiePoolSource(), 'rookie')
        : dealDarkroom(
            randomSeed(),
            { cards: BASE_PLAYERS, statsFor: getSeasonStats },
            room.draftMode === 'sniper' ? 'sniper' : 'darkroom'
          );
  }
  return {};
}

function currentTurnToken(room: RoomState): string {
  const turn = room.draftOrder[room.pickIndex];
  return turn === 'A' ? room.hostUid : turn === 'B' ? room.guestUid : '';
}

export function applySpin(room: RoomState, token: string, next: Partial<SpinState> | undefined): ActionResult {
  if (room.status !== 'drafting' || room.draftMode !== 'spin') {
    return { error: 'Spinning is only allowed during a Spin Draft.', status: 400 };
  }
  if (!token || token !== currentTurnToken(room)) {
    return { error: 'Wait for your turn to spin.', status: 403 };
  }
  if (!next || Number(next.spinNonce) !== room.spinState.spinNonce + 1) {
    return { error: 'Out-of-date spin. Syncing…', status: 409 };
  }

  const side = room.draftOrder[room.pickIndex];
  const prev = room.spinState;
  const isReroll = prev.phase === 'spun';
  let rerollsLeftA = prev.rerollsLeftA;
  let rerollsLeftB = prev.rerollsLeftB;
  if (isReroll) {
    const left = side === 'A' ? rerollsLeftA : rerollsLeftB;
    if (left <= 0) return { error: 'No re-spins left.', status: 400 };
    if (side === 'A') rerollsLeftA -= 1;
    else rerollsLeftB -= 1;
  }

  const candidateIds = cleanIdList(next.candidateIds, 15);
  if (candidateIds.length === 0) {
    return { error: 'Spin landed on an empty squad.', status: 400 };
  }

  room.spinState = {
    phase: 'spun',
    teamAbbr: String(next.teamAbbr ?? '').slice(0, 5),
    year: Number(next.year) || 0,
    candidateIds,
    spinNonce: prev.spinNonce + 1,
    rerollsLeftA,
    rerollsLeftB,
  };
  return {};
}

const auctionCards = Object.fromEntries(CARD_BY_ID);
export function applyRisk(room:RoomState,token:string,step:number,action:RiskAction):ActionResult {
  if (!isMember(room,token)) return {error:'Not a participant.',status:403};
  const error=riskMove(room,auctionCards,token===room.hostUid?'A':'B',step,action);
  return error?{error,status:409}:{};
}

export function applyAuction(room:RoomState,token:string,step:number,action:AuctionAction):ActionResult {
  if (!isMember(room,token)) return {error:'Not a participant.',status:403};
  const error = auctionMove(room,auctionCards,token===room.hostUid?'A':'B',step,action);
  return error ? {error,status:409} : {};
}

export function applyPick(room: RoomState, token: string, playerId: string): ActionResult {
  if (room.status !== 'drafting' || room.draftMode === 'risk' || room.draftMode === 'auction') {
    return { error: 'Draft is not active.', status: 400 };
  }
  if (!token || token !== currentTurnToken(room)) {
    return { error: 'Not your turn to draft.', status: 403 };
  }
  if (!playerId) return { error: 'Missing playerId.', status: 400 };
  if (isDarkroomMode(room.draftMode)) {
    // Darkroom clients lock in a face-down card by its letter; the server knows who it is.
    const result = applyDarkroomPick(room, playerId);
    if (result.error !== undefined) return { error: result.error, status: result.status ?? 409 };
    room.darkroom = result.darkroom;
    room.pickIndex = result.pickIndex;
    room.teamARoster = result.teamARoster;
    room.teamBRoster = result.teamBRoster;
    return {};
  }
  if (room.teamARoster.includes(playerId) || room.teamBRoster.includes(playerId)) {
    return { error: 'Player already drafted.', status: 409 };
  }
  if (room.draftMode === 'spin') {
    if (room.spinState.phase !== 'spun') {
      return { error: 'Spin the reels before drafting.', status: 400 };
    }
    if (!room.spinState.candidateIds.includes(playerId)) {
      return { error: 'That player is not on the spun roster.', status: 400 };
    }
  } else if (room.poolIds.length > 0 && !room.poolIds.includes(playerId)) {
    return { error: 'That player is not in this draft pool.', status: 400 };
  }

  const turn = room.draftOrder[room.pickIndex];

  // Same player in another 2K edition counts as already drafted (e.g. Durant 2K15 vs 2K18).
  const candidateNorm = PLAYER_NORM_NAME_BY_ID.get(playerId);
  if (candidateNorm) {
    const drafted = [...room.teamARoster, ...room.teamBRoster].map((id) => PLAYER_NORM_NAME_BY_ID.get(id));
    if (drafted.includes(candidateNorm)) {
      return { error: 'This player (or another version of them) has already been drafted.', status: 409 };
    }
  }
  const candidateOvr = PLAYER_OVR_BY_ID.get(playerId);
  if (room.draftMode === 'salary') {
    const roster = turn === 'A' ? room.teamARoster : room.teamBRoster;
    const limit = budget(roster, id => PLAYER_OVR_BY_ID.get(id)!).max;
    if (candidateOvr === undefined || price(candidateOvr) > limit)
      return {error: 'Choose a valid card within your remaining budget.', status: 400};
  }
  const maxOvrCap = getMaxOvrCap(room);
  if (typeof maxOvrCap === 'number' && typeof candidateOvr === 'number' && candidateOvr > maxOvrCap) {
    return {
      error: `Ceiling ${maxOvrCap} mode only allows players rated ${maxOvrCap} OVR and under (${candidateOvr} OVR blocked).`,
      status: 409,
    };
  }
  if (room.spiralMode && typeof candidateOvr === 'number') {
    const turnRoster = turn === 'A' ? room.teamARoster : room.teamBRoster;
    const rosterOvrs = turnRoster
      .map((id) => PLAYER_OVR_BY_ID.get(id))
      .filter((v): v is number => typeof v === 'number');
    if (!canDraftInSpiral(rosterOvrs, candidateOvr)) {
      return { error: `Spiral tier cap reached for ${candidateOvr} OVR.`, status: 409 };
    }
  }

  if (turn === 'A') room.teamARoster.push(playerId);
  else room.teamBRoster.push(playerId);

  room.pickIndex += 1;
  room.spinState = {
    ...room.spinState,
    phase: 'ready',
    teamAbbr: '',
    year: 0,
    candidateIds: [],
  };
  if (room.pickIndex >= room.draftOrder.length) {
    room.status = 'lineup';
  }
  return {};
}

/** Puts a finished Blacktop auction on the court: rosters set, straight to the game (no lineup step). */
function startBlacktopGame(room: RoomState) {
  const rosters = (room.draftMode === 'briefcase' ? room.briefcase?.rosters : room.blacktop?.rosters) ?? { A: room.teamARoster, B: room.teamBRoster };
  const card = (id: string) => CARD_BY_ID.get(id);
  room.teamARoster = [...rosters.A];
  room.teamBRoster = [...rosters.B];
  room.teamALineup = blacktopLineup(rosters.A, card);
  room.teamBLineup = blacktopLineup(rosters.B, card);
  room.status = 'simulating';
  room.gameNumber = 1;
  room.simSeed = Math.floor(Math.random() * 900_000_000) + 100_000;
  room.simStartedAt = Date.now();
  room.halftime = null;
  room.blacktopReady = null;
  resetPlayback(room);
}

function cleanBlacktopAction(raw: unknown): BlacktopAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as { kind?: unknown; amount?: unknown; choice?: unknown };
  if (a.kind === 'pass') return { kind: 'pass' };
  if (a.kind === 'take') return { kind: 'take' };
  if (a.kind === 'bid') {
    const amount = Number(a.amount);
    return Number.isInteger(amount) && amount > 0 && amount <= 100 ? { kind: 'bid', amount } : null;
  }
  if (a.kind === 'decide' && (a.choice === 'keep' || a.choice === 'give')) return { kind: 'decide', choice: a.choice };
  return null;
}

/**
 * Blacktop auction move: bid, pass, keep or give. `expectedIndex` / `expectedBids` say which card
 * and bid the player was looking at, so a stale tap can't land on the next card.
 */
export function applyBlacktop(room: RoomState, token: string, rawAction: unknown, expectedIndex: number, expectedBids: number): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  if (room.status !== 'drafting' || room.draftMode !== 'blacktop' || !room.blacktop) {
    return { changed: false };
  }
  const deal = room.blacktop;
  if (deal.index !== expectedIndex || deal.bids.length !== expectedBids) return { changed: false };
  const action = cleanBlacktopAction(rawAction);
  if (!action) return { error: 'Unknown move.', status: 400 };
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const result = applyBlacktopAction(deal, side, action);
  if ('error' in result) return { error: result.error, status: 400 };
  room.blacktop = result.deal;
  room.teamARoster = [...result.deal.rosters.A];
  room.teamBRoster = [...result.deal.rosters.B];
  // Teams are set: both GMs look at the result and press Ready before the game.
  if (result.deal.mode === 'done') room.blacktopReady = { A: false, B: false };
  return {};
}

function cleanBriefcaseAction(raw: unknown): BriefcaseAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as { kind?: unknown; index?: unknown };
  if (a.kind === 'keep' || a.kind === 'switch' || a.kind === 'next') return { kind: a.kind };
  if (a.kind === 'pick') {
    const index = Number(a.index);
    return Number.isInteger(index) && index >= 0 && index < 12 ? { kind: 'pick', index } : null;
  }
  return null;
}

/** Briefcase move: pick a case, keep, switch, or start the next round. `expectedStep` guards against stale taps. */
export function applyBriefcase(room: RoomState, token: string, rawAction: unknown, expectedStep: number): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  if (room.status !== 'drafting' || room.draftMode !== 'briefcase' || !room.briefcase) return { changed: false };
  const deal = room.briefcase;
  if (deal.step !== expectedStep) return { changed: false };
  const action = cleanBriefcaseAction(rawAction);
  if (!action) return { error: 'Unknown move.', status: 400 };
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const result = applyBriefcaseAction(deal, side, action, BASE_PLAYERS, (id) => CARD_BY_ID.get(id));
  if ('error' in result) return { error: result.error, status: 400 };
  room.briefcase = result.deal;
  room.teamARoster = [...result.deal.rosters.A];
  room.teamBRoster = [...result.deal.rosters.B];
  if (result.deal.phase === 'done') room.blacktopReady = { A: false, B: false };
  return {};
}

/** Blacktop: "Ready" after the auction; the game starts when both are ready. */
export function applyBlacktopReady(room: RoomState, token: string): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  const finished =
    (room.draftMode === 'blacktop' && room.blacktop?.mode === 'done') || (room.draftMode === 'briefcase' && room.briefcase?.phase === 'done');
  if (room.status !== 'drafting' || !finished) {
    return { changed: false };
  }
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const ready = { A: false, B: false, ...(room.blacktopReady ?? {}) };
  if (ready[side]) return { changed: false };
  ready[side] = true;
  room.blacktopReady = ready;
  if (ready.A && ready.B) startBlacktopGame(room);
  return {};
}

/** Darkroom "Reveal remaining cards" / "Next round": either GM may press them. */
export function applyDarkroomAction(
  room: RoomState,
  token: string,
  step: 'reveal' | 'next',
  round: number,
  ready = true
): ActionResult {
  if (!isMember(room, token)) return { error: 'You are not in this party.', status: 403 };
  if (room.status !== 'drafting' || !isDarkroomMode(room.draftMode) || !room.darkroom) {
    return { changed: false };
  }
  // Only the step that is on screen right now can be ticked; a stale press does nothing.
  const deal = room.darkroom;
  const wanted = deal.stage === 'chosen' ? 'reveal' : deal.stage === 'all' ? 'next' : null;
  if (step !== wanted || round !== deal.round) return { changed: false };
  // Ready check: the step happens only once both players have ticked it.
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const marks = { A: false, B: false, ...(room.darkroomReady ?? {}) };
  if (marks[side] === ready) return { changed: false };
  marks[side] = ready;
  if (!(marks.A && marks.B)) {
    room.darkroomReady = marks;
    return {};
  }
  room.darkroomReady = null;
  const result = applyDarkroomStep(deal, step, round);
  if (result.error !== undefined) return { error: result.error, status: result.status ?? 409 };
  if (!result.changed) return { changed: false };
  room.darkroom = result.darkroom;
  if (result.finished) room.status = 'lineup';
  return {};
}

export function applyLineup(room: RoomState, token: string, rawLineup: unknown): ActionResult {
  if (room.status !== 'lineup') {
    return { error: 'Lineup phase is not active.', status: 400 };
  }
  if (room.exchange) return {error:'Complete Steal or Protect first.',status:409};
  const lineup = cleanLineup(rawLineup);
  if (!lineup) return { error: 'Invalid lineup.', status: 400 };

  if(room.draftMode==='risk'){
    const roster=token===room.hostUid?room.teamARoster:room.teamBRoster;
    const ids=[...lineup.starters,...lineup.bench];
    if(ids.length!==13 || new Set(ids).size!==13 || ids.some(id=>!roster.includes(id)))
      return {error:'Use the 13 players on your roster.',status:400};
  }
  const roles=cleanRoles(lineup,(rawLineup as TeamLineup).roles, token===room.hostUid?room.teamARoster:room.teamBRoster);
  if (Object.keys(roles).length) lineup.roles=roles;
  if (token === room.hostUid) {
    room.teamALineup = lineup;
  } else if (token === room.guestUid && token) {
    room.teamBLineup = lineup;
  } else {
    return { error: 'You are not part of this party room.', status: 403 };
  }

  // Ready check: both locked starts a short countdown; unlocking cancels it.
  if (room.teamALineup.locked && room.teamBLineup.locked) {
    if (!room.tipoffAt) room.tipoffAt = Date.now() + TIPOFF_COUNTDOWN_MS;
  } else {
    room.tipoffAt = null;
  }
  return {};
}

/** Countdown between both players ticking Ready and the tip-off. */
export const TIPOFF_COUNTDOWN_MS = PARTY_TIPOFF_COUNTDOWN_MS;

/** Starts the game once both are ready and the countdown has run out. Idempotent. */
export function applyTipoff(room: RoomState, token: string): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  const ready = room.status === 'lineup' && room.teamALineup.locked && room.teamBLineup.locked && room.tipoffAt;
  // A little slack for clock drift between server instances.
  if (!ready || Date.now() < (room.tipoffAt as number) - 500) return { changed: false };
  room.status = 'simulating';
  room.tipoffAt = null;
  room.simSeed = Math.floor(Math.random() * 900_000_000) + 100_000;
  room.simStartedAt = Date.now();
  room.halftime = null;
  delete room.teamALineup.halftimePlan;
  delete room.teamBLineup.halftimePlan;
  resetPlayback(room);
  return {};
}

/** How long a ready player waits before they may restart play without the other one. */
export const HALFTIME_FORCE_AFTER_MS = 20_000;

/**
 * Halftime adjustments: each player sends their second-half plan; play resumes when both have
 * (or when one has waited long enough and presses continue: force).
 */
export function applyHalftime(
  room: RoomState,
  token: string,
  rawPlan: unknown,
  expectedGameNumber: number,
  force = false
): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  // Once someone skipped to the final buzzer the second half is settled.
  if (room.status !== 'simulating' || room.gameNumber !== expectedGameNumber || room.halftime?.done || room.simJumpFinal) {
    return { changed: false };
  }
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const state = { A: null, B: null, done: false, ...(room.halftime ?? {}) } as { A: number | null; B: number | null; done: boolean };
  if (force) {
    const mine = state[side];
    if (mine === null || Date.now() - mine < HALFTIME_FORCE_AFTER_MS) return { changed: false };
    state.done = true;
    room.halftime = state;
    return {};
  }
  if (state[side] !== null) return { changed: false };
  const lineup = side === 'A' ? room.teamALineup : room.teamBLineup;
  const plan = cleanPlan(rawPlan);
  const before = cleanPlan(lineup.plan);
  const changed =
    plan.pace !== before.pace || plan.offense !== before.offense || plan.defense !== before.defense || plan.doubleStar !== before.doubleStar;
  if (changed) lineup.halftimePlan = plan;
  else delete lineup.halftimePlan;
  state[side] = Date.now();
  if (state.A !== null && state.B !== null) state.done = true;
  room.halftime = state;
  return {};
}

export function applyExchange(room:RoomState, token:string, game:number, move:Move): ActionResult {
  if (!isMember(room,token)) return {error:'Not a participant.',status:403};
  if (room.gameNumber !== game) return {error:'Game has changed.',status:409};
  const error = exchange(room,token === room.hostUid ? 'A' : 'B',move);
  return error ? {error,status:409} : {};
}

export function applyNextGame(
  room: RoomState,
  token: string,
  expectedGameNumber: number,
  winner: 'A' | 'B',
  ready = true
): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  // A stale press (the next game already began) changes nothing.
  if (room.status !== 'simulating' || room.gameNumber !== expectedGameNumber) {
    return { changed: false };
  }
  // Ready check: the next game starts only when both players are ready.
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const marks = { A: false, B: false, ...(room.nextReady ?? {}) };
  if (marks[side] === ready) return { changed: false };
  marks[side] = ready;
  if (!(marks.A && marks.B)) {
    room.nextReady = marks;
    return {};
  }
  if (room.seriesMode === 'steal') {
    const result = (room.simpleSim ? simulateSimple : simulateMatchup)(room.teamARoster,room.teamALineup,room.teamBRoster,room.teamBLineup,
      Object.fromEntries(CARD_BY_ID),room.simSeed);
    winner = result.winner;
    if ((winner === 'A' ? room.teamAWins : room.teamBWins) >= 3)
      return {error:'The series is over.',status:409};
    room.exchange = {winner};
    delete room.lastTrade;
  }
  room.nextReady = null;
  if (winner === 'A') room.teamAWins += 1;
  else room.teamBWins += 1;
  room.gameNumber += 1;
  room.status = 'lineup';
  room.rematchVote = null;
  room.simSeed = 0;
  room.teamALineup = { ...room.teamALineup, locked: false };
  room.teamBLineup = { ...room.teamBLineup, locked: false };
  room.tipoffAt = null;
  resetPlayback(room);
  return {};
}

/**
 * Rematch after the match is over, without leaving the party. Each player picks
 * 'same' (same teams, fresh game / series) or 'redraft' (back to the lobby, the host
 * starts a new draft); a second press of your pick takes it back. When both picks
 * match, it happens.
 */
export function applyRematch(
  room: RoomState,
  token: string,
  choice: RematchChoice | null,
  expectedGameNumber: number
): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  if (room.status !== 'simulating' || room.gameNumber !== expectedGameNumber) return { changed: false };
  const side: 'A' | 'B' = token === room.hostUid ? 'A' : 'B';
  const votes = { A: null, B: null, ...(room.rematchVote ?? {}) } as { A: RematchChoice | null; B: RematchChoice | null };
  if (votes[side] === choice) return { changed: false };
  votes[side] = choice;
  if (!votes.A || votes.A !== votes.B) {
    room.rematchVote = votes;
    return {};
  }
  const agreed = votes.A;
  delete room.exchange;
  delete room.lastTrade;
  room.rematchVote = null;
  room.nextReady = null;
  room.tipoffAt = null;
  room.teamAWins = 0;
  room.teamBWins = 0;
  room.gameNumber = 1;
  room.simSeed = 0;
  resetPlayback(room);
  if (agreed === 'same' && ((room.draftMode === 'blacktop' && room.blacktop) || (room.draftMode === 'briefcase' && room.briefcase))) {
    // Same two teams, a new game to 50 (no lineup step on the blacktop).
    startBlacktopGame(room);
  } else if (agreed === 'same') {
    room.status = 'lineup';
    room.teamALineup = { ...room.teamALineup, locked: false };
    room.teamBLineup = { ...room.teamBLineup, locked: false };
  } else {
    room.status = 'lobby';
    delete room.risk;
    delete room.auction;
    room.teamARoster = [];
    room.teamBRoster = [];
    room.teamALineup = emptyLineup();
    room.teamBLineup = emptyLineup();
    room.draftOrder = [];
    room.pickIndex = 0;
    room.poolIds = [];
    room.spinState = makeInitialSpinState();
    room.darkroomReady = null;
    delete room.darkroom;
    delete room.darkroomView;
    delete room.blacktop;
    delete room.blacktopView;
    delete room.briefcase;
    delete room.briefcaseView;
    room.blacktopReady = null;
  }
  return {};
}

export interface SimControlPayload {
  simSpeed?: SimSpeed;
  simPaused?: boolean;
  simJumpFinal?: boolean;
}

/** Either player can change SimCast speed / pause / jump-to-final for both screens. */
export function applySimControl(room: RoomState, token: string, payload: SimControlPayload): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  if (room.status !== 'simulating') {
    return { error: 'Simulation is not active.', status: 400 };
  }
  const speed = Number(payload.simSpeed);
  if (speed === 1 || speed === 4 || speed === 16) room.simSpeed = speed;
  if (typeof payload.simPaused === 'boolean') room.simPaused = payload.simPaused;
  if (typeof payload.simJumpFinal === 'boolean') {
    room.simJumpFinal = payload.simJumpFinal;
    if (payload.simJumpFinal) room.simPaused = false;
  }
  return {};
}

export function applyFinish(room: RoomState, token: string): ActionResult {
  if (!isMember(room, token)) {
    return { error: 'You are not part of this party room.', status: 403 };
  }
  if (room.status === 'finished') return { changed: false };
  room.status = 'finished';
  return {};
}
