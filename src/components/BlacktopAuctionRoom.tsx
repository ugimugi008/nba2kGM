import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Gavel, Hand, Keyboard, Play, RotateCcw, UserCheck, UserMinus } from 'lucide-react';
import type { PlayerCard } from '../types/game';
import {
  BLACKTOP_TEAM_SIZE,
  POOL_TYPE_TEXT,
  blacktopActor,
  openerOf,
  type BlacktopAction,
  type BlacktopLot,
  type BlacktopView,
  type Side,
} from '../engine/blacktop';
import { computeUnitFit } from '../engine/simEngine';
import { attributesOf } from '../engine/playerAttributes';
import { PlayerAvatar } from './PlayerAvatar';
import { HeightTag } from './HeightTag';
import { ReadyChips } from './ReadyChips';

interface BlacktopAuctionRoomProps {
  view: BlacktopView;
  playersMap: Record<string, PlayerCard>;
  mySide: Side;
  myName: string;
  opponentName: string;
  onAction: (action: BlacktopAction) => void;
  /** Teams are set: go to the game (solo) or say you're ready (party). */
  onStart: () => void;
  /** Party ready check after the auction (null in solo). */
  ready?: { me: boolean; opponent: boolean } | null;
  onInspectPlayer: (player: PlayerCard) => void;
}

const RATINGS: { key: 'inside' | 'shooting' | 'playmaking' | 'defense' | 'rebounding'; label: string }[] = [
  { key: 'inside', label: 'Inside' },
  { key: 'shooting', label: 'Shooting' },
  { key: 'playmaking', label: 'Playmaking' },
  { key: 'defense', label: 'Defense' },
  { key: 'rebounding', label: 'Rebounding' },
];

const SOLD_MS = 1900;

const ovrTone = (o: number) => (o >= 90 ? 'text-amber-300' : o >= 85 ? 'text-emerald-300' : o >= 80 ? 'text-sky-300' : 'text-slate-300');
const ratingTone = (v: number) => (v >= 90 ? 'text-amber-300' : v >= 80 ? 'text-emerald-300' : v >= 70 ? 'text-white' : 'text-slate-400');

/** A number that counts to its new value (money going down, for example). */
function CountingNumber({ value, prefix = '', className = '', testId }: { value: number; prefix?: string; className?: string; testId?: string }) {
  const [shown, setShown] = useState(value);
  const [drop, setDrop] = useState(false);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    setDrop(value < start);
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        from.current = value;
        window.setTimeout(() => setDrop(false), 500);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span data-testid={testId} className={`${className} transition-colors duration-500 ${drop ? 'text-red-400' : ''}`}>
      {prefix}
      {shown}
    </span>
  );
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="hidden md:inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded border border-current/30 bg-black/20 text-[10px] font-mono font-semibold opacity-70">
      {children}
    </kbd>
  );
}

function fitNotes(cards: PlayerCard[]): { label: string; good: boolean }[] {
  if (cards.length === 0) return [];
  const fit = computeUnitFit(cards.map((card) => ({ card, a: attributesOf(card).values })));
  return [
    { label: `${fit.shooters} shooter${fit.shooters === 1 ? '' : 's'}`, good: fit.shooters >= 2 },
    { label: fit.bestHandler >= 80 ? 'Has a ball handler' : fit.bestHandler >= 74 ? 'Shaky ball handling' : 'No ball handler', good: fit.bestHandler >= 80 },
    { label: fit.rimProtection >= 80 ? 'Rim protection' : fit.rimProtection >= 65 ? 'Soft at the rim' : 'No rim protection', good: fit.rimProtection >= 80 },
  ];
}

