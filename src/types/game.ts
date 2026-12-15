import type { DarkroomDeal, DarkroomView } from '../engine/darkroom';

export type Position = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export interface PlayerCard {
  id: string;
  name: string;
  pos: Position;
  secondaryPositions?: Position[];
  year: number; // 2009, 2012..2027 for 2K editions, or classic season year for historic
  editionLabel: string; // e.g., "2K16", "2K25", "Classic '96"
  isHistoric: boolean;
  teamAbbr: string;
  ovr: number;
  inside: number;
  shooting: number;
  playmaking: number;
  defense: number;
  rebounding: number;
  threePtTendency: number; // 0..100 (controls 3PA share; classic non-shooters stay near 0-10)
  ftPct?: number; // 0..100 real-world season FT% (e.g. 91 = 91%)
  nbaId: string; // NBA CDN personId for real headshot (empty/fallback if unavailable)
  jersey: string;
  isCustom?: boolean;
}

export interface TeamLineup {
  starters: string[]; // 5 player IDs (PG, SG, SF, PF, C order)
  bench: string[]; // 8 player IDs
  minutes: Record<string, number>; // target minutes per player (sum = 240)
  locked: boolean;
}

export interface ChemistryReport {
  chemistryScore: number; // 0..100
  offenseRating: number;
  defenseRating: number;
  insideRating: number;
  shootingRating: number;
  playmakingRating: number;
  reboundingRating: number;
  modifiers: {
    label: string;
    impact: 'positive' | 'negative' | 'neutral';
    detail: string;
  }[];
}

export interface PlayerBoxScore {
  playerId: string;
  name: string;
  pos: Position;
  editionLabel: string;
  team: 'A' | 'B';
  minutes: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  /** Personal fouls (6 = fouled out). */
  pf?: number;
  ftm: number;
  fta: number;
  plusMinus: number;
  stamina: number; // 0..100 remaining
  heat: number; // -3..+3 streak state
}

export interface SimPlayEvent {
  id: number;
  quarter: number; // 1..4
  clockSeconds: number; // 720 down to 0
  scoreA: number;
  scoreB: number;
  momentum: number; // -100 (Team B) to +100 (Team A)
  headline: string;
  subtext: string;
  team: 'A' | 'B' | 'NEUTRAL';
  tag: 'score' | 'clash' | 'hot' | 'cold' | 'fatigue' | 'quarter';
  onCourtA: string[];
  onCourtB: string[];
  staminaMap: Record<string, number>;
  heatMap: Record<string, number>;
  boxScores: Record<string, PlayerBoxScore>;
}

export interface SimGameResult {
  seed: number;
  finalScoreA: number;
  finalScoreB: number;
  quarterScoresA: [number, number, number, number];
  quarterScoresB: [number, number, number, number];
  winner: 'A' | 'B';
  mvp: PlayerBoxScore;
  events: SimPlayEvent[];
  finalBoxScores: PlayerBoxScore[];
  chemistryA: ChemistryReport;
  chemistryB: ChemistryReport;
  /** Offensive rebounds and points scored after them (second chances). */
  offRebA: number;
  offRebB: number;
  secondChancePtsA: number;
  secondChancePtsB: number;
  /** Points on fast breaks, points in the paint (rim + post), and possessions each team had. */
  fastBreakPtsA?: number;
  fastBreakPtsB?: number;
  paintPtsA?: number;
  paintPtsB?: number;
  possessionsA?: number;
  possessionsB?: number;
}

export type RoomStatus = 'lobby' | 'drafting' | 'lineup' | 'simulating' | 'finished';
export type SeriesMode = 'single' | 'bo7';
/** Party ready check: seconds of countdown between both players ticking Ready and tip-off. */
export const PARTY_TIPOFF_COUNTDOWN_MS = 3000;
/** Largest Open Pool a party room accepts (the whole card database fits). */
export const MAX_OPEN_POOL_SIZE = 2500;

/** 'rookie' = Rookie Mayhem: the Darkroom flow, but cards show rookie seasons and you draft primes. */
/** 'sniper' = Season Sniper: the Darkroom flow, but cards show name + season only (no rating, no stats). */
export type DraftMode = 'spin' | 'open' | 'darkroom' | 'rookie' | 'sniper';
export type SimSpeed = 1 | 4 | 16;
export type RematchChoice = 'same' | 'redraft';

export interface SpinState {
  phase: 'ready' | 'spun';
  teamAbbr: string;
  year: number;
  candidateIds: string[];
  spinNonce: number;
  rerollsLeftA: number;
  rerollsLeftB: number;
}

export interface SpinSquad {
  key: string; // e.g. "LAL_2002"
  teamAbbr: string;
  year: number;
  editionLabel: string;
  isHistoric: boolean;
  playerIds: string[];
}

export interface RoomState {
  id: string;
  /** Server revision, bumped on every change. Used to ignore stale updates. */
  rev?: number;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  status: RoomStatus;
  draftMode: DraftMode;
  spiralMode?: boolean;
  ceiling85Mode?: boolean;
  ceiling80Mode?: boolean;
  includeHistoric: boolean;
  selectedYears: number[];
  poolIds: string[];
  draftOrder: ('A' | 'B')[];
  pickIndex: number;
  spinState: SpinState;
  teamARoster: string[];
  teamBRoster: string[];
  teamALineup: TeamLineup;
  teamBLineup: TeamLineup;
  seriesMode: SeriesMode;
  teamAWins: number;
  teamBWins: number;
  gameNumber: number;
  simSeed: number;
  simStartedAt: number;
  simSpeed: SimSpeed;
  simPaused: boolean;
  simJumpFinal: boolean;
  /**
   * Party ready check before tip-off: set (server clock, ms) when both lineups are
   * locked; the game starts once it has passed and a player sends "tipoff". Either
   * player unlocking during the countdown clears it.
   */
  tipoffAt?: number | null;
  /**
   * Party ready check in Darkroom / Rookie Mayhem: who has ticked the current
   * "Reveal Remaining Cards" / "Next Round" step. Cleared whenever the step happens.
   */
  darkroomReady?: { A: boolean; B: boolean } | null;
  /**
   * Party rematch vote once a match is over: 'same' = run it back with the same teams,
   * 'redraft' = back to the party lobby for a new draft. Happens when both pick the same.
   */
  rematchVote?: { A: RematchChoice | null; B: RematchChoice | null } | null;
  /** Party ready check after a series game: who is ready for the next one. */
  nextReady?: { A: boolean; B: boolean } | null;
  /** Darkroom draft: the full deal. Kept on the server (party) or locally (solo); never sent to clients. */
  darkroom?: DarkroomDeal;
  /** Darkroom draft as a client may see it (face-down cards carry no id). Sent by the server. */
  darkroomView?: DarkroomView;
}

export interface MatchRecord {
  id: string;
  roomId: string;
  participantUids: string[];
  hostUid: string;
  hostName: string;
  guestName: string;
  teamAScore: number;
  teamBScore: number;
  winner: 'A' | 'B';
  mvpName: string;
  mvpLine: string;
  quarterScoresA: [number, number, number, number];
  quarterScoresB: [number, number, number, number];
  playerStats: PlayerBoxScore[];
  createdAtMs: number;
}

export type AppView = 'arena' | 'draft' | 'lineup' | 'simcast' | 'vault' | 'rivalry';
