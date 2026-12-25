// Replay morning selection (including races with no usable result) before joining outcomes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {focusOrders,focusRule,selectFocus} from '../axis6-focused-orders.mjs';
import {classify,evaluate,fit} from './axis6-paired-holdout.mjs';

async function loadWorker(){
 const file=new URL('../.axis-focus-'+randomUUID()+'.mjs',import.meta.url);
 const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 // Replay the strict pair scoring on Dec 16–18 in a temporary module only.
 const start=src.indexOf('function axisPairBatchForecast('),end=src.indexOf('// Pattern 12 strict favorite',start);
 assert(start>=0&&end>start);
 const guard="before||date<'20261219'||!axisStrictFavoriteLayout";
 const code=src.slice(start,end);
 assert(code.includes(guard));
 const shadow=code.replace('function axisPairBatchForecast(', 'function replayPair(')
  .replace(guard,'before||!axisStrictFavoriteLayout');
 writeFileSync(file,src+'\n'+shadow+'\nexport {axisWideDiverse,axisWideDiverseFrozen,axisNewResearchForecastCore,replayPair,axisPairBatchSelect,axisSampleLabel,axisPairBatchForecast};'+'\nexport {axisFocusChoose,axisNewResearchSaved,axisG2MorningRows,axisMotorPairEvidence,axisFavoriteLayout,axisStrictFavoriteLayout};',{flag:'wx'});
 try{return await import(file);}finally{unlinkSync(file);}
}
const id=r=>r.venue+':'+r.race;
const compare=(a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
export async function makePool(){
 const w=await loadWorker(),pool=[],historical=[],favorites=[],earlier=[],screen=[],reserves=[],comparison=[];
 return {pool,historical,favorites,earlier,screen,reserves,comparison,wide:w.axisWideDiverse,frozen:w.axisWideDiverseFrozen,add(state){
  const d=state.date;
  if(d<'20261206')return;
  const at=Date.parse('2026-12-'+d.slice(6)+'T09:00:00+09:00');
  if(d>='20261216'&&d<'20261221')collectMain(w,state,at,favorites);
  const unique=Map.groupBy(state.records,id);
  // Reserve favorites ordered by boat 1 rank, then by its margin over the best rival.
  for(const [m,...others] of unique.values()){
   if(others.length||m.date!==d||!(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000)||
      new Date(Date.parse(m.capturedAt)+32400000).getUTCHours()!==8)continue;
   const rows=w.axisFavoriteLayout(m)?.rows;
   const one=rows?.find(x=>x.boat===1);
   const saved=d<'20261216'?null:w.axisNewResearchSaved(m.morningNewResearch,m,d,'morning',null,null,at);
   if(d>='20261216'&&!saved?.favorite)continue;
   let review;
   const calc=()=>review??=w.axisNewResearchForecastCore(m,d,null,null,false,null,true);
   const candidate={rows,stats:m.raceCard?.statsByBoat,stored:m.morningWideDiverse,capturedAt:m.capturedAt,
    ranking:()=>saved?.scenarioOrders??calc()?.scenarioOrders,day:d,venue:m.venue,race:m.race,deadline:Date.parse(m.deadlineAt),
    priority:one?one.score-rows.find(x=>x.boat!==1).score:null,
    picks:()=> (saved||calc())?.favorite?.orders};
   comparison.push(candidate);
   if(rows)reserves.push(candidate);
  }
  const addScreen=m=>{
   if(unique.get(id(m))?.length!==1||m.date!==d||!(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000))return;
   screen.push({day:d,venue:m.venue,race:m.race,deadline:Date.parse(m.deadlineAt),scores:m.rankedScores});
  };
  // Earlier archives lack the paired extension. Screen before joining outcomes.
  if(d<'20261216'){
   const seen=new Set();
   for(const group of Map.groupBy(state.records,id).values()){
    const [m]=group;
    if(group.length!==1||m.date!==d||!(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000)||
       new Date(Date.parse(m.capturedAt)+32400000).getUTCHours()!==8)continue;
    const layout=w.axisFavoriteLayout(m);
    if(!layout)continue;
    const kind=w.axisStrictFavoriteLayout(layout)?[layout.g.i.boat,layout.g.o.boat].join(''):w.axisSampleLabel(layout.rows);
    if(!kind)continue;
    const f=w.axisNewResearchForecastCore(m,d,null,null,false,null,true);
    earlier.push({day:d,venue:m.venue,race:m.race,kind,deadline:Date.parse(m.deadlineAt),
     tickets:f?{favorite:f.favorite.orders,common:f.orders}:null});
   }
   for(const m of state.records){
    const rule=focusRule(m.rankedScores);
    if(m.date!==d||!m.ready||!m.officialVerified||!m.statsVerified||
       !(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000)||
       new Date(Date.parse(m.capturedAt)+9*3600000).getUTCHours()!==8||
       w.axisStrictFavoriteLayout(w.axisFavoriteLayout(m))||seen.has(id(m)))continue;
    seen.add(id(m));
    addScreen(m);
    if(!rule)continue;
    historical.push({day:d,venue:m.venue,race:m.race,rule,deadline:Date.parse(m.deadlineAt),deadlineAt:m.deadlineAt});
   }
  }
  const morning=w.axisG2MorningRows(state.records,d,null,at).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
  const g2=new Set(morning.filter(p=>p.g2Saved).map(id)),main=[];
  for(const m of state.records){
   if(!g2.has(id(m))||Date.parse(m.deadlineAt)<=at+120000||
      !w.axisNewResearchSaved(m.morningNewResearch,m,d,'morning',null,null,at))continue;
   const layout=w.axisFavoriteLayout(m);
   if(w.axisStrictFavoriteLayout(layout)){main.push(m);continue;}
   if(d>='20261216')addScreen(m);
   const x=classify(m.rankedScores);
   const motor=w.axisMotorPairEvidence(m);
   if(motor)x.tags.push(motor.method);
   pool.push({...x,ranking:()=>w.axisNewResearchSaved(m.morningNewResearch,m,d,'morning',null,null,at)?.scenarioOrders??w.axisNewResearchForecastCore(m,d,null,null,false,null,true)?.scenarioOrders,rule:focusRule(m.rankedScores),deadlineAt:m.deadlineAt,day:d,venue:m.venue,race:m.race,deadline:Date.parse(m.deadlineAt)});
  }
  if(d>='20261221')return; // Later dates use the integrated joint audit.
  assert(main.length<=20);
  const live=w.axisFocusChoose(state.records,morning,main,at,d);
  const independent=selectFocus(pool.filter(r=>r.day===d));
  for(const method of ['single','combined']){
   assert.deepEqual(live.groups[method].map(id),independent[method].map(id));
   for(const p of live.groups[method])assert.deepEqual(p.forecast.orders,focusOrders(p.rule));
  }
  console.log('AXIS_FOCUS_WORKER '+JSON.stringify({date:d,main:main.length,eligible:live.eligible,single:live.groups.single.length,combined:live.groups.combined.length}));
 }};
}

const orders=[];
for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
// Position strength uses only top-three finishes in the training band. Smooth by
// one observation per cell. Explicit diversification reserves at most three tickets.
function strength(train){
 const counts=()=>Array.from({length:3},()=>Array(6).fill(1));
 const boat=counts(),rank=counts();
 for(const r of train)r.actual.forEach((b,i)=>{boat[i][b-1]++;rank[i][r.rank.indexOf(b)]++;});
 return {boat,rank};
}
export function focus(row,stats,chaos,diverse){
 const ranked=orders.map(t=>{
  let weight=1;
  t.forEach((b,i)=>{
   const score=stats.boat[i][b-1]*stats.rank[i][row.rank.indexOf(b)];
   weight*=i===0||chaos&&i===1?score:Math.sqrt(score);
  });
  return {t,weight};
 }).sort((a,b)=>b.weight-a.weight||a.t.join('').localeCompare(b.t.join(''))).map(p=>p.t);
 const picks=ranked.slice(0,diverse?7:10);
 if(diverse){
  for(const i of chaos?[0,1,1]:[0,0,0]){
   const t=ranked.find(a=>!picks.some(b=>a[i]===b[i]));
   if(t)picks.push(t);
  }
  for(const a of ranked)if(picks.length<10&&!picks.includes(a))picks.push(a);
 }
 return picks;
}

const specs=[
 ['hole','34','boat-podium3Conditional'],['hole','56','rank-secondCoverage0.5'],['hole','close','boat-secondCoverage0.5'],
 ['hole','single','boat-frequency'],['chaos','23','rank-adjacentFinish'],['chaos','12','boat-podium4Conditional'],
 ['chaos','56','rank-wide20to10'],['chaos','combined','boat-frequency']
];
const summary=x=>[x.n,x.h,x.pay,x.target,x.th,x.max,...x.miss,x.order,x.one,x.capped];
const print=(k,x)=>console.log('AXIS_FOCUS_'+k+' '+JSON.stringify(x));
export function replay(allRows,allPool,historical=[],favorites=[],earlier=[]){
 const coverage={},exPairs={};
 for(const r of allRows){
  const c=coverage[r.day]??={total:0,verified:0};c.total++;
  const ex=r.preRace?.exhibition,st=r.preRace?.avg,sc=r.boatScores;
  if(!Array.isArray(ex)||ex.length!==6||!ex.every(Number.isFinite))continue;
  c.verified++;
  if(!Array.isArray(st)||!Array.isArray(sc))continue;
  for(let i=0;i<5;i++){
   if(!Number.isFinite(st[i])||!Number.isFinite(st[i+1])||!Number.isFinite(sc[i])||!Number.isFinite(sc[i+1])||Math.abs(sc[i]-sc[i+1])>5||Math.abs(st[i]-st[i+1])>.0200001)continue;
   const diff=Math.round((ex[i]-ex[i+1])*100),abs=Math.abs(diff),band=abs<=2?'equal':abs<=5?'small':abs<=9?'medium':'large',direction=diff>0?'outerFast':diff<0?'innerFast':'tie';
   const k=[r.day<'20261206'?'fit':r.day<'20261217'?'screen':'check',String(i+1)+(i+2),band,direction].join('|');
   const q=exPairs[k]??={n:0,h2:0,h3:0,inner:[0,0,0],outer:[0,0,0]};q.n++;q.h2+=+(r.yen>=2000);q.h3+=+(r.yen>=3000);r.actual.forEach((b,j)=>{q.inner[j]+=+(b===i+1);q.outer[j]+=+(b===i+2)});
  }
 }
 print('EXHIBITION_ADJACENT',{coverage,exPairs});
 const rows=allRows.filter(r=>r.day<'20261220');
 const pool=allPool.filter(r=>r.day>='20261217'&&r.day<'20261220');
 const fitRows=rows.filter(r=>r.day<'20261206');
 // Read-only adjacent score audit: fixed thresholds, separate time blocks.
 const adjacent={};
 for(const r of rows){
  const scores=r.boatScores;if(!Array.isArray(scores)||scores.length!==6||!scores.every(Number.isFinite))continue;
  const band=r.yen<2000?'under2000':r.yen<3000?'2000-2999':r.yen<5000?'3000-4999':r.yen<10000?'5000-9999':'10000+';
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':'late';
  for(const gap of [2,5,8]){
   const pairs=Array.from({length:5},(_,i)=>i+1).filter(b=>Math.abs(scores[b-1]-scores[b])<=gap);
   const groups=['all',...pairs.map(b=>'pair'+b+(b+1)),...pairs.filter(b=>pairs.includes(b+1)).map(b=>'triple'+b+(b+1)+(b+2)), 'pairCount'+pairs.length];
   for(const group of groups){
    const k=[period,gap,group,band].join(':');
    const x=adjacent[k]??={n:0,winner:[0,0,0,0,0,0],rankWinner:[0,0,0,0,0,0],innerWin:0,outerWin:0,bothPodium:0,innerOnly:0,outerOnly:0,neither:0,outerFirstInnerPodium:0,innerFirstOuterPodium:0,stKnown:0,stClose:0};
    x.n++;x.winner[r.actual[0]-1]++;x.rankWinner[r.rank.indexOf(r.actual[0])]++;
    if(group.startsWith('pair')&&group.length===6){
     const b=Number(group[4]),i=r.actual.includes(b),o=r.actual.includes(b+1);
     x.innerWin+=+(r.actual[0]===b);x.outerWin+=+(r.actual[0]===b+1);
     x.bothPodium+=+(i&&o);x.innerOnly+=+(i&&!o);x.outerOnly+=+(!i&&o);x.neither+=+(!i&&!o);
     x.outerFirstInnerPodium+=+(r.actual[0]===b+1&&i);x.innerFirstOuterPodium+=+(r.actual[0]===b&&o);
     const st=r.preRace?.avg;if(st?.[b-1]>0&&st?.[b]>0){x.stKnown++;x.stClose+=+(Math.abs(st[b-1]-st[b])<=0.02000001);}
    }
   }
  }
 }
 print('ADJACENT_SCORE_BANDS',{rows:rows.length,scoreRows:rows.filter(r=>Array.isArray(r.boatScores)).length,adjacent});
 const layouts={};
 for(const r of rows){
  const v=r.boatScores;if(!Array.isArray(v)||v.length!==6||!v.every(Number.isFinite))continue;
  const edges=Array.from({length:5},(_,i)=>i+1).filter(b=>Math.abs(v[b-1]-v[b])<=5);
  const runs=[];for(const b of edges){const last=runs.at(-1);if(last&&last.at(-1)===b)last.push(b+1);else runs.push([b,b+1]);}
  const shape=runs.map(g=>g.join('')).join('+')||'none';
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':'late';
  const groups=['all','shape:'+shape,'runs:'+runs.map(g=>g.length).sort().join('+')];
  for(const g of runs){
   const lo=g[0],hi=g.at(-1),top=r.rank[0];
   const pos=g.includes(top)?'inside':top===lo-1?'innerAdjacent':top===hi+1?'outerAdjacent':'other';
   const st=r.preRace?.avg,known=g.every(b=>st?.[b-1]>0);
   const close=known&&Math.max(...g.map(b=>st[b-1]))-Math.min(...g.map(b=>st[b-1]))<=0.02000001;
   groups.push('group:'+g.join('')+':top:'+pos,'group:'+g.join('')+':st:'+(known?(close?'close':'different'):'unknown'));
  }
  for(const group of new Set(groups)){
   const x=layouts[period+'|'+group]??={n:0,high2:0,high3:0,high5:0,winner:[0,0,0,0,0,0],highRank:[0,0,0,0,0,0],highOrders:{}};
   x.n++;x.high2+=+(r.yen>=2000);x.high3+=+(r.yen>=3000);x.high5+=+(r.yen>=5000);
   if(r.yen>=3000){x.winner[r.actual[0]-1]++;x.highRank[r.rank.indexOf(r.actual[0])]++;const k=r.actual.join('');x.highOrders[k]=(x.highOrders[k]||0)+1;}
  }
 }
 print('ADJACENT_LAYOUTS',{layouts});
 const rankLayouts={};
 for(const r of rows){
  const v=r.boatScores;if(!Array.isArray(v)||v.length!==6||!v.every(Number.isFinite))continue;
  const edges=Array.from({length:5},(_,i)=>i+1).filter(b=>Math.abs(v[b-1]-v[b])<=5);
  const runs=[];for(const b of edges){const last=runs.at(-1);if(last&&last.at(-1)===b)last.push(b+1);else runs.push([b,b+1]);}
  const shape=runs.map(g=>g.join('')).join('+');
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':'late';
  const ranks=[1,2,3,4,5,6].map(b=>r.rank.indexOf(b)+1);
  const groups=[];
  if(shape==='34+56')groups.push('34+56');
  for(const g of runs){
   const k=g.join(''),st=r.preRace?.avg;
   if(k==='456'&&g.every(b=>st?.[b-1]>0)&&Math.max(...g.map(b=>st[b-1]))-Math.min(...g.map(b=>st[b-1]))<=0.02000001)groups.push('456close');
   if(['23','45','56'].includes(k)&&g.includes(r.rank[0]))groups.push(k+'top');
  }
  for(const g of groups){
   const patterns=['all','top2:'+r.rank.slice(0,2).join(''),'top3:'+r.rank.slice(0,3).sort((a,b)=>a-b).join(''),'ranks:'+ranks.join('')];
   for(const pattern of patterns){
    const x=rankLayouts[[period,g,pattern].join('|')]??={n:0,high:0,topLost:0,rankPos:Array.from({length:3},()=>Array(6).fill(0)),boatPos:Array.from({length:3},()=>Array(6).fill(0)),topFinish:[0,0,0,0]};
    x.n++;if(r.yen<3000)continue;x.high++;
    x.topLost+=+(r.actual[0]!==r.rank[0]);x.topFinish[r.actual.includes(r.rank[0])?r.actual.indexOf(r.rank[0]):3]++;
    r.actual.forEach((b,i)=>{x.rankPos[i][ranks[b-1]-1]++;x.boatPos[i][b-1]++;});
   }
  }
 }
 print('ADJACENT_RANK_LAYOUTS',{rankLayouts});
 // Chronological comparison, ten unique orders per model, no outcome used at prediction time.
 const groupKeys=r=>{
  const v=r.boatScores;if(!Array.isArray(v)||v.length!==6)return [];
  const edges=Array.from({length:5},(_,i)=>i+1).filter(b=>Math.abs(v[b-1]-v[b])<=5),runs=[];
  for(const b of edges){const last=runs.at(-1);if(last&&last.at(-1)===b)last.push(b+1);else runs.push([b,b+1]);}
  const keys=[];if(runs.map(g=>g.join('')).join('+')==='34+56')keys.push('34+56');
  for(const g of runs){const k=g.join(''),st=r.preRace?.avg;
   if(k==='456'&&g.every(b=>st?.[b-1]>0)&&Math.max(...g.map(b=>st[b-1]))-Math.min(...g.map(b=>st[b-1]))<=0.02000001)keys.push('456close');
   if(['23','45','56'].includes(k)&&g.includes(r.rank[0]))keys.push(k+'top');
  }return keys;
 };
 const comparisons={};
 for(const [from,to] of [['20261206','20261217'],['20261217','20261220']]){
  const train=rows.filter(r=>r.day<from),test=rows.filter(r=>r.day>=from&&r.day<to);
  for(const [type,floor] of [['hole',2000],['chaos',3000]]){
   const model=fit(train,floor).models.find(m=>m.name==='boat-frequency');
   const stats={};
   for(const r of train.filter(r=>r.yen>=floor))for(const g of groupKeys(r)){
    const x=stats[g]??={n:0,pos:Array.from({length:3},()=>Array(6).fill(0))};x.n++;r.actual.forEach((b,i)=>x.pos[i][b-1]++);
   }
   const totals={};
   for(const r of test){
    const g=groupKeys(r).find(k=>stats[k]?.n>=5);if(!g)continue;
    const base=model.orders.map(t=>t.map(b=>model.mode==='boat'?b:r.rank[b-1]));
    const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
    const x=stats[g],prior=t=>{const i=base.findIndex(o=>o.join('')===t.join(''));return i<0?0.3:1-i*0.04;};
    const pick=positions=>all.slice().sort((a,b)=>{
     const weight=t=>prior(t)*positions.reduce((w,i)=>w*(x.pos[i][t[i]-1]+2)/(x.n+12)*6,1);
     return weight(b)-weight(a);
    }).slice(0,10);
    const variants={base,A:pick([0]),B:pick([1,2]),C:pick([0,1,2]),D:all.filter(t=>t[0]!==r.rank[0]).sort((a,b)=>prior(b)-prior(a)).slice(0,10),E:all.filter(t=>!t.includes(r.rank[0])).sort((a,b)=>prior(b)-prior(a)).slice(0,10)};
    for(const [k,picks] of Object.entries(variants)){const hit=picks.some(t=>t.join('')===r.actual.join(''));for(const key of [k,g+'|'+k,...(g==='45top'?[g+'-first'+r.rank[0]+'|'+k,g+'-top2-'+r.rank.slice(0,2).join('')+'|'+k,...(r.preRace?.avg?.[3]>0&&r.preRace?.avg?.[4]>0?[g+'-st-'+(Math.abs(r.preRace.avg[3]-r.preRace.avg[4])<=0.02000001?'close':'different')+'|'+k]:[])]:[])]){const z=totals[key]??={n:0,h:0,pay:0,stake:0};z.n++;z.h+=+hit;z.pay+=hit?r.yen:0;z.stake+=picks.length*100;}}
   }
   comparisons[from+'|'+type]=totals;
  }
 }
 print('ADJACENT_POSITION_COMPARE',{comparisons});
 const adjacent45detail={};
 for(const r of rows){
  if(!groupKeys(r).includes('45top'))continue;
  const st=r.preRace?.avg,delta=st?.[3]>0&&st?.[4]>0?st[4]-st[3]:null;
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':'late';
  const keys=['all','top2:'+r.rank.slice(0,2).join(''),'innerBest:'+r.rank.find(b=>b<=3),'sixRank:'+(r.rank.indexOf(6)+1),'st:'+(delta===null?'unknown':delta>0.02000001?'4faster':delta< -0.02000001?'5faster':'close')];
  for(const k of keys){const x=adjacent45detail[[period,r.rank[0],k].join('|')]??={n:0,bands:[0,0,0,0,0],pos:Array.from({length:5},()=>Array.from({length:3},()=>Array(6).fill(0))),orders:{}};const b=r.yen<2000?0:r.yen<4000?1:r.yen<6000?2:r.yen<8000?3:4;x.n++;x.bands[b]++;r.actual.forEach((v,i)=>x.pos[b][i][v-1]++);const o=b+':'+r.actual.join('');x.orders[o]=(x.orders[o]||0)+1;}
 }
 print('ADJACENT45_DETAIL',{adjacent45detail});
 const st45holdout={};
 for(const r of rows){
  if(!groupKeys(r).includes('45top'))continue;
  const st=r.preRace?.avg;if(!(st?.[3]>0&&st?.[4]>0))continue;
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':'late';
  const close=Math.abs(st[3]-st[4])<=0.02000001;
  for(const k of ['all',close?'close':'different', (close?'close':'different')+':top'+r.rank[0]]){
   const x=st45holdout[period+'|'+k]??={n:0,h2:0,h4:0,h8:0,topOut:0,pos:Array.from({length:3},()=>Array(6).fill(0))};
   x.n++;x.h2+=+(r.yen>=2000);x.h4+=+(r.yen>=4000);x.h8+=+(r.yen>=8000);x.topOut+=+!r.actual.includes(r.rank[0]);r.actual.forEach((b,i)=>x.pos[i][b-1]++);
  }
 }
 print('ADJACENT45_ST_PERIOD',{st45holdout});
 const later45={dates:{},groups:{}};
 for(const r of allRows.filter(r=>r.day>='20261220')){
  later45.dates[r.day]=(later45.dates[r.day]||0)+1;
  if(!groupKeys(r).includes('45top'))continue;
  const st=r.preRace?.avg;if(!(st?.[3]>0&&st?.[4]>0))continue;
  const k=Math.abs(st[3]-st[4])<=0.02000001?'close':'different';
  const x=later45.groups[k]??={n:0,h2:0,h3:0,h8:0,topOut:0,pos:Array.from({length:3},()=>Array(6).fill(0))};
  x.n++;x.h2+=+(r.yen>=2000);x.h3+=+(r.yen>=3000);x.h8+=+(r.yen>=8000);x.topOut+=+!r.actual.includes(r.rank[0]);r.actual.forEach((b,i)=>x.pos[i][b-1]++);
 }
 print('ADJACENT45_LATER_COVERAGE',{later45});
 const pairGrid={};
 for(const r of allRows){
  const v=r.boatScores,st=r.preRace?.avg;if(!Array.isArray(v)||v.length!==6||!v.every(Number.isFinite))continue;
  const period=r.day<'20261206'?'early':r.day<'20261217'?'middle':r.day<'20261220'?'late':'later';
  for(let b=1;b<=5;b++){
   if(!(st?.[b-1]>0&&st?.[b]>0))continue;
   for(const gap of [2,5,8])for(const dt of [0.01,0.02,0.03]){
    if(Math.abs(v[b-1]-v[b])>gap||Math.abs(st[b-1]-st[b])>dt+1e-8)continue;
    const top=r.rank[0],p=top===b?'inner':top===b+1?'outer':top<b?'inside':'outside';
    const key=[period,b,gap,dt,p].join('|');
    const x=pairGrid[key]??={n:0,h2:0,h3:0,innerWin:0,outerWin:0,topOut:0,pos:Array.from({length:3},()=>Array(6).fill(0))};
    x.n++;x.h2+=+(r.yen>=2000);x.h3+=+(r.yen>=3000);x.innerWin+=+(r.actual[0]===b);x.outerWin+=+(r.actual[0]===b+1);x.topOut+=+!r.actual.includes(top);r.actual.forEach((a,i)=>x.pos[i][a-1]++);
   }
  }
 }
 print('ADJACENT_PAIR_GRID',{pairGrid});
 const pairExclusion={};
 for(const [from,to] of [['20261206','20261217'],['20261217','20261220'],['20261220','20261226']]){
  const train=allRows.filter(r=>r.day<from),test=allRows.filter(r=>r.day>=from&&r.day<to);
  for(const [type,floor] of [['hole',2000],['chaos',3000]]){
   const model=fit(train,floor).models.find(m=>m.name==='boat-frequency');
   if(!model)continue;
   for(const r of test){
    const v=r.boatScores,st=r.preRace?.avg;if(!Array.isArray(v)||v.length!==6||!v.every(Number.isFinite))continue;
    for(const gap of [2,5,8])for(const dt of [0.01,0.02,0.03]){
    const edges=[1,2,3,4,5].filter(b=>st?.[b-1]>0&&st?.[b]>0&&Math.abs(v[b-1]-v[b])<=gap&&Math.abs(st[b-1]-st[b])<=dt+1e-8);
    const top=r.rank[0];if(!edges.includes(top))continue;
    const base=model.orders.map(t=>t.map(b=>model.mode==='boat'?b:r.rank[b-1]));
    const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
    const prior=t=>{const i=base.findIndex(o=>o.join('')===t.join(''));return i<0?0.3:1-i*0.04;};
    const ordered=all.sort((a,b)=>prior(b)-prior(a));
    const variants={base:base.slice(0,10),one:ordered.filter(t=>t[0]!==top+1).slice(0,10),allEdges:ordered.filter(t=>!edges.map(b=>b+1).includes(t[0])).slice(0,10),podium:ordered.filter(t=>!t.includes(top+1)).slice(0,10)};
    if(gap===5&&(dt===0.01||dt===0.03)){
     const excluded=edges.map(b=>b+1),eligible=ordered.filter(t=>!excluded.includes(t[0]));
     for(const [name,positions] of [['second',[1]],['third',[2]],['both',[1,2]]]){
      for(const factor of [1.15,1.35]){
       const weight=t=>prior(t)*positions.reduce((w,i)=>w*(excluded.includes(t[i])?factor:1),1);
       variants[name+factor]=eligible.slice().sort((a,b)=>weight(b)-weight(a)).slice(0,10);
      }
     }
    }

    for(const [k,picks] of Object.entries(variants))for(const group of ['all',edges.length>=2?'multiple':'single','pair'+top,edges.length>=2?(edges.some(b=>edges.includes(b+1))?'connected':'independent'):'singleShape',...(gap===5&&dt===0.01?['venue:'+r.venue,'top2:'+r.rank.slice(0,2).join('')]:[])].map(g=>gap+':'+dt+':'+g)){
     const x=pairExclusion[[from,type,group,k].join('|')]??={n:0,h:0,pay:0,stake:0};const hit=picks.some(t=>t.join('')===r.actual.join(''));x.n++;x.h+=+hit;x.pay+=hit?r.yen:0;x.stake+=picks.length*100;
    }
    }
   }
  }
 }
 print('ADJACENT_PAIR_EXCLUSION',{pairExclusion});









 const results=new Map(allRows.map(r=>[r.day+':'+id(r),r]));
 const stats={};
 for(const type of ['hole','chaos']){
  const high=fitRows.filter(r=>r.yen>=(type==='hole'?2000:3000));
  stats[type]=strength(high);
  print('STRENGTH',{type,...stats[type]});
 }
 selectionStudy(favorites,[...historical,...allPool],results,stats);
 stability([...earlier,...favorites],[...historical,...allPool],results,stats,fitRows);
 // Joint check uses the exact proposed Worker code. Verify its frozen weights
 // against independently computed historical training counts on each live candidate.
 const totals={selected:0,n:0,h:0,pay:0};
 for(const method of ['single','combined']){
  const chaos=method==='combined',floor=chaos?3000:2000,type=chaos?'chaos':'hole';
  const selected=[...Map.groupBy(pool,r=>r.day).values()].flatMap(a=>selectFocus(a)[method]);
  const sample=[];
  const base=fit(fitRows.filter(r=>r.tags.includes(chaos?'23':'34')),floor).models.find(m=>m.name===(chaos?'rank-adjacentFinish':'boat-podium3Conditional'));
  // Compare the original 17-model finalist on the same non-overlapping pool.
  const original=r=>base.orders.map(t=>t.map(n=>chaos?r.rank[n-1]:n));
  for(const r of selected){
   const proposed=focusOrders(r.rule);
   assert.deepEqual(proposed,chaos?focus(r,stats[type],true,true):original(r));
   const found=results.get(r.day+':'+id(r));
   if(found?.role&&found.g2)sample.push({...found,proposed,original:original(r)});
  }
  const compare=list=>Object.fromEntries(['proposed','original','role','g2'].map(source=>[source,evaluate(list,{source},floor)]));
  const outcome=compare(sample);
  coverageAudit(method,[...historical,...allPool],results,stats[type]);
  totals.selected+=selected.length;
  for(const k of ['n','h','pay'])totals[k]+=outcome.proposed[k];
  print('JOINT',{method,selected:selected.length,...outcome,
   days:Object.fromEntries([...Map.groupBy(sample,r=>r.day)].map(([d,v])=>[d,summary(evaluate(v,{source:'proposed'},floor))])),
   venues:Object.fromEntries([...Map.groupBy(sample,r=>r.venue)].map(([d,v])=>[d,summary(evaluate(v,{source:'proposed'},floor))]))});
 }
 assert(totals.n>0&&totals.h<=totals.n&&totals.n<=totals.selected);
 print('TOTAL',{...totals,stake:1000*totals.n,hitRate:100*totals.h/totals.n,returnRate:totals.pay/(10*totals.n)});
 for(const [type,tag,name] of specs){
  const chaos=type==='chaos',floor=chaos?3000:2000;
  const match=r=>r.tags.includes(tag);
  const motor=tag==='single'||tag==='combined';
  const original=fit(motor?fitRows:fitRows.filter(match),floor).models.find(m=>m.name===name);
  assert(original);
  const selected=[...Map.groupBy(pool.filter(match),r=>r.day).values()].flatMap(a=>a.sort(compare).slice(0,20));
  const paired=selected.map(r=>results.get(r.day+':'+id(r))).filter(r=>r?.role&&r?.g2);
  const calc=(list)=>{
   const expanded=list.map(r=>({...r,weighted:focus(r,stats[type],chaos,false),cover:focus(r,stats[type],chaos,true)}));
   return Object.fromEntries([original,...['role','g2','weighted','cover'].map(source=>({source}))].map(m=>[m.source||'original',summary(evaluate(expanded,m,floor))]));
  };
  const dev=motor?[]:rows.filter(r=>r.day>='20261206'&&r.day<'20261217'&&match(r));
  print('RESULT',{type,tag,name,orders:original.orders.map(a=>a.join('')),selected:selected.length,dev:calc(dev),check:calc(paired),
   days:Object.fromEntries([...Map.groupBy(paired,r=>r.day)].map(([d,list])=>[d,calc(list)]))});
 }
 for(const type of ['hole','chaos']){
  const floor=type==='hole'?2000:3000,m=fit(fitRows,floor).models.find(m=>m.name==='boat-frequency');
  const check=rows.filter(r=>r.day>='20261217');
  print('MISSING',{type,baseline:evaluate(check,m,floor),role:evaluate(check,{source:'role'},floor)});
  const variants=['base','swap12','swap23','swap13','full','flow10','flow15','flow20','keep12','keep15','keep20','keep25','mix10','mix15','mix20'];
  const totals=Object.fromEntries(variants.map(k=>[k,{n:0,h:0,pay:0,stake:0}]));
  for(const r of check){
   const base=m.orders.map(t=>t.map(b=>m.mode==='boat'?b:r.rank[b-1]));
   const unique=a=>[...new Map(a.map(t=>[t.join(''),t])).values()];
   const swap=(t,i,j)=>{const a=t.slice();[a[i],a[j]]=[a[j],a[i]];return a;};
   const full=unique([...base,...[[0,1],[1,2],[0,2]].flatMap(([i,j])=>base.map(t=>swap(t,i,j))),...base.map(t=>[t[1],t[2],t[0]]),...base.map(t=>[t[2],t[0],t[1]])]);
   const groups=unique(base.map(t=>t.slice().sort((a,b)=>a-b)));
   const ordered=unique(groups.flatMap(g=>full.filter(t=>t.slice().sort((a,b)=>a-b).join('')===g.join(''))));
   const picks={base,swap12:unique(base.map(t=>swap(t,0,1))),swap23:unique(base.map(t=>swap(t,1,2))),swap13:unique(base.map(t=>swap(t,0,2))),full,flow10:ordered.slice(0,10),flow15:ordered.slice(0,15),flow20:ordered.slice(0,20)};
   const preferred=type==='hole'?picks.swap13:picks.swap12;
   const retained=unique([...base,...preferred,...full]);
   const mixed=unique([...base.slice(0,5),...preferred.slice(0,5),...base,...preferred,...full]);
   for(const cap of [12,15,20,25])picks['keep'+cap]=retained.slice(0,cap);
   for(const cap of [10,15,20])picks['mix'+cap]=mixed.slice(0,cap);
   for(const [k,a] of Object.entries(picks)){
    const x=totals[k],hit=a.some(t=>t.join('')===r.actual.join(''));
    x.n++;x.h+=Number(hit);x.pay+=hit?r.yen:0;x.stake+=a.length*100;
   }
  }
  print('ORDER_FLOW',{type,totals});

 }
}
if(process.argv.includes('--self-test')){
 const p=await makePool();p.add({date:'20261217',records:[]});assert.equal(p.pool.length,0);
 const rank=[3,2,4,1,6,5],s=strength([{actual:[2,5,1],rank}]);
 for(const chaos of [false,true])for(const cover of [false,true]){
  const picks=focus({rank},s,chaos,cover);assert.equal(new Set(picks.map(x=>x.join(''))).size,10);
 }
 console.log('Focus replay passed');
}

// Research only. Never pass outcomes into ticket construction.
function alternatives(rule,stats){
 const base=focusOrders(rule),hole=rule.method==='single';
 const pos=hole?0:2;
 const score=t=>t.reduce((w,b,i)=>{
  const n=stats.boat[i][b-1]*stats.rank[i][rule.rank.indexOf(b)];
  return w*(i===0||!hole&&i===1?n:Math.sqrt(n));
 },1);
 const ranked=orders.map(t=>({t,w:score(t)})).sort((a,b)=>b.w-a.w).map(x=>x.t);
 const out={base};
 for(const mode of hole?['outer','six','outerTwo']:['third','pair','thirdTwo']){
  const n=mode.endsWith('Two')?2:1;
  // Retain the first nine/eight. Require the added boat to be absent even
  // from the original ten. Never drop a ticket if no alternative qualifies.
  const added=[];
  for(let k=0;k<n;k++){
   const eligible=ranked.filter(t=>![...base,...added].some(a=>a[pos]===t[pos]));
   let t=eligible[0];
   if(mode==='six')t=eligible.find(a=>a[0]===6);
   if(mode==='pair')t=eligible.find(a=>base.slice(0,9).some(b=>a[0]===b[0]&&a[1]===b[1]));
   if(t)added.push(t);
  }
  out[mode]=base.slice(0,10-added.length).concat(added);
  assert.equal(new Set(out[mode].map(t=>t.join(''))).size,10);
 }
 // Keep every boat already represented at each position. Prefer to
 // remove the latest redundant ticket, or the weakest by training score.
 for(const mode of hole?['keepOuter','keepSix','weakOuter','weakSix','topSix','topOuter']:['keepThird','weakThird','keepTwo']){
  const picks=base.slice();
  for(let k=0;k<(mode==='keepTwo'?2:1);k++){
   const candidates=ranked.filter(t=>!picks.some(a=>a[pos]===t[pos])&&(!mode.endsWith('Six')||t[0]===6));
   const drop=base.slice().reverse().filter(t=>picks.includes(t));
   if(mode.startsWith('top')){
    // Only trade a boat-one winner when the outer challenger is ranked top two.
    const next=candidates.find(t=>rule.rank.indexOf(t[0])<2);
    if(!next)break;
    const old=drop.find(a=>a[0]===1&&a.every((b,i)=>next[i]===b||picks.some(t=>t!==a&&t[i]===b)));
    if(old)picks[picks.indexOf(old)]=next;
    break;
   }
   if(mode.startsWith('weak'))drop.sort((a,b)=>score(a)-score(b));
   let changed=false;
   for(const old of drop){
    const next=candidates.find(t=>old.every((b,i)=>t[i]===b||picks.some(a=>a!==old&&a[i]===b)));
    if(!next)continue;
    picks[picks.indexOf(old)]=next;
    changed=true;
    break;
   }
   if(!changed)break;
  }
  assert.equal(new Set(picks.map(t=>t.join(''))).size,10);
  assert(base.every(t=>t.every((b,i)=>picks.some(a=>a[i]===b))));
  out[mode]=picks;
 }
 return out;
}

function coverageAudit(method,pool,results,stats){
 const floor=method==='single'?2000:3000;
 const selected=[...Map.groupBy(pool,r=>r.day).values()].flatMap(a=>selectFocus(a)[method]);
 const paired=[];
 for(const p of selected){
  const tickets=alternatives(p.rule,stats);
  const r=results.get(p.day+':'+id(p));
  if(!r||(p.day>='20261216'&&(!r.role||!r.g2)))continue;
  assert.deepEqual(p.rule.rank,r.rank);
  paired.push({...r,...tickets});
 }
 const modes=Object.keys(alternatives({method,rank:[1,2,3,4,5,6]},stats));
 const metrics=(list,source)=>{
  const x=evaluate(list,{source},floor);
  const hit=(r,k)=>r[k].some(t=>t.join('')===r.actual.join(''));
  const gain=list.filter(r=>hit(r,source)&&!hit(r,'base')).length;
  return [x.n,x.h,x.pay,x.th,x.max,...x.miss,gain,gain+evaluate(list,{source:'base'},floor).h-x.h,x.capped];
 };
 const prior=paired.filter(r=>r.day<'20261217');
 const venues={};
 for(const [v,list] of Map.groupBy(prior,r=>r.venue)){
  const scores=modes.filter(k=>/^(base|keep|weak|top)/.test(k)).map(k=>[k,metrics(list,k)]);
  const best=scores.filter(([,x])=>x[0]>=10&&x[1]>=scores[0][1][1]&&x[3]>=2)
   .sort((a,b)=>b[1][10]-a[1][10])[0];
  venues[v]=[list.length,best?.[0]||'base'];
 }
 for(const r of paired)r.local=r[venues[r.venue]?.[1]||'base'];
 for(const [period,test] of [['06-15_proxy',d=>d<'20261216'],['16',d=>d==='20261216'],['17-19',d=>d>='20261217'&&d<'20261220'],['20',d=>d==='20261220']]){
  const list=paired.filter(r=>test(r.day));
  const sources=period==='06-15_proxy'||period==='16'?modes:[...modes,'local'];
  if(period==='17-19'){
   const variant=method==='single'?'topSix':'keepThird';
   const delta=a=>{const x=metrics(a,'base'),y=metrics(a,variant);return [x[0],y[1]-x[1],y[2]-x[2],y[method==='single'?5:7]-x[method==='single'?5:7]];};
   print('VENUE_DELTA',{method,variant,venues:Object.fromEntries([...Map.groupBy(list,r=>r.venue)].map(([v,a])=>[v,[delta(prior.filter(r=>r.venue===v)),delta(a)]]))});
  }
  print('COVER',{method,period,selected:selected.filter(r=>test(r.day)).length,
   scores:Object.fromEntries(sources.map(k=>[k,metrics(list,k)])),
   venues:period==='06-15_proxy'||period==='16'?venues:Object.fromEntries([...Map.groupBy(list,r=>r.venue)].map(([v,a])=>[v,[venues[v]?.[1]||'base',...['base','local'].map(k=>metrics(a,k).slice(0,3))]]))});
 }
}
if(process.argv.includes('--self-test')){
 const s=strength([]);
 function check(rank,left){
  if(!left.length)for(const method of ['single','combined'])alternatives({rank,method},s);
  for(const b of left)check([...rank,b],left.filter(x=>x!==b));
 }
 check([],[1,2,3,4,5,6]);
}

function collectMain(w,{records,date},at,output){
 const seen=Map.groupBy(records,id),live=[];
 for(const group of seen.values()){
  if(group.length!==1)continue;
  const [m]=group;
  if(!(Date.parse(m.deadlineAt)>at+120000)||m.collectionPhase!=='morning_08'||
     new Date(Date.parse(m.capturedAt)+32400000).getUTCHours()!==8)continue;
  const saved=w.axisNewResearchSaved(m.morningNewResearch,m,date,'morning',null,null,at);
  const layout=w.axisFavoriteLayout(m);
  if(!saved?.favorite||!layout)continue;
  const strict=w.replayPair(m,date,null,at,true);
  if(date>='20261219')assert.deepEqual(strict,w.axisPairBatchForecast(m,date,null,at,true));
  if(strict)live.push(strict);
  const kind=strict?strict.pair.join(''):w.axisSampleLabel(layout.rows);
  if(!kind)continue;
  const pair=strict||w.axisPairBatchForecast(m,date,null,at);
  const favorite=saved.favorite.orders;
  const base=kind==='25'||kind==='C'?pair?.orders:favorite;
  if(!base)continue;
  output.push({day:date,venue:m.venue,race:m.race,deadline:Date.parse(m.deadlineAt),kind,
   priority:pair?pair.historyHit/pair.historyN:0,gap:pair?.gap??0,
   tickets:{base,favorite,layout:pair?.orders||favorite,common:saved.orders}});
 }
 if(date>='20261219')assert.deepEqual(live.map(id).sort(),w.axisPairBatchSelect(records,date,at).map(id).sort());
}

const priority=(a,b)=>b.priority-a.priority||b.gap-a.gap||compare(a,b);
function daily(rows,test,sort){
 return [...Map.groupBy(rows.filter(test),r=>r.day).values()].flatMap(list=>list.sort(sort).slice(0,20));
}
function selectionStudy(favorites,pool,results,stats){
 jointStudy(favorites,pool,results,stats);
 const rankOnly={};
 for(const [group,kinds] of Object.entries({strict:['15','25'],expanded:['15','25','D']})){
  for(const f of daily(favorites,r=>kinds.includes(r.kind),priority)){
   const r=results.get(f.day+':'+id(f));
   if(!r||!Array.isArray(r.rank)||r.rank.length!==6||new Set(r.rank).size!==6)continue;
   const rank=t=>t.map(b=>r.rank.indexOf(b)+1);
   const variants={current:f.tickets.base,top3:orders.filter(t=>rank(t).every(n=>n<=3)),top4:orders.filter(t=>rank(t).every(n=>n<=4)),top5:orders.filter(t=>rank(t).every(n=>n<=5)),first1:orders.filter(t=>{const a=rank(t);return a[0]===1&&a.every(n=>n<=4)}),first2:orders.filter(t=>{const a=rank(t);return a[0]<=2&&a.every(n=>n<=4)}),pair:orders.filter(t=>{const a=rank(t);return a[0]<=2&&a[1]<=2&&a[2]<=5})};
   for(const [name,picks] of Object.entries(variants)){
    for(const period of ['all',f.day]){
     const x=rankOnly[[group,period,name].join('|')]??={n:0,h:0,pay:0,stake:0};
     const hit=picks.some(t=>t.join('')===r.actual.join(''));
     x.n++;x.h+=+hit;x.pay+=hit?r.yen:0;x.stake+=100*picks.length;
    }
   }
  }
 }
 print('MAIN_RANK_ONLY',rankOnly);

 function report(category,band,candidates,period,ordersFor,sort){
  const floor={main:0,hole:2000,chaos:3000}[category];
  const selected=daily(candidates,r=>period(r.day),sort);
  const keys=new Set(),sample=[];
  for(const r of selected){
   const key=r.day+':'+id(r);
   assert(!keys.has(key));keys.add(key);
   const tickets=ordersFor(r);
   for(const list of Object.values(tickets)){
    assert.equal(list.length,10);
    assert.equal(new Set(list.map(t=>t.join(''))).size,10);
    assert(list.every(t=>t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6)));
   }
   const result=results.get(key);
   if(!result||category!=='main'&&r.day>='20261216'&&(!result.role||!result.g2))continue;
   sample.push({...result,...tickets});
  }
  const score=(rows,k)=>{
   const x=evaluate(rows,{source:k},floor);
   return [x.h,x.pay,x.th,x.max,x.capped,x.miss[category==='chaos'?2:0]];
  };
  const modes=Object.keys(sample[0]?ordersFor(selected[0]):{});
  return [band,selected.length,sample.length,sample.filter(x=>x.yen>=floor).length,...modes.map(k=>score(sample,k))];
 }
 for(const [name,period] of Object.entries({early:d=>d<'20261216',dev:d=>d>='20261216'&&d<'20261219',late:d=>d==='20261219',today:d=>d==='20261220'})){
  if(name!=='early'){
   const groups={strict:['15','25'],only15:['15'],only25:['25'],B:['B'],C:['C'],D:['D']};
   print('SELECT',{name,category:'main',methods:['base','favorite','layout','common'],
    rows:Object.entries(groups).map(([band,kinds])=>report('main',band,favorites.filter(r=>kinds.includes(r.kind)),period,r=>r.tickets,priority))});
  }
  for(const category of ['hole','chaos']){
   const hole=category==='hole',method=hole?'single':'combined',mid=hole?7:9;
   const list=pool.filter(r=>r.rule?.method===method);
   const groups={base:()=>true,low:r=>r.gap<mid,high:r=>r.gap>=mid,
    oneTop:r=>r.rank[0]===1,oneOther:r=>r.rank[0]!==1,outerTop2:r=>r.rank.slice(0,2).some(b=>b>=5)};
   const methods=hole?['base','topSix','topOuter']:['base','keepThird','keepTwo'];
   const ordersFor=r=>{
    const x=alternatives(r.rule,stats[category]);
    return Object.fromEntries(methods.map(k=>[k,x[k]]));
   };
   print('SELECT',{name,category,methods,rows:Object.entries(groups).map(([band,test])=>report(category,band,list.filter(r=>test(r.rule)),period,ordersFor,compare))});
  }
 }
}

