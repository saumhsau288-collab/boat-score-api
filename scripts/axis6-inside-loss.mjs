import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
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
 assert.equal(r.coverage.eligible,1);
 s.morning.rankedScores=Array.from({length:6},(_,i)=>({boat:i+1,score:50-i}));
 const bonus=compareConditionalBonus({date:id.date,venues:{21:{venue:21,races:{1:s}}}});
 assert.equal(bonus.coverage.eligible,1);assert.equal(bonus.rows.length,408);assert.ok(bonus.rows.every(x=>x.n===1));assert.equal(r.rows.length,70);
 assert.ok(bonus.rows.some(x=>x.scope==='leader_score_40to59'));
 assert.ok(bonus.rows.some(x=>x.scope==='leader_gap_under5'));
 const find=(report,method)=>report.rows.find(x=>x.venue===0&&x.scope==='all'&&x.method===method);
 for(const target of ['first','third','first_third']){
  const national=find(bonus,'adj_basis_national_'+target);
  assert.equal(national.activated,1);
  for(const basis of ['local','average']){
   const actual=find(bonus,'adj_basis_'+basis+'_'+target);
   assert.deepEqual({...actual,method:national.method},national);
  }
 }
 // Verified local rates reverse the national advantage; zero still falls back.
 s.players[1].stats.local={winRate:8};
 s.players[2].stats.local={winRate:0};
 const localTest=compareConditionalBonus({date:id.date,venues:{21:{venue:21,races:{1:s}}}});
 for(const target of ['first','third','first_third']){
  assert.equal(find(localTest,'adj_basis_national_'+target).activated,1);
  assert.equal(find(localTest,'adj_basis_local_'+target).activated,0);
  assert.equal(find(localTest,'adj_basis_average_'+target).activated,0);
 }
 const g=r.rows.find(x=>x.venue===0&&x.candidate===2&&x.feature==='joint_vs_boat1');
 assert.equal(g.level,'advantage/advantage');assert.equal(g.candidateFirstBoat1Second,1);
 assert.ok(r.rows.filter(x=>x.candidate!==2).every(x=>x.candidateFirst===0));
 assert.ok(r.rows.every(x=>x.n===x.boat1First+x.boat1Second+x.boat1Third+x.boat1Outside));
}
if(process.argv.includes('--self-test')){selfTest();console.log('AXIS_INSIDE_LOSS_FIXTURE passed');}

