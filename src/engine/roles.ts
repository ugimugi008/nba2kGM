import {getPositionMismatchPenalty} from '../data/positions';
import type {PlayerCard,TeamLineup} from '../types/game';
import {attributesOf} from './playerAttributes';
import {tendencies} from './tendencies';

export const duties={
  first:['First option','Takes the largest share of scoring opportunities.'],
  second:['Second option','Gets more attempts, especially when the first option sits.'],
  playmaker:['Primary playmaker','Initiates screens and distributes the ball.'],
  stopper:['Defensive stopper','Guards their top scoring threat before switches.'],
  sixth:['Sixth man','First bench priority and extra shots with the reserves.'],
  closer:['Closer','Prioritized for the final four minutes and late shots.'],
  glass:['Rebounding specialist','Crashes the glass more often and runs fewer breaks.'],
  spot:['Spot-up shooter','Looks for assisted threes and creates less off the dribble.'],
};
export type Duty=keyof typeof duties;
export type Roles=Partial<Record<Duty,string>>;
export const dutyKeys=Object.keys(duties) as Duty[];

export function cleanRoles(l:TeamLineup,raw:unknown,roster=[...l.starters,...l.bench]):Roles {
  const out:Roles={};
  if(!raw||typeof raw!=='object') return out;
  for(const key of dutyKeys){
    const id=(raw as Roles)[key];
    if(typeof id!=='string'||!roster.includes(id)||!(l.minutes[id]>0)||
       !(key==='sixth'?l.bench:[...l.starters,...l.bench]).includes(id)) continue;
    if(key==='second' && id===out.first) continue;
    out[key]=id;
  }
  return out;
}

export function suggestRoles(l:TeamLineup,cards:Record<string,PlayerCard>):Roles {
  const active=[...l.starters,...l.bench].filter(id=>cards[id]&&l.minutes[id]>0);
  const best=(score:(c:PlayerCard)=>number,ids=active)=>[...ids].sort((a,b)=>score(cards[b])-score(cards[a]))[0];
  const skill=(c:PlayerCard)=>attributesOf(c).values;
  const scoring=(c:PlayerCard)=>tendencies(c).scoring+Math.max(c.shooting,c.inside)*0.55;
  const first=best(scoring);
  const second=best(scoring,active.filter(id=>id!==first));
  return cleanRoles(l,{first,second,closer:first,
    playmaker:best(c=>skill(c).vision+skill(c).passAccuracy+skill(c).ballHandle),
    stopper:best(c=>skill(c).perimeterD+c.defense),
    sixth:best(scoring,active.filter(id=>l.bench.includes(id))),
    glass:best(c=>c.rebounding,active.filter(id=>cards[id].rebounding>=78)),
    spot:best(c=>skill(c).threePoint,active.filter(id=>id!==first&&cards[id].threePtTendency>=35&&skill(cards[id]).threePoint>=78)),
  });
}

// Score the complementary skills of the actual unit, independently of overall.
export function fitReport(unit:PlayerCard[]){
  const a=unit.map(c=>attributesOf(c).values);
  const avg=(values:number[])=>values.reduce((x,y)=>x+y,0)/Math.max(1,values.length);
  const best=(values:number[])=>Math.max(0,...values);
  const score=(n:number)=>Math.round(Math.max(0,Math.min(99,n)));
  const shooters=unit.filter((c,i)=>a[i].threePoint>=78&&c.threePtTendency>=30).length;
  const handlers=a.map(x=>(x.ballHandle+x.vision+x.passAccuracy)/3);
  const creators=unit.filter((c,i)=>a[i].ballHandle>=82&&tendencies(c).scoring>=21).length;
  const interior=best(a.map(x=>(x.interiorD+x.block)/2));
  const metrics={
    'Spacing':score(30+shooters*16),
    'Rim pressure':score(best(a.map(x=>x.finishing))*0.55+avg(a.map(x=>x.finishing))*0.45),
    'Creation':score(best(handlers)*0.6+best(a.map(x=>(x.ballHandle+x.midRange)/2))*0.4),
    'Ball movement':score(avg(a.map(x=>(x.passAccuracy+x.vision)/2))+6-Math.max(0,creators-2)*7),
    'Ball security':score(best(handlers)*0.6+avg(handlers)*0.4),
    'Perimeter defense':score(avg(a.map(x=>x.perimeterD))),
    'Rim protection':score(interior),
    'Rebounding':score(avg(a.map(x=>x.defReb))*0.6+best(a.map(x=>x.offReb))*0.4),
  };
  const notes:string[]=[];
  if(shooters<2) notes.push('Add a second shooter to open driving lanes.');
  if(best(handlers)<76) notes.push('Keep a reliable ball handler on the floor.');
  if(interior<72) notes.push('Add a rim protector to contest drives.');
  if(creators>=3) notes.push('Stagger your high-usage creators to free up touches.');
  if(metrics['Perimeter defense']<69) notes.push('Add a perimeter defender to contain guards.');
  if(metrics.Rebounding<70) notes.push('Bring in a rebounder to finish defensive possessions.');
  return {metrics,notes,creators};
}

// Compare position changes and bench promotions, preserving the minutes of each slot.
export function optimizeFit(lineup:TeamLineup,cards:Record<string,PlayerCard>):TeamLineup {
  const ids=[...lineup.starters,...lineup.bench];
  if(lineup.starters.length!==5||ids.some(id=>!cards[id])) return lineup;
  const minutes=ids.map(id=>lineup.minutes[id]??0);
  const slots=['PG','SG','SF','PF','C'] as const;
  function score(){
    const five=ids.slice(0,5).map(id=>cards[id]);
    const {metrics,creators}=fitReport(five);
    const talent=five.reduce((sum,c,i)=>sum+c.ovr-4*getPositionMismatchPenalty(c,slots[i]),0)/5;
    const bench=ids.slice(5,10).map(id=>cards[id]);
    const depth=bench.length===5 ? fitReport(bench).metrics['Ball security'] : 0;
    return talent*0.36+Object.values(metrics).reduce((s,n)=>s+n,0)*0.075+depth*0.04
      - Math.max(0,creators-2)*1.6;
  }
  for(let pass=0;pass<8;pass++){
    let best=score(),from=-1,to=-1;
    for(let i=0;i<5;i++)for(let j=i+1;j<ids.length;j++){
      [ids[i],ids[j]]=[ids[j],ids[i]];
      const trial=score();
      if(trial>best+0.001){best=trial;from=i;to=j}
      [ids[i],ids[j]]=[ids[j],ids[i]];
    }
    if(from===-1) break;
    [ids[from],ids[to]]=[ids[to],ids[from]];
  }
  const next={...lineup,starters:ids.slice(0,5),bench:ids.slice(5),minutes:Object.fromEntries(ids.map((id,i)=>[id,minutes[i]]))};
  return {...next,roles:cleanRoles(next,lineup.roles)};
}
