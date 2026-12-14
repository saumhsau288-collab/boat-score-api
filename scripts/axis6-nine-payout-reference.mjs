// Historical nine-slot audit. Only exact callable models with archived inputs.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const METHODS=['G','GplusOfficial','G2','G2before','G2weather','G2integrated','G2trace','G2beforeTrace','G2integratedTrace'];
const source=fs.readFileSync('worker.js','utf8');
const file='./.axis-nine-payout-'+process.pid+'.mjs';
fs.writeFileSync(file,source+'\nexport {rankFrozenResearchG,rankResearchGPlus,yellowStartValid};\n',{flag:'wx'});
let worker;try{worker=await import(pathToFileURL(process.cwd()+'/'+file).href)}finally{fs.unlinkSync(file)}
const {rankFrozenResearchG,rankResearchGPlus,yellowStartValid}=worker;
const perm=(xs,n)=>Array.isArray(xs)&&xs.length===n&&new Set(xs).size===n&&xs.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const key=r=>r.venue+':'+r.race;
const validP=p=>p?.main?.length===10&&p?.upset?.length===4&&[...p.main,...p.upset].every(x=>perm(x,3))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===14;
const count=()=>({n:0,first:0,second:0,third:0,exact:0,main:0,upset:0,either:0});
function tally(q,p,actual){assert.ok(validP(p));q.n++;const h=x=>x.some(t=>t.join('-')===actual.join('-'));for(const [j,k] of ['first','second','third'].entries())q[k]+=+(p.main[0][j]===actual[j]);q.exact+=+(p.main[0].join('-')===actual.join('-'));q.main+=+h(p.main);q.upset+=+h(p.upset);q.either+=+h([...p.main,...p.upset]);}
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
  out.detail.push({date,venue:r.venue,race:r.race,actual:a,payout:pay.yen,models:Object.fromEntries(Object.entries(models).map(([m,p])=>[m,{main:p.main,upset:p.upset}]))});
 }
 return out;
}
const s=Array.from({length:6},(_,i)=>({boat:i+1,score:60-i*3}));
assert.ok(validP(rankFrozenResearchG(s,'fixed_20261204_boat1_15_adj5_v2')));
assert.ok(validP(rankResearchGPlus({rankedScores:s,raceCard:{statsByBoat:[]}},null)));
console.log('AXIS_PAYOUT_NINE_FIXTURE passed');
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
 console.log('AXIS_PAYOUT_NINE_DAY '+JSON.stringify({date,n:q.n,bands:q.bands,missing:q.missing}));
}
const result={scope:'477_reference_not_original_434',methods:METHODS,days,promotionAllowed:false,limits:'G/G+ reference recalculation only, no original frozen tickets. G+ official before data with average ST substitutions, no external recent. First/second/third refer to first candidate. Seven G2-family slots unavailable: historical version/date and motor/TRACE evidence constraints. No ROI claim; high payout is outcome only.'};
fs.writeFileSync(RUNNER_TEMP+'/nine-payout-reference.json',JSON.stringify(result),{flag:'wx'});
