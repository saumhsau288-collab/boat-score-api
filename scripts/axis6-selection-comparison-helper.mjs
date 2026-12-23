// Offline research helper; no production imports.
export function adjacentExclusions(boats, tolerance=0.25) {
  const sorted=[...boats].sort((a,b)=>a.course-b.course);
  const excluded=[];
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i];
    if(b.course===a.course+1 && Number.isFinite(a.ability) && Number.isFinite(b.ability) && Math.abs(a.ability-b.ability)<=tolerance) excluded.push(b.course);
  }
  return excluded;
}
export function summarize(rows){
  const valid=rows.filter(r=>r.verified===true && r.refundStatus==='none' && !r.excluded && Number.isFinite(r.payout) && Array.isArray(r.orders) && r.orders.length===10);
  const hits=valid.filter(r=>r.orders.includes(r.result));
  return {n:valid.length,hits:hits.length,hitRate:valid.length?hits.length/valid.length:null,returnRate:valid.length?hits.reduce((s,r)=>s+r.payout,0)/(1000*valid.length):null};
}
