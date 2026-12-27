import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../src/data/players';
import { auctionCpu, maxBid } from '../src/engine/auction';
import { createSeededRng } from '../src/engine/simEngine';
import { normalizePlayerName } from '../src/engine/spinDraft';
import { createPartyService } from './partyService';
import { createMemoryStorage } from './storage';

const tokens={A:'host-123',B:'guest-456'};
const cards=Object.fromEntries(BASE_PLAYERS.map(c=>[c.id,c]));
test('26 sales in a party, stale bids, duplicate versions, reserves and Steal or Protect',async()=>{
  const svc=createPartyService(createMemoryStorage());
  const options={draftMode:'auction' as const,seriesMode:'steal' as const};
  const code=(await svc.createRoom({...options,hostToken:tokens.A})).room!.id;
  await svc.joinRoom(code,tokens.B);
  let r=(await svc.startDraft(code,tokens.A,options)).room!;
  const nominate={kind:'nominate' as const,id:'curry_2k16'};
  assert.equal(maxBid(r,'A'),188);
  assert.ok((await svc.auction(code,tokens.B,0,nominate)).error);
  assert.ok((await svc.pickPlayer(code,tokens.A,nominate.id)).error);
  await svc.auction(code,tokens.A,0,nominate);
  for(const amount of [1,1.5,189]){
    assert.ok((await svc.auction(code,tokens.B,1,{kind:'bid',amount})).error);
  }
  assert.ok((await svc.auction(code,tokens.B,0,{kind:'pass'})).error);
  r=(await svc.auction(code,tokens.B,1,{kind:'bid',amount:188})).room!;
  assert.equal(r.auction!.turn,'B');
  assert.equal(maxBid(r,'B'),1);
  const other=BASE_PLAYERS.find(c=>c.name===cards[nominate.id].name && c.id!==nominate.id)!;
  assert.ok((await svc.auction(code,tokens.B,2,{kind:'nominate',id:other.id})).error);
  const random=createSeededRng(921);
  while(r.status==='drafting'){
    const a=r.auction!;
    assert.ok(a.step<350);
    const result=await svc.auction(code,tokens[a.turn],a.step,auctionCpu(r,cards,random));
    assert.ok(result.room,result.error);
    r=result.room;
  }
  assert.equal(r.status,'lineup');
  assert.equal(r.seriesMode,'steal');
  assert.equal(r.teamARoster.length,13);
  assert.equal(r.teamBRoster.length,13);
  assert.equal(new Set(r.auction!.sales.map(x=>normalizePlayerName(cards[x.id].name))).size,26);
  for(const side of ['A','B'] as const){
    assert.ok(r.auction!.cash[side]>=0);
    assert.equal(r.auction!.sales.filter(x=>x.side===side).reduce((t,x)=>t+x.amount,0)+r.auction!.cash[side],200);
  }
});
