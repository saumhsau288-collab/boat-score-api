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
// Fixed sensitivity on second/third place priors and conditional boat-one bonus. Never write worker.js or saved picks.
const gEnd=source.indexOf('function rankResearchGPlus(',begin);
const gSection=source.slice(begin,gEnd);
const variants={};
for(const [name,oldText,newText] of [['secondPrior35','blend=[.35,.5,.5]','blend=[.35,.35,.5]'],['secondPrior65','blend=[.35,.5,.5]','blend=[.35,.65,.5]'],['thirdPrior35','blend=[.35,.5,.5]','blend=[.35,.5,.35]'],['thirdPrior65','blend=[.35,.5,.5]','blend=[.35,.5,.65]'],['conditionalBoat1Bonus8','x.boat===1?15:','x.boat===1?(raw.get(1)+5<Math.max(raw.get(4),raw.get(5),raw.get(6))&&rows.filter(y=>y.score>raw.get(1)).length>=3?8:15):']]){
 assert.equal(gSection.split(oldText).length,2);
 const shadow='./.axis-variant-'+name+'-'+process.pid+'.mjs';
 fs.writeFileSync(shadow,source.slice(0,begin)+gSection.replace(oldText,newText)+source.slice(gEnd)+'\nexport {rankFrozenResearchG};\n',{flag:'wx'});
 try{variants[name]=(await import(pathToFileURL(process.cwd()+'/'+shadow).href)).rankFrozenResearchG;}finally{fs.unlinkSync(shadow);}
}
const variantNames=Object.keys(variants);
const sensitivity={};
function sensitivityAdd(r,p,a,pay){
 const base=fullRank(p,a),band=pay>=3000?'high':'low',period=r.date<'20261207'?'earlier':'later';
 for(const [name,fn] of Object.entries(variants)){
  const rank=fullRank(fn(r.scores,'fixed_20261204_boat1_15_adj5_v2'),a);
  for(const label of [period+':'+band,'all:'+band,period+':all','all:all']){
   const q=(sensitivity[label]??={})[name]??={n:0,base10:0,new10:0,base47:0,new47:0,gain47:0,loss47:0,baseRankSum:0,newRankSum:0};
   q.n++;q.base10+=+(base<=10);q.new10+=+(rank<=10);q.base47+=+(base<=47);q.new47+=+(rank<=47);q.gain47+=+(base>47&&rank<=47);q.loss47+=+(base<=47&&rank>47);q.baseRankSum+=base;q.newRankSum+=rank;
  }
 }
}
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
  assert.ok(validP(models.G));out.n++;sensitivityAdd(r,models.G,a,pay.yen);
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
  out.detail.push({date,venue:r.venue,race:r.race,actual:a,payout:pay.yen,models:Object.fromEntries(Object.entries(models).map(([m,p])=>[m,{rank:fullRank(p,a),all120:p.all120,main:p.main,upset:p.upset}]))});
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
assert.equal(sensitivity['all:high'].secondPrior35.n,192);assert.equal(sensitivity['all:high'].secondPrior35.base47,133);
assert.equal(sensitivity['all:low'].thirdPrior35.n,285);assert.equal(sensitivity['all:low'].thirdPrior35.base47,274);
for(const [label,v] of Object.entries(sensitivity)){
 for(const q of Object.values(v))assert.equal(q.new47-q.base47,q.gain47-q.loss47);
 console.log('AXIS_INVERSE_POSITION_SENSITIVITY '+JSON.stringify({label,variants:v}));
}
const result={sensitivity,aggregate,scope:'477_reference_not_original_434',methods:METHODS,days,promotionAllowed:false,limits:'G/G+ reference recalculation only, no original frozen tickets. G+ official before data with average ST substitutions, no external recent. Rank is full 120-order score ordering, not the filtered main+upset list. No post-hoc band selection or deployment. 47/48 are retrospective cutoffs; not a payout probability. Seven G2-family slots unavailable: historical version/date and motor/TRACE evidence constraints. No ROI claim; high payout is outcome only. Fixed coefficient variants are exploratory, on previously examined dates; no independent validation or adoption.'};
fs.writeFileSync(RUNNER_TEMP+'/nine-payout-position-sensitivity.json',JSON.stringify(result),{flag:'wx'});
