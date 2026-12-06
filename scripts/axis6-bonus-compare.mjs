import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// Extract the actual frozen algorithm; fail closed if its expected structure changes.
const source=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const start=source.indexOf('function rankFrozenResearchG('),end=source.indexOf('// G+ v1:',start);
assert.ok(start>=0&&end>start);
const original=source.slice(start,end);
assert.equal(original.split('x.boat===1?15:').length,2);
const valid=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
const bonuses=[8,15,18];
const models=bonuses.map(b=>vm.runInNewContext('('+original.replace('x.boat===1?15:','x.boat===1?'+b+':').trim()+'\n)',{yellowScoresValid:valid},{timeout:1000}));
export function compareBonus(index){
 const groups=new Map();let missing=0,excluded=0;
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){excluded++;continue;}
  const row=s.morning,r=s.result,c=Date.parse(row?.capturedAt),d=Date.parse(row?.deadlineAt);
  if(!row||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||!valid(row.rankedScores)||!(c<d)||r?.verified!==true||!Array.isArray(r.finishOrder)||r.finishOrder.length!==6||new Set(r.finishOrder).size!==6||!r.finishOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){missing++;continue;}
  const actual=r.finishOrder.slice(0,3).join('-');
  const predictions=models.map(fn=>fn(row.rankedScores,'fixed_20261204_boat1_15_adj5_v2'));
  if(!predictions.every(p=>p?.main?.length===10&&p?.upset?.length===4)){missing++;continue;}
  for(const venue of [0,v.venue])for(let i=0;i<bonuses.length;i++){
   const key=venue+':'+bonuses[i],p=predictions[i],hit=a=>a.some(t=>t.join('-')===actual);
   if(!groups.has(key))groups.set(key,{venue,bonus:bonuses[i],n:0,main6:0,main10:0,upset4:0,combined14:0});
   const g=groups.get(key);g.n++;g.main6+=+hit(p.main.slice(0,6));g.main10+=+hit(p.main);g.upset4+=+hit(p.upset);g.combined14+=+(hit(p.main)||hit(p.upset));
  }
 }
 return {rows:[...groups.values()],missing,excluded,scope:'retrospective_same_races_not_frozen_predictions_training_overlap_unknown'};
}
if(process.argv.includes('--self-test')){
 const scores=Array.from({length:6},(_,i)=>({boat:i+1,score:40-i}));
 const row={ready:true,officialVerified:true,statsVerified:true,rankedScores:scores,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z'};
 const a=compareBonus({venues:{21:{venue:21,races:{1:{morning:row,result:{verified:true,finishOrder:[1,2,3,4,5,6]}}}}}});
 assert.equal(a.rows.length,6);assert.ok(a.rows.every(x=>x.n===1));console.log('AXIS_BONUS_FIXTURE passed');
}
