// Replay morning selection (including races with no usable result) before joining outcomes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {focusOrders,focusRule,selectFocus} from '../axis6-focused-orders.mjs';
import {classify,evaluate,fit} from './axis6-paired-holdout.mjs';

async function loadWorker(){
 const file=new URL('../.axis-focus-'+randomUUID()+'.mjs',import.meta.url);
 const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(file,src+'\nexport {axisFocusChoose,axisNewResearchSaved,axisG2MorningRows,axisMotorPairEvidence,axisFavoriteLayout,axisStrictFavoriteLayout};',{flag:'wx'});
 try{return await import(file);}finally{unlinkSync(file);}
}
const id=r=>r.venue+':'+r.race;
const compare=(a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
export async function makePool(){
 const w=await loadWorker(),pool=[],historical=[];
 return {pool,historical,add(state){
  const d=state.date;
  if(d<'20261206')return;
  const at=Date.parse('2026-12-'+d.slice(6)+'T09:00:00+09:00');
  // Earlier archives lack the paired extension. Screen before joining outcomes.
  if(d<'20261216'){
   const seen=new Set();
   for(const m of state.records){
    const rule=focusRule(m.rankedScores);
    if(m.date!==d||!rule||!m.ready||!m.officialVerified||!m.statsVerified||
       !(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000)||
       new Date(Date.parse(m.capturedAt)+9*3600000).getUTCHours()!==8||
       w.axisStrictFavoriteLayout(w.axisFavoriteLayout(m))||seen.has(id(m)))continue;
    seen.add(id(m));
    historical.push({day:d,venue:m.venue,race:m.race,rule,deadlineAt:m.deadlineAt});
   }
  }
  const morning=w.axisG2MorningRows(state.records,d,null,at).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
  const g2=new Set(morning.filter(p=>p.g2Saved).map(id)),main=[];
  for(const m of state.records){
   if(!g2.has(id(m))||Date.parse(m.deadlineAt)<=at+120000||
      !w.axisNewResearchSaved(m.morningNewResearch,m,d,'morning',null,null,at))continue;
   const layout=w.axisFavoriteLayout(m);
   if(w.axisStrictFavoriteLayout(layout)){main.push(m);continue;}
   const x=classify(m.rankedScores);
   const motor=w.axisMotorPairEvidence(m);
   if(motor)x.tags.push(motor.method);
   pool.push({...x,rule:focusRule(m.rankedScores),deadlineAt:m.deadlineAt,day:d,venue:m.venue,race:m.race,deadline:Date.parse(m.deadlineAt)});
  }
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
export function replay(allRows,allPool,historical=[]){
 const rows=allRows.filter(r=>r.day<'20261220');
 const pool=allPool.filter(r=>r.day>='20261217'&&r.day<'20261220');
 const fitRows=rows.filter(r=>r.day<'20261206');
 const results=new Map(allRows.map(r=>[r.day+':'+id(r),r]));
 const stats={};
 for(const type of ['hole','chaos']){
  const high=fitRows.filter(r=>r.yen>=(type==='hole'?2000:3000));
  stats[type]=strength(high);
  print('STRENGTH',{type,...stats[type]});
 }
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
