import type { DarkroomDeal, DarkroomView } from '../engine/darkroom';
import type { BlacktopDeal, BlacktopView } from '../engine/blacktop';
import type { BriefcaseDeal, BriefcaseView } from '../engine/briefcase';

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

export type PacePlan = 'grind' | 'balanced' | 'run';
export type OffensePlan = 'post' | 'balanced' | 'threes' | 'pnr' | 'motion' | 'iso' | 'fiveOut' | 'hub';
export type DefensePlan = 'paint' | 'balanced' | 'pressure' | 'switch' | 'drop' | 'blitz' | 'zone' | 'box';

/** The coach's game plan: three choices (Balanced = no change) and whether to double their star. */
export interface GamePlan {
  pace: PacePlan;
  offense: OffensePlan;
  defense: DefensePlan;
  doubleStar: boolean;
}

export interface TeamLineup {
  roles?: import('../engine/roles').Roles;
  starters: string[]; // 5 player IDs (PG, SG, SF, PF, C order)
  bench: string[]; // 8 player IDs
  minutes: Record<string, number>; // target minutes per player (sum = 240)
  locked: boolean;
  /** Game plan for the whole game (missing = Balanced everywhere). */
  plan?: GamePlan;
  /** A halftime change: used from the 3rd quarter on. */
  halftimePlan?: GamePlan;
}

/** Team numbers for part of a game. */
export interface HalfStats {
  fastBreakPtsA: number;
  fastBreakPtsB: number;
  paintPtsA: number;
  paintPtsB: number;
  postPtsA: number;
  postPtsB: number;
  possessionsA: number;
  possessionsB: number;
  kickOutA: { fga: number; fgm: number; pts: number };
  kickOutB: { fga: number; fgm: number; pts: number };
}

/** Who guarded whom: one defender against one scorer over the game (half-court shots and turnovers). */
export interface MatchupLine {
  /** The defending team. */
  team: 'A' | 'B';
  defenderId: string;
  defenderName: string;
  offenderId: string;
  offenderName: string;
  fga: number;
  fgm: number;
  pts: number;
  tov: number;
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
  /** 'blacktop' = streetball to 50 (one period, no clock); missing = a regular game. */
  format?: 'blacktop';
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
  /** Points on post-ups. */
  postPtsA?: number;
  postPtsB?: number;
  /** Shots after a double-team kick-out (the team with the ball). */
  kickOutA?: { fga: number; fgm: number; pts: number };
  kickOutB?: { fga: number; fgm: number; pts: number };
  /** Each team's star (the man a double-team goes after). */
  starA?: string | null;
  starB?: string | null;
  /** Plans used: first half, and the second half if it changed. */
  planA?: GamePlan;
  planB?: GamePlan;
  halftimePlanA?: GamePlan;
  halftimePlanB?: GamePlan;
  /** The same team numbers at halftime (so a plan used for one half can be judged on that half). */
  firstHalf?: HalfStats;
  /** Key matchups (each team's main scorers and the man who guarded them most). */
  matchups?: MatchupLine[];
}

export type RoomStatus = 'lobby' | 'drafting' | 'lineup' | 'simulating' | 'finished';
export type SeriesMode = 'single' | 'bo7' | 'steal';
/** Party ready check: seconds of countdown between both players ticking Ready and tip-off. */
export const PARTY_TIPOFF_COUNTDOWN_MS = 3000;
/** Largest Open Pool a party room accepts (the whole card database fits). */
export const MAX_OPEN_POOL_SIZE = 2500;

/** 'rookie' = Rookie Mayhem: the Darkroom flow, but cards show rookie seasons and you draft primes. */
/** 'sniper' = Season Sniper: the Darkroom flow, but cards show name + season only (no rating, no stats). */
/** 'blacktop' = Blacktop: a blind $20 auction for 5-man teams, then streetball to 50. */
export type DraftMode = 'risk' | 'spin' | 'auction' | 'salary' | 'open' | 'darkroom' | 'rookie' | 'sniper' | 'blacktop' | 'briefcase';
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
  risk?: import('../engine/risk').RiskState;
  auction?: import('../engine/auction').Auction;
  exchange?: { winner: 'A' | 'B'; protectedIds?: string[] };
  lastTrade?: { take: string; give: string; game: number };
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
  simpleSim?: boolean;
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
  /** Party halftime: when each player confirmed their adjustments (ms), and whether play resumed. */
  halftime?: { A: number | null; B: number | null; done: boolean } | null;
  /** Darkroom draft: the full deal. Kept on the server (party) or locally (solo); never sent to clients. */
  darkroom?: DarkroomDeal;
  /** Darkroom draft as a client may see it (face-down cards carry no id). Sent by the server. */
  darkroomView?: DarkroomView;
  /** Blacktop auction: the full deal (deck included). Kept on the server (party) or locally (solo). */
  blacktop?: BlacktopDeal;
  /** Blacktop auction as a client may see it (no cards still to come). Sent by the server. */
  blacktopView?: BlacktopView;
  /** Blacktop: after the auction, who has pressed "Ready" to tip off. */
  blacktopReady?: { A: boolean; B: boolean } | null;
  /** Briefcase: the full deal (case contents included). Kept on the server (party) or locally (solo). */
  briefcase?: BriefcaseDeal;
  /** Briefcase as a client may see it (closed cases carry no player). Sent by the server. */
  briefcaseView?: BriefcaseView;
  /** Solo Blacktop: how the computer bids. */
  blacktopCpuStyle?: 'aggressive' | 'balanced' | 'saver';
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
