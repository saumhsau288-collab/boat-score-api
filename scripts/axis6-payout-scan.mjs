// Read-only. Freeze the morning features without access to results.
import assert from 'node:assert/strict';
export function morningSignals(m){
 const scores=m.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const [a,b,c]=scores,points=n=>scores.find(x=>x.boat===n).score;
 const stats=m.raceCard?.statsByBoat;
 const valid=Array.isArray(stats)&&stats.length===6&&stats.map(x=>x.boat).sort().join('')==='123456';
 const stat=n=>valid?stats.find(x=>+x.boat===n):null;
 const st=n=>Math.round(100*Number(stat(n)?.averageST));
 const motor=n=>Number(stat(n)?.motor?.secondPlaceRate);
 const faster=(x,y)=>st(x)>0&&st(x)<=50&&st(y)>0&&st(y)<=50?st(y)-st(x)>=2:null;
 const stronger=(x,y)=>motor(x)>0&&motor(x)<=100&&motor(y)>0&&motor(y)<=100?motor(x)-motor(y)>=10:null;
 const rival=scores.find(x=>x.boat!==1).boat;
 const weak=points(rival)-points(1)>=5,fast=faster(rival,1),power=stronger(rival,1);
 const all=(...v)=>v.includes(null)?null:v.every(Boolean);
 return {oneLow:scores.findIndex(x=>x.boat===1)>=3,weak,fast,power,
  close:a.score-b.score<5,threeClose:a.score-c.score<5,
  adjacent:Math.abs(a.boat-b.boat)===1,outer:a.boat>=4&&b.boat>=4,
  fourFive:[a.boat,b.boat].sort().join('')==='45',
  fourST:faster(4,3),fiveST:faster(5,4),fourMotor:stronger(4,3),
  weakFast:all(weak,fast),weakMotor:all(weak,power),double:all(fast,power),
  outsideFast:all(rival>=4,fast),outsideWeak:weak&&rival>=4};
}
const band=yen=>[2000,5000,10000,30000].filter(x=>yen>=x).length;
assert.deepEqual([1990,2000,5000,10000,30000].map(band),[0,1,2,3,4]);
const counts=list=>[list.length,list.filter(x=>x.actual[0]!==1).length,list.filter(x=>x.yen>=5000).length,list.filter(x=>x.yen>=10000).length];
function tickets(rows,source){
 const valid=rows.filter(r=>r[source]),wins=valid.filter(r=>r[source].some(t=>String(t)===String(r.actual)));
 const paid=wins.map(r=>r.yen);
 return [valid.length,wins.length,paid.filter(y=>y>=5000).length,paid.filter(y=>y>=10000).length,paid.reduce((a,b)=>a+b,0),Math.max(0,...paid)];
}
export function reportPayouts(rows){
 const log=x=>console.log('AXIS_PAYOUT_SCAN '+JSON.stringify(x));
 const ids=new Set(rows.map(r=>[r.day,r.venue,r.race].join('/')));
 assert.equal(ids.size,rows.length);
 const days=[...new Set(rows.map(r=>r.day))].sort();
 const buckets=Array.from({length:5},(_,i)=>{
  const group=rows.filter(r=>band(r.yen)===i);
  const ranks=[0,1,2].map(j=>[1,2,3,4,5,6].map(k=>group.filter(r=>r.rank[k-1]===r.actual[j]).length));
  return {n:group.length,oneLost:counts(group)[1],ranks};
 });
 assert.equal(buckets.reduce((n,b)=>n+b.n,0),rows.length);
 const first=days[0],last=days.at(-1);
 log({period:'summary',first,last,days:days.length,n:rows.length,buckets});
 for(const [period,list] of [['all',rows],['earlier',rows.filter(r=>r.day<'20261206')],
  ['middle',rows.filter(r=>r.day>='20261206'&&r.day<'20261216')],['recent',rows.filter(r=>r.day>='20261216')]]){
  if(!list.length)continue;
  const rules={};
  for(const key of Object.keys(list[0].payoutSignals)){
   const yes=list.filter(x=>x.payoutSignals[key]===true),no=list.filter(x=>x.payoutSignals[key]===false);
   rules[key]=[counts(yes),counts(no),tickets(yes,'role'),tickets(yes,'g2')];
  }
  log({period,fields:['n','oneLost','5000','10000'],ticketFields:['n','hit','hit5000','hit10000','paid','max'],
   baseline:counts(list),role:tickets(list,'role'),g2:tickets(list,'g2'),rules});
  const venues={};
  for(const [venue,g] of Map.groupBy(list,x=>x.venue))venues[venue]=counts(g);
  log({period:period+'Venues',venues});
 }
}
