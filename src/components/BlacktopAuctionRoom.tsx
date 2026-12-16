import { useEffect, useMemo, useState } from 'react';
import { Gavel, Hand, Info, UserCheck, UserMinus } from 'lucide-react';
import type { PlayerCard } from '../types/game';
import {
  BLACKTOP_BUDGET,
  BLACKTOP_TEAM_SIZE,
  POOL_TYPE_TEXT,
  blacktopActor,
  openerOf,
  type BlacktopAction,
  type BlacktopView,
  type Side,
} from '../engine/blacktop';
import { PlayerAvatar } from './PlayerAvatar';
import { HeightTag } from './HeightTag';

interface BlacktopAuctionRoomProps {
  view: BlacktopView;
  playersMap: Record<string, PlayerCard>;
  mySide: Side;
  myName: string;
  opponentName: string;
  /** A move is on its way to the server (party): buttons wait. */
  busy?: boolean;
  onAction: (action: BlacktopAction) => void;
  onInspectPlayer: (player: PlayerCard) => void;
}

const RATINGS: { key: 'inside' | 'shooting' | 'playmaking' | 'defense' | 'rebounding'; label: string }[] = [
  { key: 'inside', label: 'Inside' },
  { key: 'shooting', label: 'Shooting' },
  { key: 'playmaking', label: 'Playmaking' },
  { key: 'defense', label: 'Defense' },
  { key: 'rebounding', label: 'Rebounding' },
];

const ovrTone = (o: number) => (o >= 90 ? 'text-amber-300' : o >= 85 ? 'text-emerald-300' : o >= 80 ? 'text-sky-300' : 'text-slate-300');

