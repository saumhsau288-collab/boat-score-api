import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const code=fs.readFileSync('worker.js','utf8');
const start=code.indexOf('async function runScheduledMorning(env,scheduledTime)');
const end=code.indexOf('// Separate, bounded official result archive.',start);
assert.ok(start>=0&&end>start);
const date='20261204';
const state={date,venues:[2,5],completedVenues:[],failedVenues:[2,5],attempts:{2:3,5:3},records:[{date,venue:2,race:1}],collectionFailures:{'5:1':{reason:'official_timeout'}},status:'partial'};
let saved;
const context={Date,Map,Set,Number,JSON,Array,console,jstDateFromUtc:()=>date,officialScheduleVenueCandidates:async()=>[2,5],validSavedMorningRecord:()=>false,buildVerifiedMorningCategories:()=>({main:[],upset:[],chaos:[]}),rankMorningBoatOne:()=>[],persistMorningState:async(env,key,s)=>{saved=structuredClone(s);}};
const fn=vm.runInNewContext(code.slice(start,end)+';runScheduledMorning',context);
await fn({MORNING_KV:{get:async()=>JSON.stringify(state)}},Date.now());
assert.ok(saved);
assert.equal(saved.status,'incomplete');
assert.equal(saved.collectionFailures['2:1'].reason,'invalid_morning_evidence');
assert.equal(saved.collectionFailures['2:2'].reason,'retry_exhausted_without_detail');
assert.equal(saved.collectionFailures['5:1'].reason,'official_timeout');
assert.equal(Object.keys(saved.collectionFailures).length,24);
assert.equal(saved.records.length,0);
console.log('AXIS_MORNING_DIAGNOSTICS_FIXTURE passed');

const deadlineStart=code.indexOf('function extractOfficialRaceDeadline(html,date,race)');
const deadlineEnd=code.indexOf('\nfunction buildMorningRaceInputs',deadlineStart);
assert.ok(deadlineStart>=0&&deadlineEnd>deadlineStart);
const parseDeadline=vm.runInNewContext(code.slice(deadlineStart,deadlineEnd)+';extractOfficialRaceDeadline',{Date,Number,Set});
const header=['レース',...Array.from({length:12},(_,i)=>(i+1)+'R')];
const times=Array.from({length:12},(_,i)=>String(10+Math.floor(i/3))+':'+String((i%3)*20).padStart(2,'0'));
const table=t=>'<table><tr>'+header.map(x=>'<th>'+x+'</th>').join('')+'</tr><tr>'+['締切予定時刻',...t].map(x=>'<td>'+x+'</td>').join('')+'</tr></table>';
assert.equal(parseDeadline(table(times),date,1),'2026-12-04T01:00:00.000Z');
for(const blank of ['', '未定','―']){
  const partial=[...times];partial[5]=blank;
  assert.equal(parseDeadline(table(partial),date,1),'2026-12-04T01:00:00.000Z');
  assert.equal(parseDeadline(table(partial),date,6),null);
  assert.equal(parseDeadline(table(partial),date,7),'2026-12-04T03:00:00.000Z');
}
const reversed=[...times];reversed[5]='09:00';
assert.equal(parseDeadline(table(reversed),date,1),null);
const unknown=[...times];unknown[5]='不明な表示';
assert.equal(parseDeadline(table(unknown),date,1),null);
const changed=[...times];changed[0]='10:05';
assert.equal(parseDeadline(table(times)+table(changed),date,1),null);
const sparse=times.map((v,i)=>i===0?v:'');
assert.equal(parseDeadline(table(sparse),date,1),null);
console.log('AXIS_MORNING_DEADLINE_PARTIAL_FIXTURE passed');

