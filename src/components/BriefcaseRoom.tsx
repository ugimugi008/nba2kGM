import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeftRight, Briefcase, Check, Lock, Play } from 'lucide-react';
import type { PlayerCard } from '../types/game';
import {
  BRIEFCASE_DUELS,
  BRIEFCASE_ROUNDS,
  BRIEFCASE_TEAM_SIZE,
  briefcaseActor,
  type BriefcaseAction,
  type BriefcaseView,
  type Side,
} from '../engine/briefcase';
import { PlayerAvatar } from './PlayerAvatar';
import { ReadyChips } from './ReadyChips';
import { fitNotes } from './BlacktopAuctionRoom';

interface BriefcaseRoomProps {
  view: BriefcaseView;
  playersMap: Record<string, PlayerCard>;
  mySide: Side;
  myName: string;
  opponentName: string;
  onAction: (action: BriefcaseAction) => void;
  /** Teams are set: go to the game (solo) or say you're ready (party). */
  onStart: () => void;
  ready?: { me: boolean; opponent: boolean } | null;
  onInspectPlayer: (player: PlayerCard) => void;
}

const FLASH_MS = 2200;
const ovrTone = (o: number) => (o >= 90 ? 'text-amber-300' : o >= 85 ? 'text-emerald-300' : o >= 80 ? 'text-sky-300' : o >= 75 ? 'text-slate-200' : 'text-red-300');
const FELT =
  'bg-[#1746c4] bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,0.10),transparent_45%),radial-gradient(circle_at_80%_90%,rgba(0,0,0,0.25),transparent_50%)]';

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="hidden md:inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded border border-current/30 bg-black/20 text-[10px] font-mono font-semibold opacity-70">
      {children}
    </kbd>
  );
}