export function BlacktopAuctionRoom({ view, playersMap, mySide, myName, opponentName, busy = false, onAction, onInspectPlayer }: BlacktopAuctionRoomProps) {
  const theirSide: Side = mySide === 'A' ? 'B' : 'A';
  const nameOf = (s: Side) => (s === mySide ? myName : opponentName);
  const card = view.currentCardId ? playersMap[view.currentCardId] : null;
  const actor = blacktopActor(view);
  const myMove = actor === mySide && !busy;
  const myMoney = view.money[mySide];
  const minRaise = view.highBid + 1;
  const [amount, setAmount] = useState(minRaise);
  useEffect(() => setAmount(Math.min(Math.max(minRaise, 1), Math.max(minRaise, myMoney))), [minRaise, myMoney, view.index]);
  const canRaise = view.mode === 'bidding' && myMove && myMoney >= minRaise;

  const lotNumber = Math.min(view.index + 1, view.total);
  const opener = view.mode === 'done' ? null : openerOf(view, view.index);

  const status = useMemo(() => {
    if (view.mode === 'done') return 'Teams are set.';
    if (view.mode === 'bidding') {
      const leader = view.highBidder ? nameOf(view.highBidder) : '';
      return actor === mySide
        ? `${leader === myName ? 'You' : leader} lead${leader === myName ? '' : 's'} at $${view.highBid}. Raise or pass.`
        : `${leader === myName ? 'You lead' : `${leader} leads`} at $${view.highBid}. Waiting for ${nameOf(actor!)}…`;
    }
    const broke = view.money.A < 1 && view.money.B < 1;
    const who = nameOf(view.decider!);
    const why = broke ? 'You are both out of money: whoever opens this card decides.' : `${nameOf(view.decider === 'A' ? 'B' : 'A')} is out of money.`;
    return actor === mySide ? `${why} Keep him or give him to ${opponentName}?` : `${why} ${who} decides…`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, actor, mySide, myName, opponentName]);

  const Roster = ({ side }: { side: Side }) => {
    const ids = view.rosters[side];
    const lots = view.history.filter((l) => l.winner === side);
    return (
      <div data-testid={`blacktop-roster-${side === mySide ? 'me' : 'opponent'}`} className="bg-[#131A26] border border-white/10 rounded-xl p-3 space-y-2">
        <div className="flex items-baseline justify-between">
          <span className={`text-sm font-bold ${side === mySide ? 'text-orange-300' : 'text-sky-300'}`}>{nameOf(side)}</span>
          <span data-testid={`blacktop-money-${side === mySide ? 'me' : 'opponent'}`} className="font-mono text-lg font-bold text-white tabular-nums">
            ${view.money[side]}
          </span>
        </div>
        <div className="space-y-1.5">
          {Array.from({ length: BLACKTOP_TEAM_SIZE }, (_, i) => {
            const id = ids[i];
            const c = id ? playersMap[id] : null;
            const lot = lots[i];
            return c ? (
              <button
                key={id}
                type="button"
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
              </button>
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

  return (
    <div data-testid="blacktop-room" className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wide">
            <Gavel className="w-4 h-4" /> Blacktop auction
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {view.mode === 'done' ? 'Teams are set' : `Player ${lotNumber} of ${view.total}`}
          </h1>
        </div>
        <div className="text-xs text-slate-400 max-w-md">
          $20 each. The opener is in at $1, then raise or pass. Nobody knows what&apos;s still in the deck.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-3 order-2 lg:order-1">
          <Roster side={mySide} />
        </div>

        <div className="lg:col-span-6 order-1 lg:order-2 space-y-4">
          {card && view.mode !== 'done' ? (
            <div data-testid="blacktop-card" className="bg-[#131A26] border border-amber-500/40 rounded-2xl p-5 space-y-4">
              <div className="flex items-start gap-4">
                <PlayerAvatar player={card} size="lg" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-400">
                    {card.pos} · {card.editionLabel} · {card.teamAbbr}
                  </div>
                  <button type="button" onClick={() => onInspectPlayer(card)} className="block text-left">
                    <span data-testid="blacktop-card-name" className="font-display text-2xl font-bold text-white leading-tight hover:underline">
                      {card.name}
                    </span>
                  </button>
                  <HeightTag cardId={card.id} className="text-xs text-slate-400" />
                </div>
                <div className="text-right">
                  <div className={`font-display text-5xl font-black leading-none ${ovrTone(card.ovr)}`}>{card.ovr}</div>
                  <div className="text-[10px] text-slate-500 mt-1">OVR</div>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {RATINGS.map((r) => (
                  <div key={r.key} className="bg-[#0B0F17] border border-white/10 rounded-lg py-2 text-center">
                    <div className="font-mono text-base font-bold text-white">{card[r.key]}</div>
                    <div className="text-[9px] text-slate-500 uppercase tracking-wide">{r.label}</div>
                  </div>
                ))}
              </div>

              <div className="bg-[#0B0F17] border border-white/10 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs text-slate-400">
                    {view.mode === 'bidding' ? (
                      <>
                        High bid{' '}
                        <span data-testid="blacktop-high-bid" className="font-mono text-xl font-bold text-white">
                          ${view.highBid}
                        </span>{' '}
                        <span className={view.highBidder === mySide ? 'text-orange-300' : 'text-sky-300'}>
                          {view.highBidder ? nameOf(view.highBidder) : ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-amber-300 font-semibold">Keep or give</span>
                    )}
                  </span>
                  {view.mode === 'bidding' && opener && (
                    <span className="text-[11px] text-slate-500">{nameOf(opener)} opened at $1</span>
                  )}
                </div>
                {view.bids.length > 1 && (
                  <div data-testid="blacktop-bid-trail" className="flex flex-wrap gap-1 text-[11px] font-mono">
                    {view.bids.map((b, i) => (
                      <span key={i} className={`px-1.5 py-0.5 rounded ${b.side === mySide ? 'bg-orange-500/15 text-orange-300' : 'bg-sky-500/15 text-sky-300'}`}>
                        ${b.amount}
                      </span>
                    ))}
                  </div>
                )}
                <p data-testid="blacktop-status" className="text-xs text-slate-300">
                  {status}
                </p>

                {view.mode === 'bidding' && actor === mySide && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="blacktop-minus"
                        disabled={!canRaise || amount <= minRaise}
                        onClick={() => setAmount((a) => Math.max(minRaise, a - 1))}
                        className="w-11 h-11 rounded-lg bg-[#1C2536] border border-white/10 text-white text-lg font-bold disabled:opacity-40"
                        aria-label="Lower bid"
                      >
                        −
                      </button>
                      <span data-testid="blacktop-amount" className="min-w-[64px] text-center font-mono text-2xl font-bold text-white tabular-nums">
                        ${canRaise ? amount : '—'}
                      </span>
                      <button
                        type="button"
                        data-testid="blacktop-plus"
                        disabled={!canRaise || amount >= myMoney}
                        onClick={() => setAmount((a) => Math.min(myMoney, a + 1))}
                        className="w-11 h-11 rounded-lg bg-[#1C2536] border border-white/10 text-white text-lg font-bold disabled:opacity-40"
                        aria-label="Raise bid"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        data-testid="blacktop-bid"
                        disabled={!canRaise}
                        onClick={() => onAction({ kind: 'bid', amount })}
                        className="flex-1 min-h-[44px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F17] text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-2"
                      >
                        <Gavel className="w-4 h-4" /> Bid ${amount}
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid="blacktop-pass"
                      disabled={!myMove}
                      onClick={() => onAction({ kind: 'pass' })}
                      className="w-full min-h-[44px] px-4 rounded-lg bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <Hand className="w-4 h-4" />
                      {view.highBidder === mySide ? `Pass` : `Pass: ${opponentName} gets him for $${view.highBid}`}
                    </button>
                    {!canRaise && (
                      <p className="text-[11px] text-slate-500">You can&apos;t top ${view.highBid} with ${myMoney}.</p>
                    )}
                  </div>
                )}

                {view.mode === 'decide' && actor === mySide && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="blacktop-keep"
                      disabled={!myMove}
                      onClick={() => onAction({ kind: 'decide', choice: 'keep' })}
                      className="min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <UserCheck className="w-4 h-4" /> Keep him
                    </button>
                    <button
                      type="button"
                      data-testid="blacktop-give"
                      disabled={!myMove}
                      onClick={() => onAction({ kind: 'decide', choice: 'give' })}
                      className="min-h-[44px] rounded-lg bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <UserMinus className="w-4 h-4" /> Give to {opponentName}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div data-testid="blacktop-done" className="bg-[#131A26] border border-amber-500/40 rounded-2xl p-5 space-y-2">
              {view.poolType && (
                <>
                  <div className="text-xs text-slate-400">The deck was</div>
                  <div data-testid="blacktop-pool-type" className="font-display text-2xl font-bold text-amber-300">
                    {POOL_TYPE_TEXT[view.poolType].name}
                  </div>
                  <p className="text-sm text-slate-300">{POOL_TYPE_TEXT[view.poolType].detail}</p>
                </>
              )}
              <p className="text-xs text-slate-500">Heading to the blacktop…</p>
            </div>
          )}

          <div className="bg-[#131A26] border border-white/10 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
              <Info className="w-3.5 h-3.5" /> Sold so far
            </div>
            {view.history.length === 0 ? (
              <p className="text-xs text-slate-500">Nothing yet. {BLACKTOP_BUDGET} dollars each, {view.total} players in the deck.</p>
            ) : (
              <ol data-testid="blacktop-history" className="space-y-1 text-xs">
                {view.history.map((l, i) => {
                  const c = playersMap[l.cardId];
                  return (
                    <li key={l.cardId} className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 w-5">{i + 1}.</span>
                      <span className="flex-1 truncate text-slate-200">
                        {c?.name} <span className={`font-mono ${ovrTone(c?.ovr ?? 0)}`}>{c?.ovr}</span>
                      </span>
                      <span className={l.winner === mySide ? 'text-orange-300' : 'text-sky-300'}>{nameOf(l.winner)}</span>
                      <span className="font-mono text-slate-400 w-14 text-right">
                        {l.how === 'bid' ? `$${l.price}` : l.how === 'kept' ? 'kept' : l.how === 'given' ? 'given' : 'leftover'}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 order-3">
          <Roster side={theirSide} />
        </div>
      </div>
    </div>
  );
}
