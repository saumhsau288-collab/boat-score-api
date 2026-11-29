import {aggregate} from './adjacent-exhibition.mjs';
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const dates=process.argv.slice(2);
const all=[];
for(const date of dates){
 try{
 const get=async path=>{const r=await fetch(base+path+'?date='+encodeURIComponent(date),{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(path+' '+r.status);return r.json();};
 const [s,f]=await Promise.all([get('/api/research/before-observations'),get('/api/research/result-archive')]);
 const selected=new Map();let unmatched=0;
 for(const x of s.records||[]){
 if(x.date!==date||x.kind!=='start'||x.data?.verified!==true)continue;
 const id=x.venue+':'+x.race,y=f.records?.[id];
 if(y?.verified!==true||y.date!==date||y.venue!==x.venue||y.race!==x.race){unmatched++;continue;}
 const t=Date.parse(x.capturedAt),d=Date.parse(x.deadlineAt);
 if(!Number.isFinite(t)||!Number.isFinite(d)||t>=d||d-t>900000)continue;
 if(selected.has(id)&&Date.parse(selected.get(id).capturedAt)>=t)continue;
 selected.set(id,{date,venue:x.venue,race:x.race,capturedAt:x.capturedAt,deadlineAt:x.deadlineAt,rows:x.data.rows,finishOrder:y.finishOrder,verifiedResult:true,incident:y.incident===false?false:null});
 }
 all.push(...selected.values());
 console.log('ADJACENT_COVERAGE',JSON.stringify({date,matched:selected.size,unmatched,incidentUnknown:[...selected.values()].filter(x=>x.incident===null).length}));
 }catch(e){console.log('ADJACENT_ERROR',date,e.message);}
}
console.log('ADJACENT_STRICT',JSON.stringify(aggregate(all)));
// Sensitivity analysis only: incident status is unknown, not verified clean.
console.log('ADJACENT_PROVISIONAL_UNKNOWN_INCIDENT',JSON.stringify(aggregate(all.map(x=>({...x,incident:false})))));
