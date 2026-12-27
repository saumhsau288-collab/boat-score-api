import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {settleShadowRace,summarizeShadow} from './axis6-shadow-settlement-core.mjs';
import {fillDirectResults} from './axis6-shadow-direct-result.mjs';
const local=process.argv.includes('--validate-only');
const input=JSON.parse(await fs.readFile('shadow/shadow-input.json','utf8'));
const original=JSON.parse(await fs.readFile('shadow-three-frozen.json','utf8'));
const frozen=JSON.parse(await fs.readFile('shadow-slot-frozen.json','utf8'));
const sourceCommit='d8418c0bb9cc71f2ba5a98825ca4d8cf16247e25';
const baselineCommit='dd6d6652083b536bc69eb7a9db8ddf6a2c9d673c';
const artifactUpload=Date.parse('2026-12-27T08:05:52Z');
const originalUpload=Date.parse('2026-12-27T05:42:11Z');
const date=frozen.date,now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
assert.equal(date,'20261227');assert.equal(input.date,date);assert.equal(original.date,date);
assert.equal(frozen.inputAsOf,input.asOf);assert.equal(original.inputAsOf,input.asOf);
assert.equal(frozen.sourceCommit,baselineCommit);assert.deepEqual(frozen.mismatch,[]);
assert.ok(Date.parse(frozen.forecastAt)<=artifactUpload&&Date.parse(frozen.forecastAt)>originalUpload);
assert.ok(Date.parse(original.forecastAt)<=originalUpload);
assert.deepEqual(Object.keys(frozen.selected).sort(),['hole','main','rough']);
const all=Object.values(frozen.selected).flat(),inputs=new Map(input.races.map(x=>[x.id,x]));
assert.equal(all.length,16);assert.equal(new Set(all.map(x=>x.raceId)).size,16);
const expected={main:7,hole:4,rough:5};
for(const [k,rows] of Object.entries(frozen.selected)){
 assert.equal(rows.length,expected[k]);assert.equal(rows.filter(x=>x.switched).length,3);
 const base=new Map(original.disjoint[k].map(x=>[x.raceId,x]));
 for(const r of rows){
  const b=base.get(r.raceId);assert.ok(b);
  assert.deepEqual(r.original,b.orders);assert.equal(r.deadlineAt,b.deadlineAt);
  assert.ok(Date.parse(r.deadlineAt)>artifactUpload);
  assert.ok([1,2,3].includes(r.slot));
  assert.equal(r.switched,JSON.stringify(r.original)!==JSON.stringify(r.alternative));
  const a=new Set(r.original.map(x=>x.join('-'))),c=new Set(r.alternative.map(x=>x.join('-')));
  assert.equal([...a].filter(x=>!c.has(x)).length,r.switched?1:0);
  assert.equal([...c].filter(x=>!a.has(x)).length,r.switched?1:0);
  for(const orders of [r.original,r.alternative])settleShadowRace({...r,orders},{inputs,result:{},date,now:artifactUpload,artifactUpload});
 }
}
console.log('FROZEN_SLOT_VALIDATED',JSON.stringify({selected:16,changed:9,unchanged:7,sourceCommit,baselineCommit}));
if(local)process.exit(0);
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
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
const forecast={selected:Object.fromEntries(Object.entries(frozen.selected).map(([k,rows])=>[k,{orders:{10:rows.map(r=>({...r,orders:r.original}))}}]))};
const direct=kmap?null:await fillDirectResults({forecast,inputs,result,date,now});
function summary(rows){
 const o=rows.map(r=>r.original),a=rows.map(r=>r.alternative);
 const graded=rows.filter(r=>r.original.status==='graded');
 const changed=rows.filter(r=>r.switched);
 const gained=graded.filter(r=>!r.original.hit&&r.alternative.hit),lost=graded.filter(r=>r.original.hit&&!r.alternative.hit);
 return {original:summarizeShadow(o),alternative:summarizeShadow(a),changed:changed.length,
  changedGraded:changed.filter(r=>r.original.status==='graded').length,
  gained:gained.length,lost:lost.length,
  payoutDelta:gained.reduce((s,r)=>s+r.alternative.returned,0)-lost.reduce((s,r)=>s+r.original.returned,0),
  high6000Hits:{original:o.filter(r=>r.hit&&r.payout>=6000).length,alternative:a.filter(r=>r.hit&&r.payout>=6000).length},
  pendingReasons:o.filter(r=>r.status==='pending').reduce((s,r)=>(s[r.reason]=(s[r.reason]||0)+1,s),{})};
}
const methods={};
for(const [name,rs] of Object.entries(frozen.selected)){
 const rows=rs.map(r=>{
  const settle=orders=>settleShadowRace({...r,orders},{inputs,result,kmap,date,now,artifactUpload});
  const o=settle(r.original),a=settle(r.alternative);
  assert.equal(o.status,a.status);assert.equal(o.reason,a.reason);assert.deepEqual(o.actual,a.actual);assert.equal(o.payout,a.payout);
  if(!r.switched)assert.equal(o.hit,a.hit);
  return {raceId:r.raceId,slot:r.slot,risk:r.risk,switched:r.switched,original:o,alternative:a};
 });
 methods[name]={summary:summary(rows),rows};
}
const rows=Object.values(methods).flatMap(m=>m.rows);
const report={date,sourceCommit,baselineCommit,sourceInputArtifact:17955563533,forecastAt:frozen.forecastAt,commitAt:new Date(artifactUpload).toISOString(),auditAt:new Date(now).toISOString(),
 verification:kmap?'official_K_plus_verified_archive':'archive_or_identity_verified_direct_provisional',direct,
 final:kmap!==null&&rows.every(r=>r.original.status!=='pending'),overall:summary(rows),changedOnly:summary(rows.filter(r=>r.switched)),methods};
await fs.writeFile('shadow-slot-settlement.json',JSON.stringify(report,null,2));
console.log('SHADOW_SLOT_SETTLEMENT',JSON.stringify({...report,methods:Object.fromEntries(Object.entries(methods).map(([k,v])=>[k,v.summary]))}));
