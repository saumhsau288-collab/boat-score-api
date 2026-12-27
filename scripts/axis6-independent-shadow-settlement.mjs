import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const input=JSON.parse(await fs.readFile('shadow/shadow-input.json','utf8'));
const forecast=JSON.parse(await fs.readFile('shadow/shadow-forecast.json','utf8'));
assert.equal(input.date,forecast.date);assert.equal(forecast.date,'20261227');
const date=forecast.date,now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
const artifactUpload=Date.parse('2026-12-27T04:59:44.642Z'); // immutable artifact 17955563533
assert.ok(Date.parse(forecast.forecastAt)<=artifactUpload);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const r=await fetch(root+encodeURIComponent('result-archive:v1:'+date),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
assert.ok(r.ok||r.status===404,'result archive HTTP '+r.status);
const result=r.status===404?{date,records:{},exclusions:{}}:await r.json();
assert.equal(result.date,date);
let kmap=null;
if(today>date){
 const k=JSON.parse(await fs.readFile('official/course-results.json','utf8'));
 assert.deepEqual(k.dates,[date]);
 kmap=new Map(k.raceRecords.map(x=>[x.venue+':'+x.race,x]));
}
const inputs=new Map(input.races.map(x=>[x.id,x]));
const validOrder=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
function settle(p){
 const src=inputs.get(p.raceId);
 assert.ok(src&&src.deadlineAt===p.deadlineAt&&src.date===date);
 const deadline=Date.parse(p.deadlineAt);assert.ok(deadline>artifactUpload);
 assert.equal(p.orders.length,10);assert.equal(new Set(p.orders.map(o=>o.join('-'))).size,10);
 assert.ok(p.orders.every(o=>o.length===3&&new Set(o).size===3&&o.every(x=>Number.isInteger(x)&&x>=1&&x<=6)));
 const [d,v,r]=p.raceId.split(':'),venue=Number(v),race=Number(r),key=venue+':'+race;
 assert.equal(d,date);
 const base={raceId:p.raceId,deadlineAt:p.deadlineAt,orders:p.orders};
 if(now<deadline)return {...base,status:'pending',reason:'not_closed'};
 const f=result.records?.[key],e=result.exclusions?.[key];
 const identity=x=>x?.date===date&&x.venue===venue&&x.race===race;
 if(f&&!identity(f)||e&&!identity(e))return {...base,status:'pending',reason:'identity_mismatch'};
 if(f&&e)return {...base,status:'pending',reason:'conflicting_archive_records'};
 if(e||f?.refundStatus==='yes'||f?.refundStatus==='refund'||f?.excluded===true||f?.excludedBoats?.length)
  return {...base,status:'excluded',reason:'refund_or_incident'};
 if(!f)return {...base,status:'pending',reason:'no_saved_result'};
 if(f.verified!==true||f.refundStatus!=='none'||!validOrder(f.finishOrder))
  return {...base,status:'pending',reason:'unverified_or_nonstandard_result'};
 if(kmap){
  const k=kmap.get(key);
  if(!k||k.rows.length!==6||!k.rows.every(([finish,boat,course,id])=>f.finishOrder[finish-1]===boat&&src.players.find(y=>y.boat===boat)?.id===String(id)))
   return {...base,status:'pending',reason:'official_K_identity_or_finish_mismatch'};
 }
 const actual=f.finishOrder.slice(0,3),pay=f.payouts?.length===1?f.payouts[0]:null;
 if(pay?.combination!==actual.join('-')||!Number.isSafeInteger(pay?.yen)||pay.yen<=0)
  return {...base,status:'pending',reason:'unverified_payout'};
 const hit=p.orders.some(o=>o.every((v,i)=>v===actual[i]));
 return {...base,status:'graded',actual,payout:pay.yen,hit,returned:hit?pay.yen:0};
}
function summary(rows){
 const graded=rows.filter(x=>x.status==='graded'),hits=graded.filter(x=>x.hit);
 const returned=hits.reduce((v,x)=>v+x.returned,0),n=graded.length,largest=Math.max(0,...hits.map(x=>x.returned));
 return {selected:rows.length,graded:n,pending:rows.filter(x=>x.status==='pending').length,
         excluded:rows.filter(x=>x.status==='excluded').length,hits:hits.length,high4000Hits:hits.filter(x=>x.payout>=4000).length,
         high8000Hits:hits.filter(x=>x.payout>=8000).length,returned,
         hitRate:n?100*hits.length/n:null,returnIndex:n?100*returned/(1000*n):null,
         returnIndexExLargest:n?100*(returned-largest)/(1000*n):null};
}
const methods={};
for(const [name,model] of Object.entries(forecast.selected)){
 methods[name]={};
 for(const [k,orders] of Object.entries(model.orders)){
  assert.equal(new Set(orders.map(x=>x.raceId)).size,orders.length);
  const rows=orders.map(settle);methods[name][k]={summary:summary(rows),rows};
 }
}
const report={date,sourceArtifact:17955563533,forecastAt:forecast.forecastAt,artifactUploadedAt:new Date(artifactUpload).toISOString(),
 auditAt:new Date(now).toISOString(),verification:kmap?'official_K_plus_verified_archive':'verified_archive_provisional',
 final:kmap!==null&&Object.values(methods).every(m=>Object.values(m).every(x=>x.summary.pending===0)),
 scope:'Immutable pre-deadline forecasts; no regeneration. Exclusions separate; return denominator graded races only, not selected. Partial day is provisional and not full-day performance.',methods};
await fs.writeFile('shadow-settlement.json',JSON.stringify(report,null,2));
console.log('SHADOW_SETTLEMENT',JSON.stringify({...report,methods:Object.fromEntries(Object.entries(methods).map(([m,ks])=>[m,Object.fromEntries(Object.entries(ks).map(([k,v])=>[k,v.summary]))]))}));
