import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_PLAYERS} from '../data/players';
import {tendencies} from './tendencies';
import {simulateMatchup,buildDefaultLineup} from './simEngine';
import {BALANCED_PLAN,normalizePlan,planFeedback,OFFENSE_TEXT} from './gamePlan';

const cards=Object.fromEntries(BASE_PLAYERS.map(c=>[c.id,c]));
test('season profiles separate high-volume shooters, off-ball wings and passing centers',()=>{
  for(const c of BASE_PLAYERS) for(const v of Object.values(tendencies(c)))
    if(typeof v==='number') assert.ok(Number.isFinite(v),c.id);
  assert.ok(tendencies(cards.curry_2k16).gravity>0.7);
  assert.ok(tendencies(cards.klay_2k16).assisted>tendencies(cards.curry_2k16).assisted);
  assert.ok(tendencies(cards.jokic_2k25).pass>tendencies(cards.shaq_01).pass);
});
test('new tactical matchups affect seeded possessions and give halftime feedback',()=>{
  const ids=(team:string)=>BASE_PLAYERS.filter(c=>c.year===2016&&c.teamAbbr===team).map(c=>c.id);
  const a=ids('GSW'),b=ids('CLE');
  const la=buildDefaultLineup(a,cards),lb=buildDefaultLineup(b,cards);
  const base=simulateMatchup(a,la,b,lb,cards,876);
  const first=(r:typeof base)=>r.events.filter(e=>e.quarter<=2).map(e=>[e.scoreA,e.scoreB,e.headline]);
  const pairs=[['pnr','drop'],['motion','switch'],['iso','box'],['fiveOut','zone'],['hub','blitz']] as const;
  for(const [offense,defense] of pairs){
    la.halftimePlan={...BALANCED_PLAN,offense};
    lb.halftimePlan={...BALANCED_PLAN,defense};
    assert.deepEqual(normalizePlan(la.halftimePlan),la.halftimePlan);
    assert.deepEqual(normalizePlan(lb.halftimePlan),lb.halftimePlan);
    const g=simulateMatchup(a,la,b,lb,cards,876);
    assert.deepEqual(first(g),first(base));
    assert.ok(g.events.some(e=>e.quarter>2&&e.subtext.includes(OFFENSE_TEXT[offense].label)));
    assert.ok(planFeedback(g,'A').some(line=>line.includes(OFFENSE_TEXT[offense].label)));
    assert.notDeepEqual(g.finalBoxScores,base.finalBoxScores);
  }
});
