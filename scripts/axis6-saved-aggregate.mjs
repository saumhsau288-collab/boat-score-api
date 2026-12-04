import assert from 'node:assert/strict';
import {evaluateSaved} from './axis6-saved-score.mjs';
export function aggregateSaved(index,now=Date.now()){
 const groups=new Map();
 const metrics=['main6','main10','upset4','combined14'];
 for(const v of Object.values(index.venues))for(const slot of Object.values(v.races)){
  const l=slot.savedPredictions;
  const methods=[['yellowLeft','yellow',l?.yellow?.[0]],['yellowRight','yellow',l?.yellow?.[1]],['independentG','independentG',l?.g],['embeddedG','embeddedG',l?.yellow?.[0]]];
  for(const [method,kind,record] of methods){
   const e=evaluateSaved(slot,record,kind,now);
   const version=e.version??(kind==='yellow'?'yellow_mode_'+(method==='yellowLeft'?0:1):'unverified');
   for(const venue of [0,v.venue]){
    const key=JSON.stringify([index.date,venue,method,version]);
    if(!groups.has(key))groups.set(key,{date:index.date,venue,method,version,eligible:0,counts:Object.fromEntries(metrics.map(k=>[k,0])),statuses:{}});
    const g=groups.get(key);g.statuses[e.status]=(g.statuses[e.status]||0)+1;
    if(e.status==='evaluated'){g.eligible++;for(const k of metrics)g.counts[k]+=Number(e[k]);}
   }
  }
 }
 return [...groups.values()].map(g=>({...g,rates:Object.fromEntries(metrics.map(k=>[k,g.eligible?100*g.counts[k]/g.eligible:null]))}));
}
if(process.argv.includes('--self-test')){
 const date='20261204',id={date,venue:21,race:1},capturedAt='2026-12-04T00:00:00Z',deadlineAt='2026-12-04T01:00:00Z';
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const prediction={version:'fixed_20261204_boat1_15_adj5_v2',source:'morning_saved',trainingN:965,main:all.slice(0,10),upset:all.slice(10,14)};
 const record={...id,morningCapturedAt:capturedAt,savedAt:'2026-12-04T00:30:00Z',deadlineAt,prediction};
 const slot={...id,morning:{...id,capturedAt,deadlineAt},result:{...id,verified:true,finishOrder:[1,2,3,4,5,6]},savedPredictions:{g:record,yellow:[]}};
 const index={date,venues:{21:{venue:21,races:{1:slot,2:{...slot,race:2,exclusion:{}}}}}};
 const rows=aggregateSaved(index,Date.parse('2026-12-04T02:00:00Z'));
 const g=rows.find(x=>x.venue===21&&x.method==='independentG'&&x.eligible===1);assert.equal(g.counts.main6,1);assert.equal(g.rates.main10,100);
 assert.equal(rows.find(x=>x.venue===21&&x.method==='independentG'&&x.version==='unverified').statuses.excluded,1);
 assert.equal(rows.find(x=>x.venue===0&&x.method==='yellowLeft').rates.main10,null);
 console.log('AXIS_SAVED_AGGREGATE_FIXTURE passed');
}
