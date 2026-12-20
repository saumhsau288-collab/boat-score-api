// Read-only. Freeze the morning features without access to results.
import assert from 'node:assert/strict';
export function morningSignals(m){
 const scores=m.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const [a,b,c]=scores,points=n=>scores.find(x=>x.boat===n).score;
 const stats=m.raceCard?.statsByBoat;
 const valid=Array.isArray(stats)&&stats.length===6&&stats.map(x=>x.boat).sort().join('')==='123456';
 const stat=n=>valid?stats.find(x=>+x.boat===n):null;
 const st=n=>Math.round(100*Number(stat(n)?.averageST));
 const motor=n=>Number(stat(n)?.motor?.secondPlaceRate);
 const faster=(x,y)=>st(x)>0&&st(x)<=50&&st(y)>0&&st(y)<=50?st(y)-st(x)>=2:null;
 const stronger=(x,y)=>motor(x)>0&&motor(x)<=100&&motor(y)>0&&motor(y)<=100?motor(x)-motor(y)>=10:null;
 const rival=scores.find(x=>x.boat!==1).boat;
 const weak=points(rival)-points(1)>=5,fast=faster(rival,1),power=stronger(rival,1);
 const all=(...v)=>v.includes(null)?null:v.every(Boolean);
 return {oneLow:scores.findIndex(x=>x.boat===1)>=3,weak,fast,power,
  close:a.score-b.score<5,threeClose:a.score-c.score<5,
  adjacent:Math.abs(a.boat-b.boat)===1,outer:a.boat>=4&&b.boat>=4,
  fourFive:[a.boat,b.boat].sort().join('')==='45',
  fourST:faster(4,3),fiveST:faster(5,4),fourMotor:stronger(4,3),
  weakFast:all(weak,fast),weakMotor:all(weak,power),double:all(fast,power),
  outsideFast:all(rival>=4,fast),outsideWeak:weak&&rival>=4};
}
const band=yen=>[2000,5000,10000,30000].filter(x=>yen>=x).length;
assert.deepEqual([1990,2000,5000,10000,30000].map(band),[0,1,2,3,4]);
const counts=list=>[list.length,list.filter(x=>x.actual[0]!==1).length,list.filter(x=>x.yen>=5000).length,list.filter(x=>x.yen>=10000).length];
function tickets(rows,source){
 const valid=rows.filter(r=>r[source]),wins=valid.filter(r=>r[source].some(t=>String(t)===String(r.actual)));
 const paid=wins.map(r=>r.yen);
 return [valid.length,wins.length,paid.filter(y=>y>=5000).length,paid.filter(y=>y>=10000).length,paid.reduce((a,b)=>a+b,0),Math.max(0,...paid)];
}
export function reportPayouts(rows){
 const log=x=>console.log('AXIS_PAYOUT_SCAN '+JSON.stringify(x));
 const ids=new Set(rows.map(r=>[r.day,r.venue,r.race].join('/')));
 assert.equal(ids.size,rows.length);
 const days=[...new Set(rows.map(r=>r.day))].sort();
 const buckets=Array.from({length:5},(_,i)=>{
  const group=rows.filter(r=>band(r.yen)===i);
  const ranks=[0,1,2].map(j=>[1,2,3,4,5,6].map(k=>group.filter(r=>r.rank[k-1]===r.actual[j]).length));
  return {n:group.length,oneLost:counts(group)[1],ranks};
 });
 assert.equal(buckets.reduce((n,b)=>n+b.n,0),rows.length);
 const first=days[0],last=days.at(-1);
 log({period:'summary',first,last,days:days.length,n:rows.length,buckets});
 for(const [period,list] of [['all',rows],['earlier',rows.filter(r=>r.day<'20261206')],
  ['middle',rows.filter(r=>r.day>='20261206'&&r.day<'20261216')],['recent',rows.filter(r=>r.day>='20261216')]]){
  if(!list.length)continue;
  const rules={};
  for(const key of Object.keys(list[0].payoutSignals)){
   const yes=list.filter(x=>x.payoutSignals[key]===true),no=list.filter(x=>x.payoutSignals[key]===false);
   rules[key]=[counts(yes),counts(no),tickets(yes,'role'),tickets(yes,'g2')];
  }
  log({period,fields:['n','oneLost','5000','10000'],ticketFields:['n','hit','hit5000','hit10000','paid','max'],
   baseline:counts(list),role:tickets(list,'role'),g2:tickets(list,'g2'),rules});
  const venues={};
  for(const [venue,g] of Map.groupBy(list,x=>x.venue))venues[venue]=counts(g);
  log({period:period+'Venues',venues});
 }
}

// Retrospective only. Use the same 120 possible orders and unit stakes for each fit.
const boats=[1,2,3,4,5,6];
const triples=boats.flatMap(i=>boats.flatMap(j=>boats.filter(k=>i!==j&&i!==k&&j!==k).map(k=>[i,j,k])));
assert.equal(triples.length,120);
const position=(order,n)=>order.indexOf(n)+1;
const encode=(rank,t)=>t.map(b=>position(rank,b));
function shape(r,t){
 const ranks=encode(r.rank,t);
 return [t.join(''),ranks.join(''),...t.map((b,i)=>i+'-'+b+'-'+ranks[i]),
  ...t.map((b,i)=>i+'-'+b),...ranks.map((v,i)=>i+'-'+v)];
}
function fitPayout(train,floor){
 const freq=Array.from({length:11},()=>new Map());
 const subset=train.filter(x=>x.yen>=floor);
 for(const x of subset)shape(x,x.actual).forEach((v,i)=>freq[i].set(v,(freq[i].get(v)??0)+1));
 return {n:subset.length,predict:(rank,full=false)=>{
  const scored=triples.map(t=>{
   const c=shape({rank},t).map((v,i)=>freq[i].get(v)??0);
   const blended=c.slice(2,5).reduce((s,n,i)=>s+Math.log(n+1)+
    0.5*Math.log((c[i+5]+1)*(c[i+8]+1)),0);
   return {key:t.join(''),lane:c[0],rank:c[1],blend:blended};
  });
  const out={};
  for(const method of ['lane','rank','blend']){
   const list=scored.slice().sort((x,y)=>y[method]-x[method]||x.key.localeCompare(y.key)).slice(0,full?120:10).map(x=>x.key);
   assert.equal(new Set(list).size,full?120:10);
   out[method]=list;
  }
  return out;
 }};
}
function gradeOrders(rows,name){
 const eligible=rows.filter(r=>r.plans[name]);
 const hits=eligible.filter(r=>r.plans[name].includes(r.actual.join('')));
 const paid=hits.reduce((s,x)=>s+x.yen,0);
 const max=hits.reduce((s,x)=>Math.max(s,x.yen),0);
 return [eligible.length,hits.length,hits.filter(r=>r.yen>=5000).length,hits.filter(r=>r.yen>=10000).length,paid,paid-max];
}
function describeOrder(rows){
 const dist=f=>boats.map(i=>rows.filter(r=>f(r)===i).length);
 const count=f=>rows.filter(f).length;
 const one=[1,2,3,0].map(i=>count(r=>position(r.actual,1)===i));
 const pair=rows.filter(r=>r.actual.includes(4)&&r.actual.includes(5));
 return {n:rows.length,one,winBoat:dist(r=>r.actual[0]),winRank:dist(r=>position(r.rank,r.actual[0])),
  both45:pair.length,fourAhead:pair.filter(r=>r.actual.indexOf(4)<r.actual.indexOf(5)).length,
  win45:count(r=>[4,5].includes(r.actual[0])),winNeighbor:count(r=>Math.abs(r.actual[0]-r.rank[0])===1)};
}
export function payoutOrders(rows,forward=[]){
 const train=rows.filter(r=>r.day<'20261216');
 const check=rows.filter(r=>r.day>='20261216');
 assert(train.length&&train.every(r=>r.day<'20261216'));
 const models=[0,5000,10000].map(floor=>[floor,fitPayout(train,floor)]);
 const log=obj=>console.log('AXIS_PAYOUT_ORDER '+JSON.stringify(obj));
 const groups={all:r=>true,low:r=>r.yen<5000,high:r=>r.yen>=5000,ten:r=>r.yen>=10000};
 for(const [name,filter] of Object.entries(groups)){
  const list=rows.filter(filter);
  log({profile:name,...describeOrder(list),weakOne:describeOrder(list.filter(x=>x.payoutSignals.oneLow))});
 }
 for(const [period,test] of [['recent',check],['forward',forward]]){
  if(!test.length)continue;
  assert(test.every(r=>r.day>='20261216'&&(period==='forward'?r.day>='20261221':r.day<'20261221')));
  const scored=test.map(r=>{
   const plans={};
   for(const [floor,m] of models)for(const [name,t] of Object.entries(m.predict(r.rank)))plans[name+floor]=t;
   if(r.g2)plans.g2=r.g2.map(t=>t.join(''));
   return {...r,plans};
  });
  screenWeakOne(period,scored,[...new Set(test.map(x=>x.day))].sort());
  const gates={all:()=>true,oneLow:x=>x.oneLow,outer:x=>x.outer,threeClose:x=>x.threeClose,
   fourFive:x=>x.fourFive,weakFast:x=>x.weakFast};
  const names=[...Object.keys(scored[0].plans).filter(k=>k!=='g2'),'g2'];
  for(const [gate,fn] of Object.entries(gates)){
   const list=scored.filter(r=>fn(r.payoutSignals));
   const stats=l=>Object.fromEntries(names.map(n=>[n,gradeOrders(l,n)]));
   log({period,gate,training:models.map(([f,m])=>[f,m.n]),coverage:counts(list),
    fields:['graded','hits','hit5000','hit10000','paid','paidMinusBest'],methods:stats(list),
    paired:stats(list.filter(r=>r.g2)),days:[...Map.groupBy(list,r=>r.day)].map(([d,l])=>[d,l.length,gradeOrders(l,'blend10000')])});
  }
 }
}

