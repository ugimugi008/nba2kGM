import { simulateMatchup as simulateSimple } from './engine/simpleSim';
import { RiskRoom } from './components/RiskRoom';
import { newRisk, riskMove, riskCpu, type RiskAction } from './engine/risk';
import { suggestRoles, optimizeFit } from './engine/roles';
import { getSeasonStats } from './data/seasonStats';
import { AuctionRoom } from './components/AuctionRoom';
import { newAuction, auctionMove, auctionCpu, type AuctionAction } from './engine/auction';
import { budget, price, cpuBudget, exchange, cpuExchange, type Move } from './engine/gmModes';
import { ExchangeRoom } from './components/ExchangeRoom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AVAILABLE_2K_YEARS, BASE_PLAYERS } from './data/players';
import { buildOpenPoolIds } from './engine/openPool';
import {
  buildDefaultLineup,
  generateAlternatingDraftOrder,
  simulateMatchup,
} from './engine/simEngine';
import { cpuGamePlan, normalizePlan, samePlan, teamTraits } from './engine/gamePlan';
import {
  applyBlacktopAction,
  blacktopActor,
  blacktopView,
  cpuBlacktopAction,
  cpuStyleOf,
  dealBlacktop,
  BLACKTOP_BUDGET,
  CPU_STYLE_TEXT,
  POOL_TYPE_TEXT,
  type BlacktopAction,
} from './engine/blacktop';
import { blacktopLineup, simulateBlacktop } from './engine/blacktopSim';
import { BlacktopAuctionRoom } from './components/BlacktopAuctionRoom';
import { BriefcaseRoom } from './components/BriefcaseRoom';
import {
  applyBriefcaseAction,
  briefcaseActor,
  briefcaseView,
  cpuBriefcaseAction,
  dealBriefcase,
  type BriefcaseAction,
} from './engine/briefcase';
import { loadBriefcaseData } from './engine/briefcaseData';
import type { HalftimeConfig } from './components/HalftimePanel';
import {
  getMaxOvrCap,
  normalizePlayerName,
  pickBestCandidateForCpu,
  spinTeamAndYear,
} from './engine/spinDraft';
import { canDraftInSpiral } from './engine/spiralDraft';
import {
  buildDarkroomView,
  cpuPickDarkroomLetter,
  darkroomDraftOrder,
  dealDarkroom,
  applyDarkroomPick,
  applyDarkroomStep,
  isDarkroomMode,
  type DarkroomDeal,
} from './engine/darkroom';
import {
  AppView,
  DraftMode,
  MatchRecord,
  PlayerCard,
  RoomState,
  SeriesMode,
  SimGameResult,
  SimSpeed,
  SpinState,
  TeamLineup,
  PARTY_TIPOFF_COUNTDOWN_MS,
  RematchChoice,
} from './types/game';
import { HeaderNav } from './components/HeaderNav';
import { ArenaLobby } from './components/ArenaLobby';
import { DraftRoom } from './components/DraftRoom';
import { SpinDraftRoom } from './components/SpinDraftRoom';
import { mirrorSimResult, nameTeamsInFeed } from './engine/simPerspective';
import { DarkroomDraftRoom } from './components/DarkroomDraftRoom';
import { LineupLab } from './components/LineupLab';
import { SimCastArena } from './components/SimCastArena';
import { PlayerVault } from './components/PlayerVault';
import { RivalryLedger } from './components/RivalryLedger';
import { PlayerDetailModal } from './components/PlayerDetailModal';

const EMPTY_LINEUP: TeamLineup = {
  starters: [],
  bench: [],
  minutes: {},
  locked: false,
};

const INITIAL_SPIN_STATE: SpinState = {
  phase: 'ready',
  teamAbbr: '',
  year: 0,
  candidateIds: [],
  spinNonce: 0,
  rerollsLeftA: 2,
  rerollsLeftB: 2,
};

function getOrCreatePlayerToken(): string {
  if (typeof window === 'undefined') return 'ssr_player';
  try {
    const existing = window.sessionStorage.getItem('hwgm_party_token');
    if (existing && existing.length >= 8) return existing;
    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `gm_${crypto.randomUUID()}`
        : `gm_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    window.sessionStorage.setItem('hwgm_party_token', token);
    return token;
  } catch {
    return `gm_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

const ACTIVE_PARTY_KEY = 'hwgm_active_party';

function readSavedPartyCode(): string | null {
  try {
    return window.sessionStorage.getItem(ACTIVE_PARTY_KEY);
  } catch {
    return null;
  }
}

function savePartyCode(code: string | null) {
  try {
    if (code) window.sessionStorage.setItem(ACTIVE_PARTY_KEY, code);
    else window.sessionStorage.removeItem(ACTIVE_PARTY_KEY);
  } catch {
    // Storage unavailable (private mode etc.) — resume-on-refresh just won't work.
  }
}

async function postPartyApi<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(
      data.error ||
        (res.status === 404
          ? 'Party server not reachable. Check that the API is deployed.'
          : 'Party connection error.')
    );
  }
  return data;
}


type RookieStatsModule = typeof import('./data/rookieStats');

const CARD_BY_ID = new Map(BASE_PLAYERS.map((p) => [p.id, p]));
/** Season Sniper prints name and season on face-down cards. */
const cardById = (id: string) => CARD_BY_ID.get(id);

/** Solo Darkroom: lock in one card (by letter). Null if the pick is not valid. */
function applyDarkroomPickToRoom(prev: RoomState, letter: string): RoomState | null {
  if (prev.status !== 'drafting') return null;
  const result = applyDarkroomPick(prev, letter);
  if (result.error !== undefined) return null;
  return { ...prev, ...result };
}

/** Solo Darkroom: "Reveal remaining cards" / "Next round". */
function applyDarkroomStepToRoom(
  prev: RoomState,
  step: 'reveal' | 'next',
  playersMap: Record<string, PlayerCard>
): RoomState | null {
  if (prev.status !== 'drafting' || !prev.darkroom) return null;
  const result = applyDarkroomStep(prev.darkroom, step, prev.darkroom.round);
  if (result.error !== undefined || !result.changed) return null;
  if (result.finished) {
    return {
      ...prev,
      darkroom: result.darkroom,
      status: 'lineup',
      teamBLineup: buildDefaultLineup(prev.teamBRoster, playersMap),
    };
  }
  return { ...prev, darkroom: result.darkroom };
}

function getRecentTeamAbbrs(
  teamARoster: string[],
  teamBRoster: string[],
  playersMap: Record<string, PlayerCard>,
  limit = 8
): string[] {
  const interleaved: string[] = [];
  const maxLen = Math.max(teamARoster.length, teamBRoster.length);
  for (let i = 0; i < maxLen; i++) {
    if (teamARoster[i]) interleaved.push(teamARoster[i]);
    if (teamBRoster[i]) interleaved.push(teamBRoster[i]);
  }
  return interleaved
    .slice(-limit)
    .map((id) => playersMap[id]?.teamAbbr)
    .filter((abbr): abbr is string => Boolean(abbr));
}

