import type {TeamLineup,PlayerCard} from '../types/game';
import {optimizeFit,cleanRoles,dutyKeys,duties,fitReport,suggestRoles,type Roles} from '../engine/roles';

export function RotationRoles({lineup,cards,change}:{lineup:TeamLineup;cards:Record<string,PlayerCard>;change:(l:TeamLineup)=>void}){
  const roles=cleanRoles(lineup,lineup.roles);
  const set=(next:Roles)=>change({...lineup,roles:cleanRoles(lineup,next)});
  const active=[...lineup.starters,...lineup.bench].filter(id=>cards[id]&&lineup.minutes[id]>0);
  const bench=lineup.bench.filter(id=>active.includes(id)).sort((x,y)=>lineup.minutes[y]-lineup.minutes[x]).slice(0,5);
  const units=[lineup.starters,bench];
  return <section className="rounded-xl bg-[#131A26] border border-white/10 p-4 space-y-4 text-white">
    <div className="flex flex-wrap gap-3 items-center">
      <h2 className="font-bold text-lg flex-1">Player roles</h2>
      <button disabled={lineup.locked} className="rounded-lg px-3 py-2 text-sm bg-emerald-700 disabled:opacity-50" onClick={()=>change(optimizeFit(lineup,cards))}>Optimize fit</button>
      <button disabled={lineup.locked} className="rounded-lg px-3 py-2 text-sm bg-slate-800 disabled:opacity-50" onClick={()=>set({})}>Clear roles</button>
      <button disabled={lineup.locked} className="rounded-lg px-3 py-2 text-sm bg-orange-600 disabled:opacity-50" onClick={()=>set(suggestRoles(lineup,cards))}>Suggest roles</button>
    </div>
    <p className="text-xs text-slate-400">Optimize fit reorders the rotation and keeps minutes with each slot. Only players with minutes qualify. A player can carry multiple duties except both scoring options. Leave any role on Auto for normal coaching decisions.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{dutyKeys.map(k=>
      <label key={k} className="text-sm font-semibold">{duties[k][0]}
        <select disabled={lineup.locked} className="block w-full rounded-lg p-2 my-1 bg-slate-950 text-sm" value={roles[k]??''}
          onChange={e=>set({...roles,[k]:e.target.value})}>
          <option value="">Auto</option>
          {active.filter(id=>(k!=='sixth'||lineup.bench.includes(id))&&(k!=='first'||id!==roles.second)&&(k!=='second'||id!==roles.first)).map(id=>
            <option key={id} value={id}>{cards[id].name}</option>)}
        </select>
        <span className="font-normal text-xs text-slate-400">{duties[k][1]}</span>
      </label>)}</div>
    <div className="grid sm:grid-cols-2 gap-4">{units.map((ids,i)=>{
      const {metrics,notes}=fitReport(ids.map(id=>cards[id]).filter(Boolean));
      return <div key={i} className="bg-slate-950/60 rounded-lg p-4 space-y-2">
        <h3 className="font-bold">{i?'Bench fit · top minutes':'Starter fit'}</h3>
        {ids.length<5?<p className="text-xs text-slate-400">Fewer than five active reserves. Stagger your starters to support the bench.</p>:<>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">{Object.entries(metrics).map(([key,v])=>
            <div key={key} className="text-xs"><div className="flex justify-between">{key}<strong>{v}</strong></div>
              <div className="h-1 mt-1 bg-slate-800 rounded"><div className={v<70?'bg-amber-400 h-full':'bg-emerald-400 h-full'} style={{width:v+'%'}}/></div>
            </div>)}</div>
          {notes.map(n=><p key={n} className="text-xs text-amber-200">{n}</p>)}
        </>}
      </div>;
    })}</div>
  </section>;
}
