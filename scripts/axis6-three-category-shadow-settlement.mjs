import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {settleShadowRace,summarizeShadow} from './axis6-shadow-settlement-core.mjs';
import {fillDirectResults} from './axis6-shadow-direct-result.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const input=JSON.parse(await fs.readFile('shadow/shadow-input.json','utf8'));
const frozen=JSON.parse(await fs.readFile('shadow-three-frozen.json','utf8'));
const date=frozen.date,now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
assert.equal(date,'20261227');assert.equal(input.date,date);assert.equal(frozen.inputAsOf,input.asOf);
const artifactUpload=Date.parse('2026-12-27T05:42:11Z'); // GitHub confirmed commit timestamp dd6d665...
assert.ok(Date.parse(frozen.forecastAt)<=artifactUpload);
assert.deepEqual(Object.keys(frozen.disjoint).sort(),['hole','main','rough']);
const all=Object.values(frozen.disjoint).flat();assert.equal(all.length,30);assert.equal(new Set(all.map(x=>x.raceId)).size,30);
assert.ok(all.every(x=>Date.parse(x.deadlineAt)>artifactUpload));
assert.ok(Object.values(frozen.disjoint).every(x=>x.length===10));
const forecast={selected:Object.fromEntries(Object.entries(frozen.disjoint).map(([k,orders])=>[k,{orders:{10:orders}}]))};
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const response=await fetch(root+encodeURIComponent('result-archive:v1:'+date),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
assert.ok(response.ok||response.status===404,'result archive HTTP '+response.status);
const result=response.status===404?{date,records:{},exclusions:{}}:await response.json();
assert.equal(result.date,date);
let kmap=null;
if(today>date){
 const k=JSON.parse(await fs.readFile('official/course-results.json','utf8'));
 assert.deepEqual(k.dates,[date]);kmap=new Map(k.raceRecords.map(x=>[x.venue+':'+x.race,x]));
}
const inputs=new Map(input.races.map(x=>[x.id,x]));
const direct=kmap?null:await fillDirectResults({forecast,inputs,result,date,now});
const methods={};
for(const [name,model] of Object.entries(forecast.selected)){
 const rows=model.orders[10].map(p=>settleShadowRace(p,{inputs,result,kmap,date,now,artifactUpload}));
 const summary=summarizeShadow(rows);
 methods[name]={summary:{...summary,high2000to5999Hits:rows.filter(r=>r.status==='graded'&&r.hit&&r.payout>=2000&&r.payout<6000).length,
   high6000Hits:rows.filter(r=>r.status==='graded'&&r.hit&&r.payout>=6000).length,
   pendingReasons:rows.filter(r=>r.status==='pending').reduce((a,r)=>(a[r.reason]=(a[r.reason]||0)+1,a),{})},rows};
}
const report={date,sourceCommit:'dd6d6652083b536bc69eb7a9db8ddf6a2c9d673c',sourceInputArtifact:17955563533,forecastAt:frozen.forecastAt,commitAt:new Date(artifactUpload).toISOString(),auditAt:new Date(now).toISOString(),
 verification:kmap?'official_K_plus_verified_archive':'archive_or_identity_verified_direct_provisional',direct,
 final:kmap!==null&&Object.values(methods).every(x=>x.summary.pending===0),methods};
await fs.writeFile('shadow-three-settlement.json',JSON.stringify(report,null,2));
console.log('SHADOW_THREE_SETTLEMENT',JSON.stringify({...report,methods:Object.fromEntries(Object.entries(methods).map(([k,v])=>[k,v.summary]))}));
