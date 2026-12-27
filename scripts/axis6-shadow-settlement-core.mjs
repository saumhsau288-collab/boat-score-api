import assert from 'node:assert/strict';
const validOrder=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
export function settleShadowRace(p,{inputs,result,kmap,date,now,artifactUpload}){
 const src=inputs.get(p.raceId);
 assert.ok(src&&src.deadlineAt===p.deadlineAt&&src.date===date);
 const deadline=Date.parse(p.deadlineAt);assert.ok(deadline>artifactUpload);
 assert.equal(p.orders.length,10);assert.equal(new Set(p.orders.map(o=>o.join('-'))).size,10);
 assert.ok(p.orders.every(o=>o.length===3&&new Set(o).size===3&&o.every(x=>Number.isInteger(x)&&x>=1&&x<=6)));
 const [d,v,r]=p.raceId.split(':'),venue=Number(v),race=Number(r),key=venue+':'+race;
 assert.equal(d,date);
 const base={raceId:p.raceId,deadlineAt:p.deadlineAt,orders:p.orders};
 if(now<deadline)return {...base,status:'pending',reason:'not_closed'};
 const f=result.records?.[key],e=result.exclusions?.[key];
 const identity=x=>x?.date===date&&x.venue===venue&&x.race===race;
 if(f&&!identity(f)||e&&!identity(e))return {...base,status:'pending',reason:'identity_mismatch'};
 if(f&&e)return {...base,status:'pending',reason:'conflicting_archive_records'};
 if(e||f?.refundStatus==='yes'||f?.refundStatus==='refund'||f?.excluded===true||f?.excludedBoats?.length)
  return {...base,status:'excluded',reason:'refund_or_incident'};
 if(!f)return {...base,status:'pending',reason:'no_saved_result'};
 if(f.verified!==true||f.refundStatus!=='none'||!validOrder(f.finishOrder))
  return {...base,status:'pending',reason:'unverified_or_nonstandard_result'};
 if(kmap){
  const k=kmap.get(key);
  if(!k||k.rows.length!==6||!k.rows.every(([finish,boat,course,id])=>f.finishOrder[finish-1]===boat&&src.players.find(y=>y.boat===boat)?.id===String(id)))
   return {...base,status:'pending',reason:'official_K_identity_or_finish_mismatch'};
 }
 const actual=f.finishOrder.slice(0,3),pay=f.payouts?.length===1?f.payouts[0]:null;
 if(pay?.combination!==actual.join('-')||!Number.isSafeInteger(pay?.yen)||pay.yen<=0)
  return {...base,status:'pending',reason:'unverified_payout'};
 const hit=p.orders.some(o=>o.every((v,i)=>v===actual[i]));
 return {...base,status:'graded',actual,payout:pay.yen,hit,returned:hit?pay.yen:0};
}
export function summarizeShadow(rows){
 const graded=rows.filter(x=>x.status==='graded'),hits=graded.filter(x=>x.hit);
 const returned=hits.reduce((v,x)=>v+x.returned,0),n=graded.length,largest=Math.max(0,...hits.map(x=>x.returned));
 return {selected:rows.length,graded:n,pending:rows.filter(x=>x.status==='pending').length,
         excluded:rows.filter(x=>x.status==='excluded').length,hits:hits.length,high4000Hits:hits.filter(x=>x.payout>=4000).length,
         high8000Hits:hits.filter(x=>x.payout>=8000).length,returned,
         hitRate:n?100*hits.length/n:null,returnIndex:n?100*returned/(1000*n):null,
         returnIndexExLargest:n?100*(returned-largest)/(1000*n):null};
}
