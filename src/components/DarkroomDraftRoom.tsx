import { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Info, Lock, Zap } from 'lucide-react';
import { PlayerCard } from '../types/game';
import { formatPlayerPositions } from '../data/positions';
import {
  DARKROOM_TOTAL_ROUNDS,
  DarkroomCardView,
  DarkroomPackView,
  DarkroomStatKey,
  DarkroomView,
  ROLE_LABELS,
  THEME_LABELS,
} from '../engine/darkroom';
import { PlayerAvatar } from './PlayerAvatar';

interface DarkroomDraftRoomProps {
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
  onAutoDraftRemaining?: () => void;
  onInspectPlayer: (player: PlayerCard) => void;
}

const STAT_ROWS: { key: DarkroomStatKey; label: string; title: string }[] = [
  { key: 'ppg', label: 'PPG', title: 'Points per game' },
  { key: 'rpg', label: 'RPG', title: 'Rebounds per game' },
  { key: 'apg', label: 'APG', title: 'Assists per game' },
  { key: 'spg', label: 'SPG', title: 'Steals per game' },
  { key: 'bpg', label: 'BPG', title: 'Blocks per game' },
  { key: 'tsPct', label: 'TS%', title: 'True shooting percentage' },
  { key: 'threePct', label: '3P%', title: 'Three-point percentage' },
  { key: 'gp', label: 'GP', title: 'Games played' },
  { key: 'age', label: 'AGE', title: 'Age that season' },
  { key: 'record', label: 'TEAM', title: "Team's win-loss record" },
];

const ROLE_STYLES: Record<string, string> = {
  bait: 'bg-rose-500/15 border-rose-400/50 text-rose-300',
  sleeper: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300',
  double: 'bg-violet-500/15 border-violet-400/50 text-violet-300',
  twin: 'bg-sky-500/15 border-sky-400/50 text-sky-300',
  mirage: 'bg-amber-500/15 border-amber-400/50 text-amber-300',
  blind: 'bg-slate-500/15 border-slate-400/50 text-slate-300',
  honest: 'bg-slate-500/10 border-white/15 text-slate-400',
};

function formatStat(key: DarkroomStatKey, v: number | string | null | undefined): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v;
  if (key === 'tsPct' || key === 'threePct') return `${v.toFixed(1)}%`;
  if (key === 'gp' || key === 'age') return String(Math.round(v));
  return v.toFixed(1);
}

