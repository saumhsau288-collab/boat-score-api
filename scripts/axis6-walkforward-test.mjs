import assert from 'node:assert/strict';
import {evaluate,orders,points} from './axis6-walkforward-core.mjs';
import {models} from './axis6-walkforward-models.mjs';
const rows=[];
for(const phase of ['morning','before'])for(let day=1;day<=5;day++)rows.push({phase,date:'2026120'+day,venue:'01',race:1,actual:[1,2,3],payout:1200,boats:Array.from({length:6},(_,i)=>({boat:i+1,score:90-i*10,course:[60-i*8,30-i*3,20-i*2],st:.12+i*.01,motor:45-i*3}))});
const guard=train=>input=>{assert.ok(train.every(r=>r.date<input.date&&r.phase===input.phase));assert.ok(!('actual' in input)&&!('payout' in input));return orders;};
const result=evaluate(rows,{guard,...models});
assert.equal(result.coverage.length,4);
assert.ok(result.coverage.every(r=>r.common===1));
for(const phase of ['morning','before'])for(const n of points){const r=result.total.find(r=>r.phase===phase&&r.model==='guard'&&r.points===n);assert.equal(r.races,2);assert.equal(r.hits,2);assert.equal(r.stake,200*n);assert.equal(r.paid,2400);}
const missing=evaluate(rows,{guard,missing:()=>()=>null});assert.ok(missing.coverage.every(r=>r.common===0&&r.missing.missing===1));
console.log('AXIS6_WALKFORWARD_FIXTURE passed');
