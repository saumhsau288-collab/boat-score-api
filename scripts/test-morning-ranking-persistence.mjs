import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PAYOUT_REVISION_DATE} from './axis6-next-morning-store.mjs';

const src=fs.readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const from=src.indexOf('function classifyDailyRaceCandidates(');
const to=src.indexOf('\nfunction summarizeHistoricalOuterFollow(',from);
assert.ok(from>=0&&to>from,'Production morning ranking function must be present');
const classify=vm.runInNewContext(src.slice(from,to)+'\nclassifyDailyRaceCandidates;');
const boats=[1,2,3,4,5,6].map((boat,i)=>({boat,score:30-i*5}));
const row={date:'20261123',venue:1,race:1,officialVerified:true,statsVerified:true,rankedScores:boats,capturedAt:'2026-11-22T23:00:00.000Z',deadlineAt:'2026-11-22T23:15:00.000Z'};
const outcome=classify([row]);
const predictions=[...outcome.main,...outcome.upset,...outcome.chaos];
assert.equal(predictions.length,1,'One verified race should be ranked once');
assert.equal(predictions[0].predictedOrder.join(','),'1,2,3,4,5,6','Predicted order must persist in saved morning ranking');
assert.equal(predictions[0].date,'20261123');
assert.equal(predictions[0].capturedAt,row.capturedAt,'Original prediction capture time must be retained');
assert.equal(predictions[0].deadlineAt,row.deadlineAt,'Verified deadline must persist without being inferred');
assert.equal(classify([{...row,deadlineAt:null}]).main[0].deadlineAt,null,'Missing deadline must not be invented');
assert.equal(predictions[0].status,'provisional_not_calibrated');
assert.equal(classify([{...row,statsVerified:false}]).main.length,0,'Unverified metrics must not be ranked');
console.log('Production morning ranking persists 6-boat predictedOrder and capture timestamp; unverified records held.');

// Test the actual production parser, not a duplicated implementation.
const parserStart=src.indexOf('function extractOfficialRaceDeadline(');
const parserEnd=src.indexOf('\nfunction buildMorningRaceInputs(',parserStart);
assert.ok(parserStart>=0&&parserEnd>parserStart,'Official deadline parser must be present');
const parseDeadline=vm.runInNewContext(src.slice(parserStart,parserEnd)+'\nextractOfficialRaceDeadline;');
const raceTimes=["08:35","09:01","09:27","09:53","10:22","10:51","11:19","11:56","12:29","12:58","13:33","14:14"];
const table=(values)=>'<table><tr><th>レース</th>'+values.map((_,i)=>'<th>'+(i+1)+'R</th>').join('')+'</tr><tr><th>締切予定時刻</th>'+values.map(t=>'<td>'+t+'</td>').join('')+'</tr></table>';
const html=table(raceTimes)+'<script>締切予定時刻 21:00</script>';
for(let race=1;race<=12;race++){
 const expected=new Date(Date.UTC(2026,10,23,Number(raceTimes[race-1].slice(0,2))-9,Number(raceTimes[race-1].slice(3)))).toISOString();
 assert.equal(parseDeadline(html,'20261123',race),expected,'Race '+race+' deadline must use its own column');
}
assert.equal(parseDeadline(table(raceTimes.map((t,i)=>i===1?'08:35':t)),'20261123',2),null,'Duplicated/non-increasing cutoff times are invalid');
assert.equal(parseDeadline(table(raceTimes)+'<table><tr><th>レース</th>'+raceTimes.map((_,i)=>'<th>'+(i+1)+'R</th>').join('')+'</tr><tr><th>締切予定時刻</th>'+raceTimes.map((t,i)=>'<td>'+(i===0?'08:36':t)+'</td>').join('')+'</tr></table>','20261123',1),null,'Conflicting tables are invalid');
assert.equal(parseDeadline('<div>締切予定時刻 12:15</div>','20261123',1),null,'Unscoped deadline is invalid');
assert.equal(parseDeadline(html,'20261123',13),null,'Invalid race number is rejected');
assert.equal(parseDeadline('<div>12:15</div>','20261123',1),null);
assert.equal(parseDeadline('<div>締切予定時刻 25:15</div>','20261123',1),null);
console.log('Production official cutoff parser: labeled JST time, ambiguity and missing evidence checks passed.');


// Exercise the production scheduled handler with an isolated in-memory KV.
// Neither official upstream services nor the deployed Worker are modified.
const schedulerStart=src.indexOf('  async scheduled(event,env,ctx) {');
const schedulerEnd=src.indexOf('\n  async fetch(request,env,context)',schedulerStart);
assert.ok(schedulerStart>=0&&schedulerEnd>schedulerStart);
const schedulerSource=src.slice(schedulerStart,schedulerEnd).trim().replace(/,$/,'');
const calls=[],saved=new Map(),callDetails=[];
let failMode=null,beforeStatus=null,morningStatus=null;
const run=mode=>async(...args)=>{calls.push(mode);callDetails.push({mode,today:mode==='result'?args[2]:null,daysAgo:mode==='result'?args[4]:null});if(failMode===mode)throw Error('fixture collection failure');if(mode==='before')return beforeStatus?{status:beforeStatus}:undefined;if(mode==='morning')return morningStatus?{status:morningStatus}:undefined;};
const payoutTrialStart=src.match(/^const AXIS_PAYOUT_TRIAL_START='(\d{8})';$/m)?.[1];
assert.ok(payoutTrialStart,'Production payout trial start date must be present');
const scheduler=vm.runInNewContext('({'+schedulerSource+'}).scheduled',{
 AXIS_PAYOUT_TRIAL_START:payoutTrialStart,
 PAYOUT_REVISION_DATE,axisNextMorningEnabled:()=>false,
 axisFreezeNextMorning:async()=>{throw Error('unexpected intraday revision in historical scheduler fixture');},
 freezeAxisG2PayoutTrial:async()=>{throw Error('unexpected payout trial freeze in historical scheduler fixture');},
 jstDateFromUtc:d=>new Date(d.getTime()+9*3600000).toISOString().slice(0,10).replace(/-/g,''),
 runScheduledMorning:run('morning'),runScheduledBeforeArchive:run('before'),runScheduledResultArchive:run('result'),
 runScheduledMorningRecovery:run('recovery'),
 // Historical scheduler fixtures do not run the new current-day selection writer.
 axisG2MorningFreezeWindow:()=>false,
 freezeAxisG2MorningSelection:async()=>{throw Error('unexpected freeze in historical scheduler fixture');},
 console:{error(){}}
});
const env={MORNING_KV:{async put(key,value){saved.set(key,JSON.parse(value));}}};
async function trigger(iso,mode,date,expectFailure=false){
 const callsBefore=calls.length;
 let pending;
 await scheduler({scheduledTime:Date.parse(iso),cron:'provider normalized expression'},env,{waitUntil(p){pending=p;}});
 assert.ok(pending,'Scheduled collector must register asynchronous work');
 if(expectFailure)await assert.rejects(pending,/fixture collection failure/);else await pending;
 assert.deepEqual(calls.slice(callsBefore),mode==='morning'?['morning','before']:mode==='before'?(expectFailure||['cooldown','access_denied'].includes(beforeStatus)?['before']:(new Date(iso).getUTCMinutes()%15===0?['before','result','recovery']:['before','result'])):[mode]);
 if(mode==='before'&&!expectFailure&&!['cooldown','access_denied'].includes(beforeStatus))assert.equal(callDetails.slice(callsBefore).find(x=>x.mode==='result')?.today,true,'Before scheduler must collect only due same-day results');
 if(mode==='result'){
  const resultCall=callDetails.slice(callsBefore).find(x=>x.mode==='result');
  assert.equal(resultCall?.today,false,'Nightly recovery must not use same-day mode');
  const minute=new Date(iso).getUTCMinutes();
  assert.equal(resultCall.daysAgo,minute===20?2:minute===40?3:1,'Nightly recovery must select the correct historical date');
 }
 const health=saved.get('scheduler-health:v1:'+mode+':'+date);
 assert.equal(health.status,expectFailure?'failed':'finished');
 assert.equal(health.date,date);
 assert.equal(health.scheduledAt,iso);
 assert.ok(health.finishedAt);
 if(expectFailure)assert.equal(health.error,'fixture collection failure');
 if(mode==='morning'){assert.equal(health.morningCollection?.status,failMode==='morning'?'failed':morningStatus||'unreported');assert.equal(health.beforeArchive?.status,failMode==='before'?'failed':beforeStatus||'unreported');}
}
await trigger('2026-11-24T23:00:00.000Z','morning','20261125');
morningStatus='cooldown';beforeStatus='partial';await trigger('2026-11-24T23:05:00.000Z','morning','20261125');
morningStatus='incomplete';beforeStatus='access_denied';await trigger('2026-11-24T23:10:00.000Z','morning','20261125');
morningStatus=null;beforeStatus=null;
await trigger('2026-11-25T00:05:00.000Z','before','20261125');
await trigger('2026-11-25T14:55:00.000Z','before','20261125');
await trigger('2026-11-25T15:00:00.000Z','result','20261125');
await trigger('2026-11-25T15:20:00.000Z','result','20261125');
await trigger('2026-11-25T15:40:00.000Z','result','20261125');
await trigger('2026-11-25T22:55:00.000Z','result','20261125');
beforeStatus='access_denied';
await trigger('2026-11-25T04:05:00.000Z','before','20261125');
beforeStatus='cooldown';
await trigger('2026-11-25T04:10:00.000Z','before','20261125');
beforeStatus='finished';
await trigger('2026-11-25T04:40:00.000Z','before','20261125');
beforeStatus=null;
failMode='before';
await trigger('2026-11-25T04:00:00.000Z','before','20261125',true);
console.log('Production scheduler: UTC/JST routing, same-day and previous-day result archives, health and failure recording passed.');

// Read the production API handler with a fixture containing original and legacy rows.
const recordsStart=src.indexOf("if(u.pathname==='/api/research/morning-records'){");
const recordsEnd=src.indexOf("if(u.pathname==='/api/research/scheduler-health'){",recordsStart);
assert.ok(recordsStart>=0&&recordsEnd>recordsStart);
const original={...row,ready:true,predictedOrder:[1,2,3,4,5,6],method:'fixture',raceCard:{statsByBoat:boats.map(x=>({boat:x.boat,averageST:x.boat===6?null:.15}))}};
const legacy={...original,race:2,capturedAt:null,predictedOrder:null};
const rejected={...original,race:3,statsVerified:false};
const originalJSON=JSON.stringify({date:row.date,records:[original,legacy,rejected]});
const fixtureEnv={MORNING_KV:{async get(){return originalJSON;}}};
const avgStart=src.indexOf('function archivedAbilityStats('),avgEnd=src.indexOf('function savedMorningHit(',avgStart);
assert.ok(avgStart>=0&&avgEnd>avgStart);
const handler=vm.runInNewContext(src.slice(avgStart,avgEnd)+'\n(async (request,env,u)=>{'+src.slice(recordsStart,recordsEnd)+'})',{
 reply:(_request,data,status=200)=>({data,status})
});
const response=await handler({method:'GET'},fixtureEnv,new URL('https://example.invalid/api/research/morning-records?date='+row.date));
assert.equal(response.status,200);
assert.equal(response.data.records.length,2);
assert.equal(response.data.records[0].capturedAt,original.capturedAt);
assert.equal(response.data.records[1].capturedAt,null);
assert.equal(response.data.records[1].predictedOrder,null);
assert.equal(response.data.records[0].rankedScores.length,6);
assert.equal(response.data.records[0].averageST.length,6);
assert.equal(response.data.records[0].averageST[0].st,.15);
assert.equal(response.data.records[0].averageST[5].st,null);
assert.equal(response.data.records[1].averageST,null);
assert.equal(response.data.records[0].ability,undefined);
const abilityResponse=await handler({method:'GET'},fixtureEnv,new URL('https://example.invalid/api/research/morning-records?date='+row.date+'&ability=1'));
assert.equal(abilityResponse.data.records[0].ability.length,6);
assert.equal(abilityResponse.data.records[0].ability[0].national,null);
assert.equal(abilityResponse.data.records[0].ability[0].averageST,.15);
assert.equal(abilityResponse.data.records[1].ability,null);
assert.equal((await handler({method:'POST'},fixtureEnv,new URL('https://example.invalid/api/research/morning-records?date='+row.date))).status,405);
console.log('Archived research API: original records preserved, unverified rows excluded, legacy timestamps not invented.');


