import { ArrowRight, Check, Eye, Lock, Zap } from 'lucide-react';
import { ReadyChips } from './ReadyChips';
import { PlayerCard } from '../types/game';
import {
  DARKROOM_ROUNDS,
  DarkroomCardView,
  DarkroomStatKey,
  DarkroomVariant,
  DarkroomView,
} from '../engine/darkroom';
import { PlayerAvatar } from './PlayerAvatar';
import { HeightTag } from './HeightTag';

/** Where a player's rookie season was (Rookie Mayhem). */
export interface RookieSeasonInfo {
  year: number;
  team: string;
  league: string;
}

interface DarkroomDraftRoomProps {
  /** 'rookie' = Rookie Mayhem: rookie-season lines, prime cards. */
  variant?: DarkroomVariant;
  rookieSeasonFor?: (cardId: string) => RookieSeasonInfo | null;
  /** Party play: both GMs tick Reveal / Next Round before it happens (null in solo play). */
  stepReady?: { me: boolean; opponent: boolean; myName: string; opponentName: string } | null;
  view: DarkroomView | null;
  playersMap: Record<string, PlayerCard>;
  draftOrder: ('A' | 'B')[];
  pickIndex: number;
  teamARoster: string[];
  teamBRoster: string[];
  teamAName: string;
  teamBName: string;
  mySide: 'A' | 'B';
  isPracticeMode: boolean;
  onPickLetter: (letter: string) => void;
  onRevealRemaining: () => void;
  onNextRound: () => void;
  onAutoDraftRemaining?: () => void;
  onInspectPlayer: (player: PlayerCard) => void;
}

const STAT_ROWS: { key: DarkroomStatKey; label: string }[] = [
  { key: 'ppg', label: 'PPG' },
  { key: 'rpg', label: 'RPG' },
  { key: 'apg', label: 'APG' },
  { key: 'spg', label: 'SPG' },
  { key: 'bpg', label: 'BPG' },
  { key: 'tsPct', label: 'TS%' },
  { key: 'threePct', label: '3P%' },
  { key: 'gp', label: 'GAMES' },
  { key: 'age', label: 'AGE' },
  { key: 'record', label: 'TEAM RECORD' },
];

function formatStat(key: DarkroomStatKey, v: number | string | null | undefined): string {
  if (v === null || v === undefined) return 'N/A';
  if (typeof v === 'string') return v;
  if (key === 'tsPct' || key === 'threePct') return `${v.toFixed(1)}%`;
  if (key === 'gp' || key === 'age') return String(Math.round(v));
  return v.toFixed(1);
}

const seasonLabel = (year: number) => `${year - 1}-${String(year).slice(2)}`;

