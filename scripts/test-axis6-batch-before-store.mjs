import assert from 'node:assert/strict';
import {batchBeforeTargets,saveBatchBefore,readBatchBefore,batchBeforeTotals} from './axis6-batch-before-store.mjs';
const date='20261229',morningSavedAt='2026-12-28T23:00:00.000Z',deadlineAt='2026-12-29T02:00:00.000Z',capturedAt='2026-12-29T01:46:00.000Z';
const now=Date.parse(capturedAt)+60000;
const orders=Array.from({length:5},(_,i)=>i+2).flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10);
const p={venue:1,race:2,deadlineAt,orders};
const snap={date,savedAt:morningSavedAt,policy:'axis6_fit_threshold_v4',groups:{main:[p],hole:[p],rough:[p]},comparisonGroups:{hole:[p],rough:[p]}};
const targets=batchBeforeTargets(snap,{date,savedAt:morningSavedAt,rows:[p]},date);
assert.deepEqual(targets.map(t=>t.category),['main','hole','rough','v4hole','v4rough','ichigeki']);
const evidence={date,venue:1,race:2,deadlineAt,capturedAt,source:'https://www.boatrace.jp/owpc/pc/race/beforeinfo?hd=20261229&jcd=01&rno=2',exhibition:{verified:true,rows:Array.from({length:6},(_,i)=>({boat:i+1,exhibitionTime:6.8}))},start:{verified:true,rows:Array.from({length:6},(_,i)=>({boat:i+1,course:i+1}))}};
const map=new Map(),kv={get:async k=>map.get(k)??null,put:async(k,v)=>map.set(k,v)};
let generated=0;const generate=()=>{generated++;return {model:'test_only',orders};};
for(const t of targets){
 assert.equal((await saveBatchBefore(kv,t,evidence,generate,()=>now)).status,'saved');
 assert.deepEqual((await readBatchBefore(kv,t,now)).orders,orders);
 assert.equal((await saveBatchBefore(kv,t,evidence,generate,()=>now)).status,'exists');
}
assert.equal(generated,6);assert.equal(map.size,6);assert.deepEqual(snap.groups.main[0].orders,orders);
assert.equal((await saveBatchBefore(kv,targets[0],evidence,generate,()=>Date.parse(deadlineAt))).status,'not_eligible');
assert.equal((await saveBatchBefore(kv,targets[0],{...evidence,race:3},generate,()=>now)).status,'not_eligible');
assert.equal((await saveBatchBefore(kv,targets[0],{...evidence,exhibition:{verified:false}},generate,()=>now)).status,'not_eligible');
assert.equal(await readBatchBefore(kv,{...targets[0],morningSavedAt:'2026-12-28T23:01:00.000Z'},now),null);
const settled={...p,status:'settled',actual:orders[0],payout:3000,before:{orders}};
const t=batchBeforeTotals([settled,{...settled,before:null},{...settled,status:'excluded'},{...settled,status:'pending'}]);
assert.equal(t.morning.payout,6000);assert.equal(t.before.payout,3000);assert.equal(t.combined.payout,6000);assert.equal(t.combined.stake,2000);assert.equal(t.combined.roi,300);assert.equal(t.combined.hit,1);assert.equal(t.missing,1);assert.equal(t.excluded,1);assert.equal(t.pending,1);
console.log('AXIS6_BATCH_BEFORE_STORE_OK');
