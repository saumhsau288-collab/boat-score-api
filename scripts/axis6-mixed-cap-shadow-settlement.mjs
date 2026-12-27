import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {settleShadowRace,summarizeShadow} from './axis6-shadow-settlement-core.mjs';
import {fillDirectResults} from './axis6-shadow-direct-result.mjs';
import {compareMixedPlans} from './axis6-mixed-cap-paired-analysis.mjs';
const input=JSON.parse(await fs.readFile('shadow/shadow-input.json','utf8'));
const frozen=JSON.parse(await fs.readFile('shadow-mixed-frozen.json','utf8'));
const commit='cc059fb9dc7e862e9df489293a4f6750c6e3cffc',artifactUpload=Date.parse('2026-12-27T08:48:09Z');
const date=frozen.date,now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
assert.equal(date,'20261227');assert.equal(input.date,date);assert.equal(frozen.inputAsOf,input.asOf);assert.equal(frozen.inputArtifact,17955563533);
assert.ok(Date.parse(frozen.forecastAt)<=artifactUpload);
const inputs=new Map(input.races.map(x=>[x.id,x]));
const eligible=[...inputs.values()].filter(x=>Date.parse(x.deadlineAt)>Date.parse(frozen.forecastAt)+8*60000).map(x=>x.id).sort();
assert.deepEqual(frozen.eligibleIds,eligible);assert.equal(frozen.eligible,eligible.length);assert.equal(frozen.cap,Math.min(10,Math.floor(eligible.length/3)));
assert.deepEqual(Object.keys(frozen.plans).sort(),['candidate','reference']);
assert.deepEqual(frozen.plans.reference.main,frozen.plans.candidate.main);
const forecast={selected:{}};
for(const [plan,groups] of Object.entries(frozen.plans)){
 assert.deepEqual(Object.keys(groups).sort(),['hole','main','rough']);
 const all=Object.values(groups).flat();assert.equal(new Set(all.map(x=>x.raceId)).size,3*frozen.cap);
 for(const [cat,rows] of Object.entries(groups)){
  assert.equal(rows.length,frozen.cap);
  assert.ok(rows.filter(x=>x.switched).length<=(plan==='candidate'&&cat!=='main'?3:0));
  for(const x of rows){
   assert.ok(eligible.includes(x.raceId));assert.ok(Date.parse(x.deadlineAt)>artifactUpload);
   assert.equal(x.switched,JSON.stringify(x.base)!==JSON.stringify(x.orders));
   assert.equal(x.base.filter(o=>!x.orders.some(q=>q.join('-')===o.join('-'))).length,x.switched?1:0);
   for(const orders of [x.base,x.orders])settleShadowRace({...x,orders},{inputs,result:{},date,now:artifactUpload,artifactUpload});
  }
  forecast.selected[plan+'/'+cat]={orders:{10:rows}};
 }
}
console.log('MIXED_FROZEN_VALIDATED',JSON.stringify({commit,eligible:frozen.eligible,cap:frozen.cap}));
if(process.argv.includes('--validate-only'))process.exit(0);
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const url='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/'+encodeURIComponent('result-archive:v1:'+date);
const response=await fetch(url,{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
assert.ok(response.ok||response.status===404,'result archive HTTP '+response.status);
const result=response.status===404?{date,records:{},exclusions:{}}:await response.json();assert.equal(result.date,date);
let kmap=null;
if(today>date){const k=JSON.parse(await fs.readFile('official/course-results.json','utf8'));assert.deepEqual(k.dates,[date]);kmap=new Map(k.raceRecords.map(x=>[x.venue+':'+x.race,x]));}
const direct=kmap?null:await fillDirectResults({forecast,inputs,result,date,now});
const evalRow=(x,orders)=>settleShadowRace({...x,orders},{inputs,result,kmap,date,now,artifactUpload});
function summary(rows){
 const v=summarizeShadow(rows);
 return {...v,high6000Hits:rows.filter(x=>x.hit&&x.payout>=6000).length,pendingReasons:rows.filter(x=>x.status==='pending').reduce((a,x)=>(a[x.reason]=(a[x.reason]||0)+1,a),{})};
}
const report={date,sourceCommit:commit,forecastAt:frozen.forecastAt,commitAt:new Date(artifactUpload).toISOString(),auditAt:new Date(now).toISOString(),
 verification:kmap?'official_K_plus_verified_archive':'archive_or_identity_verified_direct_provisional',direct,plans:{}};
for(const [name,groups] of Object.entries(frozen.plans)){
 const results={};let all=[],baseAll=[];
 for(const [cat,rs] of Object.entries(groups)){
  const rows=rs.map(x=>{
    const baseline=evalRow(x,x.base),candidate=evalRow(x,x.orders);
    assert.equal(baseline.status,candidate.status);assert.deepEqual(baseline.actual,candidate.actual);assert.equal(baseline.payout,candidate.payout);
    return {raceId:x.raceId,switched:x.switched,baseline,candidate};
  });
  const a=rows.map(x=>x.candidate),b=rows.map(x=>x.baseline);
  results[cat]={summary:summary(a),matchedBase:summary(b),gained:rows.filter(x=>x.candidate.hit&&!x.baseline.hit).length,lost:rows.filter(x=>x.baseline.hit&&!x.candidate.hit).length,rows};
  all.push(...a);baseAll.push(...b);
 }
 report.plans[name]={summary:summary(all),matchedBase:summary(baseAll),categories:results};
}
report.comparison=compareMixedPlans(report.plans);
assert.equal(report.comparison.counts.shared,23);
assert.equal(report.comparison.counts.changedCategory,8);
report.final=kmap!==null&&Object.values(report.plans).every(x=>x.summary.pending===0);
await fs.writeFile('shadow-mixed-settlement.json',JSON.stringify(report,null,2));
console.log('SHADOW_MIXED_SETTLEMENT',JSON.stringify({...report,plans:Object.fromEntries(Object.entries(report.plans).map(([k,v])=>[k,{...v,categories:Object.fromEntries(Object.entries(v.categories).map(([c,a])=>[c,{summary:a.summary,matchedBase:a.matchedBase,gained:a.gained,lost:a.lost}]))}]))}));
