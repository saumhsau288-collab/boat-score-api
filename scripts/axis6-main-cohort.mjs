import assert from 'node:assert/strict';
// Validate archived category membership; never regenerate rankings.
export function savedMainCohort(index,morning){
 const invalid=reason=>({status:'unavailable',reason,keys:new Set()});
 if(morning?.date!==index.date||morning.categoryEvidenceVersion!==2||!['completed','incomplete'].includes(morning.status))return invalid('unverified_archive');
 const picks=morning.categories?.main;
 if(!Array.isArray(picks)||picks.length===0||picks.length>20)return invalid('invalid_category_size');
 const keys=new Set();
 for(const p of picks){
  const key=p.venue+':'+p.race,slot=index.venues[p.venue]?.races[p.race],row=slot?.morning;
  if(keys.has(key)||!row||row.collectionPhase==='outside_morning_window'||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||p.date!==index.date||p.category!=='main'||p.capturedAt!==row.capturedAt||p.deadlineAt!==row.deadlineAt)return invalid('category_identity_mismatch');
  const c=Date.parse(p.capturedAt),d=Date.parse(p.deadlineAt);
  if(!Number.isFinite(c)||!Number.isFinite(d)||c>=d)return invalid('invalid_capture');
  const src=p.rankingMethod==='morning_new_local_10_4_v1'?row.morningNew:row;
  if(!Array.isArray(src?.rankedScores)||src.rankedScores.length!==6||!Array.isArray(src.predictedOrder)||JSON.stringify(src.predictedOrder)!==JSON.stringify(p.predictedOrder)||JSON.stringify(src.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>({boat:x.boat,score:x.score})))!==JSON.stringify(p.rankedScores))return invalid('category_evidence_mismatch');
  keys.add(key);
 }
 return {status:'verified_saved_list',keys,selected:keys.size,archiveStatus:morning.status,scope:'latest_archived_morning_category_not_exact_0800_snapshot'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',scores=Array.from({length:6},(_,i)=>({boat:i+1,score:60-i}));
 const row={date,venue:21,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z',rankedScores:scores,predictedOrder:[1,2,3,4,5,6]};
 const pick={...row,category:'main'};
 const index={date,venues:{21:{races:{1:{morning:row}}}}};
 const m={date,status:'incomplete',categoryEvidenceVersion:2,categories:{main:[pick]}};
 assert.equal(savedMainCohort(index,m).selected,1);
 assert.equal(savedMainCohort(index,{...m,categories:{main:[pick,pick]}}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,status:'partial'}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...pick,capturedAt:'invalid'}]}}).status,'unavailable');
 console.log('AXIS_MAIN_COHORT_FIXTURE passed');
}
