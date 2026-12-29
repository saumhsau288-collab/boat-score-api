import assert from 'node:assert/strict';
export const points=[6,8,10,12,15,18];
export const orders=[1,2,3,4,5,6].flatMap(a=>[1,2,3,4,5,6].filter(b=>b!==a).flatMap(b=>[1,2,3,4,5,6].filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const key=o=>o.join('-');
const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
// Input rows must be independently verified point-in-time snapshots.
// fit receives only strictly earlier days, separately for each phase.
export function evaluate(rows,models,{minTrainDays=3}={}){
 const seen=new Set(),daily=[],coverage=[];
 for(const r of rows){assert.match(r.date,/^20\d{6}$/);assert.ok(['morning','before'].includes(r.phase));assert.ok(valid(r.actual));assert.ok(Number.isFinite(r.payout)&&r.payout>0);const id=[r.phase,r.date,r.venue,r.race].join(':');assert.ok(!seen.has(id));seen.add(id);}
 for(const phase of ['morning','before']){
 const pool=rows.filter(r=>r.phase===phase),days=[...new Set(pool.map(r=>r.date))].sort();
 for(const date of days){
 const train=pool.filter(r=>r.date<date),test=pool.filter(r=>r.date===date);
 if(new Set(train.map(r=>r.date)).size<minTrainDays)continue;
 const fitted=Object.entries(models).map(([name,fit])=>[name,fit(train)]);
 const counts=Object.fromEntries(fitted.map(([name])=>[name,0]));
 const totals=new Map();
 for(const r of test){
 const {actual,payout,...input}=r;
 const ranked=fitted.map(([name,predict])=>{const a=predict(input);if(a==null){counts[name]++;return null;}assert.ok(Array.isArray(a)&&a.length===120&&a.every(valid)&&new Set(a.map(key)).size===120);return [name,a];});
 if(ranked.some(a=>a===null))continue;
 for(const [name,a] of ranked)for(const n of points){
 const k=name+':'+n,m=totals.get(k)??{phase,date,model:name,points:n,races:0,hits:0,stake:0,paid:0};
 const hit=a.slice(0,n).some(o=>key(o)===key(actual));m.races++;m.hits+=+hit;m.stake+=100*n;m.paid+=hit?payout:0;totals.set(k,m);
 }}
 coverage.push({phase,date,train:train.length,test:test.length,missing:counts,common:[...totals.values()][0]?.races??0});
 daily.push(...totals.values());
 }}
 const sums=new Map();for(const r of daily){const k=[r.phase,r.model,r.points].join(':');const m=sums.get(k)??{phase:r.phase,model:r.model,points:r.points,races:0,hits:0,stake:0,paid:0};for(const f of ['races','hits','stake','paid'])m[f]+=r[f];sums.set(k,m);}
 const metrics=r=>({...r,hitRate:100*r.hits/r.races,returnRate:100*r.paid/r.stake});
 return {daily:daily.map(metrics),total:[...sums.values()].map(metrics),coverage};
}
