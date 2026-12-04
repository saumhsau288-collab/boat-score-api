import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync('worker.js','utf8');
const start=code.indexOf('async function runScheduledMorningRecovery('),end=code.indexOf('// Stop starting new morning requests',start);
assert.ok(start>=0&&end>start);
const date='20261204',base=Date.parse('2026-12-04T02:00:00Z');
async function scenario(mode){
 let now=base;const calls=[],saved=[];
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const rows=[1,2,3,4,5].map(race=>({date,venue:5,race,deadlineAt:new Date(base+race*600000).toISOString()}));
 const context={Date:Clock,console,jstDateFromUtc:()=>date,validSavedMorningRecord:x=>!!x?.ready,mapOfficialLimited:async(a,n,f)=>{const out=[];for(const x of a)out.push(await f(x));return out;},fetchOfficialRacers:async(d,v,r)=>{calls.push(r);if(mode==='denied')return {reason:'official_http_429'};if(mode==='budget')now+=91000;return {deadlineAt:mode==='conflict'?new Date(Date.parse(rows[r-1].deadlineAt)+60000).toISOString():rows[r-1].deadlineAt};},buildMorningRaceInputs:(d,v,r,o)=>o.reason?{ready:false,reason:o.reason}:{date:d,venue:v,race:r,ready:true,deadlineAt:o.deadlineAt,rankedScores:[{boat:1,score:1}]},rankTrifectaCandidates:()=>({}),matchOfficialCourseStats:()=>null,officialCourseData:null,buildMorningNewPrediction:()=>null,saveMorningRecoveryBatch:async(e,d,a)=>{saved.push(...a);return {added:a.length};}};
 const fn=vm.runInNewContext(code.slice(start,end)+';runScheduledMorningRecovery',context);
 const result=await fn({MORNING_KV:{get:async()=>null}},base,{date,morning:{date,records:[{...rows[0],ready:true}]},before:{date,deadlines:Object.fromEntries(rows.map(x=>['5:'+x.race,x]))}});
 return {result,calls,saved};
}
let x=await scenario('normal');assert.deepEqual(x.calls,[2,3,4,5]);assert.equal(x.result.added,4);assert.ok(x.saved.every(r=>r.collectionPhase==='outside_morning_window'));
x=await scenario('denied');assert.deepEqual(x.calls,[2]);assert.equal(x.result.failures.official_http_429,1);assert.equal(x.result.failures.access_deferred,3);assert.equal(x.saved.length,0);
x=await scenario('conflict');assert.equal(x.result.failures.deadline_conflict,4);assert.equal(x.saved.length,0);
x=await scenario('budget');assert.deepEqual(x.calls,[2]);assert.equal(x.result.failures.batch_budget_deferred,3);
console.log('AXIS_MORNING_RECOVERY_FIXTURE passed');
