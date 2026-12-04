import assert from 'node:assert/strict';
// Descriptive historical analysis only; no prediction generation or storage writes.
export function summarizeFirstBoat(index){
 const groups=new Map();let missing=0,excluded=0;
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){excluded++;continue;}
  const p=s.players?.[1],q=s.players?.[2],order=s.result?.finishOrder;
  if(!p||!q||!Number.isFinite(p.score)||!Number.isFinite(q.score)||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){missing++;continue;}
  const gap=p.score-q.score;
  const band=gap<0?'negative':gap<5?'0_to_under5':gap<10?'5_to_under10':'10_plus';
  const rank=order.indexOf(1)+1;
  for(const venue of [0,v.venue]){
   const key=venue+':'+band;
   if(!groups.has(key))groups.set(key,{venue,band,n:0,first:0,second:0,third:0,outside:0});
   const g=groups.get(key);g.n++;g.first+=Number(rank===1);g.second+=Number(rank===2);g.third+=Number(rank===3);g.outside+=Number(rank>=4);
  }
 }
 return {date:index.date,missing,excluded,rows:[...groups.values()],scope:'boat_number_not_actual_course'};
}
if(process.argv.includes('--self-test')){
 const s={players:{1:{score:50},2:{score:48}},result:{finishOrder:[2,1,3,4,5,6]}};
 const r=summarizeFirstBoat({date:'20261204',venues:{21:{venue:21,races:{1:s,2:{...s,exclusion:{}},3:{...s,result:null}}}}});
 assert.equal(r.missing,1);assert.equal(r.excluded,1);assert.equal(r.rows[0].second,1);assert.equal(r.rows[0].band,'0_to_under5');console.log('AXIS_FIRST_BOAT_FIXTURE passed');
}