// Partial verified observations must survive failed full captures, without
// being promoted to complete six-boat pre-deadline evidence.
const beforeStart=src.indexOf('function mergeArchivedPartialBeforeinfo(');
const exMergeStart=src.indexOf('function mergeBeforeinfoExhibition('),exMergeEnd=src.indexOf('\nfunction validBeforeinfoStart(',exMergeStart);
assert.ok(exMergeStart>=0&&exMergeEnd>exMergeStart);
const beforeEnd=src.indexOf('\nfunction buildArchiveInventory(',beforeStart);
assert.ok(beforeStart>=0&&beforeEnd>beforeStart);
const fixtureNow=Date.now(),fixtureDate=new Date(fixtureNow+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
const cutoff=new Date(fixtureNow+840000).toISOString();
const partialStore=new Map();
partialStore.set('morning:'+fixtureDate,JSON.stringify({date:fixtureDate,venues:[1],records:Array.from({length:12},(_,i)=>({date:fixtureDate,venue:1,race:i+1,ready:true,deadlineAt:i===0?cutoff:new Date(fixtureNow+3600000).toISOString()}))}));
const fixtureKV={async get(k){return partialStore.get(k)||null;},async put(k,v){partialStore.set(k,v);}};
let fullCapture=false;
const officialTimes=Array.from({length:12},(_,i)=>i===0?cutoff:new Date(fixtureNow+3600000+i*60000).toISOString());
const resultCooldownStart=src.indexOf("const AXIS_RESULT_COOLDOWN_KEY="),resultCooldownEnd=src.indexOf('async function axisResultDurableLoad(',resultCooldownStart);
assert.ok(resultCooldownStart>=0&&resultCooldownEnd>resultCooldownStart);
const collectBefore=vm.runInNewContext(src.slice(resultCooldownStart,resultCooldownEnd)+'\n'+src.slice(exMergeStart,exMergeEnd)+'\n'+src.slice(beforeStart,beforeEnd)+'\nrunScheduledBeforeArchive;',{
 jstDateFromUtc:()=>fixtureDate,mapOfficialLimited:async(items,_limit,fn)=>Promise.all(items.map(fn)),
 fetch:async()=>({ok:true,text:async()=>'<fixture>'}),AbortSignal,
 extractOfficialRaceDeadline:(_html,_date,race)=>officialTimes[race-1]||null,extractOfficialBoatRows:()=>({verified:true}),
 extractOfficialExhibition:()=>({verified:true,rows:boats.map(x=>({...x,exhibitionTime:6.8,tilt:0})),candidateCount:6}),
 extractOfficialStartExhibition:()=>({verified:fullCapture,rows:fullCapture?boats:[],candidateCount:fullCapture?6:0}),
 enrichGamagoriStart:async(_date,_venue,_race,start)=>start,
 extractOfficialWeather:()=>({verified:true}),
  validSavedMorningRecord:()=>false,
  archiveIndependentResearchG:async()=>{}, // Independent archive lifecycle is tested separately against the actual Worker.
  console:{log(){},error(...args){throw new Error(args.join(' '));}}
});
await collectBefore({MORNING_KV:fixtureKV},fixtureNow);
const beforeKey='before-archive:v1:'+fixtureDate;
let partialState=JSON.parse(partialStore.get(beforeKey));
assert.equal(Object.keys(partialState.records).length,0);
assert.equal(partialState.partialRecords['1:1'].exhibition.data.verified,true);
assert.equal(partialState.partialRecords['1:1'].start,undefined);
assert.equal(partialState.lastScan.eligibleCount,1,'14-minute-before-cutoff fixture must be eligible under 15-minute collection window');
assert.equal(partialState.failures['1:1'].details.start,false);
const firstCapture=partialState.partialRecords['1:1'].exhibition.capturedAt;
fullCapture=true;
await collectBefore({MORNING_KV:fixtureKV},fixtureNow);
partialState=JSON.parse(partialStore.get(beforeKey));
assert.equal(Object.keys(partialState.records).length,1,'Second full capture must save; failure='+JSON.stringify(partialState.failures['1:1']||null));
assert.equal(partialState.partialRecords['1:1'].exhibition.capturedAt,firstCapture);
assert.equal(partialState.failures['1:1'],undefined);
assert.equal(partialState.attempts['1:1'],2);
// After a verified change, an already saved race must re-enter the bounded collector.
const extended=new Date(fixtureNow+870000).toISOString();
officialTimes[0]=extended;
partialState.deadlineRefreshAt[1]=0;
partialStore.set(beforeKey,JSON.stringify(partialState));
await collectBefore({MORNING_KV:fixtureKV},fixtureNow);
partialState=JSON.parse(partialStore.get(beforeKey));
assert.equal(partialState.records['1:1'].deadlineAt,extended);
assert.equal(partialState.previousDeadlineRecords['1:1'].deadlineAt,cutoff);
assert.equal(partialState.attempts['1:1'],1);
assert.equal(partialState.lastScan.deadlineChanges,1);
// Verified cancellation excludes an otherwise due race from subsequent capture.
partialStore.set('result-archive:v1:'+fixtureDate,JSON.stringify({date:fixtureDate,records:{},exclusions:{'1:1':{date:fixtureDate,venue:1,race:1,cancelled:true}}}));
partialState.deadlineRefreshAt[1]=0;officialTimes[0]=cutoff;partialStore.set(beforeKey,JSON.stringify(partialState));
await collectBefore({MORNING_KV:fixtureKV},fixtureNow);
partialState=JSON.parse(partialStore.get(beforeKey));
assert.equal(partialState.records['1:1'].deadlineAt,extended);
assert.equal(partialState.lastScan.eligibleCount,0);
console.log('Before archive retains verified partial data, retries, complete captures, revised cutoff history and cancellation guard.');


// Inventory must distinguish old incomplete evidence, partial captures and
// absent schedules, and must not count malformed six-boat records.
const invStart=src.indexOf('function buildArchiveInventory(');
const invEnd=src.indexOf('\nconst yellowInternalEnvironments = new WeakSet();',invStart);
assert.ok(invStart>=0&&invEnd>invStart);
const inventory=vm.runInNewContext(src.slice(invStart,invEnd)+'\nbuildArchiveInventory;',{
  jstDateFromUtc:d=>new Date(d.getTime()+9*3600000).toISOString().slice(0,10).replace(/-/g,'')
});
const invDate='20261125',at='2026-11-25T03:00:00.000Z',end='2026-11-25T03:05:00.000Z';
const baseRow={date:invDate,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,rankedScores:boats,capturedAt:at,deadlineAt:end,predictedOrder:[1,2,3,4,5,6]};
const savedMorning={date:invDate,venues:[1],records:[baseRow,{...baseRow,race:2,predictedOrder:null},{...baseRow,race:3,statsVerified:false}]};
const full={date:invDate,venue:1,race:1,capturedAt:at,deadlineAt:end,exhibition:{verified:true,rows:boats},start:{verified:true,rows:boats},weather:{verified:true}};
const partial={capturedAt:at,deadlineAt:end,data:{verified:true,rows:boats}};
const savedBefore={date:invDate,venues:[1],records:{'1:1':full,'1:3':{...full,race:3,capturedAt:end}},partialRecords:{'1:2':{exhibition:partial}},failures:{'1:2':{reason:'fixture_missing_start'}}};
const savedResult={date:invDate,venues:[1],records:{'1:1':{date:invDate,venue:1,race:1,verified:true,finishOrder:[1,2,3,4,5,6]},'1:2':{date:invDate,venue:1,race:2,verified:true,finishOrder:[1,2,3,4,5,5]}}};
const inv=inventory(invDate,savedMorning,savedBefore,savedResult,Date.parse(end)+1000);
assert.equal(inv.expected,12);
assert.equal(inv.rows.length,12);
assert.equal(inv.counts.morning,2);
assert.equal(inv.counts.morningOrder,1);
assert.equal(inv.counts.before,1);
assert.equal(inv.counts.exhibition,2);
assert.equal(inv.counts.start,1);
assert.equal(inv.counts.partial,1);
assert.equal(inv.counts.results,1);
assert.equal(inv.counts.complete,1);
assert.equal(inv.rows[1].failures.before,'fixture_missing_start');
assert.ok(inv.rows[1].missing.includes('before_missing'));
assert.equal(inventory(invDate,null,null,null).expected,null);
assert.equal(inventory(invDate,null,null,null).rows.length,0);
console.log('Daily archive inventory distinguishes verified full, partial, missing and unknown schedule data.');


// Multi-selection is constrained to permitted boats at each position,
// never repeats a boat within an order, and never changes the original scores.
const scenarioHelperStart=src.indexOf('function axisSharedScenarioSource(');
const scenarioHelperEnd=src.indexOf('\nfunction axisMemberPage(',scenarioHelperStart);
assert.ok(scenarioHelperStart>=0&&scenarioHelperEnd>scenarioHelperStart);
const scenarioShared=vm.runInNewContext(src.slice(scenarioHelperStart,scenarioHelperEnd)+'\naxisSharedScenarioSource();');
const scenarioStart=src.indexOf('function rankInnerWinnerCourseTrial(');
const scenarioEnd=src.indexOf('\n(function(){',scenarioStart);
assert.ok(scenarioStart>=0&&scenarioEnd>scenarioStart);
assert.equal(src.split('${axisSharedScenarioSource()}').length-1,2,'Both UI scripts must use the same scenario source');
const scenarioSource=scenarioShared+'\n'+src.slice(scenarioStart,scenarioEnd);
const {scenarioRank,enumerate}=vm.runInNewContext(scenarioSource+'\n({scenarioRank:rankScenarioCombinations,enumerate:enumerateScenarioOrders});');
const originalScores=JSON.stringify(boats);
for(const [fixed,expected] of [
 [[[1],[],[]],20],[[[],[4],[]],20],[[[],[],[6]],20],
 [[[2],[],[6]],4],[[[1],[2],[3]],1],
 [[[1,2],[3,4],[4,5,6]],10],
 [[[1,2],[1,2],[]],8],
 [[[1,2,3,4,5,6],[],[]],120]
]){
 const result=scenarioRank(boats,fixed),picks=[...result.main,...result.upset];
 assert.equal(result.ready,true);
 assert.equal(result.total,expected);
 assert.equal(enumerate(fixed).length,expected);
 assert.equal(picks.length,Math.min(12,expected));
 assert.equal(result.main.length,Math.min(6,expected));
 assert.equal(new Set(picks.map(x=>x.join('-'))).size,picks.length);
 assert.ok(picks.every(x=>new Set(x).size===3&&fixed.every((b,i)=>!b.length||b.includes(x[i]))));
}
assert.equal(scenarioRank(boats,[[1],[1],[]]).ready,false);
assert.equal(scenarioRank(boats,[[1,2],[1,2],[1,2]]).ready,false);
assert.equal(scenarioRank(boats,[[],[],[]]).ready,false);
assert.equal(enumerate([[],[],[]]).length,120);
assert.equal(scenarioRank(boats,[[7],[],[]]).ready,false);
assert.equal(scenarioRank(boats,[[1,1],[],[]]).ready,false);
assert.equal(scenarioRank(boats.slice(0,5),[[1],[],[]]).ready,false);
assert.equal(JSON.stringify(boats),originalScores);
console.log('Independent scenario multi-selection: valid overlap, impossible conditions, candidate counts and no mutation passed.');

const courseTrial=vm.runInNewContext(scenarioSource+'\nrankInnerWinnerCourseTrial;');
const courseStarts=[1,2,3,4,5,6].map((boat,i)=>({boat,course:boat,st:[.12,.14,.15,.12,.08,.04][i]}));
const courseEx=[1,2,3,4,5,6].map(boat=>({boat,time:6.8}));
const positionRecent=[1,2,3,4,5,6].map(boat=>({boat,secondPoints:boat,thirdPoints:7-boat}));
const ctrial=courseTrial(boats,[[1],[],[]],{start:courseStarts,exhibition:courseEx},positionRecent);
assert.equal(ctrial.ready,true);
assert.equal(ctrial.total,20);
assert.equal(ctrial.numeric,true);
assert.equal(ctrial.recentOK,true);
assert.equal(ctrial.signals.length,4);
assert.ok(ctrial.signals.some(x=>x.course===4)&&ctrial.signals.some(x=>x.course===5)&&ctrial.signals.some(x=>x.course===6));
assert.equal(new Set([...ctrial.main,...ctrial.upset].map(x=>x.join('-'))).size,12);
assert.ok([...ctrial.main,...ctrial.upset].every(x=>x[0]===1&&new Set(x).size===3));
const flTrial=courseTrial(boats,[[1],[],[]],{start:courseStarts.map(x=>x.boat===2?{...x,st:'F.01'}:x),exhibition:courseEx},null);
assert.equal(flTrial.ready,true);
assert.equal(flTrial.numeric,false);
assert.equal(flTrial.signals.length,0);
assert.equal(flTrial.recentOK,false);
assert.equal(courseTrial(boats,[[1,2],[],[]],{start:courseStarts},null).ready,false);
assert.equal(courseTrial(boats,[[1],[],[]],{start:courseStarts.slice(0,5)},null).ready,false);
const constrained=courseTrial(boats,[[1],[3,4],[4,5,6]],{start:courseStarts,exhibition:courseEx},positionRecent);
assert.equal(constrained.total,5);
assert.equal(constrained.main.length,5);
assert.equal(constrained.upset.length,0);
assert.equal(JSON.stringify(boats),originalScores);
console.log('Conditional course research trial: position-specific recent points, numeric ST gates, fixed constraints and no mutation passed.');

const makeScenarioRecord=vm.runInNewContext(scenarioSource+'\nbuildScenarioResearchRecord;');
const recordInput={date:'20261126',venue:12,race:1,rankedScores:boats,method:'average_national_local_winrate70_motor30_unvalidated',scenarioEvidence:{generatedAt:'2026-11-26T01:00:00Z',deadlineAt:'2026-11-26T01:05:00Z',start:courseStarts,exhibition:courseEx},startAdjustmentApplied:true,exhibitionAdjustmentApplied:true};
const recordConditions=[[1],[],[]],recordPicks=scenarioRank(boats,recordConditions);
const goodRecord=makeScenarioRecord(recordInput,recordConditions,recordPicks,ctrial,boats,positionRecent,'2026-11-26T01:00:02Z');
assert.equal(goodRecord.serverResponseBeforeDeadline,true);
assert.equal(goodRecord.deviceTimeConsistent,true);
assert.equal(goodRecord.source,'device_record_not_server_attested');
assert.equal(goodRecord.baseline.main.length,6);
assert.equal(goodRecord.research.main.length,6);
assert.equal(makeScenarioRecord(recordInput,recordConditions,recordPicks,ctrial,boats,null,'2026-11-26T01:05:00Z').deviceTimeConsistent,false);
assert.equal(makeScenarioRecord({...recordInput,scenarioEvidence:{...recordInput.scenarioEvidence,generatedAt:'2026-11-26T01:05:00Z'}},recordConditions,recordPicks,ctrial,boats,null,'2026-11-26T01:05:01Z').serverResponseBeforeDeadline,false);
assert.equal(makeScenarioRecord({...recordInput,scenarioEvidence:{}},recordConditions,recordPicks,ctrial,boats,null,'2026-11-26T01:00:02Z').serverResponseBeforeDeadline,false);
assert.equal(makeScenarioRecord(recordInput,recordConditions,recordPicks,ctrial,boats,null,'2026-11-26T00:59:50Z').deviceTimeConsistent,false);
assert.equal(makeScenarioRecord({...recordInput,date:'20261125'},recordConditions,recordPicks,ctrial,boats,null,'2026-11-26T01:00:02Z').serverResponseBeforeDeadline,false);
console.log('Scenario research record: timing provenance, missing deadline, late record and date mismatch checks passed.');

const auditSelect=vm.runInNewContext(scenarioSource+'\nselectScenarioAuditRecords;');
const auditSummarize=vm.runInNewContext(scenarioSource+'\nsummarizeScenarioAudit;');
const newRecord={...goodRecord,generatedAt:'2026-11-26T01:01:00Z',recordedAt:'2026-11-26T01:01:02Z'};
const secondRecord={...goodRecord,race:2};
const thirdRecord={...goodRecord,race:3};
const excludedResearch={...goodRecord,race:4,research:{ready:false}};
const olderResearch={...goodRecord,race:4,generatedAt:'2026-11-26T00:59:00Z',recordedAt:'2026-11-26T00:59:02Z'};
const auditSelected=auditSelect([goodRecord,newRecord,secondRecord,thirdRecord,olderResearch,excludedResearch,{...goodRecord,race:5,conditions:[[1],[2],[]]},{...goodRecord,race:6,recordedAt:'2026-11-26T01:05:01Z'}],'20261126');
assert.equal(auditSelected.records.length,3);
assert.equal(auditSelected.records[0].recordedAt,newRecord.recordedAt);
assert.equal(auditSelected.excluded.duplicates,2);
assert.equal(auditSelected.excluded.otherConditions,1);
assert.equal(auditSelected.excluded.invalid,1);
assert.equal(auditSelected.excluded.researchUnavailable,1);
const auditOrder=[...newRecord.baseline.main[0],...[1,2,3,4,5,6].filter(b=>!newRecord.baseline.main[0].includes(b))];
const auditResults=new Map([['12:1',{date:'20261126',venue:12,race:1,verified:true,finishOrder:auditOrder}],['12:2',{date:'20261126',venue:12,race:2,verified:true,finishOrder:[2,1,3,4,5,6]}],['12:3',{date:'20261125',venue:12,race:3,verified:true,finishOrder:[1,2,3,4,5,6]}]]);
const audited=auditSummarize(auditSelected.records,auditResults);
assert.equal(audited.overall.n,2);
assert.equal(audited.conditional.n,1);
assert.equal(audited.pending.length,1);
assert.equal(audited.overall.baseline.main,1);
assert.equal(audited.conditional.baseline.secondTop,1);
assert.equal(audited.conditional.baseline.thirdTop,1);
assert.equal(audited.conditional.baseline.course[auditOrder[1]-1].actual2,1);
assert.equal(audited.conditional.baseline.course[auditOrder[2]-1].thirdCover,1);
assert.equal(audited.details.length,2);
assert.equal(auditSummarize([goodRecord],new Map([['12:1',{date:'20261126',venue:12,race:1,verified:true,finishOrder:[1,1,3,4,5,6]}]])).overall.n,0);
console.log('Scenario result audit: latest record per race, paired selection, verified results, conditional denominators and course coverage passed.');

const oneRankStart=src.indexOf('function rankMorningBoatOne('),oneRankEnd=src.indexOf('function classifyDailyRaceCandidates(',oneRankStart);
assert.ok(oneRankStart>=0&&oneRankEnd>oneRankStart);
const oneRank=vm.runInNewContext(src.slice(oneRankStart,oneRankEnd)+'\nrankMorningBoatOne;');
const oneRow=(venue,race,one)=>{const rankedScores=[1,2,3,4,5,6].map(boat=>({boat,score:boat===1?one:40-boat}));return {date:'20261126',venue,race,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-11-25T23:05:00Z',deadlineAt:'2026-11-26T01:00:00Z',rankedScores,predictedOrder:rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat)};};
const oneRows=Array.from({length:24},(_,i)=>oneRow(i+1,1,30+i));
const oneResults=oneRank([...oneRows,oneRow(24,1,100),{...oneRow(1,2,100),capturedAt:null},{...oneRow(1,3,100),predictedOrder:null},{...oneRow(1,4,100),capturedAt:'2026-11-26T01:00:00Z'},{...oneRow(1,5,100),date:'20261125'}],'20261126');
assert.equal(oneResults.length,20);
assert.equal(oneResults[0].venue,24);
assert.equal(oneResults[0].score,15);
assert.equal(oneResults[19].venue,5);
assert.equal(oneResults.every(x=>x.verifiedProbability===false),true);
assert.equal(oneRank([], '20261126').length,0);
assert.equal(oneRank([oneRow(1,1,30)],'20261126').length,1);
assert.equal(JSON.stringify(oneRows[0]),JSON.stringify(oneRow(1,1,30)));
console.log('Independent morning boat-one ranking: ordering, maximum 20, deduplication and predeadline evidence passed.');

const summarizeOne=vm.runInNewContext(src.slice(oneRankStart,oneRankEnd)+'\nsummarizeMorningBoatOne;');
const oneFixture=[oneRow(1,1,55),oneRow(1,2,50),oneRow(1,3,45),oneRow(1,4,40),oneRow(1,5,35)];
const oneSelected=oneRank(oneFixture,'20261126').slice(0,4);
const oneMorning={date:'20261126',records:oneFixture,boatOneRanking:oneSelected,boatOneRankedAt:'2026-11-25T23:15:00Z'};
const oneFinish=(race,order)=>({date:'20261126',venue:1,race,verified:true,finishOrder:order});
const oneArchive={date:'20261126',records:{'1:1':oneFinish(1,[1,2,3,4,5,6]),'1:2':oneFinish(2,[2,1,3,4,5,6]),'1:3':oneFinish(3,[1,1,3,4,5,6]),'1:5':oneFinish(5,[1,3,2,4,5,6])}};
const oneAudit=summarizeOne('20261126',oneMorning,oneArchive);
assert.equal(oneAudit.selected,4);
assert.equal(oneAudit.matched,2);
assert.equal(oneAudit.wins,1);
assert.equal(oneAudit.losses,1);
assert.equal(oneAudit.pending,2);
assert.equal(oneAudit.winRate,.5);
assert.equal(oneAudit.other.matched,1);
assert.equal(oneAudit.other.wins,1);
assert.equal(summarizeOne('20261126',{...oneMorning,boatOneRankedAt:null},oneArchive).excluded,4);
assert.equal(summarizeOne('20261126',{...oneMorning,boatOneRankedAt:'2026-11-26T01:00:00Z'},oneArchive).matched,0);
assert.equal(summarizeOne('20261126',{...oneMorning,boatOneRanking:undefined},oneArchive).status,'ranking_not_saved');
assert.equal(summarizeOne('20261126',{...oneMorning,boatOneRanking:[{...oneSelected[0],score:999}]},oneArchive).excluded,1);
assert.equal(summarizeOne('20261126',{...oneMorning,boatOneRanking:[oneSelected[0],oneSelected[0]]},oneArchive).matched,1);
assert.equal(summarizeOne('20261126',oneMorning,{...oneArchive,date:'20261125'}).matched,0);
console.log('Morning boat-one audit: saved ranking only, cutoff timing, official results, duplicates and separate comparison group passed.');

const officialPosition=vm.runInNewContext(scenarioSource+'\nrankOfficialPositionTrial;');
const courseEvidence={start:courseStarts,exhibition:courseEx,courseStats:{ready:true,courseBasis:'verified_exhibition_course',rows:courseStarts.map(x=>({boat:x.boat,course:x.course,racerId:String(4000+x.boat),status:'available',normalFinishes:20,priorStrength:20,pooledRates:[.2,.2,.2],smoothedRates:[.2,x.boat===2?.3:.2,x.boat===3?.3:.2]}))}};
const newOfficial=officialPosition(boats,recordConditions,courseEvidence,positionRecent);
assert.equal(newOfficial.ready,true);
assert.equal(newOfficial.method,'official_position_shrink20_log3_v1');
assert.ok(newOfficial.adjustments.find(x=>x.boat===2).second>0);
assert.equal(newOfficial.adjustments.find(x=>x.boat===2).third,0);
assert.ok(newOfficial.adjustments.find(x=>x.boat===3).third>0);
assert.equal(new Set([...newOfficial.main,...newOfficial.upset].map(x=>x.join('-'))).size,12);
assert.equal(officialPosition(boats,recordConditions,{...courseEvidence,courseStats:{...courseEvidence.courseStats,courseBasis:'assumed_frame_not_verified_course'}},positionRecent).ready,false);
assert.equal(officialPosition(boats,recordConditions,{...courseEvidence,courseStats:{...courseEvidence.courseStats,rows:courseEvidence.courseStats.rows.map((x,i)=>i===0?{...x,normalFinishes:0}:x)}},positionRecent).ready,false);
assert.equal(JSON.stringify(courseTrial(boats,recordConditions,courseEvidence,positionRecent)),JSON.stringify(ctrial));
assert.equal(JSON.stringify(boats),originalScores);
assert.equal(makeScenarioRecord(recordInput,recordConditions,recordPicks,ctrial,boats,positionRecent,'2026-11-26T01:00:02Z',newOfficial).officialPositionTrial.method,newOfficial.method);
console.log('Official position trial: separate second/third adjustments, evidence gate, saved comparison and unchanged existing model passed.');

 // Compact morning list: evidence remains in the API, not the race buttons.
assert.ok(!src.includes("if(key!=='boatOne'){const matches=(d.candidateLinks||[])"));
assert.ok(src.includes("miss:['#991b1b','#fff','ハズレ']"));
assert.ok(src.split('+morningSettlementLabel(info)').length>=3);
const labelStart=src.indexOf('function adminMorningOrderText(order,size)');
const labelEnd=src.indexOf('\nconst morningCacheKey=',labelStart);
assert.ok(labelStart>=0&&labelEnd>labelStart);
const sharedLabelStart=src.indexOf('function axisSharedMorningOrderText(order,size)'),sharedLabelEnd=src.indexOf('function axisSharedMorningDeadline(',sharedLabelStart);
 assert.ok(sharedLabelStart>=0&&sharedLabelEnd>sharedLabelStart);
 const {settlementLabel,rowsLabel,boatOneLabel,sharedOrder,sharedActual,sharedPayout,sharedVerdict}=vm.runInNewContext(src.slice(sharedLabelStart,sharedLabelEnd)+'\n'+src.slice(labelStart,labelEnd)+'\n({settlementLabel:morningSettlementLabel,rowsLabel:adminMorningRowsLabel,boatOneLabel:adminBoatOneResultLabel,sharedOrder:axisSharedMorningOrderText,sharedActual:axisSharedMorningActual,sharedPayout:axisSharedMorningPayout,sharedVerdict:axisSharedMorningVerdict})');
 assert.equal(sharedOrder([1,2,3,4,5,6],6),'1-2-3-4-5-6');
 assert.equal(sharedOrder([1,2,3,4,5,5],6),'未確認');
 assert.equal(sharedActual({actual:'1-1-3'}),'未確認');
 assert.equal(sharedActual({actual:'3-2-1'}),'3-2-1');
 for(const value of [null,0,-1,1.5,Infinity,'100'])assert.equal(sharedPayout(value),'未取得');
 assert.equal(sharedPayout(2480),'2,480円');
 assert.equal(sharedVerdict('hit'),'的中 🎯');
 assert.equal(sharedVerdict('miss'),'ハズレ');
assert.equal(settlementLabel({status:'pending'}),'');
assert.equal(settlementLabel({status:'upcoming'}),'');
for(const [status,actual,payout,label,amount] of [['hit','1-2-3',2480,'的中','2,480円'],['miss','2-1-3',8620,'ハズレ','8,620円']]){
 const info={status,actual,payout},text=settlementLabel(info)+rowsLabel('1-2-3-4-5-6',info);
 assert.ok(text.includes(label));assert.ok(text.includes('払戻 '+amount));assert.ok(text.includes('評価点順：1-2-3-4-5-6'));assert.ok(text.includes('実際の着順（1〜3着）：'+actual));
}
assert.match(settlementLabel({status:'excluded',exclusionReason:'返還',actual:'1-2-3',payout:1520}),/集計対象外（返還）.*払戻 1,520円/);
assert.ok(!settlementLabel({status:'excluded',exclusionReason:'転覆',actual:'1-2-3'}).includes('着順'));
assert.ok(!settlementLabel({status:'excluded',exclusionReason:'転覆',payout:null}).includes('払戻'));
assert.ok(rowsLabel('未確認',{actual:'1-1-3'}).includes('実際の着順（1〜3着）：未確認'));
assert.ok(src.includes('+morningSettlementLabel(info)+adminMorningRowsLabel('),'Actual result row must be rendered alongside settlement');
assert.ok(src.includes('linkedOriginal'));
console.log('Compact morning list display regression passed.');

// Production boat-one display: archived G bets and official result are independent of boat-one win.
const gStart=src.indexOf('function validFrozenResearchG('),gEnd=src.indexOf('\nasync function saveIndependentResearchG(',gStart);
const displayStart=src.indexOf('async function boatOneSavedDisplay('),displayEnd=src.indexOf('\nfunction classifyDailyRaceCandidates(',displayStart);
assert.ok(gStart>=0&&gEnd>gStart&&displayStart>=0&&displayEnd>displayStart);
const excludedHelper=src.slice(src.indexOf('function excludedDisplayOrder('),src.indexOf('function parseOfficialFinishOrder('));
const excludedOrder=vm.runInNewContext(excludedHelper+'\nexcludedDisplayOrder;');
const excludedFixture={date:'20261209',venue:22,race:1,payouts:[{combination:'1-2-3',yen:310}]};
assert.equal(excludedOrder(excludedFixture,'20261209',22,1),'1-2-3');
assert.equal(excludedOrder(excludedFixture,'20261209',22,2),null);
assert.equal(excludedOrder({...excludedFixture,payouts:[{combination:'1-1-3',yen:310}]},'20261209',22,1),null);
assert.equal(excludedOrder({...excludedFixture,displayPodium:[3,2,1]},'20261209',22,1),'3-2-1');
const displayOne=vm.runInNewContext(excludedHelper+'\n'+src.slice(gStart,gEnd)+'\n'+src.slice(displayStart,displayEnd)+'\nboatOneSavedDisplay;');
const allTickets=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)allTickets.push([a,b,c]);
const chosenTickets=[[2,1,3],...allTickets.filter(t=>t.join('-')!=='2-1-3'&&t.join('-')!=='1-2-3').slice(0,13)];
const archived=new Map(oneSelected.slice(0,2).map(r=>['research-g:v1:20261126:1:'+r.race,{date:r.date,venue:r.venue,race:r.race,morningCapturedAt:r.capturedAt,deadlineAt:r.deadlineAt,savedAt:'2026-11-25T23:20:00Z',prediction:{version:'fixed_20261204_boat1_15_adj5_v2',source:'morning_saved',trainingN:965,main:chosenTickets.slice(0,10),upset:chosenTickets.slice(10)}}]));
const archiveVerified={...oneArchive,records:Object.fromEntries(Object.entries(oneArchive.records).map(([k,v])=>[k,{...v,refundStatus:'none',payouts:[{combination:v.finishOrder.slice(0,3).join('-'),yen:4650}]}]))};
const readOnlyKv={get:async k=>JSON.stringify(archived.get(k)||null)};
const displayed=await displayOne('20261126',summarizeOne('20261126',oneMorning,archiveVerified),archiveVerified,readOnlyKv);
assert.equal(displayed[0].status,'win');assert.equal(displayed[0].ticketStatus,'miss');
assert.equal(displayed[1].status,'loss');assert.equal(displayed[1].ticketStatus,'hit');
assert.equal(displayed[1].payout,4650);assert.equal(displayed[1].main.length,10);assert.equal(displayed[1].upset.length,4);
assert.equal(displayed[0].predictedOrder.join('-'),'1-2-3-4-5-6');
assert.equal(displayed[2].ticketStatus,'pending');assert.equal(displayed[2].main.length,0);
const labelHit=boatOneLabel(displayed[1]);assert.ok(labelHit.includes('的中 🎯'));assert.ok(labelHit.includes('1着以外'));assert.ok(labelHit.includes('4,650円'));assert.ok(labelHit.includes('評価点順：'));assert.ok(!labelHit.includes('予想着順'));
assert.ok(boatOneLabel(displayed[0]).includes('ハズレ'));
const lateKey='research-g:v1:20261126:1:2';const oldRecord=archived.get(lateKey);
archived.set(lateKey,{...oldRecord,savedAt:oldRecord.deadlineAt});
assert.equal((await displayOne('20261126',oneAudit,archiveVerified,readOnlyKv))[1].ticketStatus,'pending');
archived.set(lateKey,oldRecord);
const excludedArchive={...archiveVerified,exclusions:{'1:2':true}};
assert.equal((await displayOne('20261126',summarizeOne('20261126',oneMorning,excludedArchive),excludedArchive,readOnlyKv))[1].ticketStatus,'excluded');
const unknownRefund={...archiveVerified,records:{...archiveVerified.records,'1:2':{...archiveVerified.records['1:2'],refundStatus:'unknown'}}};
assert.equal((await displayOne('20261126',summarizeOne('20261126',oneMorning,unknownRefund),unknownRefund,readOnlyKv))[1].ticketStatus,'pending');
assert.ok(!labelHit.includes('予想着順（1〜3着）')); // Boat-one label only; G2 cards intentionally show predicted finish order.
console.log('Boat-one G display: independent hit/miss, payout, missing and late tickets, exclusions and evaluation order passed.');

 // Public race review fallback uses only approved official race-card fields.
 const reviewStart=src.indexOf('async function axisOfficialReview('),reviewEnd=src.indexOf('\nasync function axisMemberMorning(',reviewStart);
 assert.ok(reviewStart>=0&&reviewEnd>reviewStart);
 const reviewDate='20261212',reviewBoats=[1,2,3,4,5,6],reviewScores=reviewBoats.map(boat=>({boat,score:60-boat}));
 const reviewRacers=reviewBoats.map(boat=>({boat,racerId:String(4000+boat),name:'選手'+boat})),reviewStats=reviewRacers.map(x=>({boat:x.boat,racerId:x.racerId,nationwide:{winRate:6,secondPlaceRate:45,thirdPlaceRate:65},local:{winRate:5},motor:{secondPlaceRate:35},averageST:.15,privateField:'not for public'}));
 const reviewRow={date:reviewDate,venue:1,race:1,ready:true,capturedAt:'2026-12-11T23:30:00Z',deadlineAt:'2026-12-12T01:00:00Z',raceCard:{racers:reviewRacers,statsByBoat:reviewStats}};
 const reviewCalls=[],reviewReads=[];let liveCard=null,releaseBefore=null,releaseResult=null,holdOptional=false,buildInput;
 const reviewPicks={ready:true,main:chosenTickets.slice(0,10),upset:chosenTickets.slice(10)};
 const weatherStart=src.indexOf('function axisMemberWeatherValues('),weatherEnd=src.indexOf('\nfunction axisMemberSavedWeather(',weatherStart);
 assert.ok(weatherStart>=0&&weatherEnd>weatherStart);
 const weatherValues=vm.runInNewContext(src.slice(weatherStart,weatherEnd)+'\naxisMemberWeatherValues;');
 assert.equal(weatherValues({verified:false,windSpeed:2,waveHeight:1}),null);
 assert.equal(weatherValues({verified:true,windSpeed:61,waveHeight:1}),null);
 assert.equal(weatherValues({verified:true,windSpeed:2,waveHeight:501}),null);
 assert.equal(weatherValues({verified:true,windSpeed:0,waveHeight:0,windDirection:'未検証'}).windDirection,null);
 assert.equal(weatherValues({verified:true,windSpeed:2,waveHeight:1,windDirectionVerified:true,windDirection:'向い風'}).windDirection,'向い風');
 let reviewNow=Date.parse('2026-12-12T02:00:00Z');class ReviewDate extends Date{constructor(...args){super(...(args.length?args:[reviewNow]));}static now(){return reviewNow;}}
 const review=vm.runInNewContext(src.slice(weatherStart,weatherEnd)+'\n'+src.slice(reviewStart,reviewEnd)+'\naxisOfficialReview;',{
  URL,AbortSignal,Date:ReviewDate,jstDateFromUtc:()=>reviewDate,
  axisG2Projection:(row,date,before,manual,scenario,weather,integrated,interactive)=>{assert.equal(interactive,true);assert.equal(row.collectionPhase,'interactive_reference');return before?null:{order:[1,2,3],predictedOrder:[1,2,3,4,5,6]};},
  fetchOfficialRacers:async (d,v,r,o)=>{reviewCalls.push(['card',o.shortInteractive]);return liveCard||{verified:false,reason:'official_timeout'};},
  validSavedMorningRecord:()=>true,buildMorningRaceInputs:(d,v,r,official)=>{buildInput=official;return official?.verified?{ready:true,date:d,venue:v,race:r,deadlineAt:official.deadlineAt,rankedScores:reviewScores,localMorning:{rankedScores:reviewScores}}:{ready:false};},
  yellowScoresValid:x=>Array.isArray(x)&&x.length===6,
  fetch:async u=>{const type=new URL(u).pathname.split('/').pop();reviewCalls.push([type]);if(holdOptional){await new Promise(resolve=>{if(type==='beforeinfo')releaseBefore=resolve;else releaseResult=resolve;});}return {ok:false};},
  extractOfficialExhibition:()=>null,extractOfficialStartExhibition:()=>null,extractOfficialWeather:()=>null,enrichGamagoriStart:async(d,v,r,x)=>x,last50RacerNamesMatch:()=>true,yellowStartValid:()=>false,
  yellowModels:()=>[{rankedScores:reviewScores},{rankedScores:reviewScores}],rankServerYellowTrifectaCandidates:()=>reviewPicks,rankResearchGPlus:()=>null,validResearchGPlus:()=>false,rankFrozenResearchG:()=>reviewPicks,validFrozenResearchG:()=>true
 });
 let recoveryMode=false;
 const reviewRecoveryRow={...reviewRow,capturedAt:'2026-12-12T00:20:00Z',collectionPhase:'outside_morning_window'};
 const reviewKv={get:async k=>{reviewReads.push(k);return k.startsWith('morning:')?JSON.stringify({date:reviewDate,records:recoveryMode?[]:[reviewRow]}):recoveryMode&&k.startsWith('morning-recovery:v1:')?JSON.stringify({date:reviewDate,version:1,records:[reviewRecoveryRow]}):null;}};
 const approvedReview={AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'1',AXIS_MEMBER_MORNING_APPROVED:'1',MORNING_KV:reviewKv};
 const deniedReview=await review(reviewDate,1,1,null,{MORNING_KV:reviewKv});assert.equal(deniedReview.ready,false);assert.equal(reviewReads.length,0);
 holdOptional=true;
 const pendingReview=review(reviewDate,1,1,null,approvedReview);
 for(let i=0;i<30&&!(releaseBefore&&releaseResult);i++)await new Promise(resolve=>setImmediate(resolve));
 assert.ok(releaseBefore&&releaseResult,'Optional beforeinfo and result requests must begin concurrently');
 releaseBefore();releaseResult();const recoveredReview=await pendingReview;holdOptional=false;
 assert.equal(recoveredReview.ready,true);assert.equal(recoveredReview.racers.length,6);assert.ok(recoveredReview.source.includes('保存済み公式出走表'));assert.equal(buildInput.statsByBoat[0].privateField,undefined);
 assert.equal(reviewCalls.filter(x=>x[0]==='card').at(-1)[1],true);
 liveCard={verified:true,statsVerified:true,racers:reviewRacers,statsByBoat:reviewStats,deadlineAt:reviewRow.deadlineAt};
 const manualReview=await review(reviewDate,1,1,{rows:[]},approvedReview);assert.equal(manualReview.reason,'manual_deadline_closed');
 liveCard=null;reviewNow=Date.parse('2026-12-12T00:40:00Z');
 const upcoming=await review(reviewDate,1,1,null,approvedReview);assert.equal(upcoming.g2Comparison?.interactiveReference,true);assert.equal(upcoming.g2Comparison.referenceInputSource,'verified_archived_card');assert.equal(upcoming.g2Comparison.referenceInputCapturedAt,reviewRow.capturedAt);assert.equal(upcoming.g2Comparison.hit,null);assert.equal(upcoming.g2BeforeReference,undefined);
 recoveryMode=true;
 const recoveredG2=await review(reviewDate,1,1,null,approvedReview);assert.equal(recoveredG2.g2Comparison?.interactiveReference,true);assert.equal(recoveredG2.g2Comparison.referenceArchiveSource,'recovery');assert.equal(recoveredG2.g2Comparison.referenceInputCapturedAt,reviewRecoveryRow.capturedAt);assert.equal(recoveredG2.g2Comparison.hit,null);
 reviewNow=Date.parse(reviewRow.deadlineAt);const ended=await review(reviewDate,1,1,null,approvedReview);assert.equal(ended.g2Comparison,undefined);
 recoveryMode=false;
 console.log('Public race review: approved archived G2 reference, concurrent optional reads, closed manual and G2 guards passed.');



 // Exercise the production persistence guard with isolated KV.
const persistStart=src.indexOf('function assertMorningArchiveIntegrity(');
const persistEnd=src.indexOf('async function runScheduledMorning(',persistStart);
assert.ok(persistStart>=0&&persistEnd>persistStart);
const warnings=[],writes=[];
let stored=null,stale=false;
const persist=vm.runInNewContext(src.slice(src.indexOf('function validSavedMorningRecord('),src.indexOf('function savedMorningHit('))+'\n'+src.slice(persistStart,persistEnd)+'\npersistMorningState;',{
 buildVerifiedMorningCategories:()=>({main:[{venue:1,race:1}],upset:[],chaos:[]}),
 archiveIndependentResearchG:async()=>{}, // Independent G lifecycle is covered by the Worker integration test.
 console:{log(){},warn:(...args)=>warnings.push(args),error(...args){throw new Error(args.join(' '));}}
});
const persistenceEnv={MORNING_KV:{async put(k,v){writes.push(k);stored=v;},async get(){return stale?null:stored;}}};
const persistenceState={date:'20261123',venues:[1],completedVenues:[],status:'partial',categoryEvidenceVersion:2,records:[{...row,ready:true,predictedOrder:[1,2,3,4,5,6]}],categories:{main:[{venue:1,race:1}],upset:[],chaos:[]}};
await persist(persistenceEnv,'morning:20261123',persistenceState);
assert.equal(JSON.parse(stored).persistenceAudit.counts.main.shortfall,19);
assert.equal(JSON.parse(stored).persistenceAudit.status,'shortfall');
assert.equal(warnings.length,0);
await assert.rejects(persist(persistenceEnv,'morning:20261123',{...persistenceState,categories:{main:[],upset:[],chaos:[]}}),/evidence mismatch/);
assert.equal(writes.length,1);
await assert.rejects(persist(persistenceEnv,'morning:20261123',{...persistenceState,records:[{...persistenceState.records[0],capturedAt:undefined}]}),/invalid record/);
await assert.rejects(persist(persistenceEnv,'morning:20261123',{...persistenceState,completedVenues:[1]}),/completion mismatch/);
await assert.rejects(persist(persistenceEnv,'morning:20261123',{...persistenceState,records:[...persistenceState.records,...persistenceState.records]}),/duplicate record/);
assert.equal(writes.length,1);
stale=true;
await persist(persistenceEnv,'morning:20261123',persistenceState);
assert.equal(warnings.length,1);
assert.equal(writes.length,2,'Stale read must not trigger an overwrite');
console.log('Morning persistence audit, mismatch rejection and stale KV readback regression passed.');

 // Execute the actual recovery writer with a fixed clock and isolated KV.
const recoveryStart=src.indexOf('async function saveMorningRecoveryBatch(');
const recoveryEnd=src.indexOf('async function runScheduledMorningRecovery(',recoveryStart);
assert.ok(recoveryStart>=0&&recoveryEnd>recoveryStart);
const recoveryNow=Date.parse('2026-12-03T00:30:00Z'),recoveryDate='20261203';
class RecoveryClock extends Date{constructor(...args){super(...(args.length?args:[recoveryNow]));}static now(){return recoveryNow;}}
const recoveryWriter=vm.runInNewContext(src.slice(recoveryStart,recoveryEnd)+'\nsaveMorningRecoveryBatch;',{
 Date:RecoveryClock,jstDateFromUtc:d=>new Date(d.getTime()+9*3600000).toISOString().slice(0,10).replace(/-/g,''),
 validSavedMorningRecord:(row,date)=>row?.date===date&&row.ready===true&&Date.parse(row.capturedAt)<Date.parse(row.deadlineAt)
});
const recoveryRow=(race,patch={})=>({date:recoveryDate,venue:1,race,ready:true,capturedAt:'2026-12-03T00:20:00Z',deadlineAt:'2026-12-03T01:00:00Z',collectionPhase:'outside_morning_window',...patch});
const originalRecovery=JSON.stringify({date:recoveryDate,records:[recoveryRow(1,{capturedAt:'2026-12-02T23:20:00Z',collectionPhase:'morning_08'})]});
const recoveryKV=new Map([['morning:'+recoveryDate,originalRecovery]]),recoveryWrites=[];
const recoveryEnv={MORNING_KV:{async get(k){return recoveryKV.get(k)||null;},async put(k,v){recoveryWrites.push(k);recoveryKV.set(k,v);}}};
const batch=[recoveryRow(1),recoveryRow(2),recoveryRow(2),recoveryRow(3,{deadlineAt:'2026-12-03T00:25:00Z'}),recoveryRow(4,{capturedAt:'2026-12-02T23:20:00Z',collectionPhase:'morning_08'}),recoveryRow(5,{capturedAt:'2026-12-03T00:40:00Z'})];
assert.equal((await recoveryWriter(recoveryEnv,recoveryDate,batch)).added,1);
assert.equal(JSON.parse(recoveryKV.get('morning-recovery:v1:'+recoveryDate)).records[0].race,2);
assert.equal(recoveryKV.get('morning:'+recoveryDate),originalRecovery);
assert.equal((await recoveryWriter(recoveryEnv,recoveryDate,batch)).added,0);
assert.deepEqual(recoveryWrites,['morning-recovery:v1:'+recoveryDate]);
await assert.rejects(recoveryWriter(recoveryEnv,recoveryDate,batch,Date.parse('2026-12-02T23:30:00Z')),/Invalid recovery window/);
console.log('Recovery archive: original preserved, duplicates, expired and future captures excluded, no redundant write.');

 // Run the production recovery API against isolated archived predictions and results.
const recoveryApiStart=src.indexOf("if(u.pathname==='/api/research/morning-recovery'){");
const recoveryApiEnd=src.indexOf("if(u.pathname==='/api/research/morning-records'){",recoveryApiStart);
assert.ok(recoveryApiStart>=0&&recoveryApiEnd>recoveryApiStart);
const recoveryExtract=(start,end)=>{const a=src.indexOf('function '+start+'('),b=src.indexOf('function '+end+'(',a+1);assert.ok(a>=0&&b>a);return src.slice(a,b);};
const recoveryApi=vm.runInNewContext([
 recoveryExtract('validSavedMorningRecord','savedMorningHit'),
 recoveryExtract('savedMorningHit','buildMorningNewPrediction'),
 recoveryExtract('validMorningNewPrediction','morningRankingSource'),
 recoveryExtract('yellowScoresValid','yellowStartValid'),
 '(async function(request,u,env){'+src.slice(recoveryApiStart,recoveryApiEnd)+'})'
].join('\n'),{reply:(_request,body,status=200)=>({status,body}),console:{error(){}}});
const apiScores=[1,2,3,4,5,6].map(boat=>({boat,score:7-boat}));
const apiPicks=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)apiPicks.push([a,b,c]);
const apiDate='20261123',apiCapture='2026-11-23T00:10:00Z',apiDeadline='2026-11-23T01:00:00Z';
const apiRow=race=>({date:apiDate,venue:1,race,ready:true,officialVerified:true,statsVerified:true,capturedAt:apiCapture,deadlineAt:apiDeadline,collectionPhase:'outside_morning_window',rankedScores:apiScores,predictedOrder:[1,2,3,4,5,6],morningNew:{ready:true,method:'morning_new_local_10_4_v1',capturedAt:apiCapture,rankedScores:apiScores,predictedOrder:[1,2,3,4,5,6],main:apiPicks.slice(0,10),upset:apiPicks.slice(10,14)}});
const apiResult=(race,finishOrder)=>({date:apiDate,venue:1,race,verified:true,finishOrder});
const apiStore=new Map([['morning-recovery:v1:'+apiDate,JSON.stringify({date:apiDate,version:1,records:[apiRow(1),apiRow(2),apiRow(3),apiRow(1)]})],['result-archive:v1:'+apiDate,JSON.stringify({date:apiDate,records:{'1:1':apiResult(1,[1,2,3,4,5,6]),'1:2':apiResult(2,[6,5,4,3,2,1])}})]]);
const apiReads=[],apiEnv={MORNING_KV:{async get(k){apiReads.push(k);return apiStore.get(k)||null;}}};
const apiRequest={method:'GET'},apiUrl=new URL('https://fixture.invalid/api/research/morning-recovery?date='+apiDate);
const apiResponse=await recoveryApi(apiRequest,apiUrl,apiEnv);
assert.equal(apiResponse.status,200);
for(const [key,value] of Object.entries({saved:3,matched:2,eitherHits:1,misses:1,pending:1,invalid:1,eitherRate:50}))assert.equal(apiResponse.body.totals[key],value,key);
assert.equal(apiResponse.body.records[0].main.length,10);
assert.equal(apiResponse.body.records[0].upset.length,4);
assert.equal(apiResponse.body.records[2].hit,null);
assert.deepEqual(apiReads,['morning-recovery:v1:'+apiDate,'result-archive:v1:'+apiDate]);
assert.equal((await recoveryApi(apiRequest,apiUrl,{MORNING_KV:{async get(){throw Error('429');}}})).status,503);
assert.equal((await recoveryApi(apiRequest,new URL('https://fixture.invalid/api/research/morning-recovery?date=20261131'),apiEnv)).status,400);
assert.equal((await recoveryApi({method:'POST'},apiUrl,apiEnv)).status,405);
const recoveryUiStart=src.indexOf("(function(){\n const input=document.getElementById('recoveryDate')");
const recoveryUiEnd=src.indexOf('// Switch existing DOM panels',recoveryUiStart);
assert.ok(recoveryUiStart>=0&&recoveryUiEnd>recoveryUiStart);
new vm.Script(src.slice(recoveryUiStart,recoveryUiEnd));
for(const id of ['recoveryDate','loadMorningRecovery','recoveryStatus','recoveryRows'])assert.ok(src.includes('id="'+id+'"'));
console.log('Recovery API: separate cohort, 10+4 picks, hit/miss/pending, duplicate rejection, rate and KV failure; UI script syntax passed.');

 // Execute the actual venue statistics renderer with controlled daily summaries.
{
 const a=src.indexOf('function renderGVenueLive('),b=src.indexOf('async function loadGVenueLive(',a);
 assert.ok(a>=0&&b>a);
 const node=()=>({textContent:'',style:{},children:[],replaceChildren(){this.children=[];this.textContent='';},append(x){this.children.push(x);}});
 const out=node(),document={getElementById:id=>{assert.equal(id,'gVenueLive');return out;},createElement:()=>node()};
 const render=vm.runInNewContext(src.slice(a,b)+'\nrenderGVenueLive;', {document});
 const bucket=(matched,main6Hits,mainHits,upsetHits)=>({matched,main6Hits,mainHits,upsetHits});
 const daily={researchG:{independent:{closed:bucket(40,12,20,6),venues:{1:{closed:bucket(20,10,12,1)},2:{closed:bucket(20,2,8,5)}}}}};
 render([daily],1);
 assert.deepEqual(out.children.slice(0,3).map(x=>x.textContent),['本命6点 50.0%','本命10点 60.0%','穴4点 5.0%']);
 assert.deepEqual(out.children.slice(0,3).map(x=>x.style.color),['#86efac','#86efac','#facc15']);
 assert.match(out.children[3].textContent,/20R.*1\/3日.*参考値/);
 render([daily,daily],1);assert.match(out.children[3].textContent,/40R.*2\/3日/);assert.doesNotMatch(out.children[3].textContent,/参考値/);
 render([daily],24);assert.match(out.textContent,/照合済み実績なし/);
 const inconsistent=structuredClone(daily);inconsistent.researchG.independent.closed.matched=41;
 render([inconsistent,null],1);assert.match(out.textContent,/0\/3日/);
 const invalid=structuredClone(daily);invalid.researchG.independent.venues[1].closed.main6Hits=13;
 render([invalid],1);assert.match(out.textContent,/0\/3日/);
 render([{researchG:{independent:{closed:bucket(20,5,10,2),venues:{1:{closed:bucket(20,5,10,2)}}}}}],1);
 assert.ok(out.children.slice(0,3).every(x=>x.style.color==='#ffffff'));
 console.log('Saved venue statistics: verified totals, six/ten/four-point rates, colors, missing and inconsistent data rejection passed.');
}

 // Test production settlement parsing against realistic yen formats and ambiguous data.
{
 const a=src.indexOf('export function axisOfficialSettlement('),b=src.indexOf('export default workerHandler;',a);
 assert.ok(a>=0&&b>a);
 const parse=vm.runInNewContext(src.slice(a,b).replace('export function','function')+'\naxisOfficialSettlement;');
 const row=(label,combo,amount)=>'<tr><td>'+label+'</td><td>'+combo+'</td><td>'+amount+'</td></tr>';
 const html=(amount,combo='1-2-3',refund='なし')=>'<table>'+row('3連単',combo,amount)+'<tr><th>返還</th><td>'+refund+'</td></tr></table>';
 for(const amount of ['¥8,860','￥8,860','8,860円','８，８６０円','8860円','¥ 8860']){
  const v=parse(html(amount));assert.equal(v.payouts.length,1,amount);assert.equal(v.payouts[0].yen,8860,amount);assert.equal(v.payouts[0].combination,'1-2-3');assert.equal(v.refundStatus,'none');
 }
 for(const amount of ['¥8,86','8,,860円','0円','-8860円','¥8,860円','8,860',''])assert.equal(parse(html(amount)).payouts.length,0,amount);
 assert.equal(parse(html('¥8,860','1-1-3')).payouts.length,0);
 assert.equal(parse(html('¥8,860','1-2-3','4')).refundStatus,'yes');
 assert.equal(parse(html('¥8,860','1-2-3','不明')).refundStatus,'unknown');
 assert.equal(parse(html('¥8,860')+html('¥9,000')).payouts.length,0);
 console.log('Production settlement parser: yen-prefix, yen-suffix, full-width, refund and ambiguity regression passed.');
}

 // Compare the real G+ scoring function with and without independent recent statistics.
{
 const a=src.indexOf('function rankResearchGPlus('),b=src.indexOf('function manualYellowFormation(',a);
 const y=src.indexOf('function yellowRecentRows('),z=src.indexOf('function yellowCollectEvidence(',y);
 assert.ok(a>=0&&b>a&&y>=0&&z>y);
 const rank=vm.runInNewContext(src.slice(y,z)+src.slice(a,b)+'\nrankResearchGPlus;',{
  yellowScoresValid:rows=>Array.isArray(rows)&&rows.length===6,
  applyVerifiedExhibitionAdjustment:rows=>({rankedScores:rows,applied:false}),
  applyVerifiedStartAdjustment:rows=>({rankedScores:rows,applied:false}),
  yellowStartValid:()=>false,yellowManualStartForScoring:()=>null
 });
 const row={rankedScores:[1,2,3,4,5,6].map(boat=>({boat,score:60-boat*5}))};
 const evidence={recent:{rows:[{boat:6,runs:50,counts:[50,0,0,0,0,0]}]}};
 const full=rank(row,evidence),official=rank(row,{...evidence,recent:null});
 assert.equal(full.recentCount,1);assert.equal(official.recentCount,0);
 assert.equal(official.rankedScores.find(x=>x.boat===6).score,30);
 assert.equal(full.rankedScores.find(x=>x.boat===6).score,40);
 assert.equal(official.main.length,10);assert.equal(official.upset.length,4);
 assert.equal(new Set([...official.main,...official.upset].map(x=>x.join('-'))).size,14);
 assert.ok(src.includes('storedPair'));
 assert.ok(src.includes("official_only_gplus_v1"));
 console.log('Independent official-only G+ comparison: external recent bonus excluded, original scores and unique tickets retained.');
}

 
// Actual category construction and serialization: both ranking methods
{
 const slice=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j);};
 const actualSource=[
  slice('function validSavedMorningRecord(','function savedMorningHit('),
  slice('function validMorningNewPrediction(','// Distinguish source failure'),
  slice('function yellowScoresValid(','function yellowStartValid('),
  slice('function classifyDailyRaceCandidates(','function summarizeHistoricalOuterFollow('),
  slice('function assertMorningArchiveIntegrity(','// Separate recovery archive')
 ].join('\n');
 const {build,persist}=vm.runInNewContext(actualSource+'\n({build:buildVerifiedMorningCategories,persist:persistMorningState})',{archiveIndependentResearchG:async()=>{},console:{log(){},warn(){},error(){}}});
 const date='20261208',capturedAt='2026-12-07T23:00:00.000Z',deadlineAt='2026-12-08T01:00:00.000Z';
 const order=[1,2,3,4,5,6],newOrder=[4,3,2,1,5,6],scores=o=>o.map((boat,i)=>({boat,score:60-i*5}));
 const row={date,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt,deadlineAt,rankedScores:scores(order),predictedOrder:order};
 const tickets=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)tickets.push([a,b,c]);
 const next={...row,race:2,morningNew:{ready:true,method:'morning_new_local_10_4_v1',capturedAt,rankedScores:scores(newOrder),predictedOrder:newOrder,main:tickets.slice(0,10),upset:tickets.slice(10,14)}};
 const records=[row,next,{...row,race:3,capturedAt:deadlineAt},{...row,race:4,collectionPhase:'outside_morning_window'},{...row,race:5,predictedOrder:newOrder}],original=JSON.stringify(records);
 const categories=build(records,date),picks=Object.values(categories).flat();
 assert.equal(picks.length,2);assert.equal(categories.main[0].rankingMethod,'legacy');assert.equal(categories.upset[0].rankingMethod,'morning_new_local_10_4_v1');
 assert.equal(JSON.stringify(categories.main[0].predictedOrder),JSON.stringify(order));assert.equal(JSON.stringify(categories.upset[0].predictedOrder),JSON.stringify(newOrder));
 assert.ok(picks.every(p=>p.capturedAt===capturedAt&&p.deadlineAt===deadlineAt&&p.rankedScores.length===6));assert.equal(JSON.stringify(records),original);
 const store=new Map(),env={MORNING_KV:{async put(k,v){store.set(k,v)},async get(k){return store.get(k)}}},key='morning:'+date;
 const archiveState={date,venues:[1],completedVenues:[],status:'partial',categoryEvidenceVersion:2,records,categories};
 await assert.rejects(persist(env,key,archiveState),/Morning archive invalid record/);
 assert.equal(store.has(key),false);
 const verifiedRecords=records.filter(x=>x.race!==3&&x.race!==5);
 await persist(env,key,{...archiveState,records:verifiedRecords});
 const payload=store.get(key),saved=JSON.parse(payload);
 assert.equal(saved.categories.main[0].rankingMethod,'legacy');assert.equal(saved.categories.upset[0].rankingMethod,'morning_new_local_10_4_v1');
 assert.equal(saved.persistenceAudit.counts.main.saved,1);assert.equal(saved.persistenceAudit.counts.upset.saved,1);
 delete saved.categories.main[0].rankingMethod;
 await assert.rejects(persist(env,key,saved),/Morning persistence evidence mismatch/);assert.equal(store.get(key),payload);
 console.log('Actual morning category provenance, evidence serialization and tamper rejection passed.');
}


