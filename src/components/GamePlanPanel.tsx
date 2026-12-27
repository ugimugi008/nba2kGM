import { useMemo } from 'react';
import type { DefensePlan, GamePlan, OffensePlan, PacePlan } from '../types/game';
import {
  DEFENSE_TEXT,
  DOUBLE_TEXT,
  OFFENSE_TEXT,
  PACE_TEXT,
  planWarnings,
  samePlan,
  suggestGamePlan,
  type PlanOptionText,
  type TeamTraits,
} from '../engine/gamePlan';
import { AlertTriangle, ClipboardList, Sparkles } from 'lucide-react';

interface GamePlanPanelProps {
  plan: GamePlan;
  onChange: (next: GamePlan) => void;
  locked: boolean;
  me: TeamTraits;
  them: TeamTraits;
  opponentName: string;
  /** Halftime: a compact version with a different title. */
  title?: string;
  subtitle?: string;
}

const r0 = (n: number) => Math.round(n);

/** What stands out about the other team, in a few words each. */
export function scoutingNotes(me: TeamTraits, them: TeamTraits): string[] {
  const notes: string[] = [];
  const edge = them.speed - me.speed;
  if (edge >= 3) notes.push(`Faster than you (Speed ${r0(them.speed)} vs ${r0(me.speed)})`);
  else if (edge <= -3) notes.push(`Slower than you (Speed ${r0(them.speed)} vs ${r0(me.speed)})`);
  else notes.push('Same speed as you');
  notes.push(them.shooters === 0 ? 'No real shooters' : `${them.shooters} shooter${them.shooters === 1 ? '' : 's'} in the starting five`);
  if (them.bestInside >= 93 && them.bestInsideName) notes.push(`${them.bestInsideName} dominates inside`);
  if (them.avgHandle < 70) notes.push(`Shaky ball handlers (${r0(them.avgHandle)} avg)`);
  else if (them.avgHandle >= 76) notes.push(`Good ball handlers (${r0(them.avgHandle)} avg)`);
  if (them.star && them.starName) {
    notes.push(`Star: ${them.starName}${them.starPassing >= 85 ? ' (great passer)' : them.starPassing < 78 ? ' (not a passer)' : ''}`);
  }
  if (them.benchQuality < 76) notes.push('Thin bench');
  return notes;
}

