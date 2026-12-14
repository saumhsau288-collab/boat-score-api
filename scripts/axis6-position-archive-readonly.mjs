// Explicitly invoked in the existing preview research environment only.
// GET known archive keys, evaluate in a private temporary directory, emit
// aggregate diagnostics only. No archive writes, deployments or raw uploads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
const {ACCOUNT,TOKEN,KV,POSITION_START,POSITION_CUT,POSITION_END}=process.env;
function day(d){assert.match(d||'',/^20\d{6}$/);const t=Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00Z');assert.ok(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10).replaceAll('-','')===d);return t;}
const start=day(POSITION_START),cut=day(POSITION_CUT),end=day(POSITION_END);
const now=Date.now(),asOf=new Date(now).toISOString();
const today=new Date(now+32400000).toISOString().slice(0,10).replaceAll('-','');
assert.ok(POSITION_START>='20261210'&&start<cut&&cut<=end&&end-start<=6*86400000&&POSITION_END<=today,'fixed window invalid');
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
async function read(key){
 const r=await fetch(root+encodeURIComponent(key),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(r.status===404)return null;
 if(!r.ok)throw Error('archive read HTTP '+r.status);
 return await r.json();
}
const records=[],days=[];
for(let t=start;t<=end;t+=86400000){
 const date=new Date(t).toISOString().slice(0,10).replaceAll('-','');
 const [m,b,r]=await Promise.all(['morning:','before-archive:v1:','result-archive:v1:'].map(k=>read(k+date)));
 const rows=m?.date===date&&Array.isArray(m.records)?m.records:[];
 const counts=new Map();for(const row of rows){const k=row?.venue+':'+row?.race;counts.set(k,(counts.get(k)||0)+1);}
 const d={date,source:rows.length,invalid:0,missingResultArchive:0,excluded:0,pending:0,readCandidates:0,beforePresent:0,snapshotPresent:0,legacyPairPresent:0};
 const ready=[];
 for(const row of rows){
  const k=row?.venue+':'+row?.race;
  if(row?.date!==date||counts.get(k)!==1||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12){d.invalid++;continue;}
  if(r?.date!==date||!r.records||!r.exclusions){d.missingResultArchive++;continue;}
  const result=r.records[k]??null,exclusion=r.exclusions[k]??null;
  if(exclusion!==null||result?.refundStatus==='yes'){d.excluded++;continue;}
  if(!result||result.refundStatus!=='none'||result.verified!==true||!Number.isFinite(Date.parse(row.deadlineAt))||Date.parse(row.deadlineAt)>now){d.pending++;continue;}
  ready.push({row,result,exclusion,k});
 }
 for(let i=0;i<ready.length;i+=6){
  const batch=await Promise.all(ready.slice(i,i+6).map(async ({row,result,exclusion,k})=>{
   const before=b?.date===date?b.records?.[k]??null:null;
   const [snapshot,legacyPair]=await Promise.all([read('g2-before-frozen:v1:'+date+':'+k),read('yellow-final:v2:'+date+':'+k+':pair')]);
   return {row,before,snapshot,legacyPair,result,exclusion};
  }));
  for(const q of batch){d.readCandidates++;d.beforePresent+=+(q.before!==null);d.snapshotPresent+=+(q.snapshot!==null);d.legacyPairPresent+=+(q.legacyPair!==null);records.push(q);}
 }
 assert.equal(d.source,d.invalid+d.missingResultArchive+d.excluded+d.pending+d.readCandidates);days.push(d);
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'axis-position-'));
try{
 const input=path.join(tmp,'bundle.json'),output=path.join(tmp,'report.json');
 const workerSha256=crypto.createHash('sha256').update(fs.readFileSync('worker.js')).digest('hex');
 fs.writeFileSync(input,JSON.stringify({schema:'axis6_position_research_v1',start:POSITION_START,cut:POSITION_CUT,end:POSITION_END,asOf,workerSha256,records}),{mode:0o600,flag:'wx'});
 const run=spawnSync(process.execPath,['scripts/axis6-g2-position-replay.mjs',input,output],{stdio:'ignore',timeout:240000});
 assert.equal(run.status,0,'offline evaluator failed; no raw data emitted');
 const result=JSON.parse(fs.readFileSync(output,'utf8'));
 const baseline='G2-G2-G2';
 const {mixAudit,...omissionReplay}=result.coverage.omissionReplay;
 const coverage={...result.coverage,omissionReplay};
 console.log('AXIS_POSITION_ARCHIVE_COVERAGE '+JSON.stringify({days,coverage,cut:result.cut,workerSha256,limits:result.limits}));
 for(const [mode,a] of Object.entries(mixAudit??{}))for(const [stratum,summary] of Object.entries(a.summary??{}))console.log('AXIS_OMISSION_MIX '+JSON.stringify({mode,stratum,...summary}));
 for(const g of result.report){
  const k=g.selectedFromEarlier;
  const native=Object.fromEntries(g.names.map(name=>{const id=[name,name,name].join('-');return [name,{train:g.train[id],test:g.test[id]}];}));
  console.log('AXIS_POSITION_NATIVE_COMPARISON '+JSON.stringify({name:g.name,scaleMode:g.scaleMode,native}));
  console.log('AXIS_POSITION_ARCHIVE_GROUP '+JSON.stringify({name:g.name,mixes:g.mixes,scaleMode:g.scaleMode,selectedFromEarlier:k,selectedPositionFromEarlier:g.selectedPositionFromEarlier,train:{base:g.train[baseline],selected:g.train[k]},test:{base:g.test[baseline],selected:g.test[k]},position:g.position,byVenue:g.byVenue,high:g.high,low:g.low}));
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