// Compare subgroups without changing any of the ten rank5000 tickets in a period.
function screenWeakOne(period,source,dates){
 const cohort=source.filter(r=>r.payoutSignals.oneLow);
 const selectors={
  all:()=>true,
  rank4:r=>r[3]===1,rank5:r=>r[4]===1,rank6:r=>r[5]===1,
  thirdFourth45:r=>r.slice(2,4).every(b=>b===4||b===5),
  thirdFourthInside:r=>r.slice(2,4).includes(1),
  fourAheadFive:r=>r.indexOf(4)<r.indexOf(5),
  lead4:r=>r[0]===4,lead5:r=>r[0]===5,lead23:r=>[2,3].includes(r[0]),
  lead6:r=>r[0]===6
 };
 for(const key of ['adjacent','outer','fourFive','fourST','fiveST','fourMotor','fast','power','close','threeClose']){
  selectors[key]=(_,x)=>x[key]===true;
  selectors['not_'+key]=(_,x)=>x[key]===false;
 }
 const groups=Object.fromEntries(Object.entries(selectors).map(([key,fn])=>[key,cohort.filter(x=>fn(x.rank,x.payoutSignals))]));
 function summary(list){
  const grade=gradeOrders(list,'rank5000');
  const one=[1,2,3,0].map(i=>list.filter(r=>position(r.actual,1)===i).length);
  const mid=list.filter(r=>[3,4].includes(position(r.rank,r.actual[0])));
  const daily=dates.map(d=>gradeOrders(list.filter(x=>x.day===d),'rank5000'));
  assert.equal(grade[0],list.length);
  assert.equal(one.reduce((a,b)=>a+b,0),grade[0]);
  return {grade,one,rank34:mid.length,high:counts(list).slice(2),daily:daily.map(([n,h,,,p])=>[n,h,p])};
 }
 const report=(group,list)=>console.log('AXIS_WEAK_ONE '+JSON.stringify({period,group,...summary(list)}));
 console.log('AXIS_WEAK_DATES '+JSON.stringify({period,dates}));
 for(const [key,list] of Object.entries(groups))report(key,list);
 for(const [v,list] of Map.groupBy(cohort,x=>x.venue))report('venue'+v,list);
}
export function checkWeakOne(rows){
 const cutoff='20261206';
 const train=rows.filter(r=>r.day<cutoff);
 const test=rows.filter(r=>r.day>=cutoff&&r.day<'20261216');
 const model=fitPayout(train,5000);
 assert(train.length&&test.every(r=>train.every(x=>x.day<r.day)));
 const scored=test.map(x=>({...x,plans:{rank5000:model.predict(x.rank).rank}}));
 screenWeakOne('earlierReplay',scored,[...new Set(test.map(x=>x.day))].sort());
}

// Morning-only routing. Never use the realized position of boat one to pick a plan.
function routeOne(rank,signals,model){
 const order=model.predict(rank,true).rank;
 const keep=order.filter(t=>t.slice(1).includes('1')).slice(0,10);
 const omit=order.filter(t=>!t.includes('1')).slice(0,10);
 const base=order.slice(0,10);
 const first=order.filter(t=>t[0]==='1').slice(0,10);
 const plans={base,keep,omit,first,
  switch6:rank[5]===1?omit:keep,
  split:keep.slice(0,5).concat(omit.slice(0,5)),
  light:rank[5]===1?omit:base,
  balanced:first.slice(0,4).concat(keep.slice(0,3),omit.slice(0,3))};
 for(const t of Object.values(plans)){
  assert.equal(t.length,10);
  assert.equal(new Set(t).size,10);
  assert(t.every(x=>/^[1-6]{3}$/.test(x)&&new Set(x).size===3));
 }
 const no5=rank[0]!==5,six=rank[0]===6,st=signals.fourST===true;
 const flags={all:true,no5,only5:!no5,six,sixInner:six&&rank[1]<=3,
  sixOuter:six&&rank[1]>=4,sixWithFour:six&&rank.slice(1,3).includes(4),
  fourST:st,fourBoth:st&&signals.fourMotor===true,fourSTOnly:st&&signals.fourMotor===false,
  no5ST:no5&&st,no5Separate:no5&&!signals.adjacent,no5Either:no5&&(st||six),
  no5Rank4:no5&&rank[3]===1,no5Rank5:no5&&rank[4]===1,no5Rank6:no5&&rank[5]===1};
 return {plans,flags};
}
export function reportRouting(rows,forward){
 const early=rows.filter(r=>r.day<'20261206');
 const later=rows.filter(r=>r.day<'20261216');
 const mid=rows.filter(r=>r.day>='20261206'&&r.day<'20261216');
 const recent=rows.filter(r=>r.day>='20261216');
 for(const [period,train,test] of [['mid',early,mid],['recent',later,recent],['frozenRecent',early,recent],['forward',later,forward]]){
  if(!test.length)continue;
  const last=train.map(x=>x.day).sort().at(-1);
  assert(test.every(x=>x.day>last));
  const model=fitPayout(train,5000);
  const dates=[...new Set(test.map(x=>x.day))].sort();
  const scored=test.filter(x=>x.payoutSignals.oneLow).map(x=>{
   const route=routeOne(x.rank,x.payoutSignals,model);
   assert.deepEqual(route.plans.base,model.predict(x.rank).rank);
   return {...x,...route};
  });
  if(!scored.length)continue;
  sixProfile(period,scored,model,dates);
  compareSixShortlists(period,scored,model,fitPayout(train,0),dates);
  for(const key of Object.keys(scored[0].flags)){
   const list=scored.filter(x=>x.flags[key]);
   const methods={};
   for(const name of Object.keys(scored[0].plans)){
    const results=gradeOrders(list,name);
    const daily=dates.map(d=>gradeOrders(list.filter(r=>r.day===d),name));
    methods[name]=[...results,daily.filter(([n,,,,p])=>p>1000*n).length];
   }
   const daily=dates.map(d=>list.filter(x=>x.day===d).length);
   const coverage=counts(list);
   const one=[1,2,3,0].map(i=>list.filter(r=>position(r.actual,1)===i).length);
   assert.equal(coverage[0],methods.base[0]);
   console.log('AXIS_ONE_ROUTE '+JSON.stringify({period,last,key,coverage,one,daily,methods}));
  }
 }
}

