import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync('worker.js','utf8');
const extract=(name,end)=>{const i=source.indexOf('function '+name+'(');assert(i>=0);const j=source.indexOf(end,i);assert(j>i);return source.slice(i,j)};
const code='async '+extract('sendYellowEvidence','\nfunction yellowScoresValid')+extract('mergeBeforeinfoExhibition','// Short-lived per-isolate')+extract('extractOfficialExhibition','\nfunction extractOfficialBoatStats')+extract('applyVerifiedExhibitionAdjustment','\nfunction rankTrifectaCandidates')+extract('rankTrifectaCandidates','\nfunction parseOfficialFinishOrder');
const f=new Function('const verifiedBeforeinfoCache=new Map();const beforeinfoCacheKey=(...a)=>a.join(":");'+code+';return {extractOfficialExhibition,mergeBeforeinfoExhibition,writeSharedVerifiedBeforeinfo,readSharedVerifiedBeforeinfo,applyVerifiedExhibitionAdjustment,applyVerifiedStartAdjustment,rankServerYellowTrifectaCandidates,rankTrifectaCandidates}')();
const kv=new Map(),env={MORNING_KV:{get:async k=>kv.get(k),put:async(k,v)=>kv.set(k,v)}};
const key=['20261129',3,1];
const scores=Array.from({length:6},(_,i)=>({boat:i+1,score:30+i}));
const html=boats=>'<table>展示タイム チルト'+scores.map(x=>'<tr>'+[x.boat,'','選手'+x.boat,'',boats.includes(x.boat)?(6.6+x.boat*.05).toFixed(2):'','0'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
const first=f.extractOfficialExhibition(html([1,2,3,4,5]));
await f.writeSharedVerifiedBeforeinfo(env,...key,first,null);
const cached=await f.readSharedVerifiedBeforeinfo(env,...key);
assert.equal(cached.exhibition.rows.filter(x=>x.exhibitionTime!==null).length,5);
const merged=f.mergeBeforeinfoExhibition(cached.exhibition,f.extractOfficialExhibition(html([6])));
assert.equal(merged.verified,true);
await f.writeSharedVerifiedBeforeinfo(env,...key,merged,null);
const saved=await f.readSharedVerifiedBeforeinfo(env,...key);
assert.equal(saved.exhibition.verified,true);
for(const base of [scores,scores.map(x=>({...x,score:40-x.boat}))]){
 const partial=f.applyVerifiedExhibitionAdjustment(base,first);
 assert.equal(partial.applied,true);assert.equal(partial.rankedScores[5].score,base[5].score);
 const ex=f.applyVerifiedExhibitionAdjustment(base,saved.exhibition);
 const st=f.applyVerifiedStartAdjustment(ex.rankedScores,null,scores.map(x=>({boat:x.boat,averageST:.1+x.boat*.01})));
 const picks=f.rankTrifectaCandidates(st.rankedScores);
 assert.equal(st.applied,true);assert.equal(picks.ready,true);assert.equal(picks.firstPlaceBonus,18);assert.equal(new Set([...picks.main,...picks.upset].map(x=>x.join('-'))).size,12);
}
assert.equal(await f.readSharedVerifiedBeforeinfo(env,'20261129',3,2),null);
console.log('Partial HTML -> KV -> merge -> exhibition/ST -> 12 unique picks: passed (synthetic fixtures)');

 // Actual yellow scoring and formation functions; no production requests or writes.
const scoringCode=extract('validBeforeinfoStart','\nfunction mergeBeforeinfo(')+extract('yellowScoresValid','\nfunction yellowStylesComplete')+extract('yellowManualStartForScoring','// G: frozen research method')+extract('buildMorningRaceInputs','\n// Independent screening for boat 1 winning.')+extract('yellowModels','\nasync function yellowFallbackBase');
const models=new Function('applyVerifiedExhibitionAdjustment','applyVerifiedStartAdjustment','rankTrifectaCandidates',scoringCode+';return {yellowModels,buildMorningRaceInputs};')(f.applyVerifiedExhibitionAdjustment,f.applyVerifiedStartAdjustment,f.rankTrifectaCandidates);
const stats=Array.from({length:6},(_,i)=>({boat:i+1,nationwide:{winRate:7-i*.4},local:{winRate:5+i*.4},motor:{secondPlaceRate:30+i*2},averageST:.12+i*.02}));
const inputs=rows=>models.buildMorningRaceInputs('20261203',21,1,{verified:true,statsVerified:true,statsByBoat:rows});
const base={...inputs(stats),raceCard:{statsByBoat:stats}};
assert.equal(base.ready,true);
assert.notDeepEqual(base.rankedScores,base.localMorning.rankedScores);
const motorChanged=inputs(stats.map(x=>x.boat===1?{...x,motor:{secondPlaceRate:90}}:x));
assert.ok(motorChanged.rankedScores.find(x=>x.boat===1).score>base.rankedScores.find(x=>x.boat===1).score);
const before={exhibition:{verified:true,rows:stats.map(x=>({boat:x.boat,exhibitionTime:6.6+x.boat*.04}))}};
const start={verified:true,rows:stats.map(x=>({boat:x.boat,course:x.boat,startTiming:x.boat===1?.35:x.boat===2?'F':.1+x.boat*.01}))};
const st=f.applyVerifiedStartAdjustment(base.rankedScores,start,stats);
assert.ok(st.averageSTSubstitutions.some(x=>x.boat===1&&x.reason==='exhibition_slower_than_average'));
assert.ok(st.averageSTSubstitutions.some(x=>x.boat===2&&x.reason==='invalid_or_missing_exhibition_st'));
const noBefore=models.yellowModels(base,{before:null,recent:null});
assert.equal(noBefore.length,2);assert.ok(noBefore.every(x=>!x.before&&x.startApplied&&x.startBasis==='averageST'));
const exOnly=models.yellowModels(base,{before,recent:null});
assert.ok(exOnly.every(x=>x.exhibitionApplied&&!x.beforeComplete));
assert.ok(exOnly.every(x=>x.startApplied&&x.startBasis==='averageST'&&!x.beforeComplete));
assert.equal(f.applyVerifiedStartAdjustment(base.rankedScores,null,stats).applied,true);
const missingStats={...base,raceCard:{statsByBoat:stats.map(x=>({...x,averageST:null}))}};
assert.ok(models.yellowModels(missingStats,{before:null,recent:null}).every(x=>!x.startApplied&&x.startBasis==='none'&&!x.before));
console.log('YELLOW_AVERAGE_ST_WITHOUT_EXHIBITION_FALLBACK passed');
const complete=models.yellowModels(base,{before:{...before,start,weather:{verified:true}},recent:null});
assert.ok(complete.every(x=>x.startApplied&&x.beforeComplete&&x.startBasis==='exhibitionAndAverageST'));
const trace=models.yellowModels(base,{before:{...before,start},recent:{rows:[{boat:1,runs:50,counts:[10,10,10,10,5,5]}]}});
for(let i=0;i<2;i++){
 assert.ok(trace[i].recent&&trace[i].recentCount===1);
 for(let b=1;b<=6;b++)assert.ok(Math.abs(trace[i].rankedScores.find(x=>x.boat===b).score-complete[i].rankedScores.find(x=>x.boat===b).score-(b===1?2:0))<1e-8);
}
const kadoScores=[{boat:1,score:40},{boat:2,score:38},{boat:3,score:35},{boat:4,score:58},{boat:5,score:55},{boat:6,score:25}];
const formation={verified:true,rows:kadoScores.map(x=>({boat:x.boat,course:x.boat,startStyle:x.boat<=3?'S':'D',startStyleVerified:true}))};
const kado=f.rankServerYellowTrifectaCandidates(kadoScores,18,formation);
assert.equal(kado.ready,true);assert.equal(kado.kadoBoat,4);assert.equal(kado.kadoFollower,5);assert.equal(kado.kadoStatus,'verified');
assert.equal(new Set([...kado.main,...kado.upset].map(x=>x.join('-'))).size,14);
for(const pos of [0,1])assert.ok(kado.main.some(x=>x[pos]===4&&x.indexOf(5)>pos));
console.log('YELLOW_SCORE_AND_KADO_FIXTURE passed');
