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
const {applyBatchBeforeDeadlines,batchBeforePrediction,readBatchBeforeDay,publishBatchBeforeDay,batchBeforeComparison,batchBeforeId}=await import('./axis6-batch-before-store.mjs');
const all=Array.from({length:6},(_,i)=>i+1).flatMap(a=>Array.from({length:6},(_,i)=>i+1).filter(b=>b!==a).flatMap(b=>Array.from({length:6},(_,i)=>i+1).filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const morning={scenarioOrders:all},revised={scenarioOrders:[...all].reverse(),phase:'before',coverage:{exhibition:true,course:true}};
const incoming={};for(const target of targets){
 const before=await readBatchBefore(kv,target,now);incoming[batchBeforeId(target)]=before;
 const candidate=batchBeforePrediction(target,morning,revised);
 if(target.category==='ichigeki'){assert.equal(candidate,null);continue;} // synthetic morning ticket here has only boat 1
 assert.equal(candidate.orders.length,10);assert.ok(candidate.orders.every(x=>x[0]===1));assert.notDeepEqual(candidate.orders,orders);
}
const ichigeki={...targets[5],orders:all.filter(t=>t[0]===2).slice(0,10)};
assert.ok(batchBeforePrediction(ichigeki,morning,revised).orders.every(t=>t[0]===2));
assert.equal(batchBeforePrediction(targets[0],morning,{...revised,phase:'morning'}),null);
await publishBatchBeforeDay(kv,date,targets,incoming,now);
assert.equal(Object.keys(await readBatchBeforeDay(kv,date,targets,now)).length,6);
const cmp=batchBeforeComparison([settled,{...settled,before:null}]);assert.equal(cmp.matchedMorning.settled,1);assert.equal(cmp.morning.settled,2);
console.log('AXIS6_BATCH_BEFORE_TRIAL_AND_INDEX_OK');
// Exercise the actual Worker minute/append/settlement functions with mocked
// official inputs and simulated clock, without any external request.
const {readFileSync}=await import('node:fs');
const workerText=readFileSync(process.env.AXIS_WORKER_TEST_PATH||new URL('../worker.js',import.meta.url),'utf8');
const section=workerText.slice(workerText.indexOf('function axisMorningPruneEnabled('),workerText.indexOf('function axisMorningPruneViewEnabled('))+workerText.slice(workerText.indexOf('function axisBatchBeforeEnabled('),workerText.indexOf('async function runScheduledBeforeArchive('));
assert.ok(section.includes('runScheduledBatchBeforeMinuteCore'));
const RealDate=Date;class ClockDate extends RealDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
const workerMap=new Map(),durableMap=new Map();
const workerKV={get:async k=>workerMap.get(k)??null,put:async(k,v)=>workerMap.set(k,v)};
const storage={get:async k=>durableMap.get(k),put:async o=>{for(const [k,v] of Object.entries(o))durableMap.set(k,v);},delete:async k=>durableMap.delete(k)};
const baseRow={...p,date,capturedAt:morningSavedAt};
workerMap.set('morning:'+date,JSON.stringify({date,records:[baseRow]}));
let calls=0;
const deps={Date:ClockDate,jstDateFromUtc:d=>new Date(d.getTime()+32400000).toISOString().slice(0,10).replaceAll('-',''),readMixedSelection:async()=>snap,readIchigekiSnapshot:async()=>({date,savedAt:morningSavedAt,rows:[{...p,orders:ichigeki.orders}]}),batchBeforeTargets,applyBatchBeforeDeadlines,batchBeforeId,readBatchBeforeDay:(kv,d,t)=>readBatchBeforeDay(kv,d,t,now),readBatchBefore:(kv,t)=>readBatchBefore(kv,t,now),saveBatchBefore:(kv,t,e,g)=>saveBatchBefore(kv,t,e,g,()=>now),publishBatchBeforeDay:(kv,d,t,a)=>publishBatchBeforeDay(kv,d,t,a,now),batchBeforePrediction,batchBeforeComparison,validSavedMorningRecord:()=>true,axisNewResearchForecast:(row,d,e)=>e?{...revised,beforeCapturedAt:e.capturedAt}:morning,axisNewResearchSettlement:()=>({status:'settled',actual:orders[0],payout:3000}),fetch:async u=>{calls++;assert.ok(u.includes('jcd=01'));return {ok:true,text:async()=>'<html>fixture</html>'};},extractOfficialBoatRows:()=>({verified:true}),extractOfficialRaceDeadline:()=>deadlineAt,extractOfficialExhibition:()=>evidence.exhibition,extractOfficialStartExhibition:()=>evidence.start,enrichGamagoriStart:async(d,v,r,x)=>x,extractOfficialWeather:()=>({verified:false})};
const cooldownA=workerText.indexOf("const AXIS_RESULT_COOLDOWN_KEY="),cooldownB=workerText.indexOf('async function axisResultDurableLoad(',cooldownA);
assert.ok(cooldownA>=0&&cooldownB>cooldownA);
const workerFn=new Function(...Object.keys(deps),workerText.slice(cooldownA,cooldownB)+section+';return {runScheduledBatchBeforeMinuteCore,axisBatchBeforeResultView,axisBatchBeforeEnabled};')(...Object.values(deps));
const env={MORNING_KV:workerKV,AXIS_DEPLOYMENT_MODE:'preview'};
assert.equal(workerFn.axisBatchBeforeEnabled({...env,AXIS_PUBLIC_HOST_ONLY:'1'},date),false);
workerMap.set('axis6-result-cooldown:v1',JSON.stringify({until:now+900000,reason:'http_429'}));
const cooling=await workerFn.runScheduledBatchBeforeMinuteCore(env,now,storage);assert.equal(cooling.cooling,true);assert.equal(calls,0,'result cooldown must stop minute beforeinfo fetches');
workerMap.delete('axis6-result-cooldown:v1');
const tick=await workerFn.runScheduledBatchBeforeMinuteCore(env,now,storage);
assert.equal(tick.saved,6);assert.equal(calls,2,'one race: one official card plus one beforeinfo');
const again=await workerFn.runScheduledBatchBeforeMinuteCore(env,now,storage);assert.equal(again.status,'already_saved');assert.equal(calls,2);
const view=await workerFn.axisBatchBeforeResultView(env,date,{mixedSelection:snap,ichigekiDaily:{date,savedAt:morningSavedAt,rows:[{...p,orders:ichigeki.orders}]}},null,now);
assert.equal(Object.keys(view.groups).length,6);assert.equal(view.groups.main.rows[0].orders.length,10);assert.equal(view.groups.ichigeki.summary.added,1);
assert.equal((await workerFn.runScheduledBatchBeforeMinuteCore({...env,AXIS_PUBLIC_HOST_ONLY:'1'},now,storage)).status,'deferred');
console.log('AXIS6_BATCH_BEFORE_WORKER_MINUTE_OK');

await import('./axis6-batch-before-deadline-regression.test.mjs');