// A rank-one six is a morning signal, not an instruction to bet on six.
// Condition only on morning order, then read outcomes to diagnose ticket coverage.
function sixProfile(period,scored,model,dates){
 const selected=scored.filter(x=>x.flags.six).map(x=>{
  const ordered=model.predict(x.rank,true).rank;
  const plans={base:x.plans.base};
  for(const [name,test] of Object.entries({
   omitSix:t=>!t.includes('6'),useSix:t=>t.includes('6'),
   tailSix:t=>t.slice(1).includes('6'),secondWins:t=>+t[0]===x.rank[1]
  })){
   const pick=ordered.filter(test).slice(0,10);
   assert.equal(new Set(pick).size,10);
   plans[name]=pick;
  }
  return {...x,plans};
 });
 const selectors={
  all:()=>true,inner:r=>r[1]<=3,outer:r=>r[1]>3,
  two:r=>r[1]===2,three:r=>r[1]===3,four:r=>r[1]===4,five:r=>r[1]===5,
  innerPair:r=>r[1]<=3&&r[2]<=3,
  innerFour:r=>r[1]<=3&&r[2]===4,innerFive:r=>r[1]<=3&&r[2]===5
 };
 const inner=selected.filter(x=>x.flags.sixInner);
 assert(inner.every(x=>[2,3].includes(x.rank[1])&&x.rank[0]===6));
 assert.equal(inner.length,selected.filter(x=>x.rank[1]<=3).length);
 for(const [key,test] of Object.entries(selectors)){
  const list=selected.filter(x=>test(x.rank));
  const dist=fn=>[0,1,2].map(i=>boats.map(b=>list.filter(x=>fn(x)[i]===b).length));
  const lane=dist(x=>x.actual),rank=dist(x=>encode(x.rank,x.actual));
  const methods=Object.fromEntries(['base','omitSix','useSix','tailSix','secondWins'].map(k=>[k,gradeOrders(list,k)]));
  const hits=list.filter(x=>x.plans.base.includes(x.actual.join('')));
  assert.equal(hits.length,methods.base[1]);
  const sixTickets=list.reduce((n,x)=>n+x.plans.base.filter(t=>t.includes('6')).length,0);
  const miss=[1,2,3].map(i=>list.filter(x=>[1,2,3].find(n=>!x.plans.base.some(t=>t.startsWith(x.actual.slice(0,n).join(''))))===i).length);
  assert.equal(miss.reduce((a,b)=>a+b,0)+hits.length,list.length);
  const daily=dates.map(day=>gradeOrders(list.filter(x=>x.day===day),'base'));
  const detail=key==='inner'?hits.map(x=>[x.day,x.venue,x.race,x.rank.join(''),x.actual.join(''),encode(x.rank,x.actual).join(''),x.yen]):undefined;
  console.log('AXIS_SIX_POSITION '+JSON.stringify({period,key,lane,rank,methods,sixTickets,miss,daily,detail}));
 }
}

// Selection uses only the morning rank and models fitted strictly before the window.
function sixShortlist(rank,high,prior){
 const focus=new Set([1,rank[2],rank[3]].map(String));
 const target=t=>focus.has(t[0]);
 const tail=t=>t.slice(1).includes('6');
 const ordered=high.rank.filter(t=>t[0]!=='6');
 const priority=ordered.filter(target),six=priority.filter(tail);
 const unique=xs=>[...new Set(xs)];
 const cover=(list,n)=>unique([...focus].map(b=>list.find(t=>t[0]===b)).concat(list)).slice(0,n);
 const direct=cover(six,10);
 const strictPool=unique([...six,...ordered.filter(tail)]).slice(0,20);
 const mixPool=unique([...direct,...priority.filter(t=>!tail(t))]).slice(0,20);
 const consensus=pool=>pool.slice().sort((a,b)=>score(a)-score(b));
 const score=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 const tight=cover(consensus(strictPool).filter(target),10);
 const flexible=cover(consensus(mixPool),10);
 const fixed=cover(consensus(direct),6).concat(consensus(mixPool.filter(t=>!tail(t))).slice(0,4));
 const plans={base:high.rank.slice(0,10),tail:ordered.filter(tail).slice(0,10),direct,tight,flexible,fixed};
 for(const pool of [strictPool,mixPool]){
  assert.equal(pool.length,20);assert.equal(new Set(pool).size,20);
 }
 for(const [name,list] of Object.entries(plans)){
  assert.equal(list.length,10);assert.equal(new Set(list).size,10);
  assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
  if(name==='base'||name==='tail')continue;
  assert(list.every(target));
  assert([...focus].every(b=>list.some(t=>t[0]===b)));
  if(name==='tight'||name==='direct')assert(list.every(t=>tail(t)&&strictPool.includes(t)));
  else assert(list.every(t=>mixPool.includes(t)));
 }
 assert.equal(fixed.filter(tail).length,6);
 return {...plans,strictPool,mixPool};
}
function compareSixShortlists(period,scored,model,prior,dates){
 const rows=scored.filter(r=>r.flags.sixInner).map(r=>{
  const plans=sixShortlist(r.rank,model.predict(r.rank,true),prior.predict(r.rank,true));
  assert.deepEqual(plans.base,r.plans.base);
  return {...r,plans};
 });
 for(const second of [0,2,3]){
  const list=rows.filter(r=>!second||r.rank[1]===second);
  const methods={};
  const hit=(r,k)=>r.plans[k].includes(r.actual.join(''));
  for(const k of ['base','tail','direct','tight','flexible','fixed']){
   const pool=k==='tight'||k==='direct'?'strictPool':k==='fixed'||k==='flexible'?'mixPool':null;
   const gain=list.filter(r=>hit(r,k)&&!hit(r,'base')).length;
   const loss=list.filter(r=>!hit(r,k)&&hit(r,'base')).length;
   const grade=gradeOrders(list,k);
   assert.equal(grade[1],gradeOrders(list,'base')[1]+gain-loss);
   const daily=dates.map(d=>gradeOrders(list.filter(r=>r.day===d),k));
   methods[k]={grade,gain,loss,poolHits:pool?list.filter(r=>hit(r,pool)).length:null,
    positive:daily.filter(([n,,,,p])=>p>1000*n).length,
    changes:second?undefined:list.filter(r=>hit(r,k)!==hit(r,'base')).map(r=>[r.day,r.venue,r.race,r.actual.join(''),hit(r,k)?r.yen:-r.yen])};
  }
  console.log('AXIS_SIX_SHORTLIST '+JSON.stringify({period,second,days:dates.length,methods}));
 }
}

// Expanding replay, starting December 6. No same-day result may reach either model.
export function sixDailyReplay(rows,forward){
 const outer=[];
 const history=rows.concat(forward);
 const days=[...new Set(history.map(x=>x.day))].sort().filter(d=>d>='20261206');
 const replay=[];
 for(const day of days){
  const train=history.filter(x=>x.day<day);
  assert(train.length&&train.every(x=>x.day<day));
  const high=fitPayout(train,5000),prior=fitPayout(train,0);
  for(const x of history.filter(x=>x.day===day&&x.payoutSignals.oneLow&&x.rank[0]===6&&[2,3,4,5].includes(x.rank[1]))){
   const highOrder=high.predict(x.rank,true),priorOrder=prior.predict(x.rank,true);
   const p=sixShortlist(x.rank,highOrder,priorOrder);
   const {methods,rest}=sixSwaps(x.rank,p,highOrder,priorOrder);
   p.route=x.rank[1]===2?p.flexible:p.base;
   const bridge=rankBridge(x.rank,p,methods,highOrder,priorOrder);
   const recovery=sixRecovery(p,methods,bridge,highOrder,priorOrder);
   const expanded=x.rank[1]<=3?expandSix(x.rank,x.payoutSignals,p,bridge.plans.mirror_pair,highOrder,priorOrder):null;
   const oneFirst=expanded?oneFirstPlans(x.rank,x.payoutSignals,expanded,highOrder,priorOrder):null;
   const cohort=x.rank[1]<=3?replay:outer;
   cohort.push({...x,lateOrder:{high:highOrder,prior:priorOrder},oneFirst,expanded,plans:{...p,...methods,...bridge.plans,...recovery.plans},swaps:Object.keys(methods),rest,bridge,recovery});
  }
 }
 const windows={mid:d=>d<'20261216',recent:d=>d>='20261216'&&d<'20261221',all:d=>d<'20261221',forward:d=>d>='20261221'};
 for(const [period,accept] of Object.entries(windows)){
  const dates=days.filter(accept);
  if(!dates.length)continue;
  reportExpandedSix(period,replay.filter(x=>accept(x.day)),dates);
  reportOneFirst(period,replay.filter(x=>accept(x.day)),dates);
  reportOneRefine(period,replay.filter(x=>accept(x.day)),dates);
  reportRecovery(period+'Inner',replay.filter(x=>accept(x.day)));
  reportRecovery(period+'Outer',outer.filter(x=>accept(x.day)));
  for(const second of [0,2,3]){
   const list=replay.filter(r=>accept(r.day)&&(!second||r.rank[1]===second));
   if(!second){reportSixSwaps(period,list);reportBridge(period,list);}
   const methods={};
   for(const name of ['base','direct','tight','flexible','fixed','route']){
    const grade=gradeOrders(list,name);
    const daily=dates.map(d=>gradeOrders(list.filter(x=>x.day===d),name));
    const best=daily.slice().sort((a,b)=>(b[4]-1000*b[0])-(a[4]-1000*a[0]))[0];
    const hit=(r,k)=>r.plans[k].includes(r.actual.join(''));
    const gain=list.filter(x=>hit(x,name)&&!hit(x,'base')).length;
    const loss=list.filter(x=>!hit(x,name)&&hit(x,'base')).length;
    const pool=name==='tight'||name==='direct'?'strictPool':name==='fixed'||name==='flexible'?'mixPool':null;
    const trimmed=pool?list.filter(x=>hit(x,pool)&&!hit(x,name)):null;
    assert.equal(grade[1],gradeOrders(list,'base')[1]+gain-loss);
    methods[name]={grade,gain,loss,positive:daily.filter(d=>d[4]>1000*d[0]).length,
     minusBestDay:[grade[0]-best[0],grade[4]-best[4]],
     trimmed:trimmed?.length,trimmedHigh:trimmed?.filter(x=>x.yen>=5000).length,
     daily:second===0&&period==='all'?daily.map(d=>[d[0],d[1],d[4]]):undefined};
   }
   console.log('AXIS_SIX_DAILY '+JSON.stringify({period,second,dates,methods}));
  }
 }
 return replay;
}