export function compareConditionalBonus(index){
 const groups=new Map(),coverage={eligible:0,missing:0,excluded:0};
 const metric=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max;
 const valid=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
 const source=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 const start=source.indexOf('function rankFrozenResearchG('),end=source.indexOf('// G+ v1:',start);
 assert.ok(start>=0&&end>start);
 const original=source.slice(start,end).trim();
 assert.equal(original.split('x.boat===1?15:').length,2);
 const model=vm.runInNewContext('('+original.replace('recentBonus=null,researchScores=null)', 'recentBonus=null,insideBonus=15,researchScores=null)').replace('x.boat===1?15:','x.boat===1?insideBonus:')+'\n)',{yellowScoresValid:valid},{timeout:1000});
 const marker="return sum+Math.log((1-blend[j])*rank+blend[j]*(counts[j][boat]+2)/(965+12));";
 assert.equal(original.split(marker).length,2);
 const positional=vm.runInNewContext('('+original.replace('recentBonus=null,researchScores=null)', 'recentBonus=null,positionFactors=null,researchScores=null)').replace(marker,"return sum+Math.log((1-blend[j])*rank+blend[j]*(counts[j][boat]+2)/(965+12))+Math.log(positionFactors?.[j]?.[boat]??1);")+'\n)',{yellowScoresValid:valid},{timeout:1000});
 const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  const m=s.morning,r=s.result,o=r?.finishOrder,c=Date.parse(m?.capturedAt),d=Date.parse(m?.deadlineAt);
  const same=x=>x?.date===index.date&&x.venue===s.venue&&x.race===s.race;
  const w=Array.from({length:6},(_,i)=>s.players?.[i+1]?.stats?.nationwide?.winRate),t=Array.from({length:6},(_,i)=>s.players?.[i+1]?.stats?.averageST);
  if(!same(m)||!same(r)||m.ready!==true||m.officialVerified!==true||m.statsVerified!==true||!valid(m.rankedScores)||!(c<d)||day(c)!==index.date||day(d)!==index.date||r.verified!==true||!Array.isArray(o)||o.length!==6||new Set(o).size!==6||!o.every(x=>Number.isInteger(x)&&x>=1&&x<=6)||!w.every(x=>metric(x,10))||!t.every(x=>metric(x,.5))){coverage.missing++;continue;}
  const risk=w[1]-w[0]>=.5-1e-9&&t[0]-t[1]>=.02-1e-9;
  const equal=Math.abs(w[1]-w[0])<.5-1e-9&&Math.abs(t[0]-t[1])<.02-1e-9;
  const actual=o.slice(0,3).join('-'),hit=a=>+a.some(x=>x.join('-')===actual);
  const evalP=p=>({main6:hit(p.main.slice(0,6)),main10:hit(p.main),upset4:hit(p.upset),combined14:hit([...p.main,...p.upset])});
  const base=evalP(model(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,15));
  const scenarios=[['fixed15',15,0],['fixed8',8,1],['fixed18',18,1]];
  for(const low of [0,5,8,10,12])for(const high of [15,18,20]){
   scenarios.push(['risk_'+low+'_equal_'+high,risk?low:equal?high:15,+(risk||equal&&high!==15)]);
  }
  const positionalScenarios=[];
  for(const factor of [.5,.7,.85])for(const target of ['first','second','third','second_third']){
   const factors=Array.from({length:3},()=>Array(7).fill(1));
   if(risk)for(const j of target==='second_third'?[1,2]:[target==='first'?0:target==='second'?1:2])factors[j][1]=factor;
   positionalScenarios.push(['position_risk_'+target+'_'+factor,15,+risk,factors]);
  }
  for(const factor of [1.2,1.5,2])for(const target of ['first','second','third','all']){
   const factors=Array.from({length:3},()=>Array(7).fill(1));let active=false;
   for(let i=1;i<6;i++)if(w[i]-w[i-1]>=.5-1e-9&&t[i-1]-t[i]>=.02-1e-9){active=true;for(const j of target==='all'?[0,1,2]:[target==='first'?0:target==='second'?1:2])factors[j][i+1]=factor;}
   positionalScenarios.push(['position_adjacent_'+target+'_'+factor,15,+active,factors]);
  }
  // Compare identical archived races with national/local/average adjacency metrics.
  const local=w.map((national,i)=>{
   const value=s.players?.[i+1]?.stats?.local?.winRate;
   return metric(value,10)?value:national;
  });
  for(const [basis,win] of [['national',w],['local',local],['average',w.map((x,i)=>(x+local[i])/2)]])
   for(const target of ['first','third','first_third']){
    const factors=Array.from({length:3},()=>Array(7).fill(1));let active=false;
    for(let i=1;i<6;i++)if(win[i]-win[i-1]>=.5-1e-9&&t[i-1]-t[i]>=.02-1e-9){
     active=true;
     for(const j of target==='first_third'?[0,2]:[target==='first'?0:2])factors[j][i+1]=1.2;
    }
    positionalScenarios.push(['adj_basis_'+basis+'_'+target,15,+active,factors]);
   }
  // The all-one factors must reproduce the frozen algorithm exactly, not just its hit rate.
  assert.equal(JSON.stringify(positional(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,Array.from({length:3},()=>Array(7).fill(1)))),JSON.stringify(model(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,15)));
  const ranked=[...m.rankedScores].sort((a,b)=>b.score-a.score||a.boat-b.boat);
  const scoreBand=x=>x<30?'under30':x<40?'30to39':x<60?'40to59':'60plus';
  const gap=ranked[0].score-ranked[1].score;
  const gapBand=gap<5?'under5':gap<10?'5to9':gap<15?'10to14':'15plus';
  const scoreScope='leader_score_'+scoreBand(ranked[0].score);
  const gapScope='leader_gap_'+gapBand;
  coverage.eligible++;
  for(const [method,bonus,activated,factors] of [...scenarios,...positionalScenarios]){
   const p=factors?positional(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,factors):model(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,bonus);
   assert.equal(new Set([...p.main,...p.upset].map(x=>x.join('-'))).size,14);
   const x=evalP(p);
   for(const venue of [0,v.venue])for(const scope of ['all',risk?'risk':equal?'equal':'other',scoreScope,gapScope]){
    const key=JSON.stringify([venue,method,scope]);
    if(!groups.has(key))groups.set(key,{venue,method,scope,n:0,activated:0,main6:0,main10:0,upset4:0,combined14:0,main10Gain:0,main10Loss:0});
    const g=groups.get(key);g.n++;g.activated+=activated;
    for(const k of ['main6','main10','upset4','combined14'])g[k]+=x[k];
    g.main10Gain+=+(x.main10>base.main10);g.main10Loss+=+(x.main10<base.main10);
   }
  }
 }
 return {coverage,rows:[...groups.values()],scope:'retrospective_exploratory_same_complete_cases_not_prospective'};
}
