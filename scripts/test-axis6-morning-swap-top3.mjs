import assert from 'node:assert/strict';
import model from './axis6-mixed-model-data.mjs';
import {FIT_POLICY,CALIBRATION} from './axis6-fit-live.mjs';
import {applyMorningSwapTop3,applyMorningSwapNext,buildSuppressComparison,validateMixedSnapshot,SUPPRESS_VERSION} from './axis6-mixed-selection.mjs';
const parse=s=>s.split(' ').map(t=>t.split('-').map(Number));
const original=parse('2-1-3 2-1-4 4-5-1 3-1-4 3-1-2 4-2-5 4-1-5 4-1-2 4-1-6 2-3-1');
const expected=parse('2-1-3 2-1-4 4-5-1 3-1-4 3-1-2 4-2-5 4-1-5 1-2-3 1-2-4 5-4-1');
assert.deepEqual(applyMorningSwapTop3(original),expected);
assert.deepEqual(original.slice(7),parse('4-1-2 4-1-6 2-3-1'));
const collision=original.map(x=>x.slice());collision[3]=[1,2,3];
const out=applyMorningSwapTop3(collision);
assert.deepEqual(out.slice(0,7),collision.slice(0,7));
assert.equal(out.length,10);assert.equal(new Set(out.map(x=>x.join('-'))).size,10);
assert.deepEqual(out.slice(7),parse('1-2-4 5-4-1 4-1-2'));
for(const n of [4,6])assert.deepEqual(applyMorningSwapTop3(original.slice(0,n)),original.slice(0,n));
// New rule preserves rank order and skips the existing 1-2-3, then uses rank 5.
assert.deepEqual(applyMorningSwapNext(original),expected);
assert.deepEqual(applyMorningSwapNext(collision).slice(7),parse('1-2-4 5-4-1 1-3-2'));
// A swapped candidate already present in the bottom three is also skipped.
const bottom=original.map(x=>x.slice());bottom[7]=[1,2,3];
assert.deepEqual(applyMorningSwapNext(bottom).slice(7),parse('1-2-4 5-4-1 1-3-4'));
// All swaps already present: no replacement, and no duplicate or missing ticket.
const closed=parse('1-2-3 2-1-3 1-3-4 3-1-4 2-3-5 3-2-5 4-5-6 5-4-6 1-5-2 5-1-2');
assert.deepEqual(applyMorningSwapNext(closed),closed);
const partial=closed.map(x=>x.slice());partial[8]=[6,2,4];
assert.deepEqual(applyMorningSwapNext(partial).slice(7),parse('2-6-4 1-5-2 5-4-6'));
for(const input of [original,collision,bottom,closed,partial]){
 const output=applyMorningSwapNext(input);
 assert.deepEqual(output.slice(0,7),input.slice(0,7));
 assert.equal(output.length,10);assert.equal(new Set(output.map(x=>x.join('-'))).size,10);
}
for(const n of [4,6])assert.deepEqual(applyMorningSwapNext(original.slice(0,n)),original.slice(0,n));
console.log('Morning swap legacy and next-candidate tests passed');

for(const c of ['main','hole','rough'])for(const input of [original,collision,bottom,closed,partial]){
 const before=JSON.stringify(input),x=buildSuppressComparison(input,c);
 assert.equal(JSON.stringify(input),before);assert.equal(x.fixed12.length,12);assert.equal(x.fixed14.length,14);assert.equal(x.adaptive14.length,14);
 assert.deepEqual(x.fixed12.slice(0,8),input.slice(0,8));assert.deepEqual(x.fixed14.slice(0,10),input);
 for(const list of [x.fixed12,x.fixed14,x.adaptive14])assert.equal(new Set(list.map(t=>t.join('-'))).size,list.length);
 const a=input.slice(8).every(t=>input.slice(0,8).some(z=>z[0]===t[0]&&z[1]===t[1]))?8:10;assert.equal(x.adaptiveBase,a);assert.deepEqual(x.adaptive14.slice(0,a),input.slice(0,a));
}
const duplicatedPair=parse('1-2-3 1-2-4 1-3-2 1-3-4 2-1-3 2-1-4 4-1-2 4-1-3 1-2-5 2-1-5');
assert.equal(buildSuppressComparison(duplicatedPair,'main').adaptiveBase,8);
assert.equal(buildSuppressComparison(original,'main').adaptiveBase,10);
assert.equal(buildSuppressComparison(original.slice(0,8),'hole'),null);
assert.equal(buildSuppressComparison(original,'other'),null);
console.log('Suppress comparison keeps the original tickets, exact counts, distinct candidates and correct switching gate');

const date='20270102',savedAt='2027-01-01T22:00:00.000Z',capturedAt='2027-01-01T21:00:00.000Z',deadlineAt='2027-01-02T05:00:00.000Z',now=Date.parse(savedAt);
const r={raceId:date+':01:1',venue:1,race:1,capturedAt,deadlineAt,score:1000,risk:0,switched:false,source:'unified_main',orders:applyMorningSwapNext(original),base:original,morningOriginalOrders:original,morningSwapVersion:'axis6_morning_swap_next_v2',suppressComparison:buildSuppressComparison(original,'main')};
const snap={version:'axis6_mixed_selection_shadow_v1',modelVersion:model.version,date,savedAt,collectionComplete:true,eligible:1,generalCount:0,groups:{main:[r],hole:[],rough:[]},policy:FIT_POLICY,legacySavedAt:{main:savedAt,hole:savedAt},collected:12,expected:12,gradeComplete:false,references:[],fitSelection:{version:CALIBRATION.version,date,trainingThrough:CALIBRATION.trainingThrough,trainingN:CALIBRATION.trainingN,profileRaces:4200,profileComplete:1,eligible:1,holeThreshold:CALIBRATION.holeThreshold,roughThreshold:CALIBRATION.roughThreshold,qualifying:{hole:0,rough:0}},suppressComparisonVersion:SUPPRESS_VERSION};
assert.ok(validateMixedSnapshot(snap,date,now));
const legacy=structuredClone(snap);delete legacy.suppressComparisonVersion;delete legacy.groups.main[0].suppressComparison;assert.ok(validateMixedSnapshot(legacy,date,now));
const changed=structuredClone(snap);changed.groups.main[0].suppressComparison.fixed12[0]=[6,5,4];assert.equal(validateMixedSnapshot(changed,date,now),null);
const missing=structuredClone(snap);delete missing.groups.main[0].suppressComparison;assert.equal(validateMixedSnapshot(missing,date,now),null);
const changedBase=structuredClone(snap);changedBase.groups.main[0].suppressComparison.adaptiveBase=8;assert.equal(validateMixedSnapshot(changedBase,date,now),null);
const badVersion=structuredClone(snap);badVersion.suppressComparisonVersion='unrecognized';assert.equal(validateMixedSnapshot(badVersion,date,now),null);
console.log('Frozen suppress comparison validation and old snapshot compatibility PASS');