// Exchange one ticket at most. Candidate selection never sees results.
function sixSwaps(rank,p,high,prior){
 const base=p.tight;
 const pair=t=>t.slice(0,2),flip=t=>t[0]+t[2]+t[1];
 const score=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 const order=pool=>pool.slice().sort((a,b)=>score(a)-score(b));
 const rest=order(p.strictPool.filter(t=>!base.includes(t)));
 const uncovered=t=>!base.some(x=>pair(x)===pair(t));
 const allowed=t=>base.some(x=>x[0]===t[0]);
 const options={
  consensus:rest.find(allowed),
  reverse:rest.find(t=>base.includes(flip(t))),
  newPair:rest.find(t=>allowed(t)&&uncovered(t)),
  secondHead:rest.find(t=>+t[0]===rank[1]),
  highRank:high.rank.find(t=>rest.includes(t)),
  highBlend:high.blend.find(t=>rest.includes(t)),
  lane:high.lane.find(t=>rest.includes(t)),
  direct:p.direct.find(t=>rest.includes(t)),
  outside:rest.find(t=>!allowed(t))
 };
 const methods={};
 for(const [key,add] of Object.entries(options)){
  for(const protect of ['head','pair']){
   const drop=add&&order(base.filter(t=>{
    const left=base.filter(u=>u!==t).concat(add);
    if(!left.some(u=>u[0]===t[0]))return false;
    return protect==='head'||left.some(u=>pair(u)===pair(t));
   })).at(-1);
   const list=drop?base.map(t=>t===drop?add:t):base;
   assert.equal(list.length,10);
   assert.equal(new Set(list).size,10);
   assert(list.every(t=>p.strictPool.includes(t)&&t.slice(1).includes('6')));
   assert(list.filter(t=>!base.includes(t)).length<=1);
   methods[key+'_'+protect]=list;
  }
 }
 return {methods,rest};
}
function reportSixSwaps(period,list){
 if(!list.length)return;
 const wins=(x,k)=>x.plans[k].includes(x.actual.join(''));
 const base=gradeOrders(list,'tight');
 const misses=list.filter(x=>wins(x,'strictPool')&&!wins(x,'tight'));
 const diagnostic=misses.map(x=>{
  const t=x.actual.join(''),b=x.plans.tight;
  const prefix=[1,2,3].find(i=>!b.some(u=>u.startsWith(t.slice(0,i))));
  return [x.day,x.venue,x.race,x.rank.join(''),t,encode(x.rank,x.actual).join(''),x.yen,
   prefix,x.rest.indexOf(t)+1,+b.includes(t[0]+t[2]+t[1])];
 });
 const methods={};
 for(const name of list[0].swaps){
  const grade=gradeOrders(list,name);
  const changes=list.filter(x=>wins(x,name)!==wins(x,'tight')).map(x=>{
   const a=x.plans[name],b=x.plans.tight;
   return [x.day,x.venue,x.race,b.find(t=>!a.includes(t)),a.find(t=>!b.includes(t)),wins(x,name)?x.yen:-x.yen];
  });
  const gain=changes.filter(c=>c[5]>0).length,loss=changes.length-gain;
  assert.equal(grade[1],base[1]+gain-loss);
  assert.equal(grade[4],base[4]+changes.reduce((n,c)=>n+c[5],0));
  const changed=list.filter(x=>x.plans[name]!==x.plans.tight).length;
  methods[name]={grade,gain,loss,changed,changes:period==='all'||period==='forward'?changes:undefined};
 }
 console.log('AXIS_SIX_SWAP '+JSON.stringify({period,base,diagnostic,methods}));
}

// Retrospective hypothesis suggested by a missed rank 4-1-3. No venue/date/result in pick logic.
function rankBridge(rank,p,previous,high,prior){
 const byRank=s=>[...s].map(i=>rank[Number(i)-1]).join('');
 const target=byRank('413'),mirror=byRank('314');
 const score=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 const ordered=p.strictPool.slice().sort((a,b)=>score(a)-score(b));
 const base=previous.reverse_head;
 const options={rank413:target,mirror:base.includes(mirror)?target:null,
  either:[target,mirror].find(t=>!base.includes(t)&&p.strictPool.includes(t))};
 const plans={};
 for(const [name,add] of Object.entries(options)){
  for(const mode of ['head','pair']){
   const candidates=base.filter(t=>{
    if(!add||base.includes(add)||!ordered.includes(add)||!p.tight.includes(t)||t===mirror||t===target)return false;
    const len=mode==='head'?1:2;
    return base.some(u=>t!==u&&u.slice(0,len)===t.slice(0,len))||add.slice(0,len)===t.slice(0,len);
   });
   const drop=candidates.sort((a,b)=>score(b)-score(a))[0];
   const list=drop?base.map(t=>t===drop?add:t):base;
   assert.equal(list.length,10);
   assert.equal(new Set(list).size,10);
   assert(list.every(t=>p.strictPool.includes(t)&&t.slice(1).includes('6')));
   assert(base.every(t=>list.some(u=>u[0]===t[0])));
   assert(list.filter(t=>!base.includes(t)).length<=1);
   plans[name+'_'+mode]=list;
  }
 }
 return {plans,target,mirror,pos:ordered.indexOf(target)+1,parts:[high.rank,high.blend,prior.blend].map(l=>l.indexOf(target)+1)};
}
function reportBridge(period,list){
 if(!list.length)return;
 const ref='reverse_head',win=(x,k)=>x.plans[k].includes(x.actual.join(''));
 const base=gradeOrders(list,ref),methods={};
 const targetHits=list.filter(x=>x.actual.join('')===x.bridge.target);
 const details=targetHits.map(x=>[x.day,x.venue,x.race,x.rank.join(''),x.bridge.target,x.yen,x.bridge.pos,x.bridge.parts,
  x.plans[ref].includes(x.bridge.mirror),x.plans[ref].some(t=>t.startsWith(x.bridge.target.slice(0,2))),x.plans[ref]]);
 // Sensitivity only: remove the discovery race from both sides after predictions are locked.
 const other=list.filter(x=>!(x.day==='20261208'&&+x.venue===15&&+x.race===5));
 for(const k of Object.keys(list[0].bridge.plans)){
  const grade=gradeOrders(list,k);
  const changes=list.filter(x=>win(x,k)!==win(x,ref)).map(x=>{
   const a=x.plans[k],b=x.plans[ref];
   return [x.day,x.venue,x.race,b.find(t=>!a.includes(t)),a.find(t=>!b.includes(t)),win(x,k)?x.yen:-x.yen];
  });
  const gain=changes.filter(x=>x[5]>0).length,loss=changes.length-gain;
  assert.equal(base[1]+gain-loss,grade[1]);
  assert.equal(base[4]+changes.reduce((s,x)=>s+x[5],0),grade[4]);
  methods[k]={grade,changed:list.filter(x=>x.plans[k]!==x.plans[ref]).length,gain,loss,changes,other:gradeOrders(other,k)};
 }
 console.log('AXIS_RANK_BRIDGE '+JSON.stringify({period,base,details,other:gradeOrders(other,ref),methods}));
}

