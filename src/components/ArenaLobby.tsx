import { useState } from 'react';
import { AVAILABLE_2K_YEARS } from '../data/players';
import { DraftMode, RoomState, SeriesMode } from '../types/game';
import { Copy, Check, Users, Play, Shuffle, Sparkles, Dices, EyeOff, Crosshair, Gavel, Briefcase, Gamepad2 } from 'lucide-react';

interface ArenaLobbyProps {
  playerToken: string;
  partyName: string;
  onChangePartyName: (name: string) => void;
  activeRoom: RoomState | null;
  draftMode: DraftMode;
  onChangeDraftMode: (mode: DraftMode) => void;
  spiralMode: boolean;
  onToggleSpiralMode: (val: boolean) => void;
  ceiling85Mode: boolean;
  onToggleCeiling85Mode: (val: boolean) => void;
  ceiling80Mode: boolean;
  onToggleCeiling80Mode: (val: boolean) => void;
  includeHistoric: boolean;
  onToggleHistoric: (val: boolean) => void;
  selectedYears: number[];
  onToggleYear: (year: number) => void;
  onSelectAllYears: () => void;
  simpleSim: boolean;
  setSimpleSim: (simple: boolean) => void;
  seriesMode: SeriesMode;
  onChangeSeriesMode: (mode: SeriesMode) => void;
  randomizePool: boolean;
  onToggleRandomizePool: (val: boolean) => void;
  onCreateRoom: () => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onStartRoomDraft: () => Promise<void>;
  onStartPracticeDraft: () => void;
  initialJoinCode?: string;
  roomError: string | null;
  isBusy: boolean;
}

