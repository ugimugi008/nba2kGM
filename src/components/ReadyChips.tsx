import { Check } from 'lucide-react';

export interface ReadyChipPlayer {
  name: string;
  ready: boolean;
  isYou?: boolean;
}

/**
 * Party ready check: one row per player with a tick box both players see live.
 * `waitingText` is what a player who hasn't ticked yet is doing ("Editing lineup").
 */
export function ReadyChips({
  players,
  waitingText,
  testId = 'ready-chips',
  compact = false,
}: {
  players: ReadyChipPlayer[];
  waitingText: string;
  testId?: string;
  /** Just the tick boxes and names (no "Ready" / waiting text). */
  compact?: boolean;
}) {
  return (
    <div
      data-testid={testId}
      className={`flex flex-col gap-1.5 px-3 py-2 bg-[#0B0F17] border border-white/10 rounded-xl ${compact ? '' : 'min-w-[210px]'}`}
    >
      {players.map((p) => (
        <div
          key={p.name + (p.isYou ? '-you' : '')}
          className="flex items-center gap-2 text-xs"
          data-testid={p.isYou ? `${testId}-me` : `${testId}-opponent`}
          data-ready={p.ready ? 'true' : 'false'}
        >
          <span
            aria-hidden="true"
            className={`w-[18px] h-[18px] rounded-[5px] border-2 inline-flex items-center justify-center shrink-0 transition-colors ${
              p.ready ? 'bg-emerald-500 border-emerald-500' : 'border-slate-600'
            }`}
          >
            {p.ready && <Check className="w-3 h-3 text-[#06090F]" strokeWidth={4} />}
          </span>
          <span className="font-bold text-white truncate max-w-[110px]">
            {p.name}
            {p.isYou ? ' (you)' : ''}
          </span>
          {!compact && (
            <span className={`ml-auto pl-2 whitespace-nowrap ${p.ready ? 'text-emerald-300' : 'text-slate-400'}`}>
              {p.ready ? 'Ready' : waitingText}
            </span>
          )}
          <span className="sr-only">{p.ready ? 'is ready' : 'is not ready yet'}</span>
        </div>
      ))}
    </div>
  );
}