// Recompute category priority before capping each independent experiment.
// The primary pool has already excluded strict layouts, including all strict
// main races in this archive. Additional layouts must be blocked explicitly.
function jointStudy(favorites,pool,results,stats){
 assert(pool.every(r=>Number.isFinite(r.deadline)));
 const key=r=>r.day+':'+id(r);
 for(const [name,period] of Object.entries({early:d=>d<'20261216',recent:d=>d>='20261216'&&d<'20261220',today:d=>d==='20261220'})){
  for(const plan of ['current','orders','narrow','plusD','allSamples']){
   const extra=plan==='allSamples'?['B','C','D']:plan==='plusD'?['D']:[];
   const main=daily(favorites,r=>period(r.day)&&['15','25',...extra].includes(r.kind),priority);
   const blocked=new Set(main.map(key)),summary={};
   for(const category of ['main','hole','chaos']){
    if(name==='early'&&category==='main')continue;
    const hole=category==='hole',floor=category==='main'?0:hole?2000:3000;
    const selected=category==='main'?main:daily(pool,r=>period(r.day)&&!blocked.has(key(r))&&
     r.rule?.method===(hole?'single':'combined')&&(['current','orders'].includes(plan)||r.rule.gap<(hole?7:9)),compare);
    if(category!=='main')for(const r of selected){assert(!blocked.has(key(r)));blocked.add(key(r));}
    const sample=[],window={n:0,base:0,h:0,basePay:0,pay:0,missing:0};
    for(const r of selected){
     const tickets=category==='main'?r.tickets:alternatives(r.rule,stats[category]);
     const chosen=category==='main'||plan==='current'?'base':hole?(plan==='orders'?'topSix':'base'):'keepTwo';
     const row=results.get(key(r));
     if(!row||category!=='main'&&r.day>='20261216'&&(!row.role||!row.g2))continue;
     sample.push({...row,chosen:tickets[chosen]});
     if(category!=='main'){
      const rank=r.ranking?.();
      if(!Array.isArray(rank)||rank.length!==120||new Set(rank.map(t=>t.join(''))).size!==120){window.missing++;continue;}
      const picks=rank.slice(hole?3:9,hole?13:19),actual=row.actual.join('');
      const hit=picks.some(t=>t.join('')===actual),base=tickets[chosen].some(t=>t.join('')===actual);
      window.n++;window.h+=+hit;window.base+=+base;window.pay+=hit?row.yen:0;window.basePay+=base?row.yen:0;
      const actualRank=rank.findIndex(t=>t.join('')===actual);
      if(actualRank>=0){
       window.hist??=Array(120).fill(0);window.hist[actualRank]++;
       window.rankPay??=Array(120).fill(0);window.rankPay[actualRank]+=row.yen;
       window.bands??={};const band=row.yen<2000?'under2000':row.yen<4000?'2000-3999':row.yen<6000?'4000-5999':row.yen<8000?'6000-7999':'8000plus';
       const hist=window.bands[band]??=Array(120).fill(0);hist[actualRank]++;
      }
     }
    }
    const score=a=>{
     const x=evaluate(a,{source:'chosen'},floor);
     return [x.n,x.h,x.pay,x.max,x.target,x.th,x.miss[hole?0:2]];
    };
    summary[category]={selected:selected.length,score:score(sample),window};
    if(name==='recent'&&['current','plusD'].includes(plan)){
     for(const k of ['venue','day'])summary[category][k]=Object.fromEntries([...Map.groupBy(sample,r=>r[k])].map(([v,a])=>[v,score(a)]));
    }
   }
   print('PLANS',{name,plan,summary});
  }
 }
}
if(process.argv.includes('--self-test')){
 const rows=Array.from({length:24},(_,i)=>({day:'20261217',deadline:24-i,venue:1+Math.floor(i/12),race:i%12+1}));
 const first=daily(rows,()=>true,compare);
 assert.deepEqual(first.map(r=>r.deadline),Array.from({length:20},(_,i)=>i+1));
 assert.equal(daily(rows,r=>r.deadline<5,compare).length,4);
}

