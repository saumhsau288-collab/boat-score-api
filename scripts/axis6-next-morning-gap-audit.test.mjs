import assert from 'node:assert/strict';
import {nextMorningHistory,freezeNextMorningCore} from './axis6-next-morning-live.mjs';
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const date='20270301', now=Date.parse('2027-03-01T05:30:00+09:00');
const ts=(d,time)=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T'+time+':00+09:00';
const boats=[1,2,3,4,5,6],orders=boats.flatMap(a=>boats.flatMap(b=>boats.filter(c=>new Set([a,b,c]).size===3).map(c=>[a,b,c])));
const make=d=>({date:d,venues:[1],records:Array.from({length:12},(_,i)=>({date:d,venue:1,race:i+1,capturedAt:ts(d,'04:30'),deadlineAt:ts(d,'10:00'),morningNewResearch:{favorite:{orders:orders.slice(0,10)},scenarioOrders:orders},raceCard:{racers:boats.map(boat=>({boat,racerId:4000+boat}))},rankedScores:boats.map(boat=>({boat,score:70-boat*4}))}))});
const dates=Array.from({length:40},(_,i)=>day(Date.parse('2027-03-01T00:00:00+09:00')-(40-i)*86400000));
const api={enabled:()=>true,window:()=>true,complete:s=>!!s,mixed:async()=>({collectionComplete:true,groups:{main:[],hole:[],rough:[]}}),saved:f=>f,main:f=>f,policy:()=>null,settle:()=>({status:'settled',actual:[1,2,3],payout:3500})};
function fixture(missing=0,{corrupt=false,currentMissing=false,missingSelection=false}={}){
 const m=new Map(),durable=new Map();let writes=0;
 for(const d of [...dates,date]){const s=make(d);if(d===date&&currentMissing)s.records[0].morningNewResearch=null;if(corrupt&&d===dates[0])s.date='20270101';m.set('morning:'+d,JSON.stringify(s));if(d!==date&&dates.indexOf(d)>=missing)m.set('result-archive:v1:'+d,JSON.stringify({date:d,records:Object.fromEntries(s.records.map(r=>['1:'+r.race,{capturedAt:ts(d,'12:00')}]))}));}
 return {env:{MORNING_KV:{get:async k=>m.get(k),put:async(k,v)=>{writes++;m.set(k,v)}}},storage:{get:async k=>durable.get(k),put:async(k,v)=>{writes++;durable.set(k,v)}},getWrites:()=>writes,api:missingSelection?{...api,mixed:async(_,d)=>d===dates[0]?null:api.mixed()}:api};
}
async function run(label,fn){await fn();console.log('PASS '+label)}
await run('40 days complete',async()=>{const x=fixture();const h=await nextMorningHistory(x.env,date,now,x.api);assert.equal(h.history.length,480);assert.equal(h.coverage,1);assert.equal(h.days[0].date,'20270120');assert.equal(h.days.at(-1).date,'20270228')});
await run('one missing day recorded',async()=>{const x=fixture(1);const h=await nextMorningHistory(x.env,date,now,x.api);assert.equal(h.history.length,468);assert.equal(h.coverage,.975);assert.deepEqual(h.missingDays,[{date:dates[0],reason:'missing_results'}]);});
await run('80 percent coverage accepted',async()=>{const x=fixture(8);const r=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(r.status,'saved');assert.equal(r.coverage,.8);assert.equal(r.trained,384);assert.equal(x.getWrites(),2);const again=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(again.status,'already_saved');assert.equal(x.getWrites(),2)});
await run('below 80 percent blocks all writes',async()=>{const x=fixture(9);const r=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(r.status,'insufficient_verified_history');assert.equal(r.coverage,.775);assert.equal(x.getWrites(),0)});
await run('no history blocks all writes',async()=>{const x=fixture(40);const r=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(r.status,'insufficient_verified_history');assert.equal(r.trained,0);assert.equal(x.getWrites(),0)});
await run('wrong archive identity fails closed',async()=>{const x=fixture(0,{corrupt:true});const r=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(r.status,'insufficient_verified_history');assert.equal(x.getWrites(),0)});
await run('missing current forecast blocks writes',async()=>{const x=fixture(0,{currentMissing:true});const r=await freezeNextMorningCore(x.env,date,x.storage,x.api,()=>now);assert.equal(r.status,'waiting_for_eligible_evidence');assert.equal(x.getWrites(),0)});
await run('missing selection is logged',async()=>{const x=fixture(0,{missingSelection:true});const h=await nextMorningHistory(x.env,date,now,x.api);assert.equal(h.missingDays[0].reason,'missing_verified_selection');assert.equal(h.history.length,468)});
