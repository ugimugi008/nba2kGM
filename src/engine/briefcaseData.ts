import { getSeasonStats } from '../data/seasonStats';
/** Browser: fetch the Briefcase hint data on first use (kept out of the main bundle). */
import { briefcaseDataReady, setBriefcaseData } from './briefcase';

let pending: Promise<void> | null = null;
export function loadBriefcaseData(): Promise<void> {
  if (briefcaseDataReady()) return Promise.resolve();
  pending ??= import('../data/briefcaseFacts')
    .then((f) => setBriefcaseData({ BREF_BY_CARD: f.BREF_BY_CARD, FACTS: f.FACTS, getSeasonStats }))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