// Shared recovery cohort: verify the actual production reader against isolated KV fixtures.
{
 const slice=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j);};
 const source=[
  slice('function validSavedMorningRecord(','// Frozen morning evidence'),
  slice('function yellowScoresValid(','function yellowStartValid('),
  slice('function validMorningNewPrediction(','function morningRankingSource('),
  slice('async function axisMemberRecoveryRead(','async function axisMemberMorning(')
 ].join('\n');
 const now=Date.parse('2026-12-08T04:00:00Z');
 class RecoveryDate extends Date {static now(){return now;}}
 const read=vm.runInNewContext(source+'\naxisMemberRecoveryRead;',{Date:RecoveryDate});
 const date='20261208',capturedAt='2026-12-08T00:15:00Z',deadlineAt='2026-12-08T01:00:00Z';
 const order=[1,2,3,4,5,6],rankedScores=order.map((boat,i)=>({boat,score:60-i*5}));
 const tickets=[];for(const a of order)for(const b of order)for(const c of order)if(new Set([a,b,c]).size===3)tickets.push([a,b,c]);
 const row=(race,extra={})=>({date,venue:1,race,ready:true,officialVerified:true,statsVerified:true,capturedAt,deadlineAt,rankedScores,predictedOrder:order,collectionPhase:'outside_morning_window',morningNew:{ready:true,method:'morning_new_local_10_4_v1',capturedAt,rankedScores,predictedOrder:order,main:tickets.slice(0,10),upset:tickets.slice(10,14)},...extra});
 const official=(race,extra={})=>({date,venue:1,race,verified:true,refundStatus:'none',finishOrder:order,payouts:[{combination:'1-2-3',yen:1200}],...extra});
 const store=new Map([
  ['morning:'+date,JSON.stringify({date,records:[row(2)]})],
  ['morning-recovery:v1:'+date,JSON.stringify({date,version:1,records:[row(1),row(1),row(2),row(3),row(4),row(5,{deadlineAt:'2026-12-08T05:00:00Z'}),row(6),row(7),row(8,{capturedAt:deadlineAt}),row(9,{collectionPhase:'morning_window'})]})],
  ['result-archive:v1:'+date,JSON.stringify({date,records:{'1:1':official(1),'1:3':official(3,{refundStatus:'yes'}),'1:4':official(4,{refundStatus:'unknown'}),'1:5':official(5),'1:6':official(6,{payouts:[{combination:'2-1-3',yen:999}]}),'1:7':official(7,{finishOrder:[6,5,4,3,2,1],payouts:[{combination:'6-5-4',yen:8000}]})}})]
 ]);
 let reads=0;const env={MORNING_KV:{async get(k){reads++;return store.get(k)},async put(){throw Error('Read-only recovery must not write')}}};
 assert.equal((await read(date,env)).status,'approval_pending');assert.equal(reads,0);
 const approved={...env,AXIS_MEMBER_MORNING_APPROVED:'1'},before=JSON.stringify([...store]);
 const data=await read(date,approved);assert.equal(data.status,'ok');
 const byRace=Object.fromEntries(data.records.map(x=>[x.race,x]));
 assert.equal(data.records.length,6);assert.equal(byRace[2],undefined);assert.equal(byRace[8],undefined);assert.equal(byRace[9],undefined);
 assert.equal(byRace[1].status,'hit');assert.equal(byRace[1].payout,1200);
 assert.equal(byRace[3].status,'excluded');assert.equal(byRace[3].actual,null);
 assert.equal(byRace[4].status,'pending');assert.equal(byRace[4].payout,null);
 assert.equal(byRace[5].status,'upcoming');assert.equal(byRace[5].actual,null);
 assert.equal(byRace[6].payout,null);assert.equal(byRace[7].status,'miss');assert.equal(byRace[7].payout,8000);
 assert.equal(JSON.stringify([...store]),before);
 store.set('morning-recovery:v1:'+date,JSON.stringify({date:'20261207',version:1,records:[]}));
 assert.equal((await read(date,approved)).status,'unavailable');
 store.delete('morning-recovery:v1:'+date);assert.equal((await read(date,approved)).status,'not_saved');
 console.log('Shared recovery reader: approval, separate cohort, duplicates, cutoff, refund, result and payout validation passed.');
}

 // Shared formation display: exercise the production sanitizer and actual client renderer.
{
 const i=src.indexOf('function axisMemberEntryDetails('),j=src.indexOf('async function axisOfficialReview(',i);
 assert.ok(i>=0&&j>i);
 const details=vm.runInNewContext(src.slice(i,j)+'\naxisMemberEntryDetails;');
 const input={entryOrder:[1,2,3,5,4,6],entrySource:'manual',entryStyles:['S','S','S','D','D','D'],kado:5,kadoFollower:4,kadoBasis:'confirmed'};
 assert.equal(details(input).kado,5);assert.equal(details(input).kadoFollower,4);
 assert.equal(details({...input,kadoBasis:'provisional_course4'}).kadoBasis,'provisional_course4');
 for(const bad of [{entryOrder:[1,2,3,5,5,6]},{entrySource:'unverified'},{kadoFollower:6},{kadoBasis:'unknown'},{kado:6},{kado:1,kadoFollower:2}]){
  const d=details({...input,...bad});assert.equal(d.kado,null);assert.equal(d.kadoFollower,null);
 }
 assert.equal(details({...input,entryStyles:['S','S','S','X','D','D']}).entryStyles,null);
 assert.equal(details(null).entryOrder,null);
 const a=src.indexOf('function renderMemberMethods(d)'),b=src.indexOf('function stopMember(',a);
 assert.ok(a>=0&&b>a);
 const node=()=>({children:[],style:{},dataset:{},textContent:'',append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}});
 const host=node(),researchHost=node(),document={getElementById(id){return id==='memberMethods'?host:id==='memberG2Methods'?researchHost:null},createElement(){return node()}};
 const copy=src.slice(src.indexOf('function axisCopyOrderText('),src.indexOf('function axisSharedMorningRaceButton('));
 const render=vm.runInNewContext(copy+'\n'+src.slice(a,b)+'\nrenderMemberMethods;',{document,axisSharedG2Cards(target){assert.equal(target,researchHost);target.append('G2 fixture')}});
 const method={main:[[1,2,3]],upset:[[2,1,3]],...details(input)};
 const flatten=n=>typeof n==='string'?n:[n.textContent,...n.children.map(flatten)].join('\n');
 render({plus:method});let output=flatten(host);
 assert.equal(host.children.length,2);assert.equal(flatten(researchHost).includes('G2 fixture'),true);assert.ok(!output.includes('G2 fixture'));
 assert.ok(output.includes('保存時の進入：1-2-3-5-4-6（手動）'));
 assert.ok(output.includes('角艇補正：5号艇（確認）'));
 assert.ok(output.includes('連動艇：4号艇'));
 render({plus:{...method,referenceRecalculation:true}});output=flatten(host);
 assert.ok(output.includes('参考再計算の進入：'));assert.ok(output.includes('未保存の参考再計算'));
 render({plus:{...method,kadoFollower:6}});output=flatten(host);
 assert.ok(output.includes('連動艇：なし・未確認'));
 assert.ok(!output.includes('5号艇の攻めに6号艇'));
 assert.ok(src.includes('Object.assign(plus,axisMemberEntryDetails(g))'));
 assert.ok(src.includes('referenceRecalculation:true,...axisMemberEntryDetails(plus)'));
 console.log('Shared formation display: archived and reference routes, invalid metadata and client labels passed.');
}

 // Shared page integration: actual HTML for both roles and client compilation.
{
 const begin=src.indexOf('function axisCopyOrderText('),end=src.indexOf('// Read-only official-source fallback;',begin);
 assert.ok(begin>=0&&end>begin);
 const page=vm.runInNewContext(src.slice(begin,end)+'\naxisMemberPage;',{Response,axisLegacyRaceSelect:()=>'<select></select>',axisSharedRacerCell:()=>{}});
 for(const admin of [false,true]){
  const response=page(false,admin),html=await response.text();
  for(const id of ['axisVenueConfidence','memberRoleVenueRates','memberRoleNotice','memberG2Methods','memberRacers','memberTableScroll','memberTableLeft','memberTableRight','memberScenario','memberMorningRows','memberFormation','load']){
   assert.ok(html.includes('id="'+id+'"'),'Missing shared element '+id);
  }
  for(const id of ['memberComparisons','memberMethods','gVenueRates','memberVenueRates'])assert.ok(!html.includes('id="'+id+'"'),'Obsolete panel remains '+id);
  assert.equal(html.includes('id="memberAdminMenu" hidden'),admin);
  const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);new vm.Script(script);
  assert.ok(script.includes("adminMenu.hidden=d.role!=='admin'"));
  assert.ok(script.includes("if(menu)menu.hidden=true"));
  assert.ok(script.includes("d.role!=="+JSON.stringify(admin?'admin':'member')));
  for(const route of ['/api/member/saved?','/api/member/morning?','/api/member/venue-rates?'])assert.ok(script.includes(route));
  assert.equal(response.headers.get('Cache-Control'),'no-store');
 }
 console.log('Shared page integration: both role HTML, client syntax, role menu and common elements passed.');
}

 // G2 scenario selection: actual shared client ranking block.
{
 const a=src.indexOf('const d2=memberScenarioData,source='),b=src.indexOf(" scenarioStatus.textContent='条件内",a);
 assert.ok(a>=0&&b>a);
 const run=vm.runInNewContext(scenarioSource+'\n(function(memberScenarioData,fixed,scenarioStatus){'+src.slice(a,b)+'\nreturn picks;})');
 const orders=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const data={g2Comparison:{scenarioOrders:orders}};
 for(const [fixed,n] of [[[[1],[],[]],20],[[[1,2],[3,4],[]],16],[[[1],[2],[3]],1]]){
  const p=run(data,fixed,{});
  assert.equal(p.total,n);assert.equal(p.main.length,Math.min(n,10));assert.equal(p.upset.length,Math.max(0,Math.min(n-10,10)));
  assert.equal(new Set([...p.main,...p.upset].map(x=>x.join('-'))).size,n);
  assert.ok([...p.main,...p.upset].every(x=>fixed.every((f,i)=>!f.length||f.includes(x[i]))));
 }
 const revised={...data,g2BeforeReference:{scenarioOrders:orders.slice().reverse()}};
 assert.equal(run(revised,[[1],[],[]],{}).main[0].join('-'),'1-6-5');
 const role={...data,newResearch:{review:{scenarioOrders:orders.slice().reverse()}}};
 assert.equal(run(role,[[1],[],[]],{}).main[0].join('-'),'1-6-5','integrated review ranking takes precedence');
 for(const bad of [orders.slice(0,119),[...orders.slice(0,-1),orders[0]],[...orders.slice(0,-1),[1,1,2]]]){
  assert.equal(run({g2Comparison:{scenarioOrders:bad}},[[1],[],[]],{}),undefined);
 }
 const unified={date:'20261218',g2Comparison:{scenarioOrders:orders},newResearch:{morning:{scenarioOrders:orders.slice().reverse()}}};
 assert.equal(run(unified,[[1],[],[]],{}).main[0].join('-'),'1-6-5');
 assert.equal(run({...unified,newResearch:{}},[[1],[],[]],{}),undefined,'Current-date fixed scenario must not fall back to retired ranking');
 assert.equal(run({...unified,manualEntry:{revision:'a'}},[[1],[],[]],{}),undefined,'Unconfirmed manual must not use nonmanual ranking');
 assert.equal(run({...unified,manualEntry:{revision:'a'},newResearch:{...unified.newResearch,manual:{scenarioOrders:orders}}},[[1],[],[]],{}).main[0].join('-'),'1-2-3');
 console.log('G2 scenario: fixed positions, revised precedence, malformed and duplicate orders passed.');
}

// G2 before-info venue aggregation: isolate actual production reducer and KV reads.
{
 const a=src.indexOf('async function axisMemberG2BeforeVenueDay('),b=src.indexOf('async function axisMemberVenueRates(',a);
 assert.ok(a>=0&&b>a);
 const date='20261208',capturedAt='2026-12-08T00:00:00Z',deadlineAt='2026-12-08T01:00:00Z';
 const rows=[1,2,3,4,5,6].map(race=>({date,venue:race===6?2:1,race,capturedAt,deadlineAt}));
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const main=orders.slice(0,10),upset=orders.slice(10,20);
 const predictions=rows.map(row=>({...row,status:'different',order:[2,1,3],actual:'1-2-3',hit:{main:false,upset:false},payout:1200}));
 const before={date,records:{'1:1':{capturedAt:'2026-12-08T00:50:00Z'},'1:3':{capturedAt:'2026-12-07T23:59:00Z'},'1:4':{capturedAt:'2026-12-08T00:50:00Z'},'1:5':{capturedAt:deadlineAt},'2:6':{capturedAt:'2026-12-08T00:50:00Z'}}};
 let reads=0,archiveReads=0;
 const env={MORNING_KV:{async get(key){assert.equal(key,'before-archive:v1:'+date);reads++;return JSON.stringify(before)},async put(){throw Error('Read-only aggregation must not write')}}};
 const readArchive=async()=>{archiveReads++;return {morning:{records:rows},archive:{}}};
 const aggregate=vm.runInNewContext(src.slice(a,b)+'\naxisMemberG2BeforeVenueDay;',{
  axisG2MorningRows:()=>predictions,
  axisG2Projection:row=>row.race===4?null:{referenceRecalculation:true,order:[1,2,3],main,upset:row.race===6?main:upset}
 });
 assert.equal(await aggregate(date,env,readArchive),null);
 assert.equal(await aggregate(date,{...env,AXIS_MEMBER_MORNING_APPROVED:'1'},readArchive),null);
 assert.equal(reads,0);assert.equal(archiveReads,0);
 const result=await aggregate(date,{...env,AXIS_MEMBER_MORNING_APPROVED:'1',AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'1'},readArchive);
 assert.equal(reads,1);assert.equal(archiveReads,1);
 for(const [key,value] of Object.entries({eligible:6,missingBefore:1,invalidTime:2,rejectedProjection:1,accepted:2,duplicateRaces:0}))assert.equal(result.audit[key],value,key);
 for(const [key,value] of Object.entries({matched:2,exact:2,morningExact:0,firstCorrect:2,morningFirstCorrect:0,thirdCorrect:2,morningThirdCorrect:2,topThreeCorrect:2,morningTopThreeCorrect:2,ticketMatched:1,mainHits:1,upsetHits:0,eitherHits:1,payoutMatched:1,mainReturn:1200,upsetReturn:0,morningMainReturn:0,morningUpsetReturn:0}))assert.equal(result.nation[key],value,key);
 assert.equal(result.venues[1].matched,1);assert.equal(result.venues[2].matched,1);
 assert.equal(result.venues[2].ticketMatched,0);
 assert.equal(result.auditVenues[1].invalidTime,2);
 assert.equal(result.auditVenues[2].accepted,1);
 console.log('G2 before venue: matched cohort, approval, cutoff, missing data, invalid orders and payout passed.');
}


