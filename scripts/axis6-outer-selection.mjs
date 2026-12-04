import assert from 'node:assert/strict';
// Descriptive comparison on identical archived races; never changes the actual exhibition formation.
export function compareOuterSelection(index){
 const groups=new Map(),coverage={eligible:0,missing:0,excluded:0,unresolved:0,missingBefore:0,invalidBefore:0};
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
  const stats=sorted.map(x=>{const a=s.players?.[x.boat]?.stats;return {w:num(a?.nationwide?.winRate,10),t:num(a?.averageST,.5)};});
  if(stats.slice(2).some(x=>x.w===null||x.t===null)){coverage.missing++;continue;}
  const weak=i=>stats[i].w-stats[i-1].w<=-.5+1e-9&&stats[i].t-stats[i-1].t>=.02-1e-9;
  const selected=weak(3)?weak(4)?5:4:3;
  coverage.eligible++;
  for(const venue of [0,v.venue])for(const [method,i] of [['fixed4',3],['shift456',selected]]){
   for(const scope of ['all','selected_'+(selected+1)]){
    const key=JSON.stringify([venue,method,scope]);
    if(!groups.has(key))groups.set(key,{venue,method,scope,n:0,first:0,top2:0,top3:0,course4:0,course5:0,course6:0,followerN:0,top2WithFollower:0});
    const g=groups.get(key),rank=o.indexOf(sorted[i].boat);g.n++;g.first+=+(rank===0);g.top2+=+(rank<2);g.top3+=+(rank<3);g['course'+(i+1)]++;
    if(i<5){const fr=o.indexOf(sorted[i+1].boat);g.followerN++;g.top2WithFollower+=+(rank<2&&fr<3&&rank<fr);}
   }
  }
 }
 return {coverage,rows:[...groups.values()],scope:'retrospective_same_races_exhibition_courses_not_boat_numbers; weak=both_national_win_rate_0.5_lower_and_averageST_0.02_slower_than_immediate_inner'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',id={date,venue:21,race:1};
 const s={...id,before:{...id,capturedAt:'2026-12-04T00:50:00Z',deadlineAt:'2026-12-04T01:00:00Z',start:{verified:true,rows:[1,2,3,4,5,6].map(boat=>({boat,course:boat}))}},result:{verified:true,finishOrder:[6,1,2,3,4,5]},players:Object.fromEntries([1,2,3,4,5,6].map(boat=>[boat,{stats:{nationwide:{winRate:boat===3?7:boat===4?6:boat===5?5:7},averageST:boat===3?.12:boat===4?.15:boat===5?.18:.13}}]))};
 const run=()=>compareOuterSelection({date,venues:{21:{venue:21,races:{1:s}}}});
 let g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course6,1);assert.equal(g.first,1);assert.equal(g.followerN,0);
 s.players[5].stats.nationwide.winRate=7;g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course5,1);
 s.players[4].stats.averageST=.12;g=run().rows.find(x=>x.venue===0&&x.method==='shift456'&&x.scope==='all');assert.equal(g.course4,1);
 console.log('AXIS_OUTER_SELECTION_FIXTURE passed');
}
