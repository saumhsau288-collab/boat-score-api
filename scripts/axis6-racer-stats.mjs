import assert from 'node:assert/strict';
export function summarizeRacers(index){
 const groups=new Map();
 let missingPlayers=0,missingResult=0,excluded=0;
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){excluded++;continue;}
  if(!s.result){missingResult++;continue;}
  if(Object.keys(s.players).length!==6){missingPlayers++;continue;}
  for(const p of Object.values(s.players)){
   const finish=s.result.finishOrder.indexOf(p.boat)+1;
   if(finish<1||finish>6)throw Error('Invalid player finish');
   for(const [type,key] of [['racer',p.racerId],['venue_boat',v.venue+':'+p.boat]]){
    const id=type+':'+key;
    if(!groups.has(id))groups.set(id,{type,key,n:0,first:0,top3:0,scoreN:0,scoreSum:0});
    const g=groups.get(id);g.n++;g.first+=Number(finish===1);g.top3+=Number(finish<=3);
    if(Number.isFinite(p.score)){g.scoreN++;g.scoreSum+=p.score;}
   }
  }
 }
 return {date:index.date,missingPlayers,missingResult,excluded,rows:[...groups.values()].map(g=>({...g,firstRate:100*g.first/g.n,top3Rate:100*g.top3/g.n,meanScore:g.scoreN?g.scoreSum/g.scoreN:null})),scope:'verified_result_with_identified_players',boatMeaning:'boat_number_not_actual_course'};
}
if(process.argv.includes('--self-test')){
 const players=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{boat:i+1,racerId:String(4001+i),score:50+i}]));
 const idx={date:'20261204',venues:{21:{venue:21,races:{1:{players,result:{finishOrder:[2,1,3,4,5,6]}},2:{players,result:null},3:{players,result:{finishOrder:[1,2,3,4,5,6]},exclusion:{}}}}}};
 const r=summarizeRacers(idx);
 assert.equal(r.missingResult,1);assert.equal(r.excluded,1);assert.equal(r.rows.find(x=>x.type==='racer'&&x.key==='4002').firstRate,100);assert.equal(r.rows.find(x=>x.type==='venue_boat'&&x.key==='21:1').firstRate,0);
 console.log('AXIS_RACER_STATS_FIXTURE passed');
}