export function ArenaLobby({
  playerToken,
  partyName,
  onChangePartyName,
  activeRoom,
  draftMode,
  onChangeDraftMode,
  spiralMode,
  onToggleSpiralMode,
  ceiling85Mode,
  onToggleCeiling85Mode,
  ceiling80Mode,
  onToggleCeiling80Mode,
  includeHistoric,
  onToggleHistoric,
  selectedYears,
  onToggleYear,
  onSelectAllYears,
  seriesMode,
  simpleSim, setSimpleSim,
  onChangeSeriesMode,
  randomizePool,
  onToggleRandomizePool,
  onCreateRoom,
  onJoinRoom,
  onStartRoomDraft,
  onStartPracticeDraft,
  initialJoinCode = '',
  roomError,
  isBusy,
}: ArenaLobbyProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isHost = Boolean(activeRoom && activeRoom.hostUid === playerToken);
  const shareUrl =
    activeRoom && typeof window !== 'undefined'
      ? `${window.location.origin}?party=${activeRoom.id}`
      : '';

  const copyRoomInvite = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(shareUrl || activeRoom.id);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const copyRoomCodeOnly = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.id);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 md:px-6 pt-6 pb-24 md:pb-12 space-y-8">
      {/* Broadcast Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#131A26] border border-white/10 rounded-xl p-6 md:p-8 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-orange-400">
              <span>Plug &amp; Play Party Code</span>
              <span aria-hidden="true">·</span>
              <span>No Sign-In Needed</span>
              <span aria-hidden="true">·</span>
              <span>13-Man Spin Draft</span>
            </div>

            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-white leading-[1.02] text-balance">
              Spin a Franchise &amp; Season. Play Head-to-Head.
            </h1>

            <p className="text-sm md:text-base text-slate-300 max-w-2xl leading-relaxed">
              Spin the dual reels to land a random NBA franchise and year (like 1965 Celtics, 1986 Celtics, Showtime Lakers, 2002 Kings, or 2025 Thunder), draft 1-by-1 from that exact roster, set your multi-position chemistry, and watch SimCast Live play out.
            </p>
          </div>

          {/* Primary Actions */}
          {!activeRoom ? (
            <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
              <div>
                <label htmlFor="coach-name-input" className="block text-xs text-slate-400 mb-1.5">
                  Your Team / Coach Name (optional)
                </label>
                <input
                  id="coach-name-input"
                  type="text"
                  maxLength={28}
                  value={partyName}
                  onChange={(e) => onChangePartyName(e.target.value)}
                  placeholder="Player 1"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B0F17] border border-white/10 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onCreateRoom}
                  className="min-h-[48px] px-5 py-3 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Users className="w-4 h-4" />
                  <span>{isBusy ? 'Creating Party...' : 'Create Party Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={onStartPracticeDraft}
                  className="min-h-[48px] px-5 py-3 bg-[#1C2536] hover:bg-[#253147] border border-white/10 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 text-orange-400" />
                  <span>Practice vs CPU GM</span>
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim()) onJoinRoom(joinCode.trim().toUpperCase());
                }}
                className="flex items-center gap-2"
              >
                <label htmlFor="join-room-input" className="sr-only">
                  Party code
                </label>
                <input
                  id="join-room-input"
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-letter party code"
                  maxLength={12}
                  className="flex-1 min-h-[44px] px-3.5 py-2 bg-[#0B0F17] border border-white/10 rounded-lg text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-500 placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  disabled={isBusy || joinCode.trim().length < 4}
                  className="min-h-[44px] px-5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  Join Party
                </button>
              </form>

              {roomError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {roomError}
                </p>
              )}
            </div>
          ) : (
            <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">Share This Party Code</div>
                  <div
                    data-testid="active-party-code"
                    className="font-mono text-4xl font-bold tracking-widest text-orange-400 tabular-nums"
                  >
                    {activeRoom.id}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyRoomCodeOnly}
                    className="min-h-[44px] px-3.5 py-2 bg-[#0B0F17] hover:bg-[#1C2536] border border-white/10 text-xs font-semibold text-white rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? 'Code Copied' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={copyRoomInvite}
                    className="min-h-[44px] px-4 py-2 bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-xs font-semibold text-white rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Link Copied' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="bg-[#0B0F17] border border-white/10 rounded-lg px-4 py-3">
                  <div className="text-xs text-slate-400">Team A (Host)</div>
                  <div className="font-semibold text-white mt-0.5 truncate">
                    {activeRoom.hostName}
                  </div>
                </div>
                <div className="bg-[#0B0F17] border border-white/10 rounded-lg px-4 py-3">
                  <div className="text-xs text-slate-400">Team B (Friend)</div>
                  <div className="font-semibold text-white mt-0.5 truncate">
                    {activeRoom.guestName || 'Waiting for friend to enter code...'}
                  </div>
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={isBusy || !activeRoom.guestUid}
                  onClick={onStartRoomDraft}
                  className="w-full min-h-[48px] px-5 py-3 bg-orange-600 hover:bg-orange-500 disabled:opacity-45 text-white font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
                >
                  {activeRoom.guestUid
                    ? draftMode === 'blacktop' || draftMode === 'auction'
                      ? 'Start the Auction'
                      : draftMode === 'briefcase'
                        ? 'Start Briefcase'
                      : 'Start 13-Man Draft'
                    : 'Waiting for Friend to Join Party Code...'}
                </button>
              ) : (
                <div className="text-xs text-slate-300 bg-[#0B0F17] border border-white/10 rounded-lg px-4 py-3">
                  Joined <span className="font-mono font-bold text-orange-400">{activeRoom.id}</span> as{' '}
                  <span className="font-semibold text-white">{activeRoom.guestName}</span>. Waiting for {activeRoom.hostName} to start the draft.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Visual Arena Anchor */}
        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-white/10 bg-[#131A26] min-h-[420px] lg:min-h-[260px]">
          <img
            src="/hero-arena.jpg"
            alt="Empty arena set for the NBA Finals, seen from the stands"
            className="absolute inset-0 w-full h-full object-cover object-top"
          />
        </div>
      </section>

      {/* Draft & Era Pool Configuration */}
      <section className="bg-[#131A26] border border-white/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Draft Pool & Match Rules
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose which NBA 2K editions (2K9, 2K12–2K27) and historic legends enter the draft pool.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Draft Format: Spin vs Open Pool */}
            <div className="flex flex-wrap items-center gap-y-1 p-1 bg-[#0B0F17] border border-white/10 rounded-lg max-w-full">
              <button
                type="button"
                onClick={() => onChangeDraftMode('spin')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'spin'
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Team + Year Spin</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('open')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  draftMode === 'open'
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Open Pool
              </button>
              <button type="button" onClick={() => onChangeDraftMode('salary')} aria-pressed={draftMode === 'salary'}
                className="px-3 py-1.5 text-xs font-semibold rounded-md text-emerald-300 hover:bg-emerald-900 aria-pressed:bg-emerald-600 aria-pressed:text-white">
                Salary Cap
              </button>
              <button type="button" onClick={() => onChangeDraftMode('auction')} aria-pressed={draftMode === 'auction'}
                className="px-3 py-1.5 text-xs font-semibold rounded-md text-orange-300 hover:bg-orange-900 aria-pressed:bg-orange-600 aria-pressed:text-white">
                Full Roster Auction
              </button>
              <button type="button" onClick={()=>onChangeDraftMode('risk')} aria-pressed={draftMode==='risk'}
                className="px-3 py-1.5 text-xs font-semibold rounded-md text-violet-300 hover:bg-violet-900 aria-pressed:bg-violet-600 aria-pressed:text-white">
                Risk It All
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('darkroom')}
                data-testid="mode-darkroom"
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'darkroom'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Darkroom</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('rookie')}
                data-testid="mode-rookie"
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'rookie'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Rookie Mayhem</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('sniper')}
                data-testid="mode-sniper"
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'sniper'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Season Sniper</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('blacktop')}
                data-testid="mode-blacktop"
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'blacktop'
                    ? 'bg-amber-500 text-[#0B0F17]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>Blacktop Auction</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDraftMode('briefcase')}
                data-testid="mode-briefcase"
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  draftMode === 'briefcase'
                    ? 'bg-yellow-400 text-[#10306f]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Briefcase</span>
              </button>
            </div>

            {draftMode !== 'risk' && draftMode !== 'auction' && draftMode !== 'salary' && draftMode !== 'darkroom' && draftMode !== 'rookie' && draftMode !== 'sniper' && draftMode !== 'blacktop' && draftMode !== 'briefcase' && (
            <>
            {/* Spiral Mode ON / OFF */}
            <button
              type="button"
              role="switch"
              aria-checked={spiralMode}
              onClick={() => onToggleSpiralMode(!spiralMode)}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                spiralMode
                  ? 'bg-emerald-600/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-[#0B0F17] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span>Spiral Mode: {spiralMode ? 'ON' : 'OFF'}</span>
            </button>

            {/* Ceiling 85 ON / OFF */}
            <button
              type="button"
              role="switch"
              aria-checked={ceiling85Mode}
              onClick={() => onToggleCeiling85Mode(!ceiling85Mode)}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                ceiling85Mode
                  ? 'bg-amber-600/20 border-amber-400/60 text-amber-300'
                  : 'bg-[#0B0F17] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span>Ceiling 85: {ceiling85Mode ? 'ON' : 'OFF'}</span>
            </button>

            {/* Ceiling 80 ON / OFF */}
            <button
              type="button"
              role="switch"
              aria-checked={ceiling80Mode}
              onClick={() => onToggleCeiling80Mode(!ceiling80Mode)}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                ceiling80Mode
                  ? 'bg-sky-600/20 border-sky-400/60 text-sky-300'
                  : 'bg-[#0B0F17] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span>Ceiling 80: {ceiling80Mode ? 'ON' : 'OFF'}</span>
            </button>
            </>
            )}

            {/* Historic Toggle ON / OFF (Darkroom always uses every card) */}
            {draftMode !== 'risk' && draftMode !== 'auction' && draftMode !== 'salary' && draftMode !== 'darkroom' && draftMode !== 'rookie' && draftMode !== 'sniper' && draftMode !== 'blacktop' && draftMode !== 'briefcase' && (
            <button
              type="button"
              role="switch"
              aria-checked={includeHistoric}
              onClick={() => onToggleHistoric(!includeHistoric)}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                includeHistoric
                  ? 'bg-orange-600/20 border-orange-500/60 text-orange-300'
                  : 'bg-[#0B0F17] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Historic Legends: {includeHistoric ? 'ON' : 'OFF'}</span>
            </button>
            )}

            {/* Random Pool vs Full Vault (relevant for Open Pool) */}
            {draftMode === 'open' && (
              <button
                type="button"
                role="switch"
                aria-checked={randomizePool}
                onClick={() => onToggleRandomizePool(!randomizePool)}
                className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                  randomizePool
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                    : 'bg-[#0B0F17] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{randomizePool ? 'Random 44-Player Pool' : 'Full Active Pool'}</span>
              </button>
            )}

            <div className={draftMode === 'blacktop' || draftMode === 'briefcase' ? 'hidden' : 'flex w-full flex-wrap items-center gap-3'}>
              {/* Series Format (Blacktop is always one game to 50) */}
              <div className="flex flex-wrap items-center p-1 bg-[#0B0F17] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeSeriesMode('single')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    seriesMode === 'single'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Single Game
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSeriesMode('bo7')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    seriesMode === 'bo7'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Best of 7
                </button>
                <button type="button" onClick={() => onChangeSeriesMode('steal')} aria-pressed={seriesMode === 'steal'}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md text-orange-300 hover:bg-orange-900 aria-pressed:bg-orange-600 aria-pressed:text-white">
                  Steal or Protect
                </button>
              </div>
              {(!activeRoom || isHost) && (
                <div role="group" aria-label="Gameplay" className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] p-1">
                  <span className="mr-1 inline-flex items-center gap-1.5 self-stretch border-r border-cyan-300/25 bg-cyan-400/10 pl-2 pr-3 rounded-l-md text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                    <Gamepad2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Gameplay
                  </span>
                  {['Simple', 'Advanced'].map(label => (
                    <button key={label} type="button" aria-pressed={simpleSim === (label === 'Simple')}
                      title={label === 'Simple' ? 'Five ratings and rotation minutes, with no halftime pause' : 'Detailed ratings, roles, coaching and halftime adjustments'}
                      onClick={() => setSimpleSim(label === 'Simple')}
                      className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-400 transition-colors hover:text-white aria-pressed:bg-orange-600 aria-pressed:text-white">
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {draftMode === 'risk' && <p className="rounded-lg border border-violet-500/40 bg-violet-950/30 px-4 py-3 text-sm text-violet-200">
          <strong>Risk It All</strong> — Build a 13-player roster from all eras. Take a guaranteed 80–85, risk 72–92 or chase a 99 with Jackpot. Each GM gets four one-use perks.
        </p>}
        {draftMode === 'auction' && <p className="rounded-lg border border-orange-500/40 bg-orange-950/30 px-4 py-3 text-sm text-orange-200">
          <strong>Full Roster Auction · $200 per GM</strong> — Take turns opening bids at $1. Raise or pass until both teams have 13 players. All eras are available.
        </p>}
        {draftMode === 'salary' && <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
          <strong>Salary Cap · $150M</strong> — Draft 13 players from every era. Prices rise with OVR. Keep $3M per empty spot. The cap applies only during the draft.
        </p>}
        {seriesMode === 'steal' && draftMode !== 'blacktop' && draftMode !== 'briefcase' &&
          <p className="rounded-lg border border-orange-500/40 bg-orange-950/30 px-4 py-3 text-sm text-orange-200">
            <strong>Steal or Protect · Best of 7</strong> — After each win, protect three players. The loser can swap one of theirs for any unprotected player. First to four wins takes the series.
          </p>}
        {draftMode === 'darkroom' && (
          <div
            data-testid="darkroom-rules"
            className="bg-[#0B0F17] border border-violet-500/40 rounded-lg px-4 py-3 text-xs text-slate-300 space-y-1"
          >
            <div className="font-semibold text-violet-300">Darkroom draft (13 rounds, 5 face-down cards each)</div>
            <div>
              Every card is a real NBA season from the whole Player Vault. You see the stat line, not the name, and the
              dealer covers some numbers. Each round the first GM locks in a card face-down, the second GM picks, then both
              picks flip. Either of you can reveal the other three cards and move to the next round; the first pick
              alternates each round. Rounds: PG, SG, SF, PF, C — twice — then three wildcards. Afterwards set your lineup
              and play as usual. Spiral and Ceiling rules are off.
            </div>
          </div>
        )}

        {draftMode === 'rookie' && (
          <div
            data-testid="rookie-rules"
            className="bg-[#0B0F17] border border-violet-500/40 rounded-lg px-4 py-3 text-xs text-slate-300 space-y-1"
          >
            <div className="font-semibold text-violet-300">Rookie Mayhem (13 rounds, 5 face-down cards each)</div>
            <div>
              Same table as the Darkroom, but every card shows a player&apos;s rookie season — his first year in the
              league — and you draft that player at his prime: his best card in the game, whether that&apos;s a 99 or
              an 80. Primes differ for everyone, so a quiet rookie year can hide a superstar and a flashy one can fizzle.
              The dealer still covers some numbers. Rounds: PG, SG, SF, PF, C — twice — then three wildcards; then set
              your lineup and play as usual. Spiral and Ceiling rules are off.
            </div>
          </div>
        )}

        {draftMode === 'sniper' && (
          <div
            data-testid="sniper-rules"
            className="bg-[#0B0F17] border border-violet-500/40 rounded-lg px-4 py-3 text-xs text-slate-300 space-y-1"
          >
            <div className="font-semibold text-violet-300">Season Sniper (13 rounds, 5 cards each)</div>
            <div>
              Same table as the Darkroom, flipped around: every card shows the player&apos;s name, photo and season —
              and nothing else. No rating, no stats. You have to know which season was the good one: LeBron in 2013 is
              not LeBron in 2004, and a role player&apos;s best year can beat a legend&apos;s last. The rating and the real
              stat line show when the card flips. Rounds: PG, SG, SF, PF, C — twice — then three wildcards; then set your
              lineup and play as usual. Spiral and Ceiling rules are off.
            </div>
          </div>
        )}

        {draftMode === 'briefcase' && (
          <div
            data-testid="briefcase-rules"
            className="bg-[#0B0F17] border border-yellow-400/40 rounded-lg px-4 py-3 text-xs text-slate-300 space-y-1"
          >
            <div className="font-semibold text-yellow-300">Briefcase (12 cases, 5 on 5 to 50)</div>
            <div>
              Each round, twelve cases each hide one player: superstars, role players and busts. Pick your case and see its
              hint (&quot;Drafted ahead of James Harden&quot;, &quot;Olympic gold medalist&quot;, &quot;First name starts with S&quot;…). Then three
              times: pick another case, read its hint, keep yours or switch. The case you give up opens. After the third
              call your case opens: that player is yours. Rounds alternate, five players each.
            </div>
            <div>Then streetball rules: first to 50 by 1s and 2s, win by 2. Single game.</div>
          </div>
        )}

        {draftMode === 'blacktop' && (
          <div
            data-testid="blacktop-rules"
            className="bg-[#0B0F17] border border-amber-500/40 rounded-lg px-4 py-3 text-xs text-slate-300 space-y-1"
          >
            <div className="font-semibold text-amber-300">Auction ($20 blind bidding, 5 on 5 to 50)</div>
            <div>
              Ten players come up one at a time from a hidden deck. You never know what&apos;s next: maybe one superstar
              among role players, maybe all stars, maybe everybody is 80. You each have $20. Whoever&apos;s turn it is opens
              at $1; then raise or pass. Run out of money and the other GM decides who gets each card that&apos;s left.
            </div>
            <div>
              Then streetball: first to 50 by 1s and 2s (deep shots count 2), win by 2, loser&apos;s ball. No fouls, no
              free throws, no bench, no game plan, so fit and stamina decide it. Single game; no Spiral or Ceiling rules.
            </div>
          </div>
        )}

        {spiralMode && (
          <div className="bg-[#0B0F17] border border-emerald-500/35 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-300">
              Spiral Tier Caps Active (13-Man Roster):
            </span>
            <span className="font-mono text-slate-200 tabular-nums">
              1 × 95+ · 2 × ≤94 · 2 × ≤89 · 4 × ≤85 · 4 × ≤79
            </span>
          </div>
        )}

        {ceiling85Mode && (
          <div className="bg-[#0B0F17] border border-amber-500/35 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-amber-300">
              Ceiling 85 Active (13-Man Roster):
            </span>
            <span className="font-mono text-slate-200 tabular-nums">
              Only players rated 85 OVR &amp; under eligible
            </span>
          </div>
        )}

        {ceiling80Mode && (
          <div className="bg-[#0B0F17] border border-sky-500/35 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-sky-300">
              Ceiling 80 Active (13-Man Roster):
            </span>
            <span className="font-mono text-slate-200 tabular-nums">
              Only players rated 80 OVR &amp; under eligible
            </span>
          </div>
        )}

        {/* 2K9, 2K12 - 2K27 Year Chips */}
        <div className={`space-y-2.5 ${draftMode === 'risk' || draftMode === 'auction' || draftMode === 'salary' || draftMode === 'darkroom' || draftMode === 'rookie' || draftMode === 'sniper' || draftMode === 'blacktop' || draftMode === 'briefcase' ? 'hidden' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              Active 2K Editions ({selectedYears.length} of {AVAILABLE_2K_YEARS.length} selected)
            </span>
            <button
              type="button"
              onClick={onSelectAllYears}
              className="text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors"
            >
              Select All {AVAILABLE_2K_YEARS.length} Editions
            </button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-9 gap-2">
            {AVAILABLE_2K_YEARS.map((yr) => {
              const active = selectedYears.includes(yr);
              return (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleYear(yr)}
                  className={`min-h-[40px] py-2 px-2 rounded-lg font-mono text-xs font-bold tabular-nums border transition-colors ${
                    active
                      ? 'bg-[#1D283B] border-orange-500/70 text-white'
                      : 'bg-[#0B0F17] border-white/10 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  2K{Number(String(yr).slice(2))}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
