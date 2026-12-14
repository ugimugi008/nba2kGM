import type { PlayerCard } from '../types/game';
import { MAX_OPEN_POOL_SIZE } from '../types/game';

export interface OpenPoolOptions {
  includeHistoric: boolean;
  selectedYears: number[];
  maxOvrCap?: number | null;
  randomizePool?: boolean;
  random?: () => number;
}

/**
 * Open Pool card IDs: every 2K card from the selected editions, plus every
 * historic card when Historic Legends is on. Nothing is cut by list order,
 * so historic and 2K-era cards always sit in the pool together.
 */
export function buildOpenPoolIds(cards: PlayerCard[], opts: OpenPoolOptions): string[] {
  const { includeHistoric, selectedYears, maxOvrCap, randomizePool = false, random = Math.random } = opts;
  const yearSet = new Set(selectedYears);
  const underCap = (p: PlayerCard) => typeof maxOvrCap !== 'number' || p.ovr <= maxOvrCap;

  let candidates = cards.filter((p) => {
    if (!underCap(p)) return false;
    if (p.isHistoric) return includeHistoric;
    return yearSet.has(p.year);
  });

  // Guarantee at least 30 distinct names to draft from.
  if (new Set(candidates.map((c) => c.name)).size < 30) {
    const existingIds = new Set(candidates.map((c) => c.id));
    const extras = cards.filter(
      (p) => !existingIds.has(p.id) && (includeHistoric || !p.isHistoric) && underCap(p)
    );
    candidates = [...candidates, ...extras];
  }

  if (randomizePool && candidates.length > 44) {
    const shuffled = [...candidates];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const seenNames = new Set<string>();
    const primary: PlayerCard[] = [];
    const overflow: PlayerCard[] = [];
    for (const c of shuffled) {
      if (!seenNames.has(c.name) && primary.length < 36) {
        seenNames.add(c.name);
        primary.push(c);
      } else {
        overflow.push(c);
      }
    }
    candidates = [...primary, ...overflow].slice(0, 44);
  }

  return candidates.slice(0, MAX_OPEN_POOL_SIZE).map((c) => c.id);
}
