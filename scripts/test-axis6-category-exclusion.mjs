import assert from 'node:assert/strict';
import fs from 'node:fs';
import {categoryExclusionDecision,buildCategoryExclusionAudit} from './axis6-category-exclusion.mjs';
const fixture=JSON.parse(fs.readFileSync(new URL('./axis6-category-exclusion-fixture.json',import.meta.url)));
let n=0,max=0;
for(const f of fixture){
 for(const [j,category] of ['main','hole','rough'].entries()){
  const d=categoryExclusionDecision(category,f.venue,f.race,f.raw,f.orders[category]);
  assert.ok(d,'expected valid historical fixture');max=Math.max(max,Math.abs(d.score-f.scores[j]));assert.ok(Math.abs(d.score-f.scores[j])<1e-10);assert.equal(d.wouldExclude,f.flags[j]);assert.equal(d.candidate70.status,'retrospective_only');if(category==='rough'){assert.equal(d.candidate70.flag,d.score>=d.candidate70.threshold&&d.candidate70.oneAbsent<=d.candidate70.oneAbsentMax);}else assert.equal(d.candidate70.flag,d.score>=d.candidate70.threshold);n++;
 }
}
const f=fixture[0],raw=f.raw,r={venue:f.venue,race:f.race,capturedAt:'a',deadlineAt:'b',raceCard:{racers:[1,2,3,4,5,6].map(boat=>({boat,racerId:String(4000+boat)})),statsByBoat:[1,2,3,4,5,6].map((boat,i)=>({boat,racerId:String(4000+boat),nationwide:{winRate:raw.nationalWin[i],secondPlaceRate:raw.nationalTwo[i],thirdPlaceRate:raw.nationalThree[i]},local:{winRate:raw.localWin[i],secondPlaceRate:raw.localTwo[i],thirdPlaceRate:raw.localThree[i]},motor:{secondPlaceRate:raw.motorTwo[i],thirdPlaceRate:raw.motorThree[i]},averageST:raw.ST[i]}))}};
const groups={main:[{...r,raceId:'test',orders:f.orders.main}],hole:[],rough:[]};const before=JSON.stringify(groups);
assert.equal(buildCategoryExclusionAudit(groups,[r]).groups.main[0].status,f.flags[0]?'would_exclude':'retain');
assert.equal(buildCategoryExclusionAudit(groups,[r,r]).groups.main[0].status,'unavailable');
assert.equal(buildCategoryExclusionAudit(groups,[]).groups.main[0].status,'unavailable');
assert.equal(buildCategoryExclusionAudit(groups,[{...r,raceCard:{...r.raceCard,statsByBoat:[null,...r.raceCard.statsByBoat.slice(1)]}}]).groups.main[0].status,'unavailable');
assert.equal(JSON.stringify(groups),before);
assert.equal(categoryExclusionDecision('main',f.venue,f.race,{...raw,ST:[null,...raw.ST.slice(1)]},f.orders.main),null);
console.log(JSON.stringify({checks:n,maxScoreDiff:max,missingDuplicateNoMutation:'PASS'}));