function Choice<T extends string>({
  name,
  testId,
  options,
  texts,
  value,
  suggested,
  why,
  locked,
  onPick,
}: {
  name: string;
  testId: string;
  options: T[];
  texts: Record<T, PlanOptionText>;
  value: T;
  suggested: T;
  why: string;
  locked: boolean;
  onPick: (v: T) => void;
}) {
  const t = texts[value];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{name}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={name}>
        {options.map((o) => {
          const active = o === value;
          const fits = o === suggested && o !== 'balanced';
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`plan-${testId}-${o}`}
              disabled={locked}
              onClick={() => onPick(o)}
              className={`relative min-h-[44px] px-2 py-1.5 rounded-lg border text-xs font-semibold leading-tight transition-colors disabled:cursor-not-allowed ${
                active
                  ? 'bg-orange-600 border-orange-500 text-white'
                  : 'bg-[#0B0F17] border-white/10 text-slate-300 hover:text-white hover:border-white/25 disabled:hover:text-slate-300 disabled:hover:border-white/10'
              }`}
            >
              {texts[o].label}
              {fits && (
                <span className="block text-[10px] font-medium text-emerald-300 mt-0.5">Fits your roster</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400 leading-snug">
        {value === 'balanced' ? (
          value === suggested ? why : <span className="text-slate-500">No change. {why}</span>
        ) : (
          <>
            <span className="text-emerald-300/90">Good when:</span> {t.good}{' '}
            <span className="text-amber-300/90">Risky when:</span> {t.risky}
          </>
        )}
      </p>
    </div>
  );
}

export function GamePlanPanel({ plan, onChange, locked, me, them, opponentName, title = 'Game plan', subtitle }: GamePlanPanelProps) {
  const suggestion = useMemo(() => suggestGamePlan(me, them), [me, them]);
  const warnings = useMemo(() => planWarnings(plan, me, them), [plan, me, them]);
  const notes = useMemo(() => scoutingNotes(me, them), [me, them]);
  const usingSuggestion = samePlan(plan, suggestion.plan);

  return (
    <section data-testid="plan-panel" className="bg-[#131A26] border border-white/10 rounded-xl p-4 md:p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ClipboardList className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-bold text-white leading-tight">{title}</h2>
            <p className="text-xs text-slate-400">
              {subtitle ?? 'Optional. Balanced changes nothing; the right plan is worth a few points, the wrong one costs them.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="plan-suggest"
          disabled={locked || usingSuggestion}
          onClick={() => onChange({ ...suggestion.plan })}
          className="min-h-[40px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors bg-[#0B0F17] border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/30 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {usingSuggestion ? 'Using the suggestion' : 'Use the suggestion'}
        </button>
      </div>

      <div data-testid="plan-scouting" className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-slate-500 mr-1">Scouting {opponentName || 'them'}:</span>
        {notes.map((n) => (
          <span key={n} className="px-2 py-0.5 rounded-full bg-[#0B0F17] border border-white/10 text-slate-300">
            {n}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Choice<PacePlan>
          name="Pace"
          testId="pace"
          options={['grind', 'balanced', 'run']}
          texts={PACE_TEXT}
          value={plan.pace}
          suggested={suggestion.plan.pace}
          why={suggestion.why.pace}
          locked={locked}
          onPick={(v) => onChange({ ...plan, pace: v })}
        />
        <Choice<OffensePlan>
          name="Offense"
          testId="offense"
          options={['post', 'balanced', 'threes', 'pnr', 'motion', 'iso', 'fiveOut', 'hub']}
          texts={OFFENSE_TEXT}
          value={plan.offense}
          suggested={suggestion.plan.offense}
          why={suggestion.why.offense}
          locked={locked}
          onPick={(v) => onChange({ ...plan, offense: v })}
        />
        <Choice<DefensePlan>
          name="Defense"
          testId="defense"
          options={['paint', 'balanced', 'pressure', 'switch', 'drop', 'blitz', 'zone', 'box']}
          texts={DEFENSE_TEXT}
          value={plan.defense}
          suggested={suggestion.plan.defense}
          why={suggestion.why.defense}
          locked={locked}
          onPick={(v) => onChange({ ...plan, defense: v })}
        />
      </div>

      {them.star && them.starName && (
        <label
          className={`flex items-start gap-3 p-3 rounded-lg border bg-[#0B0F17] ${
            plan.doubleStar ? 'border-orange-500/60' : 'border-white/10'
          } ${locked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <input
            type="checkbox"
            data-testid="plan-double"
            className="mt-0.5 w-4 h-4 accent-orange-500"
            checked={plan.doubleStar}
            disabled={locked}
            onChange={(e) => onChange({ ...plan, doubleStar: e.target.checked })}
          />
          <span className="text-xs leading-snug">
            <span className="font-semibold text-white">Double {them.starName}</span>
            {suggestion.plan.doubleStar && <span className="ml-2 text-[10px] text-emerald-300">Fits this matchup</span>}
            <span className="block text-slate-400 mt-0.5">
              <span className="text-emerald-300/90">Good when:</span> {DOUBLE_TEXT.good}{' '}
              <span className="text-amber-300/90">Risky when:</span> {DOUBLE_TEXT.risky}
            </span>
            {suggestion.why.doubleStar && <span className="block text-slate-500 mt-0.5">{suggestion.why.doubleStar}</span>}
          </span>
        </label>
      )}

      {warnings.length > 0 && (
        <ul data-testid="plan-warnings" className="space-y-1">
          {warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-xs text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
