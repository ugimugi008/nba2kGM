import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_PLAYERS} from '../data/players';
import {buildDefaultLineup,simulateMatchup,computeUnitFit} from './simEngine';
import {cleanRoles,optimizeFit,suggestRoles} from './roles';
import {attributesOf} from './playerAttributes';
const cards=Object.fromEntries(BASE_PLAYERS.map(c=>[c.id,c]));
const team=(abbr:string)=>BASE_PLAYERS.filter(c=>c.year===2016&&c.teamAbbr===abbr).map(c=>c.id);
const a=team('GSW'),b=team('CLE');
test('role suggestions and fit optimization preserve the roster and minute slots',()=>{
  const l=buildDefaultLineup(a,cards);
  const next=optimizeFit(l,cards);
  assert.deepEqual([...next.starters,...next.bench].sort(),[...a].sort());
  assert.equal(Object.values(next.minutes).reduce((x,y)=>x+y,0),240);
  const roles=suggestRoles(next,cards);
  assert.notEqual(roles.first,roles.second);
  assert.ok(next.bench.includes(roles.sixth!));
  assert.deepEqual(cleanRoles(next,{sixth:next.starters[0],closer:'missing'}),{});
});
test('a first option gets more field goal attempts over paired seeds',()=>{
  const la=buildDefaultLineup(a,cards), lb=buildDefaultLineup(b,cards);
  const shots=(seed:number,first?:string)=>simulateMatchup(a,{...la,roles:{first}},b,lb,cards,seed).finalBoxScores.find(x=>x.playerId==='klay_2k16')!.fga;
  let delta=0;
  for(let seed=1;seed<=30;seed++) delta+=shots(seed,'klay_2k16')-shots(seed);
  assert.ok(delta>30,String(delta));
});
test('fit rewards spacing and creation even when the other unit has higher OVR',()=>{
  const unit=(ids:string[],ovr:number)=>computeUnitFit(ids.map(id=>({card:{...cards[id],ovr},a:attributesOf(cards[id]).values})));
  const mixed=unit(['curry_2k16','klay_2k16','kawhi_2k19','duncan_03','shaq_01'],85);
  const crowded=unit(['duncan_03','shaq_01','garnett_04','k16_bogut_gsw','giannis_2k25'],95);
  assert.ok(mixed.spacingDelta>crowded.spacingDelta);
  assert.ok(mixed.shotQualityDelta>crowded.shotQualityDelta);
});
