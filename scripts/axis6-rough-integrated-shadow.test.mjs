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
