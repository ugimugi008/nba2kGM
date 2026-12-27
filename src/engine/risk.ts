import type { PlayerCard, RoomState, Position } from '../types/game';
import { normalizePlayerName } from './spinDraft';

export const lanes = {
  Safe: [[80,85,100]],
  Risky: [[72,79,35],[80,85,40],[86,92,25]],
  Jackpot: [[69,76,50],[77,85,25],[86,92,15],[93,99,10]],
};
export type Lane = keyof typeof lanes;
type Perks = { insurance:boolean; double:boolean; scout:boolean; last:boolean };
const perks = ():Perks => ({insurance:true,double:true,scout:true,last:true});
export type RiskState = {
  A:Perks; B:Perks; step:number; offer:string[]; lane?:Lane;
  lastPick?:string;
};
export const newRisk = ():RiskState => ({A:perks(),B:perks(),step:0,offer:[]});
export type RiskAction = {kind:'roll';lane:Lane;double?:boolean;position?:Position}
  | {kind:'take';id:string} | {kind:'insurance'|'last'};

export function riskMove(room:RoomState,cards:Record<string,PlayerCard>,side:'A'|'B',step:number,action:RiskAction,rng=Math.random) {
  const state=room.risk;
  if (!state || room.draftMode!=='risk' || room.status!=='drafting' || state.step!==step ||
      room.draftOrder[room.pickIndex]!==side || !action) return 'Draft has changed. Check whose turn it is.';
  const roster=side==='A'?room.teamARoster:room.teamBRoster;
  const powers=state[side];
  const blocked=new Set([...room.teamARoster,...room.teamBRoster,...state.offer].map(id=>normalizePlayerName(cards[id].name)));
  const draw=(lane:Lane,position?:Position)=>{
    const pool=Object.values(cards).filter(c=>(!position||c.pos===position)&&!blocked.has(normalizePlayerName(c.name)));
    const bands=lanes[lane].map(([lo,hi,weight])=>({weight,candidates:pool.filter(c=>c.ovr>=lo&&c.ovr<=hi)})).filter(b=>b.candidates.length);
    let n=rng()*bands.reduce((t,b)=>t+b.weight,0);
    for (const band of bands) {
      n-=band.weight;
      if (n<0) {
        const card=band.candidates[Math.floor(rng()*band.candidates.length)];
        blocked.add(normalizePlayerName(card.name));
        return card.id;
      }
    }
  };
  if (action.kind==='roll' && !state.offer.length) {
    if (typeof action.lane!=='string'||!Object.hasOwn(lanes,action.lane)||
        (action.double&&!powers.double)||(action.position&&(!powers.scout||!['PG','SG','SF','PF','C'].includes(action.position))))
      return 'Invalid roll or spent perk.';
    const offer=[draw(action.lane,action.position)];
    if(action.double) offer.push(draw(action.lane,action.position));
    if(offer.some(id=>!id)) return 'Too few players at that position. Try another.';
    if(action.position) powers.scout=false;
    if(action.double) powers.double=false;
    state.offer=offer as string[];
    state.lane=action.lane;
  } else if(action.kind==='take' && state.offer.includes(action.id)){
    roster.push(action.id);
    state.lastPick=action.id;
    state.offer=[];
    delete state.lane;
    room.pickIndex++;
    if(room.pickIndex===26) room.status='lineup';
  } else if(state.offer.length && state.lane && (action.kind==='insurance'||action.kind==='last')){
    if(!powers[action.kind] || (action.kind==='last' && roster.length!==12)) return 'Perk unavailable.';
    const replacement=draw(action.kind==='last'?'Jackpot':state.lane);
    if(!replacement) return 'No replacement available.';
    powers[action.kind]=false;
    state.offer=[replacement];
    if(action.kind==='last') state.lane='Jackpot';
  } else return 'Choose one of the offered players.';
  state.step++;
}

export function riskCpu(room:RoomState,cards:Record<string,PlayerCard>,rng=Math.random):RiskAction {
  const state=room.risk!;
  const side=room.draftOrder[room.pickIndex];
  const ids=side==='A'?room.teamARoster:room.teamBRoster;
  const need=(pos:Position)=>!ids.some(id=>cards[id].pos===pos);
  if(!state.offer.length){
    const position=state[side].scout && ids.length>=6 ? (['PG','C','SF','SG','PF'] as Position[]).find(need):undefined;
    const lane=position?'Safe':ids.length<3?'Jackpot':rng()<0.45?'Safe':'Risky';
    return {kind:'roll',lane,position,double:lane==='Jackpot'&&state[side].double};
  }
  const value=(c:PlayerCard)=>c.ovr+(need(c.pos)?5:0);
  const best=state.offer.map(id=>cards[id]).sort((a,b)=>value(b)-value(a))[0];
  if(best.ovr<78 && state[side].insurance) return {kind:'insurance'};
  if(best.ovr<80 && ids.length===12 && state[side].last) return {kind:'last'};
  return {kind:'take',id:best.id};
}
