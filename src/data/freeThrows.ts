import { PlayerCard } from '../types/game';

/** Season free-throw % (stored on each card as ftPct), with an estimate when missing. */
export function getPlayerFtPct(player: PlayerCard): number {
  if (typeof player.ftPct === 'number' && Number.isFinite(player.ftPct)) {
    return Math.max(35, Math.min(96, Math.round(player.ftPct)));
  }
  // No season FT% on the card (custom players and a few cards): estimate from shooting.
  const posPenalty = player.pos === 'C' ? -5 : player.pos === 'PF' ? -2 : 2;
  return Math.max(52, Math.min(92, Math.round(58 + (player.shooting - 55) * 0.65 + posPenalty)));
}