// G2 revised snapshot: exercise actual writer with isolated KV and clock.
{
 const a=src.indexOf('async function saveAxisG2BeforeSnapshot('),b=src.indexOf('function axisG2MorningRows(',a);
 assert.ok(a>=0&&b>a);
 const date='20261210',end=Date.parse('2026-12-10T01:00:00Z'),at=end-600000;
 const row={date,venue:1,race:2,deadlineAt:new Date(end).toISOString(),capturedAt:new Date(at-600000).toISOString()};
 const before={capturedAt:new Date(at).toISOString()};
 let time=at+1000,valid=true,projection=true,advance=false,puts=0;
 const records=new Map(),key='g2-before-frozen:v1:'+date+':1:2';
 const kv={async get(k){if(advance)time=end;return records.get(k)||null},async put(k,v){puts++;records.set(k,v)}};
 const save=vm.runInNewContext(src.slice(a,b)+'\nsaveAxisG2BeforeSnapshot;',{
  axisG2MorningRows:()=>valid?[{main:[[1,2,3]],upset:[[2,1,3]]}]:[],
  axisG2Projection:()=>projection?{method:'axis_g2_before_m5_reference_v1',referenceRecalculation:true,order:[1,2,3]}:null
 });
 const clock=()=>time;
 assert.equal(await save(kv,date,row,before,clock),'saved');
 const frozen=JSON.parse(records.get(key));
 assert.equal(frozen.savedAt,new Date(time).toISOString());
 assert.equal(frozen.beforeCapturedAt,before.capturedAt);
 assert.equal(frozen.prediction.referenceRecalculation,undefined);
 assert.equal(await save(kv,date,row,before,clock),'exists');
 assert.equal(puts,1);
 records.clear();
 valid=false;assert.equal(await save(kv,date,row,before,clock),'ineligible');valid=true;
 projection=false;assert.equal(await save(kv,date,row,before,clock),'ineligible');projection=true;
 time=at-1;assert.equal(await save(kv,date,row,before,clock),'ineligible');
 time=at+1000;advance=true;assert.equal(await save(kv,date,row,before,clock),'ineligible');
 assert.equal(await save(kv,date,row,before,clock),'ineligible');
 assert.equal(puts,1);
 console.log('G2 revised snapshot: separate key, immutable retry, invalid evidence and deadline crossing passed.');
}


// Frozen G2 revised reader: reject malformed and late snapshots, preserve original orders.
{
 const a=src.indexOf('function axisG2FrozenBefore('),b=src.indexOf('async function readAxisG2FrozenBefore(',a);
 assert.ok(a>=0&&b>a);
 const va=src.indexOf('function axisG2SelectionMetricsValid('),vb=src.indexOf('function axisG2SelectMorning(',va);assert.ok(va>=0&&vb>va);
 const read=vm.runInNewContext(src.slice(va,vb)+src.slice(a,b)+'\naxisG2FrozenBefore;');
 const date='20261210',row={venue:1,race:2,capturedAt:'2026-12-10T00:00:00Z',deadlineAt:'2026-12-10T01:00:00Z'},beforeCapturedAt='2026-12-10T00:50:00Z',savedAt='2026-12-10T00:51:00Z',now=Date.parse('2026-12-10T02:00:00Z');
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const main=orders.slice(0,10),upset=orders.filter(a=>a[0]!==1).slice(0,10);
 const prediction={method:'axis_g2_before_m5_reference_v1',extensionVersion:'g2_order_20_v1',capturedAt:row.capturedAt,beforeCapturedAt,courseAssumed:false,order:[1,2,3],predictedOrder:[1,2,3,4,5,6],evaluationOrder:[1,2,3,4,5,6],main,upset};
 const snapshot={version:1,date,venue:1,race:2,morningCapturedAt:row.capturedAt,deadlineAt:row.deadlineAt,beforeCapturedAt,savedAt,prediction};
 const morning={main,upset,actual:'1-2-3',status:'match',payout:1200};
 const saved=read(snapshot,row,date,morning,now);
 assert.equal(saved.frozenBefore,true);assert.equal(saved.referenceRecalculation,false);assert.equal(saved.hit.main,true);assert.equal(saved.payout,1200);
 assert.equal(read(snapshot,row,date,{...morning,status:'excluded',actual:null},now).hit,null);
 for(const bad of [{...snapshot,race:3},{...snapshot,savedAt:row.deadlineAt},{...snapshot,savedAt:'2026-12-10T00:49:00Z'},{...snapshot,prediction:{...prediction,upset:main}},{...snapshot,prediction:{...prediction,manualCourseApplied:true}}])assert.equal(read(bad,row,date,morning,now),null);
 assert.equal(read(snapshot,row,date,morning,Date.parse(beforeCapturedAt)),null);
 assert.equal(read(null,row,date,morning,now),null);
 console.log('G2 revised frozen read: identity, order integrity, settlement and deadline validation passed.');
}


// Frozen G2 venue cohort: bulk reads, missing/invalid isolation and paired payout.
{
 const a=src.indexOf('function axisG2FrozenTotals('),b=src.indexOf('async function axisMemberVenueRates(',a);
 assert.ok(a>=0&&b>a);
 const date='20261210',rows=[1,2,3,4,5].map(race=>({date,venue:race===5?2:1,race,actual:'1-2-3',order:[2,1,3],status:race===4?'excluded':'different',hit:{main:false,upset:race===5},payout:race===5?null:1200}));
 const key=p=>'g2-before-frozen:v1:'+date+':'+p.venue+':'+p.race;
 const store=new Map([[key(rows[0]),JSON.stringify({valid:true})],[key(rows[2]),'{bad'],[key(rows[4]),JSON.stringify({valid:true})]]);
 let calls=0;
 const env={AXIS_MEMBER_MORNING_APPROVED:'1',AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'1',MORNING_KV:{async get(keys,type){calls++;assert.ok(Array.isArray(keys)&&keys.length<=100);assert.equal(type,'text');return new Map(keys.map(k=>[k,store.get(k)??null]));},async put(){throw Error('read only')}}};
 const aggregate=vm.runInNewContext(src.slice(a,b)+'\naxisMemberG2FrozenVenueDay;',{
  axisG2MorningRows:()=>rows,
  axisG2FrozenBefore:s=>s.valid?{order:[1,2,3],hit:{main:true,upset:false}}:null
 });
 const read=async()=>({morning:{records:rows},archive:{}});
 assert.equal(await aggregate(date,{...env,AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'0'},read),null);
 assert.equal(calls,0);
 const result=await aggregate(date,env,read);
 assert.equal(calls,1);
 for(const [k,v] of Object.entries({eligible:4,matched:2,missing:1,invalid:1,exact:2,morningExact:0,mainHits:2,morningUpsetHits:1,payoutMatched:1,mainReturn:1200,morningUpsetReturn:0}))assert.equal(result.nation[k],v,k);
 assert.equal(result.venues[1].matched,1);assert.equal(result.venues[2].matched,1);
 assert.equal(result.venues[2].payoutMatched,0);
 console.log('Frozen G2 venue: approval, bulk reads, exclusions, paired counts and payouts passed.');
}


// Automatic G2 refresh: the actual production gate must reject stale selection,
// hidden page, manual formation and post-deadline requests.
{
 const a=src.indexOf('function memberG2RefreshEligible('),b=src.indexOf('let memberG2RefreshBusy=',a);
 assert.ok(a>=0&&b>a);
 const eligible=vm.runInNewContext(src.slice(a,b)+'\nmemberG2RefreshEligible;');
 const now=Date.parse('2026-12-10T01:00:00Z'),state={authorized:true,stopped:false,loading:false,hidden:false,manual:false,frozen:false,today:'20261210',date:'20261210',venue:'1',race:'2',loadedDate:'20261210',loadedVenue:1,loadedRace:2,cutoff:now+900000};
 assert.equal(eligible(state,now),true);
 for(const bad of [{authorized:false},{stopped:true},{loading:true},{hidden:true},{manual:true},{frozen:true},{today:'20261211'},{loadedDate:'20261209'},{loadedVenue:2},{loadedRace:3},{cutoff:now},{cutoff:now-1},{cutoff:now+900001},{cutoff:NaN}])assert.equal(eligible({...state,...bad},now),false,JSON.stringify(bad));
 console.log('G2 automatic refresh: predeadline window, identity, authorization and manual isolation passed.');
}


// Execute the real selected-race refresh, with read-only and interactive responses.
{
 const a=src.indexOf('function memberG2RefreshEligible('),b=src.indexOf('function memberTick()',a);
 assert.ok(a>=0&&b>a);
 let clock=Date.parse('2026-12-12T03:07:00Z'),cutoff=clock+900000;
 const date='20261212',deadlineAt=new Date(cutoff).toISOString(),orders=[];
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)orders.push([i,j,k]);
 const p={order:orders[0],deadlineAt,main:orders.slice(0,10),upset:orders.slice(10,20),interactiveReference:true,referenceRecalculation:true,actual:null,hit:null,payout:null};
 const requests=[],host={replaceChildren(){}},out={textContent:''},status={textContent:''};
 let response={date,venue:23,race:4,g2Comparison:p,g2BeforeReference:null};
 const ctx={Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},URLSearchParams,AbortSignal,authorized:true,stopped:false,loading:false,memberManual:null,generation:1,day:{value:'2026-12-12'},venue:{value:'23'},race:{value:'4'},memberScenarioData:{date,venue:23,race:4,g2Comparison:p},document:{hidden:false,getElementById:()=>host},fetch:async url=>{requests.push(url);return {ok:true,status:200,json:async()=>response};},memberAccessResponse:()=>false,axisSharedG2Cards(){},renderMemberRacers(){},scenarioResult:host,scenarioStatus:{},out,status};
 const refresh=vm.runInNewContext(src.slice(a,b)+'\nrefreshMemberG2;',ctx);
 await refresh();assert.equal(requests.length,1);assert.ok(!requests[0].includes('g2Only'));
 await refresh();assert.equal(requests.length,1);
 clock+=120000;response={...response,g2BeforeReference:{...p,actual:'1-2-3'}};await refresh();assert.equal(ctx.memberScenarioData.g2BeforeReference,undefined);
 clock+=120000;response={...response,g2BeforeReference:{...p}};await refresh();assert.equal(ctx.memberScenarioData.g2BeforeReference.interactiveReference,true);assert.ok(out.textContent.includes('未保存'));
 clock+=60000;await refresh();assert.ok(requests.at(-1).includes('g2Only=1'));
 clock=cutoff;const prior=requests.length;await refresh();assert.equal(requests.length,prior);
 console.log('G2 interactive auto-refresh: window, bounded requests, unsaved label, saved-only upgrade and closed guard passed.');
}

// Morning G2 screening: relative order mass and disjoint category selection.
{
 const a=src.indexOf('function axisG2SelectionMetrics('),b=src.indexOf('function buildAxisG2Morning(',a);
 assert.ok(a>=0&&b>a);
 const {metrics,select}=vm.runInNewContext(src.slice(a,b)+'\n({metrics:axisG2SelectionMetrics,select:axisG2SelectMorning});');
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const main=orders.slice(0,10),upset=orders.filter(a=>a[0]!==1).slice(0,10);
 const uniform=metrics(orders.map(order=>({order,score:0})),main,upset);
 assert.ok(Math.abs(uniform.main-1/12)<1e-12);
 assert.ok(Math.abs(uniform.upset-1/12)<1e-12);
 assert.ok(Math.abs(uniform.chaos-1)<1e-12);
 assert.ok(Math.abs(uniform.boatOne-1/6)<1e-12);
 const focused=metrics(orders.map((order,i)=>({order,score:i===0?10:0})),main,upset);
 assert.ok(focused.main>uniform.main&&focused.chaos<uniform.chaos);
 assert.equal(metrics(orders.slice(0,119).map(order=>({order,score:0})),main,upset),null);
 const rows=Array.from({length:65},(_,i)=>({venue:1+Math.floor(i/12),race:1+i%12,g2Saved:true,selectionMetrics:{version:'g2_relative_weights_v1',main:.1+i/1000,upset:.2-i/1000,chaos:.5+i/1000,boatOne:.3+i/1000}}));
 const result=select(rows),all=Object.values(result.categories).flat();
 assert.equal(result.eligible,65);assert.equal(all.length,60);
 assert.equal(new Set(all.map(p=>p.venue+':'+p.race)).size,60);
 assert.ok(Object.values(result.categories).every(x=>x.length===20));
 assert.equal(result.boatOne.length,20);
 assert.equal(result.categories.main[0].venue,rows[64].venue);
 assert.equal(result.categories.main[0].race,rows[64].race);
 assert.equal(select([...rows,rows[0]]).eligible,64);
 assert.equal(select([{...rows[0],selectionMetrics:null}]).eligible,0);
 assert.equal(select(rows.slice(0,4)).categories.chaos.length,1);
 assert.equal(JSON.stringify(select(rows)),JSON.stringify(select(rows.slice().reverse())));
 const three=rows.slice(0,4).map((p,i)=>({...p,selectionMetrics:{version:'g2_relative_weights_v1',main:[.8,.2,.35,.05][i],upset:[.05,.5,.15,.03][i],chaos:[.5,.5,.99,.1][i],boatOne:.2}}));
 const fresh=select(three,true);assert.equal(fresh.method,'g2_outside_mass_v2');assert.equal(fresh.categories.main[0].race,three[0].race);assert.equal(fresh.categories.upset[0].race,three[1].race);assert.equal(fresh.categories.chaos[0].race,three[3].race);assert.equal(select(three).categories.chaos[0].race,three[2].race);
 console.log('G2 morning screening: score weights, deterministic disjoint 60 slots and missing evidence passed.');
}


// Morning G2 selection freeze: fixed identity, no historical reconstruction, no expired races.
{
 const a=src.indexOf('function axisG2SelectionMetrics('),b=src.indexOf('function buildAxisG2Morning(',a);
 assert.ok(a>=0&&b>a);
 const date='20261211',at=Date.parse('2026-12-11T00:05:00Z');
 const capturedAt='2026-12-10T23:30:00Z',deadlineAt='2026-12-11T01:30:00Z';
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const main=orders.slice(0,10),upset=orders.filter(a=>a[0]!==1).slice(0,10);
 const rows=Array.from({length:65},(_,i)=>({venue:1+Math.floor(i/12),race:1+i%12,capturedAt,deadlineAt,order:[1,2,3],main,upset,extensionVersion:'g2_order_20_v1',selectionMetrics:{version:'g2_relative_weights_v1',main:.1+i/1000,upset:.2-i/1000,chaos:.5+i/1000,boatOne:.3+i/1000}}));
 const store=new Map([['morning:'+date,JSON.stringify({date,records:rows})]]);
 const key='g2-morning-selection:v1:'+date;
 const env={MORNING_KV:{async get(k){return store.get(k)||null},async put(k,v){store.set(k,v)}}};
 const {freeze,read}=vm.runInNewContext(src.slice(a,b)+'\n({freeze:freezeAxisG2MorningSelection,read:axisG2ReadMorningSelection});',{axisG2MorningRows:records=>records});
 assert.equal(await freeze(env,date,()=>at-600000),'outside_window');
 assert.equal(await freeze(env,date,()=>at+600000),'outside_window');
 assert.equal(await freeze(env,date,()=>at),'saved');
 const original=store.get(key),snapshot=JSON.parse(original);
 assert.equal(snapshot.eligible,65);
 const display=rows.map(p=>({...p,g2Saved:true,status:'different',actual:'2-1-3'}));
 const fixed=read(snapshot,date,display,at+3600000);
 assert.equal(fixed.method,'g2_relative_weights_frozen_v1');
 assert.equal(fixed.categories.main.length,20);
 assert.equal(fixed.categories.main[0].actual,'2-1-3');
 assert.equal(read(snapshot,date,display,at-1),null);
 assert.equal(read({...snapshot,eligible:64,boatOne:[]},date,display,at),null);
 assert.equal(read(snapshot,date,display.filter(p=>!(p.venue===fixed.categories.main[0].venue&&p.race===fixed.categories.main[0].race)),at),null);
 assert.equal(await freeze(env,date,()=>at+1000),'exists');
 assert.equal(store.get(key),original);
 store.delete(key);
 store.set('morning:'+date,JSON.stringify({date,records:rows.map(p=>({...p,deadlineAt:capturedAt}))}));
 assert.equal(await freeze(env,date,()=>at),'no_eligible');
 assert.equal(store.has(key),false);
 assert.equal(read({...snapshot,selectionMethod:'g2_outside_mass_v2'},date,display,at),null);
 console.log('G2 fixed morning selection: freeze window, immutable retry, saved identity, settlement overlay and closed-race exclusion passed.');
}


// Fixed weather candidate uses the real projection, writer and reader.
{
 const a=src.indexOf('const AXIS_G2_MORNING_RATIO='),b=src.indexOf('async function readAxisG2FrozenBefore(',a);
 assert.ok(a>=0&&b>a);
 const date='20261211',capturedAt='2026-12-10T23:30:00Z',beforeCapturedAt='2026-12-11T00:50:00Z',deadlineAt='2026-12-11T01:00:00Z',now=Date.parse('2026-12-11T00:51:00Z');
 class FixedDate extends Date{static now(){return now;}}
 const boats=[1,2,3,4,5,6],row={date,venue:7,race:2,capturedAt,deadlineAt,collectionPhase:'morning_08',rankedScores:boats.map(boat=>({boat,score:45})),raceCard:{racers:boats.map(boat=>({boat,name:'fixture'+boat})),statsByBoat:boats.map(boat=>({boat,nationwide:{winRate:5},local:{winRate:5},motor:{secondPlaceRate:35},averageST:.17}))}};
 const before={date,venue:7,race:2,deadlineAt,capturedAt:beforeCapturedAt,exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'fixture'+boat,exhibitionTime:6.7}))},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.15}))},weather:{verified:true,windSpeed:6,waveHeight:5}};
 const {project,save,read}=vm.runInNewContext(src.slice(a,b)+'\n({project:axisG2Projection,save:saveAxisG2BeforeSnapshot,read:axisG2FrozenBefore});',{Date:FixedDate,validSavedMorningRecord:()=>true,yellowStartValid:()=>true,last50RacerNamesMatch:(a,b)=>a===b,jstDateFromUtc:()=>date});
 const interactive={...row,capturedAt:beforeCapturedAt,collectionPhase:'interactive_reference'};
 assert.equal(project(interactive,date,null),null);
 const live=project(interactive,date,null,null,true,false,false,true);
 assert.equal(live.main.length,10);assert.equal(live.upset.length,10);assert.equal(live.predictedOrder.length,6);
 assert.equal(project(interactive,date,before,null,true,false,false,true).order.length,3);
 assert.equal(project(interactive,date,before,null,true,true,false,true),null);
 assert.equal(project({...interactive,deadlineAt:beforeCapturedAt},date,null,null,true,false,false,true),null);
 assert.equal(project({...interactive,capturedAt:deadlineAt},date,null,null,true,false,false,true),null);
 assert.equal(project(interactive,'20261210',null,null,true,false,false,true),null);
 console.log('Interactive G2: explicit unsaved path, verified deadline and trial exclusion passed.');
 row.morningG2=project(row,date,null);
 assert.equal(row.morningG2.main.length,10);
 const baseline=project(row,date,before,null,true);
 const trial=project(row,date,before,null,true,true);
 const integrated=project(row,date,before,null,true,false,true);
 assert.equal(integrated.method,'axis_g2_before_integrated_trial_v1');
 assert.equal(integrated.integratedTrial,true);
 assert.equal(integrated.trialCoverage.numericST,6);
 assert.equal(integrated.trialCoverage.tilt,0);
 assert.equal(integrated.trialCoverage.verifiedStyles,false);
 assert.equal(integrated.trialCoverage.venueApplied,false);
 assert.equal(integrated.scenarioOrders.length,120);
 assert.equal(new Set([...integrated.main,...integrated.upset].map(x=>x.join('-'))).size,20);
 assert.equal(project(row,date,before,null,true,true,true),null);
 assert.equal(project(row,date,{...before,weather:null},null,true,false,true),null);
 assert.equal(project(row,date,before,{},true,false,true),null);
 const complete={...before,venue:13,start:{verified:true,rows:before.start.rows.map(v=>({...v,startStyle:v.course>=4?'D':'S',startStyleVerified:true,startTiming:v.boat===3?'F.01':.15}))},exhibition:{verified:true,rows:before.exhibition.rows.map(v=>({...v,tilt:0}))}};
 const venueTrial=project({...row,venue:13},date,complete,null,true,false,true);
 assert.equal(venueTrial.trialCoverage.numericST,5);
 assert.equal(venueTrial.trialCoverage.tilt,6);
 assert.equal(venueTrial.trialCoverage.verifiedStyles,true);
 assert.equal(venueTrial.trialCoverage.venueApplied,true);
 assert.equal(baseline.method,'axis_g2_before_m5_reference_v1');
 assert.equal(trial.method,'axis_g2_before_weather_trial_v1');
 assert.equal(trial.weatherTrial,true);
 const zero=project(row,date,{...before,weather:{verified:true,windSpeed:0,waveHeight:0}},null,true,true);
 assert.equal(JSON.stringify(zero.scenarioOrders),JSON.stringify(baseline.scenarioOrders));
 const dry=project(row,date,{...before,weather:{verified:false}},null,true);
 assert.equal(JSON.stringify(dry.scenarioOrders),JSON.stringify(baseline.scenarioOrders));
 for(const bad of [null,{verified:false,windSpeed:6,waveHeight:5},{verified:true,windSpeed:'6',waveHeight:5},{verified:true,windSpeed:-1,waveHeight:5},{verified:true,windSpeed:6,waveHeight:501}])assert.equal(project(row,date,{...before,weather:bad},null,false,true),null);
 assert.equal(project(row,date,before,{},false,true),null);
 assert.equal(project(row,date,null,null,false,true),null);
 // The first-place-only offset cannot change the relative order of combinations sharing a first boat.
 for(const boat of boats)assert.equal(JSON.stringify(trial.scenarioOrders.filter(x=>x[0]===boat)),JSON.stringify(baseline.scenarioOrders.filter(x=>x[0]===boat)));
 assert.equal(trial.scenarioOrders.length,120);
 const store=new Map(),kv={async get(k){return store.get(k)||null},async put(k,v){store.set(k,v)}};
 assert.equal(await save(kv,date,row,before,()=>now),'saved');
 const key='g2-before-frozen:v1:'+date+':7:2',snapshot=JSON.parse(store.get(key));
 assert.equal(snapshot.prediction.method,baseline.method);
 assert.equal(snapshot.weatherTrialPrediction.method,trial.method);
 assert.equal(snapshot.integratedTrialPrediction.method,integrated.method);
 assert.equal(JSON.stringify(snapshot.integratedTrialPrediction.main),JSON.stringify(integrated.main));
 assert.equal(JSON.stringify(snapshot.prediction.main),JSON.stringify(baseline.main));
 assert.equal(JSON.stringify(snapshot.weatherTrialPrediction.main),JSON.stringify(trial.main));
 const morning={...row.morningG2,status:'upcoming',actual:null};
 assert.ok(read(snapshot,row,date,morning,now));
 assert.ok(read(snapshot,row,date,morning,now,true)?.weatherTrial);
 assert.ok(read(snapshot,row,date,morning,now,false,true)?.integratedTrial);
 assert.equal(read({...snapshot,integratedTrialPrediction:snapshot.prediction},row,date,morning,now,false,true),null);
 assert.equal(read(snapshot,row,date,morning,now,true,true),null);
 assert.equal(read({...snapshot,weatherTrialPrediction:snapshot.prediction},row,date,morning,now,true),null);
 assert.equal(read({...snapshot,prediction:snapshot.weatherTrialPrediction},row,date,morning,now),null);
 assert.equal(await save(kv,date,row,before,()=>now),'exists');
 assert.equal(await save(kv,date,row,before,()=>Date.parse(deadlineAt)),'ineligible');
 console.log('G2 weather trial: actual paired projection, immutable save, isolated method validation and unchanged baseline passed.');
}


// Three G2 revised variants: identical settled cohort, single bulk read, missing
// variants excluded from all three denominators and no extra storage writes.
{
 const a=src.indexOf('function axisG2FrozenTotals('),b=src.indexOf('async function axisMemberVenueRates(',a);
 assert.ok(a>=0&&b>a);
 const date='20261211',rows=[1,2,3,4,5,6].map(race=>({date,venue:race>=5?2:1,race,actual:'1-2-3',order:[2,1,3],status:race===4?'excluded':'different',hit:{main:false,upset:false},payout:race===5?null:1200}));
 const key=p=>'g2-before-frozen:v1:'+date+':'+p.venue+':'+p.race;
 const baseline={order:[1,2,3],hit:{main:true,upset:false}},weather={order:[1,3,2],hit:{main:false,upset:true}},integrated={order:[2,1,3],hit:{main:false,upset:false}};
 const triple={baseline,weather,integrated};
 const store=new Map([[key(rows[0]),JSON.stringify(triple)],[key(rows[1]),JSON.stringify({baseline,weather})],[key(rows[2]),'{bad'],[key(rows[3]),JSON.stringify(triple)],[key(rows[4]),JSON.stringify(triple)],[key(rows[5]),JSON.stringify({baseline,integrated})]]);
 let calls=0;
 const env={AXIS_MEMBER_MORNING_APPROVED:'1',AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'1',MORNING_KV:{async get(keys,type){calls++;assert.equal(type,'text');return new Map(keys.map(k=>[k,store.get(k)??null]));},async put(){throw Error('read only')}}};
 const aggregate=vm.runInNewContext(src.slice(a,b)+'\naxisMemberG2FrozenVenueDay;',{
  axisG2MorningRows:()=>rows,
  axisG2FrozenBefore:(s,row,date,p,now,w,i)=>s?.[i?'integrated':w?'weather':'baseline']||null
 });
 const read=async()=>({morning:{records:rows},archive:{}});
 const result=await aggregate(date,env,read),q=result.trials.nation;
 assert.equal(calls,1);
 assert.equal(result.nation.matched,4);
 for(const [k,v] of Object.entries({eligible:5,matched:2,baselineUnavailable:1,weatherUnavailable:1,integratedUnavailable:1,payoutMatched:1}))assert.equal(q[k],v,k);
 assert.equal(q.baseline.exact,2);assert.equal(q.weather.first,2);assert.equal(q.integrated.first,0);
 assert.equal(q.baseline.mainHits,2);assert.equal(q.weather.upsetHits,2);assert.equal(q.integrated.eitherHits,0);
 assert.equal(q.baseline.mainReturn,1200);assert.equal(q.weather.upsetReturn,1200);
 assert.equal(result.trials.venues[1].matched,1);assert.equal(result.trials.venues[2].matched,1);
 assert.equal(result.trials.venues[2].payoutMatched,0);
 console.log('G2 trials common cohort: independent denominators, exclusions and shared bulk read passed.');
}


// Shared morning selection must resolve exactly the same fixed snapshot for both UIs,
// retain official settlement and never substitute old tickets for missing G2 evidence.
{
 const a=src.indexOf('function axisG2SelectionMetricsValid('),b=src.indexOf('function buildAxisG2Morning(',a);
 const c=src.indexOf('async function axisG2MorningDisplaySelection('),d=src.indexOf('async function axisMemberMorning(',c);
 assert.ok(a>=0&&b>a&&c>=0&&d>c);
 const {view,identity}=vm.runInNewContext(src.slice(a,b)+src.slice(c,d)+'\n({view:axisG2MorningDisplaySelection,identity:axisG2SelectionIdentity});');
 const date='20261211',savedAt='2026-12-11T00:05:00Z',capturedAt='2026-12-10T23:20:00Z',deadlineAt='2026-12-11T03:00:00Z';
 const tickets=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)tickets.push([a,b,c]);
 const rows=[1,2,3].map((race,i)=>({venue:1,race,capturedAt,deadlineAt,order:[1,2,3],evaluationOrder:[1,2,3,4,5,6],predictedOrder:[1,2,3,4,5,6],main:tickets.slice(0,10),upset:tickets.slice(20,30),extensionVersion:'g2_order_20_v1',status:'match',actual:'1-2-3',hit:{main:true,upset:false},payout:1200,selectionMetrics:{version:'g2_relative_weights_v1',main:.5-i*.05,upset:.2+i*.02,chaos:.7,boatOne:.6}}));
 const old={main:[{venue:1,race:1,main:[[6,5,4]]},{venue:1,race:4,main:[[6,5,4]]}],upset:[],chaos:[]};
 let raw=null,reads=0;
 const kv={async get(key){assert.equal(key,'g2-morning-selection:v1:'+date);reads++;return raw;},async put(){throw Error('read only')}};
 const tentative=await view(kv,date,rows,old,[]);
 assert.equal(tentative.g2SelectionMethod,'g2_relative_weights_v1');
 assert.equal(tentative.g2SelectionEligible,3);
 assert.equal(new Set(Object.values(tentative.g2Categories).flat().map(p=>p.race)).size,3);
 assert.equal(tentative.g2Categories.main[0].status,'hit');
 const categories=Object.fromEntries(Object.entries(tentative.g2Categories).map(([k,v])=>[k,v.map(identity)]));
 raw=JSON.stringify({version:1,date,savedAt,eligible:3,categories,boatOne:tentative.g2BoatOne.map(identity)});
 // Evaluate the fixed historical snapshot on a clock after its timestamp.
 const original=Date.now;
 const fixedView=vm.runInNewContext(src.slice(a,b)+src.slice(c,d)+'\naxisG2MorningDisplaySelection;',{
   Date:class extends Date{static now(){return Date.parse('2026-12-11T05:00:00Z');}}
 });
 const fixed=await fixedView(kv,date,rows,old,[]);
 assert.equal(fixed.g2SelectionMethod,'g2_relative_weights_frozen_v1');
 assert.equal(fixed.g2SelectionSavedAt,savedAt);
 assert.equal(JSON.stringify(fixed.g2Categories),JSON.stringify(tentative.g2Categories));
 raw=null;
 const fallback=await view(kv,date,rows.map(p=>({...p,selectionMetrics:null})),old,[]);
 assert.equal(fallback.g2SelectionMethod,'legacy_screening');
 assert.equal(fallback.g2Categories.main[0].main.length,10);
 assert.equal(fallback.g2Categories.main.length,1,'Do not count missing G2 rows as ranked candidates');
 assert.equal(fallback.g2SavedCount,3);
 const orderOnly=await view(kv,date,rows.map(({main,upset,extensionVersion,...p})=>p),old,[]);
 assert.equal(orderOnly.g2SavedCount,0);
 assert.equal(orderOnly.g2OrderOnlyCount,3);
 assert.equal(orderOnly.g2Categories.main.length,0);
 assert.equal(reads,4);
 console.log('Shared G2 morning selection: fixed identity, official result, no old-ticket substitution passed.');
}
// Legacy admin uses independent G2 snapshot, and the fast GET refresh returns before legacy writes.
{
 const a=src.indexOf("if(u.pathname==='/api/morning/race-predictions')"),b=src.indexOf("if(u.pathname==='/api/research/bonus-weather')",a);
 assert.ok(a>=0&&b>a);
 const route=src.slice(a,b);
 assert.ok(route.includes('axisSharedG2Data(state,date,venue,race,resultArchive,await axisLatestBeforeView(')&&route.includes('g2Frozen,evidence)'));
 const start=route.indexOf("if(request.method==='GET'&&u.searchParams.get('g2Only')==='1')");
 const end=route.indexOf(" const [state,beforeArchive,evidence]=await Promise.all(",start);
 assert.ok(start>=0&&end>start);
 const branch=route.slice(start,end);
 assert.ok(branch.includes('readAxisG2FrozenBefore')&&branch.includes('axisSharedG2Data')&&!branch.includes('.put('));
 const ui=src.slice(src.indexOf('let legacyG2RefreshBusy='),src.indexOf('async function renderSavedMorningBlueOnce('));
 assert.ok(ui.includes("g2Only:'1'")&&ui.includes('p?.frozenBefore===true')&&ui.includes('if(!reference){')&&ui.includes("p.method==='axis_g2_before_m5_reference_v1'")&&ui.includes('current.lastBeforeAt!==p.beforeCapturedAt')&&ui.includes('legacyInteractiveG2(data,')&&ui.includes('generation!==morningBlueGeneration')&&ui.includes('cutoff>Date.now()'));
 console.log('Legacy admin G2 frozen route and guarded predeadline read-only refresh connected.');
}


