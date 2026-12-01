import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Test the exact production function without fetching race results or deploying.
const source=fs.readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const start=source.indexOf('function buildMorningRaceInputs(');
const end=source.indexOf('\nfunction classifyDailyRaceCandidates(',start);
assert.ok(start>=0&&end>start,'Morning ranking implementation must be present');
const rankStart=source.indexOf('function rankTrifectaCandidates(');
const rankEnd=source.indexOf('\nfunction parseOfficialFinishOrder(',rankStart);
assert.ok(rankStart>=0&&rankEnd>rankStart,'Trifecta ranking implementation must be present');
const build=vm.runInNewContext(source.slice(rankStart,rankEnd)+'\n'+source.slice(start,end)+'\nbuildMorningRaceInputs;');
const base=[7,6.5,6,5.5,5,4.5].map((rate,i)=>({
 boat:i+1,nationwide:{winRate:rate},local:{winRate:rate},
 motor:{secondPlaceRate:30}
}));
const evaluate=rows=>build('20261122',1,1,{
 verified:true,statsVerified:true,statsByBoat:rows
});
const score=(out,boat)=>out.rankedScores.find(x=>x.boat===boat).score;
const baseline=evaluate(base);
assert.equal(baseline.ready,true);
const zero=evaluate(base.map((r,i)=>i===0?{...r,local:{winRate:0}}:r));
assert.equal(zero.ready,true);
assert.equal(zero.localMorning?.ready,true,'Local 0.00 must still permit local-only picks');
assert.ok(zero.localMorning?.nationalFallbackBoats?.includes(1),'Local 0.00 substitution must be disclosed');
assert.deepEqual(Array.from(zero.localMorning.predictedOrder),Array.from(baseline.localMorning.predictedOrder),'Local 0.00 must preserve equivalent national ranking');
assert.equal(score(zero,1),score(baseline,1),'Local zero must fall back to national rate');
const missing=evaluate(base.map((r,i)=>i===0?{...r,local:{winRate:null}}:r));
assert.equal(missing.ready,true);
assert.equal(missing.localMorning?.ready,true,'Missing local rate permits national substitution for that boat only');
assert.deepEqual(Array.from(missing.localMorning.nationalFallbackBoats),[1],'Missing local rate must identify the substituted boat');
assert.deepEqual(Array.from(missing.nationalFallbackBoats),[1]);
assert.deepEqual(Array.from(missing.localMorning.predictedOrder),Array.from(baseline.localMorning.predictedOrder));
const mixed=base.map((r,i)=>({...r,local:{winRate:i===0?null:i===5?9:r.local.winRate}}));
const mixedReference=mixed.map((r,i)=>i===0?{...r,local:{winRate:r.nationwide.winRate}}:r);
const mixedOut=evaluate(mixed),reference=evaluate(mixedReference);
assert.deepEqual(Array.from(mixedOut.nationalFallbackBoats),[1]);
assert.equal(JSON.stringify(mixedOut.rankedScores),JSON.stringify(reference.rankedScores),'Other boats retain their actual local rates in the average model');
assert.equal(JSON.stringify(mixedOut.localMorning.rankedScores),JSON.stringify(reference.localMorning.rankedScores),'Other boats retain their actual local rates in the local model');
assert.ok(score(mixedOut.localMorning,6)>score(baseline.localMorning,6),'Valid high local win rate must increase that boat score despite another boat missing');
assert.ok(score(mixedOut,6)>score(baseline,6),'Valid local rate must influence average score despite another boat missing');
const allMissing=evaluate(base.map(r=>({...r,local:{winRate:null}})));
assert.equal(allMissing.localMorning.ready,true);
assert.deepEqual(Array.from(allMissing.nationalFallbackBoats),[1,2,3,4,5,6]);
assert.equal(JSON.stringify(allMissing.rankedScores),JSON.stringify(baseline.rankedScores));
assert.equal(score(missing,1),score(baseline,1),'Missing local rate must fall back to national rate');
const reduced=evaluate(base.map((r,i)=>i===0?{...r,local:{winRate:1}}:r));
assert.equal(reduced.ready,true);
assert.ok(score(reduced,1)<score(baseline,1),'Nonzero local rate must affect the average');
for(const m of [baseline.localMorning,zero.localMorning,missing.localMorning,mixedOut.localMorning,allMissing.localMorning,reduced.localMorning]){
 assert.equal(m.ready,true);
 assert.equal(m.main.length,6);
 assert.equal(m.upset.length,6);
 assert.equal(new Set([...m.main,...m.upset].map(x=>x.join('-'))).size,12,'Each frame has twelve distinct selections');
}

const absentNational=evaluate(base.map((r,i)=>i===0?{...r,nationwide:{winRate:null}}:r));
assert.equal(absentNational.ready,false,'Missing national rate must not be invented');
console.log('Morning win-rate regression: zero local, missing local, valid average and missing national passed');
