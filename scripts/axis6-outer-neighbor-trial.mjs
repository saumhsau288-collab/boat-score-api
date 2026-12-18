// Research only: no storage or production changes.
import assert from 'node:assert/strict';
const key=o=>o.join('');
const B=[1,2,3,4,5,6];
export function outerNeighborTrial(scores,rank,entry=B){
 assert.equal(scores.length,120);
 for(const a of [rank,entry])assert.ok(a.length===6&&new Set(a).size===6&&a.every(b=>B.includes(b)));
 assert.equal(new Set(scores.map(t=>key(t.order))).size,120);
 assert.ok(scores.every(t=>t.order.length===3&&new Set(t.order).size===3&&t.order.every(b=>B.includes(b))));
 const outer=b=>entry[entry.indexOf(b)+1];
 const a=outer(rank[0]),b=outer(rank[1]);
 const variants={A:[[a],[1]],B:[[a],[2]],C:[[b],[1,2]],D:[[a,b],[1,2]],E:[[a,b],[0,1,2]]};
 const result={base:new Set(scores.slice(0,10).map(t=>key(t.order)))};
 for(const [name,[boats,positions]] of Object.entries(variants)){
  const targets=new Set(boats.filter(Boolean));
  for(const strength of [0.025,0.05,0.10]){
   const sorted=scores.map((t,i)=>({order:t.order,i,value:1-i/119+strength*positions.reduce((s,j)=>s+Number(targets.has(t.order[j])),0)})).sort((x,y)=>y.value-x.value||x.i-y.i);
   result[name+'_'+strength]=new Set(sorted.slice(0,10).map(t=>key(t.order)));
  }
 }
 return result;
}
export function tallyOuter(rows){
 const out={};
 for(const r of rows){
  if(r.status!=='settled'||!['upset','chaos'].includes(r.category))continue;
  for(const band of [0,2000,3000,5000]){
   if(r.payout<band)continue;
   const t=out[r.category+':'+band]??={n:0,hits:{}};t.n++;
   for(const [name,tickets] of Object.entries(r.tickets))t.hits[name]=(t.hits[name]||0)+Number(tickets.has(key(r.actual)));
  }
 }
 return out;
}
// Caller must supply pre-race evaluation rank, ordered 120 candidates,
// and verified pre-race entry or explicitly label the boat-number proxy.
// Generate tickets before settlement; use disjoint date windows for selection and validation.