/** A big silver case with a dark screen: shows the hint, or the player once it's open. */
function BigCase({
  caseNo,
  hint,
  card,
  glow,
  label,
  onInspect,
}: {
  caseNo: number;
  hint: string | null;
  card: PlayerCard | null;
  glow?: 'mine' | 'theirs' | null;
  label?: string;
  onInspect?: (c: PlayerCard) => void;
}) {
  return (
    <div className="flex flex-col items-center w-full max-w-[360px]" data-testid={`big-case-${caseNo}`}>
      <span className="mb-1.5 px-2 md:px-2.5 py-0.5 rounded bg-yellow-400 text-[#10306f] text-[10px] md:text-[11px] font-black tracking-wide text-center">
        {label ?? `CASE ${caseNo}`}
      </span>
      <div className="w-14 md:w-24 h-4 md:h-6 rounded-t-xl border-[4px] md:border-[5px] border-b-0 border-slate-300 bg-transparent" />
      <div
        className={`w-full rounded-2xl p-2 md:p-3 bg-gradient-to-b from-slate-100 via-slate-200 to-slate-400 shadow-[0_10px_30px_rgba(0,0,0,0.35)] ${
          glow === 'mine' ? 'ring-4 ring-emerald-300/80 shadow-[0_0_40px_rgba(110,231,183,0.55)]' : glow === 'theirs' ? 'ring-2 ring-white/70' : ''
        }`}
      >
        <div className="relative h-40 md:h-52 rounded-xl bg-[#14181f] border-2 border-slate-500/60 overflow-hidden flex items-center justify-center p-2 md:p-4 text-center">
          <AnimatePresence mode="wait">
            {card ? (
              <motion.button
                key={`card-${card.id}`}
                type="button"
                onClick={() => onInspect?.(card)}
                initial={{ rotateX: 90, opacity: 0 }}
                animate={{ rotateX: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 160, damping: 18 }}
                className="flex flex-col items-center gap-2"
                data-testid="case-player"
              >
                <PlayerAvatar player={card} size="lg" />
                <span className="text-white font-bold text-sm md:text-lg leading-tight">{card.name}</span>
                <span className="text-[10px] md:text-xs text-slate-400">
                  {card.pos} · {card.editionLabel} · {card.teamAbbr}
                </span>
                <span className={`font-display text-2xl md:text-3xl font-black ${ovrTone(card.ovr)}`}>{card.ovr}</span>
              </motion.button>
            ) : hint ? (
              <motion.p
                key={`hint-${hint}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                data-testid="case-hint"
                className="text-white font-bold text-sm sm:text-lg md:text-2xl leading-snug"
              >
                {hint}
              </motion.p>
            ) : (
              <motion.span key="closed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-slate-500 font-display text-5xl font-black">
                ?
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="flex justify-between px-6 pt-1.5">
          <span className="w-8 h-1.5 rounded bg-slate-500/60" />
          <span className="w-8 h-1.5 rounded bg-slate-500/60" />
        </div>
      </div>
    </div>
  );
}

/** A small case in the grid: its number, or the player once it's open. */
function SmallCase({
  caseNo,
  card,
  state,
  onClick,
  disabled,
}: {
  caseNo: number;
  card: PlayerCard | null;
  state: 'closed' | 'held' | 'challenger' | 'open';
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      data-testid={`case-${caseNo}`}
      data-state={state}
      disabled={disabled}
      onClick={onClick}
      layout
      initial={{ opacity: 0, y: 14, scale: 0.9 }}
      animate={{ opacity: state === 'open' ? 0.85 : 1, y: 0, scale: 1 }}
      whileHover={disabled ? undefined : { y: -4, scale: 1.04 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: (caseNo - 1) * 0.03 }}
      className="flex flex-col items-center disabled:cursor-default"
    >
      <span className={`w-12 h-3.5 rounded-t-lg border-[4px] border-b-0 ${state === 'held' ? 'border-emerald-300' : 'border-slate-300'}`} />
      <span
        className={`w-full aspect-[4/3] rounded-xl flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.3)] ${
          state === 'open'
            ? 'bg-[#14181f] border-2 border-slate-500'
            : state === 'held'
              ? 'bg-gradient-to-b from-emerald-50 to-emerald-200 ring-4 ring-emerald-300'
              : state === 'challenger'
                ? 'bg-gradient-to-b from-white to-slate-200 ring-4 ring-yellow-300'
                : 'bg-gradient-to-b from-slate-50 via-slate-100 to-slate-300'
        }`}
      >
        {state === 'open' && card ? (
          <span className="flex flex-col items-center gap-0.5 px-1">
            <span className="text-[10px] md:text-xs font-semibold text-white leading-tight text-center line-clamp-2">{card.name}</span>
            <span className={`font-mono text-sm font-bold ${ovrTone(card.ovr)}`}>{card.ovr}</span>
          </span>
        ) : (
          <span className="font-display text-3xl md:text-4xl font-black text-slate-900">{caseNo}</span>
        )}
      </span>
    </motion.button>
  );
}

export function BriefcaseRoom({ view, playersMap, mySide, myName, opponentName, onAction, onStart, ready = null, onInspectPlayer }: BriefcaseRoomProps) {
  const nameOf = (s: Side) => (s === mySide ? myName : opponentName);
  const card = (id: string | null) => (id ? playersMap[id] ?? null : null);
  const actor = briefcaseActor(view);
  const owner = view.owner;
  const ownerIsMe = owner === mySide;

  // A case just given up opens big for a moment before play goes on.
  const [flash, setFlash] = useState<{ index: number; key: number } | null>(null);
  const seenOpened = useRef(view.opened.length);
  const seenRound = useRef(view.round);
  useEffect(() => {
    if (seenRound.current !== view.round) {
      seenRound.current = view.round;
      seenOpened.current = view.opened.length;
      setFlash(null);
      return;
    }
    if (view.opened.length > seenOpened.current && view.phase !== 'won') {
      setFlash({ index: view.opened[view.opened.length - 1], key: Date.now() });
    }
    seenOpened.current = view.opened.length;
  }, [view.opened, view.phase, view.round]);
  // Its own timer, so a fresh copy of the room arriving mid-flash can't cancel it and leave the case stuck open.
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), FLASH_MS);
    return () => window.clearTimeout(t);
  }, [flash]);

  const myMove = actor === mySide && !flash;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (view.phase === 'won' && (k === 'enter' || k === ' ') && !flash) {
        e.preventDefault();
        onAction({ kind: 'next' });
      } else if (view.phase === 'done' && (k === 'enter' || k === ' ') && !ready?.me) {
        e.preventDefault();
        onStart();
      } else if (myMove && view.phase === 'decide') {
        if (k === 'k') onAction({ kind: 'keep' });
        if (k === 's') onAction({ kind: 'switch' });
      } else if (myMove && (view.phase === 'pick' || view.phase === 'challenge') && /^[1-9]$/.test(k)) {
        const i = Number(k) - 1;
        if (i !== view.held && !view.opened.includes(i)) onAction({ kind: 'pick', index: i });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, myMove, flash, onAction, onStart, ready]);

  const rosterBar = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {([mySide, mySide === 'A' ? 'B' : 'A'] as Side[]).map((s) => {
        const ids = view.rosters[s];
        const mine = s === mySide;
        return (
          <div
            key={s}
            data-testid={`briefcase-roster-${mine ? 'me' : 'opponent'}`}
            className={`rounded-xl p-2.5 bg-[#0f2f86]/80 border ${owner === s && view.phase !== 'done' ? 'border-yellow-300/70' : 'border-white/15'}`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-black tracking-wide text-white uppercase">{nameOf(s)}</span>
              <span className="text-[10px] text-blue-200">
                {ids.length}/{BRIEFCASE_TEAM_SIZE}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: BRIEFCASE_TEAM_SIZE }, (_, i) => {
                const c = card(ids[i] ?? null);
                return c ? (
                  <motion.button
                    key={c.id}
                    type="button"
                    onClick={() => onInspectPlayer(c)}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                    className="rounded-lg bg-[#0b1d52] border border-white/15 p-1.5 flex flex-col items-center gap-0.5 min-w-0"
                  >
                    <PlayerAvatar player={c} size="xs" />
                    <span className="text-[10px] text-white font-semibold truncate w-full text-center">{c.name.split(' ').slice(-1)[0]}</span>
                    <span className={`text-[11px] font-mono font-bold ${ovrTone(c.ovr)}`}>{c.ovr}</span>
                  </motion.button>
                ) : (
                  <div key={`e${i}`} className="rounded-lg border border-white/15 bg-white/5 h-[74px] flex items-start p-1.5 text-[10px] text-blue-200/70">
                    {i + 1}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  // ---------------------------------------------------------------------------------------------
  // Teams are set
  if (view.phase === 'done') {
    const teamCards = (s: Side) => view.rosters[s].map((id) => playersMap[id]).filter((c): c is PlayerCard => Boolean(c));
    const avg = (cs: PlayerCard[]) => (cs.length ? Math.round(cs.reduce((t, c) => t + c.ovr, 0) / cs.length) : 0);
    return (
      <div data-testid="briefcase-room" className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div data-testid="briefcase-done" className="text-center space-y-1">
          <div className="text-xs uppercase tracking-[0.25em] text-slate-400">All cases opened</div>
          <motion.div initial={{ scale: 1.5, opacity: 0, filter: 'blur(8px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} className="font-display text-4xl font-black text-yellow-300">
            Teams are set
          </motion.div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([mySide, mySide === 'A' ? 'B' : 'A'] as Side[]).map((s, col) => {
            const cs = teamCards(s);
            const mine = s === mySide;
            const lots = view.history.filter((h) => h.owner === s);
            return (
              <motion.div
                key={s}
                initial={{ opacity: 0, x: mine ? -30 : 30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + col * 0.15 }}
                className={`bg-[#131A26] border rounded-2xl p-4 space-y-3 ${mine ? 'border-orange-500/40' : 'border-sky-500/40'}`}
              >
                <div className="flex items-baseline justify-between">
                  <span className={`font-display text-xl font-bold ${mine ? 'text-orange-300' : 'text-sky-300'}`}>{nameOf(s)}</span>
                  <span className="text-xs text-slate-400 font-mono">Avg {avg(cs)}</span>
                </div>
                {cs.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onInspectPlayer(c)}
                    className="w-full flex items-center gap-2 p-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-left hover:border-white/25"
                  >
                    <PlayerAvatar player={c} size="xs" />
                    <span className="flex-1 min-w-0 text-xs font-semibold text-white truncate">{c.name}</span>
                    <span className="text-[10px] text-slate-500">
                      Case {lots[i]?.caseNo} · {lots[i]?.switches ? `${lots[i].switches} switch${lots[i].switches === 1 ? '' : 'es'}` : 'kept'}
                    </span>
                    <span className={`font-mono text-sm font-bold w-7 text-right ${ovrTone(c.ovr)}`}>{c.ovr}</span>
                  </button>
                ))}
                <div className="flex flex-wrap gap-1.5">
                  {fitNotes(cs).map((n) => (
                    <span
                      key={n.label}
                      className={`px-2 py-0.5 rounded-full text-[11px] border ${
                        n.good ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10' : 'border-amber-500/40 text-amber-300 bg-amber-500/10'
                      }`}
                    >
                      {n.label}
                    </span>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
        <div className="flex flex-col items-center gap-3">
          {ready && (
            <ReadyChips
              testId="briefcase-ready"
              waitingText="Looking"
              players={[
                { name: myName, ready: ready.me, isYou: true },
                { name: opponentName, ready: ready.opponent },
              ]}
            />
          )}
          <motion.button
            type="button"
            data-testid="briefcase-start"
            disabled={Boolean(ready?.me)}
            onClick={onStart}
            whileTap={{ scale: 0.97 }}
            className="min-h-[56px] px-8 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-emerald-700 text-white text-base font-bold flex items-center gap-2"
          >
            {ready?.me ? (
              <>
                <Check className="w-5 h-5" /> Ready: waiting for {opponentName}
              </>
            ) : (
              <>
                <Play className="w-5 h-5" /> {ready ? 'Ready: go to the blacktop' : 'Go to the blacktop'} <Kbd>Enter</Kbd>
              </>
            )}
          </motion.button>
          <p className="text-[11px] text-slate-500">Streetball: first to 50 by 1s and 2s, win by 2, loser&apos;s ball.</p>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------------------------
  const held = view.held;
  const challenger = view.challenger;
  const heldCase = held != null ? view.cases[held] : null;
  const challengerCase = challenger != null ? view.cases[challenger] : null;
  const flashCase = flash ? view.cases[flash.index] : null;
  const prompt = (() => {
    if (flash && flashCase) return `Case ${flashCase.caseNo} is open.`;
    const who = ownerIsMe ? 'You' : nameOf(owner!);
    if (view.phase === 'pick') return ownerIsMe ? 'Pick your case.' : `${who} is picking a case…`;
    if (view.phase === 'challenge')
      return ownerIsMe
        ? `Pick a case to challenge yours (${view.duels + 1} of ${BRIEFCASE_DUELS}).`
        : `${who} is picking a challenger (${view.duels + 1} of ${BRIEFCASE_DUELS})…`;
    if (view.phase === 'decide') return ownerIsMe ? 'Keep your case, or switch?' : `${who} is deciding: keep or switch…`;
    if (view.phase === 'won') return `${ownerIsMe ? 'Your' : `${nameOf(owner!)}'s`} case opens.`;
    return '';
  })();

  const grid = (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 md:gap-4" data-testid="case-grid">
      {view.cases.map((c, i) => {
        const state: 'closed' | 'held' | 'challenger' | 'open' =
          view.opened.includes(i) || view.phase === 'won' ? 'open' : i === held ? 'held' : i === challenger ? 'challenger' : 'closed';
        const clickable = myMove && (view.phase === 'pick' || view.phase === 'challenge') && state === 'closed';
        return (
          <SmallCase
            key={`${view.round}-${i}`}
            caseNo={c.caseNo}
            card={card(c.cardId)}
            state={state}
            disabled={!clickable}
            onClick={() => onAction({ kind: 'pick', index: i })}
          />
        );
      })}
    </div>
  );

  return (
    <div data-testid="briefcase-room" className="max-w-6xl mx-auto px-4 py-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-yellow-300 text-xs font-semibold uppercase tracking-wide">
            <Briefcase className="w-4 h-4" /> Briefcase
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Round {Math.min(view.round + 1, BRIEFCASE_ROUNDS)} <span className="text-slate-500">of {BRIEFCASE_ROUNDS}</span> ·{' '}
            <span className={ownerIsMe ? 'text-orange-300' : 'text-sky-300'}>{ownerIsMe ? 'Your case' : `${nameOf(owner!)}'s case`}</span>
          </h1>
        </div>
        <div className="flex items-center gap-1.5" aria-label={`Duel ${view.duels} of ${BRIEFCASE_DUELS}`}>
          {Array.from({ length: BRIEFCASE_DUELS }, (_, i) => (
            <span key={i} className={`w-7 h-2 rounded-full ${i < view.duels ? 'bg-yellow-300' : 'bg-white/15'}`} />
          ))}
          <span className="ml-2 text-[11px] text-slate-400">
            {view.switches} switch{view.switches === 1 ? '' : 'es'}
          </span>
        </div>
      </div>

      <div className={`relative rounded-2xl border-4 border-[#4f7df0]/60 p-4 md:p-6 space-y-5 ${FELT}`}>
        <p data-testid="briefcase-prompt" className="text-center text-white font-semibold">
          {prompt}
        </p>

        <AnimatePresence mode="wait">
          {flash && flashCase ? (
            <motion.div
              key={`flash-${flash.key}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-3 py-2"
              data-testid="briefcase-flash"
            >
              <BigCase caseNo={flashCase.caseNo} hint={flashCase.hint} card={card(flashCase.cardId)} onInspect={onInspectPlayer} label={`CASE ${flashCase.caseNo} · GIVEN UP`} />
            </motion.div>
          ) : view.phase === 'won' && heldCase ? (
            <motion.div key="won" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
              <div className="flex flex-col items-center gap-2">
                <div className="relative w-full max-w-[360px] flex justify-center">
                <BigCase caseNo={heldCase.caseNo} hint={heldCase.hint} card={card(heldCase.cardId)} glow="mine" onInspect={onInspectPlayer} />
                <motion.div
                  initial={{ scale: 2.2, rotate: 4, opacity: 0 }}
                  animate={{ scale: 1, rotate: 12, opacity: 1 }}
                  transition={{ delay: 0.5, type: 'spring', stiffness: 380, damping: 15 }}
                  className={`absolute -right-6 top-10 px-3 py-0.5 border-4 rounded-lg font-display text-2xl font-black bg-[#0b1d52]/80 ${ownerIsMe ? 'border-orange-400 text-orange-300' : 'border-sky-400 text-sky-300'}`}
                  data-testid="briefcase-won"
                >
                  {ownerIsMe ? 'YOURS' : nameOf(owner!).toUpperCase()}
                </motion.div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-center text-xs text-blue-100">What was in the other cases</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {view.cases.map((c, i) =>
                    i === held ? null : (
                      <motion.button
                        key={i}
                        type="button"
                        onClick={() => card(c.cardId) && onInspectPlayer(card(c.cardId)!)}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.8 + i * 0.04 }}
                        className="rounded-lg bg-[#0b1d52]/90 border border-white/15 p-2 text-left"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-yellow-300">CASE {c.caseNo}</span>
                          <span className={`font-mono text-sm font-bold ${ovrTone(card(c.cardId)?.ovr ?? 0)}`}>{card(c.cardId)?.ovr}</span>
                        </div>
                        <div className="text-xs font-semibold text-white truncate">{card(c.cardId)?.name}</div>
                        <div className="text-[10px] text-blue-200 line-clamp-2">{c.hint}</div>
                      </motion.button>
                    )
                  )}
                </div>
              </div>
              <div className="flex justify-center">
                <motion.button
                  type="button"
                  data-testid="briefcase-next"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onAction({ kind: 'next' })}
                  className="min-h-[52px] px-8 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#10306f] font-black flex items-center gap-2"
                >
                  {view.round + 1 >= BRIEFCASE_ROUNDS ? 'See the teams' : 'Next round'} <Kbd>Enter</Kbd>
                </motion.button>
              </div>
            </motion.div>
          ) : view.phase === 'pick' ? (
            <motion.div key={`pick-${view.round}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-3xl mx-auto">
              {grid}
            </motion.div>
          ) : (
            <motion.div key={`duel-${view.round}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
              <div
                className={
                  challengerCase
                    ? 'grid grid-cols-2 gap-3 md:flex md:flex-row md:items-start md:justify-center md:gap-6'
                    : 'flex flex-col md:flex-row items-center md:items-start justify-center gap-6'
                }
              >
                {heldCase && <BigCase caseNo={heldCase.caseNo} hint={heldCase.hint} card={null} glow="mine" label={`CASE ${heldCase.caseNo} · ${ownerIsMe ? 'YOURS' : nameOf(owner!).toUpperCase()}`} />}
                {challengerCase ? (
                  <BigCase caseNo={challengerCase.caseNo} hint={challengerCase.hint} card={null} glow="theirs" />
                ) : (
                  <div className="w-full max-w-[420px]">{grid}</div>
                )}
              </div>
              {view.phase === 'decide' && (
                <div className="flex flex-wrap justify-center gap-3" data-testid="briefcase-decide">
                  {ownerIsMe ? (
                    <>
                      <motion.button
                        type="button"
                        data-testid="briefcase-keep"
                        disabled={!myMove}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onAction({ kind: 'keep' })}
                        className="min-h-[52px] px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06281b] font-black flex items-center gap-2 disabled:opacity-40"
                      >
                        <Lock className="w-5 h-5" /> Keep case {heldCase?.caseNo} <Kbd>K</Kbd>
                      </motion.button>
                      <motion.button
                        type="button"
                        data-testid="briefcase-switch"
                        disabled={!myMove}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onAction({ kind: 'switch' })}
                        className="min-h-[52px] px-6 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#10306f] font-black flex items-center gap-2 disabled:opacity-40"
                      >
                        <ArrowLeftRight className="w-5 h-5" /> Switch to case {challengerCase?.caseNo} <Kbd>S</Kbd>
                      </motion.button>
                    </>
                  ) : (
                    <span className="text-sm text-blue-100">Waiting for {nameOf(owner!)}…</span>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {rosterBar}
      </div>
      <p className="text-center text-[11px] text-slate-500">
        Each case hides one player and shows one hint once picked. After three keep-or-switch calls, your case opens. Keys: 1–9 pick, K keep, S switch, Enter next.
      </p>
    </div>
  );
}
