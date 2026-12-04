import assert from 'node:assert/strict';
export function summarizeAbility(index){
 const groups=new Map(),missing={national:0,local:0,averageST:0};let excluded=0,unresolved=0;
 const metric=(v,max)=>v!==null&&v!==undefined&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=max?Number(v):null;
 for(const venue of Object.values(index.venues))for(const s of Object.values(venue.races)){
  if(s.exclusion){excluded++;continue;}
  const order=s.result?.finishOrder;
  if(s.result?.verified!==true||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){unresolved++;continue;}
  const p=s.players?.[1]?.stats,q=s.players?.[2]?.stats;
  for(const [name,a,b,max,cut] of [['national',p?.nationwide?.winRate,q?.nationwide?.winRate,10,.5],['local',p?.local?.winRate,q?.local?.winRate,10,.5],['averageST',q?.averageST,p?.averageST,.5,.02]]){
   const x=metric(a,max),y=metric(b,max);
   if(x===null||y===null){missing[name]++;continue;}
   const diff=x-y,band=diff<=-cut?'disadvantage':diff>=cut?'advantage':'near_equal';
   for(const v of [0,venue.venue]){
    const key=JSON.stringify([v,name,band]);
    if(!groups.has(key))groups.set(key,{venue:v,metric:name,band,n:0,first:0,second:0,third:0,outside:0,boat2Wins:0});
    const g=groups.get(key),rank=order.indexOf(1)+1;g.n++;g.first+=+(rank===1);g.second+=+(rank===2);g.third+=+(rank===3);g.outside+=+(rank>=4);g.boat2Wins+=+(order[0]===2);
   }
  }
 }
 return {rows:[...groups.values()],missing,excluded,unresolved,scope:'boat_number_not_course; positive_gap_favors_boat1; no_local_fallback'};
}
if(process.argv.includes('--self-test')){
 const s={players:{1:{stats:{nationwide:{winRate:6},local:{winRate:0},averageST:.15}},2:{stats:{nationwide:{winRate:6.2},local:{winRate:5},averageST:.19}}},result:{verified:true,finishOrder:[2,1,3,4,5,6]}};
 const a=summarizeAbility({venues:{21:{venue:21,races:{1:s}}}});
 assert.equal(a.missing.local,1);assert.equal(a.rows.find(x=>x.venue===0&&x.metric==='national').second,1);assert.equal(a.rows.find(x=>x.venue===0&&x.metric==='averageST').band,'advantage');console.log('AXIS_ABILITY_FIXTURE passed');
}
