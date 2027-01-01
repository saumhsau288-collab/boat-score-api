import assert from 'node:assert/strict';
import {buildAdditionalExclusionAudit,categoryExclusionProbabilities,ADDITIONAL_EXCLUSION_POLICIES} from './axis6-category-exclusion.mjs';
import {favorite46Select} from './axis6-favorite-four-six.mjs';
// Replay fixture 20251205:11:11; roster IDs are test stand-ins, not actual racer identities.
const card=[[6.63,5.89,44.72,60.16,46.78,.14],[6.83,6.5,51.82,68.18,32.69,.13],[5.46,5.73,33.33,54.95,29.77,.17],[5.02,5.73,28.13,46.88,32.61,.17],[4.55,4.88,29.47,44.21,31.39,.18],[6.21,4.72,45.53,60.98,28.77,.16]];
const date='20251205',capturedAt='2025-12-05T06:00:00+09:00',deadlineAt='2025-12-05T14:00:00+09:00',now=Date.parse('2025-12-05T07:00:00+09:00');
const r={date,venue:11,race:11,capturedAt,deadlineAt,raceCard:{racers:card.map((_,i)=>({boat:i+1,racerId:String(4001+i)})),statsByBoat:card.map(([national,local,top2,top3,motor,averageST],i)=>({boat:i+1,racerId:String(4001+i),nationwide:{winRate:national,secondPlaceRate:top2,thirdPlaceRate:top3},local:{winRate:local},motor:{secondPlaceRate:motor},averageST}))}};
const sourceBefore=JSON.stringify(r),a=favorite46Select([r],date,now,()=>true);
const expected=[[1,2,3],[1,2,4],[1,3,2],[1,2,6],[1,2,5],[1,4,2],[1,6,2],[2,1,3],[1,3,4],[2,1,4],[2,3,1],[3,1,2]];
assert.equal(a.eligible,1);
assert.deepEqual(a.groups.four[0].orders,expected.slice(0,4));
assert.deepEqual(a.groups.six[0].orders,expected.slice(0,6));
assert.equal(a.categoryExclusionAudit.groups.four[0].status,'unvalidated');
assert.equal(a.categoryExclusionAudit.groups.six[0].status,'unvalidated');
assert.equal(a.categoryExclusionAudit.groups.four[0].candidateThreshold,.46564394029797845);
assert.equal(a.categoryExclusionAudit.groups.four[0].candidateFlag,a.categoryExclusionAudit.groups.four[0].score>=.46564394029797845);
assert.equal(a.categoryExclusionAudit.policyVersion,'axis6_exclusion_shadow_70_v2');
assert.ok(!('candidateThreshold' in a.categoryExclusionAudit.groups.six[0]));
const groups=Object.fromEntries(Object.entries(ADDITIONAL_EXCLUSION_POLICIES).map(([k,p])=>[k,[{venue:r.venue,race:r.race,capturedAt:k==='ichigeki'?undefined:capturedAt,deadlineAt,orders:expected.slice(0,p.points)}]]));
const before=JSON.stringify(groups),out=buildAdditionalExclusionAudit(groups,[r]);
for(const [k,p] of Object.entries(ADDITIONAL_EXCLUSION_POLICIES)){
 const v=out.groups[k][0];assert.equal(v.status,'unvalidated');assert.ok(v.score>=0&&v.score<=1);assert.equal(v.points,p.points);
 assert.ok(!('wouldExclude' in v)); assert.equal(buildAdditionalExclusionAudit({[k]:groups[k]},[r,r]).groups[k][0].status,'unavailable');
 assert.equal(buildAdditionalExclusionAudit({[k]:groups[k]},[]).groups[k][0].status,'unavailable');
 assert.equal(buildAdditionalExclusionAudit({[k]:groups[k]},[{...r,deadlineAt:'wrong'}]).groups[k][0].status,'unavailable');
}
assert.equal(JSON.stringify(groups),before);assert.equal(JSON.stringify(r),sourceBefore);
assert.equal(favorite46Select([r,r],date,now,()=>true).eligible,0);
console.log('AXIS6_ADDITIONAL_8_GROUPS_NO_FILTER_OK');
