import type { PlayerCard, RoomState } from '../types/game';
import { normalizePlayerName } from './spinDraft';
import { price } from './gmModes';

type Side = 'A' | 'B';
export interface Auction {
  cash: Record<Side,number>;
  turn: Side;
  nominator: Side;
  lot?: {id:string; leader:Side; amount:number};
  sales: {id:string; side:Side; amount:number}[];
  step: number;
}
export type AuctionAction = {kind:'nominate'; id:string} | {kind:'bid'; amount:number} | {kind:'pass'};
export const newAuction = (): Auction => ({cash:{A:200,B:200},turn:'A',nominator:'A',sales:[],step:0});
export const roster = (r:RoomState,s:Side) => s==='A'?r.teamARoster:r.teamBRoster;
export const maxBid = (r:RoomState,s:Side) => roster(r,s).length>=13?0:r.auction!.cash[s]-(12-roster(r,s).length);
const other = (s:Side) => s==='A'?'B':'A';

export function available(r:RoomState, cards:Record<string,PlayerCard>) {
  const taken = new Set([...r.teamARoster,...r.teamBRoster].map(id=>normalizePlayerName(cards[id].name)));
  return (c:PlayerCard)=>!taken.has(normalizePlayerName(c.name));
}

// Run the same state transitions in practice and on the party server.
export function auctionMove(r:RoomState, cards:Record<string,PlayerCard>, side:Side, step:number, action:AuctionAction) {
  const a=r.auction;
  if (!a || r.draftMode!=='auction' || r.status!=='drafting' || step!==a.step) return 'This auction has moved on.';
  if (side!==a.turn || !action || typeof action!=='object') return 'Wait for your turn.';
  if (!a.lot) {
    if (action.kind!=='nominate' || typeof action.id!=='string' || !Object.hasOwn(cards,action.id) ||
       !available(r,cards)(cards[action.id])) return 'Choose an available player.';
    a.lot={id:action.id,amount:1,leader:side};
  } else if (action.kind==='bid') {
    if (!Number.isInteger(action.amount) || action.amount<=a.lot.amount || action.amount>maxBid(r,side))
      return 'Raise the bid within your remaining budget.';
    a.lot.amount=action.amount;
    a.lot.leader=side;
  } else if (action.kind!=='pass') return 'Raise or pass.';
  a.step++;
  a.turn=other(side);
  if (action.kind==='pass' || maxBid(r,a.turn)<=a.lot.amount) {
    const {leader,id,amount}=a.lot;
    a.cash[leader]-=amount;
    roster(r,leader).push(id);
    a.sales.push({id,side:leader,amount});
    delete a.lot;
    r.pickIndex=a.sales.length;
    if (a.sales.length===26) r.status='lineup';
    a.nominator=maxBid(r,other(a.nominator))>0?other(a.nominator):a.nominator;
    a.turn=a.nominator;
  }
}

export function auctionCpu(r:RoomState,cards:Record<string,PlayerCard>,random=Math.random):AuctionAction {
  const a=r.auction!;
  const own=roster(r,a.turn);
  const need=(c:PlayerCard)=>own.some(id=>cards[id].pos===c.pos)?0:4;
  if (!a.lot) {
    const options=Object.values(cards).filter(available(r,cards));
    const score=(c:PlayerCard)=>c.ovr+need(c);
    options.sort((x,y)=>score(y)-score(x));
    return {kind:'nominate',id:options[Math.floor(random()*Math.min(8,options.length))].id};
  }
  const card=cards[a.lot.id];
  const limit=Math.min(maxBid(r,a.turn),Math.round(price(card.ovr)*1.1+need(card)+a.cash[a.turn]/(13-own.length)*0.28));
  if (limit<=a.lot.amount) return {kind:'pass'};
  return {kind:'bid',amount:Math.min(limit,a.lot.amount+Math.max(1,Math.ceil((limit-a.lot.amount)*0.42)))};
}
