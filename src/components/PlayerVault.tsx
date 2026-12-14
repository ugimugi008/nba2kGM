import { useMemo, useState } from 'react';
import { AVAILABLE_2K_YEARS } from '../data/players';
import { canPlayPosition, formatPlayerPositions } from '../data/positions';
import { getPlayerFtPct } from '../data/freeThrows';
import { PlayerCard, Position } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';
import { HeightTag } from './HeightTag';
import { Eye, Search } from 'lucide-react';

interface PlayerVaultProps {
  players: PlayerCard[];
  includeHistoric: boolean;
  onToggleHistoric: (val: boolean) => void;
  onInspectPlayer: (player: PlayerCard) => void;
}

export function PlayerVault({
  players,
  includeHistoric,
  onToggleHistoric,
  onInspectPlayer,
}: PlayerVaultProps) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<'ALL' | 'HISTORIC' | number>('ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const filtered = useMemo(() => {
    return players
      .filter((p) => (includeHistoric ? true : !p.isHistoric))
      .filter((p) => (posFilter === 'ALL' ? true : canPlayPosition(p, posFilter)))
      .filter((p) => {
        if (yearFilter === 'ALL') return true;
        if (yearFilter === 'HISTORIC') return p.isHistoric;
        return !p.isHistoric && p.year === yearFilter;
      })
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.editionLabel.toLowerCase().includes(q) ||
          p.teamAbbr.toLowerCase().includes(q) ||
          String(p.year).includes(q)
        );
      })
      .sort((a, b) => b.ovr - a.ovr || b.year - a.year);
  }, [players, includeHistoric, posFilter, yearFilter, search]);

  return (
    <main className="max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            2K9, 2K12–2K27 Player Vault
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Browse every card in the game, year by year. Ratings are official and read-only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={includeHistoric}
            onClick={() => onToggleHistoric(!includeHistoric)}
            className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              includeHistoric
                ? 'bg-orange-600/20 border-orange-500/60 text-orange-300'
                : 'bg-[#131A26] border-white/10 text-slate-400'
            }`}
          >
            Historic: {includeHistoric ? 'ON' : 'OFF'}
          </button>

        </div>
      </section>

      {/* Search & Year Filter */}
      <section className="bg-[#131A26] border border-white/10 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="vault-search" className="sr-only">
            Search vault
          </label>
          <input
            id="vault-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player name, team, or 2K edition..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-[#0B0F17] border border-white/10 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by 2K edition"
            value={String(yearFilter)}
            onChange={(e) => {
              const v = e.target.value;
              setYearFilter(v === 'ALL' || v === 'HISTORIC' ? v : Number(v));
            }}
            className="min-h-[44px] px-3 bg-[#0B0F17] border border-white/10 rounded-lg text-xs font-semibold text-white"
          >
            <option value="ALL">All Editions</option>
            {includeHistoric && <option value="HISTORIC">Historic Legends</option>}
            {AVAILABLE_2K_YEARS.map((y) => (
              <option key={y} value={y}>
                NBA 2K{Number(String(y).slice(2))} ({y})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg">
            {(['ALL', 'PG', 'SG', 'SF', 'PF', 'C'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPosFilter(pos)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  posFilter === pos
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {pos}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Player Cards Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((player) => (
          <div
            key={player.id}
            className="bg-[#131A26] border border-white/10 rounded-xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar player={player} size="md" />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-white truncate">
                    {player.name}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                    <span className="font-semibold text-slate-200">{formatPlayerPositions(player)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={player.isHistoric ? 'text-amber-400' : ''}>
                      {player.editionLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{player.teamAbbr}</span>
                  </div>
                  <HeightTag cardId={player.id} className="block text-[11px] text-slate-500 mt-0.5" />
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold text-orange-400 tabular-nums leading-none">
                  {player.ovr}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">OVR</div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center pt-2 border-t border-white/5">
              {[
                { k: 'INS', v: player.inside },
                { k: 'SHT', v: player.shooting },
                { k: 'PLY', v: player.playmaking },
                { k: 'DEF', v: player.defense },
                { k: 'REB', v: player.rebounding },
              ].map((stat) => (
                <div key={stat.k} className="bg-[#0B0F17] rounded-md py-1">
                  <div className="text-[10px] text-slate-400">{stat.k}</div>
                  <div className="font-mono text-xs font-bold text-white tabular-nums">
                    {stat.v}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400 tabular-nums">
                3PT Tendency: {player.threePtTendency} · FT: {getPlayerFtPct(player)}%
              </span>
              <button
                type="button"
                onClick={() => onInspectPlayer(player)}
                className="min-h-[36px] px-3 py-1 bg-[#0B0F17] hover:bg-[#1C2536] border border-white/10 text-xs font-semibold text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Card</span>
              </button>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
