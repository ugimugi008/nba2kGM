import {useState} from 'react';
import type {RoomState,PlayerCard,Position} from '../types/game';
import {lanes,type Lane,type RiskAction} from '../engine/risk';
import {PlayerAvatar} from './PlayerAvatar';

interface Props {
  room:RoomState; side:'A'|'B'; cards:Record<string,PlayerCard>;
  act:(move:RiskAction)=>void; inspect:(c:PlayerCard)=>void;
}
export function RiskRoom({room,side,cards,act,inspect}:Props){
  const [double,setDouble]=useState(false);
  const [position,setPosition]=useState<Position|''>('');
  const state=room.risk!;
  const turn=room.draftOrder[room.pickIndex];
  const mine=turn===side;
  const own=side==='A'?room.teamARoster:room.teamBRoster;
  const rival=side==='B'?room.teamARoster:room.teamBRoster;
  const powers=state[side];
  const last=state.lastPick && cards[state.lastPick];
  const colors={Safe:'border-emerald-400/60 text-emerald-300',Risky:'border-orange-400/60 text-orange-300',Jackpot:'border-violet-400/60 text-violet-300'};
  const btn='bg-slate-800 border border-white/10 rounded-lg text-sm font-semibold px-4 py-3 disabled:opacity-40 hover:border-orange-300';
  return <main className="max-w-5xl mx-auto px-4 py-6 text-white space-y-5">
    <header className="space-y-2">
      <p className="uppercase text-xs font-bold tracking-widest text-orange-300">Risk It All · Pick {room.pickIndex+1} / 26</p>
      <h1 aria-live="polite" className="text-2xl font-bold">{mine?state.offer.length?'Choose your signing':'How much will you risk?':'Opponent picking…'}</h1>
      {last && <p className="text-sm text-slate-300">Last pick · {last.name} · {last.year} · {last.ovr} OVR</p>}
    </header>
    {!state.offer.length ? <>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(lanes) as Lane[]).map(lane=><button key={lane} type="button" disabled={!mine}
          onClick={()=>act({kind:'roll',lane,double,position:position||undefined})}
          className={'text-left rounded-xl border bg-[#131A26] p-5 space-y-3 hover:bg-slate-800 disabled:opacity-60 '+colors[lane]}>
          <span className="block text-xl font-bold">{lane}</span>
          {lanes[lane].map(([lo,hi,p])=><span key={lo} className="flex items-center justify-between text-sm tabular-nums">
            <span className="text-slate-200">{lo}–{hi} OVR</span><strong>{p}%</strong>
          </span>)}
          <span className="block text-sm font-semibold">Roll {double?'two':'one'} →</span>
        </button>)}
      </div>
      <p className="text-xs text-slate-400">Click a lane to commit. Each draw rolls a rating band, then a random available card in that band. Empty bands drop out and the remaining odds scale proportionally.</p>
      {mine && <div className="flex flex-wrap items-center gap-3">
        <label className={btn}><input type="checkbox" disabled={!powers.double} checked={double} onChange={e=>setDouble(e.target.checked)}/> Double Down · {powers.double?'choose between two':'used'}</label>
        <label className={btn}>Scout · <select value={position} disabled={!powers.scout} className="bg-slate-800" onChange={e=>setPosition(e.target.value as Position|'')}>
          <option value="">{powers.scout?'Any position':'Used'}</option>
          {['PG','SG','SF','PF','C'].map(p=><option key={p}>{p}</option>)}
        </select></label>
      </div>}
    </>:<section className="space-y-4">
      <div className="flex flex-wrap justify-center gap-4">{state.offer.map(id=>{
        const c=cards[id];
        return <div key={id} className={'w-full max-w-sm p-5 rounded-xl border bg-[#131A26] '+colors[state.lane!]}>
          <button className="flex w-full items-center text-left gap-3" onClick={()=>inspect(c)}>
            <PlayerAvatar player={c} size="md"/>
            <span className="flex-1 font-bold text-white">{c.name}<span className="block text-sm text-slate-300">{c.pos} · {c.teamAbbr} {c.year}</span></span>
            <strong className="text-3xl">{c.ovr}</strong>
          </button>
          {mine && <button className="mt-4 w-full rounded-lg bg-orange-600 py-3 text-white font-bold" onClick={()=>act({kind:'take',id})}>Draft player</button>}
        </div>;
      })}</div>
      {mine && <div className="flex justify-center gap-3 flex-wrap">
        <button className={btn} disabled={!powers.insurance} onClick={()=>act({kind:'insurance'})}>Insurance · {powers.insurance?'replace offer':'used'}</button>
        {own.length===12 && powers.last && <button className={btn} onClick={()=>act({kind:'last'})}>Last Chance · replace with Jackpot</button>}
      </div>}
    </section>}
    <p className="text-sm text-slate-400">Each perk works once. Scout fixes the position for your initial roll. Insurance discards the whole offer for one fresh card from the same lane. Last Chance gives a new Jackpot draw on your final pick.</p>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{[own,rival].map((ids,i)=>
      <section key={i} className="bg-[#131A26] rounded-xl p-4 space-y-2">
        <h2 className="font-semibold">{i?'Opponent':'Your team'} · {ids.length}/13</h2>
        {ids.map(id=><button key={id} className="flex w-full text-sm text-slate-300 hover:text-white justify-between" onClick={()=>inspect(cards[id])}>
          <span>{cards[id].pos} · {cards[id].name} ({cards[id].year})</span><strong>{cards[id].ovr}</strong>
        </button>)}
      </section>)}</div>
  </main>;
}