const budgetStart=code.indexOf('        // Validate the official deadline before spending an optional external request.');
const budgetEnd=code.indexOf('        const predictedOrder=',budgetStart);
assert.ok(budgetStart>=0&&budgetEnd>budgetStart);
const budgetSource=code.slice(budgetStart,budgetEnd);
let current=0,calls=0;
class FixedDate extends Date {
  constructor(...args){super(...(args.length?args:[current]));}
  static now(){return current;}
}
const runBudget=vm.runInNewContext('(async (row,date,venue,race,official,env={})=>{'+budgetSource+';return {ready:true,morningRecent,capturedAt};})',{Date:FixedDate,Number,Math,collectFrozenMorningRecent:async()=>{calls++;return {version:1,status:'verified',rows:[]};}});
const check=async (now,deadline,status,expectedCalls)=>{
  current=Date.parse(now);calls=0;
  const result=await runBudget({deadlineAt:deadline},date,2,1,{});
  assert.equal(result.ready,true);
  assert.equal(result.morningRecent.status,status);
  assert.equal(calls,expectedCalls);
  assert.equal(result.capturedAt,new Date(current).toISOString());
};
await check('2026-12-03T23:30:00Z','2026-12-04T01:00:00Z','verified',1);
await check('2026-12-03T23:59:48Z','2026-12-04T01:00:00Z','skipped_time_budget',0);
await check('2026-12-03T23:30:00Z','2026-12-03T23:30:12Z','skipped_time_budget',0);
await check('2026-12-03T23:30:00Z','2026-12-03T23:30:13Z','verified',1);
current=Date.parse('2026-12-03T23:30:00Z');calls=0;
for(const [deadlineAt,reason] of [[null,'deadline_unverified'],['2026-12-03T23:30:00Z','deadline_passed'],['2026-12-03T23:29:59Z','deadline_passed']]){
  const result=await runBudget({deadlineAt},date,2,1,{});
  assert.equal(result.ready,false);assert.equal(result.reason,reason);
}
assert.equal(calls,0);
console.log('AXIS_MORNING_OPTIONAL_BUDGET_FIXTURE passed');

const settlementStart=code.indexOf(' const settlementMissing=r=>');
const settlementEnd=code.indexOf(' const rows=await mapOfficialLimited([...pending,...enrichment]',settlementStart);
assert.ok(settlementStart>=0&&settlementEnd>settlementStart);
const allocate=vm.runInNewContext('(state,targets,pendingCandidates,today)=>{'+code.slice(settlementStart,settlementEnd)+';return {pending,enrichment};}');
const slots=Array.from({length:24},(_,i)=>({venue:1+Math.floor(i/12),race:1+i%12}));
const settlementState=()=>({records:Object.fromEntries(slots.slice(0,6).map(x=>[x.venue+':'+x.race,{payouts:[],refundStatus:'unknown'}])),exclusions:{}});
for(const [backlog,today,expected] of [[18,true,1],[12,true,1],[11,true,1],[10,true,2],[8,true,4],[0,true,4],[18,false,4]]){
 const s=settlementState(),result=allocate(s,slots,slots.slice(6,6+backlog),today);
 assert.equal(result.enrichment.length,expected);
 assert.equal(result.pending.length,Math.min(backlog,12-expected));
 assert.ok(result.pending.length+result.enrichment.length<=12);
}
const finished=settlementState();
for(const row of Object.values(finished.records)){row.payouts=[{yen:1000}];row.refundStatus='none';}
assert.equal(allocate(finished,slots,slots.slice(6),true).enrichment.length,0);
assert.equal(allocate(finished,slots,slots.slice(6),true).pending.length,12);
const exhausted=settlementState();
exhausted.settlementAttemptsV3=Object.fromEntries(Object.keys(exhausted.records).map(k=>[k,3]));
assert.equal(allocate(exhausted,slots,slots.slice(6),true).enrichment.length,0);
const exclusion=settlementState();exclusion.records={};exclusion.exclusions={'1:1':{payouts:[],refundStatus:'yes'}};
assert.equal(allocate(exclusion,slots,slots.slice(6),true).enrichment.length,1);
console.log('AXIS_SETTLEMENT_BUDGET_FIXTURE passed');