// One additional exchange after mirror_pair. Apply identical logic to a separate
// outer-runner-up cohort, without using that cohort to construct the tickets.
function sixRecovery(p,previous,bridge,high,prior){
 const base=bridge.plans.mirror_pair;
 const score=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 const pool=p.strictPool.slice().sort((a,b)=>score(a)-score(b));
 const candidates=pool.filter(t=>!base.includes(t));
 const flip=t=>t[0]+t[2]+t[1],pair=t=>t.slice(0,2);
 const missing=t=>!base.some(u=>t[0]===u[0]);
 const options={
  restore:candidates.find(t=>p.tight.includes(t)&&!previous.reverse_head.includes(t)),
  restoreOne:candidates.find(t=>p.tight.includes(t)&&!previous.reverse_head.includes(t)&&t.includes('1')),
  runner:candidates.find(missing),
  runnerTail:candidates.find(t=>missing(t)&&t[2]==='6'),
  swapTail:candidates.find(t=>base.includes(flip(t))),
  laneOne:candidates.find(t=>t[0]==='1'&&base.includes(flip(t))),
  openPair:candidates.find(t=>!missing(t)&&!base.some(u=>pair(t)===pair(u))),
  newSet:candidates.find(t=>!missing(t)&&!base.includes(flip(t))&&t[2]==='6')
 };
 const plans={};
 for(const [name,add] of Object.entries(options)){
  for(const mode of ['head','pair','sameHead']){
   const size=mode==='pair'?2:1;
   const drop=add&&pool.filter(t=>(mode!=='sameHead'||t[0]===add[0])&&base.includes(t)&&p.tight.includes(t)&&t!==flip(add)&&
    t!==bridge.target&&t!==bridge.mirror&&
    [...base,add].some(u=>u!==t&&u.slice(0,size)===t.slice(0,size))).at(-1);
   const list=drop?base.map(t=>t===drop?add:t):base;
   assert.equal(list.length,10);
   assert.equal(new Set(list).size,10);
   assert(list.every(t=>pool.includes(t)&&t.slice(1).includes('6')));
   assert(list.filter(t=>!base.includes(t)).length<=1);
   assert(base.every(t=>list.some(u=>u.slice(0,size)===t.slice(0,size))));
   if(mode==='sameHead')assert.deepEqual(list.map(t=>t[0]),base.map(t=>t[0]));
   plans[name+'_'+mode]=list;
  }
 }
 return {pool,plans};
}
function reportRecovery(group,list){
 if(!list.length)return;
 const ref='mirror_pair',hit=(x,k)=>x.plans[k].includes(x.actual.join(''));
 const base=gradeOrders(list,ref);
 const missed=list.filter(x=>hit(x,'strictPool')&&!hit(x,ref));
 const diagnostic=missed.map(x=>{
  const t=x.actual.join(''),ten=x.plans[ref];
  return [x.day,x.venue,x.race,x.rank.join(''),t,x.yen,x.recovery.pool.indexOf(t)+1,
   [1,2,3].find(n=>!ten.some(u=>u.startsWith(t.slice(0,n)))),
   +hit(x,'tight'),+hit(x,'reverse_head'),ten];
 });
 const methods={};
 for(const name of Object.keys(list[0].recovery.plans)){
  const changes=list.filter(x=>hit(x,name)!==hit(x,ref)).map(x=>{
   const a=x.plans[name],b=x.plans[ref];
   return [x.day,x.venue,x.race,b.find(t=>!a.includes(t)),a.find(t=>!b.includes(t)),hit(x,name)?x.yen:-x.yen];
  });
  const grade=gradeOrders(list,name),gain=changes.filter(x=>x[5]>0).length,loss=changes.length-gain;
  assert.equal(grade[1],base[1]+gain-loss);
  assert.equal(grade[4],base[4]+changes.reduce((s,c)=>s+c[5],0));
  const changed=list.filter(x=>x.plans[name]!==x.plans[ref]).length;
  methods[name]={grade,gain,loss,changed,changes};
 }
 console.log('AXIS_SIX_RECOVERY '+JSON.stringify({group,base,diagnostic,methods}));
}

// Nested coverage alternatives. Select 10 from each pool before scoring the race.
function expandSix(rank,signals,p,base,high,prior){
 const seed=p.strictPool;
 const score=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 const sort=list=>list.slice().sort((a,b)=>score(a)-score(b));
 const focus=new Set([1,rank[2],rank[3]].map(String));
 const pair=t=>t.slice(0,2);
 const off=high.rank.filter(t=>!seed.includes(t));
 const plans={reference:base,global20:sort(seed).slice(0,10)},pools={old:seed},links={reference:'old',global20:'old'};
 const streams={
  strict:off.filter(t=>t.slice(1).includes('6')),
  free:off,
  without:off.filter(t=>!t.includes('6')),
  head:off.filter(t=>!focus.has(t[0])),
  one:off.filter(t=>t[0]==='1'&&!t.includes('6'))
 };
 const vulnerable=!signals.fast&&!signals.power&&signals.fast!=null&&signals.power!=null;
 for(const [kind,extra] of Object.entries(streams)){
  for(const size of [30,40]){
   if(extra.length<size-20)continue;
   const name=kind+size;
   const pool=seed.concat(extra.slice(0,size-20));
   pools[name]=pool;
   assert.equal(new Set(pool).size,size);
   if(size===40)assert.deepEqual(pool.slice(0,30),pools[kind+30]);
   const next=sort(pool.slice(20)),full=sort(pool).slice(0,10);
   const swap=(count,protect)=>{
    const t=base.slice();
    for(const add of next.slice(0,count)){
     const drop=sort(t.filter(x=>base.includes(x)&&t.concat(add).some(y=>x!==y&&
       (protect?pair(y)===pair(x):x[0]===y[0])))).at(-1);
     if(drop)t[t.indexOf(drop)]=add;
    }
    return t;
   };
   const variants={global:full,one:swap(1,false),two:swap(2,false),pair:swap(1,true)};
   if(kind==='without'){
    variants.inner=rank[1]===3?variants.two:base;
    variants.weak=vulnerable?variants.two:base;
   }
   for(const [mode,list] of Object.entries(variants)){
    const key=name+'_'+mode;
    plans[key]=list;links[key]=name;
   }
  }
 }
 for(const [name,list] of Object.entries(plans)){
  assert.equal(list.length,10);assert.equal(new Set(list).size,10);
  assert(list.every(t=>pools[links[name]].includes(t)&&new Set(t).size===3));
 }
 return {plans,pools,links};
}
function reportExpandedSix(period,rows,dates){
 if(!rows.length)return;
 const data=rows.map(x=>({...x,plans:x.expanded.plans}));
 const hit=(r,name)=>r.plans[name].includes(r.actual.join(''));
 const missing=data.filter(x=>!x.expanded.pools.old.includes(x.actual.join('')));
 const miss={};
 for(const x of missing){
  const i=x.actual.indexOf(6);
  const key=['sixWon','sixSecond','sixThird'][i]??'sixOut';
  const reason=miss[key]??={n:0,high:0,headAbsent:0,winner:[0,0,0,0,0,0]};
  reason.n++;reason.high+=+(x.yen>=5000);reason.winner[x.actual[0]-1]++;
  reason.headAbsent+=+!x.expanded.pools.old.some(t=>+t[0]===x.actual[0]);
 }
 const pools={},methods={};
 for(const k of Object.keys(data[0].expanded.pools))
  pools[k]=data.filter(x=>x.expanded.pools[k].includes(x.actual.join(''))).length;
 const ref=gradeOrders(data,'reference');
 for(const name of Object.keys(data[0].plans)){
  const grade=gradeOrders(data,name);
  const gain=data.filter(r=>hit(r,name)&&!hit(r,'reference')).length;
  const loss=data.filter(r=>!hit(r,name)&&hit(r,'reference')).length;
  const outside=missing.filter(r=>hit(r,name)).length;
  const positive=dates.filter(day=>{
   const g=gradeOrders(data.filter(x=>x.day===day),name);
   return g[4]>1000*g[0];
  }).length;
  assert.equal(ref[1]+gain-loss,grade[1]);
  assert(grade[1]<=pools[data[0].expanded.links[name]]);
  methods[name]=[...grade,gain,loss,outside,positive];
 }
 const cuts={};
 const filters={all:()=>true,keepTwo:r=>r.rank[1]===2,skipFiveThird:r=>r.rank[2]!==5,
  skipClose:r=>!r.payoutSignals.close,skipWeakST:r=>r.payoutSignals.fast===true,
  skipLowMotor:r=>r.payoutSignals.power===true};
 for(const [name,test] of Object.entries(filters)){
  const list=data.filter(test);
  cuts[name]={grade:gradeOrders(list,'reference'),days10:dates.filter(d=>list.filter(x=>x.day===d).length>=10).length};
 }
 console.log('AXIS_SIX_EXPAND '+JSON.stringify({period,days:dates.length,miss,pools,cuts,methods}));
}