export function BlacktopAuctionRoom({
  view,
  playersMap,
  mySide,
  myName,
  opponentName,
  onAction,
  onStart,
  ready = null,
  onInspectPlayer,
}: BlacktopAuctionRoomProps) {
  const theirSide: Side = mySide === 'A' ? 'B' : 'A';
  const nameOf = useCallback((s: Side) => (s === mySide ? myName : opponentName), [mySide, myName, opponentName]);
  const card = view.currentCardId ? playersMap[view.currentCardId] : null;
  const actor = blacktopActor(view);

  // ---- SOLD moment: when a card is sold, show it for a beat before the next one ----
  const [sold, setSold] = useState<{ lots: BlacktopLot[]; key: number } | null>(null);
  const seenHistory = useRef(view.history.length);
  useEffect(() => {
    const before = seenHistory.current;
    seenHistory.current = view.history.length;
    if (view.history.length > before) {
      setSold({ lots: view.history.slice(before), key: view.history.length });
      const t = window.setTimeout(() => setSold(null), SOLD_MS);
      return () => window.clearTimeout(t);
    }
  }, [view.history]);

  const myMove = actor === mySide && !sold;
  const myMoney = view.money[mySide];
  const minBid = view.highBid + 1;
  const canRaise = view.mode === 'bidding' && myMove && myMoney >= minBid;
  const quickBids = useMemo(() => {
    if (!canRaise) return [];
    const out: { label: string; amount: number; key: string }[] = [];
    const add = (label: string, amount: number, key: string) => {
      if (amount > minBid && amount <= myMoney && !out.some((q) => q.amount === amount)) out.push({ label, amount, key });
    };
    add('+2', view.highBid + 2, '2');
    add('+5', view.highBid + 5, '5');
    add('All in', myMoney, 'A');
    return out;
  }, [canRaise, minBid, myMoney, view.highBid]);

  // ---- Keyboard (PC): Space bid, 2 / 5 / A quick raises, P pass, K keep, G give ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (view.mode === 'done') {
        if ((k === 'enter' || k === ' ') && !sold && !(ready?.me)) {
          e.preventDefault();
          onStart();
        }
        return;
      }
      if (!myMove) return;
      if (view.faceDown) {
        if (k === 'f' || k === ' ' || k === 'enter') {
          e.preventDefault();
          onAction({ kind: 'flip' });
        }
        return;
      }
      if (view.mode === 'bidding') {
        if ((k === ' ' || k === 'enter' || k === 'b') && canRaise) {
          e.preventDefault();
          onAction({ kind: 'bid', amount: minBid });
        } else if (k === 'p') {
          e.preventDefault();
          onAction({ kind: 'pass' });
        } else {
          const q = quickBids.find((x) => x.key.toLowerCase() === k);
          if (q) {
            e.preventDefault();
            onAction({ kind: 'bid', amount: q.amount });
          }
        }
      } else if (view.mode === 'decide') {
        if (k === 'k') onAction({ kind: 'decide', choice: 'keep' });
        if (k === 'g') onAction({ kind: 'decide', choice: 'give' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view.mode, view.faceDown, myMove, canRaise, minBid, quickBids, onAction, onStart, sold, ready]);

  const lotNumber = Math.min(view.index + 1, view.total);
  const opener = view.mode === 'done' ? null : openerOf(view, view.index);
  const leftInDeck = Math.max(0, view.total - view.index - (view.mode === 'done' ? 0 : 1));
  const spots = (s: Side) => BLACKTOP_TEAM_SIZE - view.rosters[s].length;
  const showReveal = view.mode === 'done' && !sold;

  // ---------------------------------------------------------------------------------------------
  const renderRoster = (side: Side) => {
    const ids = view.rosters[side];
    const lots = view.history.filter((l) => l.winner === side);
    const mine = side === mySide;
    return (
      <div
        data-testid={`blacktop-roster-${mine ? 'me' : 'opponent'}`}
        className={`bg-[#131A26] border rounded-xl p-3 space-y-2 transition-colors ${
          actor === side && view.mode !== 'done' ? (mine ? 'border-orange-500/60' : 'border-sky-500/60') : 'border-white/10'
        }`}
      >
        <div className="flex items-baseline justify-between">
          <span className={`text-sm font-bold ${mine ? 'text-orange-300' : 'text-sky-300'}`}>{nameOf(side)}</span>
          <CountingNumber
            value={view.money[side]}
            prefix="$"
            testId={`blacktop-money-${mine ? 'me' : 'opponent'}`}
            className="font-mono text-2xl font-bold text-white tabular-nums"
          />
        </div>
        <div className="text-[11px] text-slate-500">
          {spots(side) === 0 ? 'Team full' : `${spots(side)} open spot${spots(side) === 1 ? '' : 's'}`}
        </div>
        <div className="space-y-1.5">
          {Array.from({ length: BLACKTOP_TEAM_SIZE }, (_, i) => {
            const id = ids[i];
            const c = id ? playersMap[id] : null;
            const lot = lots[i];
            return c ? (
              <motion.button
                key={id}
                type="button"
                layout
                initial={{ opacity: 0, scale: 0.85, x: mine ? 40 : -40 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22, delay: sold ? 0.9 : 0 }}
                onClick={() => onInspectPlayer(c)}
                className="w-full flex items-center gap-2 p-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-left hover:border-white/25"
              >
                <PlayerAvatar player={c} size="xs" />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold text-white truncate">{c.name}</span>
                  <span className="block text-[10px] text-slate-500">
                    {c.pos} · {c.editionLabel}
                  </span>
                </span>
                <span className={`font-mono text-sm font-bold ${ovrTone(c.ovr)}`}>{c.ovr}</span>
                <span className="font-mono text-[11px] text-slate-400 w-10 text-right">
                  {lot?.how === 'bid' ? `$${lot.price}` : lot?.how === 'given' ? 'given' : lot?.how === 'kept' ? 'kept' : 'left'}
                </span>
              </motion.button>
            ) : (
              <div key={`empty-${i}`} className="h-[46px] rounded-lg border border-dashed border-white/10 flex items-center px-3 text-[11px] text-slate-600">
                Open spot
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------------------------
  const renderProgressDots = () => (
    <div className="flex items-center gap-1.5" aria-label={`Player ${lotNumber} of ${view.total}`}>
      {Array.from({ length: view.total }, (_, i) => {
        const lot = view.history[i];
        const current = i === view.index && view.mode !== 'done';
        return (
          <motion.span
            key={i}
            initial={false}
            animate={current ? { scale: [1, 1.35, 1] } : { scale: 1 }}
            transition={current ? { repeat: Infinity, duration: 1.4 } : { duration: 0.2 }}
            className={`block w-2.5 h-2.5 rounded-full ${
              lot ? (lot.winner === mySide ? 'bg-orange-500' : 'bg-sky-500') : current ? 'bg-amber-400' : 'bg-white/15'
            }`}
            title={lot ? `${playersMap[lot.cardId]?.name ?? ''}: ${nameOf(lot.winner)}` : undefined}
          />
        );
      })}
    </div>
  );

  const renderDeckStack = () => (
    <div className="flex items-center gap-2" data-testid="blacktop-deck" aria-label={`${leftInDeck} cards left in the deck`}>
      <div className="relative w-9 h-12">
        <AnimatePresence>
          {Array.from({ length: Math.min(leftInDeck, 6) }, (_, i) => (
            <motion.div
              key={`deck-${i}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24, rotate: -8 }}
              transition={{ duration: 0.3 }}
              className="absolute inset-0 rounded-md border border-amber-500/40 bg-gradient-to-br from-[#2A1F0B] to-[#0B0F17]"
              style={{ transform: `translate(${i * 2}px, ${-i * 2}px)` }}
            />
          ))}
        </AnimatePresence>
      </div>
      <span className="text-xs text-slate-400 tabular-nums">{leftInDeck} left</span>
    </div>
  );

  // ---------------------------------------------------------------------------------------------
  const renderSold = () => {
    if (!sold) return null;
    const last = sold.lots[sold.lots.length - 1];
    const main = sold.lots.find((l) => l.how !== 'auto') ?? last;
    const c = playersMap[main.cardId];
    const toMe = main.winner === mySide;
    const word = main.how === 'bid' ? 'SOLD' : main.how === 'kept' ? 'KEPT' : main.how === 'given' ? 'GIVEN' : toMe ? 'YOURS' : 'THEIRS';
    return (
      <motion.div
        key={sold.key}
        data-testid="blacktop-sold"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-[#0B0F17]/85 backdrop-blur-[2px]"
      >
        <motion.div
          initial={{ scale: 1 }}
          animate={{ x: [0, 0, toMe ? -260 : 260], opacity: [1, 1, 0], scale: [1, 1, 0.6] }}
          transition={{ duration: SOLD_MS / 1000, times: [0, 0.6, 1], ease: 'easeIn' }}
          className="flex flex-col items-center gap-3"
        >
          <div className="flex items-center gap-3">
            {c && <PlayerAvatar player={c} size="md" />}
            <div>
              <div className="text-sm font-bold text-white">{c?.name}</div>
              <div className={`text-xs font-semibold ${toMe ? 'text-orange-300' : 'text-sky-300'}`}>
                to {nameOf(main.winner)}
                {main.how === 'bid' ? ` for $${main.price}` : ''}
              </div>
            </div>
          </div>
          <motion.div
            initial={{ scale: 2.4, rotate: -18, opacity: 0 }}
            animate={{ scale: 1, rotate: -8, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            className={`px-5 py-1.5 border-4 rounded-lg font-display text-4xl font-black tracking-wider ${
              toMe ? 'border-orange-500 text-orange-400' : 'border-sky-500 text-sky-400'
            }`}
          >
            {word}
          </motion.div>
        </motion.div>
      </motion.div>
    );
  };

  // ---------------------------------------------------------------------------------------------
  const renderActions = () => {
    if (view.faceDown && actor === mySide) {
      return (
        <div data-testid="blacktop-actions">
          <motion.button
            type="button"
            data-testid="blacktop-flip"
            disabled={!myMove}
            whileTap={{ scale: 0.96 }}
            animate={myMove ? { boxShadow: ['0 0 0px rgba(245,158,11,0.0)', '0 0 28px rgba(245,158,11,0.45)', '0 0 0px rgba(245,158,11,0.0)'] } : {}}
            transition={{ repeat: Infinity, duration: 1.6 }}
            onClick={() => onAction({ kind: 'flip' })}
            className="w-full min-h-[56px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0F17] font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <RotateCcw className="w-5 h-5" />
            <span className="text-lg">Flip the card</span>
            <Kbd>F</Kbd>
          </motion.button>
        </div>
      );
    }
    if (view.mode === 'bidding' && actor === mySide) {
      return (
        <div data-testid="blacktop-actions" className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr] gap-2">
            <motion.button
              type="button"
              data-testid="blacktop-bid"
              disabled={!canRaise}
              whileTap={{ scale: 0.96 }}
              onClick={() => onAction({ kind: 'bid', amount: minBid })}
              className="min-h-[56px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0F17] font-bold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_0_24px_rgba(245,158,11,0.25)]"
            >
              <Gavel className="w-5 h-5" />
              <span className="text-lg">Bid ${minBid}</span>
              <Kbd>Space</Kbd>
            </motion.button>
            <motion.button
              type="button"
              data-testid="blacktop-pass"
              disabled={!myMove}
              whileTap={{ scale: 0.96 }}
              onClick={() => onAction({ kind: 'pass' })}
              className="min-h-[56px] px-4 rounded-xl bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-white flex flex-col items-center justify-center disabled:opacity-40"
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Hand className="w-4 h-4" /> Pass <Kbd>P</Kbd>
              </span>
              <span className="text-[11px] text-slate-400">
                {opponentName} gets him for ${view.highBid}
              </span>
            </motion.button>
          </div>
          {quickBids.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Jump to</span>
              {quickBids.map((q) => (
                <motion.button
                  key={q.label}
                  type="button"
                  data-testid={`blacktop-quick-${q.key.toLowerCase()}`}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onAction({ kind: 'bid', amount: q.amount })}
                  className="min-h-[38px] px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  {q.label} · ${q.amount} <Kbd>{q.key}</Kbd>
                </motion.button>
              ))}
            </div>
          )}
          {!canRaise && <p className="text-[11px] text-slate-500">You can&apos;t top ${view.highBid} with ${myMoney}: pass.</p>}
        </div>
      );
    }
    if (view.mode === 'decide' && actor === mySide) {
      return (
        <div data-testid="blacktop-actions" className="grid grid-cols-2 gap-2">
          <motion.button
            type="button"
            data-testid="blacktop-keep"
            whileTap={{ scale: 0.96 }}
            disabled={!myMove}
            onClick={() => onAction({ kind: 'decide', choice: 'keep' })}
            className="min-h-[56px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <UserCheck className="w-5 h-5" /> Keep him <Kbd>K</Kbd>
          </motion.button>
          <motion.button
            type="button"
            data-testid="blacktop-give"
            whileTap={{ scale: 0.96 }}
            disabled={!myMove}
            onClick={() => onAction({ kind: 'decide', choice: 'give' })}
            className="min-h-[56px] rounded-xl bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <UserMinus className="w-5 h-5" /> Give to {opponentName} <Kbd>G</Kbd>
          </motion.button>
        </div>
      );
    }
    // Their move.
    return (
      <div className="flex items-center gap-2 text-sm text-slate-300 min-h-[56px]">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="block w-1.5 h-1.5 rounded-full bg-sky-400"
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ repeat: Infinity, duration: 1, delay: i * 0.18 }}
            />
          ))}
        </span>
        {actor ? `${nameOf(actor)} is ${view.faceDown ? 'flipping the card' : view.mode === 'decide' ? 'deciding' : 'thinking'}…` : ''}
      </div>
    );
  };

  const statusLine = (() => {
    if (view.mode === 'bidding') {
      if (actor === mySide) return `Your move: top $${view.highBid} or pass.`;
      return view.highBidder === mySide ? `You lead at $${view.highBid}.` : `${nameOf(view.highBidder!)} leads at $${view.highBid}.`;
    }
    if (view.mode === 'reveal') {
      const full = view.receiver === mySide ? opponentName : myName;
      return view.receiver === mySide
        ? `${full}'s team is full: every card left is yours. Flip to see who you get.`
        : `Your team is full: every card left goes to ${opponentName}.`;
    }
    if (view.mode === 'decide') {
      const broke = view.money.A < 1 && view.money.B < 1;
      const decider = view.decider!;
      const why = broke
        ? 'You\u2019re both out of money: whoever opens this card decides.'
        : `${decider === mySide ? opponentName + ' is' : 'You are'} out of money.`;
      if (!view.revealed) {
        return actor === mySide
          ? `${why} Flip the card: ${decider === mySide ? 'you' : nameOf(decider)} then ${decider === mySide ? 'keep' : 'keeps'} him or ${decider === mySide ? 'give' : 'gives'} him ${decider === mySide ? 'away' : 'to you'}.`
          : `${why} ${nameOf(actor!)} flips the card, then you keep him or give him away.`;
      }
      return actor === mySide ? `${why} Keep him or give him away (free).` : `${why} ${nameOf(decider)} decides.`;
    }
    return '';
  })();

  // ---------------------------------------------------------------------------------------------
  // Teams are set: the reveal and the button to tip off.
  if (showReveal) {
    const teamCards = (s: Side) => view.rosters[s].map((id) => playersMap[id]).filter((c): c is PlayerCard => Boolean(c));
    const avg = (cs: PlayerCard[]) => (cs.length ? Math.round(cs.reduce((t, c) => t + c.ovr, 0) / cs.length) : 0);
    return (
      <div data-testid="blacktop-room" className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div data-testid="blacktop-done" className="text-center space-y-2">
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-xs uppercase tracking-[0.25em] text-slate-400">
            Teams are set · the deck was
          </motion.div>
          {view.poolType && (
            <>
              <motion.div
                data-testid="blacktop-pool-type"
                initial={{ opacity: 0, scale: 1.6, filter: 'blur(8px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                transition={{ delay: 0.25, duration: 0.6, ease: 'easeOut' }}
                className="font-display text-4xl md:text-5xl font-black text-amber-300"
              >
                {POOL_TYPE_TEXT[view.poolType].name}
              </motion.div>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="text-sm text-slate-300">
                {POOL_TYPE_TEXT[view.poolType].detail}
              </motion.p>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([mySide, theirSide] as Side[]).map((s, col) => {
            const cs = teamCards(s);
            const mine = s === mySide;
            return (
              <motion.div
                key={s}
                initial={{ opacity: 0, x: mine ? -30 : 30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.9 + col * 0.15 }}
                data-testid={`blacktop-final-${mine ? 'me' : 'opponent'}`}
                className={`bg-[#131A26] border rounded-2xl p-4 space-y-3 ${mine ? 'border-orange-500/40' : 'border-sky-500/40'}`}
              >
                <div className="flex items-baseline justify-between">
                  <span className={`font-display text-xl font-bold ${mine ? 'text-orange-300' : 'text-sky-300'}`}>{nameOf(s)}</span>
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    Avg {avg(cs)} · spent ${20 - view.money[s]}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {cs.map((c, i) => (
                    <motion.button
                      key={c.id}
                      type="button"
                      onClick={() => onInspectPlayer(c)}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.1 + col * 0.15 + i * 0.07 }}
                      className="w-full flex items-center gap-2 p-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-left hover:border-white/25"
                    >
                      <PlayerAvatar player={c} size="xs" />
                      <span className="flex-1 min-w-0 text-xs font-semibold text-white truncate">{c.name}</span>
                      <span className="text-[10px] text-slate-500">{c.pos}</span>
                      <HeightTag cardId={c.id} className="text-[10px] text-slate-500 hidden sm:inline" />
                      <span className={`font-mono text-sm font-bold w-7 text-right ${ovrTone(c.ovr)}`}>{c.ovr}</span>
                    </motion.button>
                  ))}
                </div>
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

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.6 }}
          className="flex flex-col items-center gap-3"
        >
          {ready && (
            <ReadyChips
              testId="blacktop-ready"
              waitingText="Looking"
              players={[
                { name: myName, ready: ready.me, isYou: true },
                { name: opponentName, ready: ready.opponent },
              ]}
            />
          )}
          <motion.button
            type="button"
            data-testid="blacktop-start"
            disabled={Boolean(ready?.me)}
            onClick={onStart}
            whileHover={{ scale: ready?.me ? 1 : 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="min-h-[56px] px-8 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-emerald-700 text-white text-base font-bold flex items-center gap-2 shadow-[0_0_30px_rgba(234,88,12,0.35)]"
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
          <p className="text-[11px] text-slate-500">First to 50 by 1s and 2s, win by 2, loser&apos;s ball.</p>
        </motion.div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------------------------
  return (
    <div data-testid="blacktop-room" className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wide">
            <Gavel className="w-4 h-4" /> Blacktop auction
          </div>
          <div className="flex items-center gap-4">
            <h1 className="font-display text-2xl font-bold text-white tabular-nums">
              Player {lotNumber} <span className="text-slate-500">of {view.total}</span>
            </h1>
            {renderProgressDots()}
          </div>
        </div>
        <div className="flex items-center gap-5">
          {renderDeckStack()}
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-500" title="Keyboard shortcuts">
            <Keyboard className="w-3.5 h-3.5" /> Space bid · 2 / 5 / A jump · P pass
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-3 order-2 lg:order-1">
          {renderRoster(mySide)}
        </div>

        <div className="lg:col-span-6 order-1 lg:order-2 space-y-4">
          <div className="relative" style={{ perspective: 1200 }}>
            <AnimatePresence mode="wait">
              {view.faceDown && view.mode !== 'done' && (
                <motion.div
                  key={`back-${view.index}`}
                  data-testid="blacktop-facedown"
                  initial={{ rotateY: 90, opacity: 0, y: -16 }}
                  animate={{ rotateY: 0, opacity: 1, y: 0 }}
                  exit={{ rotateY: -90, opacity: 0, transition: { duration: 0.22 } }}
                  transition={{ type: 'spring', stiffness: 170, damping: 20 }}
                  className={`rounded-2xl border p-5 space-y-4 bg-gradient-to-br from-[#2A1F0B] via-[#131A26] to-[#0B0F17] ${
                    actor === mySide && !sold ? 'border-amber-400/70 shadow-[0_0_36px_rgba(251,191,36,0.18)]' : 'border-amber-500/30'
                  }`}
                >
                  <div className="h-[168px] rounded-xl border border-amber-500/30 flex flex-col items-center justify-center gap-2 bg-[repeating-linear-gradient(45deg,rgba(245,158,11,0.06)_0,rgba(245,158,11,0.06)_10px,transparent_10px,transparent_20px)]">
                    <motion.span
                      animate={{ scale: [1, 1.08, 1] }}
                      transition={{ repeat: Infinity, duration: 1.8 }}
                      className="font-display text-6xl font-black text-amber-400/80"
                    >
                      ?
                    </motion.span>
                    <span className="text-xs text-slate-400">
                      Player {lotNumber} of {view.total} is face down
                    </span>
                  </div>
                  <div className="bg-[#0B0F17] border border-white/10 rounded-xl p-4 space-y-3">
                    <p data-testid="blacktop-status" className="text-xs text-slate-300">
                      {statusLine}
                    </p>
                    {renderActions()}
                  </div>
                </motion.div>
              )}
              {card && (
                <motion.div
                  key={card.id}
                  data-testid="blacktop-card"
                  initial={{ rotateY: -90, opacity: 0, y: -16 }}
                  animate={{ rotateY: 0, opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 170, damping: 20 }}
                  className={`bg-[#131A26] border rounded-2xl p-5 space-y-4 transition-shadow ${
                    actor === mySide && !sold
                      ? 'border-amber-400/70 shadow-[0_0_0_1px_rgba(251,191,36,0.25),0_0_36px_rgba(251,191,36,0.15)]'
                      : 'border-white/10'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <PlayerAvatar player={card} size="lg" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-slate-400">
                        {card.pos} · {card.editionLabel} · {card.teamAbbr}
                      </div>
                      <button type="button" onClick={() => onInspectPlayer(card)} className="block text-left">
                        <span data-testid="blacktop-card-name" className="font-display text-2xl md:text-3xl font-bold text-white leading-tight hover:underline">
                          {card.name}
                        </span>
                      </button>
                      <HeightTag cardId={card.id} className="text-xs text-slate-400" />
                    </div>
                    <motion.div
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.25, type: 'spring', stiffness: 300, damping: 14 }}
                      className="text-right"
                    >
                      <div className={`font-display text-5xl md:text-6xl font-black leading-none ${ovrTone(card.ovr)}`}>{card.ovr}</div>
                      <div className="text-[10px] text-slate-500 mt-1">OVR</div>
                    </motion.div>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {RATINGS.map((r, i) => (
                      <motion.div
                        key={r.key}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 + i * 0.05 }}
                        className="bg-[#0B0F17] border border-white/10 rounded-lg py-2 text-center"
                      >
                        <div className={`font-mono text-base font-bold ${ratingTone(card[r.key])}`}>{card[r.key]}</div>
                        <div className="text-[9px] text-slate-500 uppercase tracking-wide">{r.label}</div>
                      </motion.div>
                    ))}
                  </div>

                  <div className="bg-[#0B0F17] border border-white/10 rounded-xl p-4 space-y-3">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-slate-500">
                          {view.mode === 'bidding' ? 'High bid' : view.mode === 'reveal' ? 'Leftovers' : 'Out of money: keep or give'}
                        </div>
                        {view.mode === 'bidding' && (
                          <div className="flex items-baseline gap-2">
                            <motion.span
                              key={`${view.highBid}-${view.highBidder}`}
                              data-testid="blacktop-high-bid"
                              initial={{ scale: 1.6, color: '#fbbf24' }}
                              animate={{ scale: 1, color: '#ffffff' }}
                              transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                              className="inline-block origin-left font-display text-4xl font-black tabular-nums"
                            >
                              ${view.highBid}
                            </motion.span>
                            <span className={`text-sm font-semibold ${view.highBidder === mySide ? 'text-orange-300' : 'text-sky-300'}`}>
                              {view.highBidder ? nameOf(view.highBidder) : ''}
                            </span>
                          </div>
                        )}
                      </div>
                      {view.mode === 'bidding' && opener && (
                        <div className="text-right text-[11px] text-slate-500">
                          {nameOf(opener)} opened at $1
                        </div>
                      )}
                    </div>
                    {view.bids.length > 1 && (
                      <div data-testid="blacktop-bid-trail" className="flex flex-wrap gap-1 text-[11px] font-mono">
                        <AnimatePresence initial={false}>
                          {view.bids.map((b, i) => (
                            <motion.span
                              key={i}
                              initial={{ opacity: 0, y: 6, scale: 0.8 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              className={`px-1.5 py-0.5 rounded ${b.side === mySide ? 'bg-orange-500/15 text-orange-300' : 'bg-sky-500/15 text-sky-300'}`}
                            >
                              ${b.amount}
                            </motion.span>
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                    <p data-testid="blacktop-status" className="text-xs text-slate-300">
                      {statusLine}
                    </p>
                    {renderActions()}
                    <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums pt-1 border-t border-white/5">
                      <span>
                        You ${myMoney} · {spots(mySide)} spot{spots(mySide) === 1 ? '' : 's'}
                      </span>
                      <span>
                        {opponentName} ${view.money[theirSide]} · {spots(theirSide)} spot{spots(theirSide) === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>{sold && renderSold()}</AnimatePresence>
          </div>

          <div className="bg-[#131A26] border border-white/10 rounded-xl p-3">
            <div className="text-xs font-semibold text-slate-300 mb-2">Sold so far</div>
            {view.history.length === 0 ? (
              <p className="text-xs text-slate-500">Nothing yet. $20 each, {view.total} players in the deck, and nobody knows what&apos;s coming.</p>
            ) : (
              <ol data-testid="blacktop-history" className="space-y-1 text-xs">
                <AnimatePresence initial={false}>
                  {view.history.map((l, i) => {
                    const c = playersMap[l.cardId];
                    return (
                      <motion.li
                        key={l.cardId}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-500 w-5">{i + 1}.</span>
                        <span className="flex-1 truncate text-slate-200">
                          {c?.name} <span className={`font-mono ${ovrTone(c?.ovr ?? 0)}`}>{c?.ovr}</span>
                        </span>
                        <span className={l.winner === mySide ? 'text-orange-300' : 'text-sky-300'}>{nameOf(l.winner)}</span>
                        <span className="font-mono text-slate-400 w-14 text-right">
                          {l.how === 'bid' ? `$${l.price}` : l.how === 'kept' ? 'kept' : l.how === 'given' ? 'given' : 'leftover'}
                        </span>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ol>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 order-3">
          {renderRoster(theirSide)}
        </div>
      </div>
    </div>
  );
}