const discoveryStart=code.indexOf('function discoverVenueDeadlines(html,date,venue,known,now=Date.now())');
const discoveryEnd=code.indexOf('// Research-only time-stamped',discoveryStart);
assert.ok(discoveryStart>=0&&discoveryEnd>discoveryStart);
let identityVerified=true;
const discover=vm.runInNewContext(code.slice(discoveryStart,discoveryEnd)+';discoverVenueDeadlines',{Date,Number,Array,extractOfficialRaceDeadline:parseDeadline,extractOfficialBoatRows:()=>({verified:identityVerified})});
const discoveryNow=Date.parse('2026-12-04T00:00:00Z');
const partialTimes=[...times];partialTimes[5]='未定';
const knownSlots=new Map([['2:1',{}]]);
const discoveredPartial=discover(table(partialTimes),date,2,knownSlots,discoveryNow);
assert.equal(discoveredPartial.length,10);
assert.equal(discoveredPartial.some(x=>x.race===1||x.race===6),false);
assert.ok(discoveredPartial.every(x=>x.date===date&&x.venue===2&&Number.isFinite(Date.parse(x.deadlineAt))));
assert.equal(discover(table(times),date,2,new Map(),discoveryNow).length,12);
assert.equal(discover(table(times),date,2,new Map(),Date.parse('2026-12-04T01:00:00Z')).length,11);
assert.equal(discover(table(reversed),date,2,new Map(),discoveryNow).length,0);
assert.equal(discover(table(sparse),date,2,new Map(),discoveryNow).length,0);
assert.equal(discover(table(times),date,25,new Map(),discoveryNow).length,0);
identityVerified=false;
assert.equal(discover(table(times),date,2,new Map(),discoveryNow).length,0);
console.log('AXIS_BEFORE_PARTIAL_TIMETABLE_FIXTURE passed');