// Historic sensitivity only. Take the lower of two pre-cutoff block scores.
// No later-day metrics enter the ranking, including the eligibility checks.
function stability(main,pool,results,stats,fitRows){
 const key=r=>r.day+':'+id(r);
 const blocks=[['06','10'],['11','15'],['16','19'],['20','20']];
 const block=(rows,i)=>rows.filter(r=>r.day>='202612'+blocks[i][0]&&r.day<='202612'+blocks[i][1]);
 const cache=new Map();
 function measure(list,method,category){
  const isMain=category==='main',floor=isMain?0:category==='hole'?2000:3000;
  const rows=[];
  for(const r of list){
   if(!cache.has(r))cache.set(r,isMain?r.tickets:alternatives(r.rule,stats[category]));
   const picks=cache.get(r)?.[method];
   if(!picks)continue;
   assert.equal(new Set(picks.map(t=>t.join(''))).size,10);
   assert.equal(picks.length,10);
   const row=results.get(key(r));
   if(!row||!isMain&&r.day>='20261216'&&(!row.role||!row.g2))continue;
   rows.push({...row,picks});
  }
  const x=evaluate(rows,{source:'picks'},floor);
  const days=[...Map.groupBy(rows,r=>r.day).values()].map(a=>evaluate(a,{source:'picks'},floor));
  return {s:list.length,n:x.n,h:x.h,pay:x.pay,max:x.max,targets:x.target,th:x.th,
   capped:x.capped,days:days.length,plus:days.filter(d=>d.pay>d.n*1000).length,
   miss:x.miss,quality:x.n?(isMain?x.h:x.capped)/x.n:0};
 }
 const fixed=daily(main,r=>['15','25'].includes(r.kind),compare);
 const expanded=daily(main,()=>true,compare);
 const extras=new Set(expanded.map(key));
 for(const kind of ['15','25','B','C','D','strict','expanded','15D']){
  const selected=kind==='strict'?fixed:kind==='expanded'?expanded:daily(main,r=>kind==='15D'?['15','D'].includes(r.kind):r.kind===kind,compare);
  print('MAIN_BLOCKS',{kind,blocks:blocks.map((_,i)=>{
   const a=block(selected,i);
   return Object.fromEntries((i<2?['favorite','common']:['favorite','common','base']).map(k=>{
    const x=measure(a,k,'main');return [k,[x.s,x.n,x.h]];
   }));
  })});
 }
 for(const category of ['hole','chaos']){
  const hole=category==='hole',mid=hole?7:9;
  const source=pool.filter(r=>r.rule?.method===(hole?'single':'combined'));
  const groups={all:()=>true,low:r=>r.gap<mid,high:r=>r.gap>=mid,
   oneTop:r=>r.rank[0]===1,oneOther:r=>r.rank[0]!==1,outer:r=>r.rank.slice(0,2).some(n=>n>=5)};
  const methods=hole?['base','topSix','topOuter']:['base','keepThird','keepTwo'];
  const options=[];
  for(const [band,test] of Object.entries(groups)){
   const selected=daily(source,r=>test(r.rule),compare);
   for(const method of methods){
    const train=[0,1].map(i=>measure(block(selected,i),method,category));
    options.push({band,method,train,selected,worst:Math.min(...train.map(x=>x.quality))});
   }
  }
  const eligible=options.filter(o=>o.train.every(x=>x.n>=8&&x.days>=3&&x.th>=1));
  const best=eligible.sort((a,b)=>b.worst-a.worst||b.train[0].n+b.train[1].n-a.train[0].n-a.train[1].n)[0]||options[0];
  // Refit only on the original pre-Dec 6 data. Split by band after
  // selecting training races, never use the evaluation payouts to fit.
  const floor=hole?2000:3000;
  const models=fit(fitRows.filter(r=>r.tags.includes(hole?'34':'23')),floor).models;
  assert.equal(models.length,34);
  for(const r of source){
   const a=cache.get(r)||alternatives(r.rule,stats[category]);
   for(const m of models)a[m.name]=m.orders.map(t=>t.map(b=>m.mode==='boat'?b:r.rule.rank[b-1]));
   cache.set(r,a);
  }
  const expandedOptions=options.slice();
  for(const o of options.filter(o=>o.method==='base')){
   for(const {name:method} of models){
    const train=[0,1].map(i=>measure(block(o.selected,i),method,category));
    expandedOptions.push({...o,method,train,worst:Math.min(...train.map(x=>x.quality))});
   }
  }
  const eligibleGrid=expandedOptions.filter(o=>o.train.every(x=>x.n>=8&&x.days>=3&&x.th>=1));
  const stable=eligibleGrid.sort((a,b)=>b.worst-a.worst||b.train[0].n+b.train[1].n-a.train[0].n-a.train[1].n)[0]||options[0];
  // Set aside the top-scoring choice before summarizing consistency across all dates.
  const tests=expandedOptions.map(o=>({...o,late:measure(block(o.selected,2),o.method,category)}));
  const clears=(x,trim)=>x.n>0&&x.pay-(trim?x.max:0)>=1000*x.n;
  const pass=trim=>tests.filter(o=>[...o.train,o.late].every(x=>clears(x,trim))).map(o=>[o.band,o.method]);
  const focus15D=new Set(daily(main,r=>['15','D'].includes(r.kind),compare).map(key));
  const disjoint=daily(source,r=>!focus15D.has(key(r))&&groups[stable.band](r.rule),compare);
  // Exploratory follow-up. Keep this diagnostic out of model selection.
  if(!hole){
   const candidate=tests.find(o=>o.band==='outer'&&o.method==='rank-adjacentFinish');
   assert(candidate);
   const combined=daily(source,r=>!focus15D.has(key(r))&&groups.outer(r.rule),compare);
   for(const [i] of blocks.entries()){
    const rows=block(candidate.selected,i);
    const split=k=>Object.fromEntries([...Map.groupBy(rows,r=>r[k])].map(([v,a])=>[v,compactStats(a)]));
    function compactStats(a){
     const x=measure(a,candidate.method,category);
     return [x.n,x.h,x.pay,x.max,x.th];
    }
    print('OUTER_CHECK',{i,summary:measure(rows,candidate.method,category),
     sameRacesBase:measure(rows,'base',category),with15D:measure(block(combined,i),candidate.method,category),
     byDay:split('day'),byVenue:split('venue')});
   }
  }
  print('EXTENDED',{category,models:models.length,options:tests.length,eligible:eligibleGrid.length,
   choice:[stable.band,stable.method],train:stable.train,late:measure(block(stable.selected,2),stable.method,category),
   disjoint:measure(block(disjoint,2),stable.method,category),today:measure(block(disjoint,3),stable.method,category),
   positive:pass(false),trimmed:pass(true)});
  const compact=x=>[x.n,x.h,x.pay,x.max,x.th,x.capped];
  print('STABILITY',{category,eligible:eligible.length,choice:[best.band,best.method],
   grid:options.map(o=>[o.band,o.method,...o.train.map(compact),compact(measure(block(o.selected,2),o.method,category))]),
   comparison:[options[0],best].map(o=>{
    const filtered=daily(source,r=>!extras.has(key(r))&&groups[o.band](r.rule),compare);
    return {band:o.band,method:o.method,train:o.train,recent:measure(block(o.selected,2),o.method,category),
     expanded:measure(block(filtered,2),o.method,category),today:measure(block(o.selected,3),o.method,category)};
   })});
 }
}