export default function App() {
  const playerToken = useMemo(() => getOrCreatePlayerToken(), []);
  const [partyName, setPartyName] = useState(() => {
    try {
      return window.localStorage.getItem('hwgm_coach_name') ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('hwgm_coach_name', partyName);
    } catch {
      // ignore
    }
  }, [partyName]);

  // Pool & Match Config
  const [draftMode, setDraftMode] = useState<DraftMode>('spin');
  const [spiralMode, setSpiralMode] = useState(false);
  const [ceiling85Mode, setCeiling85Mode] = useState(false);
  const [ceiling80Mode, setCeiling80Mode] = useState(false);
  const [includeHistoric, setIncludeHistoric] = useState(true);
  const [selectedYears, setSelectedYears] = useState<number[]>([...AVAILABLE_2K_YEARS]);
  const [simpleSim, setSimpleSim] = useState(false);
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('single');
  const [randomizePool, setRandomizePool] = useState(false);

  const [rookieStatsMod, setRookieStatsMod] = useState<RookieStatsModule | null>(null);
  const loadRookieStats = useCallback(async () => {
    const mod = await import('./data/rookieStats');
    setRookieStatsMod(mod);
    return mod;
  }, []);
  /** The stat lines a face-down deal shows (null until that data has loaded). */
  const statsForDeal = useCallback(
    (deal: DarkroomDeal) =>
      deal.variant === 'rookie' ? (rookieStatsMod?.getRookieLine ?? null) : getSeasonStats,
    [rookieStatsMod]
  );

  // Player Vault + Custom Overrides + Session Rivalry Ledger
  const [localMatchHistory, setLocalMatchHistory] = useState<MatchRecord[]>([]);
  const [inspectedPlayer, setInspectedPlayer] = useState<PlayerCard | null>(null);

  // Navigation & Active Sessions
  const [activeView, setActiveView] = useState<AppView>('arena');
  const [activePartyCode, setActivePartyCode] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : readSavedPartyCode()
  );
  const [partyRoom, setPartyRoom] = useState<RoomState | null>(null);
  const [practiceRoom, setPracticeRoom] = useState<RoomState | null>(null);
  const [localLineupDraft, setLocalLineupDraft] = useState<TeamLineup | null>(null);

  const [roomError, setRoomError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // Prevents double-clicks from sending two spins/picks before the server answers.
  const actionInFlightRef = useRef(false);

  const sendPartyAction = useCallback(
    async (roomId: string, action: string, body: Record<string, unknown>, fallbackError: string) => {
      if (actionInFlightRef.current) return;
      actionInFlightRef.current = true;
      try {
        const { room } = await postPartyApi<{ room: RoomState }>(
          `/api/party/${encodeURIComponent(roomId)}/${action}`,
          { playerToken, ...body }
        );
        setRoomError(null);
        applyPartyRoomUpdateRef.current?.(room);
      } catch (err) {
        setRoomError(err instanceof Error ? err.message : fallbackError);
      } finally {
        actionInFlightRef.current = false;
      }
    },
    [playerToken]
  );
  const applyPartyRoomUpdateRef = useRef<((room: RoomState) => void) | null>(null);

  // Read URL params (?party=CODE, ?room=CODE, or ?autostart=1)
  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);
  const initialRoomParam = (
    urlParams.get('party') ||
    urlParams.get('room') ||
    ''
  )
    .trim()
    .toUpperCase();

  // The official cards only: ratings are read-only for everyone (the Player Vault just shows them),
  // so both party screens always simulate with exactly the same numbers.
  const allPlayers = BASE_PLAYERS;

  const playersMap = useMemo(
    () => Object.fromEntries(allPlayers.map((p) => [p.id, p])),
    [allPlayers]
  );

  const allMatches = useMemo(() => {
    return [...localMatchHistory].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [localMatchHistory]);

  const roomRevRef = useRef(0);
  const partyCodeRef = useRef<string | null>(activePartyCode);

  const clearParty = useCallback(() => {
    partyCodeRef.current = null;
    roomRevRef.current = 0;
    savePartyCode(null);
    setActivePartyCode(null);
    setPartyRoom(null);
  }, []);

  const applyPartyRoomUpdate = useCallback(
    (nextRoom: RoomState) => {
      // Drop responses for a party we already left, or that arrive out of order.
      if (partyCodeRef.current && nextRoom.id !== partyCodeRef.current) return;
      const rev = nextRoom.rev ?? 0;
      // Same revision = same server state; skipping it keeps optimistic UI from flickering.
      if (rev > 0 && rev <= roomRevRef.current) return;
      if (nextRoom.hostUid !== playerToken && nextRoom.guestUid !== playerToken) {
        clearParty();
        setRoomError('You are not a member of that party anymore.');
        return;
      }
      roomRevRef.current = rev;
      setPartyRoom(nextRoom);
      if (nextRoom.status === 'drafting') setActiveView('draft');
      else if (nextRoom.status === 'lineup') setActiveView('lineup');
      else if (nextRoom.status === 'simulating') setActiveView('simcast');
      else if (nextRoom.status === 'lobby') setActiveView('arena');
    },
    [clearParty, playerToken]
  );
  applyPartyRoomUpdateRef.current = applyPartyRoomUpdate;

  const joinParty = useCallback(
    (room: RoomState) => {
      partyCodeRef.current = room.id;
      roomRevRef.current = 0;
      savePartyCode(room.id);
      setPracticeRoom(null);
      applyPartyRoomUpdate(room);
      setActivePartyCode(room.id);
    },
    [applyPartyRoomUpdate]
  );

  // Live sync: lightweight polling (works on serverless hosts like Vercel).
  // The server answers 204 when nothing changed since our revision.
  const [syncTrouble, setSyncTrouble] = useState(false);
  useEffect(() => {
    if (!activePartyCode) {
      setPartyRoom(null);
      setSyncTrouble(false);
      return;
    }
    const code = activePartyCode.trim().toUpperCase();
    partyCodeRef.current = code;
    let cancelled = false;
    let timer: number | undefined;
    let failures = 0;

    const tick = async () => {
      try {
        const res = await fetch(
          `/api/party/${encodeURIComponent(code)}?since=${roomRevRef.current}`,
          { cache: 'no-store' }
        );
        if (cancelled) return;
        if (res.status === 404) {
          clearParty();
          setActiveView('arena');
          setRoomError(`Party code "${code}" expired or was closed.`);
          return;
        }
        if (res.status === 200) {
          const data = (await res.json()) as { room?: RoomState };
          if (!cancelled && data.room) applyPartyRoomUpdate(data.room);
        } else if (res.status >= 500) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || `Server error ${res.status}`);
        }
        failures = 0;
        setSyncTrouble(false);
      } catch (err) {
        if (cancelled) return;
        failures += 1;
        if (failures >= 3) {
          setSyncTrouble(true);
          if (err instanceof Error && /storage/i.test(err.message)) setRoomError(err.message);
        }
      } finally {
        if (!cancelled) {
          const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
          const delay = hidden ? 5000 : failures > 0 ? Math.min(8000, 1000 * 2 ** failures) : 1000;
          timer = window.setTimeout(tick, delay);
        }
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        window.clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    tick();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [activePartyCode, applyPartyRoomUpdate, clearParty]);

  // In-game sync errors are transient; fade them out after a few seconds.
  useEffect(() => {
    if (!roomError || activeView === 'arena') return;
    const t = window.setTimeout(() => setRoomError(null), 6000);
    return () => window.clearTimeout(t);
  }, [roomError, activeView]);

  // If the other GM leaves, bring this player back to the lobby with a note.
  // (During SimCast we let the current game finish playing first.)
  useEffect(() => {
    if (partyRoom?.status !== 'finished' || activeView === 'simcast') return;
    clearParty();
    setActiveView('arena');
    setRoomError('Your friend left the party. Create a new code to play again.');
  }, [partyRoom?.status, activeView, clearParty]);

  const activeSession = partyRoom ?? practiceRoom;

  // Load the stat lines the chosen (or joined) face-down mode needs.
  const wantedBlindMode = isDarkroomMode(activeSession?.draftMode) ? activeSession!.draftMode : draftMode;
  useEffect(() => {

    if (wantedBlindMode === 'rookie' && !rookieStatsMod) void loadRookieStats();
    if (wantedBlindMode === 'briefcase') void loadBriefcaseData().catch(() => undefined);
  }, [wantedBlindMode, rookieStatsMod, loadRookieStats]);
  const isPracticeMode = Boolean(practiceRoom && !partyRoom);
  const mySide: 'A' | 'B' =
    partyRoom && partyRoom.guestUid === playerToken ? 'B' : 'A';

  // Ensure localLineupDraft initializes whenever entering lineup phase
  useEffect(() => {
    if (!activeSession || activeSession.exchange || activeSession.status !== 'lineup') {
      setLocalLineupDraft(null);
      return;
    }
    const myRoster = mySide === 'A' ? activeSession.teamARoster : activeSession.teamBRoster;
    const savedLineup = mySide === 'A' ? activeSession.teamALineup : activeSession.teamBLineup;

    if (savedLineup.starters.length === 5) {
      setLocalLineupDraft(savedLineup);
    } else if (myRoster.length >= 5) {
      setLocalLineupDraft(buildDefaultLineup(myRoster, playersMap));
    }
  }, [activeSession?.status, !!activeSession?.exchange, activeSession?.gameNumber, mySide, playersMap]);

  const lobbyMaxOvrCap = getMaxOvrCap({ ceiling80Mode, ceiling85Mode });

  // Build draft pool respecting Historic toggle, OVR ceiling & selected 2K years (guarantee >= 30 unique names)
  const buildDraftPoolIds = useCallback(() => {
    return buildOpenPoolIds(allPlayers, {
      includeHistoric,
      selectedYears,
      maxOvrCap: lobbyMaxOvrCap,
      randomizePool,
    });
  }, [allPlayers, lobbyMaxOvrCap, includeHistoric, selectedYears, randomizePool]);

  // Practice Mode: Start immediately (also triggered by ?autostart=1)
  const handleStartPracticeDraft = useCallback(async () => {
    clearParty();
    setRoomError(null);
    const isDarkroom = isDarkroomMode(draftMode);
    const isBriefcase = draftMode === 'briefcase';
    const isBlacktop = draftMode === 'blacktop' || isBriefcase;
    const poolIds = draftMode === 'salary' ? BASE_PLAYERS.map(c=>c.id) : draftMode === 'open' ? buildDraftPoolIds() : [];
    const order = isDarkroom ? darkroomDraftOrder() : isBlacktop ? [] : generateAlternatingDraftOrder('A', 26);
    const blacktopSeed = Math.floor(Math.random() * 4_000_000_000) + 1;
    if (isBriefcase) {
      try {
        await loadBriefcaseData();
      } catch {
        setRoomError('Could not load Briefcase. Check your connection and try again.');
        return;
      }
    }
    let darkroom: RoomState['darkroom'];
    if (isDarkroom) {
      const seed = Math.floor(Math.random() * 4_000_000_000) + 1;
      if (draftMode === 'rookie') {
        const rookie = rookieStatsMod ?? (await loadRookieStats());
        darkroom = dealDarkroom(seed, rookie.rookiePoolSource(), 'rookie');
      } else {
        
        darkroom = dealDarkroom(
          seed,
          { cards: BASE_PLAYERS, statsFor: getSeasonStats },
          draftMode === 'sniper' ? 'sniper' : 'darkroom'
        );
      }
    }
    setPracticeRoom({
      id: 'PRACTICE',
      hostUid: 'local',
      hostName: partyName.trim() || 'Your Squad',
      guestUid: 'cpu',
      guestName: 'CPU GM',
      status: 'drafting',
      draftMode,
      spiralMode: isDarkroom || isBlacktop ? false : spiralMode,
      ceiling85Mode: isDarkroom || isBlacktop ? false : ceiling85Mode,
      ceiling80Mode: isDarkroom || isBlacktop ? false : ceiling80Mode,
      includeHistoric: draftMode === 'salary' || includeHistoric,
      selectedYears,
      poolIds,
      draftOrder: order,
      risk: draftMode === 'risk' ? newRisk() : undefined,
      auction: draftMode === 'auction' ? newAuction() : undefined,
      darkroom,
      ...(isBlacktop && !isBriefcase ? { blacktop: dealBlacktop(blacktopSeed, BASE_PLAYERS), blacktopCpuStyle: cpuStyleOf(blacktopSeed) } : {}),
      ...(isBriefcase ? { briefcase: dealBriefcase(blacktopSeed, BASE_PLAYERS) } : {}),
      pickIndex: 0,
      spinState: { ...INITIAL_SPIN_STATE },
      teamARoster: [],
      teamBRoster: [],
      teamALineup: EMPTY_LINEUP,
      teamBLineup: EMPTY_LINEUP,
      simpleSim,
      seriesMode: isBlacktop ? 'single' : seriesMode,
      teamAWins: 0,
      teamBWins: 0,
      gameNumber: 1,
      simSeed: 0,
      simStartedAt: 0,
      simSpeed: 1,
      simPaused: false,
      simJumpFinal: false,
    });
    setActiveView('draft');
  }, [buildDraftPoolIds, clearParty, draftMode, spiralMode, ceiling85Mode, ceiling80Mode, includeHistoric, partyName, selectedYears, simpleSim, seriesMode, rookieStatsMod, loadRookieStats]);

  useEffect(() => {
    if (urlParams.get('autostart') === '1' && !practiceRoom && !partyRoom) {
      void handleStartPracticeDraft();
    }
  }, [urlParams, practiceRoom, partyRoom, handleStartPracticeDraft]);

  // Solo Briefcase: the computer GM picks cases and keeps or switches in its rounds.
  useEffect(() => {
    if (!practiceRoom || practiceRoom.status !== 'drafting' || practiceRoom.draftMode !== 'briefcase' || !practiceRoom.briefcase) return;
    const deal = practiceRoom.briefcase;
    if (briefcaseActor(deal) !== 'B') return;
    const t = window.setTimeout(
      () => {
        const action = cpuBriefcaseAction(deal, 'B', Math.random);
        if (!action) return;
        const res = applyBriefcaseAction(deal, 'B', action, BASE_PLAYERS, cardById);
        if ('error' in res) return;
        setPracticeRoom((prev) => (prev && prev.briefcase === deal ? { ...prev, briefcase: res.deal } : prev));
      },
      // Wait out the "case opens" moment after a keep/switch; think a little before deciding.
      deal.phase === 'challenge' && deal.duels > 0 ? 2600 : deal.phase === 'decide' ? 1800 : 1200
    );
    return () => window.clearTimeout(t);
  }, [practiceRoom, cardById]);

  // Solo Blacktop: the computer GM bids (or keeps / gives) when it's its move.
  useEffect(() => {
    if (!practiceRoom || practiceRoom.status !== 'drafting' || practiceRoom.draftMode !== 'blacktop' || !practiceRoom.blacktop) return;
    const deal = practiceRoom.blacktop;
    if (deal.mode === 'done') return; // Teams are set: you press "Go to the blacktop".
    if (blacktopActor(deal) !== 'B') return;
    const t = window.setTimeout(() => {
      const action = cpuBlacktopAction(blacktopView(deal), 'B', cardById, Math.random, practiceRoom.blacktopCpuStyle ?? 'balanced');
      if (!action) return;
      const res = applyBlacktopAction(deal, 'B', action);
      if ('error' in res) return;
      setPracticeRoom((prev) => (prev && prev.blacktop === deal ? { ...prev, blacktop: res.deal } : prev));
      // A fresh card waits for the SOLD animation of the last one to finish.
    }, deal.bids.length <= 1 && deal.history.length > 0 ? 2300 : deal.history.length === 0 && deal.bids.length <= 1 ? 1400 : 1000);
    return () => window.clearTimeout(t);
  }, [practiceRoom, cardById, playersMap]);

  const handleRisk = (action:RiskAction) => {
    if (!activeSession?.risk) return;
    const step=activeSession.risk.step;
    if (partyRoom) {
      void sendPartyAction(partyRoom.id,'risk',{step,action},'Could not update draft.');
      return;
    }
    const next=structuredClone(activeSession);
    const error=riskMove(next,playersMap,'A',step,action);
    if(error) return setRoomError(error);
    setPracticeRoom(next);
    if(next.status==='lineup') setActiveView('lineup');
  };

  const handleAuction = (action:AuctionAction) => {
    if (!activeSession?.auction) return;
    const step = activeSession.auction.step;
    if (partyRoom) {
      void sendPartyAction(partyRoom.id,'auction',{step,action},'Could not update the auction.');
      return;
    }
    const next = structuredClone(activeSession);
    const error = auctionMove(next,playersMap,'A',step,action);
    if (error) return setRoomError(error);
    setPracticeRoom(next);
    if (next.status==='lineup') setActiveView('lineup');
  };

  // CPU GM auto-spin & auto-pick in Practice Mode
  useEffect(() => {
    if (!practiceRoom || practiceRoom.status !== 'drafting') return;
    if (practiceRoom.risk) {
      if (practiceRoom.draftOrder[practiceRoom.pickIndex]!=='B') return;
      const timer=window.setTimeout(()=>{
        const next=structuredClone(practiceRoom);
        const error=riskMove(next,playersMap,'B',next.risk!.step,riskCpu(next,playersMap));
        if(error) return setRoomError(error);
        setPracticeRoom(next);
        if(next.status==='lineup') setActiveView('lineup');
      },850);
      return ()=>window.clearTimeout(timer);
    }
    if (practiceRoom.auction) {
      if (practiceRoom.auction.turn !== 'B') return;
      const timer = window.setTimeout(() => {
        const next = structuredClone(practiceRoom);
        const error = auctionMove(next,playersMap,'B',next.auction!.step,auctionCpu(next,playersMap));
        if (error) return setRoomError(error);
        setPracticeRoom(next);
        if (next.status==='lineup') setActiveView('lineup');
      },650);
      return () => window.clearTimeout(timer);
    }
    const turn = practiceRoom.draftOrder[practiceRoom.pickIndex];
    if (turn !== 'B') return;

    // Darkroom CPU turn: reads only the uncovered numbers, like a person would.
    if (isDarkroomMode(practiceRoom.draftMode)) {
      const deal = practiceRoom.darkroom;
      const statsFor = deal ? statsForDeal(deal) : null;
      if (!deal || !statsFor || deal.stage !== 'picking') return;
      const timer = window.setTimeout(() => {
        const view = buildDarkroomView(deal, practiceRoom, statsFor, cardById);
        const pack = view.packs[view.currentRound];
        const letter = pack ? cpuPickDarkroomLetter(pack, Math.random, deal.variant, BASE_PLAYERS) : null;
        if (!letter) return;
        const next = applyDarkroomPickToRoom(practiceRoom, letter);
        if (next) setPracticeRoom(next);
      }, 1100);
      return () => window.clearTimeout(timer);
    }

    // Spin Draft CPU Turn: Stage 1 (spin reels), Stage 2 (pick from spun squad)
    if (practiceRoom.draftMode === 'spin') {
      if (practiceRoom.spinState.phase === 'ready') {
        const spinTimer = window.setTimeout(() => {
          const picked = new Set([...practiceRoom.teamARoster, ...practiceRoom.teamBRoster]);
          const draftedNames = new Set(
            [...practiceRoom.teamARoster, ...practiceRoom.teamBRoster]
              .map((id) => playersMap[id]?.name)
              .filter((n): n is string => Boolean(n))
          );
          const recentTeams = getRecentTeamAbbrs(
            practiceRoom.teamARoster,
            practiceRoom.teamBRoster,
            playersMap
          );
          const cpuOvrs = practiceRoom.teamBRoster
            .map((id) => playersMap[id]?.ovr)
            .filter((v): v is number => typeof v === 'number');
          const outcome = spinTeamAndYear(
            allPlayers,
            practiceRoom.includeHistoric,
            practiceRoom.selectedYears,
            picked,
            draftedNames,
            Math.random,
            undefined,
            recentTeams,
            undefined,
            practiceRoom.spiralMode ? cpuOvrs : undefined,
            getMaxOvrCap(practiceRoom)
          );
          if (!outcome) return;

          setPracticeRoom((prev) =>
            prev
              ? {
                  ...prev,
                  spinState: {
                    ...prev.spinState,
                    phase: 'spun',
                    teamAbbr: outcome.teamAbbr,
                    year: outcome.year,
                    candidateIds: outcome.candidateIds,
                    spinNonce: prev.spinState.spinNonce + 1,
                  },
                }
              : null
          );
        }, 220);
        return () => window.clearTimeout(spinTimer);
      }

      const pickTimer = window.setTimeout(() => {
        const allDraftedIds = [...practiceRoom.teamARoster, ...practiceRoom.teamBRoster];
        const chosen = pickBestCandidateForCpu(
          practiceRoom.spinState.candidateIds,
          playersMap,
          practiceRoom.teamBRoster,
          allDraftedIds,
          Boolean(practiceRoom.spiralMode),
          getMaxOvrCap(practiceRoom)
        );
        if (!chosen) return;
        const nextPickIdx = practiceRoom.pickIndex + 1;
        const nextBRoster = [...practiceRoom.teamBRoster, chosen.id];
        const done = nextPickIdx >= practiceRoom.draftOrder.length;

        setPracticeRoom((prev) =>
          prev
            ? {
                ...prev,
                teamBRoster: nextBRoster,
                pickIndex: nextPickIdx,
                status: done ? 'lineup' : 'drafting',
                spinState: {
                  ...prev.spinState,
                  phase: 'ready',
                  teamAbbr: '',
                  year: 0,
                  candidateIds: [],
                },
                teamBLineup: done ? buildDefaultLineup(nextBRoster, playersMap) : prev.teamBLineup,
              }
            : null
        );
        if (done) setActiveView('lineup');
      }, 1550);

      return () => window.clearTimeout(pickTimer);
    }

    // Open Pool CPU Turn
    const timer = window.setTimeout(() => {
      const allDraftedIds = [...practiceRoom.teamARoster, ...practiceRoom.teamBRoster];
      const picked = new Set(allDraftedIds);
      const draftedNormNames = new Set(
        allDraftedIds
          .map((id) => playersMap[id]?.name)
          .filter((n): n is string => Boolean(n))
          .map(normalizePlayerName)
      );
      const limit = practiceRoom.draftMode === 'salary' ? cpuBudget(practiceRoom.teamBRoster,playersMap) : Infinity;
      const avail = practiceRoom.poolIds
        .map((id) => playersMap[id])
        .filter(
          (p): p is PlayerCard =>
            Boolean(p) && price(p.ovr) <= limit && !picked.has(p.id) && !draftedNormNames.has(normalizePlayerName(p.name))
        );
      if (avail.length === 0) return;

      const chosen = pickBestCandidateForCpu(
        avail.map((p) => p.id),
        playersMap,
        practiceRoom.teamBRoster,
        allDraftedIds,
        Boolean(practiceRoom.spiralMode),
        getMaxOvrCap(practiceRoom)
      );
      if (!chosen) return;
      const nextPickIdx = practiceRoom.pickIndex + 1;
      const nextBRoster = [...practiceRoom.teamBRoster, chosen.id];
      const done = nextPickIdx >= practiceRoom.draftOrder.length;

      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              teamBRoster: nextBRoster,
              pickIndex: nextPickIdx,
              status: done ? 'lineup' : 'drafting',
              teamBLineup: done ? buildDefaultLineup(nextBRoster, playersMap) : prev.teamBLineup,
            }
          : null
      );
      if (done) setActiveView('lineup');
    }, 340);

    return () => window.clearTimeout(timer);
  }, [practiceRoom, playersMap, allPlayers, statsForDeal]);

  // --- Plug-and-Play Party Code Actions (No Sign-In Required) ---
  const handleCreateRoom = async () => {
    setRoomError(null);
    setIsBusy(true);
    try {
      const { room } = await postPartyApi<{ room: RoomState }>('/api/party', {
        hostToken: playerToken,
        hostName: partyName.trim() || 'Player 1',
        draftMode,
        spiralMode,
        ceiling85Mode,
        ceiling80Mode,
        includeHistoric,
        selectedYears: selectedYears.length > 0 ? selectedYears : [...AVAILABLE_2K_YEARS],
        seriesMode,
      });
      joinParty(room);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not create party code.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoom = async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{4,12}$/.test(cleanCode)) {
      setRoomError('Party code must be 4–12 letters or numbers.');
      return;
    }
    setRoomError(null);
    setIsBusy(true);
    try {
      const { room } = await postPartyApi<{ room: RoomState }>(
        `/api/party/${encodeURIComponent(cleanCode)}/join`,
        {
          guestToken: playerToken,
          guestName: partyName.trim() || 'Player 2',
        }
      );
      joinParty(room);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Unable to join party.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartRoomDraft = async () => {
    if (!partyRoom || partyRoom.hostUid !== playerToken || !partyRoom.guestUid) return;
    setRoomError(null);
    setIsBusy(true);
    try {
      const poolIds = draftMode === 'open' ? buildDraftPoolIds() : [];
      const draftOrder = generateAlternatingDraftOrder('A', 26);
      const { room } = await postPartyApi<{ room: RoomState }>(
        `/api/party/${encodeURIComponent(partyRoom.id)}/start`,
        {
          playerToken,
          draftMode,
          spiralMode,
          ceiling85Mode,
          ceiling80Mode,
          includeHistoric,
          selectedYears: selectedYears.length > 0 ? selectedYears : [...AVAILABLE_2K_YEARS],
          simpleSim,
          seriesMode,
          poolIds,
          draftOrder,
        }
      );
      applyPartyRoomUpdate(room);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Unable to start draft.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSpinReels = async (consumeReroll: boolean) => {
    if (!activeSession || activeSession.status !== 'drafting' || activeSession.draftMode !== 'spin') {
      return;
    }
    const turn = activeSession.draftOrder[activeSession.pickIndex];
    if (turn !== mySide) return;

    const myRerolls =
      mySide === 'A' ? activeSession.spinState.rerollsLeftA : activeSession.spinState.rerollsLeftB;
    if (consumeReroll && myRerolls <= 0) return;

    const allDraftedIds = [...activeSession.teamARoster, ...activeSession.teamBRoster];
    const picked = new Set(allDraftedIds);
    const draftedNames = new Set(
      allDraftedIds
        .map((id) => playersMap[id]?.name)
        .filter((n): n is string => Boolean(n))
    );
    const excludeKey =
      activeSession.spinState.phase === 'spun' && activeSession.spinState.teamAbbr
        ? `${activeSession.spinState.teamAbbr}_${activeSession.spinState.year}`
        : undefined;
    const excludeTeamAbbr =
      activeSession.spinState.phase === 'spun' && activeSession.spinState.teamAbbr
        ? activeSession.spinState.teamAbbr
        : undefined;
    const recentTeams = getRecentTeamAbbrs(
      activeSession.teamARoster,
      activeSession.teamBRoster,
      playersMap
    );

    const myRoster = mySide === 'A' ? activeSession.teamARoster : activeSession.teamBRoster;
    const myOvrs = myRoster
      .map((id) => playersMap[id]?.ovr)
      .filter((v): v is number => typeof v === 'number');

    const outcome = spinTeamAndYear(
      allPlayers,
      activeSession.includeHistoric,
      activeSession.selectedYears,
      picked,
      draftedNames,
      Math.random,
      excludeKey,
      recentTeams,
      excludeTeamAbbr,
      activeSession.spiralMode ? myOvrs : undefined,
      getMaxOvrCap(activeSession)
    );
    if (!outcome) return;

    const nextSpinState: SpinState = {
      phase: 'spun',
      teamAbbr: outcome.teamAbbr,
      year: outcome.year,
      candidateIds: outcome.candidateIds,
      spinNonce: activeSession.spinState.spinNonce + 1,
      rerollsLeftA:
        consumeReroll && mySide === 'A'
          ? Math.max(0, activeSession.spinState.rerollsLeftA - 1)
          : activeSession.spinState.rerollsLeftA,
      rerollsLeftB:
        consumeReroll && mySide === 'B'
          ? Math.max(0, activeSession.spinState.rerollsLeftB - 1)
          : activeSession.spinState.rerollsLeftB,
    };

    if (isPracticeMode) {
      setPracticeRoom((prev) => (prev ? { ...prev, spinState: nextSpinState } : null));
      return;
    }

    if (partyRoom) {
      await sendPartyAction(partyRoom.id, 'spin', { spinState: nextSpinState }, 'Spin sync error.');
    }
  };

  const handlePickPlayer = async (playerId: string) => {
    if (!activeSession || activeSession.status !== 'drafting') return;
    const turn = activeSession.draftOrder[activeSession.pickIndex];
    if (turn !== mySide) return;

    const targetCard = playersMap[playerId];
    if (activeSession.draftMode === 'salary') {
      const roster = mySide === 'A' ? activeSession.teamARoster : activeSession.teamBRoster;
      if (!targetCard || price(targetCard.ovr) > budget(roster,id => playersMap[id].ovr).max) return;
    }
    if (targetCard) {
      const targetNorm = normalizePlayerName(targetCard.name);
      const alreadyDraftedAnywhere = [...activeSession.teamARoster, ...activeSession.teamBRoster].some(
        (id) => {
          const c = playersMap[id];
          return c ? normalizePlayerName(c.name) === targetNorm : false;
        }
      );
      if (alreadyDraftedAnywhere) return;

      const sessionMaxOvr = getMaxOvrCap(activeSession);
      if (typeof sessionMaxOvr === 'number' && targetCard.ovr > sessionMaxOvr) return;

      if (activeSession.spiralMode) {
        const turnRoster = turn === 'A' ? activeSession.teamARoster : activeSession.teamBRoster;
        const rosterOvrs = turnRoster
          .map((id) => playersMap[id]?.ovr)
          .filter((v): v is number => typeof v === 'number');
        if (!canDraftInSpiral(rosterOvrs, targetCard.ovr)) return;
      }
    }

    const nextPickIndex = activeSession.pickIndex + 1;
    const nextARoster =
      turn === 'A' ? [...activeSession.teamARoster, playerId] : activeSession.teamARoster;
    const nextBRoster =
      turn === 'B' ? [...activeSession.teamBRoster, playerId] : activeSession.teamBRoster;
    const done = nextPickIndex >= activeSession.draftOrder.length;

    const resetSpinState: SpinState = {
      ...activeSession.spinState,
      phase: 'ready',
      teamAbbr: '',
      year: 0,
      candidateIds: [],
    };

    if (isPracticeMode) {
      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              teamARoster: nextARoster,
              teamBRoster: nextBRoster,
              pickIndex: nextPickIndex,
              spinState: resetSpinState,
              status: done ? 'lineup' : 'drafting',
            }
          : null
      );
      if (done) setActiveView('lineup');
      return;
    }

    if (partyRoom) {
      await sendPartyAction(partyRoom.id, 'pick', { playerId }, 'Draft pick sync error.');
    }
  };

  // Blacktop: bid / pass / keep / give.
  const handleBlacktopAction = async (action: BlacktopAction) => {
    if (!activeSession || activeSession.status !== 'drafting' || activeSession.draftMode !== 'blacktop') return;
    if (isPracticeMode) {
      setPracticeRoom((prev) => {
        if (!prev?.blacktop) return prev;
        const res = applyBlacktopAction(prev.blacktop, 'A', action);
        if ('error' in res) {
          setRoomError(res.error);
          return prev;
        }
        return { ...prev, blacktop: res.deal };
      });
      return;
    }
    if (!partyRoom?.blacktopView) return;
    await sendPartyAction(
      partyRoom.id,
      'blacktop',
      { action, expectedIndex: partyRoom.blacktopView.index, expectedBids: partyRoom.blacktopView.bids.length },
      'Unable to send your move.'
    );
  };

  // Briefcase: pick a case / keep / switch / next round.
  const handleBriefcaseAction = async (action: BriefcaseAction) => {
    if (!activeSession || activeSession.status !== 'drafting' || activeSession.draftMode !== 'briefcase') return;
    if (isPracticeMode) {
      setPracticeRoom((prev) => {
        if (!prev?.briefcase) return prev;
        const res = applyBriefcaseAction(prev.briefcase, 'A', action, BASE_PLAYERS, cardById);
        if ('error' in res) return prev;
        return { ...prev, briefcase: res.deal };
      });
      return;
    }
    if (!partyRoom?.briefcaseView) return;
    await sendPartyAction(
      partyRoom.id,
      'briefcase',
      { action, expectedStep: partyRoom.briefcaseView.step },
      'Unable to send your move.'
    );
  };

  // Blacktop / Briefcase: teams are set; tip off (solo) or say you're ready (party: both).
  const handleBlacktopStart = async () => {
    if (!activeSession || (activeSession.draftMode !== 'blacktop' && activeSession.draftMode !== 'briefcase') || activeSession.status !== 'drafting') return;
    if (isPracticeMode) {
      setPracticeRoom((prev) => {
        if (!prev || prev.status !== 'drafting') return prev;
        const rosters =
          prev.blacktop?.mode === 'done' ? prev.blacktop.rosters : prev.briefcase?.phase === 'done' ? prev.briefcase.rosters : null;
        if (!rosters) return prev;
        const { A, B } = rosters;
        return {
          ...prev,
          status: 'simulating',
          teamARoster: A,
          teamBRoster: B,
          teamALineup: blacktopLineup(A, playersMap),
          teamBLineup: blacktopLineup(B, playersMap),
          simSeed: Math.floor(Math.random() * 900_000_000) + 100_000,
          simStartedAt: Date.now(),
          simSpeed: 1,
          simPaused: false,
          simJumpFinal: false,
          halftime: null,
        };
      });
      setActiveView('simcast');
      return;
    }
    if (!partyRoom) return;
    await sendPartyAction(partyRoom.id, 'blacktop-ready', {}, 'Unable to tip off.');
  };

  const handleDarkroomPick = async (letter: string) => {
    if (!activeSession || activeSession.status !== 'drafting' || !isDarkroomMode(activeSession.draftMode)) return;
    if (activeSession.draftOrder[activeSession.pickIndex] !== mySide) return;
    if (isPracticeMode) {
      const next = applyDarkroomPickToRoom(activeSession, letter);
      if (next) setPracticeRoom(next);
      return;
    }
    if (partyRoom) {
      await sendPartyAction(partyRoom.id, 'pick', { letter }, 'Draft pick sync error.');
    }
  };

  const handleDarkroomStep = async (step: 'reveal' | 'next') => {
    if (!activeSession || activeSession.status !== 'drafting' || !isDarkroomMode(activeSession.draftMode)) return;
    if (isPracticeMode) {
      const next = applyDarkroomStepToRoom(activeSession, step, playersMap);
      if (!next) return;
      setPracticeRoom(next);
      if (next.status === 'lineup') setActiveView('lineup');
      return;
    }
    if (partyRoom) {
      // Ready check: pressing ticks (or unticks) this step; it happens once both GMs ticked it.
      const round = partyRoom.darkroomView?.currentRound ?? 0;
      const ready = !partyRoom.darkroomReady?.[mySide];
      await sendPartyAction(partyRoom.id, 'darkroom', { step, round, ready }, 'Darkroom sync error.');
    }
  };

  const handleAutoDraftRemaining = () => {
    if (!practiceRoom || practiceRoom.status !== 'drafting') return;
    if (isDarkroomMode(practiceRoom.draftMode)) {
      const statsFor = practiceRoom.darkroom ? statsForDeal(practiceRoom.darkroom) : null;
      if (!practiceRoom.darkroom || !statsFor) return;
      let room: RoomState = practiceRoom;
      for (let guard = 0; guard < 200 && room.status === 'drafting'; guard++) {
        let next: RoomState | null;
        if (room.darkroom!.stage === 'picking') {
          const view = buildDarkroomView(room.darkroom!, room, statsFor, cardById);
          const pack = view.packs[view.currentRound];
          const letter = pack ? cpuPickDarkroomLetter(pack, Math.random, room.darkroom!.variant, BASE_PLAYERS) : null;
          next = letter ? applyDarkroomPickToRoom(room, letter) : null;
        } else {
          next = applyDarkroomStepToRoom(room, room.darkroom!.stage === 'chosen' ? 'reveal' : 'next', playersMap);
        }
        if (!next) break;
        room = next;
      }
      setPracticeRoom(room);
      if (room.status === 'lineup') setActiveView('lineup');
      return;
    }
    const picked = new Set([...practiceRoom.teamARoster, ...practiceRoom.teamBRoster]);
    const nextA = [...practiceRoom.teamARoster];
    const nextB = [...practiceRoom.teamBRoster];
    const allDraftedNames = new Set(
      [...nextA, ...nextB]
        .map((id) => playersMap[id]?.name)
        .filter((n): n is string => Boolean(n))
        .map(normalizePlayerName)
    );
    let idx = practiceRoom.pickIndex;

    if (practiceRoom.draftMode === 'spin') {
      while (idx < practiceRoom.draftOrder.length) {
        const turn = practiceRoom.draftOrder[idx];
        const teamRoster = turn === 'A' ? nextA : nextB;
        const allDraftedIds = [...nextA, ...nextB];

        const useCurrentSpun =
          idx === practiceRoom.pickIndex &&
          practiceRoom.spinState.phase === 'spun' &&
          practiceRoom.spinState.candidateIds.length > 0;

        const teamOvrs = teamRoster
          .map((id) => playersMap[id]?.ovr)
          .filter((v): v is number => typeof v === 'number');
        const recentTeams = getRecentTeamAbbrs(nextA, nextB, playersMap);
        const sessionMaxOvr = getMaxOvrCap(practiceRoom);
        const candidates = useCurrentSpun
          ? practiceRoom.spinState.candidateIds.filter((id) => !picked.has(id))
          : (spinTeamAndYear(
              allPlayers,
              practiceRoom.includeHistoric,
              practiceRoom.selectedYears,
              picked,
              allDraftedNames,
              Math.random,
              undefined,
              recentTeams,
              undefined,
              practiceRoom.spiralMode ? teamOvrs : undefined,
              sessionMaxOvr
            )?.candidateIds ?? []);

        const chosen = pickBestCandidateForCpu(
          candidates,
          playersMap,
          teamRoster,
          allDraftedIds,
          Boolean(practiceRoom.spiralMode),
          sessionMaxOvr
        );
        if (!chosen) break;
        picked.add(chosen.id);
        allDraftedNames.add(normalizePlayerName(chosen.name));
        teamRoster.push(chosen.id);
        idx += 1;
      }
    } else {
      const sessionMaxOvr = getMaxOvrCap(practiceRoom);
      const avail = practiceRoom.poolIds
        .map((id) => playersMap[id])
        .filter((p): p is PlayerCard => Boolean(p) && !picked.has(p.id))
        .sort((a, b) => b.ovr - a.ovr);

      while (idx < practiceRoom.draftOrder.length) {
        const turn = practiceRoom.draftOrder[idx];
        const teamRoster = turn === 'A' ? nextA : nextB;
        const teamOvrs = teamRoster
          .map((id) => playersMap[id]?.ovr)
          .filter((v): v is number => typeof v === 'number');
        const maxPrice = practiceRoom.draftMode === 'salary' ? cpuBudget(teamRoster,playersMap) : Infinity;
        const chosenIdx = avail.findIndex(
          (c) =>
            price(c.ovr) <= maxPrice && !picked.has(c.id) &&
            !allDraftedNames.has(normalizePlayerName(c.name)) &&
            (typeof sessionMaxOvr !== 'number' || c.ovr <= sessionMaxOvr) &&
            (!practiceRoom.spiralMode || canDraftInSpiral(teamOvrs, c.ovr))
        );
        if (chosenIdx === -1) break;
        const chosen = avail[chosenIdx];
        picked.add(chosen.id);
        allDraftedNames.add(normalizePlayerName(chosen.name));
        if (turn === 'A') nextA.push(chosen.id);
        else nextB.push(chosen.id);
        idx += 1;
      }
    }

    setPracticeRoom((prev) =>
      prev
        ? {
            ...prev,
            teamARoster: nextA,
            teamBRoster: nextB,
            pickIndex: idx,
            spinState: {
              ...prev.spinState,
              phase: 'ready',
              teamAbbr: '',
              year: 0,
              candidateIds: [],
            },
            status: 'lineup',
            teamBLineup: buildDefaultLineup(nextB, playersMap),
          }
        : null
    );
    setActiveView('lineup');
  };

  const handleLockLineup = async (finalLineup: TeamLineup) => {
    if (!activeSession) return;

    if (isPracticeMode) {
      const seed = Math.floor(Math.random() * 900_000_000) + 100_000;
      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              teamALineup: finalLineup,
              teamBLineup: (() => {
                const base =
                  prev.teamBLineup.starters.length === 5 ? prev.teamBLineup : buildDefaultLineup(prev.teamBRoster, playersMap);
                const { halftimePlan: _h, ...rest } = optimizeFit(base,playersMap);
                // The computer coach reads your lineup and picks its own plan (with a little variety).
                return { ...rest, roles:suggestRoles(rest,playersMap), plan: cpuGamePlan(rest, finalLineup, playersMap, Math.random), locked: true };
              })(),
              status: 'simulating',
              simSeed: seed,
              simStartedAt: Date.now(),
              simSpeed: 1,
              simPaused: false,
              simJumpFinal: false,
              halftime: null,
            }
          : null
      );
      setActiveView('simcast');
      return;
    }

    if (partyRoom) {
      setLocalLineupDraft(finalLineup);
      await sendPartyAction(partyRoom.id, 'lineup', { lineup: finalLineup }, 'Unable to lock lineup.');
    }
  };

  // Party ready check: untick Ready to keep editing (also cancels a running countdown).
  const handleUnlockLineup = async () => {
    if (!partyRoom || !localLineupDraft) return;
    const reopened = { ...localLineupDraft, locked: false };
    setLocalLineupDraft(reopened);
    await sendPartyAction(partyRoom.id, 'lineup', { lineup: reopened }, 'Unable to unlock lineup.');
  };

  // Party ready check: once both lineups are locked, count down and then ask the
  // server to tip off (it checks the countdown too; repeats are harmless).
  const bothPartyLocked = Boolean(
    partyRoom && partyRoom.status === 'lineup' && partyRoom.teamALineup.locked && partyRoom.teamBLineup.locked
  );
  const [tipoffDeadline, setTipoffDeadline] = useState<number | null>(null);
  const [tipoffNow, setTipoffNow] = useState(() => Date.now());
  const lastTipoffSentRef = useRef(0);
  useEffect(() => {
    if (bothPartyLocked) {
      const now = Date.now();
      setTipoffNow(now);
      setTipoffDeadline((d) => d ?? now + PARTY_TIPOFF_COUNTDOWN_MS);
    } else {
      setTipoffDeadline(null);
    }
  }, [bothPartyLocked]);
  useEffect(() => {
    if (tipoffDeadline === null) return;
    const timer = window.setInterval(() => setTipoffNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [tipoffDeadline]);
  useEffect(() => {
    if (tipoffDeadline === null || !partyRoom || tipoffNow < tipoffDeadline) return;
    if (Date.now() - lastTipoffSentRef.current < 1500) return;
    lastTipoffSentRef.current = Date.now();
    void sendPartyAction(partyRoom.id, 'tipoff', {}, 'Unable to start the game.');
  }, [tipoffNow, tipoffDeadline, partyRoom, sendPartyAction]);
  const tipoffSeconds =
    tipoffDeadline === null ? null : Math.max(0, Math.ceil((tipoffDeadline - tipoffNow) / 1000));

  // What the Darkroom draft screen shows: the server's face-down view in a party,
  // or the same view built from the local deal in solo play.
  const darkroomView = useMemo(() => {
    if (!activeSession || !isDarkroomMode(activeSession.draftMode)) return null;
    if (activeSession.darkroomView) return activeSession.darkroomView;
    const statsFor = activeSession.darkroom ? statsForDeal(activeSession.darkroom) : null;
    if (activeSession.darkroom && statsFor) {
      return buildDarkroomView(activeSession.darkroom, activeSession, statsFor, cardById);
    }
    return null;
  }, [activeSession, statsForDeal]);

  // Compute deterministic SimCast result when in simulating state
  const activeSimResult = useMemo<SimGameResult | null>(() => {
    if (!activeSession || activeSession.status !== 'simulating' || !activeSession.simSeed) {
      return null;
    }
    if (activeSession.draftMode === 'blacktop' || activeSession.draftMode === 'briefcase') {
      return simulateBlacktop(activeSession.teamARoster, activeSession.teamBRoster, playersMap, activeSession.simSeed);
    }
    return (activeSession.simpleSim ? simulateSimple : simulateMatchup)(
      activeSession.teamARoster,
      activeSession.teamALineup,
      activeSession.teamBRoster,
      activeSession.teamBLineup,
      playersMap,
      activeSession.simSeed
    );
  }, [activeSession, playersMap]);

  // Each player sees their own team on the left: Team B's view of the game is mirrored.
  const viewSimResult = useMemo(() => {
    if (!activeSimResult || !activeSession) return null;
    const named = nameTeamsInFeed(activeSimResult, activeSession.hostName, activeSession.guestName || 'Challenger');
    return mySide === 'B' ? mirrorSimResult(named) : named;
  }, [activeSimResult, mySide, activeSession?.hostName, activeSession?.guestName]);

  // Blacktop: what the deck was and what each side spent (left = you).
  const blacktopNote = useMemo(() => {
    if (!activeSession || activeSession.draftMode !== 'blacktop') return null;
    const v = activeSession.blacktopView ?? (activeSession.blacktop ? blacktopView(activeSession.blacktop) : null);
    if (!v || !v.poolType) return null;
    const theirSide = mySide === 'A' ? 'B' : 'A';
    return {
      poolName: POOL_TYPE_TEXT[v.poolType].name,
      poolDetail: POOL_TYPE_TEXT[v.poolType].detail,
      spentLeft: BLACKTOP_BUDGET - v.money[mySide],
      spentRight: BLACKTOP_BUDGET - v.money[theirSide],
      extra: isPracticeMode && activeSession.blacktopCpuStyle ? `The computer ${CPU_STYLE_TEXT[activeSession.blacktopCpuStyle]}.` : undefined,
    };
  }, [activeSession, mySide, isPracticeMode]);

  // Halftime adjustments: the game pauses after the 2nd quarter; the second half is re-simulated
  // with the new plans (the first half is identical, it uses the same seed and the same plans).
  const halftimeConfig = useMemo<HalftimeConfig | null>(() => {
    if (!activeSession || activeSession.simpleSim || activeSession.status !== 'simulating' || activeSession.draftMode === 'blacktop' || activeSession.draftMode === 'briefcase') return null;
    const myLineup = mySide === 'A' ? activeSession.teamALineup : activeSession.teamBLineup;
    const theirLineup = mySide === 'A' ? activeSession.teamBLineup : activeSession.teamALineup;
    if (myLineup.starters.length !== 5 || theirLineup.starters.length !== 5) return null;
    const theirSide: 'A' | 'B' = mySide === 'A' ? 'B' : 'A';
    const ht = activeSession.halftime ?? null;
    const myName = (mySide === 'A' ? activeSession.hostName : activeSession.guestName) || 'You';
    const opponentName = (mySide === 'A' ? activeSession.guestName : activeSession.hostName) || 'Opponent';
    return {
      myPlan: normalizePlan(myLineup.plan),
      theirPlan: normalizePlan(theirLineup.plan),
      me: teamTraits(myLineup, playersMap),
      them: teamTraits(theirLineup, playersMap),
      myName: isPracticeMode ? 'Team A' : myName,
      opponentName: isPracticeMode ? 'Team B' : opponentName,
      resolved: Boolean(ht?.done),
      party: partyRoom
        ? {
            meReady: ht?.[mySide] != null,
            opponentReady: ht?.[theirSide] != null,
            myReadyAt: ht?.[mySide] ?? null,
            forceAfterMs: 20_000,
          }
        : null,
      onSubmit: (plan) => {
        if (partyRoom) {
          void sendPartyAction(
            partyRoom.id,
            'halftime',
            { plan, expectedGameNumber: partyRoom.gameNumber },
            'Unable to send your halftime plan.'
          );
          return;
        }
        setPracticeRoom((prev) => {
          if (!prev) return prev;
          const { halftimePlan: _h, ...rest } = prev.teamALineup;
          const changed = !samePlan(plan, prev.teamALineup.plan);
          const now = Date.now();
          return {
            ...prev,
            teamALineup: changed ? { ...rest, halftimePlan: normalizePlan(plan) } : rest,
            halftime: { A: now, B: now, done: true },
          };
        });
      },
      onForce: partyRoom
        ? () =>
            void sendPartyAction(
              partyRoom.id,
              'halftime',
              { force: true, expectedGameNumber: partyRoom.gameNumber },
              'Unable to restart play.'
            )
        : undefined,
    };
  }, [activeSession, mySide, playersMap, partyRoom, isPracticeMode, sendPartyAction]);

  // Party rematch vote (same teams / new draft); a press of your current pick takes it back.
  const handleRematchVote = async (choice: RematchChoice | null) => {
    if (!partyRoom) return;
    await sendPartyAction(
      partyRoom.id,
      'rematch',
      { choice, expectedGameNumber: partyRoom.gameNumber },
      'Unable to set up the rematch.'
    );
  };

  // Solo: play again with the same two teams.
  const handleRunItBackSolo = () => {
    if (practiceRoom?.draftMode === 'blacktop' || practiceRoom?.draftMode === 'briefcase') {
      // Same two teams, a new game to 50 (no lineup step on the blacktop).
      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              status: 'simulating',
              gameNumber: 1,
              teamAWins: 0,
              teamBWins: 0,
              simSeed: Math.floor(Math.random() * 900_000_000) + 100_000,
              simStartedAt: Date.now(),
              simSpeed: 1,
              simPaused: false,
              simJumpFinal: false,
            }
          : null
      );
      return;
    }
    setPracticeRoom((prev) =>
      prev
        ? {
            ...prev,
            status: 'lineup',
            lastTrade: undefined,
            gameNumber: 1,
            teamAWins: 0,
            teamBWins: 0,
            simSeed: 0,
            teamALineup: { ...prev.teamALineup, locked: false },
            teamBLineup: { ...prev.teamBLineup, locked: false },
            simSpeed: 1,
            simPaused: false,
            simJumpFinal: false,
          }
        : null
    );
    setActiveView('lineup');
  };

  const handleSaveCompletedGame = useCallback(
    async (result: SimGameResult) => {
      if (!activeSession) return;
      const matchId = `${activeSession.id}_G${activeSession.gameNumber}_${result.seed}`;

      setLocalMatchHistory((prev) => {
        if (prev.some((m) => m.id === matchId)) return prev;
        const record: MatchRecord = {
          id: matchId,
          roomId: activeSession.id,
          participantUids: [activeSession.hostUid, activeSession.guestUid].filter(Boolean),
          hostUid: activeSession.hostUid,
          hostName: activeSession.hostName,
          guestName: activeSession.guestName || 'Challenger',
          teamAScore: result.finalScoreA,
          teamBScore: result.finalScoreB,
          winner: result.winner,
          mvpName: result.mvp.name,
          mvpLine: `${result.mvp.pts}p/${result.mvp.reb}r/${result.mvp.ast}a`,
          quarterScoresA: result.quarterScoresA,
          quarterScoresB: result.quarterScoresB,
          playerStats: result.finalBoxScores,
          createdAtMs: Date.now(),
        };
        return [record, ...prev];
      });
    },
    [activeSession]
  );

  const submitMove = (move: Move) => {
    if (!activeSession?.exchange) return;
    if (partyRoom) {
      void sendPartyAction(partyRoom.id,'exchange',{game:partyRoom.gameNumber,move},'Exchange failed.');
    } else {
      const next = structuredClone(activeSession);
      const error = exchange(next,'A',move);
      if (error) return setRoomError(error);
      cpuExchange(next,playersMap);
      setPracticeRoom(next);
    }
  };

  const handleNextSeriesGame = async (ready = true) => {
    if (!activeSession || !activeSimResult) return;
    const nextAWins =
      activeSession.teamAWins + (activeSimResult.winner === 'A' ? 1 : 0);
    const nextBWins =
      activeSession.teamBWins + (activeSimResult.winner === 'B' ? 1 : 0);
    const nextGame = activeSession.gameNumber + 1;
    if (isPracticeMode && activeSession.seriesMode === 'steal') {
      if (Math.max(nextAWins,nextBWins) >= 4) return;
      const next = structuredClone(activeSession);
      next.gameNumber = nextGame;
      next.teamAWins = nextAWins;
      next.teamBWins = nextBWins;
      next.status = 'lineup';
      next.teamALineup.locked = next.teamBLineup.locked = false;
      next.simSeed = 0;
      next.exchange = {winner: activeSimResult.winner};
      delete next.lastTrade;
      cpuExchange(next,playersMap);
      setPracticeRoom(next);
      setActiveView('lineup');
      return;
    }

    if (isPracticeMode) {
      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              teamAWins: nextAWins,
              teamBWins: nextBWins,
              gameNumber: nextGame,
              status: 'lineup',
              teamALineup: { ...prev.teamALineup, locked: false },
              teamBLineup: { ...prev.teamBLineup, locked: false },
              simSpeed: 1,
              simPaused: false,
              simJumpFinal: false,
            }
          : null
      );
      setActiveView('lineup');
      return;
    }

    if (partyRoom) {
      if (partyRoom.status === 'finished') {
        clearParty();
        setActiveView('arena');
        setRoomError('Your friend left the party. Create a new code to play again.');
        return;
      }
      try {
        const { room } = await postPartyApi<{ room: RoomState }>(
          `/api/party/${encodeURIComponent(partyRoom.id)}/next-game`,
          {
            playerToken,
            expectedGameNumber: partyRoom.gameNumber,
            winner: activeSimResult.winner,
            ready,
          }
        );
        applyPartyRoomUpdate(room);
      } catch (err) {
        setRoomError(err instanceof Error ? err.message : 'Unable to start next game.');
      }
    }
  };

  const handleSimPlaybackChange = async (update: {
    simSpeed?: SimSpeed;
    simPaused?: boolean;
    simJumpFinal?: boolean;
  }) => {
    if (isPracticeMode) {
      setPracticeRoom((prev) =>
        prev
          ? {
              ...prev,
              ...(update.simSpeed !== undefined ? { simSpeed: update.simSpeed } : {}),
              ...(update.simPaused !== undefined ? { simPaused: update.simPaused } : {}),
              ...(update.simJumpFinal !== undefined
                ? { simJumpFinal: update.simJumpFinal }
                : {}),
            }
          : null
      );
      return;
    }

    if (partyRoom) {
      setPartyRoom((prev) =>
        prev
          ? {
              ...prev,
              ...(update.simSpeed !== undefined ? { simSpeed: update.simSpeed } : {}),
              ...(update.simPaused !== undefined ? { simPaused: update.simPaused } : {}),
              ...(update.simJumpFinal !== undefined
                ? { simJumpFinal: update.simJumpFinal }
                : {}),
            }
          : null
      );
      try {
        const { room } = await postPartyApi<{ room: RoomState }>(
          `/api/party/${encodeURIComponent(partyRoom.id)}/sim-control`,
          { playerToken, ...update }
        );
        applyPartyRoomUpdate(room);
      } catch (err) {
        setRoomError(err instanceof Error ? err.message : 'Playback sync error.');
      }
    }
  };

  const handleLeaveOrFinish = async () => {
    const leaving = partyRoom;
    clearParty();
    setPracticeRoom(null);
    setRoomError(null);
    setActiveView('arena');
    if (leaving && leaving.status !== 'finished') {
      // Fire-and-forget so the friend's screen learns we left.
      postPartyApi(`/api/party/${encodeURIComponent(leaving.id)}/finish`, { playerToken }).catch(
        () => undefined
      );
    }
  };

  const handleToggleYear = (year: number) => {
    setSelectedYears((prev) => {
      if (prev.includes(year)) {
        return prev.length > 1 ? prev.filter((y) => y !== year) : prev;
      }
      return [...prev, year].sort((a, b) => a - b);
    });
  };

  const poolPlayersForDraft = useMemo(() => {
    if (!activeSession) return [];
    if (activeSession.draftMode === 'salary') return BASE_PLAYERS;
    return activeSession.poolIds
      .map((id) => playersMap[id])
      .filter((p): p is PlayerCard => Boolean(p));
  }, [activeSession, playersMap]);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <HeaderNav
        activeView={activeView}
        onNavigate={(view) => {
          if ((view === 'draft' || view === 'lineup' || view === 'simcast') && !activeSession) {
            handleStartPracticeDraft();
            return;
          }
          setActiveView(view);
        }}
        hasActiveSession={Boolean(activeSession)}
        onStartQuickPractice={handleStartPracticeDraft}
        onLeaveRoom={handleLeaveOrFinish}
      />

      {(syncTrouble || (roomError && activeView !== 'arena')) && (
        <div
          role="status"
          className="max-w-7xl mx-auto px-4 md:px-6 pt-3"
        >
          <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
            <span>
              {syncTrouble
                ? 'Connection to the party is unstable — reconnecting…'
                : roomError}
            </span>
            {!syncTrouble && (
              <button
                type="button"
                onClick={() => setRoomError(null)}
                className="shrink-0 text-amber-300 hover:text-white"
                aria-label="Dismiss"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {activeView === 'arena' && (
        <ArenaLobby
          simpleSim={simpleSim}
          setSimpleSim={setSimpleSim}
          playerToken={playerToken}
          partyName={partyName}
          onChangePartyName={setPartyName}
          activeRoom={partyRoom}
          draftMode={draftMode}
          onChangeDraftMode={(mode) => {
            setDraftMode(mode);
            if (mode === 'risk' || mode === 'auction' || mode === 'salary' || isDarkroomMode(mode)) {
              setSpiralMode(false);
              setCeiling85Mode(false);
              setCeiling80Mode(false);
            }
          }}
          spiralMode={spiralMode}
          onToggleSpiralMode={(val) => {
            setSpiralMode(val);
            if (val) {
              setCeiling85Mode(false);
              setCeiling80Mode(false);
            }
          }}
          ceiling85Mode={ceiling85Mode}
          onToggleCeiling85Mode={(val) => {
            setCeiling85Mode(val);
            if (val) {
              setSpiralMode(false);
              setCeiling80Mode(false);
            }
          }}
          ceiling80Mode={ceiling80Mode}
          onToggleCeiling80Mode={(val) => {
            setCeiling80Mode(val);
            if (val) {
              setSpiralMode(false);
              setCeiling85Mode(false);
            }
          }}
          includeHistoric={includeHistoric}
          onToggleHistoric={setIncludeHistoric}
          selectedYears={selectedYears}
          onToggleYear={handleToggleYear}
          onSelectAllYears={() => setSelectedYears([...AVAILABLE_2K_YEARS])}
          seriesMode={seriesMode}
          onChangeSeriesMode={setSeriesMode}
          randomizePool={randomizePool}
          onToggleRandomizePool={setRandomizePool}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onStartRoomDraft={handleStartRoomDraft}
          onStartPracticeDraft={handleStartPracticeDraft}
          initialJoinCode={initialRoomParam}
          roomError={roomError}
          isBusy={isBusy}
        />
      )}

      {activeView === 'draft' && activeSession?.risk && activeSession.draftMode==='risk' && (
        <RiskRoom key={activeSession.pickIndex} room={activeSession} side={mySide} cards={playersMap} act={handleRisk} inspect={setInspectedPlayer}/>
      )}
      {activeView === 'draft' && activeSession?.auction && activeSession.draftMode === 'auction' && (
        <AuctionRoom room={activeSession} side={mySide} cards={playersMap} act={handleAuction} inspect={setInspectedPlayer}/>
      )}
      {activeView === 'draft' && activeSession && activeSession.draftMode === 'spin' && (
        <SpinDraftRoom
          allPlayers={allPlayers}
          playersMap={playersMap}
          draftOrder={activeSession.draftOrder}
          pickIndex={activeSession.pickIndex}
          spinState={activeSession.spinState}
          teamARoster={activeSession.teamARoster}
          teamBRoster={activeSession.teamBRoster}
          teamAName={activeSession.hostName}
          teamBName={activeSession.guestName || 'Challenger'}
          mySide={mySide}
          spiralMode={Boolean(activeSession.spiralMode)}
          maxOvrCap={getMaxOvrCap(activeSession)}
          includeHistoric={activeSession.includeHistoric}
          isPracticeMode={isPracticeMode}
          onSpinReels={handleSpinReels}
          onPickPlayer={handlePickPlayer}
          onAutoDraftRemaining={isPracticeMode ? handleAutoDraftRemaining : undefined}
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'draft' && activeSession && isDarkroomMode(activeSession.draftMode) && (
        <DarkroomDraftRoom
          variant={activeSession.draftMode}
          rookieSeasonFor={rookieStatsMod ? rookieStatsMod.getRookieSeason : undefined}
          stepReady={
            !isPracticeMode && partyRoom
              ? {
                  me: Boolean(partyRoom.darkroomReady?.[mySide]),
                  opponent: Boolean(partyRoom.darkroomReady?.[mySide === 'A' ? 'B' : 'A']),
                  myName: (mySide === 'A' ? partyRoom.hostName : partyRoom.guestName) || 'You',
                  opponentName: (mySide === 'A' ? partyRoom.guestName : partyRoom.hostName) || 'Friend',
                }
              : null
          }
          view={darkroomView}
          playersMap={playersMap}
          draftOrder={activeSession.draftOrder}
          pickIndex={activeSession.pickIndex}
          teamARoster={activeSession.teamARoster}
          teamBRoster={activeSession.teamBRoster}
          teamAName={activeSession.hostName}
          teamBName={activeSession.guestName || 'Challenger'}
          mySide={mySide}
          isPracticeMode={isPracticeMode}
          onPickLetter={handleDarkroomPick}
          onRevealRemaining={() => handleDarkroomStep('reveal')}
          onNextRound={() => handleDarkroomStep('next')}
          onAutoDraftRemaining={isPracticeMode ? handleAutoDraftRemaining : undefined}
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'draft' && activeSession && activeSession.draftMode === 'briefcase' && (activeSession.briefcaseView || activeSession.briefcase) && (
        <BriefcaseRoom
          view={activeSession.briefcaseView ?? briefcaseView(activeSession.briefcase!)}
          playersMap={playersMap}
          mySide={mySide}
          myName={isPracticeMode ? 'You' : (mySide === 'A' ? activeSession.hostName : activeSession.guestName) || 'You'}
          opponentName={isPracticeMode ? 'CPU GM' : (mySide === 'A' ? activeSession.guestName : activeSession.hostName) || 'Opponent'}
          onAction={(a) => void handleBriefcaseAction(a)}
          onStart={() => void handleBlacktopStart()}
          ready={
            isPracticeMode
              ? null
              : {
                  me: Boolean(activeSession.blacktopReady?.[mySide]),
                  opponent: Boolean(activeSession.blacktopReady?.[mySide === 'A' ? 'B' : 'A']),
                }
          }
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'draft' && activeSession && activeSession.draftMode === 'blacktop' && (activeSession.blacktopView || activeSession.blacktop) && (
        <BlacktopAuctionRoom
          view={activeSession.blacktopView ?? blacktopView(activeSession.blacktop!)}
          playersMap={playersMap}
          mySide={mySide}
          myName={isPracticeMode ? 'You' : (mySide === 'A' ? activeSession.hostName : activeSession.guestName) || 'You'}
          opponentName={isPracticeMode ? 'CPU GM' : (mySide === 'A' ? activeSession.guestName : activeSession.hostName) || 'Opponent'}
          onAction={(a) => void handleBlacktopAction(a)}
          onStart={() => void handleBlacktopStart()}
          ready={
            isPracticeMode
              ? null
              : {
                  me: Boolean(activeSession.blacktopReady?.[mySide]),
                  opponent: Boolean(activeSession.blacktopReady?.[mySide === 'A' ? 'B' : 'A']),
                }
          }
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'draft' && activeSession && (activeSession.draftMode === 'open' || activeSession.draftMode === 'salary') && (
        <DraftRoom salary={activeSession.draftMode === 'salary'}
          poolPlayers={poolPlayersForDraft}
          playersMap={playersMap}
          draftOrder={activeSession.draftOrder}
          pickIndex={activeSession.pickIndex}
          teamARoster={activeSession.teamARoster}
          teamBRoster={activeSession.teamBRoster}
          teamAName={activeSession.hostName}
          teamBName={activeSession.guestName || 'Challenger'}
          mySide={mySide}
          spiralMode={Boolean(activeSession.spiralMode)}
          maxOvrCap={getMaxOvrCap(activeSession)}
          includeHistoric={activeSession.includeHistoric}
          isPracticeMode={isPracticeMode}
          onPickPlayer={handlePickPlayer}
          onAutoDraftRemaining={isPracticeMode ? handleAutoDraftRemaining : undefined}
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'lineup' && activeSession?.exchange && (
        <ExchangeRoom key={activeSession.gameNumber} room={activeSession} side={mySide} cards={playersMap} submit={submitMove}/>
      )}
      {activeView === 'lineup' && activeSession?.lastTrade && activeSession.lastTrade.game === activeSession.gameNumber && (
        <div className="mx-auto max-w-6xl p-4 text-center text-sm text-emerald-300">
          Trade complete · {playersMap[activeSession.lastTrade.take].name} for {playersMap[activeSession.lastTrade.give].name}. Review your new rotation.
        </div>
      )}
      {activeView === 'lineup' && activeSession && !activeSession.exchange && localLineupDraft && (
        <LineupLab
          simpleSim={activeSession.simpleSim}
          mySide={mySide}
          myTeamName={mySide === 'A' ? activeSession.hostName : activeSession.guestName}
          opponentTeamName={mySide === 'A' ? activeSession.guestName : activeSession.hostName}
          rosterIds={mySide === 'A' ? activeSession.teamARoster : activeSession.teamBRoster}
          lineup={localLineupDraft}
          opponentRosterIds={mySide === 'A' ? activeSession.teamBRoster : activeSession.teamARoster}
          opponentLineup={mySide === 'A' ? activeSession.teamBLineup : activeSession.teamALineup}
          opponentLocked={
            mySide === 'A'
              ? activeSession.teamBLineup.locked
              : activeSession.teamALineup.locked
          }
          playersMap={playersMap}
          onUpdateLineup={setLocalLineupDraft}
          onLockLineup={handleLockLineup}
          isParty={!isPracticeMode}
          onUnlockLineup={handleUnlockLineup}
          tipoffSeconds={tipoffSeconds}
        />
      )}

      {activeView === 'simcast' && activeSession && activeSimResult && viewSimResult && (
        <SimCastArena
          simResult={viewSimResult}
          playersMap={playersMap}
          halftime={halftimeConfig}
          blacktopNote={blacktopNote}
          teamAName={mySide === 'B' ? activeSession.guestName || 'Challenger' : activeSession.hostName}
          teamBName={mySide === 'B' ? activeSession.hostName : activeSession.guestName || 'Challenger'}
          leftLabel={isPracticeMode ? 'Team A' : 'Your Team'}
          rightLabel={isPracticeMode ? 'Team B' : 'Opponent'}
          leftShort={isPracticeMode ? 'A' : 'YOU'}
          rightShort={isPracticeMode ? 'B' : 'OPP'}
          seriesMode={activeSession.seriesMode}
          teamAWins={mySide === 'B' ? activeSession.teamBWins : activeSession.teamAWins}
          teamBWins={mySide === 'B' ? activeSession.teamAWins : activeSession.teamBWins}
          gameNumber={activeSession.gameNumber}
          simSpeed={activeSession.simSpeed ?? 1}
          simPaused={Boolean(activeSession.simPaused)}
          simJumpFinal={Boolean(activeSession.simJumpFinal)}
          onChangeSimSpeed={(s) => handleSimPlaybackChange({ simSpeed: s })}
          onToggleSimPause={() =>
            handleSimPlaybackChange({ simPaused: !activeSession.simPaused })
          }
          onJumpSimFinal={() => handleSimPlaybackChange({ simJumpFinal: true })}
          onGameCompleteSaved={() => handleSaveCompletedGame(activeSimResult)}
          onNextSeriesGame={handleNextSeriesGame}
          nextGameReady={
            !isPracticeMode && partyRoom
              ? {
                  me: Boolean(partyRoom.nextReady?.[mySide]),
                  opponent: Boolean(partyRoom.nextReady?.[mySide === 'A' ? 'B' : 'A']),
                  myName: (mySide === 'A' ? partyRoom.hostName : partyRoom.guestName) || 'You',
                  opponentName: (mySide === 'A' ? partyRoom.guestName : partyRoom.hostName) || 'Friend',
                }
              : null
          }
          rematch={
            !isPracticeMode && partyRoom
              ? {
                  mine: partyRoom.rematchVote?.[mySide] ?? null,
                  theirs: partyRoom.rematchVote?.[mySide === 'A' ? 'B' : 'A'] ?? null,
                  myName: (mySide === 'A' ? partyRoom.hostName : partyRoom.guestName) || 'You',
                  opponentName: (mySide === 'A' ? partyRoom.guestName : partyRoom.hostName) || 'Friend',
                }
              : null
          }
          onRematchVote={handleRematchVote}
          onRunItBack={isPracticeMode ? handleRunItBackSolo : undefined}
          onFinishToLobby={handleLeaveOrFinish}
        />
      )}

      {activeView === 'vault' && (
        <PlayerVault
          players={allPlayers}
          includeHistoric={includeHistoric}
          onToggleHistoric={setIncludeHistoric}
          onInspectPlayer={setInspectedPlayer}
        />
      )}

      {activeView === 'rivalry' && (
        <RivalryLedger
          matches={allMatches}
          onStartQuickMatch={handleStartPracticeDraft}
        />
      )}

      <PlayerDetailModal
        key={inspectedPlayer?.id ?? 'closed'}
        player={inspectedPlayer}
        canEdit={false}
        onClose={() => setInspectedPlayer(null)}
      />
    </div>
  );
}
