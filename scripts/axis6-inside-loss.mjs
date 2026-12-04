import assert from 'node:assert/strict';
// Descriptive research only. All candidate boats are evaluated BEFORE filtering winners.
export function summarizeInsideLoss(index){
 const groups=new Map(),coverage={eligible:0,missing:0,excluded:0,unresolved:0};
 const metric=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max;
 const band=(x,cut)=>x>=cut-1e-9?'advantage':x<=-cut+1e-9?'disadvantage':'near_equal';
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  const o=s.result?.finishOrder,m=s.morning;
  const same=x=>x?.date===index.date&&x.venue===s.venue&&x.race===s.race;
  if(!same(s.result)||s.result?.verified!==true||!Array.isArray(o)||o.length!==6||new Set(o).size!==6||!o.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){coverage.unresolved++;continue;}
  const c=Date.parse(m?.capturedAt),d=Date.parse(m?.deadlineAt);
  if(!same(m)||m.ready!==true||m.officialVerified!==true||m.statsVerified!==true||!(c<d)){coverage.missing++;continue;}
  const stats=Array.from({length:6},(_,i)=>s.players?.[i+1]?.stats);
  const w=stats.map(x=>x?.nationwide?.winRate),t=stats.map(x=>x?.averageST);
  if(!w.every(x=>metric(x,10))||!t.every(x=>metric(x,.5))){coverage.missing++;continue;}
  coverage.eligible++;
  const rank=o.indexOf(1)+1;
  for(let i=1;i<6;i++){
   const features=[
    ['vs_boat1_win',band(w[i]-w[0],.5)],
    ['vs_boat1_st',band(t[0]-t[i],.02)],
    ['vs_inner_win',band(w[i]-w[i-1],.5)],
    ['vs_inner_st',band(t[i-1]-t[i],.02)],
    ['joint_vs_boat1',band(w[i]-w[0],.5)+'/'+band(t[0]-t[i],.02)],
    ['joint_vs_inner',band(w[i]-w[i-1],.5)+'/'+band(t[i-1]-t[i],.02)],
    ['boat1_vs_boat2',band(w[0]-w[1],.5)+'/'+band(t[1]-t[0],.02)]
   ];
   for(const venue of [0,v.venue])for(const [feature,level] of features){
    const key=JSON.stringify([venue,i+1,feature,level]);
    if(!groups.has(key))groups.set(key,{venue,candidate:i+1,feature,level,n:0,boat1First:0,boat1Second:0,boat1Third:0,boat1Outside:0,candidateFirst:0,candidateFirstBoat1Second:0,candidateFirstBoat1Third:0,candidateFirstBoat1Outside:0});
    const g=groups.get(key),win=o[0]===i+1;g.n++;g.boat1First+=+(rank===1);g.boat1Second+=+(rank===2);g.boat1Third+=+(rank===3);g.boat1Outside+=+(rank>=4);g.candidateFirst+=+win;g.candidateFirstBoat1Second+=+(win&&rank===2);g.candidateFirstBoat1Third+=+(win&&rank===3);g.candidateFirstBoat1Outside+=+(win&&rank>=4);
   }
  }
 }
 return {coverage,rows:[...groups.values()],scope:'descriptive_all_candidate_denominators_boat_number_not_course_no_prediction_changes'};
}
export function selfTest(){
 const id={date:'20261204',venue:21,race:1},s={...id,morning:{...id,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z'},result:{...id,verified:true,finishOrder:[2,1,3,4,5,6]},players:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{stats:{nationwide:{winRate:i===1?7:6},averageST:i===1?.13:.16}}]))};
 const r=summarizeInsideLoss({date:id.date,venues:{21:{venue:21,races:{1:s}}}});
 assert.equal(r.coverage.eligible,1);assert.equal(r.rows.length,70);
 const g=r.rows.find(x=>x.venue===0&&x.candidate===2&&x.feature==='joint_vs_boat1');
 assert.equal(g.level,'advantage/advantage');assert.equal(g.candidateFirstBoat1Second,1);
 assert.ok(r.rows.filter(x=>x.candidate!==2).every(x=>x.candidateFirst===0));
 assert.ok(r.rows.every(x=>x.n===x.boat1First+x.boat1Second+x.boat1Third+x.boat1Outside));
}
if(process.argv.includes('--self-test')){selfTest();console.log('AXIS_INSIDE_LOSS_FIXTURE passed');}
