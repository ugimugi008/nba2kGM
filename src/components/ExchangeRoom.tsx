import { useState } from 'react';
import type { PlayerCard, RoomState } from '../types/game';
import type { Move } from '../engine/gmModes';
import { PlayerAvatar } from './PlayerAvatar';

interface Props {
  room: RoomState;
  side: 'A' | 'B';
  cards: Record<string, PlayerCard>;
  submit: (move: Move) => void;
}

export function ExchangeRoom({ room, side, cards, submit }: Props) {
  const [keep,setKeep] = useState<string[]>([]);
  const [take,setTake] = useState('');
  const [give,setGive] = useState('');
  const {winner,protectedIds} = room.exchange!;
  const won = winner === side;
  const picking = !protectedIds;
  const myTurn = picking === won;
  const theirs = side === 'A' ? room.teamBRoster : room.teamARoster;
  const mine = side === 'A' ? room.teamARoster : room.teamBRoster;
  const toggle = (id:string) => setKeep(ids => ids.includes(id) ? ids.filter(x=>x!==id) : [...ids,id]);
  const list = (ids:string[], selected:string[], click:(id:string)=>void) =>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {[...ids].sort((a,b)=>cards[b].ovr-cards[a].ovr).map(id=>{
        const card = cards[id];
        const locked = protectedIds?.includes(id);
        const active = selected.includes(id);
        return <button key={id} type="button" onClick={()=>click(id)} aria-pressed={active}
          disabled={locked || (picking && !active && keep.length===3)}
          className="flex items-center gap-3 p-3 text-left rounded-xl border border-white/10 bg-[#131A26] hover:border-orange-400 aria-pressed:border-emerald-400 aria-pressed:bg-emerald-900/40 disabled:opacity-50">
          <PlayerAvatar player={card} size="md"/>
          <span className="flex-1 text-sm font-semibold">{card.name}
            <span className="block text-xs text-slate-400">{card.pos} · {card.teamAbbr} {card.year}</span>
          </span>
          {locked ? <span className="text-xs">Protected</span> : active ? <span className="text-emerald-300">✓</span> : null}
          <strong className="text-orange-300">{card.ovr}</strong>
        </button>;
      })}
    </div>;
  return <main className="max-w-6xl mx-auto px-4 py-6 space-y-5 text-white">
    <header className="space-y-2">
      <p className="text-orange-400 text-xs uppercase tracking-widest font-bold">Steal or Protect · Before game {room.gameNumber}</p>
      <h1 className="text-2xl font-bold">{myTurn ? picking ? 'Protect three players' : 'Make a one-for-one trade' : 'Waiting for your opponent'}</h1>
      <p className="text-slate-300 text-sm">{room.hostName} {room.teamAWins} – {room.teamBWins} {room.guestName}</p>
      <p className="text-slate-300">{myTurn ? picking ? 'You won. Everyone else is available for one swap.' : 'Choose a player to take and one to send back, or keep your team.' :
        picking ? 'The winner is protecting three players. You pick next.' : 'Your opponent can make one trade or pass.'}</p>
    </header>
    {protectedIds && <p className="text-sm text-emerald-300">Protected · {protectedIds.map(id=>cards[id].name).join(' · ')}</p>}
    {myTurn && <>
      {picking ? list(mine,keep,toggle) : <>
        <h2 className="font-bold">1 · Take from their team</h2>
        {list(theirs,[take],setTake)}
        <h2 className="font-bold">2 · Send from your team</h2>
        {list(mine,[give],setGive)}
      </>}
      <div className="sticky bottom-2 rounded-xl bg-slate-900 border border-white/20 p-3 flex items-center flex-wrap gap-3 shadow-xl">
        <p className="flex-1 text-sm">{picking ? keep.length+' / 3 protected' : (cards[take]?.name ?? 'Choose a player')+' for '+(cards[give]?.name ?? 'your player')}</p>
        {!picking && <button type="button" className="text-sm p-2 text-slate-200" onClick={()=>submit({pass:true})}>Pass</button>}
        <button type="button" className="bg-orange-600 rounded-lg px-4 py-3 font-bold text-sm disabled:opacity-40"
          disabled={picking ? keep.length!==3 : !take || !give}
          onClick={()=>submit(picking ? {protect:keep} : {take,give})}>
          {picking ? 'Lock protection' : 'Confirm trade'}
        </button>
      </div>
    </>}
  </main>;
}
