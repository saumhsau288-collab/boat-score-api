// Frozen retrospective candidate; shadow only, no production activation.
export const ROUGH_INTEGRATED_VERSION='axis6_rough_integrated_shadow_v1';
const key=t=>t.join('-');
export function buildRoughIntegratedShadow(base,rank){
 if(!Array.isArray(base)||base.length<10||!base.slice(0,10).every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))||new Set(base.slice(0,10).map(key)).size!==10)return null;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x?.boat)).size!==6||!rank.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return null;
 const r=rank.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const gap12=r[0].score-r[1].score,gap45=r[3].score-r[4].score;
 if(gap12>5||gap45<5)return null;
 const outer=r.slice(0,2).filter(x=>x.boat>=4).length,one=r.findIndex(x=>x.boat===1)+1;
 const group=outer===2?'B':one===2||one===3?'A':outer===1?'C':null;
 if(!group)return null;
 const orders=base.slice(0,group==='A'?8:10).map(t=>t.slice()),seen=new Set(orders.map(key)),extra=[];
 for(const [a,b,c] of orders){
  const candidates=group==='A'?[[b,a,c]]:group==='C'?[[a,c,b]]:[[b,a,c],[c,b,a],[a,c,b]];
  for(const t of candidates){const k=key(t);if(!seen.has(k)){seen.add(k);extra.push(t);}}
 }
 const indexes=group==='A'?[0,1,2,3,6,7]:group==='B'?[0,1,2,3]:[2,3,6,7];
 return {version:ROUGH_INTEGRATED_VERSION,group,gap12,gap45,orders:orders.concat(indexes.filter(i=>i<extra.length).map(i=>extra[i]))};
}