// The 30-ticket one-first pool differs from the previous unconstrained non-six pool.
// Compare them on identical races, without injecting results into the selection function.
function oneFirstPlans(rank,s,expanded,high,prior){
 const {pools,plans}=expanded;
 const seed=plans.reference;
 const one=pools.one30.slice(20);
 assert.equal(one.length,10);
 assert(one.every(t=>t[0]==='1'&&!t.includes('6')));
 const weak=s.fast===false&&s.power===false;
 const flags={always:true,weak,close:s.close,rank4:rank[3]===1,
  notFaster:s.fast===false,notStronger:s.power===false,
  innerTwo:rank[1]===2,innerThree:rank[1]===3,
  majority:[s.fast===false,s.power===false,s.close,rank[3]===1].filter(Boolean).length>=3};
 const methods={previous:plans.without30_weak,seed};
 const cost=t=>high.rank.indexOf(t)+high.blend.indexOf(t)+prior.blend.indexOf(t);
 // Cover likely second boats using full-history rank/boat estimates before adding duplicates.
 const byPrior=one.slice().sort((a,b)=>prior.blend.indexOf(a)-prior.blend.indexOf(b));
 const distinct=byPrior.filter((t,i)=>byPrior.findIndex(u=>u[1]===t[1])===i);
 const additions=[...new Set(distinct.concat(byPrior))];
 for(const n of [1,2,3,4]){
  const next=seed.slice();
  for(const add of additions.slice(0,n)){
   const drop=next.filter(t=>seed.includes(t)&&[...next,add].some(u=>u!==t&&u[0]===t[0]))
    .sort((a,b)=>cost(b)-cost(a))[0];
   assert(drop);
   next[next.indexOf(drop)]=add;
  }
  assert.equal(new Set(next).size,10);
  assert(next.every(t=>pools.one30.includes(t)));
  assert(seed.every(t=>next.some(u=>u[0]===t[0])));
  assert.equal(next.filter(t=>!t.includes('6')).length,n);
  for(const [name,pass] of Object.entries(flags))methods[name+n]=pass?next:seed;
 }
 const refined=oneRefine(rank,flags,pools.one30,methods,additions,cost,prior);
 return {flags,methods,refined};
}
function reportOneFirst(period,list,dates){
 if(!list.length)return;
 const rows=list.map(r=>({...r,plans:r.oneFirst.methods}));
 const hit=(r,k)=>r.plans[k].includes(r.actual.join(''));
 const event=r=>r.actual[0]===1&&!r.actual.includes(6);
 const signals={},methods={};
 for(const k of Object.keys(rows[0].oneFirst.flags)){
  const chosen=rows.filter(r=>r.oneFirst.flags[k]);
  signals[k]=[chosen.length,chosen.filter(event).length,chosen.filter(r=>r.actual.includes(6)).length,
   chosen.filter(r=>event(r)&&r.expanded.pools.one30.includes(r.actual.join(''))).length];
 }
 const ref=gradeOrders(rows,'previous');
 for(const name of Object.keys(rows[0].plans)){
  const grade=gradeOrders(rows,name);
  const gained=rows.filter(x=>hit(x,name)&&!hit(x,'previous'));
  const lost=rows.filter(x=>!hit(x,name)&&hit(x,'previous'));
  assert.equal(grade[1],ref[1]+gained.length-lost.length);
  const daily=dates.map(d=>gradeOrders(rows.filter(x=>x.day===d),name));
  methods[name]=[...grade,gained.length,lost.length,gained.filter(event).length,
   daily.filter(d=>d[4]>1000*d[0]).length,lost.filter(r=>r.yen>=5000).length];
 }
 console.log('AXIS_ONE_FIRST '+JSON.stringify({period,signals,methods}));
}

// Keep the same one30 pool for every comparison. No settlement input.
function oneRefine(rank,flags,pool,plans,additions,cost,prior){
 const ref=plans.weak2;
 const out={ref};
 const pair=x=>x.slice(0,2);
 const spare=pool.filter(x=>!ref.includes(x));
 const byScore=spare.slice().sort((a,b)=>cost(a)-cost(b));
 const byPrior=spare.slice().sort((a,b)=>prior.blend.indexOf(a)-prior.blend.indexOf(b));
 const extra=additions.filter(t=>!ref.includes(t));
 const oneOnly=additions.slice();
 const gates={weak:flags.weak,weakClose:flags.weak&&flags.close,
  weakRank4:flags.weak&&flags.rank4,weakThree:flags.weak&&rank[1]===3};
 for(const [name,pass] of Object.entries(gates)){
  for(const n of [3,4,10])out[name+n]=pass?(n===10?oneOnly:plans['weak'+n]):ref;
 }
 // One exchange, keeping the last ticket of each existing winner.
 const hasHead=t=>ref.some(x=>x[0]===t[0]);
 const hasPair=t=>ref.some(x=>pair(x)===pair(t));
 const options={
  win23:byScore.find(t=>'23'.includes(t[0])&&!hasHead(t)),
  win23Tail:byScore.find(t=>'23'.includes(t[0])&&t[2]==='6'),
  win23Prior:byPrior.find(t=>'23'.includes(t[0])),
  third:byScore.find(hasPair),thirdPrior:byPrior.find(hasPair),
  thirdOne:extra.find(hasPair),
  newSecond:byPrior.find(t=>hasHead(t)&&!hasPair(t)),
  oneWhenStrong:!flags.weak&&extra[0]
 };
 for(const [name,add] of Object.entries(options)){
  for(const size of [1,2]){
   const drop=add&&ref.filter(t=>t.includes('6')&&[...ref,add].some(u=>t!==u&&t.slice(0,size)===u.slice(0,size)))
    .sort((a,b)=>cost(b)-cost(a))[0];
   out[name+size]=drop?ref.map(t=>t===drop?add:t):ref;
  }
 }
 for(const [name,t] of Object.entries(out)){
  assert.equal(t.length,10);assert.equal(new Set(t).size,10);
  assert(t.every(x=>pool.includes(x)&&/^[1-6]{3}$/.test(x)&&new Set(x).size===3));
  if(!name.endsWith('10'))assert(ref.every(x=>t.some(y=>x[0]===y[0])));
 }
 return out;
}
function reportOneRefine(period,list,dates){
 if(!list.length)return;
 const rows=list.map(r=>({...r,plans:r.oneFirst.refined}));
 const hit=(x,k)=>x.plans[k].includes(x.actual.join(''));
 const misses=rows.filter(r=>r.expanded.pools.one30.includes(r.actual.join(''))&&!hit(r,'ref'));
 const detail=misses.map(r=>[r.day,r.venue,r.race,r.actual.join(''),r.yen,
  [1,2,3].find(n=>!r.plans.ref.some(t=>t.startsWith(r.actual.slice(0,n).join('')))),+r.oneFirst.flags.weak]);
 const methods={},base=gradeOrders(rows,'ref');
 for(const k of Object.keys(rows[0].plans)){
  const grade=gradeOrders(rows,k);
  const change=rows.filter(x=>hit(x,k)!==hit(x,'ref')).map(x=>[x.day,x.venue,x.race,x.actual.join(''),hit(x,k)?x.yen:-x.yen]);
  const gain=change.filter(x=>x[4]>0).length,loss=change.length-gain;
  const altered=rows.filter(x=>x.plans[k].some(t=>!x.plans.ref.includes(t))).length;
  assert.equal(grade[1],base[1]+gain-loss);
  assert.equal(grade[4],base[4]+change.reduce((n,x)=>n+x[4],0));
  const daily=dates.map(d=>gradeOrders(rows.filter(x=>x.day===d),k));
  const best=daily.slice().sort((a,b)=>(b[4]-1000*b[0])-(a[4]-1000*a[0]))[0];
  methods[k]={grade,gain,loss,altered,positive:daily.filter(x=>x[4]>1000*x[0]).length,
   minusDay:[grade[0]-best[0],grade[4]-best[4]],change:period==='all'||period==='forward'?change:undefined};
 }
 console.log('AXIS_ONE_REFINE '+JSON.stringify({period,detail,methods}));
}