function StatGrid({ card, revealed }: { card: DarkroomCardView; revealed: boolean }) {
  return (
    <div className="grid grid-cols-5 gap-1 text-center">
      {STAT_ROWS.map(({ key, label, title }) => {
        const covered = card.hidden.includes(key);
        if (covered && !revealed) {
          return (
            <div
              key={key}
              title={`${title} — covered by the dealer`}
              className="rounded-md py-1 bg-[repeating-linear-gradient(135deg,#1C2536_0_4px,#0B0F17_4px_8px)] border border-white/5"
            >
              <div className="text-[9px] text-slate-500">{label}</div>
              <div className="flex justify-center py-0.5">
                <Lock className="w-3 h-3 text-slate-500" aria-label="covered" />
              </div>
            </div>
          );
        }
        const value = card.line[key];
        return (
          <div
            key={key}
            title={value === null ? `${title} — not tracked that season` : title}
            className={`rounded-md py-1 border ${
              covered ? 'bg-amber-500/10 border-amber-400/40' : 'bg-[#0B0F17] border-transparent'
            }`}
          >
            <div className={`text-[9px] ${covered ? 'text-amber-300' : 'text-slate-400'}`}>{label}</div>
            <div className="font-mono text-[11px] font-bold text-white tabular-nums leading-tight">
              {formatStat(key, value)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DarkCard({
  card,
  playersMap,
  canPick,
  sideName,
  onPick,
  onInspect,
  compact = false,
}: {
  card: DarkroomCardView;
  playersMap: Record<string, PlayerCard>;
  canPick: boolean;
  sideName: (s: 'A' | 'B') => string;
  onPick: (letter: string) => void;
  onInspect: (p: PlayerCard) => void;
  compact?: boolean;
}) {
  const player = card.cardId ? playersMap[card.cardId] : null;
  const flipped = Boolean(player);
  return (
    <motion.div
      key={flipped ? `up-${card.cardId}` : `down-${card.letter}`}
      initial={{ rotateY: flipped ? 90 : 0, opacity: flipped ? 0.4 : 1 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      data-testid={`darkroom-card-${card.letter}`}
      className={`rounded-xl border p-3 flex flex-col gap-2.5 ${
        flipped
          ? card.pickedBy
            ? 'bg-[#131A26] border-orange-500/50'
            : 'bg-[#131A26] border-white/10'
          : 'bg-gradient-to-b from-[#161B26] to-[#0B0F17] border-white/10'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        {flipped && player ? (
          <button
            type="button"
            onClick={() => onInspect(player)}
            className="flex items-center gap-2 min-w-0 text-left"
            aria-label={`Inspect ${player.name}`}
          >
            <PlayerAvatar player={player} size={compact ? 'xs' : 'sm'} />
            <div className="min-w-0">
              <div className={`font-semibold text-white ${compact ? "text-xs leading-tight [overflow-wrap:anywhere]" : "text-sm truncate"}`}>
                {player.name}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {formatPlayerPositions(player)} · {player.editionLabel} · {player.teamAbbr}
              </div>
            </div>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-display text-3xl font-bold text-slate-200 leading-none">{card.letter}</span>
            <span className="px-2 py-0.5 rounded-md border border-white/10 text-[11px] font-semibold text-slate-300">
              {card.shownPos ?? '?'}
            </span>
          </div>
        )}
        {flipped && player ? (
          <div className="text-right shrink-0">
            <div className="font-mono text-xl font-bold text-orange-400 tabular-nums leading-none">{player.ovr}</div>
            <div className="text-[10px] text-slate-400">OVR</div>
          </div>
        ) : (
          <EyeOff className="w-4 h-4 text-slate-600 shrink-0 mt-1" aria-hidden="true" />
        )}
      </div>

      {!compact && <StatGrid card={card} revealed={flipped} />}

      {flipped ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {card.role && (
            <span className={`px-2 py-0.5 rounded-md border font-semibold ${ROLE_STYLES[card.role]}`}>
              {ROLE_LABELS[card.role]}
            </span>
          )}
          {card.pickedBy ? (
            <span className="text-orange-300 font-semibold">Taken by {sideName(card.pickedBy)}</span>
          ) : (
            <span className="text-slate-500">Left on the table</span>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={!canPick}
          onClick={() => onPick(card.letter)}
          className="min-h-[40px] py-2 px-3 bg-orange-600 hover:bg-orange-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors"
        >
          {canPick ? `Take card ${card.letter}` : 'Face down'}
        </button>
      )}
    </motion.div>
  );
}

export function DarkroomDraftRoom({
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
  onAutoDraftRemaining,
  onInspectPlayer,
}: DarkroomDraftRoomProps) {
  const [activeTabMobile, setActiveTabMobile] = useState<'CARDS' | 'ROSTERS'>('CARDS');
  const currentTurn = draftOrder[pickIndex] ?? null;
  const isMyTurn = currentTurn === mySide;
  const sideName = (s: 'A' | 'B') => (s === 'A' ? teamAName : teamBName);
  const roundNum = Math.min(Math.floor(pickIndex / 2) + 1, DARKROOM_TOTAL_ROUNDS);
  const currentPack: DarkroomPackView | undefined = view?.packs[view.currentRound];
  const lastPack: DarkroomPackView | undefined =
    view && view.currentRound > 0 ? view.packs[view.currentRound - 1] : undefined;
  const firstInRound = pickIndex % 2 === 0;

  return (
    <main className="max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12 space-y-5" data-testid="darkroom-draft">
      <section className="bg-[#131A26] border border-white/10 rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-violet-300 flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> Darkroom
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-orange-400 font-bold">
              Pick {Math.min(pickIndex + 1, 26)} of 26
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Round {roundNum} of {DARKROOM_TOTAL_ROUNDS}: {currentPack?.label ?? '—'}
            </span>
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white mt-0.5">
            {currentTurn === null
              ? 'Draft complete — developing the rosters'
              : isMyTurn
                ? `Your pick (${sideName(mySide)})${firstInRound ? '' : ' — one card is gone'}`
                : `Waiting for ${sideName(currentTurn)}...`}
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Every card is a real NBA season. Names, teams and ratings stay dark until a card is taken; some
            numbers are covered by the dealer, and the dealer is not on your side.
          </p>
        </div>
        {isPracticeMode && onAutoDraftRemaining && currentTurn !== null && (
          <button
            type="button"
            onClick={onAutoDraftRemaining}
            className="min-h-[44px] px-4 py-2 bg-[#1C2536] hover:bg-[#253147] border border-white/10 text-xs font-semibold text-white rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-orange-400" />
            <span>Auto-Draft Remaining</span>
          </button>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 lg:hidden">
        {(['CARDS', 'ROSTERS'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTabMobile(tab)}
            className={`min-h-[44px] py-2 text-xs font-semibold rounded-lg border transition-colors ${
              activeTabMobile === tab
                ? 'bg-orange-600 border-orange-500 text-white'
                : 'bg-[#131A26] border-white/10 text-slate-300'
            }`}
          >
            {tab === 'CARDS' ? 'Cards' : `Rosters (${teamARoster.length}/13 · ${teamBRoster.length}/13)`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className={`lg:col-span-8 space-y-5 ${activeTabMobile === 'CARDS' ? 'block' : 'hidden lg:block'}`}>
          {currentPack && currentTurn !== null ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3" data-testid="darkroom-pack">
              {currentPack.cards.map((card) => (
                <DarkCard
                  key={card.letter}
                  card={card}
                  playersMap={playersMap}
                  canPick={isMyTurn && card.pickedBy === null}
                  sideName={sideName}
                  onPick={onPickLetter}
                  onInspect={onInspectPlayer}
                />
              ))}
            </div>
          ) : (
            <div className="bg-[#131A26] border border-white/10 rounded-xl p-6 text-sm text-slate-300">
              {view ? 'All cards are developed.' : 'Shuffling the deck…'}
            </div>
          )}

          {lastPack && (
            <div className="space-y-2" data-testid="darkroom-last-round">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Round {lastPack.round + 1} developed: {lastPack.label}
                </h2>
                {lastPack.theme && (
                  <span className="text-[11px] text-slate-400">Dealer's game: {THEME_LABELS[lastPack.theme]}</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
                {lastPack.cards.map((card) => (
                  <DarkCard
                    key={`last-${card.letter}`}
                    card={card}
                    playersMap={playersMap}
                    canPick={false}
                    sideName={sideName}
                    onPick={onPickLetter}
                    onInspect={onInspectPlayer}
                    compact
                  />
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Rounds 1–10 deal Guards, Wings, Forwards and Bigs twice — any player who can play the slot can show up.
            Rounds 11–13 are wildcards with no position printed. A dash means the stat wasn't tracked that season.
          </p>
        </section>

        <aside
          className={`lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 ${
            activeTabMobile === 'ROSTERS' ? 'grid' : 'hidden lg:grid'
          }`}
        >
          {[
            { side: 'A' as const, ids: teamARoster },
            { side: 'B' as const, ids: teamBRoster },
          ].map((team) => (
            <div
              key={team.side}
              className={`bg-[#131A26] border rounded-xl p-4 space-y-3 ${
                currentTurn === team.side ? 'border-orange-500/70' : 'border-white/10'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-bold text-white">{sideName(team.side)}</span>
                  {team.side === mySide && <span className="text-[11px] font-semibold text-orange-400">You</span>}
                </div>
                <span className="font-mono text-xs text-slate-300 tabular-nums">{team.ids.length} / 13</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 max-h-[290px] overflow-y-auto pr-1">
                {Array.from({ length: 13 }).map((_, idx) => {
                  const card = team.ids[idx] ? playersMap[team.ids[idx]] : null;
                  if (!card) {
                    return (
                      <div
                        key={`empty-${team.side}-${idx}`}
                        className="h-11 px-3 rounded-lg border border-dashed border-white/10 bg-[#0B0F17]/50 flex items-center justify-between text-xs text-slate-500"
                      >
                        <span>Round {idx + 1}</span>
                        <span>Dark</span>
                      </div>
                    );
                  }
                  return (
                    <button
                      type="button"
                      key={card.id}
                      onClick={() => onInspectPlayer(card)}
                      className="h-11 px-2.5 rounded-lg bg-[#0B0F17] border border-white/10 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar player={card} size="xs" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{card.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {formatPlayerPositions(card)} · {card.editionLabel}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-orange-400 tabular-nums shrink-0">
                        {card.ovr}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>
      </div>
    </main>
  );
}
