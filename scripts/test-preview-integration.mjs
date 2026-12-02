import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('worker.js','utf8');
const start=source.indexOf('<body><main><header aria-label="AXIS 6"');
const end=source.indexOf('</script></body></html>'+String.fromCharCode(96),start);
assert.ok(start>=0&&end>start);
const home=source.slice(start,end+9);
const ids=[...home.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
const panels=[...home.matchAll(/data-panel="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(panels,['racePanel','makulaboPanel','historyPanel','morningRankingSection','researchPanel']);
for(const id of panels)assert.ok(ids.includes(id));
for(const m of source.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
const code=home.match(/\/\/ Switch existing DOM panels[^\n]*\n([^\n]+)/)[1];
const nodes=Object.fromEntries(panels.map((id,i)=>[id,{hidden:i!==0}]));
const buttons=panels.map(panel=>({dataset:{panel},style:{},setAttribute(k,v){this[k]=v}}));
let handler;
const tabs={querySelectorAll:()=>buttons,addEventListener:(name,fn)=>{assert.equal(name,'click');handler=fn}};
vm.runInNewContext(code,{document:{getElementById:id=>id==='previewTabs'?tabs:nodes[id]}});
for(const button of buttons){handler({target:{closest:()=>button}});for(const id of panels)assert.equal(nodes[id].hidden,id!==button.dataset.panel);assert.equal(button['aria-pressed'],'true')}
assert.equal(nodes.researchPanel.open,true);
assert.ok(home.includes('const completeBefore='));
assert.ok(home.includes('boat-score-manual-review'));
const sourceInfo=home.match(/<details id="recent50SourceInfo">([\s\S]*?)<\/details>/);
assert.ok(sourceInfo,'Recent data source information must be available');
assert.ok(sourceInfo[1].includes('データ出典：まくらぼ（外部提供データ）'));
assert.ok(sourceInfo[1].includes('<summary>データ出典・利用情報</summary>'));
assert.ok(!home.includes('<h2>直近50走データ</h2><p style="font-size:12px">データ出典：'));

console.log('Preview integration: HTML IDs, script syntax, tab behavior and wiring passed');

const adminScript=home.match(/<script id="axisAccessClient">([\s\S]*?)<\/script>/)?.[1];
assert.ok(adminScript,'Administrator navigation and countdown script must exist');
new vm.Script(adminScript);
assert.match(home,/<a id="axisAdminAccessLink" href="\/admin\/access" hidden\b/);
assert.match(home,/<p id="axisManualImportEntry" hidden><a id="openMakulaboForRace"/);
assert.ok(home.includes('近況データ自動取得'));
for(const fixture of [
 {status:200,type:'application/json',body:{authenticated:true,role:'admin'},hidden:false},
 {status:200,type:'application/json',body:{authenticated:true,role:'member'},hidden:true},
 {status:200,type:'application/json',body:{authenticated:false,role:'admin'},hidden:true},
 {status:403,type:'application/json',body:{error:'Access denied'},hidden:true},
 {status:200,type:'text/html',body:null,hidden:true},
 {networkError:true,hidden:true},
 {status:200,type:'application/json',body:{authenticated:true,role:'member',expiresAt:86401000,serverNow:1000},hidden:true,trial:true}
]){
 const link={hidden:true},out={hidden:true},manualEntry={hidden:true},timers=[];
 let clock=0,stopped=false;
 const main={replaceChildren(){stopped=true},append(){}};
 const fetch=async(url,options)=>{
  assert.equal(url,'/api/access/session');
  assert.equal(options.cache,'no-store');
  assert.equal(options.credentials,'same-origin');
  if(fixture.networkError)throw Error('fixture network unavailable');
  return {ok:fixture.status===200,headers:{get:()=>fixture.type},json:async()=>fixture.body};
 };
 vm.runInNewContext(adminScript,{document:{getElementById:id=>({axisAdminAccessLink:link,axisTrialTime:out,axisManualImportEntry:manualEntry})[id],querySelector:()=>main,createElement:()=>({}),addEventListener(){}},fetch,AbortSignal,performance:{now:()=>clock},setInterval:(fn,ms)=>timers.push({fn,ms})});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(link.hidden,fixture.hidden);
 assert.equal(manualEntry.hidden,true,'hidden manual import remains hidden for all roles');
 assert.equal(out.hidden,!fixture.trial);
 if(fixture.trial){assert.equal(out.textContent,'お試し残り時間 24:00:00');clock=86400000;timers.find(t=>t.ms===1000).fn();assert.equal(stopped,true);}
}
console.log('AXIS_ADMIN_NAVIGATION_FIXTURE passed: admin only, failure remains hidden, trial countdown and expiry');


const stStart=source.indexOf('function archivedAverageST('),stEnd=source.indexOf('function savedMorningHit(',stStart);
assert.ok(stStart>=0&&stEnd>stStart);
const readST=vm.runInNewContext(source.slice(stStart,stEnd)+'\narchivedAverageST');
const date='20261201',rankedScores=[1,2,3,4,5,6].map(boat=>({boat,score:10-boat}));
const row={date,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-01T00:00:00Z',deadlineAt:'2026-12-01T01:00:00Z',predictedOrder:[1,2,3,4,5,6],rankedScores,raceCard:{statsByBoat:[6,5,4,3,2,1].map(boat=>({boat,averageST:boat===6?null:.15}))}};
const plain=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(plain(readST(row,date)),[1,2,3,4,5,6].map(boat=>({boat,st:boat===6?null:.15})));
assert.equal(readST({...row,capturedAt:row.deadlineAt},date),null);
assert.equal(readST({...row,raceCard:{statsByBoat:row.raceCard.statsByBoat.slice(1)}},date),null);
assert.equal(readST({...row,raceCard:{statsByBoat:Array(6).fill({boat:1,averageST:.1})}},date),null);
assert.equal(readST({...row,statsVerified:false},date),null);
const invalid={...row,raceCard:{statsByBoat:row.raceCard.statsByBoat.map(x=>({...x,averageST:x.boat===1?'0.15':x.boat===2?.51:x.averageST}))}};
assert.equal(readST(invalid,date)[0].st,null);assert.equal(readST(invalid,date)[1].st,null);
assert.ok(source.includes('averageST:archivedAverageST(x,date)'));
console.log('Archived average ST validation: timestamps, six-boat identity, null and invalid values passed (fixtures)');

const gValidStart=source.indexOf('function yellowScoresValid('),gValidEnd=source.indexOf('function yellowStartValid(',gValidStart);
const gStart=source.indexOf('function rankFrozenResearchG('),gEnd=source.indexOf('function yellowModels(',gStart);
assert.ok(gValidStart>=0&&gValidEnd>gValidStart&&gStart>=0&&gEnd>gStart);
const gTest=vm.runInNewContext(source.slice(gValidStart,gValidEnd)+source.slice(gStart,gEnd)+'\n({rank:rankFrozenResearchG,valid:validFrozenResearchG,summary:summarizeFrozenGPair})');
const gRows=[{boat:3,score:30},{boat:1,score:27},{boat:6,score:20},{boat:4,score:16},{boat:2,score:10},{boat:5,score:1}];
const gOriginal=JSON.stringify(gRows),gPicks=plain(gTest.rank(gRows));
assert.deepEqual(gPicks.main,[[1,3,6],[1,3,4],[1,2,3],[1,3,2],[1,4,3],[1,2,6],[1,2,4],[1,6,3],[1,3,5],[1,4,6]]);
assert.deepEqual(gPicks.upset,[[1,6,4],[1,5,3],[1,2,5],[1,4,2]]);
assert.equal(gPicks.rank4Boost,true);
assert.equal(gTest.rank(gRows.map(x=>x.boat===4?{...x,score:14}:x)).rank4Boost,false);
assert.equal(gTest.valid(gPicks),true);
assert.equal(gTest.valid({...gPicks,upset:gPicks.main.slice(0,4)}),false);
assert.equal(gTest.rank(gRows.slice(1)),null);
assert.equal(JSON.stringify(gRows),gOriginal);
assert.ok(ids.includes('fixedResearchGOutput'));
console.log('Frozen research G ranking, fixed reference output, validation and no mutation passed (fixtures)');

const gDate='20261202',gDeadline='2026-12-02T05:00:00Z',gCapture='2026-12-01T23:00:00Z',gSaved='2026-12-02T04:00:00Z',gNow=Date.parse(gDeadline)+1;
const gPair={date:gDate,venue:1,race:1,manual:null,snapshots:[0,1].map(mode=>({date:gDate,venue:1,race:1,mode,deadlineAt:gDeadline,morningCapturedAt:gCapture,savedAt:gSaved,manualRevision:null,picks:gPicks,...(mode===0?{researchG:gPicks}:{})}))};
const gResult={date:gDate,venue:1,race:1,verified:true,finishOrder:[1,3,6,2,4,5]};
assert.deepEqual(plain(gTest.summary(gPair,gDate,1,1,gResult,gNow)),{status:'matched',g:{main:true,upset:false},left:{main:true,upset:false},right:{main:true,upset:false}});
assert.equal(gTest.summary(gPair,gDate,1,1,gResult,Date.parse(gDeadline)-1).status,'unmatched');
assert.equal(gTest.summary(gPair,gDate,1,1,{...gResult,verified:false},gNow).status,'unmatched');
assert.equal(gTest.summary(gPair,gDate,1,1,{...gResult,finishOrder:[1,3,6]},gNow).status,'unmatched');
assert.equal(gTest.summary(gPair,gDate,1,1,{...gResult,race:2},gNow).status,'unmatched');
assert.equal(gTest.summary({...gPair,snapshots:gPair.snapshots.map(p=>({...p,savedAt:gDeadline}))},gDate,1,1,gResult,gNow).status,'invalid');
assert.equal(gTest.summary({...gPair,snapshots:gPair.snapshots.map(p=>({...p,researchG:null}))},gDate,1,1,gResult,gNow).status,'missing');
assert.equal(gTest.summary({...gPair,snapshots:[gPair.snapshots[0],{...gPair.snapshots[1],manualRevision:'different'}]},gDate,1,1,gResult,gNow).status,'invalid');
console.log('Frozen G paired audit fixtures: verified result, deadline, missing, malformed and manual revision checks passed');

 // Exercise the actual Worker and Durable Object in an isolated fixture, not the public service.
const {pathToFileURL}=await import('node:url');
const temp='.g-lifecycle-test-'+process.pid+'.mjs';
fs.copyFileSync('worker.js',temp);
const realDate=globalThis.Date,realFetch=globalThis.fetch;
let clock=Date.parse('2026-12-02T04:00:00Z');
try{
 globalThis.Date=class extends realDate{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}};
 globalThis.fetch=async()=>{throw Error('External fetch disabled in fixture');};
 const {default:worker,YellowRaceLock}=await import(pathToFileURL(process.cwd()+'/'+temp).href);
 const fixtureRow={date:gDate,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt:gCapture,deadlineAt:gDeadline,rankedScores:gRows,predictedOrder:gRows.map(x=>x.boat),averageMorning:{rankedScores:gRows},localMorning:{rankedScores:gRows},raceCard:{statsByBoat:[]}};
 const kvData=new Map([['morning:'+gDate,JSON.stringify({records:[fixtureRow]})]]);
 const durable=new Map();
 const kv={get:async k=>kvData.get(k)??null,put:async(k,v)=>kvData.set(k,v),list:async({prefix})=>({keys:[...kvData.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};
 const storage={get:async k=>durable.get(k),put:async(k,v)=>{if(typeof k==='string')durable.set(k,v);else for(const [a,b] of Object.entries(k))durable.set(a,b);},delete:async k=>durable.delete(k)};
 const env={MORNING_KV:kv};let lock=new YellowRaceLock({storage},env);env.YELLOW_RACE_LOCK={idFromName:k=>k,get:()=>lock};
 const origin='https://fixture.invalid',url=origin+'/api/morning/race-predictions?date='+gDate+'&venue=1&race=1';
 const request=async(input)=>{const r=await worker.fetch(new Request(url,input===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(input)}),env);return {status:r.status,body:await r.json()};};
 const first=await request();assert.equal(first.status,200);assert.equal(first.body.yellowResearchG?.version,gPicks.version);assert.deepEqual(first.body.yellowResearchG.main,gPicks.main);assert.equal(first.body.yellowResearchG.hit,null);
 const manual=await request({boats:[1,3,2,5,4,6],styles:['S','S','D','D','D','D'],expectedRevision:null});assert.equal(manual.status,200);assert.deepEqual(manual.body.yellowResearchG.main,gPicks.main);assert.deepEqual(manual.body.yellowResearchG.upset,gPicks.upset);
 const pairKey='yellow-final:v2:'+gDate+':1:1:pair',saved=kvData.get(pairKey);
 assert.ok(saved);assert.equal(durable.get('pair'),saved);
 lock=new YellowRaceLock({storage},env);
 assert.deepEqual((await request()).body.yellowResearchG.main,gPicks.main);
 clock=Date.parse(gDeadline)+1;
 kvData.set('result-archive:v1:'+gDate,JSON.stringify({records:{'1:1':gResult}}));
 const closed=await request();assert.equal(closed.status,200);assert.deepEqual(closed.body.yellowResearchG.hit,{main:true,upset:false});
 assert.equal((await request({boats:[1,2,3,4,5,6],styles:['S','S','S','D','D','D'],expectedRevision:manual.body.manualEntry.revision})).status,409);
 assert.equal(kvData.get(pairKey),saved);
 const daily=await worker.fetch(new Request(origin+'/api/research/yellow-daily-summary?date='+gDate),env);assert.equal(daily.status,200);const summary=(await daily.json()).researchG;assert.equal(summary.stored,1);assert.equal(summary.matched,1);assert.equal(summary.gHits,1);assert.equal(summary.venues['1'].gMain,1);
 assert.equal(summary.coverage.morningAvailable,true);
 assert.deepEqual(summary.coverage.closed,{eligible:1,saved:1,noPair:0,noG:0,invalid:0,baseMismatch:0});
 assert.equal(summary.coverage.manualSD.complete,1);
 const extra=[{...fixtureRow,race:2},{...fixtureRow,race:3,deadlineAt:'2026-12-02T06:00:00Z'}];
 kvData.set('morning:'+gDate,JSON.stringify({records:[fixtureRow,...extra]}));
 const coverageResponse=await worker.fetch(new Request(origin+'/api/research/yellow-daily-summary?date='+gDate),env);assert.equal(coverageResponse.status,200);
 const coverage=(await coverageResponse.json()).researchG.coverage;
 assert.deepEqual(coverage.closed,{eligible:2,saved:1,noPair:1,noG:0,invalid:0,baseMismatch:0});
 assert.deepEqual(coverage.open,{eligible:1,saved:0,noPair:1,noG:0,invalid:0,baseMismatch:0});
 console.log('G coverage exact race join, open/closed and manual SD fixture checks passed');

 assert.equal(kvData.get(pairKey),saved);
 console.log('G ACTUAL WORKER LIFECYCLE passed: save, manual isolation, restore, deadline lock, verified result and read-only summary (synthetic)');
}finally{globalThis.Date=realDate;globalThis.fetch=realFetch;fs.unlinkSync(temp);}
