import type { RoomState, PlayerCard } from '../types/game';

export const CAP = 150;
export const MINIMUM = 3;
// Salaries in millions, indexed by overall from 75 to 99.
const salaries = [4,5,6,7,7,8,9,10,11,12,14,16,18,20,22,24,26,28,30,33,36,40,46,49,55];
export const price = (ovr: number) => ovr < 75 ? MINIMUM : salaries[Math.min(99, Math.round(ovr)) - 75];
export function budget(roster: string[], rating: (id: string) => number) {
  const left = CAP - roster.reduce((s,id) => s + price(rating(id)), 0);
  const spots = 13 - roster.length;
  return {left, spots, max: spots <= 0 ? 0 : left - MINIMUM * (spots - 1)};
}

// Spread the CPU's spending across the rotation, keeping room for a second option.
export function cpuBudget(roster: string[], cards: Record<string, PlayerCard>) {
  const {max,left,spots} = budget(roster,id => cards[id].ovr);
  const weight = [3.7, 2.6, 2.1, 1.8, 1.6, 1.4, 1.3, 1.2][roster.length] ?? 1;
  return Math.min(max, Math.max(MINIMUM, Math.floor(left / spots * weight)));
}

export type Move = { protect: string[] } | { take: string; give: string } | { pass: true };
export function exchange(room: RoomState, side: 'A'|'B', move: Move): string | undefined {
  const stage = room.exchange;
  if (!stage || room.status !== 'lineup' || room.seriesMode !== 'steal' || !move || typeof move !== 'object')
    return 'No exchange is active.';
  const win = stage.winner === 'A' ? room.teamARoster : room.teamBRoster;
  const lose = stage.winner === 'A' ? room.teamBRoster : room.teamARoster;
  if (!stage.protectedIds) {
    if (side !== stage.winner || !('protect' in move) || !Array.isArray(move.protect) ||
        move.protect.length !== 3 || new Set(move.protect).size !== 3 || !move.protect.every(id => win.includes(id)))
      return 'The winner must protect three different players.';
    stage.protectedIds = [...move.protect];
    return;
  }
  if (side === stage.winner) return 'Only the losing team can make a trade.';
  if ('pass' in move && move.pass === true) {
    delete room.exchange;
    return;
  }
  if (!('take' in move) || !win.includes(move.take) || !lose.includes(move.give) || stage.protectedIds.includes(move.take))
    return 'Choose one available player and one of your own.';
  win[win.indexOf(move.take)] = move.give;
  lose[lose.indexOf(move.give)] = move.take;
  room.lastTrade = {take: move.take, give: move.give, game: room.gameNumber};
  // Rebuild rotations on the next visit to Lineup Lab.
  room.teamALineup = {starters:[],bench:[],minutes:{},locked:false};
  room.teamBLineup = {starters:[],bench:[],minutes:{},locked:false};
  delete room.exchange;
}

export function cpuExchange(room: RoomState, cards: Record<string, PlayerCard>) {
  const stage = room.exchange;
  if (!stage) return;
  const ranked = (ids: string[]) => [...ids].sort((a,b) => cards[b].ovr - cards[a].ovr);
  const own = ranked(room.teamBRoster);
  if (stage.winner === 'B' && !stage.protectedIds)
    return exchange(room,'B',{protect:own.slice(0,3)});
  if (stage.winner === 'A' && stage.protectedIds) {
    const take = ranked(room.teamARoster).find(id => !stage.protectedIds!.includes(id));
    const give = own[own.length-1];
    return exchange(room,'B',take && cards[take].ovr > cards[give].ovr ? {take,give} : {pass:true});
  }
}
