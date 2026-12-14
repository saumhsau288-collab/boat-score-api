// Offline research only: read the actual worker's seven G2 rank scores from an
// isolated temporary copy. No production source, KV, credentials or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export const METHODS=['G2','G2改','G2改・風波','G2改・統合','G2＋TRACE','G2改＋TRACE','G2改・統合＋TRACE'];
const boats=[1,2,3,4,5,6],orders=boats.flatMap(a=>boats.filter(b=>b!==a).flatMap(b=>boats.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const key=o=>o.join('-');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function loadResearchWorker(source=fs.readFileSync('worker.js','utf8')){
 const marker="return {method:combinedTrial?'axis_g2_before_integrated_trace_trial_v1'";
 assert.equal(source.split(marker).length,2,'worker marker changed; stop');
 const modified=source.replace(marker,"return {researchPositionScores:values.map(x=>({boat:x.boat,z:x.z.slice()})),method:combinedTrial?'axis_g2_before_integrated_trace_trial_v1'");
 const temp=path.resolve('.axis-g2-position-research-'+process.pid+'.mjs');
 fs.writeFileSync(temp,modified+'\nexport {axisG2Projection};\n',{flag:'wx'});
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
  const noTrace=structuredClone(row);delete noTrace.morningRecent;
  const reduced=extract(m,noTrace,before);assert.equal(Object.keys(reduced).length,4);
  const noBefore=extract(m,row,null);assert.equal(Object.keys(noBefore).length,2);
  const late=extract(m,row,{...before,capturedAt:deadlineAt});assert.equal(Object.keys(late).length,2);
  const noMotor=structuredClone(row);noMotor.raceCard.statsByBoat[0].motor.secondPlaceRate=0;assert.equal(Object.keys(extract(m,noMotor,before)).length,0);
  console.log('AXIS_G2_POSITION_MIX_FIXTURE '+JSON.stringify({methods:Object.keys(models),fullRankParity:7,nominal:q.nominal,uniqueByPosition:q.uniqueByPosition.map(x=>x.length),uniqueMixes:q.mixes.length,missingTrace:Object.keys(reduced).length,missingBefore:Object.keys(noBefore).length,lateBefore:Object.keys(late).length,missingMotor:0,scope:'synthetic only; no live evidence or measured accuracy'}));
 }finally{Date.now=now;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await fixture();
