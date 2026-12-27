import { tendencies } from '../engine/tendencies';
import { useState, type ReactNode } from 'react';
import { PlayerCard } from '../types/game';
import { formatPlayerPositions } from '../data/positions';
import { getPlayerFtPct } from '../data/freeThrows';
import {
  ATTRIBUTE_LABELS,
  PHYSICAL_PARTS,
  RATING_GROUPS,
  formatHeight,
  type AttributeKey,
} from '../data/attributes';
import { useCardAttributes } from '../utils/cardAttributes';
import { PlayerAvatar } from './PlayerAvatar';
import { ChevronDown, Lock, X } from 'lucide-react';

interface PlayerDetailModalProps {
  player: PlayerCard | null;
  /** Ratings are read-only in the app; kept for callers that still pass it. */
  canEdit?: boolean;
  onClose: () => void;
  onSaveCustom?: (updated: PlayerCard) => void;
}

function barColor(v: number) {
  if (v >= 90) return 'bg-emerald-400';
  if (v >= 80) return 'bg-orange-400';
  if (v >= 65) return 'bg-amber-300/80';
  return 'bg-slate-500';
}

function Bar({ value, thin = false }: { value: number; thin?: boolean }) {
  return (
    <div className={`flex-1 rounded-full bg-[#0B0F17] overflow-hidden ${thin ? 'h-1.5' : 'h-2'}`}>
      <div className={`h-full rounded-full ${barColor(value)}`} style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
    </div>
  );
}

function PartRow({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-28 shrink-0 text-slate-400">{label}</span>
      <Bar value={value} thin />
      <span className="w-14 shrink-0 text-right font-mono font-semibold text-slate-100 tabular-nums">
        {value}
        {note && <span className="block text-[10px] font-normal text-slate-500 leading-tight">{note}</span>}
      </span>
    </div>
  );
}

export function PlayerDetailModal({ player, onClose }: PlayerDetailModalProps) {
  const attributesFor = useCardAttributes();
  const [open, setOpen] = useState<Set<string>>(new Set());

  if (!player) return null;
  const profile = tendencies(player);

  const attrs = attributesFor(player.id);
  const ftPct = getPlayerFtPct(player);
  const height = formatHeight(attrs?.heightIn);
  const allKeys = [...RATING_GROUPS.map((g) => g.key), 'physical'];
  const allOpen = allKeys.every((k) => open.has(k));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const groupRow = (key: string, label: string, value: number | null, body: ReactNode) => {
    const expanded = open.has(key);
    return (
      <div key={key} className="rounded-lg border border-white/10 bg-[#0F1520]">
        <button
          type="button"
          aria-expanded={expanded}
          data-testid={`rating-group-${key}`}
          onClick={() => toggle(key)}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left"
        >
          <span className="w-28 shrink-0 text-sm font-semibold text-slate-200">{label}</span>
          {value !== null ? <Bar value={value} /> : <span className="flex-1" />}
          <span className="w-8 shrink-0 text-right font-mono font-bold text-white tabular-nums">{value ?? ''}</span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {expanded && (
          <div className="px-3 pb-3 pt-0.5 space-y-2 border-t border-white/[0.06]" data-testid={`rating-parts-${key}`}>
            {body}
          </div>
        )}
      </div>
    );
  };

  const part = (k: AttributeKey, note?: string) =>
    attrs ? <PartRow key={k} label={ATTRIBUTE_LABELS[k]} value={attrs.values[k]} note={note} /> : null;
  const loadingLine = <div className="text-xs text-slate-500 py-1">Loading details…</div>;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} ratings`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-w-lg w-full bg-[#131A26] border border-white/15 rounded-xl p-5 md:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerAvatar player={player} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-white leading-tight">{player.name}</h2>
              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                <span className="font-semibold text-white">{formatPlayerPositions(player)}</span>
                <span aria-hidden="true">·</span>
                <span>{player.editionLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{player.teamAbbr}</span>
              </div>
              {(height || attrs?.weightLb) && (
                <div className="text-xs text-slate-300 mt-0.5" data-testid="player-height">
                  {height}
                  {height && attrs?.weightLb ? ' · ' : ''}
                  {attrs?.weightLb ? `${attrs.weightLb} lb` : ''}
                </div>
              )}
              <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Official ratings · view only
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <button
              type="button"
              aria-label="Close player modal"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0B0F17] text-slate-300 hover:text-white border border-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-[#0B0F17] border border-white/10 px-4 py-3">
          <span className="text-sm font-semibold text-slate-300">2K Overall</span>
          <span className="font-mono text-3xl font-bold text-orange-400 tabular-nums leading-none">{player.ovr}</span>
        </div>

        <section className="rounded-lg border border-emerald-400/20 bg-emerald-950/20 p-3 space-y-2">
          <p className="text-emerald-300 text-sm font-semibold">{profile.role}</p>
          <p className="text-slate-300 text-xs leading-relaxed">
            {profile.gravity>0.55 && 'Draws defenders beyond the arc, opening driving lanes. '}
            {profile.assisted>0.09 && 'Looks for catch-and-shoot opportunities. '}
            {profile.pass>1.28 && 'Frequently sets up teammates. '}
            {profile.drive>0.09 && 'Attacks the rim and draws contact. '}
            {profile.rebound>1.15 && 'Competes for a larger share of rebounds. '}
          </p>
          <p className="text-slate-400 text-xs">Estimated tendencies · relative to a neutral player</p>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-200">
            {Object.entries({'Shot volume':profile.usage,'Playmaking':profile.pass,'Glass':profile.rebound,'Transition':profile.transition}).map(([key,value])=>
              <div key={key}>{key} <strong className="text-emerald-300">{value.toFixed(2)}×</strong></div>)}
          </div>
        </section>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Ratings · tap to see the details</span>
            <button
              type="button"
              onClick={() => setOpen(allOpen ? new Set() : new Set(allKeys))}
              className="text-[11px] font-semibold text-orange-400 hover:text-orange-300"
            >
              {allOpen ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          {RATING_GROUPS.map((g) =>
            groupRow(
              g.key,
              g.label,
              player[g.key],
              attrs ? (
                <>
                  {g.parts.map((k) => part(k, k === 'freeThrow' ? `${ftPct}% FT` : undefined))}
                  {g.key === 'shooting' && (
                    <PartRow label="3PT Attempt Rate" value={player.threePtTendency} note="how often" />
                  )}
                </>
              ) : (
                loadingLine
              )
            )
          )}

          {groupRow(
            'physical',
            'Physical',
            null,
            attrs ? (
              <>
                {(height || attrs.weightLb) && (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-28 shrink-0 text-slate-400">Height / Weight</span>
                    <span className="font-mono font-semibold text-slate-100">
                      {height ?? '—'} · {attrs.weightLb ? `${attrs.weightLb} lb` : '—'}
                    </span>
                  </div>
                )}
                {PHYSICAL_PARTS.map((k) => part(k))}
              </>
            ) : (
              loadingLine
            )
          )}
        </div>

        {attrs && (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {attrs.source === '2K27'
              ? 'Detailed attributes follow NBA 2K27, set to this card’s season and ratings.'
              : 'Not in NBA 2K27 — detailed attributes are worked out from this season’s real stats and the card’s ratings.'}
          </p>
        )}

        <div className="flex items-center justify-end pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 bg-[#0B0F17] hover:bg-[#1C2536] border border-white/10 text-xs font-semibold text-slate-300 rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