// Execute the actual G2-only legacy route prefix: no YellowRaceLock or KV writes.
{
 const a=src.indexOf("if(u.pathname==='/api/morning/race-predictions')");
 const b=src.indexOf(" const [state,beforeArchive,evidence]=await Promise.all(",a);
 assert.ok(a>=0&&b>a);
 const route=vm.runInNewContext('(async function(request,env,u,yellowInternal){'+src.slice(a,b)+'}})',{
  Promise,JSON,Number,
  reply:(request,body,status=200)=>({body,status}),
  readAxisG2FrozenBefore:async(kv,date,v,r)=>JSON.parse(await kv.get('g2-before-frozen:v1:'+date+':'+v+':'+r)),
  axisLatestBeforeView:async(env,state,date,venue,race,archive)=>archive,
  axisSharedG2Data:(m,d,v,r,a,b,manual,f)=>({g2Comparison:m,g2BeforeReference:f,g2WeatherTrial:f?.weather||null,g2IntegratedTrial:f?.integrated||null})
 });
 const date='20261211',reads=[];
 let locks=0;
 const env={MORNING_KV:{async get(key){reads.push(key);return key.startsWith('g2-before')?JSON.stringify({frozenBefore:true,weather:{method:'weather'},integrated:{method:'integrated'}}):JSON.stringify({date});},async put(){throw Error('unexpected KV write');}},YELLOW_RACE_LOCK:{idFromName(){locks++;throw Error('unexpected lock');}}};
 const req=new Request('https://fixture.invalid/api/morning/race-predictions?date='+date+'&venue=1&race=2&g2Only=1');
 const result=await route(req,env,new URL(req.url),false);
 assert.equal(result.status,200);assert.equal(result.body.g2BeforeReference.frozenBefore,true);
 assert.equal(result.body.g2WeatherTrial.method,'weather');assert.equal(result.body.g2IntegratedTrial.method,'integrated');
 assert.equal(locks,0);assert.equal(reads.length,4);
 assert.ok(reads.includes('g2-before-frozen:v1:'+date+':1:2'));
 const invalid=new Request(req.url.replace('race=2','race=13'));
 assert.equal((await route(invalid,env,new URL(invalid.url),false)).status,400);
 assert.equal(reads.length,4);assert.equal(locks,0);
 console.log('Legacy G2-only GET: actual route avoids write-capable lock, four reads, invalid race rejected.');
}



// Newly verified exhibition evidence can update the active reference without altering the archive.
{
 const a=src.indexOf('async function axisLatestBeforeView('),b=src.indexOf('function axisSharedG2Data(',a);
 assert.ok(a>=0&&b>a);
 const now=Date.parse('2026-12-18T03:00:00Z'),iso=x=>new Date(x).toISOString(),date='20261218',venue=1,race=2;
 const racers=Array.from({length:6},(_,i)=>({boat:i+1,name:'r'+(i+1)}));
 const row={date,venue,race,deadlineAt:iso(now+300000),capturedAt:iso(now-600000),raceCard:{racers}};
 const state={date,records:[row]},old={date,records:{'1:2':{capturedAt:iso(now-60000),weather:{verified:true}}}};
 let shared={savedAt:now-1000,exhibition:{verified:true,rows:racers.map(x=>({...x,exhibitionTime:6.7}))},start:{verified:true,rows:racers.map(x=>({boat:x.boat,course:x.boat}))},weather:{verified:true,windSpeed:4,waveHeight:5}};
 const latest=vm.runInNewContext(src.slice(a,b)+'\naxisLatestBeforeView;',{Date,jstDateFromUtc:()=>date,validSavedMorningRecord:()=>true,readSharedVerifiedBeforeinfo:async()=>shared,yellowStartValid:x=>x?.verified===true,last50RacerNamesMatch:(a,b)=>a===b});
 const view=await latest({},state,date,venue,race,old,now);
 assert.equal(view.records['1:2'].capturedAt,iso(now-1000));assert.equal(view.records['1:2'].weather.waveHeight,5);
 assert.equal(old.records['1:2'].capturedAt,iso(now-60000),'original archive unchanged');
 assert.equal(await latest({},state,date,venue,race,old,now+300000),old,'closed');
 assert.equal(await latest({},state,date,venue,3,old,now),old,'wrong race');
 shared={...shared,savedAt:now-120000};assert.equal(await latest({},state,date,venue,race,old,now),old,'older evidence');
 shared={...shared,savedAt:now-1000,weather:null};assert.equal(await latest({},state,date,venue,race,old,now),old,'do not discard known weather');
 shared={...shared,weather:{verified:true},exhibition:{...shared.exhibition,rows:shared.exhibition.rows.slice(0,5)}};assert.equal(await latest({},state,date,venue,race,old,now),old,'incomplete exhibition');
 console.log('Unified latest beforeinfo read-only reference: identity, freshness, weather and deadline passed.');
}

// Verify that the two-method runtime keeps the first forecast intact and only
// advances the common batch/individual snapshot with strictly newer evidence.
{
 const a=src.indexOf('function axisUnifiedEvidenceNewer('),b=src.indexOf('function axisNewResearchSettlement(',a);
 const c=src.indexOf('async function saveAxisG2BeforeSnapshot('),d=src.indexOf('function axisG2MorningRows(',c);
 assert.ok(a>=0&&b>a&&c>=0&&d>c);
 const date='20261218',now=Date.parse('2026-12-18T03:00:00Z'),iso=x=>new Date(x).toISOString(),deadline=now+300000;
 const row={date,venue:1,race:2,capturedAt:iso(now-600000),deadlineAt:iso(deadline)};
 const initial={date,venue:1,race:2,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,phase:'before',manual:false,beforeCapturedAt:iso(now-120000),lateTraceCapturedAt:iso(now-150000),coverage:{trace:true,weather:true,exhibition:true,course:true,styles:true,exhibitionST:6,tilt:6},orders:[[1,2,3]]};
 const snapshot={version:1,date,venue:1,race:2,morningCapturedAt:row.capturedAt,deadlineAt:row.deadlineAt,beforeCapturedAt:initial.beforeCapturedAt,savedAt:iso(now-100000),prediction:{original:true},newResearchPrediction:initial};
 const key='g2-before-frozen:v1:'+date+':1:2';let raw=JSON.stringify(snapshot),writes=0,clock=now;
 let next={...initial,beforeCapturedAt:iso(now-1000),lateTraceCapturedAt:iso(now-500),orders:[[2,1,3]]};
 const validate=(p,r,dd,phase,bt,saved,t)=>p&&p.date===dd&&p.capturedAt===r.capturedAt&&p.deadlineAt===r.deadlineAt&&p.beforeCapturedAt===bt&&Date.parse(bt)<=Date.parse(saved)&&Date.parse(saved)<Date.parse(r.deadlineAt)&&Date.parse(saved)<=t?{...p,saved:true,savedAt:saved}:null;
 const {newer,read,save}=vm.runInNewContext(src.slice(a,b)+'\n'+src.slice(c,d)+'\n({newer:axisUnifiedEvidenceNewer,read:axisUnifiedSavedBefore,save:saveAxisG2BeforeSnapshot});',{
  Date,axisNewResearchSaved:validate,axisG2MorningRows:()=>[{main:[1],upset:[2]}],axisG2FrozenBefore:()=>true,axisNewResearchForecast:()=>next
 });
 const kv={async get(k){return k===key?raw:null;},async put(k,v){assert.equal(k,key);raw=v;writes++;}};
 const before={capturedAt:next.beforeCapturedAt};
 assert.equal(newer(next,initial),true);assert.equal(newer(initial,next),false);
 assert.equal(newer({...next,coverage:{...next.coverage,weather:false}},initial),false);
 assert.equal(await save(kv,date,row,before,()=>clock),'updated');
 assert.equal(writes,1);const stored=JSON.parse(raw);
 assert.deepEqual(stored.newResearchPrediction,initial);
 assert.deepEqual(stored.prediction,snapshot.prediction);
 assert.equal(stored.savedAt,snapshot.savedAt);
 assert.equal(read(stored,row,date,now).orders[0].join('-'),'2-1-3');
 assert.equal(await save(kv,date,row,before,()=>clock),'exists','identical evidence must not write');
 next={...initial,beforeCapturedAt:iso(now-2000)};assert.equal(await save(kv,date,row,{capturedAt:next.beforeCapturedAt},()=>clock),'exists','older TRACE must not replace the latest');
 clock=deadline;assert.equal(await save(kv,date,row,before,()=>clock),'ineligible');assert.equal(writes,1);
 assert.equal(read({...stored,latestResearch:{...stored.latestResearch,savedAt:iso(deadline)}},row,date,deadline).orders[0].join('-'),'1-2-3');
 console.log('Unified latest snapshot: first forecast preserved, monotonic update, shared readback, no duplicate write and cutoff passed.');
}

// Individual display scopes only the final projection, never the full-group identity validation.
{
 const a=src.indexOf('function axisNewResearchAssignments('),b=src.indexOf('// Independent-period audit:',a);
 const c=src.indexOf('function axisPairBatchOverlay('),d=src.indexOf('// Read-only assignment from existing immutable morning selection',c);
 assert.ok(a>=0&&b>a&&c>=0&&d>c);
 const date='20261218',now=Date.parse('2026-12-18T03:00:00Z'),at='2026-12-17T23:30:00Z',capturedAt='2026-12-17T23:10:00Z',deadlineAt='2026-12-18T04:00:00Z';
 const order=[1,2,3],prediction={order,orders:[order],favorite:{order,orders:[order]}};
 const records=Array.from({length:6},(_,i)=>({venue:1,race:i+1,capturedAt,deadlineAt,morningNewResearch:prediction}));
 const rows=records.map(r=>({venue:r.venue,race:r.race,capturedAt,deadlineAt,...prediction}));
 const view={g2Categories:{main:[]},g2SelectionSavedAt:at,g2PayoutTrialStatus:'verified',g2PayoutTrial:{savedAt:at,groups:{single:rows,combined:rows}}};
 let settlements=0;
 const {assign,overlay}=vm.runInNewContext(src.slice(a,b)+src.slice(c,d)+'\n({assign:axisNewResearchAssignments,overlay:axisPairBatchOverlay});',{
  Date,axisG2MorningFreezeWindow:()=>true,axisNewResearchSaved:p=>p,
  axisNewResearchSettlement:p=>{if(!p)return null;settlements++;return {...p,status:'upcoming',actual:null};},
  axisResearchForecastView:p=>p
 });
 const full=assign(date,records,null,view,now);assert.equal(settlements,12);
 settlements=0;const one=assign(date,records,null,view,now,'1:2');
 assert.equal(settlements,2);assert.equal(JSON.stringify(one.single[0]),JSON.stringify(full.single[1]));assert.equal(JSON.stringify(one.combined[0]),JSON.stringify(full.combined[1]));
 const duplicate={...view,g2PayoutTrial:{savedAt:at,groups:{single:[...rows,rows[0]],combined:rows}}};
 assert.equal(assign(date,records,null,duplicate,now,'1:2').single,null);
 const saved={date,rows};settlements=0;const allPair=overlay(saved,records,null,[],now,[]);assert.equal(settlements,12);
 settlements=0;const onePair=overlay(saved,records,null,[],now,[],'1:2');assert.equal(settlements,2);
 assert.equal(JSON.stringify(onePair[0]),JSON.stringify(allPair[1]));
 console.log('Unified individual assignment scope: identical target, full duplicate guard and fewer settlement calls passed.');
}

// TRACE and beforeinfo reads start independently; TRACE failure must not suppress a verified beforeinfo read.
{
 const a=src.indexOf('async function axisParallelSnapshotInputs('),b=src.indexOf('async function runScheduledBeforeArchive(',a);
 assert.ok(a>=0&&b>a);
 const run=vm.runInNewContext(src.slice(a,b)+'\naxisParallelSnapshotInputs;');
 let clock=1000,started=[],release;
 const gate=new Promise(resolve=>{release=resolve;});
 const result=run(async()=>{started.push('before');await gate;clock=1100;return {verified:true};},async()=>{started.push('trace');clock=1050;},()=>clock);
 await new Promise(resolve=>setImmediate(resolve));
 release();
 const data=await result;
 assert.equal(started.join(','),'before,trace');assert.equal(data.latest.verified,true);
 assert.equal(data.traceMs,50);assert.equal(data.beforeReadMs,100);assert.equal(data.inputsMs,100);
 const failure=await run(()=>({verified:true}),()=>{throw Error('trace unavailable');},()=>clock);
 assert.equal(failure.traceFailed,true);assert.equal(failure.latest.verified,true);
 await assert.rejects(run(()=>{throw Error('before unavailable');},()=>null,()=>clock),/before unavailable/);
 console.log('Unified parallel snapshot inputs: independent start, timing, TRACE failure fallback passed.');
}

// First-save contention: another scan may publish while the TRACE lookup is pending.
{
 const a=src.indexOf('async function saveAxisG2BeforeSnapshot('),b=src.indexOf('function axisG2MorningRows(',a);
 assert.ok(a>=0&&b>a);
 const date='20261218',at=Date.parse('2026-12-18T03:00:00Z'),end=at+300000,iso=x=>new Date(x).toISOString();
 const row={date,venue:1,race:2,capturedAt:iso(at-600000),deadlineAt:iso(end)},before={capturedAt:iso(at-1000)};
 const key='g2-before-frozen:v1:'+date+':1:2',original=JSON.stringify({original:true});
 let raw=null,clock=at,mode='contended',writes=0,reads=0;
 const kv={async get(k){
  if(k===key){reads++;if(mode==='cutoff'&&reads===2)clock=end;return raw;}
  if(mode==='contended')raw=original;
  return null;
 },async put(k,v){assert.equal(k,key);raw=v;writes++;}};
 const save=vm.runInNewContext(src.slice(a,b)+'\nsaveAxisG2BeforeSnapshot;',{
  Date,axisG2MorningRows:()=>[{main:[1],upset:[2]}],axisG2Projection:()=>({referenceRecalculation:true,order:[1,2,3]}),
  axisNewResearchForecast:()=>null
 });
 assert.equal(await save(kv,date,row,before,()=>clock),'exists');
 assert.equal(raw,original);assert.equal(writes,0);
 mode='cutoff';raw=null;reads=0;clock=at;
 assert.equal(await save(kv,date,row,before,()=>clock),'ineligible');assert.equal(writes,0);
 mode='normal';reads=0;clock=at;
 assert.equal(await save(kv,date,row,before,()=>clock),'saved');assert.equal(writes,1);
 console.log('Unified first-save contention: preserve concurrent snapshot, cutoff recheck and ordinary save passed.');
}

// An individual view must not fetch the same frozen race twice or mix revisions.
{
 const a=src.indexOf('async function axisG2BeforeTenDisplay('),b=src.indexOf('// Frozen original 12/15 training:',a);
 assert.ok(a>=0&&b>a);
 const date='20261218',now=Date.parse('2026-12-18T03:00:00Z');
 const row={venue:1,race:2,capturedAt:'2026-12-18T00:00:00Z',deadlineAt:'2026-12-18T03:05:00Z'};
 const snap={version:1,date,venue:1,race:2,morningCapturedAt:row.capturedAt,deadlineAt:row.deadlineAt,revision:'first'};
 const candidate={venue:1,race:2,extensionVersion:'g2_order_20_v1',status:'upcoming'};
 const read=vm.runInNewContext(src.slice(a,b)+'\naxisG2BeforeTenDisplay;',{
  Map,Date,axisG2FrozenBefore:()=>null,axisPairBatchBeforeRead:()=>null,axisUnifiedSavedBefore:s=>({revision:s.revision})
 });
 let reads=0;const kv={async get(keys){reads++;return new Map(keys.map(k=>[k,JSON.stringify({...snap,revision:'newer'})]));}};
 const reused=await read(kv,date,[row],[candidate],now,snap);
 assert.equal(reads,0);assert.equal(reused.g2NewResearchBeforeRows[0].revision,'first');
 const missing=await read(kv,date,[row],[candidate],now,null);
 assert.equal(reads,0);assert.equal(missing.g2BeforeTenCoverage.missing,1);
 const normal=await read(kv,date,[row],[candidate],now);
 assert.equal(reads,1);assert.equal(normal.g2NewResearchBeforeRows[0].revision,'newer');
 const otherRow={...row,race:3},otherCandidate={...candidate,race:3};
 await read(kv,date,[row,otherRow],[candidate,otherCandidate],now,snap);
 assert.equal(reads,2,'multi-race view must use ordinary bulk read');
 console.log('Unified individual snapshot reuse: zero duplicate reads, missing observation and multi-race fallback passed.');
}

// Approved six-boat card fallback: never count recovery as morning G2, never leak scores to unapproved users.
{
 const a=src.indexOf('async function axisMemberApprovedCard('),b=src.indexOf('async function axisMemberSaved(',a);
 assert.ok(a>=0&&b>a);
 const date='20261210',row={date,venue:1,race:2,capturedAt:'2026-12-10T00:30:00Z',deadlineAt:'2026-12-10T03:00:00Z',collectionPhase:'outside_morning_window'};
 const racers=[1,2,3,4,5,6].map(boat=>({boat,score:60,beforeScore:70}));
 const read=vm.runInNewContext(src.slice(a,b)+'\naxisMemberApprovedCard;',{
  validSavedMorningRecord:(x,d)=>x.date===d,
  axisMemberSavedRacers:()=>racers,
  Date:class extends Date{static now(){return Date.parse('2026-12-10T04:00:00Z');}}
 });
 const state=new Map([['morning:'+date,JSON.stringify({date,records:[]})],['morning-recovery:v1:'+date,JSON.stringify({date,version:1,records:[row]})]]);
 const env={AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'1',AXIS_MEMBER_DATA_APPROVED:'0',MORNING_KV:{async get(k){return state.get(k)||null},async put(){throw Error('read only')}}};
 const card=await read(env,date,1,2);
 assert.equal(card.cardSource,'recovery');
 assert.equal(card.racers.length,6);
 assert.ok(card.racers.every(x=>x.score===null&&!('beforeScore' in x)));
 assert.equal(await read({...env,AXIS_MEMBER_OFFICIAL_CARD_APPROVED:'0'},date,1,2),null);
 state.set('morning:'+date,JSON.stringify({date,records:[row,row]}));
 assert.equal(await read(env,date,1,2),null,'Ambiguous original identity fails closed');
 console.log('Approved card fallback: recovery card identity, approval and score scope passed.');
}


