import assert from 'node:assert/strict';
export function summarizeJointAbility(index){
 const groups=new Map();let missing=0,excluded=0,unresolved=0;
 const num=(x,max)=> (typeof x==='number'||typeof x==='string')&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>0&&Number(x)<=max?Number(x):null;
 const band=(x,cut)=>x>=cut-1e-9?'advantage':x<=-cut+1e-9?'disadvantage':'near_equal';
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){excluded++;continue;}
  const o=s.result?.finishOrder;
  if(s.result?.verified!==true||!Array.isArray(o)||o.length!==6||new Set(o).size!==6||!o.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){unresolved++;continue;}
  const a=s.players?.[1]?.stats,b=s.players?.[2]?.stats;
  const values=[num(a?.nationwide?.winRate,10),num(b?.nationwide?.winRate,10),num(a?.averageST,.5),num(b?.averageST,.5)];
  if(values.includes(null)){missing++;continue;}
  const [w1,w2,t1,t2]=values,winBand=band(w1-w2,.5),stBand=band(t2-t1,.02);
  for(const venue of [0,v.venue]){
   const key=JSON.stringify([venue,winBand,stBand]);
   if(!groups.has(key))groups.set(key,{venue,winBand,stBand,n:0,first:0,second:0,third:0,outside:0,boat2Wins:0});
   const g=groups.get(key),rank=o.indexOf(1)+1;g.n++;g.first+=+(rank===1);g.second+=+(rank===2);g.third+=+(rank===3);g.outside+=+(rank>=4);g.boat2Wins+=+(o[0]===2);
  }
 }
 return {rows:[...groups.values()],missing,excluded,unresolved,scope:'descriptive_boat_number_not_course'};
}
if(process.argv.includes('--self-test')){
 const s={players:{1:{stats:{nationwide:{winRate:5.5},averageST:.18}},2:{stats:{nationwide:{winRate:6},averageST:.16}}},result:{verified:true,finishOrder:[2,1,3,4,5,6]}};
 const a=summarizeJointAbility({venues:{21:{venue:21,races:{1:s,2:{...s,players:{}}}}}});
 assert.equal(a.missing,1);assert.equal(a.rows.length,2);assert.equal(a.rows[0].winBand,'disadvantage');assert.equal(a.rows[0].stBand,'disadvantage');assert.equal(a.rows[0].second,1);console.log('AXIS_JOINT_ABILITY_FIXTURE passed');
}
