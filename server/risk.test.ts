import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_PLAYERS} from '../src/data/players';
import {createMemoryStorage} from './storage';
import {createPartyService} from './partyService';
import {riskCpu, riskMove, lanes, type Lane} from '../src/engine/risk';
import {createSeededRng,buildDefaultLineup} from '../src/engine/simEngine';
import {normalizePlayerName} from '../src/engine/spinDraft';

const cards=Object.fromEntries(BASE_PLAYERS.map(c=>[c.id,c]));
const tokens={A:'host-test',B:'guest-test'};
async function start(){
  const svc=createPartyService(createMemoryStorage());
  const code=(await svc.createRoom({hostToken:tokens.A,draftMode:'risk'})).room!.id;
  await svc.joinRoom(code,tokens.B);
  const r=(await svc.startDraft(code,tokens.A,{draftMode:'risk',seriesMode:'steal'})).room!;
  return {svc,r,code};
}
test('Risk It All checks turns, duplicates, power limits, free picks and role ownership',async()=>{
  const {svc,r,code}=await start();
  const roll={kind:'roll',lane:'Safe',double:true,position:'PG'} as const;
  assert.ok((await svc.risk(code,tokens.B,0,roll)).error);
  assert.ok((await svc.pickPlayer(code,tokens.A,'curry_2k16')).error);
  const offer=(await svc.risk(code,tokens.A,0,roll)).room!.risk!.offer;
  assert.equal(offer.length,2);
  assert.ok(offer.every(id=>cards[id].pos==='PG'&&cards[id].ovr>=80&&cards[id].ovr<=85));
  assert.ok((await svc.risk(code,tokens.A,0,roll)).error);
  assert.ok((await svc.risk(code,tokens.A,1,{kind:'take',id:'curry_2k16'})).error);
  assert.ok((await svc.risk(code,tokens.A,1,{kind:'last'})).error);
  let room=(await svc.risk(code,tokens.A,1,{kind:'insurance'})).room!;
  assert.ok(!offer.includes(room.risk!.offer[0]));
  assert.ok((await svc.risk(code,tokens.A,2,{kind:'insurance'})).error);
  const rng=createSeededRng(870);
  while(room.status==='drafting'){
    const side=room.draftOrder[room.pickIndex];
    const action=room.pickIndex===24 && room.risk!.offer.length && room.risk!.A.last ? {kind:'last' as const} : riskCpu(room,cards,rng);
    const result=await svc.risk(code,tokens[side],room.risk!.step,action);
    assert.ok(result.room,result.error);
    room=result.room;
  }
  assert.equal(room.status,'lineup');
  assert.equal(room.risk!.A.last,false);
  assert.equal(room.teamARoster.length,13);
  assert.equal(room.teamBRoster.length,13);
  assert.equal(new Set([...room.teamARoster,...room.teamBRoster].map(id=>normalizePlayerName(cards[id].name))).size,26);
  const lineup=buildDefaultLineup(room.teamARoster,cards);
  const first=lineup.starters[0];
  const saved=(await svc.lockLineup(code,tokens.A,{...lineup,roles:{first,second:first,sixth:first,spot:room.teamBRoster[0]}})).room!;
  assert.deepEqual(saved.teamALineup.roles,{first});
  assert.equal(r.seriesMode,'steal');
});
test('every advertised risk band is reachable at the stated boundaries',async()=>{
  const {r}=await start();
  for(const lane of Object.keys(lanes) as Lane[]){
    let n=0;
    for(const [lo,hi,w] of lanes[lane]){
      for(const p of [n+0.01,n+w-0.01]){
        const copy=structuredClone(r);
        assert.equal(riskMove(copy,cards,'A',0,{kind:'roll',lane},()=>p/100),undefined);
        const {ovr}=cards[copy.risk!.offer[0]];
        assert.ok(ovr>=lo&&ovr<=hi);
      }
      n+=w;
    }
    assert.equal(n,100);
  }
});
