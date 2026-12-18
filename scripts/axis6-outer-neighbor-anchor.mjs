import assert from 'node:assert/strict';
const B=[1,2,3,4,5,6],key=o=>o.join('');
export function anchorTrial({scores,rank,entry=B,baseline,category}){
 assert.ok(['upset','chaos'].includes(category));
 for(const a of [rank,entry])assert.ok(a.length===6&&new Set(a).size===6&&a.every(b=>B.includes(b)));
 assert.ok(scores.length===120&&new Set(scores.map(t=>key(t.order))).size===120&&scores.every(t=>t.order.length===3&&new Set(t.order).size===3&&t.order.every(b=>B.includes(b))));
 assert.ok(baseline.length===10&&new Set(baseline.map(key)).size===10&&baseline.every(o=>o.length===3&&new Set(o).size===3&&o.every(b=>B.includes(b))));
 const outer=b=>entry[entry.indexOf(b)+1],a=outer(rank[0]),b=outer(rank[1]);
 const top2=(o,x)=>x!==undefined&&o.slice(0,2).includes(x);
 const filters={A:o=>a!==undefined&&o[0]===a,B:o=>b!==undefined&&o[0]===b,C:o=>top2(o,a),D:o=>top2(o,b),E:o=>top2(o,a)||top2(o,b),F:o=>a!==undefined&&b!==undefined&&o.includes(a)&&o.includes(b)};
 const result={};
 for(const [name,fn] of Object.entries(filters)){
  const eligible=scores.filter(t=>fn(t.order));
  result[name]=eligible.length>=10?new Set(eligible.slice(0,10).map(t=>key(t.order))):null;
 }
 return {category,base:new Set(baseline.map(key)),variants:result};
}
export function tallyAnchor(rows){
 const out={};
 for(const r of rows){
  if(r.status!=='settled')continue;
  const win=key(r.actual);
  for(const [name,tickets] of Object.entries(r.trial.variants)){
   if(!tickets)continue;
   for(const band of [0,2000,3000,5000]){
    if(r.payout<band)continue;
    const k=[r.trial.category,band,name].join(':');
    const t=out[k]??={n:0,base:0,hits:0,gain:0,loss:0};
    const base=r.trial.base.has(win),hit=tickets.has(win);
    t.n++;t.base+=+base;t.hits+=+hit;t.gain+=+(hit&&!base);t.loss+=+(!hit&&base);
   }
  }
 }
 return out;
}
// Supply category-specific ordered candidates and baseline from pre-race data.
// Missing outer neighbor or fewer than ten eligible tickets => not applicable.
// Use verified pre-race entry or explicitly report boat-number proxy.
// This module is not wired into the archive workflow yet.