// Late observations are joined only after morning tickets are fixed.
function lateFeatures(x,b){
 const m=x.preRace;
 if(!b)return {reason:'absent'};
 if(b.date!==x.day||b.venue!==x.venue||b.race!==x.race)return {reason:'identity'};
 const t=Date.parse(b.capturedAt),end=Date.parse(m.deadlineAt);
 if(!(end===Date.parse(b.deadlineAt)&&Date.parse(m.capturedAt)<t&&t<end&&end-t<=900000))return {reason:'time'};
 const sorted=a=>a?.verified===true&&Array.isArray(a.rows)&&a.rows.length===6&&
  a.rows.map(v=>v.boat).sort().join('')==='123456'?a.rows.slice().sort((i,j)=>i.boat-j.boat):null;
 const ex=sorted(b.exhibition),st=sorted(b.start),w=b.weather;
 const time=ex?.every(v=>Number.isFinite(v.exhibitionTime)&&v.exhibitionTime>=5&&v.exhibitionTime<=9)?ex.map(v=>Math.round(100*v.exhibitionTime)):null;
 const tilt=ex?.every(v=>Number.isFinite(v.tilt)&&v.tilt>=-2&&v.tilt<=3)?ex.map(v=>v.tilt):null;
 const course=st?.map(v=>v.course).sort().join('')==='123456'?st.map(v=>Number(v.course)):null;
 const timing=st?.map((v,i)=>{
  const a=m.avg[i],z=v.startTiming;
  if(!(a>0&&a<=.50))return null;
  if(typeof z==='string'&&/^F/.test(z))return a;
  return Number.isFinite(z)&&z>=0&&z<=.50?(2*a+z)/3:null;
 });
 const start=timing?.every(Number.isFinite)?timing.map(v=>Math.round(v*300)):null;
 const weather=w?.verified===true&&Number.isFinite(w.windSpeed)&&w.windSpeed>=0&&Number.isFinite(w.waveHeight)&&w.waveHeight>=0;
 const styles=course&&st.every(v=>v.startStyleVerified===true&&['S','D'].includes(v.startStyle))?st.map(v=>v.startStyle):null;
 return {avg300:m.avg.map(a=>Math.round(a*300)),time,tilt,course,start,styles,weather,wind:weather?w.windSpeed>=5:null,wave:weather?w.waveHeight>=5:null,rough:weather&&(w.windSpeed>=5||w.waveHeight>=5),
  complete:!!(time&&course&&start),minutes:(end-t)/60000};
}
function latePlans(base,pool,one,obs){
 const methods={morning:base};
 const {time,start,course,tilt,rough,complete}=obs;
 const signals=(a,b)=>{
  const ex=time?time[b]-time[a]:0,st=start?start[b]-start[a]:0;
  const movement=course?(a+1-course[a])-(b+1-course[b]):0;
  const inside=course?course[b]-course[a]:0;
  const edge=(ex>=3?1:ex<=-3?-1:0)+(st>=6?1:st<=-6?-1:0)+Math.sign(movement);
  return {ex,st,inside,movement,edge};
 };
 const ranks=[];
 for(const drop of base)for(const add of pool){
  if(drop.slice(0,2)!==add.slice(0,2)||base.includes(add))continue;
  const a=+add[2]-1,b=+drop[2]-1;
  ranks.push({add,drop,...signals(a,b),level:tilt&&Math.abs(tilt[a])<=Math.abs(tilt[b])});
 }
 function exchange(key,score){
  const pick=ranks.filter(x=>score(x)>0).sort((a,b)=>score(b)-score(a))[0];
  methods[key]=pick?base.map(t=>t===pick.drop?pick.add:t):base;
  assert.deepEqual(methods[key].map(t=>t.slice(0,2)),base.map(t=>t.slice(0,2)));
 }
 exchange('time',x=>time&&x.ex>=3?x.ex:0);
 exchange('start',x=>start&&x.st>=6?x.st:0);
 exchange('course',x=>course&&x.movement>0?x.movement:0);
 exchange('two',x=>complete&&x.edge>=2?x.edge:0);
 exchange('tiltGuard',x=>complete&&x.level&&x.edge>=2?x.edge:0);
 exchange('weatherGuard',x=>complete&&obs.weather&&x.edge>=2&&(!rough||x.inside>0)?x.edge:0);
 const duel=signals(0,5);
 const escape=complete&&course[0]===1&&duel.ex>=3&&duel.st>=6;
 const six=complete&&duel.ex<=-3&&duel.st<=-6;
 methods.escape=escape?one.always3:base;
 methods.six=six?one.seed:base;
 methods.duel=escape?one.always3:six?one.seed:base;
 methods.duelCalm=obs.weather&&!rough?methods.duel:base;
 Object.assign(methods,scenarioPlans(base,pool,one,obs));
 for(const t of Object.values(methods)){
  assert.equal(t.length,10);assert.equal(new Set(t).size,10);
  assert(t.every(u=>pool.includes(u)));
 }
 return methods;
}
export async function auditLate(kv,replay,archive){
 const all=[],observations=[];
 const byId=new Map(replay.map(x=>[[x.day,x.venue,x.race].join('/'),x]));
 for(const [day,list] of Map.groupBy(archive,r=>r.day)){
  const raw=await kv.get('before-archive:v1:'+day);
  const state=raw?JSON.parse(raw):null;
  if(state)assert.equal(state.date,day);
  for(const r of list){
   const id=r.venue+':'+r.race;
   const obs=lateFeatures(r,state?.records?.[id]??state?.partialRecords?.[id]);
   observations.push({day,obs,actual:r.actual,yen:r.yen});
   const chosen=byId.get([day,r.venue,r.race].join('/'));
   if(!chosen)continue;
   const plans=latePlans(chosen.oneFirst.refined.ref,chosen.expanded.pools.one30,chosen.oneFirst.methods,obs);
   Object.assign(plans,advancedSix(plans.morning,obs,chosen.lateOrder.high,chosen.lateOrder.prior));
   all.push({...chosen,obs,plans});
  }
 }
 assert.equal(all.length,replay.length);
 lateAssociations(observations.filter(x=>x.day<'20261221'),'archive');
 for(const [period,filter] of Object.entries({mid:d=>d<'20261216',recent:d=>d>='20261216'&&d<'20261221',all:d=>d<'20261221',forward:d=>d>='20261221'})){
  const rows=all.filter(r=>filter(r.day));
  if(!rows.length)continue;
  lateAssociations(rows,period+'Selected');
  lateAssociations(observations.filter(r=>r.day>='20261206'&&filter(r.day)),period+'Archive');
  const moved=rows.filter(x=>x.obs.complete&&x.obs.course[5]<6);
  console.log('AXIS_SIX_MOVED '+JSON.stringify({period,rows:moved.map(x=>[x.day,x.venue,x.race,x.obs.course[5],x.actual.join(''),x.yen,+x.plans.morning.includes(x.actual.join(''))])}));
  const counts={};
  for(const x of rows){
   for(const k of ['time','start','course','tilt','weather','rough','complete'])if(x.obs[k])counts[k]=(counts[k]||0)+1;
   const status=x.obs.reason??(x.obs.complete?'ready':'partial');
   counts['status_'+status]=(counts['status_'+status]||0)+1;
  }
  const methods={},hit=(r,k)=>r.plans[k].includes(r.actual.join(''));
  for(const k of Object.keys(rows[0].plans)){
   const changed=rows.filter(r=>r.plans[k].some(t=>!r.plans.morning.includes(t)));
   const changes=changed.filter(r=>hit(r,k)!==hit(r,'morning')).map(r=>[r.day,r.venue,r.race,r.actual.join(''),hit(r,k)?r.yen:-r.yen]);
   const before=gradeOrders(rows,'morning'),after=gradeOrders(rows,k);
   assert.equal(before[4]+changes.reduce((n,c)=>n+c[4],0),after[4]);
   methods[k]={after,changed:changed.length,matchedBefore:gradeOrders(changed,'morning'),matchedAfter:gradeOrders(changed,k),gain:changes.filter(c=>c[4]>0).length,loss:changes.filter(c=>c[4]<0).length,changes:period==='all'?changes:undefined};
  }
  const strata={};
  for(const [name,fn] of Object.entries({complete:o=>o.complete,calm:o=>o.weather&&!o.rough,rough:o=>o.rough})){
   const part=rows.filter(x=>fn(x.obs));
   strata[name]=[gradeOrders(part,'morning'),gradeOrders(part,'two'),gradeOrders(part,'duel')];
  }
  console.log('AXIS_LATE_COMPARE '+JSON.stringify({period,counts,strata,methods}));
 }
}

// Descriptive checks: all eligible observations and the fixed morning cohort.
function lateAssociations(rows,label){
 reportScenario(label,rows);
 reportMiddle(label,rows);
 const valid=rows.filter(x=>x.obs.complete);
 const counts=l=>[l.length,l.filter(x=>x.actual[0]===1).length,l.filter(x=>x.actual.includes(6)).length,
  l.filter(x=>x.actual[0]===1&&!x.actual.includes(6)).length,
  l.filter(x=>x.yen>=5000).length];
 const gates={
  oneFast:o=>o.time[5]-o.time[0]>=3,
  sixFast:o=>o.time[0]-o.time[5]>=3,
  oneStart:o=>o.start[5]-o.start[0]>=6,
  sixStart:o=>o.start[0]-o.start[5]>=6,
  oneBoth:o=>o.course[0]===1&&o.time[5]-o.time[0]>=3&&o.start[5]-o.start[0]>=6,
  sixBoth:o=>o.time[0]-o.time[5]>=3&&o.start[0]-o.start[5]>=6,
  sixIn:o=>o.course[5]<6,
  rough:o=>o.weather?o.rough:null
 };
 const groups={};
 for(const [name,test] of Object.entries(gates)){
  const yes=valid.filter(r=>test(r.obs)===true),no=valid.filter(r=>test(r.obs)===false);
  groups[name]=[counts(yes),counts(no)];
 }
 console.log('AXIS_LATE_ASSOC '+JSON.stringify({label,n:rows.length,complete:counts(valid),groups}));
}

