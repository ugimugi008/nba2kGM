/** Browser: fetch the Briefcase hint data on first use (kept out of the main bundle). */
import { briefcaseDataReady, setBriefcaseData } from './briefcase';

let pending: Promise<void> | null = null;
export function loadBriefcaseData(): Promise<void> {
  if (briefcaseDataReady()) return Promise.resolve();
  pending ??= Promise.all([import('../data/briefcaseFacts'), import('../data/seasonStats')])
    .then(([f, s]) => setBriefcaseData({ BREF_BY_CARD: f.BREF_BY_CARD, FACTS: f.FACTS, getSeasonStats: s.getSeasonStats }))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