function MysteryCard({
  card,
  variant,
  rookieSeason,
  shortSlot,
  canPick,
  mySide,
  sideName,
  stageAll,
  playersMap,
  onPick,
  onInspect,
}: {
  card: DarkroomCardView;
  variant: DarkroomVariant;
  rookieSeason: RookieSeasonInfo | null;
  shortSlot: string | null;
  canPick: boolean;
  mySide: 'A' | 'B';
  sideName: (s: 'A' | 'B') => string;
  stageAll: boolean;
  playersMap: Record<string, PlayerCard>;
  onPick: (letter: string) => void;
  onInspect: (p: PlayerCard) => void;
}) {
  const player = card.revealed && card.cardId ? playersMap[card.cardId] : null;
  const face = !player && variant === 'sniper' ? card.face ?? null : null;
  // Just enough of a card for the photo: no rating or ratings on it.
  // Height is public knowledge once the name is showing: find any card of this player-season.
  const faceCardId = face
    ? Object.values(playersMap).find((p) => p.name === face.name && p.year === face.year && p.teamAbbr === face.teamAbbr)?.id ?? null
    : null;
  const faceAvatar = face
    ? ({ id: `face-${card.letter}`, name: face.name, nbaId: face.nbaId, teamAbbr: face.teamAbbr, jersey: face.jersey } as PlayerCard)
    : null;
  const hidden = new Set(card.hidden);
  const isMine = card.pickedBy === mySide;
  const isTheirs = card.pickedBy !== null && !isMine;
  const ring = isMine
    ? 'ring-2 ring-orange-500 border-orange-500'
    : isTheirs
      ? 'ring-2 ring-amber-400 border-amber-400'
      : 'border-white/15';
  const pickable = canPick && card.pickedBy === null && !card.revealed;

  const ownerLabel = card.pickedBy
    ? card.revealed
      ? `${sideName(card.pickedBy)}'s Pick`
      : `Locked by ${sideName(card.pickedBy)}`
    : card.revealed && stageAll
      ? 'Missed Opportunity'
      : null;

  return (
    <div
      role={pickable ? 'button' : undefined}
      tabIndex={pickable ? 0 : undefined}
      aria-label={
        pickable ? (face ? `Pick ${face.name} ${seasonLabel(face.year)}` : `Pick mystery card ${card.letter}`) : undefined
      }
      data-testid={`darkroom-card-${card.letter}`}
      onClick={pickable ? () => onPick(card.letter) : undefined}
      onKeyDown={
        pickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') onPick(card.letter);
            }
          : undefined
      }
      className={`w-full min-w-0 rounded-xl p-2 sm:p-3 border flex flex-col gap-2 transition-colors duration-200 ${
        card.revealed ? 'bg-[#161B24] darkroom-reveal' : 'bg-[#1A2029]'
      } ${ring} ${pickable ? 'cursor-pointer hover:border-orange-500' : ''}`}
    >
      {player ? (
        <button
          type="button"
          onClick={() => onInspect(player)}
          className="rounded-lg px-2.5 py-2 border border-white/20 bg-black/30 flex items-center gap-2.5 min-h-[60px] text-left"
          aria-label={`Inspect ${player.name}`}
        >
          <span className="hidden sm:block">
            <PlayerAvatar player={player} size="sm" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] sm:text-sm font-extrabold tracking-wide text-white uppercase leading-tight break-words">
              {player.name}
            </div>
            <div className="font-mono text-[11px] text-slate-300 mt-0.5 flex items-center justify-between gap-1">
              <span className="truncate">
                {variant === 'rookie' && <span className="text-slate-500">Prime </span>}
                {player.teamAbbr} · {player.editionLabel}
              </span>
              <span className="sm:hidden font-bold text-orange-400 text-sm tabular-nums">{player.ovr}</span>
            </div>
            <HeightTag cardId={player.id} withWeight={false} className="block font-mono text-[10px] text-slate-500 mt-0.5" />
          </div>
          <div className="text-right shrink-0 hidden sm:block">
            <div className="font-mono text-xl font-bold text-orange-400 tabular-nums leading-none">{player.ovr}</div>
            <div className="text-[9px] text-slate-400">OVR</div>
          </div>
        </button>
      ) : face && faceAvatar ? (
        <div className="flex flex-col items-center gap-2 pt-1" data-testid="sniper-face">
          <div className="relative">
            <PlayerAvatar player={faceAvatar} size="lg" />
            <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-orange-500 text-slate-950 font-extrabold text-xs flex items-center justify-center shadow">
              {card.letter}
            </span>
          </div>
          <div className="text-center min-w-0 w-full">
            <div className="text-[13px] sm:text-sm font-extrabold tracking-wide text-white uppercase leading-tight break-words">
              {face.name}
            </div>
            <div className="font-mono text-[11px] text-slate-300 mt-1" data-testid="sniper-season">
              {seasonLabel(face.year)} · {face.teamAbbr}
            </div>
            {faceCardId && (
              <HeightTag cardId={faceCardId} withWeight={false} className="block font-mono text-[10px] text-slate-500 mt-0.5" />
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg px-2.5 py-2 border border-dashed border-white/25 bg-[#11141A]/60 flex items-center justify-center gap-2 min-h-[60px]">
          <span className="w-6 h-6 rounded-full bg-orange-500 text-slate-950 font-extrabold text-xs flex items-center justify-center shrink-0">
            {card.letter}
          </span>
          <span className="text-xs sm:text-sm font-extrabold tracking-wider text-slate-200 uppercase whitespace-nowrap">
            Mystery {shortSlot ?? 'Card'} {card.letter}
          </span>
        </div>
      )}

      {variant === 'rookie' && rookieSeason && (
        <div className="font-mono text-[10px] text-slate-400 text-center -mt-1" data-testid="rookie-season">
          Rookie {seasonLabel(rookieSeason.year)} · {rookieSeason.league !== 'NBA' ? `${rookieSeason.league} ` : ''}
          {rookieSeason.team}
        </div>
      )}

      {ownerLabel && (
        <div
          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded text-center truncate flex items-center justify-center gap-1 ${
            isMine ? 'bg-orange-500 text-slate-950' : isTheirs ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
          }`}
        >
          {card.pickedBy && !card.revealed && <Lock className="w-3 h-3" />}
          {ownerLabel}
        </div>
      )}

      {variant === 'rookie' && (
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 text-center">Rookie season</div>
      )}
      {variant === 'sniper' && !card.revealed ? (
        <div className="rounded-lg border border-dashed border-amber-500/75 bg-amber-500/[0.07] flex flex-col items-center justify-center py-4 mt-auto">
          <span className="font-mono text-3xl font-bold text-amber-400 leading-none">?</span>
          <span className="text-[10px] font-bold tracking-wider text-amber-400 mt-1">OVR</span>
        </div>
      ) : (
      <div className="flex flex-col gap-1.5">
        {STAT_ROWS.map(({ key, label }) => {
          const wasHidden = hidden.has(key);
          if (wasHidden && !card.revealed) {
            return (
              <div
                key={key}
                className="rounded-lg px-2 sm:px-3 py-1 border border-dashed border-amber-500/75 bg-amber-500/[0.07] flex flex-col justify-center"
              >
                <span className="text-[10px] font-bold tracking-wider text-amber-400">{label}</span>
                <span className="font-mono text-base sm:text-lg font-bold text-amber-400 leading-tight">?</span>
              </div>
            );
          }
          return (
            <div
              key={key}
              className={`rounded-lg px-2 sm:px-3 py-1 border flex flex-col justify-center ${
                card.revealed && wasHidden
                  ? 'bg-white/[0.14] border-yellow-300/55'
                  : card.revealed
                    ? 'bg-black/25 border-white/10'
                    : 'bg-[#222936] border-white/[0.08]'
              }`}
            >
              <span
                className={`text-[10px] font-bold tracking-wider ${
                  card.revealed && wasHidden ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {label}
              </span>
              <span className="font-mono text-base sm:text-lg font-bold text-white leading-tight tabular-nums">
                {formatStat(key, card.line[key])}
              </span>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

export function DarkroomDraftRoom({
  variant = 'darkroom',
  rookieSeasonFor,
  stepReady = null,
  view,
  playersMap,
  draftOrder,
  pickIndex,
  teamARoster,
  teamBRoster,
  teamAName,
  teamBName,
  mySide,
  isPracticeMode,
  onPickLetter,
  onRevealRemaining,
  onNextRound,
  onAutoDraftRemaining,
  onInspectPlayer,
}: DarkroomDraftRoomProps) {
  const sideName = (s: 'A' | 'B') => (s === 'A' ? teamAName : teamBName);
  const otherSide: 'A' | 'B' = mySide === 'A' ? 'B' : 'A';

  if (!view) {
    return <main className="max-w-[1380px] mx-auto px-4 sm:px-6 pt-8 text-slate-300">Shuffling the deck…</main>;
  }

  const pack = view.packs[view.currentRound];
  const stage = view.stage;
  const turn = stage === 'picking' ? (draftOrder[pickIndex] ?? null) : null;
  const isMyTurn = turn === mySide;
  const myLocked = pack.cards.some((c) => c.pickedBy === mySide && !c.revealed);
  const isFinalRound = view.currentRound === view.totalRounds - 1;
  const nextLabel = !isFinalRound ? DARKROOM_ROUNDS[view.currentRound + 1].label : '';
  const first = pack.firstPicker;
  const second: 'A' | 'B' = first === 'A' ? 'B' : 'A';

  // Party ready check: a short line under the button saying who we're waiting for.
  const stepHint = !stepReady
    ? null
    : stepReady.me
      ? `Waiting for ${stepReady.opponentName} · tap to undo`
      : stepReady.opponent
        ? `${stepReady.opponentName} is ready`
        : null;

  const actions = (
    <>
          {stage === 'picking' && (
            <div
              data-testid="darkroom-status"
              className={`px-4 py-2 rounded-lg border text-sm font-semibold whitespace-nowrap ${
                isMyTurn ? 'bg-orange-500/15 border-orange-500 text-orange-300' : 'bg-[#1A2029] border-white/15 text-slate-300'
              }`}
            >
              {isMyTurn
                ? variant === 'sniper' ? 'Your Turn — Snipe a Season' : 'Your Turn — Pick a Mystery Card'
                : myLocked
                  ? `Locked in — waiting for ${sideName(otherSide)}...`
                  : `Waiting for ${sideName(otherSide)} to pick...`}
            </div>
          )}
          {stage !== 'picking' && stepReady && (
            <ReadyChips
              compact
              testId="darkroom-ready"
              waitingText=""
              players={[
                { name: stepReady.myName, ready: stepReady.me, isYou: true },
                { name: stepReady.opponentName, ready: stepReady.opponent },
              ]}
            />
          )}
          {stage === 'chosen' && (
            <button
              type="button"
              data-testid="darkroom-reveal-button"
              aria-pressed={stepReady ? stepReady.me : undefined}
              onClick={onRevealRemaining}
              className={`inline-flex flex-col items-center justify-center px-5 py-2 rounded-lg font-bold text-sm whitespace-nowrap ${
                stepReady?.me ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {stepReady?.me ? <Check className="w-4 h-4 shrink-0" strokeWidth={3} /> : <Eye className="w-4 h-4 shrink-0" />}
                Reveal Remaining Cards
              </span>
              {stepHint && <span className="text-[11px] font-medium opacity-80">{stepHint}</span>}
            </button>
          )}
          {stage === 'all' && (
            <button
              type="button"
              data-testid="darkroom-next-button"
              aria-pressed={stepReady ? stepReady.me : undefined}
              onClick={onNextRound}
              className={`inline-flex flex-col items-center justify-center px-5 py-2 rounded-lg font-bold text-sm whitespace-nowrap ${
                stepReady?.me ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-orange-500 hover:bg-orange-400 text-slate-950'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {stepReady?.me && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                {isFinalRound ? 'Finish Draft & Set Lineups' : `Next Round: ${nextLabel}`}
                {!stepReady?.me && <ArrowRight className="w-4 h-4 shrink-0" />}
              </span>
              {stepHint && <span className="text-[11px] font-medium opacity-80">{stepHint}</span>}
            </button>
          )}
    </>
  );

  // Your own roster column comes first (left), the opponent's second.
  const sideOrder: ('A' | 'B')[] = mySide === 'B' ? ['B', 'A'] : ['A', 'B'];

  // Locked-but-hidden picks of the current round, for the roster grid.
  const lockedThisRound = new Set(pack.cards.filter((c) => c.pickedBy && !c.revealed).map((c) => c.pickedBy));

  const rosterCell = (ids: string[], side: 'A' | 'B', roundIdx: number) => {
    const card = ids[roundIdx] ? playersMap[ids[roundIdx]] : null;
    if (card) {
      return (
        <button
          type="button"
          onClick={() => onInspectPlayer(card)}
          className="rounded-lg px-3 py-2 border border-white/15 bg-[#12161E] flex items-center gap-3 min-h-[56px] text-left w-full min-w-0"
        >
          <PlayerAvatar player={card} size="xs" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-white uppercase leading-tight truncate">{card.name}</div>
            <div className="font-mono text-[11px] text-slate-300/80 truncate">
              {card.teamAbbr} · {card.editionLabel}
            </div>
          </div>
          <span className="font-mono text-sm font-bold text-orange-400 tabular-nums shrink-0">{card.ovr}</span>
        </button>
      );
    }
    if (roundIdx === view.currentRound && lockedThisRound.has(side)) {
      return (
        <div className="rounded-lg px-3 py-2 border border-dashed border-amber-500/60 bg-amber-500/[0.06] flex items-center justify-center min-h-[56px]">
          <span className="font-mono text-xs font-semibold text-amber-400">{variant === 'sniper' ? 'Pick Locked' : 'Mystery Card Locked'}</span>
        </div>
      );
    }
    return (
      <div className="rounded-lg px-3 py-2 border border-white/10 bg-[#11141A]/60 flex items-center justify-center min-h-[56px]">
        <span className="text-xs text-slate-600">—</span>
      </div>
    );
  };

  return (
    <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-12 space-y-5" data-testid="darkroom-draft">
      {/* Round stepper */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Darkroom rounds" className="flex items-center gap-2 overflow-x-auto pb-1 flex-1 min-w-0">
          {DARKROOM_ROUNDS.map((r, idx) => {
            const active = idx === view.currentRound;
            const done = idx < view.currentRound;
            return (
              <div
                key={idx}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold tracking-wide whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-orange-500 border-orange-400 text-slate-950'
                    : done
                      ? 'bg-[#1A2029] border-amber-500/60 text-amber-400'
                      : 'bg-[#1A2029]/70 border-white/10 text-slate-500'
                }`}
              >
                <span className="font-mono text-[10px] opacity-70">{idx + 1}</span>
                <span>{r.short}</span>
              </div>
            );
          })}
        </nav>
        {isPracticeMode && onAutoDraftRemaining && (
          <button
            type="button"
            onClick={onAutoDraftRemaining}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A2029] hover:bg-[#222936] border border-white/10 text-xs font-semibold text-slate-200 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-orange-400" />
            Auto-Draft Remaining
          </button>
        )}
      </div>

      {/* Round title + status / buttons */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          {variant === 'rookie' && (
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-400 mb-1" data-testid="rookie-mayhem-tag">
              Rookie Mayhem · rookie stats, prime cards
            </div>
          )}
          {variant === 'sniper' && (
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-400 mb-1" data-testid="sniper-tag">
              Season Sniper · name and season only
            </div>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white uppercase leading-none">
            {pack.label}
          </h1>
          <p className="text-xs text-slate-400 mt-1.5">
            {sideName(first)} picks first this round · {sideName(second)} picks second
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">{actions}</div>
      </div>

      {/* The five cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5" data-testid="darkroom-pack">
        {pack.cards.map((card) => (
          <MysteryCard
            key={`${view.currentRound}-${card.letter}`}
            card={card}
            variant={variant}
            rookieSeason={card.revealed && card.cardId && rookieSeasonFor ? rookieSeasonFor(card.cardId) : null}
            shortSlot={pack.slot === 'ANY' ? null : pack.short}
            canPick={isMyTurn}
            mySide={mySide}
            sideName={sideName}
            stageAll={stage === 'all'}
            playersMap={playersMap}
            onPick={onPickLetter}
            onInspect={onInspectPlayer}
          />
        ))}
      </div>

      {/* On phones the buttons repeat under the cards, so nobody has to scroll back up. */}
      <div className="flex flex-wrap justify-center items-center gap-3 lg:hidden">{actions}</div>

      {/* Rosters, round by round — scroll down to see them */}
      <section className="bg-[#141820]/95 border border-white/10 rounded-xl p-4 sm:p-6" data-testid="darkroom-rosters">
        <div className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[80px_minmax(0,1fr)_minmax(0,1fr)] gap-3 items-center mb-3">
          <div />
          {sideOrder.map((side) => (
            <div
              key={side}
              className={`text-base sm:text-lg font-extrabold uppercase tracking-wide text-center py-2.5 rounded-lg truncate px-3 ${
                side === mySide ? 'bg-orange-500 text-slate-950' : 'bg-[#222936] border border-white/15 text-white'
              }`}
            >
              {side === 'A' ? teamAName : teamBName}
            </div>
          ))}
        </div>
        <div className="space-y-2.5">
          {DARKROOM_ROUNDS.map((r, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[80px_minmax(0,1fr)_minmax(0,1fr)] gap-3 items-center"
            >
              <div className="text-xs sm:text-sm font-extrabold tracking-wide text-amber-400 text-center whitespace-nowrap">
                {r.short}
              </div>
              {sideOrder.map((side) => (
                <div key={side} className="min-w-0">
                  {rosterCell(side === 'A' ? teamARoster : teamBRoster, side, idx)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
