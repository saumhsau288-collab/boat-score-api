import assert from 'node:assert/strict';
import {buildRoughIntegratedShadow as build} from './axis6-rough-integrated-shadow.mjs';
const base=[1,2,3,4,5,6].flatMap(a=>[1,2,3,4,5,6].filter(b=>b!==a).flatMap(b=>[1,2,3,4,5,6].filter(c=>c!==a&&c!==b).map(c=>[a,b,c]))).slice(0,10);
const rank=boats=>boats.map((boat,i)=>({boat,score:[60,58,50,45,35,30][i]}));
for(const [boats,group,max] of [[[2,1,3,4,5,6],'A',14],[[4,5,1,2,3,6],'B',14],[[4,2,3,1,5,6],'C',14]]){
 const r=rank(boats),before=JSON.stringify({base,r}),p=build(base,r);
 assert.equal(p.group,group);assert.ok(p.orders.length<=max);assert.equal(new Set(p.orders.map(t=>t.join('-'))).size,p.orders.length);
 assert.equal(JSON.stringify({base,r}),before);assert.deepEqual(build(base,r),p);
 assert.deepEqual(p.orders.slice(0,group==='A'?8:10),base.slice(0,group==='A'?8:10));
}
assert.equal(build(base,rank([1,2,3,4,5,6])),null);
assert.equal(build(base,[]),null);assert.equal(build([],rank([1,2,3,4,5,6])),null);
console.log('ROUGH_INTEGRATED_SHADOW_TEST_OK');


const {buildRoughMorningShadow}=await import('./axis6-rough-integrated-shadow.mjs');
const now=Date.parse('2027-01-02T09:10:00+09:00'),date='20270102';
const rows=Array.from({length:24},(_,i)=>({venue:1+Math.floor(i/12),race:1+i%12,collectionPhase:'morning_08',capturedAt:'2027-01-02T08:00:00+09:00',deadlineAt:'2027-01-02T12:00:00+09:00',rankedScores:rank([2,1,3,4,5,6])}));
const verify=()=>true,forecast=()=>({scenarioOrders:base});
assert.equal(buildRoughMorningShadow(rows,date,now,verify,forecast).rows.length,24);
assert.equal(buildRoughMorningShadow([...rows,rows[0]],date,now,verify,forecast).rows.length,23);
assert.equal(buildRoughMorningShadow(rows,date,now,()=>false,forecast).rows.length,0);
assert.equal(buildRoughMorningShadow(rows,date,Date.parse('2027-01-02T11:55:00+09:00'),verify,forecast).rows.length,0);
console.log('ROUGH_MORNING_SHADOW_TEST_OK');


const {freezeRoughMorningShadow,roughMorningShadowKey}=await import('./axis6-rough-integrated-shadow.mjs');
const store=new Map([['legacy','unchanged']]);let writes=0;
const kv={get:async k=>store.get(k),put:async(k,v)=>{writes++;store.set(k,v)}};
assert.deepEqual(await freezeRoughMorningShadow(kv,rows,date,now,verify,forecast),{status:'saved',selected:24});
const saved=store.get(roughMorningShadowKey(date));
assert.deepEqual(JSON.parse(saved),buildRoughMorningShadow(rows,date,now,verify,forecast));
assert.equal((await freezeRoughMorningShadow(kv,[],date,now,verify,forecast)).status,'already_saved');
assert.equal(store.get(roughMorningShadowKey(date)),saved);
assert.equal(store.get('legacy'),'unchanged');assert.equal(writes,1);
assert.equal((await freezeRoughMorningShadow(kv,rows,'20270101',now,verify,forecast)).status,'invalid_input');
console.log('ROUGH_MORNING_KV_TEST_OK');
