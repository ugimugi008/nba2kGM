import type {PlayerCard} from '../types/game';
import {getSeasonStats} from '../data/seasonStats';
import {attributesOf} from './playerAttributes';

const clamp = (n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));

// Estimates, not tracking data. Blend small samples toward the card's skill profile.
function derive(c:PlayerCard) {
  const a=attributesOf(c).values;
  const line=getSeasonStats(c.id);
  const w=Math.min(1,(line?.gp??0)/35);
  const blend=(actual:number|undefined|null,fallback:number)=>fallback+((actual??fallback)-fallback)*w;
  const scoring=blend(line?.ppg,Math.max(4,(c.ovr-65)*0.83));
  const assists=blend(line?.apg,Math.max(0,(a.vision-50)/6));
  const boards=blend(line?.rpg,Math.max(1,(c.rebounding-35)/6));
  const volume=blend(line?.threePa,c.threePtTendency/13);
  const creation=clamp((a.ballHandle-68)/28,0,1);
  const gravity=c.threePtTendency>3 ? clamp((volume-3)/6,0,1)*clamp((a.threePoint-70)/20,0,1) : 0;
  const big=c.pos==='PF'||c.pos==='C';
  const hub=big && assists>=4.5;
  const spot=volume>=3 && assists<3.5 && scoring<25;
  const glass=boards>=9 && scoring<13;
  const driver=a.finishing>=85 && creation>0.48 && volume<6;
  const role=hub?'Playmaking big':glass?'Glass cleaner':spot?'Catch-and-shoot wing':
    gravity>0.6?'Movement shooter':assists>=7?'Lead facilitator':
    big && a.postControl>=80?'Post scorer':driver?'Slasher':
    scoring>=20?'Shot creator':big?'Interior finisher':creation>0.5?'Secondary handler':'Off-ball finisher';
  return {
    role, scoring, assists, boards, volume, gravity,
    usage:clamp(1+(scoring-15)*0.019-(glass?0.1:0),0.63,1.32),
    pass:clamp(0.74+assists*0.069+(hub?0.18:0),0.75,1.65),
    rebound:clamp(0.83+boards*0.027,0.85,1.31),
    assisted:spot?0.14:hub?0.06:0.05-creation*0.13,
    drive:driver?0.12:big?0:clamp((a.finishing-a.midRange)*0.003,-0.09,0.08),
    contact:clamp((scoring-14)*0.001+(driver?0.012:0)+(a.strength-75)*0.00025,-0.012,0.032),
    three:c.threePtTendency<=3?1:clamp(0.87+volume*0.033,0.88,1.22),
    transition:clamp(1+(a.speed-75)*0.007+(driver?0.14:0),0.75,1.32),
  };
}
const cache=new WeakMap<PlayerCard,ReturnType<typeof derive>>();
export function tendencies(card:PlayerCard) {
  let p=cache.get(card);
  if (!p) { p=derive(card); cache.set(card,p); }
  return p;
}
