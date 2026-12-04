import assert from 'node:assert/strict';
// Retrospective descriptive analysis; boat numbers are not verified entry courses.
export function summarizeInnerNeighbor(index){
 const groups=new Map();let unresolved=0,excluded=0,outerWins=0,missing=0;
 const metric=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max?x:null;
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){excluded++;continue;}
  const order=s.result?.finishOrder;
  if(s.result?.verified!==true||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){unresolved++;continue;}
  if(order[0]===1)continue;
  outerWins++;
  const b=order[0],p=s.players?.[b]?.stats,q=s.players?.[b-1]?.stats;
  if(!p||!q){missing++;continue;}
  for(const [name,a,z,max,cut] of [['national',p.nationwide?.winRate,q.nationwide?.winRate,10,.5],['local',p.local?.winRate,q.local?.winRate,10,.5],['averageST',q.averageST,p.averageST,.5,.02]]){
   const x=metric(a,max),y=metric(z,max),diff=x===null||y===null?null:x-y;
   const band=diff===null?'missing':diff>=cut?'winner_advantage':diff<=-cut?'winner_disadvantage':'near_equal';
   for(const venue of [0,v.venue]){
    const key=JSON.stringify([venue,b,name,band]);
    if(!groups.has(key))groups.set(key,{venue,winnerBoat:b,metric:name,band,n:0,innerSecond:0,innerThird:0,innerOutside:0});
    const g=groups.get(key),rank=order.indexOf(b-1)+1;g.n++;g.innerSecond+=+(rank===2);g.innerThird+=+(rank===3);g.innerOutside+=+(rank>=4);
   }
  }
 }
 return {rows:[...groups.values()],unresolved,excluded,outerWins,missing,scope:'conditional_on_outer_boat_win; adjacent_boat_number_not_actual_course; no_causal_inference'};
}
if(process.argv.includes('--self-test')){
 const s={players:{2:{stats:{nationwide:{winRate:5},averageST:.2}},3:{stats:{nationwide:{winRate:6},averageST:.15}}},result:{verified:true,finishOrder:[3,2,1,4,5,6]}};
 const a=summarizeInnerNeighbor({venues:{21:{venue:21,races:{1:s,2:{...s,exclusion:{}}}}}});
 assert.equal(a.outerWins,1);assert.equal(a.excluded,1);assert.equal(a.rows.find(x=>x.venue===0&&x.metric==='national').innerSecond,1);assert.equal(a.rows.find(x=>x.venue===0&&x.metric==='averageST').band,'winner_advantage');console.log('AXIS_INNER_NEIGHBOR_FIXTURE passed');
}
