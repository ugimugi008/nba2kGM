import { PlayerCard } from '../types/game';
import { ALL_CARDS } from './cards';
import { TEAM_META } from './teams';
import { withSecondaryPositions } from './positions';

export { TEAM_META };

export const AVAILABLE_2K_YEARS = [
  2009, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027,
] as const;

/**
 * NBA 2K9, 2K12-2K27 and Classic player database.
 *
 * Cards live in src/data/cards/ (one file per 2K edition, classic cards by decade). Each card is
 * one player in one team-season: 2K overall + 5 core ratings (Inside, Shooting, Playmaking, Defense,
 * Rebounding), 3PT attempt tendency, season FT%, NBA ID and jersey.
 * Player-level facts live in one place each: eligible positions in positions.ts (by name),
 * photos in classicHeadshots.ts, team colors in teams.ts.
 */
export const BASE_PLAYERS: PlayerCard[] = ALL_CARDS.map(withSecondaryPositions);

export function getNbaHeadshotUrl(nbaId: string): string | null {
  if (!nbaId) return null;
  return `https://cdn.nba.com/headshots/nba/latest/260x190/${nbaId}.png`;
}

export const TEAM_COLORS: Record<string, { bg: string; accent: string }> = Object.fromEntries(
  Object.entries(TEAM_META).map(([abbr, meta]) => [abbr, { bg: meta.bg, accent: meta.accent }])
);
