// Exercise generated handlers without contacting a configured production store.
import assert from 'node:assert/strict';
for (const key of ['KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','REDIS_URL','KV_URL','VERCEL']) delete process.env[key];
const {default:party}=await import('../api/party.js');
const {default:health}=await import('../api/health.js');
async function invoke(handler,query,body,status=200){
  let result;
  const response={setHeader(){},end(text){result=text?JSON.parse(text):null}};
  await handler({method:body?'POST':'GET',query,body},response);
  assert.equal(response.statusCode,status,JSON.stringify(result?.error));
  return result;
}
const options={draftMode:'auction',seriesMode:'steal'};
const host='test-host',guest='test-guest';
const {room}=await invoke(party,{},{...options,hostToken:host},201);
const code=room.id;
await invoke(party,{code,action:'join'},{guestToken:guest});
await invoke(party,{code,action:'start'},{...options,playerToken:host});
const bid=(playerToken,step,action,status)=>invoke(party,{code,action:'auction'},{playerToken,step,action},status);
await bid(host,0,{kind:'nominate',id:'curry_2k16'});
await bid(guest,1,{kind:'bid',amount:37});
await bid(guest,1,{kind:'bid',amount:38},409);
await bid(host,2,{kind:'pass'});
const {room:next}=await invoke(party,{code});
assert.deepEqual(next.teamBRoster,['curry_2k16']);
assert.equal(next.auction.cash.B,163);
assert.equal(next.seriesMode,'steal');
await invoke(party,{code,since:String(next.rev)},null,204);
process.env.VERCEL='1';
assert.equal((await invoke(health,{})).ok,false);
await invoke(party,{code},null,503);
console.log('Generated party and health functions passed. Auction, polling and missing-storage handling verified.');
process.exit(0);
