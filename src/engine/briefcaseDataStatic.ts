/** Server and tests: load the Briefcase hint data up front. */
import { BREF_BY_CARD, FACTS } from '../data/briefcaseFacts';
import { getSeasonStats } from '../data/seasonStats';
import { setBriefcaseData } from './briefcase';

setBriefcaseData({ BREF_BY_CARD, FACTS, getSeasonStats });