const pairedStart=code.indexOf(" const three=u.pathname==='/api/research/three-method-paired';");
const pairedEnd=code.indexOf("\n}\nif(u.pathname==='/api/research/white-yellow-paired')",pairedStart);
assert.ok(pairedStart>=0&&pairedEnd>pairedStart);
const scoreStart=code.indexOf('function yellowScoresValid(rows){'),scoreEnd=code.indexOf('function yellowStartValid(',scoreStart);
assert.ok(scoreStart>=0&&scoreEnd>scoreStart);
const yellowScoresValid=vm.runInNewContext(code.slice(scoreStart,scoreEnd)+';yellowScoresValid');
const runPaired=vm.runInNewContext('(async(request,u,env)=>{'+code.slice(pairedStart,pairedEnd)+'})',{Date,Number,Set,Array,JSON,Object,Promise,reply:(request,data,status=200)=>({data,status}),validSavedMorningRecord:()=>true,validMorningNewPrediction:row=>!!row.morningNew,validResearchGPlus:g=>!!g,yellowScoresValid});
const tickets=Array.from({length:6},(_,i)=>i+1).flatMap(a=>Array.from({length:6},(_,i)=>i+1).filter(b=>b!==a).flatMap(b=>Array.from({length:6},(_,i)=>i+1).filter(c=>c!==a&&c!==b).map(c=>[a,b,c]))).slice(0,14);
const picks={main:tickets.slice(0,10),upset:tickets.slice(10)};
const baseTime='2026-12-04T00:00:00Z',endTime='2026-12-04T01:00:00Z';
const rankedScores=Array.from({length:6},(_,i)=>({boat:i+1,score:60-i}));
const prediction={...picks,rankedScores,sharedBaseVersion:'morning_frozen_v1',recentCount:0};
const pairRows=[[2,1],[2,2],[5,1],[5,2],[5,3]].map(([venue,race])=>({date,venue,race,capturedAt:baseTime,deadlineAt:endTime,morningNew:prediction}));
const resultRows={},pairStore={};
for(const row of pairRows){
 const id=row.venue+':'+row.race;
 resultRows[id]={date,venue:row.venue,race:row.race,verified:true,finishOrder:[1,2,3,4,5,6],refundStatus:'none',payouts:[{combination:'1-2-3',yen:1200}]};
 pairStore[id]={snapshots:[null,{date,venue:row.venue,race:row.race,mode:1,sharedBaseVersion:prediction.sharedBaseVersion,morningCapturedAt:baseTime,deadlineAt:endTime,savedAt:'2026-12-04T00:30:00Z',recentCount:0,before:true,picks,rows:rankedScores.map(x=>({...x,score:x.score+2})),exhibitionApplied:true,startApplied:true,startInfo:{source:'official'},researchGPlus:{...picks,exhibition:true,recentCount:0}}]};
}
resultRows['2:2'].payouts=[];
delete pairStore['5:1'];
resultRows['5:2'].refundStatus='yes';
delete pairStore['5:3'].snapshots[1].researchGPlus;
const pairedEnv={MORNING_KV:{get:async key=>JSON.stringify(key==='morning:'+date?{date,records:pairRows}:key==='result-archive:v1:'+date?{date,records:resultRows}:pairStore[key.split(':').slice(-3,-1).join(':')]??null)}};
const pairedResponse=await runPaired({method:'GET'},new URL('https://fixture.invalid/api/research/three-method-paired?date='+date),pairedEnv);
assert.equal(pairedResponse.status,200);
const pd=pairedResponse.data;
assert.equal(pd.totals.matched,2);
assert.equal(pd.comparisonDiagnostics.matched,2);
assert.equal(pd.comparisonDiagnostics.identicalTickets,2);
assert.equal(pd.comparisonDiagnostics.identicalMain,2);
assert.equal(pd.comparisonDiagnostics.ticketOverlapRate,100);
assert.equal(pd.comparisonDiagnostics.scoreCompared,2);
assert.equal(pd.comparisonDiagnostics.scoreChanged,2);
assert.equal(pd.comparisonDiagnostics.meanAbsoluteScoreDelta,2);
assert.equal(pd.comparisonDiagnostics.exhibitionApplied,2);
assert.equal(pd.comparisonDiagnostics.startApplied,2);
assert.equal(pd.comparisonDiagnostics.courseVerified,2);
assert.ok(pd.details.every(x=>x.overlapTickets===14&&x.mainOverlap===10&&x.minutesBeforeDeadline===30&&x.scoreDelta.every(y=>y.delta===2)));
assert.equal(pd.totals.payoutMatched,1);
assert.equal(pd.counts.missingPayout,1);
assert.equal(pd.venueDiagnostics[2].missingPayout,1);
assert.equal(pd.venueDiagnostics[2].morningRecords,2);
assert.equal(pd.venueDiagnostics[2].matched,2);
assert.equal(pd.venueDiagnostics[5].morningRecords,3);
assert.equal(pd.venueDiagnostics[5].matched,0);
assert.equal(pd.venueDiagnostics[5].missingNormal,1);
assert.equal(pd.venueDiagnostics[5].excluded,1);
assert.equal(pd.venueDiagnostics[5].missingGPlus,1);
for(const [k,v] of Object.entries(pd.counts))assert.equal(Object.values(pd.venueDiagnostics).reduce((sum,d)=>sum+(d[k]||0),0),v,k);
const filtered=await runPaired({method:'GET'},new URL('https://fixture.invalid/api/research/three-method-paired?date='+date+'&venue=5'),pairedEnv);
assert.equal(filtered.status,200);
assert.equal(filtered.data.morningRecords,3);
assert.equal(Object.keys(filtered.data.venueDiagnostics).join(','),'5');
console.log('AXIS_PAIRED_VENUE_DIAGNOSTICS_FIXTURE passed');
