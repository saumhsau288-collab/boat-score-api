import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync('worker.js','utf8');
const extract=(name,end)=>{const i=source.indexOf('function '+name+'(');assert(i>=0);const j=source.indexOf(end,i);assert(j>i);return source.slice(i,j)};
const code='async '+extract('sendYellowEvidence','\nfunction yellowScoresValid')+extract('mergeBeforeinfoExhibition','// Short-lived per-isolate')+extract('extractOfficialExhibition','\nfunction extractOfficialBoatStats')+extract('applyVerifiedExhibitionAdjustment','\nfunction rankTrifectaCandidates')+extract('rankTrifectaCandidates','\nfunction parseOfficialFinishOrder');
const f=new Function('const verifiedBeforeinfoCache=new Map();const beforeinfoCacheKey=(...a)=>a.join(":");'+code+';return {extractOfficialExhibition,mergeBeforeinfoExhibition,writeSharedVerifiedBeforeinfo,readSharedVerifiedBeforeinfo,applyVerifiedExhibitionAdjustment,applyVerifiedStartAdjustment,rankTrifectaCandidates}')();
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
