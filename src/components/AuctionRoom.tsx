import { useState } from 'react';
import type {PlayerCard,RoomState} from '../types/game';
import {available,maxBid,roster,type AuctionAction} from '../engine/auction';
import {PlayerAvatar} from './PlayerAvatar';

interface Props {
  room:RoomState;
  side:'A'|'B';
  cards:Record<string,PlayerCard>;
  act:(action:AuctionAction)=>void;
  inspect:(player:PlayerCard)=>void;
}
export function AuctionRoom({room,side,cards,act,inspect}:Props) {
  const [query,search]=useState('');
  const [position,filter]=useState('All');
  const [count,show]=useState(30);
  const a=room.auction!;
  const name=(s:'A'|'B')=>s===side?'You':(s==='A'?room.hostName:room.guestName)||'Opponent';
  const mine=a.turn===side;
  const lot=a.lot;
  const cap=maxBid(room,side);
  const last=a.sales.at(-1);
  const options=lot?[]:Object.values(cards).filter(available(room,cards)).filter(c=>
    (position==='All'||c.pos===position) && [c.name,c.teamAbbr,c.year,c.editionLabel].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a,b)=>b.ovr-a.ovr);
  const button='rounded-lg bg-orange-600 hover:bg-orange-500 text-white px-4 py-3 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed';
  const player=(c:PlayerCard)=><button type="button" onClick={()=>inspect(c)} className="flex items-center gap-3 text-left flex-1 hover:text-orange-300">
    <PlayerAvatar player={c} size="md"/><span className="font-bold text-sm">{c.name}
    <span className="block text-xs font-normal text-slate-400">{c.pos} · {c.teamAbbr} {c.year} · {c.ovr} OVR</span></span></button>;
  return <main className="max-w-5xl mx-auto px-4 py-6 text-white space-y-4">
    <header><p className="text-orange-400 text-xs font-bold uppercase tracking-widest">Full roster auction · {a.sales.length}/26 sold</p>
      <h1 aria-live="polite" className="font-bold text-2xl mt-1">{mine?(lot?'Raise or pass':'Nominate a player for $1'):'Waiting for '+name(a.turn)}</h1>
      <p className="text-slate-400 text-sm">Alternate nominations. A pass closes the sale. Reserve $1 for each remaining spot. Uncontested bids win immediately.</p></header>
    <div className="grid grid-cols-2 gap-3">{(['A','B'] as const).map(s=>
      <details key={s} className="rounded-xl bg-[#131A26] border border-white/10 p-3">
        <summary className="cursor-pointer text-sm">{name(s)} · {roster(room,s).length}/13
          <strong className="block text-emerald-300 text-lg">&#36;{a.cash[s]} left</strong>
          <span className="text-slate-400">Max bid &#36;{maxBid(room,s)} · Roster</span></summary>
        {a.sales.filter(x=>x.side===s).map(x=><button key={x.id} onClick={()=>inspect(cards[x.id])} className="block text-left text-xs py-1.5 text-slate-200">{cards[x.id].pos} · {cards[x.id].name} · &#36;{x.amount}</button>)}
      </details>)}</div>
    {last && <p className="text-sm text-slate-300">Sold · {cards[last.id].name} to {name(last.side)} for &#36;{last.amount}</p>}
    {lot?<section className="rounded-xl p-5 space-y-5 bg-[#131A26] border border-orange-400/50">
      {player(cards[lot.id])}
      <p className="text-lg">{name(lot.leader)} · <strong className="text-3xl text-orange-300">&#36;{lot.amount}</strong></p>
      {mine && <form key={a.step} className="flex flex-wrap gap-2 items-center" onSubmit={e=>{
        e.preventDefault(); act({kind:'bid',amount:Number(new FormData(e.currentTarget).get('amount'))});
      }}>
        <input name="amount" required aria-label="Your bid" type="number" min={lot.amount+1} max={cap} step={1} defaultValue={lot.amount+1} className="w-24 rounded-lg bg-slate-950 p-3"/>
        <button className={button}>Raise bid</button>
        {[5,10].filter(n=>lot.amount+n<=cap).map(n=><button key={n} type="button" className="p-3 bg-slate-800 rounded-lg" onClick={()=>act({kind:'bid',amount:lot.amount+n})}>+&#36;{n}</button>)}
        <button type="button" className="px-4 py-3 border border-slate-500 rounded-lg" onClick={()=>act({kind:'pass'})}>Pass</button>
      </form>}
    </section>:<>
      <div className="flex gap-2"><input placeholder="Player, franchise or year" aria-label="Search players" value={query} onChange={e=>{search(e.target.value);show(30)}} className="min-w-0 flex-1 p-3 bg-slate-900 rounded-lg"/>
      <select aria-label="Position" value={position} onChange={e=>{filter(e.target.value);show(30)}} className="p-3 bg-slate-900 rounded-lg">{['All','PG','SG','SF','PF','C'].map(p=><option key={p}>{p}</option>)}</select></div>
      {!options.length && <p>No matching players. Try another search or position.</p>}
      <div className="grid md:grid-cols-2 gap-2">{options.slice(0,count).map(c=>
        <div key={c.id} className="flex gap-2 rounded-xl p-3 bg-[#131A26] items-center">{player(c)}
          <button className={button} disabled={!mine} onClick={()=>{act({kind:'nominate',id:c.id});search('');filter('All');show(30)}}>Open $1</button>
        </div>)}</div>
      {count<options.length && <button className={button} onClick={()=>show(count+30)}>Show more</button>}
    </>}
  </main>;
}
