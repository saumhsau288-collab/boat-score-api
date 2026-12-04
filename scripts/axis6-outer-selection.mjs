import assert from 'node:assert/strict';
// Descriptive comparison on identical archived races; never changes the actual exhibition formation.
export function compareOuterSelection(index){
 const groups=new Map(),variants=new Map(),innerVariants=new Map(),selectedVariants=new Map(),coverage={eligible:0,missing:0,excluded:0,unresolved:0,missingBefore:0,invalidBefore:0,commonMissing:0,commonEligible:0,innerEligible:0,innerMissing:0};
 const six=(a)=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 const num=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max?x:null;
 const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  const o=s.result?.finishOrder;if(s.result?.verified!==true||!six(o)){coverage.unresolved++;continue;}
  const b=s.before;if(!b){coverage.missingBefore++;continue;}
  const rows=b.start?.rows,c=Date.parse(b.capturedAt),d=Date.parse(b.deadlineAt);
  if(b.date!==index.date||b.venue!==s.venue||b.race!==s.race||!(c<d)||d-c>900000||day(c)!==index.date||day(d)!==index.date||b.start?.verified!==true||!six(rows?.map(x=>x.boat))||!six(rows?.map(x=>x.course))){coverage.invalidBefore++;continue;}
  const sorted=rows.slice().sort((a,b)=>a.course-b.course);
  const stats=sorted.map(x=>{const a=s.players?.[x.boat]?.stats;return {w:num(a?.nationwide?.winRate,10),t:num(a?.averageST,.5),l:num(a?.local?.winRate,10),score:Number.isFinite(s.players?.[x.boat]?.score)?s.players[x.boat].score:null};});
  if(stats.slice(2).some(x=>x.w===null||x.t===null)){coverage.missing++;continue;}
  const weak=i=>stats[i].w-stats[i-1].w<=-.5+1e-9&&stats[i].t-stats[i-1].t>=.02-1e-9;
  const selected=weak(3)?weak(4)?5:4:3;
  coverage.eligible++;
  // Independent common cohort for national/ST comparisons; no local or score requirement.
  if(stats.some(x=>x.w===null||x.t===null)){coverage.innerMissing++;}
  else{
   coverage.innerEligible++;
   const mean=(i,key)=>stats.slice(0,i).reduce((sum,x)=>sum+x[key],0)/i;
   const nationalWeak=(i,cut)=>stats[i].w-stats[i-1].w<=-cut+1e-9;
   const pick=rule=>rule(3)?rule(4)?5:4:3;
   const raw=pick(i=>nationalWeak(i,.5));
   // Destination gate: require the replacement to meet the mean national win rate
   // of all inside courses AND not have slower average ST than that mean.
   const good=i=>stats[i].w>=mean(i,'w')-1e-9&&stats[i].t<=mean(i,'t')+1e-9;
   const choices={fixed4:3,adjacent_win_03:pick(i=>nationalWeak(i,.3)),adjacent_win_05:raw,adjacent_win_07:pick(i=>nationalWeak(i,.7)),adjacent_win_10:pick(i=>nationalWeak(i,1)),inner_mean_win_05:pick(i=>stats[i].w<=mean(i,'w')-.5+1e-9),inner_mean_st_02:pick(i=>stats[i].t>=mean(i,'t')+.02-1e-9),inner_mean_both:pick(i=>stats[i].w<=mean(i,'w')-.5+1e-9&&stats[i].t>=mean(i,'t')+.02-1e-9),destination_gate:raw===3||good(raw)?raw:3};
   const weakWin=i=>nationalWeak(i,.3),weakST=i=>stats[i].t>=mean(i,'t')+.02-1e-9;
   const either=pick(i=>weakWin(i)||weakST(i));
   const both=pick(i=>weakWin(i)&&weakST(i));
   Object.assign(choices,{combined_and:both,combined_or:either,combined_or_gate:either===3||good(either)?either:3,win03_gate:choices.adjacent_win_03===3||good(choices.adjacent_win_03)?choices.adjacent_win_03:3});
   // Asymmetric rules: if sixth-course gate fails, keep the fifth, not the fourth.
   const staged=rule=>weakWin(3)?rule()?5:4:3;
   Object.assign(choices,{
    staged_45_only:staged(()=>false),
    staged_56_win05:staged(()=>nationalWeak(4,.5)),
    staged_56_win07:staged(()=>nationalWeak(4,.7)),
    staged_56_win10:staged(()=>nationalWeak(4,1)),
    staged_56_win_st:staged(()=>nationalWeak(4,.5)&&stats[4].t-stats[3].t>=.02-1e-9),
    staged_56_destination:staged(()=>weakWin(4)&&good(5)&&stats[5].w>=stats[4].w+.3-1e-9&&stats[5].t<=stats[4].t+1e-9)
   });
   for(const [method,i] of Object.entries(choices)){
    const rank=o.indexOf(sorted[i].boat),base=o.indexOf(sorted[3].boat);
    for(const venue of [0,v.venue]){
     const key=JSON.stringify([venue,method]);
     if(!innerVariants.has(key))innerVariants.set(key,{venue,method,n:0,first:0,top2:0,top3:0,course4:0,course5:0,course6:0,top2Gain:0,top2Loss:0,top3Gain:0,top3Loss:0,followerN:0,top2WithFollower:0});
     const g=innerVariants.get(key);g.n++;g.first+=+(rank===0);g.top2+=+(rank<2);g.top3+=+(rank<3);g['course'+(i+1)]++;
     g.top2Gain+=+(rank<2&&base>=2);g.top2Loss+=+(rank>=2&&base<2);g.top3Gain+=+(rank<3&&base>=3);g.top3Loss+=+(rank>=3&&base<3);
     if(i<5){const fr=o.indexOf(sorted[i+1].boat);g.followerN++;g.top2WithFollower+=+(rank<2&&fr<3&&rank<fr);}
     const sk=JSON.stringify([venue,method,i+1]);
     if(!selectedVariants.has(sk))selectedVariants.set(sk,{venue,method,selectedCourse:i+1,n:0,first:0,top2:0,top3:0,fixedFirst:0,fixedTop2:0,fixedTop3:0});
     const sg=selectedVariants.get(sk);sg.n++;sg.first+=+(rank===0);sg.top2+=+(rank<2);sg.top3+=+(rank<3);sg.fixedFirst+=+(base===0);sg.fixedTop2+=+(base<2);sg.fixedTop3+=+(base<3);

    }
   }
  }
  // All seven variants use exactly the same complete cases, separate from the original cohort.
  if(stats.slice(2).some(x=>x.l===null||x.score===null)){coverage.commonMissing++;}
  else{
   coverage.commonEligible++;
   const delta=(i,key)=>stats[i][key]-stats[i-1][key];
   const rules={
    fixed4:()=>false,
    national:i=>delta(i,'w')<=-.5+1e-9,
    averageST:i=>delta(i,'t')>=.02-1e-9,
    both:weak,
    score:i=>delta(i,'score')<=-5,
    local:i=>delta(i,'l')<=-.5+1e-9,
    blended:i=>(delta(i,'w')+delta(i,'l'))/2<=-.5+1e-9
   };
   for(const [method,rule] of Object.entries(rules)){
    const i=rule(3)?rule(4)?5:4:3,rank=o.indexOf(sorted[i].boat),baseRank=o.indexOf(sorted[3].boat);
    for(const venue of [0,v.venue]){
     const key=JSON.stringify([venue,method]);
     if(!variants.has(key))variants.set(key,{venue,method,n:0,first:0,top2:0,top3:0,course4:0,course5:0,course6:0,top2Gain:0,top2Loss:0,top3Gain:0,top3Loss:0});
     const g=variants.get(key);g.n++;g.first+=+(rank===0);g.top2+=+(rank<2);g.top3+=+(rank<3);g['course'+(i+1)]++;
     g.top2Gain+=+(rank<2&&baseRank>=2);g.top2Loss+=+(rank>=2&&baseRank<2);
     g.top3Gain+=+(rank<3&&baseRank>=3);g.top3Loss+=+(rank>=3&&baseRank<3);
    }
   }
  }

  for(const venue of [0,v.venue])for(const [method,i] of [['fixed4',3],['shift456',selected]]){
   for(const scope of ['all','selected_'+(selected+1)]){
    const key=JSON.stringify([venue,method,scope]);
    if(!groups.has(key))groups.set(key,{venue,method,scope,n:0,first:0,top2:0,top3:0,course4:0,course5:0,course6:0,followerN:0,top2WithFollower:0});
    const g=groups.get(key),rank=o.indexOf(sorted[i].boat);g.n++;g.first+=+(rank===0);g.top2+=+(rank<2);g.top3+=+(rank<3);g['course'+(i+1)]++;
    if(i<5){const fr=o.indexOf(sorted[i+1].boat);g.followerN++;g.top2WithFollower+=+(rank<2&&fr<3&&rank<fr);}
   }
  }
 }
 return {coverage,rows:[...groups.values()],variantRows:[...variants.values()],innerRows:[...innerVariants.values()],selectedRows:[...selectedVariants.values()],innerScope:'common_six_course_national_ST_complete_cases; destination_gate_returns_to_fixed4_if_replacement_fails; retrospective_descriptive_only',variantScope:'common_complete_cases; local_zero_excluded; retrospective_not_ticket_accuracy',scope:'retrospective_same_races_exhibition_courses_not_boat_numbers; weak=both_national_win_rate_0.5_lower_and_averageST_0.02_slower_than_immediate_inner'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',id={date,venue:21,race:1};
 const s={...id,before:{...id,capturedAt:'2026-12-04T00:50:00Z',deadlineAt:'2026-12-04T01:00:00Z',start:{verified:true,rows:[1,2,3,4,5,6].map(boat=>({boat,course:boat}))}},result:{verified:true,finishOrder:[6,1,2,3,4,5]},players:Object.fromEntries([1,2,3,4,5,6].map(boat=>[boat,{score:boat===3?70:boat===4?60:boat===5?50:80,stats:{local:{winRate:boat===3?7:boat===4?6:boat===5?5:7},nationwide:{winRate:boat===3?7:boat===4?6:boat===5?5:7},averageST:boat===3?.12:boat===4?.15:boat===5?.18:.13}}]))};
 const run=()=>compareOuterSelection({date,venues:{21:{venue:21,races:{1:s}}}});
 let g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course6,1);assert.equal(g.first,1);assert.equal(g.followerN,0);
 s.players[5].stats.nationwide.winRate=7;g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course5,1);
 s.players[4].stats.averageST=.12;g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course4,1);
 const a=run();assert.equal(a.coverage.innerEligible,1);assert.equal(a.innerRows.filter(x=>x.venue===0).length,19);assert.equal(a.innerRows.find(x=>x.venue===0&&x.method==='adjacent_win_05').course5,1);assert.equal(a.innerRows.find(x=>x.venue===0&&x.method==='combined_or').course6,1);assert.equal(a.selectedRows.find(x=>x.venue===0&&x.method==='combined_or').selectedCourse,6);assert.equal(a.innerRows.find(x=>x.venue===0&&x.method==='combined_and').course4,1);assert.equal(a.coverage.commonEligible,1);assert.equal(a.variantRows.filter(x=>x.venue===0).length,7);assert.equal(a.variantRows.find(x=>x.venue===0&&x.method==='score').course6,1);
 // Independent fixtures for asymmetric selection: fifth remains when sixth fails.
 const choice=(method)=>run().selectedRows.find(x=>x.venue===0&&x.method===method).selectedCourse;
 assert.equal(choice('staged_45_only'),5);
 assert.equal(choice('staged_56_win05'),5);
 s.players[5].stats.nationwide.winRate=5.4;
 assert.equal(choice('staged_56_win05'),6);
 assert.equal(choice('staged_56_win07'),5);
 assert.equal(choice('staged_56_win_st'),6);
 assert.equal(choice('staged_56_destination'),6);
 s.players[6].stats.nationwide.winRate=5.5;
 assert.equal(choice('staged_56_destination'),5);
 s.players[4].stats.nationwide.winRate=7;
 assert.equal(choice('staged_45_only'),4);
 assert.equal(choice('staged_56_destination'),4);
 s.players[5].stats.local.winRate=0;assert.equal(run().coverage.commonMissing,1);assert.equal(run().variantRows.length,0);
 console.log('AXIS_OUTER_SELECTION_FIXTURE passed');
}
