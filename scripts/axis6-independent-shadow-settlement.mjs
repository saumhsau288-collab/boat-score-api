import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {settleShadowRace,summarizeShadow} from './axis6-shadow-settlement-core.mjs';
import {fillDirectResults} from './axis6-shadow-direct-result.mjs';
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
const direct=kmap?null:await fillDirectResults({forecast,inputs,result,date,now});
const methods={};
for(const [name,model] of Object.entries(forecast.selected)){
 methods[name]={};
 for(const [k,orders] of Object.entries(model.orders)){
  assert.equal(new Set(orders.map(x=>x.raceId)).size,orders.length);
  const rows=orders.map(p=>settleShadowRace(p,{inputs,result,kmap,date,now,artifactUpload}));methods[name][k]={summary:summarizeShadow(rows),rows};
 }
}
const report={date,sourceArtifact:17955563533,forecastAt:forecast.forecastAt,artifactUploadedAt:new Date(artifactUpload).toISOString(),
 auditAt:new Date(now).toISOString(),verification:kmap?'official_K_plus_verified_archive':'archive_or_identity_verified_direct_provisional',direct,
 final:kmap!==null&&Object.values(methods).every(m=>Object.values(m).every(x=>x.summary.pending===0)),
 scope:'Immutable pre-deadline forecasts; no regeneration. Exclusions separate; return denominator graded races only, not selected. Partial day is provisional and not full-day performance.',methods};
await fs.writeFile('shadow-settlement.json',JSON.stringify(report,null,2));
console.log('SHADOW_SETTLEMENT',JSON.stringify({...report,methods:Object.fromEntries(Object.entries(methods).map(([m,ks])=>[m,Object.fromEntries(Object.entries(ks).map(([k,v])=>[k,v.summary]))]))}));
