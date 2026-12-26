import assert from 'node:assert/strict';
import fs from 'node:fs';
import {positionPrediction,positionSelectionSnapshot,positionSelectionRead,freezePositionSelection,readPositionSelection} from './axis6-position-selection.mjs';
const reference=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
let n=0,hit=0;
for(const r of reference){
 const p=positionPrediction(r.inputs);
 assert.ok(p,r.raceId); assert.deepEqual(p.orders,r.orders,r.raceId); assert.ok(Math.abs(p.mass-r.mass)<1e-12,r.raceId);
 assert.equal(new Set(p.orders.map(String)).size,10);
 n++;hit+=+p.orders.some(o=>String(o)===String(r.actual));
}
assert.equal(n,522);
const date='20261227',at=Date.parse('2026-12-27T09:10:00+09:00'),input=reference[0].inputs;
const rows=Array.from({length:24},(_,i)=>({date,venue:1+Math.floor(i/12),race:1+i%12,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:'2026-12-27T08:05:00+09:00',deadlineAt:'2026-12-27T12:00:00+09:00',raceCard:{statsByBoat:input,racers:input}}));
const snap=positionSelectionSnapshot(rows,date,at,true);
assert.equal(snap.eligible,24);assert.equal(snap.rows.length,20);assert.deepEqual(snap.rows.slice(0,10).map(x=>x.rank),[1,2,3,4,5,6,7,8,9,10]);
assert.equal(positionSelectionRead(snap,date,at),snap);
assert.equal(positionSelectionSnapshot(rows,'20261226',at,true),null);
assert.equal(positionSelectionSnapshot(rows,date,at+3600000,true),null);
assert.equal(positionSelectionSnapshot([...rows,rows[0]],date,at,true).eligible,23);
assert.equal(positionSelectionSnapshot([{...rows[0],raceCard:{...rows[0].raceCard,statsByBoat:input.map((x,i)=>i?x:{...x,averageST:null})}}],date,at,true),null);
assert.equal(positionSelectionSnapshot([{...rows[0],deadlineAt:'2026-12-27T09:11:00+09:00'}],date,at,true),null);
const bad=structuredClone(snap);bad.rows[0].orders.reverse();assert.equal(positionSelectionRead(bad,date,at),null);
const kv=new Map();let writes=0;const fake={get:async k=>kv.get(k)??null,put:async(k,v)=>{writes++;kv.set(k,v);}};
await freezePositionSelection(fake,rows,date,true,()=>at);await freezePositionSelection(fake,rows,date,true,()=>at);assert.equal(writes,1);
assert.deepEqual(await readPositionSelection(fake,date,at),snap);
console.log('AXIS_POSITION_PARITY',JSON.stringify({n,hit,fixtures:'passed'}));
