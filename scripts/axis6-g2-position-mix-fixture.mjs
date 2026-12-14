// Offline research only: read the actual worker's seven G2 rank scores from an
// isolated temporary copy. No production source, KV, credentials or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export const METHODS=['G2','G2改','G2改・風波','G2改・統合','G2＋TRACE','G2改＋TRACE','G2改・統合＋TRACE'];
export const NINE_METHODS=[...METHODS,'G','G＋'];
const boats=[1,2,3,4,5,6],orders=boats.flatMap(a=>boats.filter(b=>b!==a).flatMap(b=>boats.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const key=o=>o.join('-');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function loadResearchWorker(source=fs.readFileSync('worker.js','utf8')){
 const marker="return {method:combinedTrial?'axis_g2_before_integrated_trace_trial_v1'";
 assert.equal(source.split(marker).length,2,'worker marker changed; stop');
 let modified=source.replace(marker,"return {researchPositionScores:values.map(x=>({boat:x.boat,z:x.z.slice()})),method:combinedTrial?'axis_g2_before_integrated_trace_trial_v1'");
 // Instrument only the temporary copy of the two legacy functions.
 // Retain the exact additive log-score terms and original sorted 120 orders.
 for(const [start,end,term,ret] of [
  ['function rankFrozenResearchG(', '// Preserve frozen prediction versions', 'Math.log((1-blend[j])*rank+blend[j]*(counts[j][boat]+2)/(965+12))','return {version,predictedOrder:'],
  ['function rankResearchGPlus(', 'function validResearchGPlus(', 'Math.log((1-blend[j])*rank+blend[j]*prior)','return {version:\'research_g_plus_v1\',rank11to20:']
 ]){
  const i=modified.indexOf(start),j=modified.indexOf(end,i);
  assert.ok(i>=0&&j>i,'legacy research marker changed');
  let part=modified.slice(i,j);
  const replace=(a,b)=>{assert.equal(part.split(a).length,2,'legacy instrumentation marker changed: '+a);part=part.replace(a,b);};
  replace(' const gap=',' const researchTerms={};\n const gap=');
  replace('return sum+'+term+';', 'const v='+term+';(researchTerms[boat]??=[])[j]=v;return sum+v;');
  replace(ret,ret.replace('return {','return {researchTerms,researchFullOrders:comb.map(x=>x.boats),'));
  modified=modified.slice(0,i)+part+modified.slice(j);
 }
 const temp=path.resolve('.axis-g2-position-research-'+process.pid+'.mjs');
 fs.writeFileSync(temp,modified+'\nexport {axisG2Projection,rankFrozenResearchG,rankResearchGPlus};\n',{flag:'wx'});
 try{return await import(pathToFileURL(temp).href);}finally{fs.unlinkSync(temp);}
}
export function extract(m,row,before){
 const p=m.axisG2Projection;
 const calls=[
  ()=>p(row,row.date,null,null,true),
  ()=>p(row,row.date,before,null,true),
  ()=>p(row,row.date,before,null,true,true),
  ()=>p(row,row.date,before,null,true,false,true),
  ()=>p(row,row.date,null,null,true,false,false,false,true),
  ()=>p(row,row.date,before,null,true,false,false,false,true),
  ()=>p(row,row.date,before,null,true,false,true,false,true)
 ];
 const models={};
 for(const [i,call] of calls.entries()){
  if(i!==0&&i!==4&&!before)continue;
  const q=call();if(!q||q.motorPolicy||q.stPolicy)continue;
  const z=q.researchPositionScores;
  assert.ok(Array.isArray(z)&&z.length===6&&new Set(z.map(x=>x.boat)).size===6&&z.every(x=>boats.includes(x.boat)&&x.z.length===3&&x.z.every(Number.isFinite)));
  const map=Object.fromEntries(z.map(x=>[x.boat,x.z]));
  models[METHODS[i]]={map,projection:q};
 }
 // Never use a missing method or approximate it with another one.
 for(const [name,q] of Object.entries(models)){
  const rank=rankMix(models,[name,name,name]);
  assert.deepEqual(rank,q.projection.scenarioOrders,'full120 parity '+name);
  assert.deepEqual(rank.slice(0,10),q.projection.main,'main parity '+name);
  assert.deepEqual(rank.slice(10).filter(o=>o[0]!==rank[0][0]).slice(0,10),q.projection.upset,'upset parity '+name);
 }
 return models;
}
export function rankMix(models,mix){
 assert.equal(mix.length,3);assert.ok(mix.every(k=>models[k]));
 const ranked=orders.map(o=>({o,score:o.reduce((s,b,j)=>s+models[mix[j]].map[b][j],0)})).sort((a,b)=>b.score-a.score||a.o.join('').localeCompare(b.o.join('')));
 assert.equal(new Set(ranked.map(x=>key(x.o))).size,120);return ranked.map(x=>x.o);
}
// Offline experimental adapter. The caller MUST independently validate
// archived G/G+ snapshots and timestamps before using real records.
export function extractLegacyResearch(m,row,evidence,version='fixed_20261204_boat1_15_adj5_v2'){
 assert.ok(['fixed_20261202_gap5_10_4_v1','fixed_20261204_boat1_15_adj5_v2'].includes(version));
 const models={};
 const g=m.rankFrozenResearchG(row.rankedScores,version);
 const plus=evidence?m.rankResearchGPlus(row,evidence,null):null;
 for(const [name,p] of [['G',g],['G＋',plus]]){
  if(!p)continue;
  assert.ok(boats.every(b=>p.researchTerms[b]?.length===3&&p.researchTerms[b].every(Number.isFinite)));
  models[name]={map:p.researchTerms,projection:p};
  const rank=rankMixNine(models,[name,name,name]);
  assert.deepEqual(rank,p.researchFullOrders,'legacy full120 parity '+name);
  assert.deepEqual(rank.slice(0,10),p.main,'legacy main10 parity '+name);
  const leader=name==='G'?p.predictedOrder[0]:p.rankedScores[0].boat;
  assert.deepEqual(rank.slice(10,20),p.rank11to20,'legacy rank11-20 parity '+name);
  assert.deepEqual(rank.slice(10).filter(o=>o[0]!==leader).slice(0,4),p.upset,'legacy native upset4 parity '+name);
 }
 return models;
}
// Explicit experimental convention: preserve the G+ pair term only when
// BOTH the kado and follower positions are assigned G+. Pure G+ is exact.
// No claim that different methods' log-score scales are calibrated.
export function rankMixNine(models,mix){
 assert.equal(mix.length,3);assert.ok(mix.every(k=>models[k]));
 const p=models['G＋']?.projection;
 const ranked=orders.map(o=>{
  let score=o.reduce((v,b,j)=>v+models[mix[j]].map[b][j],0);
  const a=o.indexOf(p?.kado),b=o.indexOf(p?.kadoFollower);
  if(a>=0&&a<2&&b>a&&mix[a]==='G＋'&&mix[b]==='G＋')score+=Math.log(p.kadoBasis==='confirmed'?1.15:1.075);
  assert.ok(Number.isFinite(score));
  return {o,score};
 }).sort((a,b)=>b.score-a.score||a.o.join('').localeCompare(b.o.join('')));
 assert.equal(new Set(ranked.map(x=>key(x.o))).size,120);
 return ranked.map(x=>x.o);
}
export function combinations(models){
 const names=METHODS.filter(k=>models[k]);
 // Deduplicate exact position-score equality ONLY, not correlated methods.
 const unique=[0,1,2].map(j=>names.filter((k,i)=>!names.slice(0,i).some(n=>same(boats.map(b=>models[n].map[b][j]),boats.map(b=>models[k].map[b][j])))));
 return {nominal:names.length**3,uniqueByPosition:unique,mixes:unique[0].flatMap(a=>unique[1].flatMap(b=>unique[2].map(c=>[a,b,c])))};
}
async function fixture(){
 const m=await loadResearchWorker();
 const date='20261215',capturedAt='2026-12-14T23:30:00.000Z',deadlineAt='2026-12-15T01:00:00.000Z';
 const row={date,venue:11,race:1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt,deadlineAt,rankedScores:boats.map(boat=>({boat,score:62-boat*6})),predictedOrder:boats,raceCard:{statsByBoat:boats.map(boat=>({boat,nationwide:{winRate:7.8-boat*.6,secondPlaceRate:40,thirdPlaceRate:60},local:{winRate:7.6-boat*.5},motor:{secondPlaceRate:29+boat*4},averageST:.12+boat*.01})),racers:boats.map(boat=>({boat,name:'試験選手'+boat}))},morningRecent:{version:1,status:'verified',capturedAt:'2026-12-14T23:29:00.000Z',rows:boats.map(boat=>({boat,name:'試験選手'+boat,runs:50,counts:[boat*2,10,8,8,8,16-boat*2]}))}};
 const before={date,venue:11,race:1,capturedAt:'2026-12-15T00:50:00.000Z',deadlineAt,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 // Clock override is restricted to synthetic future-dated fixture; no real data.
 const now=Date.now;Date.now=()=>Date.parse('2026-12-15T00:51:00.000Z');
 try{
  const models=extract(m,row,before);assert.equal(Object.keys(models).length,7);
  for(const b of boats)for(const j of [1,2])assert.equal(models[METHODS[1]].map[b][j],models[METHODS[2]].map[b][j]);
  const q=combinations(models);assert.equal(q.nominal,343);assert.ok(q.mixes.length<=252);
  for(const mix of q.mixes){const r=rankMix(models,mix);assert.equal(r.length,120);assert.ok(r.every(o=>new Set(o).size===3));}
  const legacy=extractLegacyResearch(m,row,{before,recent:row.morningRecent});
  assert.deepEqual(Object.keys(legacy),['G','G＋']);
  const all={...models,...legacy};let nineCount=0;
  for(const a of NINE_METHODS)for(const b of NINE_METHODS)for(const c of NINE_METHODS){
   const mix=[a,b,c],r=rankMixNine(all,mix);assert.equal(r.length,120);assert.ok(r.every(o=>new Set(o).size===3));
   if(mix.every(k=>METHODS.includes(k)))assert.deepEqual(r,rankMix(models,mix));
   nineCount++;
  }
  assert.equal(nineCount,729);
  // Force a strong verified kado; verify a nonzero pair term and exact native replay.
  const strong=structuredClone(row);strong.rankedScores=strong.rankedScores.map(x=>({...x,score:x.boat===4?100:x.score}));
  const verified=structuredClone(before);verified.start.rows=verified.start.rows.map(x=>({...x,startStyle:x.course<=3?'S':'D',startStyleVerified:true}));
  const pair=extractLegacyResearch(m,strong,{before:verified,recent:strong.morningRecent})['G＋'];
  assert.equal(pair.projection.kado,4);assert.equal(pair.projection.kadoFollower,5);assert.equal(pair.projection.kadoBasis,'confirmed');
  assert.deepEqual(Object.keys(extractLegacyResearch(m,row,null)),['G']);
  console.log('AXIS_NINE_POSITION_MIX_FIXTURE '+JSON.stringify({methods:NINE_METHODS,nominal:nineCount,fullRankParity:9,confirmedPair:true,scope:'synthetic only; raw scales not calibrated; no real archive parity'}));
  const noTrace=structuredClone(row);delete noTrace.morningRecent;
  const reduced=extract(m,noTrace,before);assert.equal(Object.keys(reduced).length,4);
  const noBefore=extract(m,row,null);assert.equal(Object.keys(noBefore).length,2);
  const late=extract(m,row,{...before,capturedAt:deadlineAt});assert.equal(Object.keys(late).length,2);
  const noMotor=structuredClone(row);noMotor.raceCard.statsByBoat[0].motor.secondPlaceRate=0;assert.equal(Object.keys(extract(m,noMotor,before)).length,0);
  console.log('AXIS_G2_POSITION_MIX_FIXTURE '+JSON.stringify({methods:Object.keys(models),fullRankParity:7,nominal:q.nominal,uniqueByPosition:q.uniqueByPosition.map(x=>x.length),uniqueMixes:q.mixes.length,missingTrace:Object.keys(reduced).length,missingBefore:Object.keys(noBefore).length,lateBefore:Object.keys(late).length,missingMotor:0,scope:'synthetic only; no live evidence or measured accuracy'}));
 }finally{Date.now=now;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await fixture();
