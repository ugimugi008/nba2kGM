import { PlayerCard, Position, SpinSquad } from '../types/game';
import { canPlayPosition } from '../data/positions';
import { canDraftInSpiral } from './spiralDraft';

export function getMaxOvrCap(flags: {
  ceiling80Mode?: boolean;
  ceiling85Mode?: boolean;
}): number | undefined {
  if (flags.ceiling80Mode) return 80;
  if (flags.ceiling85Mode) return 85;
  return undefined;
}

/** Players who appear under different names in different seasons (same person, drafted once). */
const PLAYER_NAME_ALIASES: Record<string, string> = {
  mettaworldpeace: 'ronartest',
};

export function normalizePlayerName(name: string): string {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return PLAYER_NAME_ALIASES[key] ?? key;
}

/**
 * Groups player cards into (Team, Year) squads.
 * Prioritizes squads with >= 2 players so every Spin Draft turn gives real choice.
 */
export function groupPlayerSquads(
  players: PlayerCard[],
  minPlayersPerSquad = 2
): SpinSquad[] {
  const byKey = new Map<string, PlayerCard[]>();

  for (const p of players) {
    const key = `${p.teamAbbr}_${p.year}`;
    const list = byKey.get(key) ?? [];
    list.push(p);
    byKey.set(key, list);
  }

  const squads: SpinSquad[] = [];
  for (const [key, list] of byKey.entries()) {
    if (list.length < minPlayersPerSquad) continue;
    const sorted = [...list].sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));
    const head = sorted[0];
    squads.push({
      key,
      teamAbbr: head.teamAbbr,
      year: head.year,
      editionLabel: head.editionLabel,
      isHistoric: head.isHistoric,
      playerIds: sorted.map((c) => c.id),
    });
  }

  return squads.sort((a, b) => a.year - b.year || a.teamAbbr.localeCompare(b.teamAbbr));
}

export function getEligibleSquads(
  allPlayers: PlayerCard[],
  includeHistoric: boolean,
  selectedYears: number[],
  pickedIds: Set<string>,
  blockedPlayerNames: Set<string>,
  excludeKey?: string,
  allowedRosterOvrsForSpiral?: number[],
  maxOvr?: number
): SpinSquad[] {
  const allSquads = groupPlayerSquads(allPlayers, 2);
  const yearSet = new Set(selectedYears);
  const blockedNormNames = new Set(
    Array.from(blockedPlayerNames, (n) => normalizePlayerName(n)).filter(Boolean)
  );

  const hasAvailableCard = (
    sq: SpinSquad,
    playersMap: Record<string, PlayerCard>,
    enforceSpiral: boolean,
    enforceMaxOvr: boolean
  ) =>
    sq.playerIds.some((id) => {
      const card = playersMap[id];
      if (!card || pickedIds.has(id) || blockedNormNames.has(normalizePlayerName(card.name))) {
        return false;
      }
      if (enforceMaxOvr && typeof maxOvr === 'number' && card.ovr > maxOvr) {
        return false;
      }
      if (enforceSpiral && allowedRosterOvrsForSpiral) {
        return canDraftInSpiral(allowedRosterOvrsForSpiral, card.ovr);
      }
      return true;
    });

  const playersMap = Object.fromEntries(allPlayers.map((p) => [p.id, p]));
  const enforceSpiral = Array.isArray(allowedRosterOvrsForSpiral);
  const enforceMaxOvr = typeof maxOvr === 'number';

  // Primary filter: honors Historic toggle, selectedYears, maxOvr ceiling, and Spiral tier capacity
  let eligible = allSquads.filter((sq) => {
    if (sq.isHistoric && !includeHistoric) return false;
    if (!sq.isHistoric && !yearSet.has(sq.year)) return false;
    return hasAvailableCard(sq, playersMap, enforceSpiral, enforceMaxOvr);
  });

  // Fallback 1: relax selectedYears while still honoring Historic, maxOvr & Spiral
  if (eligible.length === 0) {
    eligible = allSquads.filter((sq) => {
      if (sq.isHistoric && !includeHistoric) return false;
      return hasAvailableCard(sq, playersMap, enforceSpiral, enforceMaxOvr);
    });
  }

  // Fallback 2: relax Historic if depleted while still honoring maxOvr & Spiral
  if (eligible.length === 0 && (enforceSpiral || enforceMaxOvr)) {
    eligible = allSquads.filter((sq) => hasAvailableCard(sq, playersMap, enforceSpiral, enforceMaxOvr));
  }

  // Last-resort fallback across any squad with available cards (still honoring hard maxOvr if set)
  if (eligible.length === 0) {
    eligible = allSquads.filter((sq) => hasAvailableCard(sq, playersMap, false, enforceMaxOvr));
  }
  if (eligible.length === 0) {
    eligible = allSquads.filter((sq) => hasAvailableCard(sq, playersMap, false, false));
  }

  if (excludeKey && eligible.length > 1) {
    const withoutExcluded = eligible.filter((sq) => sq.key !== excludeKey);
    if (withoutExcluded.length > 0) return withoutExcluded;
  }

  return eligible;
}