function lateScenario(o){
 const {time,start,course,styles,complete}=o;
 if(!complete)return {};
 const at=c=>course.indexOf(c);
 const dash=styles?boats.find(c=>styles[at(c)]==='D'):null;
 const kado=dash>1&&boats.every(c=>styles[at(c)]===(c<dash?'S':'D'))?at(dash):null;
 const edge=(i,j)=>time[j]-time[i]>=3&&start[j]-start[i]>=6;
 return {advance:course[5]<6,escape:course[0]===1&&edge(0,5),six:edge(5,0),
  inside:course[0]===1&&edge(0,at(2)),kado:kado==null?null:kado+1,
  attack:kado!=null&&edge(kado,at(dash-1)),four:at(4)+1,proxy:edge(at(4),at(3)),wind:o.wind,wave:o.wave};
}
function scenarioPlans(base,pool,one,obs){
 const s=lateScenario(obs);
 const plus=(boat,head)=>{
  const good=t=>head?+t[0]===boat:t.includes(String(boat));
  const add=pool.find(t=>good(t)&&!base.includes(t));
  const drop=base.findLast(t=>!good(t)&&base.some(u=>u!==t&&u[0]===t[0]));
  return add&&drop?base.map(t=>t===drop?add:t):base;
 };
 const six=s.advance||s.six,escape=s.inside||s.escape,calm=obs.weather&&!obs.rough;
 const plans={
  advance:s.advance?one.seed:base,inside:s.inside?one.always3:base,
  kado:s.attack?plus(s.kado,true):base,kadoPlace:s.attack?plus(s.kado,false):base,
  fourth:s.proxy?plus(s.four,true):base,fourthPlace:s.proxy?plus(s.four,false):base,
  wind:s.wind?one.seed:base,wave:s.wave?one.seed:base,
  switch:six?one.seed:escape?one.always3:base,
  guarded:six||s.wind||s.wave?one.seed:calm&&escape?one.always3:base,
  combined:s.attack?plus(s.kado,true):six?one.seed:calm&&escape?one.always3:base
 };
 if(!obs.complete)assert(Object.values(plans).every(t=>t===base));
 return plans;
}
// Verified first dash starter and course four are separate cohorts.
function reportScenario(label,rows){
 const data=rows.filter(r=>r.obs.complete).map(r=>({...r,s:lateScenario(r.obs)}));
 const dist=(set,target)=>[set.length,set.filter(r=>r.actual[0]===target(r)).length,
  set.filter(r=>r.actual.includes(target(r))).length,set.filter(r=>r.yen>=5000).length];
 const groups={};
 for(const [key,boat] of [['attack',r=>r.s.kado],['proxy',r=>r.s.four],
  ['inside',()=>1],['advance',()=>6],['wind',()=>6],['wave',()=>6]]){
  const ready=data.filter(r=>boat(r)!=null&&typeof r.s[key]==='boolean');
  groups[key]=[dist(ready.filter(r=>r.s[key]),boat),dist(ready.filter(r=>!r.s[key]),boat)];
 }
 console.log('AXIS_LATE_SCENARIO '+JSON.stringify({label,n:data.length,groups}));
}

// Exceptional late-only expansion beyond one30: allow boat six to win after moving in.
// Only pre-race rankings and verified exhibition order are used.
function advancedSix(base,obs,high,prior){
 const active=obs.complete&&obs.course[5]<6;
 const out={};
 for(const kind of ['rank','prior','flip','course']){
  const heads=prior.blend.filter(x=>x[0]==='6');
  const byEntry=heads.slice().sort((a,b)=>obs.course?obs.course[a[1]-1]-obs.course[b[1]-1]||obs.course[a[2]-1]-obs.course[b[2]-1]:0);
  const flip=base.filter(t=>t.includes('6')).map(t=>'6'+t.replace('6',''));
  const ordered=kind==='flip'?[...new Set([...flip,...heads])]:kind==='course'?byEntry:kind==='rank'?high.rank.filter(x=>x[0]==='6'):heads;
  for(const n of [1,2,3]){
   const list=base.slice();
   if(active)for(const add of ordered.slice(0,n)){
    const cost=t=>prior.blend.indexOf(t)+high.rank.indexOf(t)+high.blend.indexOf(t);
    const drop=list.filter(t=>t[0]!=='6'&&list.some(x=>x!==t&&x[0]===t[0])).sort((a,b)=>cost(b)-cost(a))[0];
    assert(drop);
    list[list.indexOf(drop)]=add;
   }
   assert.equal(new Set(list).size,10);
   assert.equal(list.filter(t=>t[0]==='6').length,active?n:0);
   assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
   if(!active)assert.deepEqual(list,base);
   out['advanced_'+kind+n]=list;
  }
 }
 return out;
}

function middleSignals(o,b){
 if(!o.complete)return {};
 const i=b-1,c=o.course[i],j=o.course.indexOf(c-1);
 const fast=j>=0&&o.time[j]-o.time[i]>=3;
 const quick=j>=0&&o.start[j]-o.start[i]>=6;
 const up=o.avg300[i]-o.start[i]>=6;
 return {inward:c<b,outward:c>b,up,fast,quick,both:fast&&quick,
  strong:fast&&quick&&up,kado:lateScenario(o).kado===b&&fast&&quick};
}
function middleTickets(base,b,n,{high,prior}){
 const head=String(b),list=base.slice();
 const additions=high.rank.filter(t=>t[0]===head&&!base.includes(t)).slice(0,n);
 const cost=t=>prior.blend.indexOf(t)+high.rank.indexOf(t)+high.blend.indexOf(t);
 for(const t of additions){
  const drop=list.filter(u=>u[0]!==head&&list.some(v=>v!==u&&u[0]===v[0])).sort((a,b)=>cost(b)-cost(a))[0];
  if(!drop)break;
  list[list.indexOf(drop)]=t;
 }
 assert.equal(new Set(list).size,10);
 assert.equal(list.length,10);
 assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
 return list;
}
function reportMiddle(label,rows){
 const data=rows.filter(x=>x.obs.complete);
 const stats={},selected=label.endsWith('Selected');
 for(const b of [2,3,4,5]){
  const samples=data.map(x=>({x,s:middleSignals(x.obs,b)}));
  const count=l=>[l.length,l.filter(({x})=>x.actual[0]===b).length,l.filter(({x})=>x.actual.includes(b)).length];
  for(const key of Object.keys(samples[0]?.s??{})){
   const yes=samples.filter(r=>r.s[key]);
   stats[b+'_'+key]=[count(yes),count(samples.filter(r=>!r.s[key]))];
  }
 }
 console.log('AXIS_MIDDLE_STATS '+JSON.stringify({label,stats}));
 if(!selected)return;
 const summary={};
 for(const x of rows){
  const base=x.plans.morning;
  x.middle={base,six:x.plans.advanced_rank3};
  const signals=[2,3,4,5].map(b=>({b,s:middleSignals(x.obs,b)}));
  for(const key of ['inward','up','both','strong','kado']){
   const targets=signals.filter(v=>v.s[key]).sort((a,b)=>x.obs.course[a.b-1]-x.obs.course[b.b-1]);
   for(const b of [0,2,3,4,5]){
    const target=targets.find(t=>!b||t.b===b);
    for(const n of [1,3]){
     const id=key+b+'_'+n;
     x.middle[id]=target?middleTickets(base,target.b,n,x.lateOrder):base;
     if(key==='both'&&b===3&&n===3)x.middle.sixThenThree=x.obs.complete&&x.obs.course[5]<6?x.middle.six:x.middle[id];
     if(!b)x.middle['six_'+id]=x.obs.complete&&x.obs.course[5]<6?x.middle.six:x.middle[id];
    }
   }
  }
 }
 for(const k of Object.keys(rows[0].middle)){
  const changed=rows.filter(x=>x.middle[k].some(t=>!x.middle.base.includes(t)));
  if(!changed.length&&k!=='base')continue;
  const changes=[];
  for(const x of changed){
   const hit=l=>+l.includes(x.actual.join(''));
   const d=hit(x.middle[k])-hit(x.middle.base);
   if(d)changes.push([x.day,x.venue,x.race,x.actual.join(''),x.yen*d]);
  }
  const g=gradeOrders(rows.map(x=>({actual:x.actual,yen:x.yen,plans:x.middle})),k);
  assert.equal(g[4],gradeOrders(rows,'morning')[4]+changes.reduce((a,v)=>a+v[4],0));
  summary[k]=[changed.length,g[1],g[4],changes.filter(v=>v[4]>0).length,changes.filter(v=>v[4]<0).length];
  if(label==='allSelected'&&changes.length&&(!k.startsWith('six')||k==='sixThenThree'))summary[k].push(changes);
 }
 console.log('AXIS_MIDDLE_REPLAY '+JSON.stringify({label,summary}));
}
