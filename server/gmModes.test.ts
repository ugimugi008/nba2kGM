import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYERS } from '../src/data/players';
import { budget, price, cpuBudget, cpuExchange, exchange } from '../src/engine/gmModes';
import { buildDefaultLineup, simulateMatchup } from '../src/engine/simEngine';
import { normalizePlayerName } from '../src/engine/spinDraft';
import { buildNewRoom, applyStart, applyJoin, applyPick, applyNextGame, applyLineup, applyExchange } from './partyLogic';
import type { RoomState } from '../src/types/game';

const cards = Object.fromEntries(BASE_PLAYERS.map(c=>[c.id,c]));
const pool = [...BASE_PLAYERS].sort((a,b)=>b.ovr-a.ovr);
const host='host-test', guest='guest-test';
function draft() {
  const r = buildNewRoom('ABCDEF',{hostToken:host,draftMode:'salary',seriesMode:'steal'}) as RoomState;
  assert.deepEqual(applyJoin(r,guest),{});
  assert.deepEqual(applyStart(r,host,{draftMode:'salary',seriesMode:'steal',draftOrder:['A','B']}),{});
  assert.equal(r.draftOrder.length,26);
  assert.ok(applyPick(r,host,'unknown-card').error);
  const names = new Set<string>();
  for(let i=0;i<26;i++){
    const roster = i%2 ? r.teamBRoster : r.teamARoster;
    const limit = i%2 ? cpuBudget(roster,cards) : budget(roster,id=>cards[id].ovr).max;
    const available = pool.filter(c=>!names.has(normalizePlayerName(c.name)));
    if(i===4) assert.ok(applyPick(r,host,available[0].id).error);
    const pick = available.find(c=>price(c.ovr)<=limit)!;
    assert.deepEqual(applyPick(r,i%2?guest:host,pick.id),{});
    names.add(normalizePlayerName(pick.name));
  }
  assert.equal(r.status,'lineup');
  for(const ids of [r.teamARoster,r.teamBRoster]){
    assert.equal(ids.length,13);
    assert.ok(budget(ids,id=>cards[id].ovr).left>=0);
  }
  return r;
}

test('Salary Cap reserves minimum salaries through the last pick',()=>{
  assert.equal(budget(['a','b'],()=>99).max,10);
  assert.equal(price(74),3);
  draft();
});

test('Steal or Protect verifies the result, protects three, swaps once and resets rotations',()=>{
  const r=draft();
  r.teamALineup=buildDefaultLineup(r.teamARoster,cards);
  r.teamBLineup=buildDefaultLineup(r.teamBRoster,cards);
  r.status='simulating';
  r.simSeed=908;
  const {winner}=simulateMatchup(r.teamARoster,r.teamALineup,r.teamBRoster,r.teamBLineup,cards,908);
  const [win,lose,wt,lt]=winner==='A'?[r.teamARoster,r.teamBRoster,host,guest] as const:[r.teamBRoster,r.teamARoster,guest,host] as const;
  applyNextGame(r,host,1,'A');
  applyNextGame(r,guest,1,winner==='A'?'B':'A');
  assert.equal(r.exchange?.winner,winner);
  assert.ok(applyLineup(r,wt,r.teamALineup).error);
  const protect=win.slice(0,3);
  assert.ok(applyExchange(r,lt,2,{protect}).error);
  assert.ok(applyExchange(r,wt,1,{protect}).error);
  assert.ok(applyExchange(r,wt,2,{protect:Array(3).fill(win[0])}).error);
  assert.deepEqual(applyExchange(r,wt,2,{protect}),{});
  assert.ok(applyExchange(r,lt,2,{take:win[0],give:lose[0]}).error);
  const move={take:win[5],give:lose[5]};
  assert.deepEqual(applyExchange(r,lt,2,move),{});
  assert.equal(win[5],move.give);
  assert.equal(lose[5],move.take);
  assert.equal(r.exchange,undefined);
  assert.equal(r.teamALineup.starters.length,0);
  assert.ok(applyExchange(r,lt,2,move).error);
});

test('Practice CPU protects its stars, respects a pass and trades after a loss',()=>{
  const r=draft();
  r.exchange={winner:'B'};
  cpuExchange(r,cards);
  assert.equal(r.exchange.protectedIds?.length,3);
  assert.equal(exchange(r,'A',{pass:true}),undefined);
  assert.ok(!r.exchange);
  r.exchange={winner:'A'};
  const protect=r.teamARoster.slice(-3);
  exchange(r,'A',{protect});
  cpuExchange(r,cards);
  assert.ok(!r.exchange);
  assert.ok(r.lastTrade);
  assert.ok(protect.every(id=>r.teamARoster.includes(id)));
});