export interface SpinOutcome {
  teamAbbr: string;
  year: number;
  editionLabel: string;
  isHistoric: boolean;
  candidateIds: string[];
}

/**
 * Rolls a random team-season (every eligible season equally likely),
 * returning that exact squad's cards.
 * Filters out recently spun/drafted franchises and excludeTeamAbbr to prevent repeats.
 */
export function spinTeamAndYear(
  allPlayers: PlayerCard[],
  includeHistoric: boolean,
  selectedYears: number[],
  pickedIds: Set<string>,
  blockedPlayerNames: Set<string>,
  rng: () => number = Math.random,
  excludeKey?: string,
  recentTeams: string[] = [],
  excludeTeamAbbr?: string,
  allowedRosterOvrsForSpiral?: number[],
  maxOvr?: number
): SpinOutcome | null {
  const eligible = getEligibleSquads(
    allPlayers,
    includeHistoric,
    selectedYears,
    pickedIds,
    blockedPlayerNames,
    excludeKey,
    allowedRosterOvrsForSpiral,
    maxOvr
  );

  if (eligible.length === 0) return null;

  // Every eligible team-season has the same chance. Franchises with many seasons
  // (e.g. the Lakers) come up proportionally more often; one-season codes no longer
  // get an outsized 1-in-N franchise share. Recently spun franchises sit out (cooldown).
  const byTeam = new Map<string, SpinSquad[]>();
  for (const sq of eligible) {
    const list = byTeam.get(sq.teamAbbr) ?? [];
    list.push(sq);
    byTeam.set(sq.teamAbbr, list);
  }

  let candidateTeams = Array.from(byTeam.keys());
  if (excludeTeamAbbr && candidateTeams.length > 1) {
    const withoutExactTeam = candidateTeams.filter((t) => t !== excludeTeamAbbr);
    if (withoutExactTeam.length > 0) candidateTeams = withoutExactTeam;
  }

  // Apply recentTeams cooldown (relaxing oldest-first only if pool is super small)
  if (recentTeams.length > 0 && candidateTeams.length > 1) {
    const recentTail = recentTeams.slice(-8);
    let filtered = candidateTeams.filter((t) => !recentTail.includes(t));
    if (filtered.length === 0) {
      // Relax to at least avoid the last 3 teams
      const lastThree = recentTeams.slice(-3);
      filtered = candidateTeams.filter((t) => !lastThree.includes(t));
    }
    if (filtered.length === 0) {
      const lastOne = recentTeams[recentTeams.length - 1];
      filtered = candidateTeams.filter((t) => t !== lastOne);
    }
    if (filtered.length > 0) candidateTeams = filtered;
  }

  const candidateTeamSet = new Set(candidateTeams);
  const candidateSquads = eligible.filter((sq) => candidateTeamSet.has(sq.teamAbbr));
  const chosenSquad = candidateSquads[Math.floor(rng() * candidateSquads.length) % candidateSquads.length];

  // Filter out cards already picked globally, keeping order by OVR desc
  const candidateIds = chosenSquad.playerIds.filter((id) => !pickedIds.has(id));
  if (candidateIds.length === 0) return null;

  return {
    teamAbbr: chosenSquad.teamAbbr,
    year: chosenSquad.year,
    editionLabel: chosenSquad.editionLabel,
    isHistoric: chosenSquad.isHistoric,
    candidateIds,
  };
}

export function pickBestCandidateForCpu(
  candidateIds: string[],
  playersMap: Record<string, PlayerCard>,
  cpuRosterIds: string[],
  allDraftedRosterIds: string[] = cpuRosterIds,
  spiralMode = false,
  maxOvr?: number
): PlayerCard | null {
  const blockedNormNames = new Set(
    allDraftedRosterIds
      .map((id) => playersMap[id]?.name)
      .filter((n): n is string => Boolean(n))
      .map(normalizePlayerName)
  );
  const posCounts: Record<Position, number> = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };
  const cpuOvrs: number[] = [];
  for (const id of cpuRosterIds) {
    const card = playersMap[id];
    if (card) {
      posCounts[card.pos] += 1;
      cpuOvrs.push(card.ovr);
    }
  }

  const valid = candidateIds
    .map((id) => playersMap[id])
    .filter((p): p is PlayerCard => {
      if (!p || blockedNormNames.has(normalizePlayerName(p.name))) return false;
      if (typeof maxOvr === 'number' && p.ovr > maxOvr) return false;
      if (spiralMode && !canDraftInSpiral(cpuOvrs, p.ovr)) return false;
      return true;
    });

  if (valid.length === 0) return null;

  const slots: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const neededPosPenalty = (p: PlayerCard) => {
    const playable = slots.filter((s) => canPlayPosition(p, s));
    // Penalty matches the least-crowded position the player can legitimately cover
    return Math.min(...playable.map((s) => posCounts[s]));
  };

  return [...valid].sort((a, b) => {
    const scoreA = a.ovr - neededPosPenalty(a) * 4;
    const scoreB = b.ovr - neededPosPenalty(b) * 4;
    return scoreB - scoreA;
  })[0];
}