// Execute the actual generated browser script, not just its syntax. Both roles
// keep verified cards on HTTP and network failure and unlock the prediction button.
{
 const plain=src.replace(/^import .*$/gm,'').replace(/^export default workerHandler;$/m,'').replace(/^export /gm,'');
 // Simulate the exact runtime boundary: esbuild keepNames calls inside a server
 // function survive Function.toString(), but the worker's outer helper does not.
 const transformed=plain.replace("function axisSharedG2Cards(host,data){","function axisSharedG2Cards(host,data){ __name(()=>{},'line');").replace("function axisRenderSharedVenueRates(box,data,selected){","function axisRenderSharedVenueRates(box,data,selected){ __name(()=>{},'fmt');");
 const sources=[['source',plain],['keepNames fixture',transformed]].map(([label,code])=>[label,vm.runInNewContext(code+'\n({axisMemberPage});',{Response,generateTwelveIndependentMethods:()=>{},matchOfficialCourseStats:()=>{},officialCourseData:{}}).axisMemberPage]);
 if(process.env.AXIS_UI_BUNDLE){const bundled=await import(process.env.AXIS_UI_BUNDLE);sources.push(['actual esbuild keepNames bundle',bundled.axisMemberPage]);}
 for(const [variant,axisMemberPage] of sources)for(const role of ['admin','member'])for(const mode of ['ready','unavailable','network','unified-only']){
  const html=await axisMemberPage(false,role==='admin',role==='admin').text(),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(script.includes('function __name('),variant+' browser helper');
  assert.ok(html.includes('flex:0 0 calc((100% - 8px)/2)'),variant+' side-by-side layout');
  if(variant==='actual esbuild keepNames bundle')assert.ok((script.match(/__name\(/g)||[]).length>1,'bundle must exercise keepNames');
  const nodes=new Map();
  function node(){return {style:{},dataset:{},children:[],options:[],value:'',textContent:'',append(...a){this.children.push(...a)},appendChild(x){this.append(x);return x},insertBefore(x,b){const i=this.children.indexOf(b);if(i<0)this.children.push(x);else this.children.splice(i,0,x);return x},replaceChildren(...a){this.children=a},addEventListener(){},setAttribute(){},removeAttribute(){},querySelectorAll(){return []},scrollBy(){},scrollIntoView(){},click(){return this.onclick?.()},contains(){return true}}}
  const document={getElementById(n){if(!nodes.has(n))nodes.set(n,node());return nodes.get(n)},createElement:node,createTextNode:t=>t,createDocumentFragment:node,addEventListener(){},hidden:false};
  const calls=[],racers=[1,2,3,4,5,6].map(boat=>({boat,name:'fixture'+boat,national:6,local:5,motor:35})),date=()=>document.getElementById('day').value.replaceAll('-','');
  const fetch=async url=>{const u=String(url);calls.push(u);if(u.includes('/saved')&&!u.includes('cardOnly')&&mode==='network')throw new TypeError('fixture network');return {status:200,ok:true,json:async()=>u.includes('session')?{authenticated:true,role,expiresAt:null}:u.includes('cardOnly')?{ready:true,cardOnly:true,date:date(),venue:1,race:2,racers,cardSource:'recovery'}:u.includes('/saved')?mode==='unavailable'?{ready:false,reason:'official_fetch_failed'}:mode==='unified-only'?{ready:false,reason:'official_fetch_failed',date:date(),venue:1,race:2,newResearch:{individual:{order:[1,2,3],predictedOrder:[1,2,3,4,5,6],orders:[2,3,4,5,6].flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10)}}}:{ready:true,date:date(),venue:1,race:2,deadlineAt:new Date(Date.now()+100000).toISOString(),main:[[1,2,3]],upset:[[2,3,4]],racers}:u.includes('morning')?{status:'not_saved',date:date()}:{} }};
  const copied=[];
  const api=vm.runInNewContext(script+'\n({load,venue,race,status,session,axisSharedG2MorningSelection,axisCopyMorningGroups});',{document,window:{addEventListener(){}},navigator:{clipboard:{writeText:async value=>{copied.push(value)}}},fetch,setInterval:()=>0,setTimeout,AbortController,AbortSignal,performance,URLSearchParams,Event});
  if(mode==='ready'){
   const orders=[2,3,4,5,6].flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10);
   const row={venue:1,race:2,date:'20270101',deadlineAt:'2027-01-01T03:00:00Z',status:'pending',orders,source:'legacy_main'},names=['桐生'];
   const mixedSelection={version:'axis6_mixed_selection_shadow_v1',policy:'axis6_fit_threshold_v4',savedAt:'2027-01-01T00:00:00Z',eligible:1,groups:{main:[row],hole:[],rough:[]},comparisonGroups:{hole:[],rough:[]}};
   const root=api.axisSharedG2MorningSelection({date:row.date,mixedSelection,batchBefore:{groups:{main:{rows:[{venue:1,race:2,orders,savedAt:'2027-01-01T02:50:00Z',model:'fixture'}]}}}},names,()=>{});
   const flat=n=>[n,...(n?.children||[]).flatMap(flat)];
   const nodes=flat(root),morning=nodes.find(n=>n?.textContent==='本命 朝10点コピー'),before=nodes.find(n=>n?.textContent==='本命 直前10点コピー');
   assert.ok(morning&&before,variant+' '+role+' actual morning render and copy buttons');
   await morning.onclick();await before.onclick();
   const bulk=node();api.axisCopyMorningGroups(bulk,[row],names,[['本命',p=>p.orders]]);const bulkButton=flat(bulk).find(n=>n?.textContent==='本命 一覧コピー');assert.ok(bulkButton);await bulkButton.onclick();
   assert.equal(copied.length,3);for(const value of copied){assert.match(value,/桐生 2R 締切/);assert.ok(value.includes(orders.map(o=>o.join('-')).join('\n')));}
  }
  await api.session();if(mode==='unified-only')document.getElementById('day').value='2026-12-28';api.venue.value='1';api.race.value='2';await api.load.onclick();
  assert.equal(document.getElementById('memberRacers').children.length,6,role+' '+mode+' verified rows');
  assert.equal(api.load.disabled,false,role+' '+mode+' button');
  assert.equal(calls.filter(x=>x.includes('/saved')).length,mode==='ready'?1:2,role+' '+mode+' request count');
  assert.equal(calls.filter(x=>x.includes('cardOnly')).length,mode==='ready'?0:1,'fast success skips auxiliary card; failures retain fallback');
  assert.match(api.status.textContent,mode==='ready'?/保存済み情報/:mode==='unavailable'?/公式サイトとの通信に失敗/:mode==='unified-only'?/保存・参考予想を表示/:/TypeError/);
  assert.ok(!api.status.textContent.includes('ReferenceError'));
 }
 console.log('Generated common UI: admin/member prediction click, success, official failure, network failure and six verified rows passed. Variants: '+sources.map(x=>x[0]).join(', '));
 assert.ok(src.includes('</details></main><script>\nfunction __name('),'Legacy admin browser helper missing');
 assert.equal(src.split('${axisCopyRaceText.toString()}').length-1,2,'Both browser entrypoints must serialize race-copy helper');
}

 // Compact rates and historical G2 display must never promote reference to saved.
 {
  const a=src.indexOf('function axisRenderSharedVenueRates('),b=src.indexOf('\n}',a)+2;
  const c=src.indexOf('function axisSharedG2Cards('),d=src.indexOf('\n}',c)+2;
  function node(){return {style:{},dataset:{},textContent:'',children:[],append(...xs){for(const x of xs){x.parentNode=this;this.children.push(x);}},replaceChildren(...xs){this.children=[];this.append(...xs);},querySelector(sel){return sel==='[data-individual-fit]'?this.children.find(x=>x.dataset?.individualFit):null;},remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null;}}};}
  const document={createElement:node},timers=[];
  const read=n=>[n.textContent,...n.children.flatMap(x=>[read(x)])].join(' ');
  const extract=name=>{const start=src.indexOf('function '+name+'('),end=src.indexOf('\n}',start)+2;assert.ok(start>=0&&end>start,name);return src.slice(start,end);};
  const helpers=['axisCopyOrderText','axisCompactBatchTickets','axisCopyControls','axisSharedG2VenueReference','axisIndividualG2Reference','axisG2VenueCompare','axisApplyG2VenueComparison'].map(extract).join('\n')+'\n'+src.split('\n').find(l=>l.startsWith('function axisSharedMorningPayout('));
  const {rates,cards,fit}=vm.runInNewContext(src.slice(a,b)+'\n'+helpers+'\n'+src.slice(c,d)+'\n({rates:axisRenderSharedVenueRates,cards:axisSharedG2Cards,fit:axisIndividualG2Reference})',{document,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;}});
  const row={matched:10,morningEitherHits:6,eitherHits:7},nation={matched:20,morningEitherHits:11,eitherHits:12};
  const box=node();rates(box,{g2Frozen:{selectedDay:{venues:{7:row},nation}}},'7');
  const display=read(box);
  assert.ok(display.includes('朝G2 20点 60.0%／55.0%'));
  assert.ok(display.includes('G2改 20点 70.0%／60.0%'));
  assert.ok(display.includes('—／—')&&!display.includes('回収率')&&!display.includes('データ監査'));
  const host=node();cards(host,{g2Comparison:{order:[1,2,5],actual:'1-3-6',status:'different',referenceExtension:{order:[1,2,5],predictedOrder:[1,2,5,3,6,4],evaluationOrder:[5,1,6,2,3,4]}}});
  const text=read(host.children[0]);
  assert.ok(text.includes('予想着順（1〜3着）：1 → 2 → 5'));
  assert.ok(text.includes('参考再計算（未保存）')&&text.includes('参考予想着順：1 → 2 → 5 → 3 → 6 → 4'));
  assert.ok(text.includes('10＋10：未保存')&&text.includes('3着順不一致（20点未照合）'));
  const p=src.indexOf('function axisSharedG2Data('),q=src.indexOf('\n}',p)+2;
  const projection={order:[1,2,5],predictedOrder:[1,2,5,3,6,4],evaluationOrder:[5,1,6,2,3,4],main:[],upset:[]};
  const shared=vm.runInNewContext(extract('axisPositionSwapTrialFromMaps')+'\n'+extract('axisPositionSwapResearch')+'\n'+src.slice(p,q)+'\naxisSharedG2Data;',{axisG2MorningRows:()=>[{order:[1,2,5],actual:'1-3-6',status:'different'}],axisG2Projection:()=>projection,axisG2FrozenBefore:()=>null});
  const g=shared({date:'20261210',records:[{venue:7,race:1}]},'20261210',7,1,null,null).g2Comparison;
  assert.ok(g.referenceExtension&&!g.main&&!g.upset&&!g.hit);
  const swap=vm.runInNewContext(extract('axisPositionSwapTrialFromMaps')+'\naxisPositionSwapTrialFromMaps;');
  const fixtureG=Object.fromEntries([1,2,3,4,5,6].map(i=>[i,[7-i,(i*3)%7,(i*5)%7]]));
  const fixtureI=Object.fromEntries([1,2,3,4,5,6].map(i=>[i,[i,(i*2)%7,(i*4)%7]]));
  const fixtureMain=[2,3,4,5,6].flatMap(b=>[1,2,3,4,5,6].filter(c=>c!==1&&c!==b).map(c=>[1,b,c])).slice(0,10);
  const fixtureStats=[1,2,3,4,5,6].map(boat=>({boat,averageST:.1+boat*.01}));
  const beforeSwap=JSON.stringify([fixtureG,fixtureI,fixtureMain,fixtureStats]);
  const trial=swap(fixtureG,fixtureI,fixtureMain,[],fixtureStats);
  assert.ok(trial&&trial.version==='axis_position_swap_research_v1');
  assert.equal(JSON.stringify(trial.main),JSON.stringify(fixtureMain));
  assert.equal(trial.baseline.length,10);
  assert.equal(trial.variants.pair.changes,1);
  assert.equal(trial.variants.combined.changes,1);
  const setKey=a=>a.map(o=>o.slice().sort().join('')).sort().join('|');
  for(const v of Object.values(trial.variants)){
   assert.equal(v.upset.length,10);
   assert.equal(new Set([...trial.main,...v.upset].map(o=>o.join('-'))).size,20);
   assert.equal(setKey(v.upset),setKey(trial.baseline));
  }
  assert.equal(JSON.stringify([fixtureG,fixtureI,fixtureMain,fixtureStats]),beforeSwap);
  assert.equal(swap({},fixtureI,fixtureMain,[],fixtureStats),null);
  // Retire only the unadopted display; computation above is still tested.
  assert.equal(host.children.length,3,'G2 placeholders and explicit integrated forecast unavailable message');
  assert.ok(read(host).includes('有効な統合着順別10点は未取得'));
  const swapHost=node();cards(swapHost,{positionSwapResearch:trial});
  assert.equal(swapHost.children.length,3);
  assert.ok(swapHost._axisMethodCards.every(c=>c.open===false),'legacy cards must stay folded');
  assert.ok(!read(swapHost).includes('5種類統合')&&!read(swapHost).includes('着順補正・統合研究'));
  const base={order:fixtureMain[0],main:fixtureMain,upset:trial.baseline,actual:fixtureMain[0].join('-'),status:'excluded',payout:1230,extensionVersion:'g2_order_20_v1'};
  const view=node();cards(view,{g2Comparison:base,g2BeforeReference:{...base,frozenBefore:true},g2WeatherTrial:base,g2IntegratedTrial:{...base,integratedTrial:true},g2Trace:{...base,traceTrial:true},g2BeforeTrace:base,g2IntegratedTrace:base,newResearch:{morning:{order:base.order,orders:base.main,favorite:{orders:base.main},actual:base.order,status:'excluded',saved:true,payout:1230}}});
  assert.equal(view.children.length,4,'G2, before, new research, optional research group');
  assert.equal(view._axisMethodCards.length,3);
  assert.ok(!view._axisMethodCards.some(x=>x.dataset.axisG2Method==='g2WeatherTrial'));
  assert.ok(view._axisMethodCards.some(x=>x.dataset.axisG2Method==='g2Trace'));
  assert.ok(!view._axisMethodCards.some(x=>['g2IntegratedTrial','g2BeforeTrace','g2IntegratedTrace'].includes(x.dataset.axisG2Method)),'consolidated G2 revised view must not duplicate retired trial cards');
  assert.ok(read(view).includes('直前情報：展示タイム・展示進入を反映'));
  assert.ok(read(view).includes('重複一覧省略')&&read(view).includes('同じ10通り'));
  assert.ok(read(view).includes('🎯 的中（集計対象外）')&&read(view).includes('1,230円'));
  assert.ok(read(view.children[2]).includes('精度検証中'));
  const finish={order:base.order,predictedOrder:[1,2,3,4,6,5],orders:base.main,favorite:{orders:base.main}};
  const currentView=node();cards(currentView,{date:'20261218',newResearch:{individual:finish}});
  assert.equal(currentView.children.length,1,'only integrated forecast in current UI');
  const ranks=n=>[...(n.dataset?.predictedOrder?[n]:[]),...n.children.flatMap(ranks)];
  const oneRow=(host,expected)=>{
   const rows=ranks(host);
   assert.deepEqual(rows.map(x=>x.textContent),expected);
   for(const x of rows)assert.match(x.style.cssText,/white-space:nowrap/);
   assert.doesNotMatch(read(host),/[1-6]着 [1-6]号艇/);
  };
  oneRow(currentView,['1 2 3 4 6 5']);
  const manualView=node();
  cards(manualView,{date:'20261218',venue:24,race:1,manualEntry:{},newResearch:{individualManual:{...finish,favorite:{...finish,predictedOrder:[1,2,3,6,5,4]}}},batchAssignment:{date:'20261218',venue:24,race:1,version:'axis_individual_batch_read_v1',groups:[{category:'main',morning:finish,before:finish}]}});
  oneRow(manualView,['1 2 3 4 6 5','1 2 3 6 5 4','1 2 3 4 6 5','1 2 3 4 6 5']);
  const tickets=base.main.map(x=>x.join('-'));
  assert.ok(read(manualView.children[0]).includes(tickets.join('\n')),'individual tickets stay vertical');
  const inline=base.main.map(x=>x.join('\u2011')).join('、');
  const batchPanel=read(manualView.children[1]);
  assert.equal(batchPanel.split(inline).length-1,2,'saved morning and before lists wrap between tickets');
  assert.ok(!batchPanel.includes(tickets.join('\n')));
  const start=src.indexOf('function axisCopyOrderText('),end=src.indexOf('function axisSharedG2MorningSelection(',start);
  assert.ok(start>=0&&end>start);
  const copied=[];
  const renderMorning=vm.runInNewContext(src.slice(start,end)+'\naxisSharedG2PayoutTrialSection;',{document,navigator:{clipboard:{writeText:async value=>copied.push(value)}}});
  const race={venue:24,race:1,main:base.main,referenceTickets:base.main,status:'upcoming',deadlineAt:'2026-12-18T01:00:00Z'};
  const assignment={...race,morning:finish,before:finish};
  const batch=renderMorning({g2PayoutTrialStatus:'verified',g2SelectionSavedAt:race.deadlineAt,g2Categories:{main:[race]},
    g2PayoutTrial:{groups:{single:[race],combined:[race]}},
    g2ResearchAssignments:{version:'axis_batch_assignment_v1',main:[assignment],single:[assignment],combined:[assignment]}},[],()=>{});
  const compact=read(batch).replaceAll('\u00a0',' ');
  assert.equal(compact.split(inline).length-1,9,'three compact lists per category, including comparison');
  assert.equal(compact.split('\n1 2 3 4 6 5\n').length-1,6,'one row of boat numbers per morning and before forecast');
  assert.ok(!compact.includes(tickets.join('\n')));
  const nodes=n=>[n,...n.children.flatMap(nodes)];
  await nodes(batch).find(n=>n.textContent==='本命 朝コピー').onclick();
  assert.deepEqual(copied,['24場 1R 締切 10:00\n'+tickets.join('\n')],'clipboard keeps plain hyphens and one ticket per line');
  const focusedPanel=node(),identity={date:'20261221',venue:24,race:1};
  const frozen={...finish,matched:true,actual:base.order,status:'excluded',payout:3600};
  cards(focusedPanel,{...identity,newResearch:{morning:{...finish,orders:trial.baseline}},
   batchAssignment:{...identity,version:'axis_individual_batch_read_v1',groups:[{category:'combined',focused:true,morning:frozen}]}});
  const blue=nodes(focusedPanel).filter(x=>x.dataset?.raceFit==='combined');
  assert.equal(blue.length,1);assert.match(blue[0].style.cssText,/#60a5fa/);
  assert.ok(read(blue[0]).includes(tickets.join('\n')));
  assert.match(read(blue[0]),/的中🎯（集計対象外）/);
  const focusBatch=renderMorning({...identity,g2PayoutTrialStatus:'verified',g2PairMain:{selection:'strict15_25_v1',rows:[]},
   g2PayoutTrial:{version:'axis_adjacent_focus_20261221_v1',savedAt:race.deadlineAt,groups:{single:[],combined:[{...race,rule:{pair:[2,3],gap:9},forecast:frozen}]}},
   g2ResearchAssignments:{version:'axis_batch_assignment_v1',main:[],single:[],combined:[{...race,morning:frozen}]}},[],()=>{});
  assert.ok(read(focusBatch).includes(inline));assert.ok(!read(focusBatch).includes(tickets.join('\n')));
  assert.match(read(focusBatch),/厳選荒れ狙い 1\/20R/);
  assert.match(read(focusBatch),/照合 0R／的中 0R／ハズレ 0R／除外 1R/);
  assert.match(read(focusBatch),/3,600円/);
  const partialView=node();cards(partialView,{date:'20261218',newResearch:{before:{...finish,predictedOrder:[1,2,3,4,4,5]}}});
  oneRow(partialView,['1 2 3']);assert.ok(read(partialView).includes('4〜6着未確認'));
  assert.ok(read(currentView).includes(base.main.map(x=>x.join('-')).join('\n')),'ten orders must be vertical');
  assert.ok(!view.children[2].dataset.axisG2Method,'new research not eligible for historical nine-method blue frames');
  assert.ok(read(view.children.at(-1)).includes('研究比較 1方式'));
  assert.ok(!read(view).includes('グレード補正未実装'));

  // Fixed timestamps avoid depending on test runner's current day.
  const now=Date.parse('2026-12-14T10:00:00+09:00'),cutoff=now+60000,deadlineAt=new Date(cutoff).toISOString();
  const perms=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)perms.push([i,j,k]);
  const saved={extensionVersion:'g2_order_20_v1',main:perms.slice(0,10),upset:perms.slice(20,30),order:[1,2,3],tenTrial:{category:'main'},deadlineAt,status:'upcoming'};
  const data={venue:19,deadlineAt,g2Comparison:saved};
  assert.equal(fit(data,saved,'g2Comparison',now),null,'inferior method stays white');
  assert.equal(fit(data,{...saved,frozenBefore:true},'g2BeforeReference',now)?.cutoff,cutoff);
  for(const patch of [{status:'excluded'},{interactiveReference:true},{referenceRecalculation:true},{manualCourseApplied:true},{motorPolicy:'missing'},{stPolicy:'missing'},{tenTrial:{category:'chaos'}},{tenTrial:null}]){
   assert.equal(fit(data,{...saved,frozenBefore:true,...patch},'g2BeforeReference',now),null,'ineligible evidence stays white');
  }
  assert.equal(fit(data,saved,'g2BeforeReference',now),null,'before snapshot must be frozen');
  assert.equal(fit({...data,venue:17},{...saved,frozenBefore:true},'g2BeforeReference',now),null,'tie stays white');
  assert.equal(fit({...data,venue:23},{...saved,frozenBefore:true},'g2BeforeReference',now),null,'insufficient venue evidence stays white');
  assert.equal(fit({...data,manualEntry:true},{...saved,frozenBefore:true},'g2BeforeReference',now),null);
  assert.equal(fit(data,{...saved,frozenBefore:true},'g2BeforeReference',cutoff),null,'cutoff expires');
  const compare=vm.runInNewContext(extract('axisG2VenueCompare')+'\naxisG2VenueCompare;');
  const methods=['g2Comparison','g2BeforeReference','g2WeatherTrial','g2IntegratedTrial','g2Trace','g2BeforeTrace'];
  const today='20261214',all={date:today,venue:19,deadlineAt,...Object.fromEntries(methods.map(k=>[k,{...saved,frozenBefore:true}]))};
  const scores=Object.fromEntries(methods.map((k,i)=>[k,{main:i+2,upset:0,either:i+2}]));
  const input={date:today,g2VenueCohorts:{venues:{19:{63:{n:10,hits:scores}}}}};
  const selected=compare(all,input);assert.equal(selected.keys.length,6);assert.equal(selected.n,10);assert.equal(selected.winner,'g2BeforeTrace');
  const tie=structuredClone(input);tie.g2VenueCohorts.venues[19][63].hits.g2Trace.main=7;assert.equal(compare(all,tie).winner,null);
  const missing=structuredClone(input);missing.g2VenueCohorts.venues[19][63].n=7;assert.equal(compare(all,missing),null);
  assert.equal(compare({...all,manualEntry:true},input),null);
  assert.equal(compare(all,{...input,date:'20261213'}),null);
  const pending={...all,g2BeforeTrace:null,g2WeatherTrial:null};const partial=compare(pending,input);assert.equal(partial.keys.length,4);assert.equal(partial.winner,'g2Trace');
  const legacy={main:saved.main,upset:saved.upset.slice(0,4)};
  const eight={...all,racerScoreSource:'morning_saved',morning:legacy,plus:legacy};
  const eightRates={date:today,g2VenueCohorts:{venues:{19:{255:{n:10,hits:{...scores,morning:{main:8,upset:0,either:8},plus:{main:9,upset:0,either:9}}}}}}};
  assert.equal(compare(eight,eightRates).keys.length,8);assert.equal(compare(eight,eightRates).winner,'plus');
  assert.equal(compare({...eight,g2Comparison:{...saved,tenTrial:{category:'upset'}}},eightRates).keys.length,6);
  assert.equal(compare({...eight,racerScoreSource:'reference'},eightRates).keys.length,6);
  assert.equal(compare({...eight,plus:{...legacy,entrySource:'manual'}},eightRates).keys.length,7);
  console.log('Eight-method main-ten fairness and legacy source checks passed.');
  console.log('G2 six-method same-race venue comparison: winner, tie, insufficient samples, manual, stale date, unavailable methods passed.');
  console.log('Individual prediction blue-frame: superior/inferior, tie, missing evidence, manual input and expiry checks passed.');
  console.log('Compact venue rates and historical G2 reference display passed.');
 }

// Three outcome categories must not conflate a 20-ticket hit with classification agreement.
{
 const a=src.indexOf('function axisSharedG2CategoryStatus('),b=src.indexOf('function axisSharedG2MorningSelection(',a);
 assert.ok(a>=0&&b>a);
 const {status,summary,label}=vm.runInNewContext(src.slice(a,b)+'\n({status:axisSharedG2CategoryStatus,summary:axisSharedG2CategorySummary,label:axisSharedG2SelectionLabel});',{document:{createElement:()=>({style:{}})}});
 const all=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)all.push([i,j,k]);
 const p={g2Saved:true,main:all.slice(0,10),upset:all.slice(20,30),status:'hit',actual:all[0].join('-')};
 const hole={...p,actual:all[20].join('-')},outside={...p,status:'miss',actual:all[119].join('-')};
 assert.equal(status(p,'main'),'hit');assert.equal(status(p,'upset'),'miss');assert.equal(status(p,'chaos'),'miss');
 assert.equal(status(hole,'upset'),'hit');assert.equal(status(hole,'main'),'miss');assert.equal(status(outside,'chaos'),'hit');assert.equal(status(outside,'main'),'miss');
 for(const bad of [{g2Saved:false},{actual:'1-1-2'},{status:'miss'},{upset:p.main}])assert.equal(status({...p,...bad},'main'),'pending');
 assert.equal(status({...p,status:'excluded'},'chaos'),'excluded');assert.equal(status({...p,status:'upcoming'},'chaos'),'upcoming');
 assert.match(summary([p,hole,outside,{...p,status:'pending'}],'chaos').textContent,/分類一致 1 \/ 照合 3R/);
 assert.match(label('g2_outside_mass_frozen_v2'),/固定保存済み/);
 const display=vm.runInNewContext(src.slice(a,b)+'\n({status:axisSharedG2CategoryStatus,summary:axisSharedG2CategorySummary,verdict:axisSharedG2CategoryVerdict,overall:axisSharedG2DisplayOverall,tickets:axisSharedG2DisplayTickets});',{document:{createElement:()=>({style:{}})},axisSharedMorningVerdict:s=>s});
 assert.equal(display.status(p,'main',true),'hit');assert.equal(display.status(p,'upset',true),'miss');assert.equal(display.status(p,'chaos',true),'miss');
 assert.equal(display.status(hole,'main',true),'miss');assert.equal(display.status(hole,'upset',true),'hit');assert.equal(display.status(hole,'chaos',true),'hit');
 assert.equal(display.status(outside,'chaos',true),'miss');
 assert.equal(display.overall(p),'的中 🎯');assert.equal(display.overall(hole),'的中 🎯');assert.equal(display.overall(outside),'ハズレ');
 for(const status of ['excluded','pending','upcoming']){assert.equal(display.status({...p,status},'chaos',true),status);assert.ok(!display.overall({...p,status}).includes('🎯'));}
 assert.equal(display.status({...p,upset:p.main},'chaos',true),'pending');assert.ok(!display.overall({...p,upset:p.main}).includes('🎯'));
 assert.match(display.summary([p,hole,outside,{...p,status:'pending'}],'chaos',true).textContent,/穴10点：的中 1 \/ 照合 3R ／ 的中率 33.3%/);
 assert.match(display.tickets(p,'chaos'),/^穴10点：/);assert.ok(!display.tickets(p,'chaos').includes('本命10点'));
 assert.match(display.tickets(p,'main'),/^本命10点：/);assert.ok(!display.tickets(p,'main').includes('穴10点'));
 assert.equal(display.verdict(p,'chaos',true),'ハズレ');
 console.log('G2 three outcome categories: disjoint result classification and denominators passed.');
}

// Section 355: motor omission starts only on new Dec 12 captures.
{
 const a=src.indexOf('const AXIS_G2_MORNING_RATIO='),b=src.indexOf('async function readAxisG2FrozenBefore(',a);
 assert.ok(a>=0&&b>a);
 const date='20261212',capturedAt='2026-12-11T23:30:00Z',beforeCapturedAt='2026-12-12T00:50:00Z',deadlineAt='2026-12-12T01:00:00Z',now=Date.parse('2026-12-12T00:51:00Z');
 class FixedDate extends Date{static now(){return now;}}
 const boats=[1,2,3,4,5,6],row={date,venue:7,race:2,capturedAt,deadlineAt,collectionPhase:'morning_08',rankedScores:boats.map(boat=>({boat,score:50-boat})),raceCard:{racers:boats.map(boat=>({boat,name:'fixture'+boat})),statsByBoat:boats.map(boat=>({boat,nationwide:{winRate:7-boat*.5},local:{winRate:5},motor:{secondPlaceRate:30+boat},averageST:.17}))}};
 const before={date,venue:7,race:2,deadlineAt,capturedAt:beforeCapturedAt,exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'fixture'+boat,exhibitionTime:6.7}))},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.15}))},weather:{verified:true,windSpeed:6,waveHeight:5}};
 const {project,save,read,rows}=vm.runInNewContext(src.slice(a,b)+'\n({project:axisG2Projection,save:saveAxisG2BeforeSnapshot,read:axisG2FrozenBefore,rows:axisG2MorningRows});',{Date:FixedDate,validSavedMorningRecord:()=>true,yellowStartValid:()=>true,last50RacerNamesMatch:(a,b)=>a===b,jstDateFromUtc:()=>date});
 const mask=v=>({...row,raceCard:{...row.raceCard,statsByBoat:row.raceCard.statsByBoat.map(t=>t.boat===2?{...t,motor:{secondPlaceRate:v}}:t)}});
 const normal=project(row,date,null);
 assert.ok(normal&&!normal.motorPolicy);
 const p=project(mask(0),date,null);
 assert.equal(p.motorPolicy,'race_motor_omitted_v1');
 assert.equal(JSON.stringify(p.motorOmittedBoats),'[2]');
 assert.equal(new Set([...p.main,...p.upset].map(x=>x.join('-'))).size,20);
 for(const v of [null,undefined,'',-1,101])assert.equal(JSON.stringify(project(mask(v),date,null)),JSON.stringify(p));
 assert.equal(project(mask(0),'20261211',null),null);
 const changed=mask(0);changed.raceCard.statsByBoat=changed.raceCard.statsByBoat.map(t=>t.boat===2?t:{...t,motor:{secondPlaceRate:95}});
 assert.equal(JSON.stringify(project(changed,date,null)),JSON.stringify(p));
 const noST=mask(0);noST.raceCard.statsByBoat=noST.raceCard.statsByBoat.map(t=>t.boat===3?{...t,averageST:0}:t);
 const st=project(noST,date,null);
 assert.equal(st.stPolicy,'adjacent_st_omitted_v1');
 assert.equal(JSON.stringify(st.stOmittedBoats),'[3]');
 assert.equal(st.motorPolicy,'race_motor_omitted_v1');
 assert.equal(new Set([...st.main,...st.upset].map(x=>x.join('-'))).size,20);
 assert.equal(project(noST,'20261211',null),null);
 for(const v of [null,undefined,'',-.01,.7]){
  const x={...noST,raceCard:{...noST.raceCard,statsByBoat:noST.raceCard.statsByBoat.map(t=>t.boat===3?{...t,averageST:v}:t)}};
  assert.equal(JSON.stringify(project(x,date,null)),JSON.stringify(st));
 }
 const stOnly={...row,raceCard:{...row.raceCard,statsByBoat:row.raceCard.statsByBoat.map(t=>t.boat===3?{...t,averageST:null}:t)}};
 assert.equal(project(stOnly,date,null).stPolicy,st.stPolicy);
 assert.ok(!project(stOnly,date,null).motorPolicy);
 assert.equal(project(stOnly,'20261211',null),null);
 const badNational={...stOnly,raceCard:{...stOnly.raceCard,statsByBoat:stOnly.raceCard.statsByBoat.map(t=>t.boat===3?{...t,nationwide:{winRate:0}}:t)}};
 assert.equal(project(badNational,date,null),null);
 noST.morningG2=st;
 const stView=rows([noST],date,null,now)[0];
 assert.equal(stView.stPolicy,st.stPolicy);
 assert.equal(JSON.stringify(stView.stOmittedBoats),'[3]');
 const stStore=new Map(),stKv={async get(k){return stStore.get(k)||null},async put(k,v){stStore.set(k,v)}};
 assert.equal(await save(stKv,date,noST,before,()=>now),'saved');
 const stFrozen=JSON.parse(stStore.get('g2-before-frozen:v1:'+date+':7:2'));
 assert.equal(read(stFrozen,noST,date,stView,now).stPolicy,st.stPolicy);
 assert.equal(JSON.stringify(read(stFrozen,noST,date,stView,now).stOmittedBoats),'[3]');
 console.log('G2 average ST omission: combined missing inputs, no invented values, date gate, national guard, frozen metadata passed.');
 const m=mask(0);m.morningG2=p;
 const display=rows([m],date,null,now)[0];
 assert.equal(display.motorPolicy,p.motorPolicy);
 const revised=project(m,date,before);
 assert.equal(revised.motorPolicy,p.motorPolicy);
 assert.equal(JSON.stringify(project(changed,date,before)),JSON.stringify(revised));
 const store=new Map(),kv={async get(k){return store.get(k)||null},async put(k,v){store.set(k,v)}};
 assert.equal(await save(kv,date,m,before,()=>now),'saved');
 const key='g2-before-frozen:v1:'+date+':7:2',snapshot=JSON.parse(store.get(key));
 assert.equal(snapshot.prediction.motorPolicy,p.motorPolicy);
 assert.equal(read(snapshot,m,date,display,now).motorPolicy,p.motorPolicy);
 assert.equal(await save(kv,date,m,before,()=>now),'exists');
 console.log('G2 motor omission: new-date gate, zero/null/invalid equivalence, whole-race neutralization, ST policy and frozen evidence passed.');
}

// Section 358: independently derive original morning completion without modifying archives.
{
 const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j);};
 const check=vm.runInNewContext(cut('function axisMorningCaptureWindow(','function savedMorningHit(')+cut('function unifiedMorningCoverage(','// Fail closed at the final serialization boundary')+'\nverifiedMorningCompletion;');
 const date='20261211',now=Date.parse('2026-12-11T03:00:00Z');
 const rankedScores=[1,2,3,4,5,6].map(boat=>({boat,score:50-boat})),predictedOrder=[1,2,3,4,5,6];
 const row=(venue,race,extra={})=>({date,venue,race,ready:true,officialVerified:true,statsVerified:true,rankedScores,predictedOrder,capturedAt:'2026-12-10T23:15:00Z',deadlineAt:'2026-12-11T01:30:00Z',collectionPhase:'morning_08',...extra});
 const valid=Array.from({length:12},(_,i)=>row(7,i+1)),bad=Array.from({length:12},(_,i)=>row(23,i+1,i===0?{capturedAt:null}:{}));
 const state={date,status:'completed',venues:[7,23],completedVenues:[7,23],records:[...valid,...bad]},prior=JSON.stringify(state);
 const q=check(state,date,now);
 assert.equal(q.status,'incomplete');assert.equal(q.complete,false);assert.equal(JSON.stringify(q.completedVenues),'[7]');assert.equal(JSON.stringify(q.falselyCompleted),'[23]');
 assert.equal(q.verifiedRecords,23);assert.equal(q.verifiedRacesByVenue[23],11);assert.equal(JSON.stringify(state),prior);
 const duplicate=check({...state,records:[...valid,...bad,row(7,1)]},date,now);assert.equal(duplicate.verifiedRacesByVenue[7],11);
 const late=check({...state,records:[...valid,...bad.slice(1),row(23,1,{capturedAt:'2026-12-11T00:30:00Z',collectionPhase:'outside_morning_window'})]},date,now);assert.equal(late.verifiedRacesByVenue[23],11);
 const complete=check({...state,status:'partial',completedVenues:[],records:[...valid,...bad.slice(1),row(23,1)]},date,now);
 assert.equal(complete.status,'completed');assert.equal(complete.verifiedRecords,24);assert.equal(JSON.stringify(complete.unmarkedCompleted),'[7,23]');
 const empty=check({date,status:'schedule_unverified',venues:[],completedVenues:[],records:[]},date,now);assert.equal(empty.complete,false);
 assert.ok(src.includes('completedVenues:completion.completedVenues'));
 console.log('Verified morning completion: invalid timestamps, duplicate slots, recovery exclusion, stale flags and immutable source passed.');
}

