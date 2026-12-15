import { useEffect, useMemo, useRef, useState } from 'react';
import type { GamePlan, PlayerBoxScore } from '../types/game';
import { planLabel, type TeamTraits } from '../engine/gamePlan';
import { GamePlanPanel } from './GamePlanPanel';
import { ReadyChips } from './ReadyChips';

export interface HalftimeConfig {
  /** My team's plan going into halftime. */
  myPlan: GamePlan;
  /** The other team's first-half plan (shown: by halftime you can see what they're doing). */
  theirPlan: GamePlan;
  me: TeamTraits;
  them: TeamTraits;
  myName: string;
  opponentName: string;
  /** Has play resumed (both confirmed, or solo confirmed)? */
  resolved: boolean;
  /** Party ready check (null in solo). */
  party: { meReady: boolean; opponentReady: boolean; myReadyAt: number | null; forceAfterMs: number } | null;
  onSubmit: (plan: GamePlan) => void;
  onForce?: () => void;
}

const AUTO_SUBMIT_SECONDS = 30;

function sumTeam(boxes: PlayerBoxScore[], team: 'A' | 'B') {
  const rows = boxes.filter((b) => b.team === team);
  const s = (k: keyof PlayerBoxScore) => rows.reduce((t, b) => t + (Number(b[k]) || 0), 0);
  return { fgm: s('fgm'), fga: s('fga'), tpm: s('tpm'), tpa: s('tpa'), tov: s('tov'), pf: s('pf'), stl: s('stl'), rows };
}

export function HalftimePanel({
  config,
  boxScores,
  scoreMine,
  scoreTheirs,
}: {
  config: HalftimeConfig;
  boxScores: PlayerBoxScore[];
  scoreMine: number;
  scoreTheirs: number;
}) {
  const [plan, setPlan] = useState<GamePlan>(config.myPlan);
  const [now, setNow] = useState(() => Date.now());
  const [openedAt] = useState(() => Date.now());
  const submitted = config.party ? config.party.meReady : false;

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  // In a party nobody waits forever: your current plan goes in after 30 seconds.
  const secondsLeft = Math.max(0, AUTO_SUBMIT_SECONDS - Math.floor((now - openedAt) / 1000));
  const autoSent = useRef(false);
  useEffect(() => {
    if (config.party && !submitted && secondsLeft === 0 && !autoSent.current) {
      autoSent.current = true;
      config.onSubmit(plan);
    }
  }, [config, submitted, secondsLeft, plan]);

  const mine = useMemo(() => sumTeam(boxScores, 'A'), [boxScores]);
  const theirs = useMemo(() => sumTeam(boxScores, 'B'), [boxScores]);
  const theirTop = [...theirs.rows].sort((a, b) => b.pts - a.pts)[0];
  const lead = scoreMine - scoreTheirs;
  const canForce =
    config.party &&
    config.party.meReady &&
    !config.party.opponentReady &&
    config.party.myReadyAt !== null &&
    now - config.party.myReadyAt >= config.party.forceAfterMs;

  return (
    <section data-testid="halftime-panel" className="space-y-3">
      <div className="bg-[#131A26] border border-orange-500/50 rounded-xl p-4 md:p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-white">Halftime</h2>
          <span className="text-sm text-slate-300">
            {lead > 0 ? `You lead by ${lead}` : lead < 0 ? `You trail by ${-lead}` : 'All square'} · {scoreMine}–{scoreTheirs}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#0B0F17] border border-white/10 rounded-lg p-3 space-y-1">
            <div className="font-semibold text-orange-300">{config.myName}</div>
            <div className="text-slate-300 font-mono tabular-nums">
              FG {mine.fgm}/{mine.fga} · 3P {mine.tpm}/{mine.tpa} · TOV {mine.tov} · PF {mine.pf}
            </div>
            <div className="text-slate-400">Your plan: {planLabel(config.myPlan, config.them.starName)}</div>
          </div>
          <div className="bg-[#0B0F17] border border-white/10 rounded-lg p-3 space-y-1">
            <div className="font-semibold text-sky-300">{config.opponentName}</div>
            <div className="text-slate-300 font-mono tabular-nums">
              FG {theirs.fgm}/{theirs.fga} · 3P {theirs.tpm}/{theirs.tpa} · TOV {theirs.tov} · PF {theirs.pf}
            </div>
            <div data-testid="halftime-their-plan" className="text-slate-400">
              They're playing: <span className="text-white">{planLabel(config.theirPlan, config.me.starName)}</span>
              {theirTop && theirTop.pts >= 12 ? ` · ${theirTop.name} has ${theirTop.pts}` : ''}
            </div>
          </div>
        </div>
      </div>

      <GamePlanPanel
        plan={plan}
        onChange={setPlan}
        locked={submitted}
        me={config.me}
        them={config.them}
        opponentName={config.opponentName}
        title="Halftime adjustments"
        subtitle="Change anything for the second half, or keep what's working."
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        {config.party && (
          <ReadyChips
            testId="halftime-ready"
            waitingText="Deciding"
            players={[
              { name: config.myName, ready: config.party.meReady, isYou: true },
              { name: config.opponentName, ready: config.party.opponentReady },
            ]}
          />
        )}
        {canForce && config.onForce && (
          <button
            type="button"
            data-testid="halftime-force"
            onClick={config.onForce}
            className="min-h-[44px] px-4 text-xs font-semibold bg-[#1C2536] hover:bg-[#263248] border border-white/10 text-white rounded-lg"
          >
            Continue without waiting
          </button>
        )}
        <button
          type="button"
          data-testid="halftime-continue"
          disabled={submitted}
          onClick={() => config.onSubmit(plan)}
          className="min-h-[48px] px-5 text-sm font-bold rounded-lg text-white bg-orange-600 hover:bg-orange-500 disabled:bg-emerald-700 disabled:cursor-default"
        >
          {submitted
            ? `Ready ✓ — waiting for ${config.opponentName}`
            : config.party
              ? `Start the 3rd quarter (auto in ${secondsLeft}s)`
              : 'Start the 3rd quarter'}
        </button>
      </div>
    </section>
  );
}
