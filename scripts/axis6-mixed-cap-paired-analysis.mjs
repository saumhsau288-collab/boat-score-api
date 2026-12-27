// Compare only the immutable cohort; no result-dependent selection or plan mutation.
import assert from 'node:assert/strict';
import {summarizeShadow} from './axis6-shadow-settlement-core.mjs';
function flatten(plan){
 const rows=new Map();
 for(const [category,group] of Object.entries(plan.categories))for(const row of group.rows){
  assert.ok(!rows.has(row.raceId));assert.equal(row.raceId,row.baseline.raceId);assert.equal(row.raceId,row.candidate.raceId);
  compareIdentity(row.baseline,row.candidate);
  rows.set(row.raceId,{...row,category});
 }
 return rows;
}
function compareIdentity(a,b){
 assert.equal(a.raceId,b.raceId);assert.equal(a.status,b.status);assert.equal(a.reason,b.reason);
 assert.deepEqual(a.actual,b.actual);assert.equal(a.payout,b.payout);
}
function delta(pairs){
 for(const [a,b] of pairs)compareIdentity(a,b);
 const graded=pairs.filter(([a])=>a.status==='graded');
 return {selected:pairs.length,graded:graded.length,pending:pairs.filter(([a])=>a.status==='pending').length,
  excluded:pairs.filter(([a])=>a.status==='excluded').length,
  before:summarizeShadow(pairs.map(([a])=>a)),after:summarizeShadow(pairs.map(([,b])=>b)),
  gained:graded.filter(([a,b])=>!a.hit&&b.hit).length,lost:graded.filter(([a,b])=>a.hit&&!b.hit).length,
  payoutDelta:graded.length?graded.reduce((sum,[a,b])=>sum+b.returned-a.returned,0):null};
}
export function compareMixedPlans(plans){
 const ref=flatten(plans.reference),cand=flatten(plans.candidate);
 const shared=[...ref.keys()].filter(k=>cand.has(k));
 const onlyRef=[...ref.keys()].filter(k=>!cand.has(k)),onlyCand=[...cand.keys()].filter(k=>!ref.has(k));
 const common=shared.map(k=>[ref.get(k),cand.get(k)]);
 for(const [a,b] of common)compareIdentity(a.candidate,b.candidate);
 const transitions={};
 for(const [a,b] of common){
  const key=a.category+'->'+b.category;
  (transitions[key]??=[]).push([a,b]);
 }
 const subset=rows=>({
  categoryAndBaseOrderEffect:delta(rows.map(([a,b])=>[a.candidate,b.baseline])),
  slotEffect:delta(rows.map(([,b])=>[b.baseline,b.candidate])),
  totalEffect:delta(rows.map(([a,b])=>[a.candidate,b.candidate]))
 });
 const same=common.filter(([a,b])=>a.category===b.category),changed=common.filter(([a,b])=>a.category!==b.category);
 const sharedResult=subset(common);
 if(sharedResult.totalEffect.graded)assert.equal(sharedResult.categoryAndBaseOrderEffect.payoutDelta+sharedResult.slotEffect.payoutDelta,sharedResult.totalEffect.payoutDelta);
 const unique=(ids,map)=>({raceIds:ids,summary:summarizeShadow(ids.map(k=>map.get(k).candidate))});
 return {scope:'Common race IDs only for paired effect; category reassignment/base order effect separated from slot change. Selected-only races summarized separately. No result-based filtering except grading/exclusions.',
  counts:{reference:ref.size,candidate:cand.size,shared:shared.length,sameCategory:same.length,changedCategory:changed.length,referenceOnly:onlyRef.length,candidateOnly:onlyCand.length},
  shared:sharedResult,sameCategory:subset(same),changedCategory:subset(changed),
  categoryTransitions:Object.fromEntries(Object.entries(transitions).map(([k,rows])=>[k,subset(rows)])),
  referenceOnly:unique(onlyRef,ref),candidateOnly:unique(onlyCand,cand),
  candidateAllSlotEffect:delta([...cand.values()].map(x=>[x.baseline,x.candidate]))};
}