// Section 359: an unavailable signing-key service is not an invalid credential.
{
 const {generateKeyPairSync,sign,webcrypto}=await import('node:crypto');
 const {TextDecoder,TextEncoder}=await import('node:util');
 const a=src.indexOf('const axisAccessKeys = new Map();'),b=src.indexOf('\n}',src.indexOf("return axisAuthReject('verification_exception');",a));
 assert.ok(a>=0&&b>a);
 const issuer='https://fixture.cloudflareaccess.com',aud='fixture-aud';
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'};
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const now=Math.floor(Date.now()/1000),email='admin@example.invalid';
 const token=(extra={})=>{const data=enc({alg:'RS256',kid:'fixture'})+'.'+enc({iss:issuer,aud:[aud],sub:email,email,iat:now-1,exp:now+600,...extra});return data+'.'+sign('RSA-SHA256',Buffer.from(data),privateKey).toString('base64url');};
 let mode='network',requests=0;
 const verify=vm.runInNewContext(src.slice(a,b+2).replace('export async function axisAccessVerify','async function axisAccessVerify')+'\naxisAccessVerify;',{
  TextDecoder,TextEncoder,atob,crypto:webcrypto,AbortSignal,console:{warn(){},log(){}},
  fetch:async()=>{requests++;if(mode==='network')throw new TypeError('network');if(mode==='json')return {status:200,json:async()=>{throw new SyntaxError('invalid response')}};return {status:200,json:async()=>({keys:[jwk]})};}
 });
 const env={AXIS_ACCESS_ISSUER:issuer,AXIS_ACCESS_AUD:aud,AXIS_ADMIN_EMAILS:email};
 const req=t=>new Request('https://fixture.invalid/api/access/session',{headers:{'Cf-Access-Jwt-Assertion':t}});
 assert.equal((await verify(req(token()),env)).status,503);
 mode='json';assert.equal((await verify(req(token()),env)).status,503);
 assert.equal((await verify(req(token({aud:['wrong']})),env)).status,401);
 assert.equal((await verify(req(token({exp:now-10})),env)).status,401);
 assert.equal(requests,2);
 mode='ok';const ok=await verify(req(token()),env);assert.equal(ok.status,200);assert.equal(ok.role,'admin');
 assert.equal((await verify(req(token().replace(/\.[^.]+$/,'.AAAA')),env)).status,401);
 console.log('Access transient key outage: 503 denial, successful retry, expired/wrong-audience/invalid-signature rejection passed.');
}

// Section 360: 401 pauses access, 403 stops access, neither grants authorization.
{
 const a=src.indexOf('function memberAccessResponse('),b=src.indexOf('async function session()',a);
 assert.ok(a>=0&&b>a);
 const status={textContent:''};let paused=0,stopped=0,authorized=true;
 const handle=vm.runInNewContext(src.slice(a,b)+'\nmemberAccessResponse;',{status,suspendMemberAuth(){paused++;authorized=false;},stopMember(){stopped++;authorized=false;}});
 assert.equal(handle(200),false);assert.equal(authorized,true);
 assert.equal(handle(401),true);assert.equal(authorized,false);assert.equal(paused,1);assert.equal(stopped,0);assert.ok(status.textContent.includes('401'));
 assert.equal(handle(403),true);assert.equal(authorized,false);assert.equal(stopped,1);
 assert.equal(handle(503),false);
 const session=src.slice(b,src.indexOf('load.onclick=',b));
 assert.ok(session.includes('if(r.status===401){memberAccessResponse(401);if(attempt<2)'));
 assert.ok(session.includes('continue;')&&session.includes('d.authenticated!==true')&&session.includes('authorized=true'));
 console.log('Member access response: 401 suspension and retry path, 403 stop, no authorization on failure passed.');
}

// Timed per-race categories are based on frozen input scales and do not use results.
{
 const a=src.indexOf('function axisG2SelectionMetricsValid('),b=src.indexOf('function axisG2SelectMorning(',a);assert.ok(a>=0&&b>a);
 const {classify,grid}=vm.runInNewContext(src.slice(a,b)+'\n({classify:axisG2TimedClassTrial,grid:AXIS_G2_TIMED_GRID});');
 assert.equal(grid.n,481);assert.equal(grid.trainingThrough,'20261204');
 for(const type of ['morning','before'])for(const k of ['main','upset','chaos']){assert.equal(grid[type][k].length,101);assert.ok(grid[type][k].every((v,i,a)=>Number.isFinite(v)&&(!i||v>=a[i-1])));}
 const p={selectionMetrics:{version:'g2_relative_weights_v1',main:.65,upset:.1,chaos:.8,boatOne:.6}};
 const q={selectionMetrics:{version:'g2_relative_weights_v1',main:.2,upset:.04,chaos:.8,boatOne:.2}};
 const r=classify(p,q);assert.equal(r.referenceN,481);assert.equal(r.threshold,60);assert.equal(r.morning.category,'main');assert.equal(r.before.category,'chaos');assert.ok(r.morning.rank>=60&&r.before.rank>=60);
 assert.equal(JSON.stringify(classify({...p,actual:'1-2-3',hit:{main:true}}, {...q,actual:'3-2-1'})),JSON.stringify(r));
 assert.equal(classify({...p,motorPolicy:'race_motor_omitted_v1'},q),null);assert.equal(classify(p,{...q,stPolicy:'adjacent_st_omitted_v1'}),null);assert.equal(classify(p,{}),null);
 console.log('G2 timed individual class: frozen reference, outcome isolation and incomplete-input abstention passed.');
}


 // Legacy access client transient recovery: execute the actual inline client with mocked DOM/timers.
{
 const marker='<script id="axisAccessClient">';
 const start=src.indexOf(marker)+marker.length,end=src.indexOf('</script>',start);
 assert.ok(start>=marker.length&&end>start);
 const script=src.slice(start,end);
 function harness(queue){
  let now=0,serial=0;
  const intervals=new Map(),timers=new Map();
  const node=()=>({style:{display:''},hidden:false,children:[],append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;this.replaced=true;},setAttribute(){},remove(){this.removed=true;}});
  const main=node(),body=node(),link=node(),out=node(),common=node();
  const document={body,hidden:false,createElement:node,querySelector:()=>main,getElementById:id=>({axisAdminAccessLink:link,axisTrialTime:out,axisAdminCommonLink:common}[id]),addEventListener(){}};
  const fetch=async()=>{const n=queue.shift();if(n instanceof Error)throw n;if(!n)throw Error('empty fixture');return {status:n.status,ok:n.status===200,headers:{get:()=>n.html?'text/html':'application/json'},json:async()=>n.data};};
  vm.runInNewContext(script,{document,fetch,performance:{now:()=>now},location:{hostname:'boat-score-2-preview.saumh-sau-288.workers.dev'},setInterval:(f,ms)=>{intervals.set(ms,f);return ++serial;},setTimeout:(f,ms)=>{timers.set(++serial,{f,ms});return serial;},clearTimeout:id=>timers.delete(id),AbortSignal:{timeout:()=>null}});
  return {main,body,link,out,intervals,timers,advance:v=>{now+=v;}};
 }
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const ok=(expiresAt=null,role='admin')=>({status:200,data:{authenticated:true,role,expiresAt,serverNow:1000}});
 for(const failure of [{status:503},{status:401},new Error('network'),{status:200,html:true}]){
  const h=harness([ok(),failure,ok(),{status:403}]);
  await flush();assert.equal(h.main.style.display,'');assert.equal(h.link.hidden,false);
  await h.intervals.get(30000)();await flush();
  assert.equal(h.main.style.display,'none');assert.ok(!h.main.replaced);assert.equal(h.timers.size,1);
  const [id,timer]=[...h.timers.entries()][0];h.timers.delete(id);timer.f();await flush();
  assert.equal(h.main.style.display,'');assert.ok(!h.main.replaced);assert.ok(h.body.children[0].removed);
  await h.intervals.get(30000)();await flush();assert.ok(h.main.replaced);assert.equal(h.main.style.display,'');
 }
 const h=harness([ok(2000,'member'),{status:503},ok(2000,'member')]);
 await flush();await h.intervals.get(30000)();await flush();h.advance(1001);h.intervals.get(1000)();
 assert.ok(h.main.replaced);assert.equal(h.timers.size,0);
 const changed=harness([ok(),ok(null,'member')]);await flush();await changed.intervals.get(30000)();await flush();assert.ok(changed.main.replaced);
 const invalid=harness([ok(),{status:200,data:{authenticated:true,role:'admin'}}]);await flush();await invalid.intervals.get(30000)();await flush();assert.equal(invalid.main.style.display,'none');assert.ok(!invalid.main.replaced);
 console.log('Legacy access client transient recovery, role change, malformed response and expiry passed.');
}

 // Removed dead B/F rank adjustments and old G+ display helpers, keeping G and shared venue renderers.
{
 const a=src.indexOf('function rankServerYellowTrifectaCandidates('),b=src.indexOf('\n}',a)+2;
 assert.ok(a>=0&&b>a);
 const source=src.slice(a,b);
 assert.ok(!source.includes('boatPenalty')&&!source.includes('rank4Boost')&&!source.includes('rank4Boat'));
 const rank=vm.runInNewContext(source+'\nrankServerYellowTrifectaCandidates;');
 const rows=[1,2,3,4,5,6].map(boat=>({boat,score:70-boat*5}));
 const result=rank(rows,0,null);
 assert.equal(result.ready,true);
 assert.equal(result.main.length,10);
 assert.equal(result.upset.length,4);
 assert.equal(new Set([...result.main,...result.upset].map(x=>x.join('-'))).size,14);
 for(const name of ['axisIndividualFitFrame','renderGVenueOfficial','gVenueOfficial'])assert.ok(!src.includes(name),name);
 assert.ok(src.includes('function renderGVenueLive(')&&src.includes('function axisRenderSharedVenueRates('));
 console.log('Dead B/F rank branches and retired G+ venue UI removed; active rank and G venue paths retained.');
}

// Current UI has no stale fixed venue table; manual and automatic historical reads share one pending request.
{
 assert.ok(!src.includes('function updateGVenueRates(')&&!src.includes('gVenueValues')&&!src.includes('gVenueSample'));
 assert.ok(!src.includes('function rankYellowTrifectaCandidates('));
 assert.ok(src.includes('function rankServerYellowTrifectaCandidates('));
 assert.ok(src.includes('const rows=await Promise.all(dates.map(async d=>({date:d,data:await loadSharedHistoricalSummary(d)})))'));
 const a=src.indexOf('const yellowHistoricalCache=new Map();'),b=src.indexOf('function formatFixedGVenueSummary(',a);
 assert.ok(a>=0&&b>a);
 let calls=0,resolve;
 const load=vm.runInNewContext(src.slice(a,b)+'\nloadSharedHistoricalSummary;',{
  AbortSignal,fetch:()=>{calls++;return new Promise(r=>{resolve=r;});}
 });
 const p=load('20261217'),q=load('20261217',true);
 assert.equal(p,q);assert.equal(calls,1);
 resolve({ok:true,json:async()=>({date:'20261217',status:'ok',modes:[]})});
 assert.equal((await p).date,'20261217');
 assert.equal(load('20261217'),p);
 const x=load('20261217',true);assert.notEqual(x,p);assert.equal(calls,2);
 resolve({ok:false,status:503});assert.equal(await x,null);
 const retry=load('20261217');assert.equal(calls,3);
 resolve({ok:true,json:async()=>({date:'20261217',status:'ok',modes:[]})});await retry;
 assert.ok(src.includes('const [state,beforeArchive,evidence]=await Promise.all('));
 console.log('Obsolete fixed venue table deleted, shared historical requests coalesced and independent race inputs parallelized.');
}

// Hidden, unadopted browser six-ticket forecast must not execute alongside unified prediction.
{
 for(const name of ['trialConditions','resetTrialConditions','trialPicks','compactPredictionText','updateCombinedPredictionPanel','combinedPredictionOutput','trialWind','trialApply','trialEntry'])assert.ok(!src.includes(name),name);
 const a=src.indexOf('function updateRecent50Compare('),b=src.indexOf('function updatePositionHeatmap(',a);
 assert.ok(a>=0&&b>a);
 const compare=src.slice(a,b);
 assert.ok(compare.includes('recent50SupplementForSelection()')&&compare.includes('void renderSavedMorningBlue()'));
 assert.ok(src.includes('function updatePositionHeatmap(')&&src.includes('function renderSavedMorningBlue('));
 console.log('Hidden six-ticket calculation and controls removed; TRACE comparison, heatmap and saved forecast refresh retained.');
}

// Old B/F and G+ generation is physically removed from pair persistence; saved history remains readable.
{
 const a=src.indexOf("if(u.pathname==='/api/morning/race-predictions')"),b=src.indexOf("if(u.pathname==='/api/research/bonus-weather')",a);
 assert.ok(a>=0&&b>a);
 const route=src.slice(a,b);
 for(const name of ['yellowLegacyComparisonVariants','yellowLegacyComparisonNeedsUpdate','renderLegacyIndividualFit','resetLegacyIndividualFit'])assert.ok(!src.includes(name),name);
 for(const name of ['gPlusCandidate','gOfficialCandidate','comparisonB:','comparisonF:','researchGPlus:','researchGOfficial:'])assert.ok(!route.includes(name),name);
 assert.ok(route.includes('savedFamilyPrediction(yellowSnapshots'));
 assert.ok(route.includes('storedPlus=plusSnap?.researchGPlus'));
 assert.ok(route.includes('researchG:mode===0?researchCandidate:null'));
 console.log('Retired B/F and G+ pair generation removed; saved G and historical comparison reads retained.');
}

// Retired G+ cannot initiate extra live/reference or historical comparison requests on the current date.
{
 const a=src.indexOf('async function loadLegacyInteractiveG2('),b=src.indexOf('let legacyG2RefreshBusy=',a);
 assert.ok(a>=0&&b>a);
 let date='20261218',requests=0;
 const urls=[],signal=new AbortController().signal;
 const current={deadlineAt:'2026-12-18T04:00:00Z'};
 const orders=enumerate([[],[],[]]);
 const morning={scenarioOrders:orders};
 const load=vm.runInNewContext(scenarioSource+'\n'+src.slice(a,b)+'\nloadLegacyInteractiveG2;',{
  Date,URLSearchParams,AbortSignal,dateCode:()=>date,venue:{value:'1'},race:{value:'2'},morningBlueGeneration:1,selectedSavedRace:current,
  fetch:async(url)=>{requests++;urls.push(url);return {ok:false};},
  loadSharedHistoricalSummary:async()=>{requests++;return null;}
 });
 await load(1,'20261218:1:2',signal,{g2Comparison:{},whiteG:{},newResearch:{morning}},current);
 assert.equal(requests,0);
 assert.ok(!src.includes('memberG2Left')&&!src.includes('memberG2Right'));
 assert.ok(src.includes('aria-label="統合着順予想"'));
 await load(1,'20261218:1:2',signal,{g2Comparison:{},newResearch:{morning}},current);
 assert.equal(requests,0,'Retired white G is not required for a current-date unified forecast');
 await load(1,'20261218:1:2',signal,{g2Comparison:{},newResearch:{morning:{}}},current);
 assert.equal(requests,1,'An empty unified forecast must trigger one official fallback');
 const manualEntry={boats:[1,2,4,3,5,6],styles:['S','S','S','D','D','D']};
 await load(1,'20261218:1:2',signal,{manualEntry,newResearch:{morning}},current);
 assert.equal(requests,2,'Saved manual formation without a valid forecast must trigger recalculation');
 const query=new URL(urls[1],'https://test.invalid').searchParams;
 assert.equal(query.get('boats'),'1-2-4-3-5-6');assert.equal(query.get('styles'),'SSSDDD');
 console.log('Current-date UI cleanup: removed dead controls and retired G+ request guard passed.');
}

// Manual refresh cannot replace another formation or downgrade the observations.
{
 const candidate=vm.runInNewContext(scenarioSource+'\naxisManualRefreshCandidate;');
 const now=Date.parse('2026-12-18T03:00:00Z'),cutoff=now+600000,date='20261218',venue=1,race=2;
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const formation={boats:[1,2,4,3,5,6],styles:['S','S','S','D','D','D']};
 const p={date,venue,race,manual:true,saved:false,status:'reference',coverage:{course:true},manualFormation:formation,capturedAt:new Date(now-3600000).toISOString(),beforeCapturedAt:new Date(now-60000).toISOString(),deadlineAt:new Date(cutoff).toISOString(),scenarioOrders:orders,orders:orders.slice(0,10)};
 const data={date,venue,race,newResearch:{manual:p}};
 assert.ok(candidate(data,null,formation,cutoff,now));
 assert.equal(candidate(data,p,formation,cutoff,now),null);
 assert.equal(candidate(data,null,{...formation,boats:[1,2,3,4,5,6]},cutoff,now),null);
 assert.equal(candidate(data,null,{...formation,styles:Array(6).fill(null)},cutoff,now),null);
 assert.equal(candidate(data,null,formation,cutoff,cutoff),null);
 assert.equal(candidate(data,{...p,beforeCapturedAt:new Date(now).toISOString()},formation,cutoff,now),null);
 assert.equal(candidate({...data,race:3},null,formation,cutoff,now),null);
 assert.ok(src.includes('manual_revision_conflict_or_closed')&&src.includes('memberManual!==manualParams'));
 console.log('Manual refresh: formation identity, monotonic evidence and cutoff guards passed.');
}

// TRACE verification must identify the same archive observation, not just any prior TRACE.
{
 const matches=vm.runInNewContext(scenarioSource+'\naxisTraceArchiveMatches;');
 const at='2026-12-18T03:00:00Z',data={recentArchiveStatus:'saved',recentArchiveCapturedAt:at},p={coverage:{trace:true},lateTraceCapturedAt:at};
 assert.equal(matches(data,p),true);
 assert.equal(matches({...data,recentArchiveStatus:'already_saved'},p),true);
 assert.equal(matches(data,{...p,lateTraceCapturedAt:'2026-12-18T02:59:00Z'}),false);
 assert.equal(matches(data,{...p,coverage:{trace:false}}),false);
 assert.equal(matches({...data,recentArchiveStatus:'display_only'},p),false);
 assert.equal(matches({...data,recentArchiveCapturedAt:null},p),false);
 assert.ok(src.includes('makulaboSearchController?.abort()')&&src.includes('recentArchiveStatus,recentArchiveCapturedAt,'));
 console.log('TRACE exact observation confirmation and race-change cancellation wired.');
}

// Unified selected-race rendering must not merge another race's research.
{
 const a=src.indexOf('function renderLegacySelectedReference('),b=src.indexOf('// Legacy screen uses the same authorized',a);
 assert.ok(a>=0&&b>a);
 let rendered=null;
 const host={_axisG2Data:{date:'20261218',venue:1,race:1,newResearch:{before:{race:1},morning:{race:1}}}};
 const render=vm.runInNewContext(src.slice(a,b)+'\nrenderLegacySelectedReference;',{
  dateCode:()=> '20261218',venue:{value:'1'},race:{value:'2'},
  document:{getElementById:id=>id==='axisG2ComparisonOutput'?host:null},
  renderAxisG2Comparison:x=>{rendered=x;}
 });
 const q={date:'20261218',venue:1,race:2,newResearch:{morning:{race:2}}};
 assert.equal(render(q,'20261218:1:2'),true);
 assert.equal(rendered.newResearch.before,undefined);
 assert.equal(rendered.newResearch.morning.race,2);
 host._axisG2Data={...q,newResearch:{before:{race:2},morning:{race:2}}};
 assert.equal(render(q,'20261218:1:2'),true);
 assert.equal(rendered.newResearch.before.race,2);
 assert.ok(src.includes('着順・10通りは統合予想の枠で確認'));
 console.log('Unified selected-race research: isolate prior race, retain matching evidence and current display label passed.');
}

// Legacy G2 fallback: verify real client guard; never turn a reference into a saved result.
{
 const a=src.indexOf('function legacyInteractiveG2('),b=src.indexOf('async function loadLegacyInteractiveG2(',a);
 assert.ok(a>=0&&b>a);
 const select=vm.runInNewContext(src.slice(a,b)+'\nlegacyInteractiveG2;');
 const now=Date.parse('2026-12-12T01:00:00Z'),deadlineAt=new Date(now+600000).toISOString();
 const expected={date:'20261212',venue:1,race:3},orders=[];
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(i!==j&&i!==k&&j!==k)orders.push([i,j,k]);
 const p={interactiveReference:true,referenceRecalculation:true,deadlineAt,actual:null,hit:null,payout:null,order:orders[0],main:orders.slice(0,10),upset:orders.slice(10,20)};
 const d={...expected,deadlineAt,g2Comparison:p,g2BeforeReference:p};
 assert.ok(select(d,expected,now).g2BeforeReference);
 assert.equal(select({...d,race:4},expected,now),null);
 assert.equal(select(d,expected,now+600000),null);
 assert.equal(select({...d,g2Comparison:{...p,interactiveReference:false}},expected,now),null);
 assert.equal(select({...d,g2Comparison:{...p,upset:p.main}},expected,now),null);
 assert.equal(select(d,expected,now-400000).g2BeforeReference,null);
 console.log('Legacy G2 individual reference: identity, cutoff, provenance, duplicates and before window passed.');
}

// Legacy selected-race refresh also supports an unsaved, predeadline reference.
{
 const a=src.indexOf('function legacyInteractiveG2('),b=src.indexOf("setInterval(()=>{if(!document.hidden&&document.getElementById('racePanel')?.hidden===false)void refreshLegacyG2();},60000);",a);
 assert.ok(a>=0&&b>a);
 let clock=Date.parse('2026-12-12T03:07:00Z'),cutoff=clock+900000;
 const date='20261212',deadlineAt=new Date(cutoff).toISOString(),orders=[];
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)orders.push([i,j,k]);
 const p={order:orders[0],deadlineAt,main:orders.slice(0,10),upset:orders.slice(10,20),interactiveReference:true,referenceRecalculation:true,actual:null,hit:null,payout:null};
 const current={key:date+':23:4',generation:1,g2DeadlineAt:deadlineAt,g2ReferenceData:{g2Comparison:p}};
 let response={date,venue:23,race:4,deadlineAt,g2Comparison:p,g2BeforeReference:null};
 const requests=[],renders=[];
 const ctx={Date:class extends Date{static now(){return clock;}},URLSearchParams,AbortSignal,selectedSavedRace:current,morningBlueGeneration:1,morningBluePending:null,dateCode:()=>date,venue:{value:'23'},race:{value:'4'},document:{hidden:false,getElementById:()=>({hidden:false})},fetch:async url=>{requests.push(url);return {ok:true,json:async()=>response};},renderAxisG2Comparison:d=>renders.push(d)};
 const refresh=vm.runInNewContext(src.slice(a,b)+'\nrefreshLegacyG2;',ctx);
 await refresh();assert.equal(requests.length,1);assert.ok(requests[0].startsWith('/api/member/saved?'));assert.equal(renders.length,0);
 await refresh();assert.equal(requests.length,1);
 clock+=120000;response={...response,g2BeforeReference:p};await refresh();assert.equal(renders.length,1);assert.equal(renders[0].g2BeforeReference.interactiveReference,true);
 current.manualEntry=true;await refresh();assert.equal(requests.length,2);current.manualEntry=false;
 ctx.morningBlueGeneration=2;await refresh();assert.equal(requests.length,2);ctx.morningBlueGeneration=1;
 clock=cutoff;await refresh();assert.equal(requests.length,2);
 // A saved morning G2 can refresh from verified, unsaved before evidence before the frozen result arrives.
 clock=cutoff-300000;current.g2ReferenceData=null;current.g2Frozen=false;current.lastBeforeAt=null;
 const morning={...p,interactiveReference:false,capturedAt:new Date(clock-3600000).toISOString()};
 const live={...p,interactiveReference:false,method:'axis_g2_before_m5_reference_v1',beforeCapturedAt:new Date(clock-1000).toISOString()};
 response={date,venue:23,race:4,deadlineAt,g2Comparison:morning,g2BeforeReference:live};
 await refresh();assert.equal(requests.length,3);assert.ok(requests.at(-1).includes('g2Only=1'));assert.equal(renders.length,2);assert.equal(renders.at(-1).g2BeforeReference.referenceRecalculation,true);assert.equal(current.g2Frozen,false);
 await refresh();assert.equal(renders.length,2,'same before timestamp must not redraw');
 response={...response,g2BeforeReference:{...live,beforeCapturedAt:new Date(clock).toISOString(),actual:'1-2-3'}};await refresh();assert.equal(renders.length,2,'result-bearing reference cannot refresh');
 response={...response,g2BeforeReference:{...live,beforeCapturedAt:new Date(cutoff+1000).toISOString()}};await refresh();assert.equal(renders.length,2,'postdeadline reference cannot refresh');
 response={...response,race:5,g2BeforeReference:{...live,beforeCapturedAt:new Date(clock).toISOString()}};await refresh();assert.equal(renders.length,2,'other race cannot refresh');
 response={...response,race:4,g2BeforeReference:{...live,frozenBefore:true}};await refresh();assert.equal(renders.length,3);assert.equal(current.g2Frozen,true);
 const requestsAtFreeze=requests.length;await refresh();assert.equal(requests.length,requestsAtFreeze,'frozen reference must stop refresh');
 console.log('Legacy admin G2 reference auto-refresh: bounded requests, manual isolation, generation and deadline guards, verified before refresh and frozen stop passed.');
}


// Independent live TRACE evidence must not redraw identical data, accept stale evidence,
// or overwrite a saved/manual/closed race. Exercise the actual browser helper.
{
 const a=src.indexOf('function axisLiveResearchRefresh('),b=src.indexOf('function axisResearchForecastView(',a);
 assert.ok(a>=0&&b>a);
 const refresh=vm.runInNewContext(src.slice(a,b)+'\naxisLiveResearchRefresh;');
 const now=Date.parse('2026-12-18T03:00:00Z'),cutoff=now+60000,iso=x=>new Date(x).toISOString(),orders=[];
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)orders.push([i,j,k]);
 const p={date:'20261218',venue:1,race:1,capturedAt:iso(now-600000),deadlineAt:iso(cutoff),lateTraceCapturedAt:iso(now-1000),beforeCapturedAt:null,saved:false,status:'reference',manual:false,order:orders[0],orders:orders.slice(0,10)};
 const data={date:p.date,venue:p.venue,race:p.race,newResearch:{liveBefore:p}},change=x=>({...data,newResearch:{liveBefore:{...p,...x}}});
 assert.equal(refresh(data,null,cutoff,now),true,'TRACE alone must update');
 assert.equal(refresh(data,data,cutoff,now),false,'identical evidence must not redraw');
 assert.equal(refresh(change({lateTraceCapturedAt:iso(now-2000)}),data,cutoff,now),false,'older TRACE');
 assert.equal(refresh(change({lateTraceCapturedAt:iso(now)}),data,cutoff,now),true,'newer TRACE');
 assert.equal(refresh(change({lateTraceCapturedAt:iso(now+1)}),null,cutoff,now),false,'future TRACE');
 assert.equal(refresh(change({manual:true}),null,cutoff,now),false);
 assert.equal(refresh(change({saved:true}),null,cutoff,now),false);
 assert.equal(refresh(change({orders:Array(10).fill(p.order)}),null,cutoff,now),false);
 assert.equal(refresh({...data,race:2},null,cutoff,now),false);
 assert.equal(refresh(data,null,cutoff,cutoff),false);
 console.log('Unified live TRACE independent refresh: identity, freshness, deduplication and cutoff passed.');
}

// Retired writers cannot refill short categories. Read existing supplements without mutation.
{
 const a=src.indexOf('async function axisG2ReadSupplement('),b=src.indexOf('// Interactive result lookup',a);
 assert.ok(a>=0&&b>a);
 assert.doesNotMatch(src,/freezeAxisG2Supplement|freezeAxisStrictMain|axisMotorPairChoose/);
 const date='20261212',now=Date.parse('2026-12-12T04:00:00Z'),deadlineAt='2026-12-12T06:00:00Z';
 const keys=['main','upset','chaos'];
 const categories=Object.fromEntries(keys.map((k,i)=>[k,Array.from({length:18},(_,j)=>({venue:10+i*2+Math.floor(j/12),race:j%12+1}))]));
 const view={g2SelectionSavedAt:'2026-12-12T00:00:00Z',g2Categories:categories},unchanged=JSON.stringify(view);
 const orders=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)orders.push([i,j,k]);
 const read=vm.runInNewContext(src.slice(a,b)+'\naxisG2SupplementView;',{
  jstDateFromUtc:d=>new Date(+d+32400000).toISOString().slice(0,10).replaceAll('-',''),axisG2SelectionMetricsValid:()=>true
 });
 const ticket=race=>({venue:1,race,capturedAt:'2026-12-12T01:00:00Z',deadlineAt,order:orders[0],main:orders.slice(0,10),upset:orders.slice(10,20)});
 const saved={date,version:1,morningSelectionSavedAt:view.g2SelectionSavedAt,savedAt:'2026-12-12T02:00:00Z',
  categories:Object.fromEntries(keys.map((k,i)=>[k,[ticket(2*i+1),ticket(2*i+2)]]))};
 let raw=null;const reads=[];
 const kv={get:async k=>{reads.push(k);return raw;},put:async()=>assert.fail('unexpected write')};
 assert.equal((await read(kv,date,view,now)).status,'unavailable');
 assert.deepEqual(reads,['g2-supplement:v1:'+date]);
 raw=JSON.stringify(saved);
 const fixed=await read(kv,date,view,now);
 assert.equal(fixed.status,'fixed_supplement');assert.equal(Object.values(fixed.categories).flat().length,6);
 for(const patch of [{race:2},{venue:10},{capturedAt:deadlineAt},{deadlineAt:saved.savedAt},{main:[]}]){
  const invalid=structuredClone(saved);Object.assign(invalid.categories.main[0],patch);
  raw=JSON.stringify(invalid);assert.equal((await read(kv,date,view,now)).status,'unavailable');
 }
 const count=reads.length;assert.equal((await read(kv,'20261221',view,now)).status,'unavailable');assert.equal(reads.length,count);
 assert.equal(JSON.stringify(view),unchanged);
 console.log('G2 legacy supplement: immutable read, duplicate/original/expired rejection and no new selections passed.');
}

