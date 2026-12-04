import assert from 'node:assert/strict';
// Validate archived category membership; never regenerate rankings.
export function savedMainCohort(index,morning,{allowMissingTimes=false}={}){
 const invalid=reason=>({status:'unavailable',reason,keys:new Set()});
 if(morning?.date!==index.date||morning.categoryEvidenceVersion!==2||!['completed','incomplete'].includes(morning.status))return invalid('unverified_archive');
 const picks=morning.categories?.main;
 if(!Array.isArray(picks)||picks.length===0||picks.length>20)return invalid('invalid_category_size');
 const keys=new Set();let missingTimes=0;
 const parseTime=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(x)?Date.parse(x):NaN;
 const sameTime=(a,b)=>Number.isFinite(parseTime(a))&&parseTime(a)===parseTime(b);
 const describeTime=(a,b)=>({pick:a==null?'missing':Number.isFinite(parseTime(a))?'valid':'invalid',row:b==null?'missing':Number.isFinite(parseTime(b))?'valid':'invalid',equalInstant:sameTime(a,b)});
 for(const p of picks){
  const key=p.venue+':'+p.race,slot=index.venues[p.venue]?.races[p.race],row=slot?.morning;
  const checks={duplicate:!keys.has(key),row_present:!!row,phase:row?.collectionPhase!=='outside_morning_window',ready:row?.ready===true,official:row?.officialVerified===true,stats:row?.statsVerified===true,date:p.date===index.date,category:p.category==='main',capture:sameTime(p.capturedAt,row?.capturedAt)||(allowMissingTimes&&p.capturedAt==null),deadline:sameTime(p.deadlineAt,row?.deadlineAt)||(allowMissingTimes&&p.deadlineAt==null)};
  const failed=Object.keys(checks).filter(k=>!checks[k]);
  if(failed.length)return {...invalid('category_identity_mismatch:'+failed.join(',')),diagnostic:{venue:p.venue,race:p.race,capture:describeTime(p.capturedAt,row?.capturedAt),deadline:describeTime(p.deadlineAt,row?.deadlineAt)}};
  const c=parseTime(row.capturedAt),d=parseTime(row.deadlineAt);
  if(p.capturedAt==null||p.deadlineAt==null)missingTimes++;
  if(!Number.isFinite(c)||!Number.isFinite(d)||c>=d||[c,d].some(t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'')!==index.date))return invalid('invalid_capture');
  const src=p.rankingMethod==='morning_new_local_10_4_v1'?row.morningNew:row;
  const canonical=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x?.boat)).size===6&&a.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))?a.map(x=>({boat:x.boat,score:x.score})).sort((a,b)=>b.score-a.score||a.boat-b.boat):null;
  const expected=canonical(src?.rankedScores),actual=canonical(p.rankedScores);
  const orderMatch=!!expected&&JSON.stringify(src?.predictedOrder)===JSON.stringify(expected.map(x=>x.boat))&&JSON.stringify(p.predictedOrder)===JSON.stringify(src.predictedOrder);
  const scoreMatch=!!expected&&!!actual&&JSON.stringify(expected)===JSON.stringify(actual);
  if(!orderMatch||!scoreMatch)return {...invalid('category_evidence_mismatch'),diagnostic:{venue:p.venue,race:p.race,method:p.rankingMethod??'legacy',sourceScoresValid:!!expected,pickScoresValid:!!actual,pickScoresPresent:Array.isArray(p.rankedScores),pickOrderPresent:Array.isArray(p.predictedOrder),orderMatch,scoreMatch}};
  keys.add(key);
 }
 return {status:missingTimes?'reference_saved_list':'verified_saved_list',keys,selected:keys.size,missingTimes,archiveStatus:morning.status,scope:missingTimes?'saved_membership_score_link_only_selection_time_unverified':'latest_archived_morning_category_not_exact_0800_snapshot'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',scores=Array.from({length:6},(_,i)=>({boat:i+1,score:60-i}));
 const row={date,venue:21,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z',rankedScores:scores,predictedOrder:[1,2,3,4,5,6]};
 const pick={...row,category:'main'};
 const index={date,venues:{21:{races:{1:{morning:row}}}}};
 const m={date,status:'incomplete',categoryEvidenceVersion:2,categories:{main:[pick]}};
 assert.equal(savedMainCohort(index,m).selected,1);
 const offset={...pick,capturedAt:'2026-12-04T09:00:00+09:00',deadlineAt:'2026-12-04T10:00:00+09:00'};
 assert.equal(savedMainCohort(index,{...m,categories:{main:[offset]}}).selected,1);
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...pick,capturedAt:null}]}}).diagnostic.capture.pick,'missing');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...pick,deadlineAt:'2026-12-04T01:01:00Z'}]}}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[pick,pick]}}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,status:'partial'}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...pick,capturedAt:'invalid'}]}}).status,'unavailable');
 const missing={...pick,capturedAt:null,deadlineAt:null};
 assert.equal(savedMainCohort(index,{...m,categories:{main:[missing]}},{allowMissingTimes:true}).status,'reference_saved_list');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...missing,rankedScores:[]}]}},{allowMissingTimes:true}).status,'unavailable');
 assert.equal(savedMainCohort(index,{...m,categories:{main:[{...missing,deadlineAt:'2026-12-04T01:01:00Z'}]}},{allowMissingTimes:true}).status,'unavailable');
 console.log('AXIS_MAIN_COHORT_FIXTURE passed');
}
