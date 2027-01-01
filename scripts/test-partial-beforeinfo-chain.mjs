import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync('worker.js','utf8');
const settlementStart=source.indexOf('export function axisOfficialSettlement(');
const settlementEnd=source.indexOf('\nexport default workerHandler;',settlementStart);
assert.ok(settlementStart>=0&&settlementEnd>settlementStart);
const parseSettlement=new Function(source.slice(settlementStart,settlementEnd).replace('export function','function')+';return axisOfficialSettlement;')();
const fixture=(combo,amount,refund)=>'<table><tr><th>3連単</th><td>'+combo+'</td><td>'+amount+'</td></tr><tr><th>返還艇</th><td>'+refund+'</td></tr></table>';
assert.deepEqual(parseSettlement(fixture('1-2-3','2,480円','なし')),{payouts:[{combination:'1-2-3',yen:2480}],refundStatus:'none'});
assert.deepEqual(parseSettlement(fixture('<span>1</span><span>2</span><span>3</span>','¥ 2,480','6')),{payouts:[{combination:'1-2-3',yen:2480}],refundStatus:'yes'});
assert.deepEqual(parseSettlement(fixture('1-1-3','2,480円','未確認')),{payouts:[],refundStatus:'unknown'});
assert.deepEqual(parseSettlement('<table><tr><th>3連単</th><td>1-2-3</td><td>未確定</td></tr></table>'),{payouts:[],refundStatus:'unknown'});
assert.deepEqual(parseSettlement(fixture('1-2-3','2,480円','なし')+fixture('1-3-2','3,000円','なし')).payouts,[]);
console.log('AXIS_SETTLEMENT_FIXTURES passed');
const extract=(name,end)=>{const i=source.indexOf('function '+name+'(');assert(i>=0);const j=source.indexOf(end,i);assert(j>i);return source.slice(i,j)};
const code='async '+extract('sendYellowEvidence','\nfunction yellowScoresValid')+extract('mergeBeforeinfoExhibition','// Short-lived per-isolate')+extract('extractOfficialExhibition','\nfunction extractOfficialBoatStats')+extract('applyVerifiedExhibitionAdjustment','\nfunction rankTrifectaCandidates')+extract('rankTrifectaCandidates','\nfunction parseOfficialFinishOrder');
const f=new Function('const verifiedBeforeinfoCache=new Map();const beforeinfoCacheKey=(...a)=>a.join(":");'+code+';return {extractOfficialExhibition,mergeBeforeinfoExhibition,writeSharedVerifiedBeforeinfo,readSharedVerifiedBeforeinfo,applyVerifiedExhibitionAdjustment,applyVerifiedStartAdjustment,rankServerYellowTrifectaCandidates,rankTrifectaCandidates}')();
const kv=new Map(),env={MORNING_KV:{get:async k=>kv.get(k),put:async(k,v)=>kv.set(k,v)}};
const key=['20261129',3,1];
const scores=Array.from({length:6},(_,i)=>({boat:i+1,score:30+i}));
const html=boats=>'<table>展示タイム チルト'+scores.map(x=>'<tr>'+[x.boat,'','選手'+x.boat,'',boats.includes(x.boat)?(6.6+x.boat*.05).toFixed(2):'','0'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
const first=f.extractOfficialExhibition(html([1,2,3,4,5]));
await f.writeSharedVerifiedBeforeinfo(env,...key,first,null);
const cached=await f.readSharedVerifiedBeforeinfo(env,...key);
assert.equal(cached.exhibition.rows.filter(x=>x.exhibitionTime!==null).length,5);
const merged=f.mergeBeforeinfoExhibition(cached.exhibition,f.extractOfficialExhibition(html([6])));
assert.equal(merged.verified,true);
await f.writeSharedVerifiedBeforeinfo(env,...key,merged,null);
const saved=await f.readSharedVerifiedBeforeinfo(env,...key);
assert.equal(saved.exhibition.verified,true);
for(const base of [scores,scores.map(x=>({...x,score:40-x.boat}))]){
 const partial=f.applyVerifiedExhibitionAdjustment(base,first);
 assert.equal(partial.applied,true);assert.equal(partial.rankedScores[5].score,base[5].score);
 const ex=f.applyVerifiedExhibitionAdjustment(base,saved.exhibition);
 const st=f.applyVerifiedStartAdjustment(ex.rankedScores,null,scores.map(x=>({boat:x.boat,averageST:.1+x.boat*.01})));
 const picks=f.rankTrifectaCandidates(st.rankedScores);
 assert.equal(st.applied,true);assert.equal(picks.ready,true);assert.equal(picks.firstPlaceBonus,18);assert.equal(new Set([...picks.main,...picks.upset].map(x=>x.join('-'))).size,12);
}
assert.equal(await f.readSharedVerifiedBeforeinfo(env,'20261129',3,2),null);
console.log('Partial HTML -> KV -> merge -> exhibition/ST -> 12 unique picks: passed (synthetic fixtures)');

const archiveMerge=new Function('mergeBeforeinfoExhibition',extract('mergeArchivedPartialBeforeinfo','// Research-only time-stamped pre-deadline observations')+';return mergeArchivedPartialBeforeinfo;')(f.mergeBeforeinfoExhibition);
const end=Date.parse('2026-12-03T12:00:00+09:00'),stamp=x=>new Date(x).toISOString();
const obs=(ex,t=end-600000,d=end)=>({exhibition:ex,capturedAt:stamp(t),deadlineAt:stamp(d),source:'fixture'});
const a1=archiveMerge({},obs(first));
assert.equal(a1.exhibition.data.partialVerified,true);
assert.equal(a1.exhibition.data.verified,false);
assert.equal(a1.exhibition.data.rows.filter(x=>x.exhibitionTime!==null).length,5);
const a2=archiveMerge(a1,obs(f.extractOfficialExhibition(html([6])),end-300000));
assert.equal(a2.exhibition.data.verified,true);
assert.equal(a2.exhibition.data.rows.filter(x=>x.exhibitionTime!==null).length,6);
assert.deepEqual(archiveMerge(a2,obs(first,end-700000)),a2);
assert.deepEqual(archiveMerge(a1,obs(merged,end)),a1);
assert.deepEqual(archiveMerge(a1,obs(merged,end-900001)),a1);
const changed=archiveMerge(a1,obs(f.extractOfficialExhibition(html([6])),end-300000,end+60000));
assert.equal(changed.exhibition.data.verified,false);
assert.equal(changed.exhibition.data.rows.filter(x=>x.exhibitionTime!==null).length,1);
console.log('SCHEDULED_PARTIAL_EXHIBITION_MERGE passed');

{
 const date='20261203',now=Date.parse('2026-12-03T10:00:00+09:00');
 const schedule='<table><tr>'+['レース',...Array.from({length:12},(_,i)=>(i+1)+'R')].map(v=>'<th>'+v+'</th>').join('')+'</tr><tr>'+['締切予定時刻',...Array.from({length:12},(_,i)=>String(10+Math.floor(i/2))+':'+(i%2?'45':'15'))].map(v=>'<td>'+v+'</td>').join('')+'</tr></table>';
 const code=extract('discoverVenueDeadlines','// Research-only time-stamped pre-deadline observations')+extract('extractOfficialRaceDeadline','\nfunction buildMorningRaceInputs');
 const make=verified=>new Function('extractOfficialBoatRows',code+';return discoverVenueDeadlines;')(()=>({verified}));
 const seed=make(true),known=new Map([['2:2',{deadlineAt:'existing'}]]);
 const result=seed(schedule,date,2,known,now);
 assert.equal(result.length,11);
 assert.equal(result[0].deadlineAt,'2026-12-03T01:15:00.000Z');
 assert.ok(result.every(x=>x.date===date&&x.venue===2&&x.race!==2));
 assert.equal(known.size,1);
 assert.equal(seed(schedule,date,2,new Map(),now+3600000).length,10);
 assert.equal(make(false)(schedule,date,2,new Map(),now).length,0);
 assert.equal(seed(schedule.replace('10:45','10:15'),date,2,new Map(),now).length,0);
 assert.equal(seed(schedule,date,25,new Map(),now).length,0);
 assert.equal(seed(schedule,date,2,new Map(),now+8*3600000).length,0);
 console.log('VERIFIED_VENUE_DEADLINE_SEED passed');
}

{
 const summarize=new Function('validSavedMorningRecord',extract('summarizeMorningCollectionGaps','async function persistMorningState')+';return summarizeMorningCollectionGaps;')((row,date)=>row.date===date&&row.valid===true);
 const date='20261203',state={venues:[2,2,25],records:[{date,venue:2,race:1,valid:true},{date,venue:2,race:1,valid:true},{date,venue:2,race:2,valid:true,collectionPhase:'outside_morning_window'}],attempts:{2:3},collectionFailures:{'2:2':{reason:'official_http_429'},'2:3':{reason:'deadline_unverified'},'2:4':{reason:'race_fetch_or_build_failed:secret fixture'},'2:5':{reason:'private text'}}};
 const summary=summarize(state,date);
 assert.equal(summary.expectedSlots,12);
 assert.equal(summary.verifiedSlots,1);
 assert.equal(summary.missing.length,11);
 assert.deepEqual(summary.counts,{official_http_429:1,deadline_unverified:1,race_fetch_or_build_failed:1,other_recorded_failure:1,no_failure_detail:7});
 assert.ok(summary.missing.every(x=>x.attempts===3));
 assert.ok(!JSON.stringify(summary).includes('secret fixture'));
 assert.ok(!JSON.stringify(summary).includes('private text'));
 console.log('MORNING_COLLECTION_GAP_DIAGNOSTICS passed');
}

{
 const cooldown=new Function(extract('morningAccessCooldown','async function runScheduledMorning(env')+';return morningAccessCooldown;')();
 const now=Date.parse('2026-12-03T00:00:00Z');
 assert.equal(cooldown({reason:'official_http_403'},now).until,'2026-12-03T00:30:00.000Z');
 assert.equal(cooldown({reason:'official_http_429'},now).until,'2026-12-03T00:15:00.000Z');
 assert.equal(cooldown({reason:'official_http_429',retryAfter:'1200'},now).until,'2026-12-03T00:20:00.000Z');
 assert.equal(cooldown({reason:'official_http_429',retryAfter:'Thu, 03 Dec 2026 00:25:00 GMT'},now).until,'2026-12-03T00:25:00.000Z');
 assert.equal(cooldown({reason:'official_http_429',retryAfter:'bad'},now).until,'2026-12-03T00:15:00.000Z');
 assert.equal(cooldown({reason:'official_timeout'},now),null);
 assert.equal(cooldown({reason:'official_http_500'},now),null);
 assert.equal(cooldown(null,now),null);
 console.log('MORNING_UPSTREAM_COOLDOWN passed');
}




{
 const classify=new Function(extract('classifyAutomaticYellowSave','// Research-only time-stamped pre-deadline observations')+';return classifyAutomaticYellowSave;')();
 const date='20261203',venue=1,race=1;
 const stamp='2026-12-03T02:00:00Z',deadline='2026-12-03T02:10:00Z';
 const snapshot=mode=>({date,venue,race,mode,savedAt:stamp,morningCapturedAt:'2026-12-03T00:00:00Z',deadlineAt:deadline,picks:{main:Array(10).fill([1,2,3]),upset:Array(4).fill([4,5,6])},beforeComplete:true,recent:true,recentCount:6});
 const data={date,venue,race,yellowSaveStatuses:['saved','saved'],yellowSnapshots:[snapshot(0),snapshot(1)]};
 const check=(expected,ok,d)=>assert.equal(classify(ok,d,date,venue,race),expected);
 check('complete',true,data);
 check('saved_partial',true,{...data,yellowSnapshots:[snapshot(0),{...snapshot(1),recentCount:5}]});
 check('failed',false,data);
 check('failed',true,{...data,yellowSaveStatuses:['save_failed','saved']});
 check('incomplete',true,{...data,yellowSaveStatuses:['saved','not_saved']});
 check('failed',true,{...data,race:2});
 check('failed',true,{...data,yellowSnapshots:[snapshot(0),null]});
 check('failed',true,{...data,yellowSnapshots:[snapshot(0),{...snapshot(1),savedAt:deadline}]});
 check('failed',true,{...data,yellowSaveStatuses:['unknown','saved']});
 console.log('AUTOMATIC_YELLOW_SAVE_OUTCOME passed');
}


{
 const funcs=new Function(extract('beforeArchiveFingerprint','// Research-only time-stamped pre-deadline observations')+';return {beforeArchiveFingerprint,persistBeforeArchiveIfChanged};')();
 const {beforeArchiveFingerprint:fingerprint,persistBeforeArchiveIfChanged:persist}=funcs;
 const state={date:'20261203',version:1,records:{},attempts:{},updatedAt:'2026-12-03T00:00:00Z',lastScan:{at:'2026-12-03T00:00:00Z',eligibleCount:0}};
 const previous=fingerprint(state),writes=[];
 const kv={put:async(...args)=>writes.push(args)};
 state.lastScan.at='2026-12-03T00:05:00Z';
 assert.equal(await persist(kv,'archive',state,previous),false);
 assert.equal(writes.length,0);
 assert.equal(state.updatedAt,'2026-12-03T00:00:00Z');
 state.lastScan.eligibleCount=1;
 assert.equal(await persist(kv,'archive',state,previous),true);
 assert.equal(writes.length,1);
 const beforeRecord=fingerprint(state);
 state.records['1:1']={verified:true};
 assert.equal(await persist(kv,'archive',state,beforeRecord),true);
 assert.equal(writes.length,2);
 assert.deepEqual(JSON.parse(writes[1][1]).records,state.records);
 const beforeFailure=fingerprint(state);
 state.attempts['1:2']=1;
 await assert.rejects(persist({put:async()=>{throw Error('quota fixture')}},'archive',state,beforeFailure),/quota fixture/);
 console.log('BEFORE_ARCHIVE_UNCHANGED_KV_WRITE_SKIP passed');
}



 // Actual yellow scoring and formation functions; no production requests or writes.
const scoringCode=extract('validBeforeinfoStart','\nfunction mergeBeforeinfo(')+extract('yellowScoresValid','\nfunction yellowStylesComplete')+extract('yellowManualStartForScoring','// G: frozen research method')+extract('buildMorningRaceInputs','\n// Independent screening for boat 1 winning.')+extract('yellowModels','\nasync function yellowFallbackBase');
const models=new Function('applyVerifiedExhibitionAdjustment','applyVerifiedStartAdjustment','rankTrifectaCandidates',scoringCode+';return {yellowModels,buildMorningRaceInputs};')(f.applyVerifiedExhibitionAdjustment,f.applyVerifiedStartAdjustment,f.rankTrifectaCandidates);
const stats=Array.from({length:6},(_,i)=>({boat:i+1,nationwide:{winRate:7-i*.4},local:{winRate:5+i*.4},motor:{secondPlaceRate:30+i*2},averageST:.12+i*.02}));
const inputs=rows=>models.buildMorningRaceInputs('20261203',21,1,{verified:true,statsVerified:true,statsByBoat:rows});
const base={...inputs(stats),raceCard:{statsByBoat:stats}};
assert.equal(base.ready,true);
assert.notDeepEqual(base.rankedScores,base.localMorning.rankedScores);
const motorChanged=inputs(stats.map(x=>x.boat===1?{...x,motor:{secondPlaceRate:90}}:x));
assert.ok(motorChanged.rankedScores.find(x=>x.boat===1).score>base.rankedScores.find(x=>x.boat===1).score);
const before={exhibition:{verified:true,rows:stats.map(x=>({boat:x.boat,exhibitionTime:6.6+x.boat*.04}))}};
const start={verified:true,rows:stats.map(x=>({boat:x.boat,course:x.boat,startTiming:x.boat===1?.35:x.boat===2?'F':.1+x.boat*.01}))};
const st=f.applyVerifiedStartAdjustment(base.rankedScores,start,stats);
assert.ok(st.averageSTSubstitutions.some(x=>x.boat===1&&x.reason==='exhibition_slower_than_average'));
assert.ok(st.averageSTSubstitutions.some(x=>x.boat===2&&x.reason==='invalid_or_missing_exhibition_st'));
const noBefore=models.yellowModels(base,{before:null,recent:null});
assert.equal(noBefore.length,2);assert.ok(noBefore.every(x=>!x.before&&x.startApplied&&x.startBasis==='averageST'));
const exOnly=models.yellowModels(base,{before,recent:null});
assert.ok(exOnly.every(x=>x.exhibitionApplied&&!x.beforeComplete));
assert.ok(exOnly.every(x=>x.startApplied&&x.startBasis==='averageST'&&!x.beforeComplete));
assert.equal(f.applyVerifiedStartAdjustment(base.rankedScores,null,stats).applied,true);
const missingStats={...base,raceCard:{statsByBoat:stats.map(x=>({...x,averageST:null}))}};
assert.ok(models.yellowModels(missingStats,{before:null,recent:null}).every(x=>!x.startApplied&&x.startBasis==='none'&&!x.before));
console.log('YELLOW_AVERAGE_ST_WITHOUT_EXHIBITION_FALLBACK passed');
const complete=models.yellowModels(base,{before:{...before,start,weather:{verified:true}},recent:null});
assert.ok(complete.every(x=>x.startApplied&&x.beforeComplete&&x.startBasis==='exhibitionAndAverageST'));
const trace=models.yellowModels(base,{before:{...before,start},recent:{rows:[{boat:1,runs:50,counts:[10,10,10,10,5,5]}]}});
for(let i=0;i<2;i++){
 assert.ok(trace[i].recent&&trace[i].recentCount===1);
 for(let b=1;b<=6;b++)assert.ok(Math.abs(trace[i].rankedScores.find(x=>x.boat===b).score-complete[i].rankedScores.find(x=>x.boat===b).score-(b===1?2:0))<1e-8);
}
const kadoScores=[{boat:1,score:40},{boat:2,score:38},{boat:3,score:35},{boat:4,score:58},{boat:5,score:55},{boat:6,score:25}];
const formation={verified:true,rows:kadoScores.map(x=>({boat:x.boat,course:x.boat,startStyle:x.boat<=3?'S':'D',startStyleVerified:true}))};
const kado=f.rankServerYellowTrifectaCandidates(kadoScores,18,formation);
assert.equal(kado.ready,true);assert.equal(kado.kadoBoat,4);assert.equal(kado.kadoFollower,5);assert.equal(kado.kadoStatus,'verified');
assert.equal(new Set([...kado.main,...kado.upset].map(x=>x.join('-'))).size,14);
for(const pos of [0,1])assert.ok(kado.main.some(x=>x[pos]===4&&x.indexOf(5)>pos));
console.log('YELLOW_SCORE_AND_KADO_FIXTURE passed');


import {pathToFileURL} from 'node:url';
{
// Import the actual Worker without changing its source or using Cloudflare.
const temp='.yellow-manual-test-'+process.pid+'.mjs';
fs.copyFileSync('worker.js',temp);
const originalNow=Date.now, originalFetch=globalThis.fetch;
try {
  let beforeRequests=0;globalThis.fetch=async url=>{if(String(url).includes('/beforeinfo?'))beforeRequests++;throw Error('Network forbidden in yellow fixture');};
  const {default:worker,YellowRaceLock}=await import(pathToFileURL(process.cwd()+'/'+temp).href);
  const now=Date.now(), date=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
  // Fixed future deadline within the same JST day; use a synthetic clock.
  const dayStart=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00+09:00');
  const clock=dayStart+12*3600000, deadline=clock+600000;let simulatedNow=clock-1200000;
  const RealDate=globalThis.Date;
  globalThis.Date=class extends RealDate {constructor(...a){super(...(a.length?a:[Date.now()]));} static now(){return simulatedNow;}};
  try {
    const capturedAt=new Date(clock-3600000).toISOString(),deadlineAt=new Date(deadline).toISOString();
    const rankedScores=[1,2,3,4,5,6].map(boat=>({boat,score:100-boat*5}));
    const row={date,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt,deadlineAt,rankedScores,predictedOrder:[1,2,3,4,5,6],averageMorning:{rankedScores},localMorning:{rankedScores},raceCard:{statsByBoat:[]}};
    const data=new Map([['morning:'+date,JSON.stringify({records:[row]})]]);
    const durable=new Map();
    const storage={get:async k=>durable.get(k),put:async(k,v)=>{if(typeof k==='string')durable.set(k,v);else for(const [a,b] of Object.entries(k))durable.set(a,b);},delete:async k=>durable.delete(k)};
    const kv={get:async k=>data.get(k)??null,put:async(k,v)=>data.set(k,v)};
    const env={MORNING_KV:kv};
    let lock=new YellowRaceLock({storage},env);
    env.YELLOW_RACE_LOCK={idFromName:k=>k,get:()=>lock};
    const origin='https://fixture.invalid',url=origin+'/api/morning/race-predictions?date='+date+'&venue=1&race=1';
    const call=async(input)=>{const r=await worker.fetch(new Request(url,input===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(input)}),env);return {status:r.status,body:await r.json()};};
    const check=(r,boats,styles,kado,follower)=>{assert.equal(r.status,200);assert.deepEqual(r.body.yellowSaveStatuses,['saved','saved']);for(const p of r.body.yellowSnapshots){assert.equal(p.picks.main.length,10);assert.equal(p.picks.upset.length,4);assert.equal(new Set([...p.picks.main,...p.picks.upset].map(x=>x.join('-'))).size,14);assert.deepEqual(p.startInfo.boats,boats);assert.deepEqual(p.startInfo.styles,styles);assert.equal(p.picks.kadoBoat,kado);assert.equal(p.picks.kadoFollower,follower);assert.equal(p.manualRevision,r.body.manualEntry.revision);}};
    const early=await call();assert.equal(early.status,200);assert.equal(beforeRequests,0,'No direct official beforeinfo fetch 30 minutes before deadline');
    simulatedNow=deadline-900001;await call();assert.equal(beforeRequests,0,'No direct fetch just outside 15-minute window');
    simulatedNow=deadline-900000;await call();assert.equal(beforeRequests,1,'Fetch allowed at 15-minute boundary');
    simulatedNow=deadline-899999;await call();assert.equal(beforeRequests,1,'Immediate repeat must reuse existing evidence without fetching');
    simulatedNow=deadline-870000;await call();assert.equal(beforeRequests,2,'Retry allowed after 30 seconds');
    simulatedNow=clock;
    const boats=[1,3,2,5,4,6],styles=['S','S','D','D','D','D'];
    const first=await call({boats,styles,expectedRevision:null});check(first,boats,styles,2,5);assert.equal(beforeRequests,3,'Fetch still allowed within window');
    const g=first.body.yellowResearchG;
    if(date>='20261202'){
      assert.equal(g.version,date>='20261204'?'fixed_20261204_boat1_15_adj5_v2':'fixed_20261202_gap5_10_4_v1');
      assert.equal(g.main.length,10);assert.equal(g.upset.length,4);
      assert.equal(new Set([...g.main,...g.upset].map(x=>x.join('-'))).size,14);
      assert.equal(g.hit,null);
    }
    const nextBoats=[1,2,3,4,6,5],nextStyles=['S','S','S','D','D','D'];
    const second=await call({boats:nextBoats,styles:nextStyles,expectedRevision:first.body.manualEntry.revision});check(second,nextBoats,nextStyles,4,6);
    assert.notEqual(first.body.manualEntry.revision,second.body.manualEntry.revision);
    assert.equal(beforeRequests,3,'Manual edits within cooldown must not repeat upstream fetch');
    // Partial styles must remain provisional, and contradictory S/D must not save.
    const bad=await call({boats:nextBoats,styles:['S','D','S',null,null,null],expectedRevision:second.body.manualEntry.revision});
    assert.equal(bad.status,400);
    const cross=await worker.fetch(new Request(url,{method:'POST',headers:{Origin:'https://other.invalid','Content-Type':'application/json'},body:JSON.stringify({boats,styles,expectedRevision:second.body.manualEntry.revision})}),env);
    assert.equal(cross.status,403);
    const partialStyles=[null,null,null,null,null,null];
    const partial=await call({boats:nextBoats,styles:partialStyles,expectedRevision:second.body.manualEntry.revision});
    check(partial,nextBoats,partialStyles,4,6);
    assert.ok(partial.body.yellowSnapshots.every(p=>p.picks.kadoStatus==='provisional_course4'&&p.startInfo.styleComplete===false));
    const final=await call({boats:nextBoats,styles:nextStyles,expectedRevision:partial.body.manualEntry.revision});
    check(final,nextBoats,nextStyles,4,6);
    const pairKey='yellow-final:v2:'+date+':1:1:pair',saved=data.get(pairKey);
    assert.equal(saved,durable.get('pair'));
    assert.equal((await call({boats,styles,expectedRevision:first.body.manualEntry.revision})).status,409);
    assert.equal((await call({boats:[1,1,2,3,4,5],styles,expectedRevision:final.body.manualEntry.revision})).status,400);
    lock=new YellowRaceLock({storage},env);
    const restored=await call();check(restored,nextBoats,nextStyles,4,6);
    assert.equal(restored.body.manualEntry.revision,final.body.manualEntry.revision);
    globalThis.Date=class extends RealDate {constructor(...a){super(...(a.length?a:[Date.now()]));} static now(){return deadline+1;}};
    assert.equal((await call({boats,styles,expectedRevision:final.body.manualEntry.revision})).status,409);
    const resultKey='result-archive:v1:'+date;
    const podium=restored.body.yellowSnapshots[0].picks.main[0];
    const resultRecord=order=>({date,venue:1,race:1,verified:true,finishOrder:order});
    data.set(resultKey,JSON.stringify({records:{'1:1':resultRecord(podium)}}));
    const partialResult=await call();
    assert.equal(partialResult.body.yellowActual,null);
    assert.ok(partialResult.body.yellowSnapshots.every(p=>p.hit===null));
    const fullOrder=[...podium,...[1,2,3,4,5,6].filter(b=>!podium.includes(b))];
    data.set(resultKey,JSON.stringify({records:{'1:1':resultRecord(fullOrder)},exclusions:{'1:1':{boats:[{boat:6,status:'F'}]}}}));
    const excluded=await call();
    assert.equal(excluded.body.yellowActual,null);
    assert.ok(excluded.body.yellowSnapshots.every(p=>p.hit===null));
    data.set(resultKey,JSON.stringify({records:{'1:1':resultRecord([1,2,3,4,5,5])}}));
    const duplicateResult=await call();
    assert.equal(duplicateResult.body.yellowActual,null);
    assert.ok(duplicateResult.body.yellowSnapshots.every(p=>p.hit===null));
    data.set(resultKey,JSON.stringify({records:{'1:1':resultRecord(fullOrder)}}));
    const validResult=await call();
    assert.equal(validResult.body.yellowActual,podium.join('-'));
    assert.equal(validResult.body.yellowSnapshots[0].hit.main,true);
    console.log('YELLOW_FULL_RESULT_EXCLUSION passed');
    if(date>='20261202'){
      const g=restored.body.yellowResearchG;
      data.set('result-archive:v1:'+date,JSON.stringify({records:{'1:1':{date,venue:1,race:1,verified:true,finishOrder:[...g.main[0],...[1,2,3,4,5,6].filter(b=>!g.main[0].includes(b))]}}}));
    }
    const countAtClose=beforeRequests;const closed=await call();check(closed,nextBoats,nextStyles,4,6);assert.equal(beforeRequests,countAtClose,'Closed race must not fetch beforeinfo');console.log('YELLOW_BEFOREINFO_FETCH_WINDOW passed');
    assert.equal(data.get(pairKey),saved);
    if(date>='20261202'){
      assert.deepEqual(closed.body.yellowResearchG.main,first.body.yellowResearchG.main);
      assert.deepEqual(closed.body.yellowResearchG.upset,first.body.yellowResearchG.upset);
      assert.deepEqual(closed.body.yellowResearchG.hit,{main:true,upset:false});
      assert.deepEqual(JSON.parse(saved).snapshots[0].researchG.main,first.body.yellowResearchG.main);
      console.log('FROZEN_G_LIFECYCLE passed: saved separately, unaffected by manual formation, deadline lock and result match');
    }
    console.log('YELLOW_MANUAL_LIFECYCLE passed: formation, both 10+4, revision conflict, invalid input, restore, deadline lock (in-memory only)');
  } finally {globalThis.Date=RealDate;}
} finally {globalThis.fetch=originalFetch;Date.now=originalNow;fs.unlinkSync(temp);}
}


{
 const {rankOverlapEnsemble:rank,accumulateOverlapComparison:accumulate}=new Function(extract('rankOverlapEnsemble','function summarizeFrozenGPair')+';return {rankOverlapEnsemble,accumulateOverlapComparison};')();
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const p={main:all.slice(0,10),upset:all.slice(10,14)},q={main:all.slice(0,8).concat(all.slice(20,22)),upset:all.slice(10,12).concat(all.slice(22,24))},r={main:all.slice(0,6).concat(all.slice(30,34)),upset:all.slice(10,14)};
 const result=rank([p,q,r]);
 assert.equal(result.main.length,10);
 assert.equal(result.upset.length,4);
 assert.equal(new Set([...result.main,...result.upset].map(t=>t.join('-'))).size,14);
 assert.deepEqual(result.main[0],all[0]);
 assert.ok(result.upset.some(t=>t.join('-')===all[10].join('-')));
 assert.deepEqual(rank([r,p,q]),result);
 assert.deepEqual(rank([p,p,p]).main,p.main);
 assert.deepEqual(rank([p,p,p]).upset,p.upset);
 assert.equal(rank([p,{main:p.main,upset:[p.main[0],...p.upset.slice(1)]}]),null);
 assert.equal(rank([p]),null);
 const bucket={matched:0,methods:{},venues:{}};
 assert.equal(accumulate(bucket,{left:p,right:q,G:r},all[0].join('-'),2),true);
 assert.equal(accumulate(bucket,{left:p,right:q,G:r},all[119].join('-'),2),true);
 assert.equal(bucket.matched,2);
 assert.equal(bucket.methods.ensemble.eitherRate,50);
 assert.equal(bucket.venues[2].methods.ensemble.eitherHits,1);
 console.log('OVERLAP_ENSEMBLE_10_4 passed');
}


{
 const {rankOverlapEnsemble:rank,accumulateOverlapComparison:accumulate}=new Function(extract('rankOverlapEnsemble','function summarizeFrozenGPair')+';return {rankOverlapEnsemble,accumulateOverlapComparison};')();
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const p={main:all.slice(0,10),upset:all.slice(10,14)};
 const q={main:[all[0],...all.slice(14,23)],upset:[all[10],...all.slice(23,26)]};
 const r={main:[all[0],...all.slice(26,35)],upset:all.slice(35,39)};
 const two=rank([p,q,r],2),three=rank([p,q,r],3);
 assert.deepEqual(two.main,[all[0]]);assert.deepEqual(two.upset,[all[10]]);
 assert.deepEqual(three.main,[all[0]]);assert.equal(three.upset.length,0);
 assert.equal(rank([p,q,r],4),null);
 const disjoint={main:all.slice(50,60),upset:all.slice(60,64)};
 assert.equal(rank([p,disjoint],2).main.length,0);assert.equal(rank([p,disjoint],2).upset.length,0);
 const bucket={matched:0,methods:{},venues:{}};
 accumulate(bucket,{left:p,right:q,G:r},all[10].join('-'),1);
 accumulate(bucket,{left:p,right:q,G:r},all[119].join('-'),1);
 assert.equal(bucket.strict[2].matched,2);assert.equal(bucket.strict[2].selected,2);assert.equal(bucket.strict[2].eitherRate,50);assert.equal(bucket.strict[2].averagePoints,2);assert.equal(bucket.strict[3].eitherRate,0);assert.equal(bucket.strict[3].full14,0);
 const empty={matched:0,methods:{},venues:{}};
 accumulate(empty,{left:p,right:disjoint},all[0].join('-'),2);
 assert.equal(empty.strict[2].selected,0);assert.equal(empty.strict[2].selectedRate,null);assert.equal(empty.strict[2].eitherRate,0);
 console.log('STRICT_OVERLAP_NO_FILL passed');
}


{
 const code=extract('rankOverlapEnsemble','function summarizeFrozenGPair');
 const {buildFamilyOverlap:build,savedFamilyPrediction:saved,accumulateFamilyOverlap:accumulate}=new Function('validFrozenResearchG',code+';return {buildFamilyOverlap,savedFamilyPrediction,accumulateFamilyOverlap};')(p=>p?.version==='fixed_20261202_gap5_10_4_v1');
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const make=n=>({main:all.slice(n,n+10),upset:all.slice(n+10,n+14)});
 const left=make(0),right=make(30),G={...make(60),version:'fixed_20261202_gap5_10_4_v1'};
 const methods={left,leftB:left,leftF:left,right,rightB:right,rightF:right,G};
 assert.equal(build(methods).two.main.length,0);assert.equal(build(methods).two.upset.length,0);
 const common={...G,main:[left.main[0],...G.main.slice(1)]};
 const result=build({...methods,G:common});
 assert.deepEqual(result.two.main,[left.main[0]]);assert.equal(result.three.main.length,0);
 assert.equal(build({...methods,leftB:null}),null);
 const q={matched:0,methods:{},venues:{}};
 assert.equal(accumulate(q,{...methods,G:common},left.main[0].join('-'),1),true);
 assert.equal(q.strict[2].eitherHits,1);assert.equal(q.strict[3].selected,0);
 assert.equal(q.familyDetails.leftFamily.strict[1].eitherHits,1);
 const date='20261203',deadlineAt='2026-12-03T10:00:00Z',savedAt='2026-12-03T09:50:00Z',now=Date.parse(deadlineAt);
 const pair=[left,right].map((p,mode)=>({date,venue:1,race:1,mode,deadlineAt,savedAt,morningCapturedAt:'2026-12-03T00:00:00Z',manualRevision:null,picks:p,comparisonB:{...p,version:'boat_penalty8_v1'},comparisonF:{...p,version:'boat_penalty8_rank4_gap3_boost2_v1'},researchG:mode===0?common:null}));
 assert.equal(saved(pair,date,1,1,deadlineAt,left.main[0].join('-'),now).two.hit.main,true);
 assert.equal(saved(pair,date,1,1,deadlineAt,left.main[0].join('-'),now-60000).two.hit,null);
 assert.equal(saved(pair,date,1,2,deadlineAt,null,now),null);
 assert.equal(saved([pair[0],{...pair[1],savedAt:deadlineAt}],date,1,1,deadlineAt,null,now),null);
 console.log('FAMILY_OVERLAP_EQUAL_VOTE_AND_SAVED_UI passed');
}


{
 const {partitionFamilySupport:partition,accumulateFamilyOverlap:accumulate}=new Function(extract('rankOverlapEnsemble','function summarizeFrozenGPair')+';return {partitionFamilySupport,accumulateFamilyOverlap};')();
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const make=(ids)=>({main:ids.slice(0,10).map(i=>all[i]),upset:ids.slice(10).map(i=>all[i])});
 const G=make(Array.from({length:14},(_,i)=>i));
 const left=make([0,1,10,11,14,15,16,17,18,19,20,21,22,23]);
 const right=make([0,2,10,12,14,15,16,24,25,26,27,28,29,30]);
 const p=partition({left,right,G});
 const ids=x=>[...x.main,...x.upset].map(t=>all.indexOf(t)).sort((a,b)=>a-b);
 assert.deepEqual(ids(p.GAllThree),[0,10]);assert.deepEqual(ids(p.GLeftOnly),[1,11]);assert.deepEqual(ids(p.GRightOnly),[2,12]);assert.deepEqual(ids(p.GOnly),[3,4,5,6,7,8,9,13]);assert.deepEqual(ids(p.GAnySupport),[0,1,2,10,11,12]);assert.deepEqual(ids(p.leftRightWithoutG),[14,15,16]);
 const q={matched:0,methods:{},venues:{}},methods={left,leftB:left,leftF:left,right,rightB:right,rightF:right,G};
 for(const i of [0,1,2,3,14,50])assert.equal(accumulate(q,methods,all[i].join('-'),1),true);
 assert.equal(q.matched,6);assert.equal(q.supportDetails.GAnySupport.strict[1].eitherHits,3);assert.equal(q.supportDetails.GOnly.strict[1].eitherHits,1);assert.equal(q.supportDetails.leftRightWithoutG.strict[1].eitherHits,1);
 assert.equal(q.supportDetails.GAllThree.strict[1].eitherHits+q.supportDetails.GLeftOnly.strict[1].eitherHits+q.supportDetails.GRightOnly.strict[1].eitherHits+q.supportDetails.GOnly.strict[1].eitherHits,q.familyDetails.G.strict[1].eitherHits);
 console.log('G_FAMILY_SUPPORT_PARTITION passed');
}


{
 const {summarizeVenueHistory}=await import('./venue-history-audit.mjs');
 const accumulate=new Function(extract('rankOverlapEnsemble','function summarizeFrozenGPair')+';return accumulateVenueHistory;')();
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const picks={main:all.slice(0,10),upset:all.slice(10,14)},actual=all[0].join('-');
 const mk=(date,venue,version,hit)=>{const venues={};assert.equal(accumulate(venues,venue,'leftA',version,picks,hit?actual:'6-5-4'),true);return {date,status:'ok',venuePerformance:{version:'saved_venue_history_v1',venues}};};
 const days=[mk('20261201',1,'v1',true),mk('20261202',1,'v2',false),mk('20261203',24,'v2',true)];
 const q=summarizeVenueHistory(days);
 assert.equal(Object.keys(q.venues).length,24);assert.equal(q.venues[1].methods.leftA.matched,2);assert.equal(q.venues[1].methods.leftA.eitherRate,50);assert.equal(q.venues[1].methods.leftA.versions.v1.eitherRate,100);assert.equal(q.venues[24].methods.leftA.eitherRate,100);assert.deepEqual(q.venues[2].methods,{});assert.equal(q.matchedDates.length,3);
 assert.throws(()=>summarizeVenueHistory([days[0],days[0]]));
 assert.equal(accumulate({},25,'leftA','v1',picks,actual),false);
 console.log('VENUE_HISTORY_ARCHIVED_VERSION_COUNTS passed');
}


 // Exercise the actual official gateway and signed roles with an empty archive; no deployment.
 {
 const {generateKeyPairSync,sign}=await import('node:crypto');
 const {mkdtemp,cp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {pathToFileURL}=await import('node:url');
 const temp=await mkdtemp(join(tmpdir(),'axis-official-route-'));
 const originalFetch=globalThis.fetch;
 try{
  for(const p of ['worker.js','axis6-public.js','axis6-focused-orders.mjs','axis6-official-race-selection.mjs','axis6-competition-experience.mjs','generate-twelve-independent-methods.mjs','match-official-course-stats.mjs','research'])await cp(p,join(temp,p),{recursive:true});
  await fs.promises.mkdir(join(temp,'scripts'),{recursive:true});
  for(const p of ['axis6-next-morning-live.mjs','axis6-next-morning-store.mjs','axis6-next-morning-models.mjs','axis6-joint-favorite-store.mjs','axis6-joint-favorite-snapshot.mjs','axis6-joint-favorite-integration.mjs','axis6-joint-prior-kv.mjs','axis6-joint-attack-history.mjs','axis6-position-selection.mjs','axis6-position-model-data.mjs','axis6-mixed-selection.mjs','axis6-rough-integrated-shadow.mjs','axis6-fit-live.mjs','axis6-mixed-model-data.mjs','axis6-ichigeki-live.mjs','axis6-ichigeki-store.mjs','axis6-ichigeki-selection.mjs','axis6-batch-before-store.mjs','axis6-validated-swap.mjs','axis6-favorite-four-six.mjs'])await cp(join('scripts',p),join(temp,'scripts',p));
  await writeFile(join(temp,'package.json'),'{"type":"module"}');
  const gateway=(await import(pathToFileURL(join(temp,'axis6-public.js')).href)).default;
  const {AXIS_PUBLIC_LEGACY_ADMIN_GET:routes}=await import(pathToFileURL(join(temp,'worker.js')).href);
{
 const {selectFromOfficialIndex}=await import('../axis6-official-race-selection.mjs');
 const players=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4001+i)}));
 const index=Object.fromEntries(players.map((p,i)=>[p.racerId,{end:'20261031',ability:[2,4,3,6,5,1][i]}]));
 const date='20261223';
 for(const venue of [5,15,17,23])assert.deepEqual(selectFromOfficialIndex(venue,players,index,date,date)?.rank,[4,5,2,3,1,6]);
 assert.equal(selectFromOfficialIndex(1,players,index,date,date),null);
 assert.equal(selectFromOfficialIndex(5,players,index,'20261222',date),null);
 assert.equal(selectFromOfficialIndex(5,players.slice(0,5),index,date,date),null);
 const {axisOfficialFilterPlan}=await import(pathToFileURL(join(temp,'worker.js')).href);
 const forecast={order:[4,5,2],orders:[[4,5,2]]};
 const candidate={venue:5,race:1,forecast};
 const records=[{venue:5,race:1,raceCard:{racers:players}},{venue:1,race:1,raceCard:{racers:players}}];
 const result=axisOfficialFilterPlan({groups:{single:[candidate,{...candidate,venue:1}],combined:[]}},records,{racers:index,availableFrom:date},date);
 assert.equal(result.groups.single.length,1);
 assert.deepEqual(result.groups.single[0].forecast,forecast);
 assert.equal(result.selectionPolicy,'axis6_official_venue_v1');
 const {axisOfficialComparisonPlan}=await import(pathToFileURL(join(temp,'worker.js')).href);
 const nationwide={...candidate,venue:1};
 const comparison=axisOfficialComparisonPlan({groups:{single:[candidate,nationwide],combined:[]}},records,{racers:index,availableFrom:date},date);
 assert.equal(comparison.legacy.single.length,2);
 assert.equal(comparison.national.single.length,2);
 assert.equal(comparison.venue.single.length,1);
 assert.deepEqual(comparison.national.single[0].forecast,forecast);
 assert.deepEqual(comparison.venue.single[0].forecast,forecast);
 assert.equal(comparison.national.single[1].officialSelection.version,'axis6_official_national_v1');
 assert.equal(comparison.venue.single[0].officialSelection.version,'axis6_official_venue_v1');
 assert.equal(comparison.legacy.single[0].officialSelection,undefined);
 console.log('AXIS_OFFICIAL_COMPARISON_FIXTURE passed');
 console.log('AXIS_OFFICIAL_SELECTION_FILTER_FIXTURE passed');
}

  const issuer='https://official-fixture.cloudflareaccess.com',aud='official-fixture-aud',origin='https://axis6.saumh-sau-288.workers.dev';
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'};
  globalThis.fetch=async url=>{assert.equal(String(url),issuer+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});};
  const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const token=(email,extra={})=>{const now=Math.floor(Date.now()/1000),raw=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:issuer,aud:[aud],sub:'test',email,iat:now-1,exp:now+300,...extra});return raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');};
  let reads=0,writes=0,locks=0;
  const env={AXIS_PUBLIC_HOST_ONLY:'1',AXIS_MEMBER_PILOT:'1',AXIS_ACCESS_REQUIRED:'1',AXIS_DIRECTORY_REQUIRED:'1',AXIS_MEMBER_DATA_APPROVED:'0',AXIS_ACCESS_ISSUER:issuer,AXIS_ACCESS_AUD:aud,AXIS_ADMIN_EMAILS:'owner@example.invalid',AXIS_USER_EMAILS:'member@example.invalid',AXIS_SERVICE_CLIENT_ID:'fixture.access',AXIS_ACCESS_DIRECTORY:{idFromName:x=>x,get:()=>({fetch:async()=>Response.json({revision:0,entries:[{email:'expired@example.invalid',status:'paid',expiresAt:1}],audit:[]})})},MORNING_KV:{get:async()=>{reads++;return null;},put:async()=>{writes++;throw Error('unexpected write');}},YELLOW_RACE_LOCK:{idFromName:x=>x,get:()=>{locks++;throw Error('unexpected lock');}}};
  const admin=token('owner@example.invalid'),member=token('member@example.invalid'),expired=token('expired@example.invalid'),service=token(undefined,{sub:'',common_name:'fixture.access'});
  const req=(p,t,method='GET')=>gateway.fetch(new Request(origin+p,{method,headers:t?{'Cf-Access-Jwt-Assertion':t}:{}}),env,{});
  const p='/api/morning/race-predictions?date=20261209&venue=1&race=1';
  for(const route of routes.filter(x=>x.startsWith('/api/'))){for(const [t,status] of [[member,403],[expired,403],[service,403],[null,401]])assert.equal((await req(route,t)).status,status,route);}
  assert.equal(reads,0);assert.equal(writes,0);assert.equal(locks,0);
  assert.equal((await req(p,admin,'POST')).status,403);
  assert.equal((await req(p+'&refreshDeadlines=1',admin)).status,403);
  const response=await req(p,admin);assert.equal(response.status,200);const data=await response.json();assert.equal(data.officialReadOnly,true);assert.equal(data.whiteG,null);assert.ok(reads>0);assert.equal(writes,0);assert.equal(locks,0);
  console.log('AXIS_OFFICIAL_ROLE_AND_READONLY_FIXTURE passed');
 }finally{globalThis.fetch=originalFetch;await rm(temp,{recursive:true,force:true});}
 }