// Shared race card: outer border only, never recolor the navigation button or text.
{
 const a=src.indexOf('function axisSharedMorningRaceButton('),b=src.indexOf('function axisSharedMorningOrderText(',a);
 assert.ok(a>=0&&b>a);
 const {button,frame}=vm.runInNewContext(src.slice(a,b)+'\n({button:axisSharedMorningRaceButton,frame:axisSharedMorningRaceFrame});',{document:{createElement:tag=>({tag,style:{},textContent:'',children:[],append(...nodes){this.children.push(...nodes);}})}});
 for(const [status,color] of [['hit','#4ade80'],['miss','#f87171'],['pending','#ffffff'],['upcoming','#ffffff'],['excluded','#94a3b8']]){
  const card=frame(status),nav=button(0,'浜名湖',6),detail={textContent:'公式着順・払戻金'};card.append(nav,detail);
  assert.ok(card.style.cssText.includes('border:3px solid '+color));assert.ok(card.style.cssText.includes('color:#ffffff'));assert.equal(nav.textContent,'1位  浜名湖 6R');assert.equal(nav.style.backgroundColor,undefined);assert.equal(nav.style.color,undefined);assert.equal(card.children.length,2);
 }
 assert.ok(src.includes("frame.append(button,detail);axisCopyControls(frame,[['本命',p.main],['穴',p.upset]],p,names);section.append(frame);"));
 assert.ok(src.includes('article=axisSharedMorningRaceFrame(resultStatus)'));
 console.log('G2 whole-race outer frames: hit, miss, pending, upcoming and exclusion; unchanged button colors passed.');
}

// Excluded G2 settlement is visible but must never be counted as a hit.
{
 const a=src.indexOf('function axisG2MorningRows('),b=src.indexOf('function axisG2FrozenBefore(',a);
 assert.ok(a>=0&&b>a);
 const date='20261212',capturedAt='2026-12-11T23:30:00Z',deadlineAt='2026-12-12T03:00:00Z',now=Date.parse('2026-12-12T04:00:00Z');
 const order=[1,2,3,4,5,6],tickets=[];
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)tickets.push([i,j,k]);
 const row={date,venue:1,race:1,capturedAt,deadlineAt,collectionPhase:'morning_08',morningG2:{method:'axis_g2_morning_m5_projection_v1',capturedAt,extensionVersion:'g2_order_20_v1',order:order.slice(0,3),predictedOrder:order,evaluationOrder:order,main:tickets.slice(0,10),upset:tickets.filter(t=>t[0]!==1).slice(0,10)}};
 const rows=vm.runInNewContext(src.slice(a,b)+'\naxisG2MorningRows;',{validSavedMorningRecord:()=>true,axisG2SelectionMetricsValid:()=>false,axisG2InverseMetricsValid:()=>false,excludedDisplayOrder:excludedOrder});
 const ex={date,venue:1,race:1,refundStatus:'yes',displayPodium:[1,2,3],payouts:[{combination:'1-2-3',yen:1230}]};
 const archive={date,records:{},exclusions:{'1:1':ex}};
 const p=rows([row],date,archive,now)[0];
 assert.equal(p.status,'excluded');assert.equal(p.actual,'1-2-3');assert.equal(p.payout,1230);assert.equal(p.hit,null);assert.equal(p.main.length,10);assert.equal(p.upset.length,10);
 const early=rows([row],date,archive,Date.parse(deadlineAt)-1)[0];assert.equal(early.status,'upcoming');assert.equal(early.actual,null);assert.equal(early.payout,null);
 const missing=rows([row],date,{...archive,exclusions:{'1:1':{...ex,payouts:[],displayPodium:null}}},now)[0];assert.equal(missing.status,'excluded');assert.equal(missing.actual,null);assert.equal(missing.payout,null);
 const conflict=rows([row],date,{...archive,exclusions:{'1:1':{...ex,payouts:[{combination:'2-1-3',yen:1230}]}}},now)[0];assert.equal(conflict.payout,null);
 console.log('Excluded G2: official podium and payout visible, prediction retained, no hit and no predeadline result leak.');
}


// One venue-rates request per selected date; all 24 venues share that response.
{
 const a=src.indexOf('async function loadMemberVenueRates(){'),b=src.indexOf("\ndocument.getElementById('memberVenueRefresh')",a);
 assert.ok(a>=0&&b>a);
 const calls=[],renders=[];
 const ctx={AbortController,AbortSignal,URLSearchParams,stopped:false,authorized:true,
  venue:{value:'1'},day:{value:'2026-12-14'},memberVenueController:null,memberVenueGeneration:0,memberVenueRequestedDate:null,memberVenueData:null,
  renderMemberVenueRates:()=>renders.push(ctx.memberVenueData),memberAccessResponse:()=>false,
  document:{getElementById:()=>({append(){}}),createTextNode:x=>x},
  fetch:(url,{signal})=>new Promise((resolve,reject)=>calls.push({url,signal,resolve,reject}))};
 const load=vm.runInNewContext(src.slice(a,b)+'\nloadMemberVenueRates;',ctx);
 const first=load();assert.equal(calls.length,1);
 await load();ctx.venue.value='23';await load();assert.equal(calls.length,1);
 ctx.day.value='2026-12-13';const second=load();assert.equal(calls.length,2);assert.equal(calls[0].signal.aborted,true);
 const fresh={date:'20261213',status:'ok'};calls[1].resolve({ok:true,status:200,json:async()=>fresh});await second;
 calls[0].resolve({ok:true,status:200,json:async()=>({date:'20261214',status:'ok'})});await first;
 assert.equal(ctx.memberVenueData,fresh);assert.equal(ctx.memberVenueController,null);
 const third=load();assert.equal(calls.length,3);calls[2].reject(Error('network'));await third;
 assert.equal(ctx.memberVenueRequestedDate,null);assert.equal(ctx.memberVenueData.status,'unavailable');
 const retry=load();assert.equal(calls.length,4);calls[3].resolve({ok:true,status:200,json:async()=>fresh});await retry;
 assert.equal(ctx.memberVenueData,fresh);
 const pending=load();assert.equal(calls.length,5);ctx.venue.value='';await load();
 assert.equal(calls[4].signal.aborted,true);calls[4].resolve({ok:true,status:200,json:async()=>fresh});await pending;
 assert.equal(ctx.memberVenueData,null);
 console.log('Member venue rate requests: same-date coalescing, date isolation, failure retry and cancellation passed.');
}


// Retired blank UI must not reappear; preserve live controls and comparison regions.
{
 assert.ok(!src.includes('id="familyPredictionPanel"'));
 assert.ok(!src.includes('id="familyPredictionOutput"'));
 assert.ok(!src.includes('data-panel="historyPanel"'));
 assert.ok(src.includes('data-panel="makulaboPanel"')&&src.includes('id="makulaboPanel"'));
 for(const id of ['predictSelected','runScenarioPrediction','axisG2ComparisonOutput','memberG2Methods','loadInventory','loadMorningRecovery']){
  assert.ok(src.includes('id="'+id+'"'),'Required existing control or region missing: '+id);
 }
 assert.match(src, /id="axisG2ComparisonOutput"[^>]*aria-label="統合着順予想"/);
 assert.match(src, /id="memberG2Methods"[^>]*aria-label="統合着順予想"/);
 assert.ok(!src.includes("document.getElementById('memberG2Comparison').scrollIntoView()"));
 assert.ok(!src.includes("document.getElementById('memberScenario').scrollIntoView()"));
 assert.ok(src.includes("document.getElementById('venue').scrollIntoView()"));
 assert.ok(src.includes("document.getElementById('morningMember').scrollIntoView()"));
 assert.ok(!src.includes("document.getElementById('memberComparisons').scrollIntoView()"));
 assert.ok(!src.includes('進入・チルト・風・波・直近50走データは予想点数に未反映です。'));
 assert.ok(!src.includes('id="predictTwelveMethods"'));
 assert.ok(!src.includes('twelvePredictionController'));
 assert.ok(!src.includes('id="twelveMethodOutput"'));
 for(const id of ['predictCompact','combinedCompact','localBasePrediction','localCombinedPrediction'])assert.ok(!src.includes(id),'Hidden retired prediction output still present: '+id);
 assert.ok(!src.includes('four-prediction-final:v4:'));
 assert.ok(!src.includes('yellowHistoricalPointDisplay'));
 console.log('Obsolete blank panel and orphan tab removed; active comparison and history controls retained.');
}

 // Copy only the validated, separate lists. No combined or result-only substitutions.
{
 const a=src.indexOf('function axisCopyOrderText('),b=src.indexOf('function axisSharedMorningRaceButton(',a);
 const node=()=>({children:[],style:{},textContent:'',append(...xs){this.children.push(...xs);}});
 const copied=[],ctx={document:{createElement:node},navigator:{clipboard:{writeText:async x=>copied.push(x)}}};
 const {order,controls,bulk,parse}=vm.runInNewContext(src.slice(a,b)+'\n'+src.split('\n').find(l=>l.startsWith('function axisSharedMorningDeadline('))+'\n({order:axisCopyOrderText,controls:axisCopyControls,bulk:axisCopyMorningGroups,parse:axisCopyTextLists});',ctx);
 assert.equal(order([[1,2,3],[2,4,5]]),'1-2-3\n2-4-5');
 assert.equal(order([[1,1,2]]),'');assert.equal(order([]),'');
 const host=node();controls(host,[['本命',[[1,2,3]]],['穴',[[4,5,6]]],['未保存',null]]);
 assert.equal(host.children[0].children.length,2);
 await host.children[0].children[0].onclick();await host.children[0].children[1].onclick();
 assert.deepEqual(copied,['1-2-3','4-5-6']);
 const section=node();bulk(section,[{venue:1,race:2,main:[[1,2,3]],upset:[[4,5,6]]},{venue:2,race:3,main:[[2,1,3]]}],['桐生','戸田'],[['本命',p=>p.main],['穴',p=>p.upset]]);
 await section.children[0].children[0].onclick();await section.children[0].children[1].onclick();
 assert.equal(copied[2],'桐生 2R 締切 未確認\n1-2-3\n\n戸田 3R 締切 未確認\n2-1-3');assert.equal(copied[3],'桐生 2R 締切 未確認\n4-5-6');
 const groups=parse('【本命2点】\n1-2-3\n2-1-3\n【穴1点】\n4-5-6\n公式着順：1-2-3');
 assert.equal(groups.length,2);assert.equal(order(groups[0][1]),'1-2-3\n2-1-3');assert.equal(order(groups[1][1]),'4-5-6');
 assert.equal(parse('【本命2点】\n1-2-3\n公式着順：1-2-3').length,0);
 console.log('Prediction copy: separate validated lists, batch race labels, missing data, legacy text parsing passed.');
}

// Exercise the full Worker with a fake clock and in-memory storage in the normal validation job.
await import('./test-axis6-focused-orders.mjs');

 // New 05:00 cohort, historical 08:00 and 09:15 cutoff remain distinct.
 {
 const from=src.indexOf('function axisMorningCaptureWindow('),to=src.indexOf('function validSavedMorningRecord(',from);
 const freezeFrom=src.indexOf('function axisG2MorningFreezeWindow('),freezeTo=src.indexOf('function axisHybridPreviewEnabled(',freezeFrom);
 const {capture,freeze}=vm.runInNewContext(src.slice(from,to)+src.slice(freezeFrom,freezeTo)+';({capture:axisMorningCaptureWindow,freeze:axisG2MorningFreezeWindow})');
 const at=(day,time)=>Date.parse(day+'T'+time+':00+09:00');
 for(const h of ['05:00','06:00','07:59','08:59']){assert.ok(capture('20261229',at('2026-12-29',h)));assert.ok(freeze('20261229',at('2026-12-29',h)));}
 assert.equal(capture('20261229',at('2026-12-29','04:59')),false);
 assert.equal(capture('20261228',at('2026-12-28','05:00')),false);
 assert.equal(capture('20261229',at('2026-12-29','09:00')),false);
 assert.equal(freeze('20261229',at('2026-12-29','09:14')),true);
 assert.equal(freeze('20261229',at('2026-12-29','09:15')),false);
 assert.equal(capture('20261229',at('2026-12-28','05:00')),false);
 const seen=[],health=new Map(),runEarly=vm.runInNewContext('({'+schedulerSource+'}).scheduled',{
   PAYOUT_REVISION_DATE,
   axisFreezeNextMorning:async()=>{throw Error('unexpected intraday revision in early historical scheduler fixture');},
   jstDateFromUtc:d=>new Date(d.getTime()+32400000).toISOString().slice(0,10).replace(/-/g,''),
   runScheduledMorning:async()=>{seen.push('morning');return {status:'partial'};},
   runScheduledBeforeArchive:async()=>{seen.push('before');return {status:'partial'};},
   runScheduledResultArchive:async()=>{seen.push('result');return {status:'finished'};},
   validSavedMorningRecord:()=>true,
   ...vm.runInNewContext(src.slice(src.indexOf('function axisMorningPruneEnabled('),src.indexOf('function axisNextMorningApi('))+'\n({axisMorningPruneEnabled,axisMorningPruneViewEnabled,axisNextMorningEnabled})',{NEXT_MORNING_START:'20270101'}),
   runIchigekiDaily:async()=>{seen.push('ichigeki');return {status:'waiting_for_complete_collection'};},
   console:{log(){},error(){},warn(){}}
 });
 const triggerEarly=async(iso,preview)=>{seen.length=0;let pending;await runEarly({scheduledTime:Date.parse(iso)}, {AXIS_DEPLOYMENT_MODE:preview?'preview':'public',MORNING_KV:{put:async(k,v)=>health.set(k,JSON.parse(v))}}, {waitUntil(p){pending=p;}});await pending;return seen.slice();};
 assert.deepEqual(await triggerEarly('2026-12-28T19:55:00Z',true),['result']);
 assert.deepEqual(await triggerEarly('2026-12-28T20:00:00Z',true),['morning','ichigeki']);
 assert.equal(health.get('scheduler-health:v1:morning:20261229').beforeArchive.status,'deferred_until_08');
 assert.deepEqual(await triggerEarly('2026-12-28T22:55:00Z',true),['morning','ichigeki']);
 assert.deepEqual(await triggerEarly('2026-12-28T23:00:00Z',true),['morning','before','ichigeki']);
 assert.deepEqual(await triggerEarly('2026-12-28T20:00:00Z',false),['result']);
 console.log('AXIS6 05:00 scheduler and historical time boundaries passed.');
 }

// Exercise the new date-scoped revision alongside the existing minute and settlement routes.
{
 const start=src.indexOf('function axisMorningPruneEnabled('),end=src.indexOf('function axisNextMorningApi(',start);
 assert.ok(start>=0&&end>start);
 const flags=vm.runInNewContext(src.slice(start,end)+'\n({axisMorningPruneEnabled,axisNextMorningEnabled})',{NEXT_MORNING_START:'20270101'});
 const beforeStart=src.indexOf('function axisBatchBeforeEnabled('),beforeEnd=src.indexOf('\n',beforeStart);
 const batchEnabled=vm.runInNewContext(src.slice(beforeStart,beforeEnd)+';axisBatchBeforeEnabled');
 const seen=[],warnings=[],health=new Map();let failRevision=false;
 const record=name=>async()=>{seen.push(name);return {status:'finished'};};
 const scheduled=vm.runInNewContext('({'+schedulerSource+'}).scheduled',{
  PAYOUT_REVISION_DATE,AXIS_PAYOUT_TRIAL_START:payoutTrialStart,...flags,axisBatchBeforeEnabled:batchEnabled,
  axisFreezeNextMorning:async(env,date)=>{seen.push('revision:'+date);if(failRevision)throw Error('fixture revision failure');return {status:'saved'};},
  axisG2MorningFreezeWindow:()=>false,
  jstDateFromUtc:d=>new Date(d.getTime()+32400000).toISOString().slice(0,10).replace(/-/g,''),
  runScheduledMorning:record('morning'),runScheduledBeforeArchive:record('before'),runScheduledResultArchive:record('result'),
  runScheduledMorningRecovery:record('recovery'),runScheduledBatchBeforeMinute:record('minute'),
  console:{log(){},error(){},warn(...args){warnings.push(args[0]);}}
 });
 const run=async(iso,mode='preview',shadow='1',publicOnly='0')=>{
  seen.length=warnings.length=0;const pending=[];
  await scheduled({scheduledTime:Date.parse(iso)},{AXIS_DEPLOYMENT_MODE:mode,AXIS_NEXT_MORNING_SHADOW:shadow,AXIS_PUBLIC_HOST_ONLY:publicOnly,MORNING_KV:{async put(k,v){health.set(k,JSON.parse(v));}}},{waitUntil(p){pending.push(p);}});
  await Promise.all(pending);return seen.slice();
 };
 assert.deepEqual(await run('2027-01-02T01:00:00Z'),['revision:'+PAYOUT_REVISION_DATE,'before','result','recovery']);
 assert.deepEqual(await run('2027-01-02T01:01:00Z'),['minute','result']);
 assert.deepEqual(await run('2027-01-02T01:05:00Z','public'),['before','result']);
 assert.deepEqual(await run('2027-01-02T01:05:00Z','preview','0'),['before','result']);
 assert.deepEqual(await run('2027-01-02T01:05:00Z','preview','1','1'),['before','result']);
 assert.deepEqual(await run('2027-01-03T01:05:00Z'),['before','result']);
 failRevision=true;
 assert.deepEqual(await run('2027-01-02T01:05:00Z'),['revision:'+PAYOUT_REVISION_DATE,'before','result']);
 assert.ok(warnings.includes('payout_revision_failed'));
 assert.equal(health.get('scheduler-health:v1:before:20270102').status,'finished');
 console.log('AXIS6 intraday revision: date, admin-only flags, minute routing and independent result recovery PASS');
}

// Regression: real DOM movement semantics, not just mocked append semantics.
{
const start=src.indexOf('function axisSharedG2Cards('), end=src.indexOf('\n}',start)+2;
assert.ok(start>=0&&end>start);
const SOURCE=src.slice(start,end);
function node(tag='div'){return {tag,style:{},dataset:{},children:[],textContent:'',open:false,parentNode:null,append(...xs){for(const x of xs){if(x.parentNode){x.parentNode.children=x.parentNode.children.filter(y=>y!==x)}x.parentNode=this;this.children.push(x)}}};}
const read=n=>[n.textContent,...n.children.map(read)].join(' ');
const cards=vm.runInNewContext(SOURCE+'\naxisSharedG2Cards;', {document:{createElement:node},axisApplyG2VenueComparison(){},axisCopyControls(){},axisSharedMorningDeadline(){return '保存時刻'},axisSharedMorningPayout(){return '未確定'},axisCompactBatchTickets(x){return String(x)}});
const orders=[2,3,4,5,6].flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10);
const base={date:'20261229',venue:1,race:2,newResearch:{individual:{order:orders[0],orders,predictedOrder:[1,2,3,4,5,6]}}};
let host=node();cards(host,base);
assert.ok(host.children.some(x=>x.tag==='article'&&read(x).includes('個別・基礎（現在の表示）')),'unselected valid individual forecast must remain visible');
assert.ok(!read(host).includes('厳選・選定の保存予想なし'));
const mixed={version:'axis6_mixed_selection_shadow_v1',policy:'axis6_fit_threshold_v4',category:'main',savedAt:'2026-12-28T20:00:00Z',morning:{venue:1,race:2,orders}};
host=node();cards(host,{...base,batchAssignment:{version:'axis_individual_batch_read_v1',date:base.date,venue:1,race:2,groups:[],mixedSelections:[mixed]}});
assert.ok(host.children.some(x=>x.tag==='div'&&read(x).includes('AXIS6 適合度厳選・本命')));
assert.ok(!read(host).includes('個別・基礎（現在の表示）'),'current integrated scheme omits retired comparison');
host=node();cards(host,{...base,manualApplied:true,newResearch:{manual:{...base.newResearch.individual,manual:true}},batchAssignment:{version:'axis_individual_batch_read_v1',date:base.date,venue:1,race:2,groups:[],mixedSelections:[mixed]}});
assert.ok(read(host).includes('手動進入・S/D（現在の表示）'),'current manual recalculation must remain visible beside the immutable morning ticket');
host=node();cards(host,{...base,newResearch:{},g2Comparison:{order:orders[0],main:orders,upset:orders.map(t=>[t[1],t[0],t[2]])}});
assert.ok(host.children.some(x=>x.tag==='article'&&read(x).includes('個別参考予想（統合未取得・G2比較）')));
host=node();cards(host,{...base,newResearch:{}});
assert.ok(read(host).includes('厳選・選定の保存予想なし'));
console.log('individual display: unselected, unified saved without retired comparison, G2 fallback and unavailable PASS');
}

await import('./test-axis6-continuous-fit.mjs');

await import('./test-axis6-batch-before-store.mjs');

// Current authenticated compact view keeps the exact active snapshots and skips retired work.
// Fixtures are synthetic and exercise control flow only; they are not prediction performance evidence.
{
 const a=src.indexOf('async function axisCurrentMixedCompactView('),b=src.indexOf('\n}',a)+2;
 assert.ok(a>=0&&b>a);
 const calls=[],date='20261229',state={date,records:[{venue:1,race:2}],venues:[1]},archive={date},completion={verifiedRecords:1,complete:false};
 const mixed={policy:'axis6_fit_threshold_v4',groups:{main:[],hole:[],rough:[]},comparisonGroups:{hole:[],rough:[]}},ichigeki={rows:[]},batch={groups:{main:{summary:{},rows:[]}}};
 let valid=true;
 const fast=vm.runInNewContext(src.slice(a,b)+'\naxisCurrentMixedCompactView;',{
  ...vm.runInNewContext(src.slice(src.indexOf('function axisMorningPruneEnabled('),src.indexOf('function axisNextMorningApi('))+'\n({axisMorningPruneEnabled,axisMorningPruneViewEnabled,axisNextMorningEnabled})',{NEXT_MORNING_START:'20270101'}),
  axisMixedResultView:async(env,d,r,now,refs,rows)=>{calls.push('mixed');assert.equal(rows,state.records);assert.equal(r,archive);assert.equal(refs,false);return valid?mixed:null;},
  readIchigekiSnapshot:async()=>{calls.push('ichigeki');return ichigeki;},settleIchigekiSnapshot:x=>x,
  axisBatchBeforeEnabled:()=>true,axisBatchBeforeResultView:async(env,d,view,r)=>{calls.push('before');assert.equal(view.mixedSelection,mixed);assert.equal(view.ichigekiDaily,ichigeki);assert.equal(r,archive);return batch;},
  axisHybridPreviewEnabled:()=>true,jstDateFromUtc:d=>new Date(d.getTime()+32400000).toISOString().slice(0,10).replaceAll('-','')
 });
 const env={AXIS_MEMBER_DATA_APPROVED:'1',AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:{}};
 const view=await fast(env,state,date,archive,completion,1);
 assert.equal(view.mixedSelection,mixed);assert.equal(view.ichigekiDaily,ichigeki);assert.equal(view.batchBefore,batch);assert.equal(view.earlyCollection.verified,1);
 assert.deepEqual(calls,['mixed','ichigeki','before']);
 // Same-day presentation receives the official live deadline without mutating the frozen projection.
 const originalDeadline='2026-12-29T03:00:00Z',revisedDeadline='2026-12-29T03:30:00Z';
 mixed.groups.main.push({venue:1,race:2,deadlineAt:originalDeadline});
 env.MORNING_KV.get=async k=>k==='before-archive:v1:'+date?JSON.stringify({date,deadlines:{'1:2':{date,venue:1,race:2,deadlineAt:revisedDeadline}}}):null;
 const live=await fast(env,state,date,archive,completion,Date.parse('2026-12-29T02:30:00Z'));
 assert.equal(live.mixedSelection.groups.main[0].deadlineAt,revisedDeadline);
 assert.equal(live.mixedSelection.groups.main[0].originalDeadlineAt,originalDeadline);
 assert.equal(mixed.groups.main[0].deadlineAt,originalDeadline);
 calls.length=0;valid=false;assert.equal(await fast(env,state,date,archive,completion,1),null);assert.deepEqual(calls,['mixed']);
 calls.length=0;assert.equal(await fast({...env,AXIS_MEMBER_DATA_APPROVED:'0'},state,date,archive,completion,1),null);assert.equal(calls.length,0);
 console.log('AXIS6 fast current compact view: active data, before, collection, missing snapshot and approval gates PASS');
}

// A valid, matching mixed race must not invoke the legacy whole-day selection.
{
 const start=src.indexOf('async function axisIndividualBatchRead('),end=src.indexOf('\n}',start)+2;
 const date='20261228',row={date,venue:1,race:2,capturedAt:'2026-12-28T00:00:00Z',deadlineAt:'2026-12-28T01:00:00Z'},orders=[2,3,4,5,6].flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10);
 let legacyCalls=0;
 const mixed={version:'axis6_mixed_selection_shadow_v1',policy:'axis6_legacy_main_hole_new_rough_independent_v2',savedAt:row.capturedAt,groups:{main:[{...row,orders}],hole:[],rough:[]}};
 const run=vm.runInNewContext(src.slice(start,end)+'\naxisIndividualBatchRead;',{
  validSavedMorningRecord:()=>true,axisMixedResultView:async()=>mixed,axisG2MorningRows:()=>{legacyCalls++;throw Error('retired cohort must not be calculated')},console:{warn(){}}
 });
 const env={MORNING_KV:{get(){throw Error('retired read')}}};
 const result=await run(env,date,1,2,{date,records:[row]},{date});
 assert.equal(legacyCalls,0);assert.equal(JSON.stringify(result.mixedSelections[0].morning.orders),JSON.stringify(orders));assert.equal(result.groups.length,0);
 console.log('AXIS6 current individual shortcut: exact saved tickets, zero retired cohort calls PASS');
}


// A saved, valid four/six-point snapshot must survive only insignificant runtime
// rounding drift. Source identity, thresholds and exact orders still fail closed.
{
 const start=src.indexOf('async function axisFavorite46View('),end=src.indexOf('\n// Called immediately after successful morning persistence',start);
 assert.ok(start>=0&&end>start);
 const date='20270101',selectionAt='2026-12-31T20:35:13.731Z',savedAt='2026-12-31T20:35:13.834Z',deadlineAt='2027-01-01T03:00:00Z',now=Date.parse('2027-01-01T04:00:00Z');
 const rows=[{venue:23,race:8,capturedAt:'2026-12-31T20:30:00Z',deadlineAt},{venue:15,race:10,capturedAt:'2026-12-31T20:31:00Z',deadlineAt}];
 const orders=[2,3,4,5,6].flatMap(b=>[2,3,4,5,6].filter(c=>c!==b).map(c=>[1,b,c])).slice(0,10);
 const expected={23:{fit4:0.6229735724184883,mass6:0.44,orders},15:{fit4:0.62,mass6:0.45268589760553274,orders}};
 const version='axis6_favorite_4_6_frozen_v1',thresholds={four:.608,six:.43};
 const fixture={version,date,selectionAt,savedAt,eligible:2,groups:{four:[{...rows[0],score:0.6229735724184882,orders:orders.slice(0,4)}],six:[{...rows[1],score:0.4526858976055328,orders:orders.slice(0,6)}]}};
 let snapshot=structuredClone(fixture);
 const run=vm.runInNewContext(src.slice(start,end)+'\naxisFavorite46View;',{
  axisFavorite46Enabled:()=>true,axisFavorite46Key:d=>'axis6-favorite46:v1:'+d,axisFavorite46Window:()=>true,axisFavorite46Verified:()=>true,
  FAVORITE46_VERSION:version,FAVORITE46_THRESHOLDS:thresholds,favorite46FromRecord:r=>expected[r.venue],
  axisNewResearchSettlement:()=>({status:'pending',actual:null,payout:null})
 });
 const env={MORNING_KV:{async get(){return JSON.stringify(snapshot)},async put(){throw Error('read path must never write')}}},state={date,records:rows};
 const view=()=>run(env,state,date,null,now);
 const restored=await view();assert.equal(restored.status,'saved');assert.equal(restored.groups.four.length,1);assert.equal(restored.groups.six.length,1);
 assert.equal(JSON.stringify(restored.groups.four[0].orders),JSON.stringify(fixture.groups.four[0].orders));
 assert.equal(restored.groups.four[0].score,fixture.groups.four[0].score);assert.equal(restored.savedAt,savedAt);
 for(const bad of [expected[23].fit4+1e-8,0.60,null,'0.6229735724184883']){
  snapshot=structuredClone(fixture);snapshot.groups.four[0].score=bad;assert.equal((await view()).status,'unverified');
 }
 snapshot=structuredClone(fixture);snapshot.groups.four[0].orders[0]=[6,2,1];assert.equal((await view()).status,'unverified');
 snapshot=structuredClone(fixture);snapshot.groups.six[0].deadlineAt='2027-01-01T03:01:00Z';assert.equal((await view()).status,'unverified');
 snapshot=structuredClone(fixture);expected[23].fit4=.608; snapshot.groups.four[0].score=.608-1e-13;assert.equal((await view()).status,'unverified');
 console.log('AXIS6 favorite46: machine precision drift accepted; malformed scores, below-threshold, changed tickets and deadlines rejected PASS');
}
