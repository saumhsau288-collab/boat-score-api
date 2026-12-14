// Historical nine-slot audit. Only exact callable models with archived inputs.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const METHODS=['G','GplusOfficial','G2','G2before','G2weather','G2integrated','G2trace','G2beforeTrace','G2integratedTrace'];
const original=fs.readFileSync('worker.js','utf8');
const begin=original.indexOf('function rankFrozenResearchG('),end=original.indexOf('function validResearchGPlus(',begin);
assert.ok(begin>=0&&end>begin);
const section=original.slice(begin,end),marker='rank11to20:comb.slice(10,20).map(x=>x.boats),';
assert.equal(section.split(marker).length,3,'exactly two ranking returns');
const source=original.slice(0,begin)+section.replaceAll(marker,marker+'all120:comb.map(x=>x.boats),')+original.slice(end);
const file='./.axis-nine-payout-'+process.pid+'.mjs';
fs.writeFileSync(file,source+'\nexport {rankFrozenResearchG,rankResearchGPlus,yellowStartValid};\n',{flag:'wx'});
let worker;try{worker=await import(pathToFileURL(process.cwd()+'/'+file).href)}finally{fs.unlinkSync(file)}
const {rankFrozenResearchG,rankResearchGPlus,yellowStartValid}=worker;
const perm=(xs,n)=>Array.isArray(xs)&&xs.length===n&&new Set(xs).size===n&&xs.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const key=r=>r.venue+':'+r.race;
const validP=p=>p?.main?.length===10&&p?.upset?.length===4&&[...p.main,...p.upset].every(x=>perm(x,3))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===14;
const CUTS=[1,10,20,30,40,47,48,60,80,100,120];
const count=()=>({n:0,hist:Array(120).fill(0),top:Object.fromEntries(CUTS.map(k=>[k,0])),middle31to77:0,lower74to120:0,rankSum:0});
function fullRank(p,actual){
 assert.ok(validP(p)&&p.all120?.length===120&&p.all120.every(t=>perm(t,3)));
 assert.equal(new Set(p.all120.map(t=>t.join('-'))).size,120);
 assert.deepEqual(p.all120.slice(0,10),p.main);
 assert.deepEqual(p.all120.slice(10,20),p.rank11to20);
 const i=p.all120.findIndex(t=>t.join('-')===actual.join('-'));
 assert.ok(i>=0);return i+1;
}
function tally(q,p,actual){const rank=fullRank(p,actual);q.n++;q.hist[rank-1]++;q.rankSum+=rank;for(const k of CUTS)q.top[k]+=+(rank<=k);q.middle31to77+=+(rank>=31&&rank<=77);q.lower74to120+=+(rank>=74);}
function index(rows){const m=new Map();for(const r of rows){assert.ok(!m.has(key(r)),'duplicate race');m.set(key(r),r)}return m;}
function features(r,b,p,a,validBefore){
 const sorted=r.scores.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),ranks=Object.fromEntries(sorted.map((x,i)=>[x.boat,i+1]));
 const gr=Object.fromEntries(p.predictedOrder.map((b,i)=>[b,i+1]));
 const st=Object.fromEntries(r.averageST.map(x=>[x.boat,x.averageST])),s=Object.fromEntries(r.scores.map(x=>[x.boat,x.score]));
 const stOK=Object.values(st).length===6&&Object.values(st).every(x=>Number.isFinite(x)&&x>0&&x<=.5);
 const ex=validBefore?Object.fromEntries(b.exhibition.map(x=>[x.boat,x.exhibitionTime])):null;
 const course=validBefore?Object.fromEntries(b.start.map(x=>[x.boat,x.course])):null;
 const we=validBefore&&b.weather?.verified===true?b.weather:null;
 const conditions={leaderOuter:sorted[0].boat>=4,outerTwoTop3:sorted.slice(0,3).filter(x=>x.boat>=4).length>=2,leaderGap5:sorted[0].score-sorted[1].score>=5,boat1NotTop3:ranks[1]>3,outerScoreAbove1:Math.max(s[4],s[5],s[6])>s[1],adjacentOuter5:[4,5,6].some(k=>s[k]-s[k-1]>=5),outerAvgST03:stOK?st[1]-Math.min(st[4],st[5],st[6])>=.03-1e-9:null,adjacentOuter5Fast:stOK?[4,5,6].some(k=>s[k]-s[k-1]>=5&&st[k]<st[k-1]):null,outerExhibition03:ex?ex[1]-Math.min(ex[4],ex[5],ex[6])>=.03-1e-9:null,exhibitionEntryChanged:course?Object.keys(course).some(k=>Number(k)!==course[k]):null,wind5:Number.isFinite(we?.windSpeed)?we.windSpeed>=5:null,wave5:Number.isFinite(we?.waveHeight)?we.waveHeight>=5:null};
 const first47=p.all120.slice(0,47);
 return {actualBoat:a,rawRank:a.map(x=>ranks[x]),gRank:a.map(x=>gr[x]),posSupport:a.map((x,i)=>first47.filter(t=>t[i]===x).length),firstPossible:a.map((x,i)=>p.all120.findIndex(t=>t[i]===x)+1),conditions,scoreGap:sorted[0].score-sorted[1].score,meanSTKnown:stOK,beforeKnown:validBefore};
}
function evaluate(date,rows,before,archive){
 const bm=index(before.records??[]),out={n:0,missing:{},bands:{},venues:{},detail:[]};
 for(const r of rows){
  const id=key(r),actual=r.actual,record=archive.records?.[id],t=Date.parse(r.capturedAt),end=Date.parse(r.deadlineAt);
  const miss=k=>out.missing[k]=(out.missing[k]||0)+1;
  if(archive.date!==date||record?.date!==date||record.venue!==r.venue||record.race!==r.race||record.verified!==true||record.refundStatus!=='none'||archive.exclusions?.[id]||!perm(record.finishOrder,6)||record.finishOrder.join('-')!==actual.join('-')||!Number.isFinite(t)||!Number.isFinite(end)||t>=end){miss('result_or_time');continue;}
  const pay=record.payouts?.length===1?record.payouts[0]:null;
  if(!pay||pay.combination!==actual.slice(0,3).join('-')||!Number.isSafeInteger(pay.yen)||pay.yen<=0){miss('payout');continue;}
  const a=actual.slice(0,3),band=pay.yen>=10000?'10000plus':pay.yen>=3000?'3000to9999':'under3000';
  const models={G:rankFrozenResearchG(r.scores,'fixed_20261204_boat1_15_adj5_v2')};
  assert.ok(validP(models.G));out.n++;
  const b=bm.get(id),bt=Date.parse(b?.capturedAt);
  // The approved archive includes verified complete exhibition/start rows.
  // It is not a frozen G+ prediction. Use only independently timed evidence.
  if(before.date===date&&b?.date===date&&b.deadlineAt===r.deadlineAt&&Number.isFinite(bt)&&t<=bt&&bt<end&&end-bt<=900000&&Array.isArray(b.exhibition)&&perm(b.exhibition.map(x=>x.boat),6)&&b.exhibition.every(x=>Number.isFinite(x.exhibitionTime)&&x.exhibitionTime>=5&&x.exhibitionTime<=9)&&Array.isArray(b.start)&&yellowStartValid({verified:true,rows:b.start})&&b.finishOrder?.join('-')===actual.join('-')){
   const evidence={before:{exhibition:{verified:true,rows:b.exhibition},start:{verified:true,rows:b.start}}};
   const p=rankResearchGPlus({rankedScores:r.scores,raceCard:{statsByBoat:r.averageST.map(x=>({boat:x.boat,averageST:x.averageST}))}},evidence);
   if(validP(p))models.GplusOfficial=p;else miss('Gplus_invalid');
  }else miss('Gplus_before_unavailable');
  // These slots cannot be faithfully replayed: archived public research
  // projection lacks per-boat motor rates and verified morning TRACE;
  // the actual G2 methods also postdate the target cohort.
  for(const m of METHODS.slice(2))miss(m+'_required_evidence_missing');
  const v=out.venues[r.venue]??={},groups=[out.bands[band]??={},v[band]??={}];
  for(const g of groups){g.eligible=(g.eligible||0)+1;for(const [m,p] of Object.entries(models))tally(g[m]??=count(),p,a);if(models.GplusOfficial){const q=g.paired??={G:count(),GplusOfficial:count()};tally(q.G,models.G,a);tally(q.GplusOfficial,models.GplusOfficial,a);}}
  out.detail.push({date,venue:r.venue,race:r.race,actual:a,payout:pay.yen,features:features(r,b,models.G,a,!!models.GplusOfficial),models:Object.fromEntries(Object.entries(models).map(([m,p])=>[m,{rank:fullRank(p,a),all120:p.all120,main:p.main,upset:p.upset}]))});
 }
 return out;
}
const s=Array.from({length:6},(_,i)=>({boat:i+1,score:60-i*3}));
assert.ok(validP(rankFrozenResearchG(s,'fixed_20261204_boat1_15_adj5_v2')));
assert.ok(validP(rankResearchGPlus({rankedScores:s,raceCard:{statsByBoat:[]}},null)));
const test=rankFrozenResearchG(s,'fixed_20261204_boat1_15_adj5_v2');
for(let i=0;i<120;i++)assert.equal(fullRank(test,test.all120[i]),i+1);
assert.equal(fullRank(rankResearchGPlus({rankedScores:s,raceCard:{statsByBoat:[]}},null),rankResearchGPlus({rankedScores:s,raceCard:{statsByBoat:[]}},null).main[0]),1);
console.log('AXIS_RANK120_FIXTURE passed');
const {CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET,RUNNER_TEMP}=process.env;
assert.ok(CF_ACCESS_CLIENT_ID&&CF_ACCESS_CLIENT_SECRET&&RUNNER_TEMP);
const input=JSON.parse(fs.readFileSync(RUNNER_TEMP+'/nine-payout-input.json','utf8'));
async function read(path,date){
 const r=await fetch('https://boat-score-2-preview.saumh-sau-288.workers.dev'+path+'?date='+date,{headers:{'CF-Access-Client-Id':CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':CF_ACCESS_CLIENT_SECRET},redirect:'error',signal:AbortSignal.timeout(60000)});
 if(r.status===404)return null;assert.ok(r.ok,'Approved research endpoint HTTP '+r.status);assert.ok((r.headers.get('content-type')||'').includes('application/json'));const b=await r.json();assert.equal(b.date,date);return b;
}
const days={};
for(const date of ['20261205','20261206','20261207','20261208']){
 const [before,archive]=await Promise.all([read('/api/research/before-audit',date),read('/api/research/result-archive',date)]);
 if(!archive){days[date]={status:'result_unavailable'};continue;}
 const q=evaluate(date,input.filter(x=>x.date===date),before??{},archive);days[date]=q;
 console.log('AXIS_RANK120_DAY '+JSON.stringify({date,n:q.n,missing:q.missing}));
}
const aggregate={};
for(const q of Object.values(days))for(const r of q.detail??[]){
 const labels=['all',r.payout>=3000?'high3000':'under3000',r.payout>=10000?'10000plus':r.payout>=3000?'3000to9999':'under3000_only'];
 for(const label of labels){
  const group=aggregate[label]??={};
  for(const [name,p] of Object.entries(r.models)){
   tally(group[name]??=count(),{...p,rank11to20:p.all120.slice(10,20)},r.actual);
   if(r.models.GplusOfficial)tally((group.paired??={})[name]??=count(),{...p,rank11to20:p.all120.slice(10,20)},r.actual);
  }
 }
}
for(const [label,g] of Object.entries(aggregate)){
 const compact=q=>{assert.equal(q.hist.reduce((a,b)=>a+b,0),q.n);assert.equal(q.top[120],q.n);return {n:q.n,top:q.top,meanRank:q.rankSum/q.n,medianRank:q.hist.findIndex((_,i)=>q.hist.slice(0,i+1).reduce((a,b)=>a+b,0)>=q.n/2)+1,middle31to77:q.middle31to77,lower74to120:q.lower74to120};};
 console.log('AXIS_RANK120_SUMMARY '+JSON.stringify({label,G:compact(g.G),GplusOfficial:g.GplusOfficial?compact(g.GplusOfficial):null,paired:g.paired?Object.fromEntries(Object.entries(g.paired).map(([k,v])=>[k,compact(v)])):null}));
}
const groups={};
function addDiag(q,r){
 const f=r.features,a=r.actual;
 q.n++;q.highWinnerOuter+=+(a[0]>=4);q.actualOuterTwo+=+(a.filter(b=>b>=4).length>=2);q.boat1Winner+=+(a[0]===1);
 for(let j=0;j<3;j++){q.rawRank[j][f.rawRank[j]-1]++;q.gRank[j][f.gRank[j]-1]++;q.actualBoat[j][a[j]-1]++;q.noPositionSupport[j]+=+(f.posSupport[j]===0);q.supportSum[j]+=f.posSupport[j];q.firstPossibleSum[j]+=f.firstPossible[j];}
 q.noAnyPositionSupport+=+f.posSupport.some(n=>n===0);
 q.beforeKnown+=+f.beforeKnown;q.averageSTKnown+=+f.meanSTKnown;
 for(const [k,v] of Object.entries(f.conditions)){const c=q.conditions[k]??={yes:0,no:0,unknown:0};c[v===null?'unknown':v?'yes':'no']++;}
}
const blank=()=>({n:0,highWinnerOuter:0,actualOuterTwo:0,boat1Winner:0,rawRank:Array.from({length:3},()=>Array(6).fill(0)),gRank:Array.from({length:3},()=>Array(6).fill(0)),actualBoat:Array.from({length:3},()=>Array(6).fill(0)),noPositionSupport:[0,0,0],supportSum:[0,0,0],firstPossibleSum:[0,0,0],noAnyPositionSupport:0,beforeKnown:0,averageSTKnown:0,conditions:{}});
const byVenue={},byDate={};
for(const q of Object.values(days))for(const r of q.detail??[]){
 const label=(r.payout>=3000?'high':'low')+(r.models.G.rank<=47?'Hit':'Miss');
 addDiag(groups[label]??=blank(),r);
 const v=byVenue[r.venue]??={};addDiag(v[label]??=blank(),r);
 const d=byDate[r.date]??={};addDiag(d[label]??=blank(),r);
}
assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.n])),{lowHit:274,highHit:133,highMiss:59,lowMiss:11}); // order independent
for(const [label,g] of Object.entries(groups)){
 for(const a of [...g.rawRank,...g.gRank,...g.actualBoat])assert.equal(a.reduce((s,n)=>s+n,0),g.n);
 for(const c of Object.values(g.conditions))assert.equal(c.yes+c.no+c.unknown,g.n);
 console.log('AXIS_INVERSE47_GROUP '+JSON.stringify({label,...g}));
}
console.log('AXIS_INVERSE47_VENUES '+JSON.stringify(Object.fromEntries(Object.entries(byVenue).map(([v,g])=>[v,Object.fromEntries(Object.entries(g).map(([k,x])=>[k,x.n]))]))));
console.log('AXIS_INVERSE47_DAYS '+JSON.stringify(Object.fromEntries(Object.entries(byDate).map(([d,g])=>[d,Object.fromEntries(Object.entries(g).map(([k,x])=>[k,x.n]))]))));
const result={groups,byVenue,byDate,aggregate,scope:'477_reference_not_original_434',methods:METHODS,days,promotionAllowed:false,limits:'G/G+ reference recalculation only, no original frozen tickets. G+ official before data with average ST substitutions, no external recent. Rank is full 120-order score ordering, not the filtered main+upset list. No post-hoc band selection or deployment. 47/48 are retrospective cutoffs; not a payout probability. Seven G2-family slots unavailable: historical version/date and motor/TRACE evidence constraints. No ROI claim; high payout is outcome only. Position support and feature distributions are descriptive on previously examined races, not prospective probability. No correction fit.'};
fs.writeFileSync(RUNNER_TEMP+'/nine-payout-inverse47.json',JSON.stringify(result),{flag:'wx'});
