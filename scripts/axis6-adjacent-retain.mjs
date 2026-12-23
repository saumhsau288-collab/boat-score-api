export function retainAndRefill(base, ranked, excluded){
 const valid=t=>!excluded.has(Number(t[0]));
 const key=t=>t.join('-');
 const out=base.filter(valid),seen=new Set(out.map(key));
 for(const t of ranked){if(out.length===10)break;if(valid(t)&&!seen.has(key(t))){out.push(t);seen.add(key(t));}}
 return out.length===10?out:null;
}
export function evaluate(rows){
 const bands=[3000,5000,10000],out={};
 for(const floor of bands){
 const eligible=rows.filter(r=>r.verified===true&&r.refundStatus==='none'&&!r.excluded&&r.payout>=floor&&r.base?.length===10&&r.adjusted?.length===10);
 const hit=(r,k)=>r[k].some(t=>t.join('-')===r.result);
 out[floor]={n:eligible.length,base:eligible.filter(r=>hit(r,'base')).length,adjusted:eligible.filter(r=>hit(r,'adjusted')).length,gained:eligible.filter(r=>!hit(r,'base')&&hit(r,'adjusted')).length,lost:eligible.filter(r=>hit(r,'base')&&!hit(r,'adjusted')).length};
 }
 return out;
}
