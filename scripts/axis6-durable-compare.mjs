import assert from 'node:assert/strict';
const {CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET}=process.env;
assert.ok(CF_ACCESS_CLIENT_ID&&CF_ACCESS_CLIENT_SECRET,'Access service credentials unavailable');
const root='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const allowed=new Set(['absent','invalid','noG','baseMismatch','saved']);
for(const [date,venue] of [['20261202',6],['20261202',1],['20261203',6],['20261203',2],['20261204',8]]){
 const url=new URL('/api/research/g-storage-audit',root);url.searchParams.set('date',date);url.searchParams.set('venue',String(venue));
 try{
  const r=await fetch(url,{headers:{'CF-Access-Client-Id':CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':CF_ACCESS_CLIENT_SECRET,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(45000)});
  if(!r.ok){await r.body?.cancel();console.log('AXIS_DURABLE_COMPARE '+JSON.stringify({date,venue,http:r.status,status:'unavailable'}));continue;}
  const d=await r.json();
  assert.ok(d.date===date&&d.venue===venue&&d.status==='ok'&&Array.isArray(d.records));
  const fields=['independentDurable','independentKV','pairDurable','pairKV'];
  const records=d.records.map(x=>{assert.ok(Number.isInteger(x.race)&&x.race>=1&&x.race<=12&&fields.every(k=>allowed.has(x[k])));return {race:x.race,closed:x.closed===true,...Object.fromEntries(fields.map(k=>[k,x[k]])),independentMirrorPending:x.independentMirrorPending===true,pairMirrorPending:x.pairMirrorPending===true};});
  console.log('AXIS_DURABLE_COMPARE '+JSON.stringify({date,venue,status:'ok',scope:'verified_morning_rows_only',pairMeaning:'embedded_G_only',records}));
 }catch(e){console.log('AXIS_DURABLE_COMPARE '+JSON.stringify({date,venue,status:'unavailable',errorType:e?.name==='TimeoutError'?'timeout':'request_or_schema_failure'}));}
}
