// Frozen screening rule. All labels use 08:00 data alone. Offline retrospective comparison only.
import assert from 'node:assert/strict';
import {worker,card,day,id,settle,fixture,readArchive} from './axis6-mode-replay.mjs';
const emit=(k,v)=>console.log('RSEL_'+k+' '+JSON.stringify(v));
function screen(row,c){
 const order=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(t=>t.boat);
 assert.deepEqual(order,row.predictedOrder);
 const [one,...others]=c.boats;
 const outer=c.boats.slice(3),gap=t=>Math.round(100*(t.win-one.win));
 const strong=outer.filter(t=>gap(t)>=100);
 const innerN=others.slice(0,2).filter(t=>gap(t)>=100).length;
 const rank=1+order.indexOf(1),top=order.slice(0,2);
 const weak=rank>=5,edge=strong.length>0;
 const best=Math.max(...outer.map(gap));
 const fastest=c.stComplete?Math.round(100*(one.st-Math.min(...outer.map(t=>t.st)))):null;
 const hour=new Date(Date.parse(row.deadlineAt)+32400000).getUTCHours();
 const racer=row.raceCard.racers?.find(t=>t.boat===1);
 const cls=[racer?.class,racer?.grade,racer?.className,racer?.rank].find(v=>['A1','A2','B1','B2'].includes(v))||'na';
 const pos=top.slice().sort().join('');
 return {order,date:row.date,venue:row.venue,race:row.race,motor:c.motorComplete,
  innerSpread:Math.round(100*(Math.max(...c.boats.slice(0,3).map(t=>t.win))-Math.min(...c.boats.slice(0,3).map(t=>t.win)))),
  rank4:order.indexOf(4)+1,
  motorGap:c.motorComplete?Math.round(100*(c.boats[3].motor-Math.max(c.boats[2].motor,c.boats[4].motor))):null,
  middle:order.filter(b=>b>=3&&b<=5).join(''),
  strongMiddle:c.boats.slice(2,5).filter(t=>gap(t)>=100).map(t=>t.b).join(''),
  stGap:c.stComplete?Math.round(100*(c.boats[2].st-c.boats[3].st)):null,
  stNext:c.stComplete?Math.round(100*(c.boats[4].st-c.boats[3].st)):null,pick:weak&&edge,
  labels:{innerN,layout:(innerN?'in':'none')+(strong.length>=2?'Multi':'Single'),venue:row.venue,race:row.race,date:row.date,
   stage:Math.floor((row.race-1)/4)+1,clock:hour<12?'am':hour<17?'day':'night',cls,
   rank,rule:+weak*2+Number(edge),pair:pos,first:order[0],outerTop:top.filter(t=>t>=4).length,
   twoThree:top.some(t=>t===2||t===3)?1:0,
   strongest:outer.find(t=>gap(t)===best).b,edgeN:strong.length,
   win:one.win<4?'lt4':one.win<5?'4':one.win<6?'5':'ge6',
   gap:best<100?'lt1':best<200?'1':best<300?'2':'ge3',
   motor1:one.motor<30?'lt30':one.motor<40?'30':'ge40',
   st:fastest===null?'na':fastest>=2?'slower':fastest>=0?'close':'faster',
   adjacent:Math.abs(top[0]-top[1])===1?1:0,
   topEdge:strong.some(t=>top.includes(t.b))?1:0,
   twoThreeWin:others.slice(0,2).some(t=>gap(t)>=100)?1:0,
   outerBestWin:Math.max(...others.map(gap))===best?1:0}};
}
function counts(a){
 const chosen=a.filter(x=>x.pick),clean=a.filter(x=>x.settled),selected=clean.filter(x=>x.pick);
 const high=rs=>rs.filter(x=>x.high).length;
 return [a.length,chosen.length,clean.length,selected.length,high(selected),high(clean.filter(x=>!x.pick))];
}
function report(tag,rows,full){
 const a=rows.filter(x=>x.motor);
 emit('TOTAL',[tag,counts(rows),counts(a)]);
 if(!a.length)return;
 const candidates=a.filter(x=>x.pick&&x.labels.layout==='inMulti');
 const target=candidates.filter(x=>x.labels.pair==='26');
 const stats=rs=>[rs.length,rs.filter(x=>x.settled).length,rs.filter(x=>x.high).length];
 emit('FOCUS',[tag,stats(candidates),stats(target),stats(a.filter(x=>x.pick&&x.labels.pair==='26'&&x.labels.layout!=='inMulti'))]);
 emit('GRID',[tag,target.filter(x=>x.settled).map(x=>[x.date,x.venue,x.race,x.labels.first,x.middle,x.strongMiddle,x.stGap,x.stNext,+x.high])]);
 for(const [name,grp] of [['other26',a.filter(x=>x.pick&&x.labels.pair==='26'&&x.labels.layout!=='inMulti')],['otherPairs',candidates.filter(x=>x.labels.pair!=='26')]]){
  emit('CONTROL',[tag,name,...[false,true].map(last=>stats(grp.filter(x=>x.middle.endsWith('4')===last)))]);
 }
 const keys=full?Object.keys(a[0].labels):['stage','clock','edgeN','outerTop','rank','pair','first','win','st','twoThreeWin','gap'];
 for(const k of keys){
  const groups=Array.from(new Set(a.map(x=>x.labels[k]))).sort((u,v)=>String(u).localeCompare(String(v),'en',{numeric:true}));
  emit('GROUP',[tag,k,groups.map(g=>[g,...counts(a.filter(x=>x.labels[k]===g))])]);
 }
 // Compare inside/outside strength only within the original morning picks.
 const picks=a.filter(x=>x.pick&&x.settled);
 const tally=rs=>[rs.length,rs.filter(x=>x.high).length];
 for(const key of ['venue','race','stage','date','outerTop','pair','innerN','rank']){
  const groups=Array.from(new Set(picks.map(x=>x.labels[key]))).sort();
  emit('CROSS',[tag,key,groups.map(g=>{
   const rs=picks.filter(x=>x.labels[key]===g);
   return [g,...['noneSingle','inSingle','noneMulti','inMulti'].map(l=>tally(rs.filter(x=>x.labels.layout===l)))];
  })]);
 }
 if(!full)return;
 for(const date of new Set(a.map(x=>x.date))){
  const daily=a.filter(x=>x.date===date);
  const mask=rs=>rs.reduce((m,r)=>m|(1<<(r.race-1)),0);
  // Only race numbers by date and venue. No personal information.
  emit('CARD',[date,Array.from(new Set(daily.map(r=>r.venue))).map(v=>{
   const races=daily.filter(r=>r.venue===v),usable=races.filter(r=>r.settled);
   return [v,mask(races),mask(races.filter(r=>r.pick)),mask(usable),mask(usable.filter(r=>r.high))];
  })]);
 }
}
function chosen(x){
 const {pair,edgeN,innerN}=x.labels;
 return x.motor && x.pick && (pair==='25'||(edgeN>=2 && (pair==='45'||pair==='56'||(pair==='26'&&innerN>=1))));
}
function finishStats(rows){
 const boats=[1,2,3,4,5,6];
 const matrix=()=>[0,1,2].map(()=>boats.map(()=>0));
 const boat=matrix(),rank=matrix();
 let adjacent=0,expected=0,bothTop=0,neitherTop=0;
 for(const {actual,order} of rows){
  assert.equal(actual.length,3);
  assert.equal(new Set(actual).size,3);
  const [a,b,c]=actual;
  const near=t=>Math.abs(t-a)===1||Math.abs(t-b)===1;
  const remaining=boats.filter(t=>t!==a&&t!==b);
  expected+=remaining.filter(near).length/4;
  adjacent+=Number(near(c));
  const top=[a,b].filter(t=>order.indexOf(t)<2).length;
  bothTop+=Number(top===2);
  neitherTop+=Number(top===0);
  actual.forEach((t,j)=>{
   assert.ok(boats.includes(t)&&order.includes(t));
   boat[j][t-1]++;
   rank[j][order.indexOf(t)]++;
  });
 }
 return {n:rows.length,boat,rank,adjacent,expected,bothTop,neitherTop};
}
function finishReport(tag,rs){
 const tight=x=>x.innerSpread<100,none=x=>x.labels.innerN===0;
 for(const [key,accept] of Object.entries({
  all:()=>true,tight,none,overlap:x=>tight(x)&&none(x),other:x=>!none(x),
  ...Object.fromEntries(['26','56','25','45'].map(p=>[p,x=>x.labels.pair===p]))
 })){
  const a=rs.filter(accept);
  emit('FINISH',[tag,key,finishStats(a),finishStats(a.filter(x=>x.high))]);
 }
}
function four(tag,rows){
 const pool=rows.filter(chosen);
 const closed=rows.filter(x=>x.motor&&x.settled),rs=pool.filter(x=>x.settled);
 const count=a=>[a.length,a.filter(x=>x.high).length];
 finishReport(tag,rs);
 emit('CHECK',[tag,count(closed),count(closed.filter(x=>x.pick)),pool.length,count(rs)]);
 for(const pair of ['26','56','25','45','all']){
  const a=rs.filter(x=>pair==='all'||x.labels.pair===pair);
  const group=fn=>Array.from(new Set(a.map(fn))).sort().map(k=>[k,...count(a.filter(x=>fn(x)===k))]);
  emit('BREAK',[tag,pair,count(a),{
   inner:group(x=>x.innerSpread<100?'lt1':x.innerSpread<200?'1':'2+'),
   strongInside:group(x=>x.labels.innerN),rank4:group(x=>x.rank4),
   last4:group(x=>x.middle.endsWith('4')),
   st:group(x=>x.stGap===null?'na':Math.min(x.stGap,x.stNext)>=2?'fast':Math.min(x.stGap,x.stNext)<=-2?'slow':'close'),
   motor:group(x=>x.motorGap>=500?'strong':x.motorGap<=-500?'weak':'close'),
   venue:group(x=>x.venue),race:group(x=>x.race),stage:group(x=>x.labels.stage)
  }]);
 }
}
// Exploratory walk-forward. Pair selection was discovered on history through Dec 17.
// All settled picks incl. low payouts. No same-day fitting or payout weights.
const lanes=[1,2,3,4,5,6];
const triples=lanes.flatMap(a=>lanes.filter(b=>b!==a).flatMap(b=>lanes.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
function tens(order,global,local){
 const rank=t=>order.indexOf(t)+1;
 const p=(key,j,b,split)=>{
  const base=(global[key][j][b-1]+1)/(global.n+6);
  return split?(local[key][j][b-1]+20*base)/(local.n+20):base;
 };
 const scored=triples.map(t=>{
  const [a,b,c]=t;
  const adjacent=Math.abs(a-c)===1||Math.abs(b-c)===1;
  const factor=(a<=3?1.2:1)*(rank(a)>=5?1.2:1)*
    (b>=4?1.2:1)*(rank(b)<=2?1.2:1)*(rank(c)<=2?1.2:1)*(adjacent?1.2:1);
  const score=split=>t.reduce((v,x,j)=>v*Math.sqrt(p('boat',j,x,split)*p('rank',j,rank(x),split)),1);
  const pair=score(true);
  return {id:t.join(''),common:score(false),pair,position:pair*factor};
 });
 return Object.fromEntries(['common','pair','position'].map(k=>{
  const ids=scored.slice().sort((a,b)=>b[k]-a[k]||a.id.localeCompare(b.id)).slice(0,10).map(x=>x.id);
  assert.equal(new Set(ids).size,10);
  return [k,ids];
 }));
}
function returns(rows){
 return ['common','pair','position'].map(k=>{
  const hits=rows.filter(r=>r[k]>0);
  return [hits.length,hits.reduce((s,r)=>s+r[k],0),Math.max(0,...hits.map(r=>r[k])),hits.filter(r=>r[k]>=3000).length,new Set(hits.map(r=>r.date)).size];
 });
}
function walk(all){
 const pool=all.filter(x=>chosen(x)&&x.settled),results=[];
 for(const x of pool){
  if(x.date<'20261206')continue;
  const train=pool.filter(r=>r.date<x.date);
  const pair=x.labels.pair;
  const tickets=tens(x.order,finishStats(train),finishStats(train.filter(r=>r.labels.pair===pair)));
  assert.ok(Number.isFinite(+x.payout)&&+x.payout>0);
  const paid=Object.fromEntries(Object.entries(tickets).map(([k,v])=>[k,v.includes(x.actual.join(''))?+x.payout:0]));
  results.push({date:x.date,group:pair,none:x.labels.innerN===0,tight:x.innerSpread<100,...paid});
 }
 const show=(name,rows)=>emit('TEN',[name,rows.length,returns(rows)]);
 const history=results.filter(x=>x.date<'20261218');
 show('history',history);
 show('06-11',history.filter(x=>x.date<'20261212'));
 show('12-17',history.filter(x=>x.date>='20261212'));
 for(const p of ['26','56','25','45'])show(p,history.filter(x=>x.group===p));
 assert.ok(results.every(x=>['26','56','25','45'].includes(x.group)));
 for(const key of ['none','tight'])show(key,history.filter(x=>x[key]));
 show('18',results.filter(x=>x.date==='20261218'));
 show('combined',results);
}
async function audit(w,read,now){
 assert.ok(day(now)>='20261218');
 const all=[];
 for(let i=18;i>=-21;i--){
  const date=new Date(Date.UTC(2026,11,i)).toISOString().slice(0,10).replaceAll('-','');
  const older=date<'20261203';
  const raw=await read('morning:'+date);
  if(i===18&&!raw?.records){emit('MISS',[date,'morning']);continue;}
  if(older&&(!raw||!Array.isArray(raw.records))){emit('MISS',[date,'morning']);continue;}
  assert.equal(raw.date,date);
  const freq=new Map(),records=raw.records;
  for(const r of records)if(r)freq.set(id(r),1+(freq.get(id(r))||0));
  if(older){
   const n=fn=>records.filter(r=>r&&fn(r)).length;
   emit('FIELDS',[date,records.length,n(r=>w.validSavedMorningRecord(r,date)),n(r=>r.collectionPhase==='morning_08'),n(r=>new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()===8),n(r=>r.rankedScores?.length===6),n(r=>r.predictedOrder?.length===6),n(r=>r.raceCard?.statsByBoat?.length===6),n(r=>card(r)?.motorComplete)]);
  }
  const morning=[];
  for(const r of records){
   if(!r||freq.get(id(r))!==1||!w.validSavedMorningRecord(r,date)||
    (older?!(day(Date.parse(r.capturedAt))===date&&Date.parse(r.capturedAt)<Date.parse(r.deadlineAt)):r.collectionPhase!=='morning_08')||new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()!==8)continue;
   const c=card(r);
   if(!c||(!older&&!w.axisG2PayoutTrialKeys(r)))continue;
   if(older&&(!Array.isArray(r.rankedScores)||!Array.isArray(r.predictedOrder)||
    r.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(t=>t.boat).join('')!==r.predictedOrder.join('')))continue;
   morning.push({r,x:screen(r,c)});
  }
  if(older&&!morning.length){emit('MISS',[date,'noCompatible',records.length]);continue;}
  const archive=await read('result-archive:v1:'+date);
  if(i===18&&(!archive?.records||!archive.exclusions)){emit('MISS',[date,'results']);continue;}
  if(older&&(!archive?.records||!archive.exclusions)){emit('MISS',[date,'results']);continue;}
  assert.ok(archive?.date===date&&archive.records&&archive.exclusions);
  const statuses={};
  for(const {r,x} of morning){
   const q=settle(w,r,archive,now);
   statuses[q.status]=(statuses[q.status]||0)+1;
   all.push({...x,payout:q.payout,actual:q.actual,settled:q.status==='settled',high:q.status==='settled'&&q.payout>=3000});
  }
  if(older)emit('LEGACY',[date,morning.length,statuses]);
 }
 emit('KEY','eligible selected settled selectedSettled selectedHigh otherHigh');
 walk(all);
 four('history',all.filter(x=>x.date<'20261218'));
 four('fresh',all.filter(x=>x.date==='20261218'));
 report('main',all.filter(x=>x.date>='20261206'&&x.date<'20261218'),true);
 report('prior',all.filter(x=>x.date>='20261203'&&x.date<'20261206'),false);
 report('older',all.filter(x=>x.date<'20261203'),false);
 emit('END',all.length);
}

// All pairs, no payout or strength screening. Use only earlier dates for fitting.

// Learn conditional transitions in both boat-number and evaluation-rank space.
function transitions(rows){
 const m=new Map();
 for(const {actual,order} of rows){
  for(const [key,seq] of [['b',actual],['r',actual.map(t=>order.indexOf(t)+1)]]){
   let k=key;
   for(const t of seq){
    if(!m.has(k))m.set(k,Array(7).fill(0));
    m.get(k)[t]++; k+=t;
   }
  }
 }
 return m;
}
// Same conditional model, varying only eligible winners or third-place adjacency.
function headLists(scored,order){
 function pick(heads,adj){
  const rows=scored.filter(([id])=>heads.includes(Number(id[0]))).map(([id,p])=>{
   const [a,b,c]=id.split('').map(Number);
   const near=Math.abs(a-c)===1||Math.abs(b-c)===1;
   return [id,p*(adj&&near?1.5:1)];
  });
  const ids=rows.sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(x=>x[0]);
  assert.equal(new Set(ids).size,10);
  return ids;
 }
 return {oneCond:pick([1],false),oneNear:pick([1],true),rankCond:pick([order[2],order[4]],false)};
}
function headReport(rows){
 const known=rows.filter(x=>x.warm&&!x.extra),other=known.filter(x=>!laneStudy(x));
 function report(k,xs){
  const n=f=>xs.filter(f).length;
  const metrics=['base','inside','special','oneCond','oneNear','rankCond'].map(m=>{
   const h=xs.filter(x=>x[m]);
   return [h.length,h.reduce((s,x)=>s+x.payout,0),Math.max(0,...h.map(x=>x.payout)),h.filter(x=>x.payout>=3000).length];
  });
  const wins=[3,5].map(r=>[n(x=>x.order[r-1]===1),n(x=>x.order[r-1]===1&&x.actual[0]===1),n(x=>x.order[r-1]!==1&&x.actual[0]===x.order[r-1])]);
  emit('HEAD',[k,xs.length,n(x=>x.actual[0]===1),wins,metrics,
   [1,2].map(j=>lanes.map(b=>n(x=>x.actual[0]===1&&x.actual[j]===b))),
   n(x=>x.actual[0]===1&&Math.abs(x.actual[1]-x.actual[2])===1)]);
 }
 report('all',known);
 report('other',other);
 for(const r of [3,5])report('other'+r,other.filter(x=>x.order[r-1]===1));
 for(const k of ['original','45']){
  const set=known.filter(x=>laneStudy(x)===k);
  report(k,set);
  report(k+'early',set.filter(x=>x.date<'20261212'));
  report(k+'late',set.filter(x=>x.date>='20261212'));
  report(k+'extra',rows.filter(x=>x.warm&&x.extra&&laneStudy(x)===k));
  report(k+'focus',set.filter(x=>{
   const f=laneFields(x);
   return k==='original'?f.points==='close':f.points==='apart'&&f.st==='apart';
  }));
  if(k==='original')for(const g of ['25','46'])report(g,set.filter(x=>x.group===g));
 }
}
function layoutTen(order,G,L,g,l,variantLists){
 const scored=[];
 function visit(pre,mass){
  if(pre.length===3){scored.push([pre.join(''),mass]);return;}
  const j=pre.length,rest=lanes.filter(t=>!pre.includes(t));
  const rating=t=>order.indexOf(t)+1;
  function dist(key,field,convert){
   const k=key+pre.map(convert).join('');
   const norm=a=>{const s=a.reduce((v,x)=>v+x,0);return a.map(x=>x/s);};
   const mix=(counts,prior,n)=>norm(rest.map((t,i)=>(counts?.[convert(t)]||0)+n*prior[i]));
   const base=norm(rest.map(t=>G[field][j][convert(t)-1]+1));
   const prior=mix(L[field][j],base,100);
   if(!j)return prior;
   const cond=mix(g.get(k),base,80);
   return mix(l.get(k),prior.map((p,i)=>(p+cond[i])/2),50);
  }
  const b=dist('b','boat',x=>x),r=dist('r','rank',rating);
  const w=b.map((v,i)=>Math.sqrt(v*r[i])),s=w.reduce((v,x)=>v+x,0);
  rest.forEach((t,i)=>visit([...pre,t],mass*w[i]/s));
 }
 visit([],1);
 assert.equal(scored.length,120);
 assert.ok(Math.abs(scored.reduce((s,x)=>s+x[1],0)-1)<1e-9);
 if(variantLists)Object.assign(variantLists,headLists(scored,order));
 const ids=scored.sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(x=>x[0]);
 assert.equal(new Set(ids).size,10);
 return ids;
}
function layoutReport(results){
 const warm=results.filter(x=>x.warm);
 function stats(rs){
  const high=rs.filter(x=>x.payout>=3000).length;
  return [rs.length,high,...['base','special'].map(k=>{
   const hits=rs.filter(x=>x[k]);
   return [hits.length,hits.filter(x=>x.payout>=3000).length,hits.reduce((s,x)=>s+x.payout,0)];
  }),rs.filter(x=>x.special&&!x.base).length,rs.filter(x=>x.base&&!x.special).length];
 }
 for(const group of [...new Set(warm.map(x=>x.group))].sort()){
  const rs=warm.filter(x=>x.group===group),f=finishStats(rs);
  emit('LAYOUT',[group,stats(rs),f.rank,f.boat,f.adjacent,f.bothTop,stats(rs.filter(x=>x.date>='20261212'))]);
 }
 emit('LAYOUT_TOTAL',[stats(warm),stats(warm.filter(x=>x.date<'20261212')),stats(warm.filter(x=>x.date>='20261212'))]);
}


function outsiderTen(order,G,L){
 const rank=t=>order.indexOf(t)+1;
 const scored=triples.map(t=>{
  const [a,b,c]=t,head=[3,4].includes(rank(a)),second=rank(b)<=2;
  const near=Math.abs(a-c)===1||Math.abs(b-c)===1;
  const weight=t.reduce((s,v,j)=>{
   function p(k,i){return (L[k][j][i-1]+100*(G[k][j][i-1]+1)/(G.n+6))/(L.n+100);}
   return s*Math.sqrt(p('boat',v)*p('rank',rank(v)));
  },1);
  return {id:t.join(''),head,second,near,weight};
 });
 function top(pool,score){
  const ids=pool.slice().sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id)).slice(0,10).map(t=>t.id);
  assert.equal(new Set(ids).size,10);
  return ids;
 }
 const narrow=scored.filter(t=>t.head&&t.second);
 assert.equal(narrow.length,16);
 const adj=t=>t.weight*(t.near?1.5:1);
 const soft=t=>t.weight*(t.head?2:1)*(t.second?2:1);
 const heads=scored.filter(t=>t.head||t.id[0]==='1');
 const inner=heads.filter(t=>t.second||order.slice(0,2).includes(Number(t.id[1])+1));
 return {addOne:top(heads.filter(t=>t.second),t=>t.weight),inside:top(inner,t=>t.weight),
  headOnly:top(scored.filter(t=>t.head),adj),plain:top(narrow,t=>t.weight),
  adjacent:top(narrow,adj),soft:top(scored,soft),softAdj:top(scored,t=>soft(t)*(t.near?1.5:1))};
}
// Each row: n, high, one wins, one wins high, then per method
// [hits, payout, high hits, one-high hits, one-high payout, largest hit].
// Fixed 25/46 drilldown. Only pre-race fields define strata.
// Totals: races, high payouts, inside hits / yen / high hits / max,
// base hits / yen, addOne hits / yen, late races / hits / yen.
function drill(rows){
 const pool=rows.filter(x=>x.warm&&['25','46'].includes(x.group));
 const high=x=>x.payout>=3000;
 const pay=xs=>xs.reduce((s,x)=>s+x.payout,0);
 const stats=xs=>{
  const h=xs.filter(x=>x.inside),b=xs.filter(x=>x.base),a=xs.filter(x=>x.addOne);
  const late=xs.filter(x=>x.date>='20261212'),l=late.filter(x=>x.inside);
  return [xs.length,xs.filter(high).length,h.length,pay(h),h.filter(high).length,
   Math.max(0,...h.map(x=>x.payout)),b.length,pay(b),a.length,pay(a),late.length,l.length,pay(l)];
 };
 const win=x=>x.win==null?'NA':x.win<5?'low':x.win<6?'mid':'high';
 const st=x=>x.st==null?'NA':x.st<=.15?'fast':x.st<=.18?'mid':'slow';
 for(const g of ['both','25','46']){
  const xs=pool.filter(x=>g==='both'||x.group===g);
  emit('DETAIL',[g,'total',stats(xs)]);
  const fields={first:x=>x.order[0]<x.order[1]?'inner':'outer',
   oneRank:x=>x.order.indexOf(1)+1,win,st};
  if(g==='both')fields.venue=x=>Number(x.venue);
  else fields.middle=x=>x.order.slice(2,4).sort().join('');
  for(const [key,f] of Object.entries(fields)){
   for(const k of new Set(xs.map(f)))emit('DETAIL',[g,key,k,stats(xs.filter(x=>f(x)===k))]);
  }
  // Outcome diagnostics only. Inner neighbors are the two boats one lane inside the leaders.
  for(const [label,set] of [['all',xs],['high',xs.filter(high)],['hitHigh',xs.filter(x=>high(x)&&x.inside)]]){
   const near=(x,v)=>x.order.slice(0,2).includes(v+1);
   const n=f=>set.filter(f).length;
   emit('NEAR',[g,label,set.length,n(x=>x.actual.some(v=>near(x,v))),
    ...[0,1,2].map(i=>n(x=>near(x,x.actual[i]))),
    n(x=>x.actual[0]===1),n(x=>x.actual[0]===1&&near(x,x.actual[1])),
    ...[0,1,2].map(i=>lanes.map(v=>n(x=>x.actual[i]===v)))]);
  }
 }
}
function insideReport(rows){
 const warm=rows.filter(x=>x.warm);
 const focus=warm.filter(x=>['25','26','36','45','56'].includes(x.group));
 const high=x=>x.payout>=3000,one=x=>x.actual[0]===1;
 const sum=xs=>xs.reduce((s,x)=>s+x.payout,0);
 function show(tag,rs){
  const oh=rs.filter(x=>one(x)&&high(x));
  emit('INNER',[tag,rs.length,rs.filter(high).length,rs.filter(one).length,oh.length,
   ...['base','plain','addOne','inside'].map(k=>{
    const h=rs.filter(x=>x[k]),o=oh.filter(x=>x[k]);
    return [h.length,sum(h),h.filter(high).length,o.length,sum(o),Math.max(0,...h.map(x=>x.payout))];
   })]);
 }
 for(const [label,xs] of [['all',warm],['focus',focus],...Array.from(new Set(warm.map(x=>x.group))).sort().map(g=>[g,warm.filter(x=>x.group===g)])]){
  show(label,xs);
  show(label+'Late',xs.filter(x=>x.date>='20261212'));
 }
}
function outsiderReport(rows){
 const groups=['25','26','36','45','56'];
 const eligible=rows.filter(x=>x.warm);
 const focus=eligible.filter(x=>groups.includes(x.group));
 function show(tag,rs){
  const count=fn=>rs.filter(fn).length;
  const result=['base','headOnly','plain','adjacent','soft','softAdj'].map(k=>{
   const hits=rs.filter(x=>x[k]);
   return [hits.length,hits.filter(x=>x.payout>=3000).length,hits.reduce((s,x)=>s+x.payout,0),Math.max(0,...hits.map(x=>x.payout))];
  });
  const first=x=>x.order.slice(2,4).includes(x.actual[0]);
  const second=x=>x.order.slice(0,2).includes(x.actual[1]);
  emit('OUTSIDE',[tag,rs.length,count(x=>x.payout>=3000),count(first),count(second),count(x=>first(x)&&second(x)),result,count(x=>x.adjacent&&!x.plain),count(x=>x.plain&&!x.adjacent)]);
 }
 show('all',eligible);
 show('focus',focus);
 for(const k of groups)show(k,focus.filter(x=>x.group===k));
 for(const [tag,a] of [['early',focus.filter(x=>x.date<'20261212')],['late',focus.filter(x=>x.date>='20261212')]])show(tag,a);
}

function allPairs(rows){
 const train=[],out=[];
 for(const date of [...new Set(rows.map(x=>x.date))].sort()){
  const today=rows.filter(x=>x.date===date);
  const global=finishStats(train),local=new Map(),g=transitions(train),maps=new Map();
  for(const x of today){
   const {group,order,actual}=x;
   if(!local.has(group))local.set(group,finishStats(train.filter(t=>t.group===group)));
   const bets=tens(order,global,local.get(group));
   if(!maps.has(group))maps.set(group,transitions(train.filter(t=>t.group===group)));
   const lists={};
   const special=layoutTen(order,global,local.get(group),g,maps.get(group),lists).includes(actual.join(''));
   const variants=Object.fromEntries(Object.entries(lists).map(([k,v])=>[k,v.includes(actual.join(''))]));
   const both=order.slice(0,2).every(b=>actual.includes(b));
   const firstTwo=order.slice(0,2).every(b=>actual.slice(0,2).includes(b));
   const hits=['common','pair','position'].map(k=>Number(bets[k].includes(actual.join(''))));
   const flags=Object.fromEntries(Object.entries(outsiderTen(order,global,local.get(group))).map(([k,v])=>[k,v.includes(actual.join(''))]));
   out.push({...x,...variants,...flags,base:!!hits[0],special,date,group,warm:train.length>0,counts:[1,+both,+firstTwo,...hits,...hits.map(h=>h*x.payout)]});
  }
  train.push(...today);
 }
 return out;
}
function pairSummary(tag,rows){
 const sum=a=>a.reduce((s,x)=>s.map((v,j)=>v+x.counts[j]),Array(9).fill(0));
 const groups=lanes.flatMap(a=>lanes.filter(b=>b>a).map(b=>String(a)+b));
 const data=groups.map(g=>[g,...sum(rows.filter(x=>x.group===g))]);
 assert.equal(data.reduce((n,r)=>n+r[1],0),rows.length);
 emit('ALL15',[tag,sum(rows),data]);
}
// Compare ten tickets with boat 1 fixed. Use only earlier dates for venue rates.
// Neighbor ability uses national win rate relative to the field, excluding boat 1 from the bonus.
function fixedLists(x,G,L,V){
 const rank=v=>x.order.indexOf(v)+1;
 const scores=triples.filter(t=>t[0]===1).map(t=>{
  let w=1,venue=1,ability=1;
  for(const j of [1,2]){
   const v=t[j];
   function p(k,i){return (L[k][j][i-1]+100*(G[k][j][i-1]+1)/(G.n+6))/(L.n+100);}
   const b=p('boat',v);
   w*=Math.sqrt(b*p('rank',rank(v)));
   venue*=Math.sqrt((V.boat[j][v-1]+50*b)/((V.n+50)*b));
   if(x.wins&&x.order.slice(0,2).includes(v+1))
    ability*=Math.exp(.15*(x.wins[v-1]-x.wins.reduce((a,b)=>a+b,0)/6));
  }
  return {id:t.join(''),fixed:w,ability:w*ability,venueFix:w*venue,combined:w*ability*venue};
 });
 return Object.fromEntries(['fixed','ability','venueFix','combined'].map(k=>{
  const ids=scores.slice().sort((a,b)=>b[k]-a[k]||a.id.localeCompare(b.id)).slice(0,10).map(t=>t.id);
  assert.equal(new Set(ids).size,10);
  return [k,ids];
 }));
}
function fixedReport(results){
 const pool=results.filter(x=>x.warm&&(x.group==='25'||x.group==='46'));
 for(const x of pool){
  const train=results.filter(r=>r.date<x.date&&!r.extra);
  const picks=fixedLists(x,finishStats(train),finishStats(train.filter(r=>r.group===x.group)),finishStats(train.filter(r=>r.venue===x.venue)));
  for(const [k,ids] of Object.entries(picks))x[k]=ids.includes(x.actual.join(''));
 }
 const selected=x=>x.order.indexOf(1)===(x.group==='25'?4:2);
 const xs=pool.filter(x=>!x.extra&&selected(x));
 function report(label,rs){
  const metrics=['base','inside','fixed','ability','venueFix','combined'].map(k=>{
   const h=rs.filter(x=>x[k]);
   return [h.length,h.reduce((s,x)=>s+x.payout,0),h.filter(x=>x.payout>=3000).length,Math.max(0,...h.map(x=>x.payout))];
  });
  emit('FIX',[label,rs.length,rs.filter(x=>x.actual[0]===1).length,rs.filter(x=>x.payout>=3000).length,...metrics]);
 }
 report('total',xs);
 report('other',pool.filter(x=>!x.extra&&!selected(x)));
 report('extra',pool.filter(x=>x.extra&&selected(x)));
 emit('COVER',[results.filter(x=>x.extra).length,pool.filter(x=>x.extra).length,xs.filter(x=>!x.wins||x.st==null).length]);
 for(const g of ['25','46'])report(g,xs.filter(x=>x.group===g));
 for(const late of [false,true])report(late?'late':'early',xs.filter(x=>(x.date>='20261212')===late));
 for(const fast of [false,true])for(const strong of [false,true])
  report([fast,strong],xs.filter(x=>x.st!=null&&x.win!=null&&(x.st<=.15)===fast&&(x.win>=5)===strong));
 for(const pair of new Set(xs.map(x=>x.group+'-'+x.order.slice(2,4).sort().join(''))))
  report(pair,xs.filter(x=>x.group+'-'+x.order.slice(2,4).sort().join('')===pair));
}
// Descriptive strata only. Check entry metadata coverage without using results as predictors.
function shape(x){
 if(!['25','46'].includes(x.group)||x.order.indexOf(1)!==(x.group==='25'?4:2))return false;
 return x.order.slice(2,4).sort().join('')===(x.group==='25'?'34':'12');
}
// Relative positions of ranks 1..4 in lane order. Aggregate only, no race identifiers.
// Cell: n, inside hits, yen, high hits, max, base hits, base yen, high races.
function relativeOrder(x){
 return x.order.slice(0,4).sort((a,b)=>a-b).map(v=>x.order.indexOf(v)+1).join('');
}
function directionReport(rows){
 const warm=rows.filter(x=>x.warm);
 const bins=new Map();
 for(const x of warm){
  const key=[x.extra?'new':shape(x)?'prior':'rest',x.group,relativeOrder(x),x.date>='20261212'?1:0].join('/');
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(x);
 }
 const records=[];
 for(const [key,xs] of bins){
  const h=xs.filter(x=>x.inside),b=xs.filter(x=>x.base);
  const sum=a=>a.reduce((s,x)=>s+x.payout,0);
  const high=a=>a.filter(x=>x.payout>=3000).length;
  records.push([key,xs.length,h.length,sum(h),high(h),Math.max(0,...h.map(x=>x.payout)),b.length,sum(b),high(xs)]);
 }
 assert.equal(records.reduce((s,r)=>s+r[1],0),warm.length);
 for(let i=0;i<records.length;i+=12)emit('DIR',records.slice(i,i+12));
}
// Freeze the two original shapes and the 4-5 extension. No result features.
function laneStudy(x){
 const dir=relativeOrder(x);
 if(x.group==='45'&&dir==='3412')return '45';
 if(shape(x)&&((x.group==='25'&&dir==='1342')||(x.group==='46'&&dir==='3412')))return 'original';
 return null;
}
function laneFields(x){
 const a=x.order[2]-1,b=x.order[3]-1;
 const delta=(v,i,j)=>Number.isFinite(v?.[i])&&Number.isFinite(v?.[j])?Math.round(v[i]*100)-Math.round(v[j]*100):null;
 const band=(d,n)=>d===null?'NA':Math.abs(d)<n?'close':'apart';
 const edge=delta(x.sts,3,2);
 return {pair:x.group,inner:x.order.slice(2,4).join(''),
  points:band(delta(x.points,a,b),500),win:band(delta(x.wins,a,b),100),
  st:band(delta(x.sts,a,b),2),fourST:edge===null?'NA':edge<=-2?'fast':edge>=2?'slow':'close',
  sdKey:x.preSD?'present':'absent'};
}
// Cross the previously fixed thresholds. Actual ranks are outcomes only.
function crossStats(xs){
 const ranks=xs.map(x=>x.actual.map(b=>x.order.indexOf(b)+1));
 const positions=[0,1,2].map(j=>lanes.map(k=>ranks.filter(r=>r[j]===k).length));
 for(const counts of positions)assert.equal(counts.reduce((a,b)=>a+b,0),xs.length);
 const metrics=k=>{
  const hits=xs.filter(x=>x[k]);
  return [hits.length,hits.reduce((s,x)=>s+x.payout,0),Math.max(0,...hits.map(x=>x.payout)),hits.filter(x=>x.payout>=3000).length];
 };
 return [xs.length,metrics('inside'),metrics('base'),positions,
  ranks.filter(r=>r.includes(1)&&r.includes(2)).length,
  ranks.filter(r=>r.some(k=>k>=5)).length,xs.filter(x=>x.payout>=3000).length];
}
function crossReport(rows){
 const bins=new Map();
 function put(key,x){
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(x);
 }
 for(const x of rows.filter(t=>t.warm)){
  const main=laneStudy(x),dir=relativeOrder(x);
  if(!main&&!['1342','3412'].includes(dir))continue;
  const group=main||'other'+dir;
  const {points,st}=laneFields(x);
  const tag=(x.extra?'extra/':'known/')+group+'/';
  put(tag+'all',x);
  put(tag+points,x);
  put(tag+points+'/'+st,x);
  if(main)put(tag+points+'/pair'+x.group,x);
 }
 for(const [key,xs] of bins){
  const early=xs.filter(x=>x.date<'20261212');
  emit('CROSS',[key,...crossStats(xs),early.length,early.filter(x=>x.inside).length,early.filter(x=>x.base).length]);
 }
}
function laneReport(rows){
 for(const group of ['original','45']){
  const pool=rows.filter(x=>x.warm&&laneStudy(x)===group);
  const stats=xs=>[xs.length,...['inside','base'].flatMap(k=>{
   const h=xs.filter(x=>x[k]);
   return [h.length,h.reduce((s,x)=>s+x.payout,0),Math.max(0,...h.map(x=>x.payout)),h.filter(x=>x.payout>=3000).length];
  })];
  const report=(field,key,xs)=>emit('LANE',[group,field,key,stats(xs),stats(xs.filter(x=>x.date>='20261212'))]);
  const set=pool.filter(x=>!x.extra);
  report('all','known',set);
  report('all','extra',pool.filter(x=>x.extra));
  if(!set.length)continue;
  for(const field of Object.keys(laneFields(set[0]))){
   const value=x=>laneFields(x)[field];
   for(const key of new Set(set.map(value)))report(field,key,set.filter(x=>value(x)===key));
  }
 }
}
function detail37(rows){
 const pool=rows.filter(x=>x.warm&&shape(x));
 const set=pool.filter(x=>!x.extra);
 const count=xs=>{
  const h=xs.filter(x=>x.inside);
  return [xs.length,h.length,h.reduce((s,x)=>s+x.payout,0),h.filter(x=>x.payout>=3000).length,
   Math.max(0,...h.map(x=>x.payout)),xs.filter(x=>x.base).length,
   xs.filter(x=>x.base).reduce((s,x)=>s+x.payout,0)];
 };
 const report=(key,xs)=>emit('SHAPE',[key,count(xs),count(xs.filter(x=>x.date>='20261212'))]);
 report('all',set);
 report('extra',pool.filter(x=>x.extra));
 report('outside86',rows.filter(x=>x.warm&&!x.extra&&['25','46'].includes(x.group)&&
  x.order.slice(2,4).sort().join('')===(x.group==='25'?'34':'12')&&!shape(x)));
 emit('FIELDS',[rows.filter(x=>x.extra).length,...['morningEntry','resultEntry','sd'].map(k=>set.filter(x=>x[k]).length)]);
 const avg=(a)=>a.reduce((s,b)=>s+b,0)/a.length;
 const st=x=>x.sts?.every(v=>v!=null)?Math.round(100*(avg(x.sts.slice(0,3))-avg(x.sts.slice(3)))):null;
 const gap=(x,b)=>x.points[b-1]-x.points[b-2];
 const fields={
  order:x=>x.order.join(''),
  leader:x=>x.order[0],
  gap:x=>gap(x,x.order[0])>=5?'5+':'<5',
  fourGap:x=>gap(x,4)>=5?'5+':gap(x,4)<=-5?'-5':'close',
  outerST:x=>st(x)==null?'NA':st(x)>0?'faster':st(x)<0?'slower':'even',
  fourWin:x=>x.wins==null?'NA':x.wins[3]>=6?'6+':'<6',
  local:x=>x.local==null?'NA':x.local>=x.win?'higher':'lower',
  prior29:x=>x.st!=null&&x.st>.15&&x.win>=5,
 };
 for(const g of ['both','25','46']){
  const xs=set.filter(x=>g==='both'||x.group===g);
  report(g,xs);
  for(const [k,f] of Object.entries(fields)){
   if(g!=='both'&&k==='order')continue;
   for(const v of new Set(xs.map(f)))report([g,k,v],xs.filter(x=>f(x)===v));
  }
 }
}
// Compare screening only. Keep the historical walk-forward and the actual saved ten separate.
function filters(x){
 const g=x.group,o=x.order,n=o.indexOf(1)+1;
 const drill=(g==='25'&&n===5)||(g==='46'&&n===3);
 const lane=laneStudy(x),f=laneFields(x);
 const four=x.screened;
 const outside=o[0]>=3&&o[1]>=3&&o[0]<o[1]&&o[2]<o[3];
 const strict=lane==='original',extended=lane==='45'&&f.points==='apart'&&f.st==='apart';
 return {
  all:true,outerOr45:outside||g==="45",outerOnly:outside&&g!=="45",overlap45:outside&&g==="45",other45:!outside&&g==="45",['pair'+g]:true,weak:x.weak,four,['four'+g]:four,
  tight:four&&x.tight,noInner:four&&x.noInner,
  five:['25','26','36','45','56'].includes(g),
  both:['25','46'].includes(g),drill,winST:drill&&x.win>=5&&x.st>.15,
  shape:shape(x),strict,A:strict&&g==='25',B:strict&&g==='46',
  closePoints:strict&&f.points==='close',closeST:strict&&f.st==='close',
  dir45:lane==='45',extended,outside,union:strict||extended,
  single:x.single,combined:x.combined,old:x.single||x.combined
 };
}
// Fixed before settlement. Do not fill empty groups or count the same race twice.
function returnSelection(x){
 const {closePoints,closeST,winST,extended,strict}=filters(x);
 const core=closePoints||closeST;
 return {closePoints,closeST,overlap:closePoints&&closeST,core,
  otherStrict:strict&&!core,winST,extension:extended,
  single:closePoints,combined:closeST&&!closePoints,
  extraWin:winST&&!core,wide:core||winST||extended,strict};
}
function returnReport(scored){
 const discovery=scored.filter(x=>x.date<='20261218');
 for(const [period,rows] of Object.entries({
  all:discovery,early:discovery.filter(x=>x.date<'20261212'),
  late:discovery.filter(x=>x.date>='20261212'),
  nonMain:discovery.filter(x=>x.eligible),
  forward:scored.filter(x=>x.date>'20261218'&&x.eligible)
 })){
  const bins=new Map();
  for(const x of rows){
   if(!x.warm)continue;
   const flags=returnSelection(x);
   assert.equal(+flags.single + +flags.combined,+flags.core);
   for(const [key,on] of Object.entries(flags)){
    if(!bins.has(key))bins.set(key,[]);
    if(on)bins.get(key).push(x);
   }
  }
  for(const [k,a] of bins){
   const paid=a.filter(x=>x.payout>0);
   const hits=paid.filter(x=>x.inside),yen=hits.reduce((n,x)=>n+x.payout,0);
   const days=new Set(paid.map(x=>x.date));
   const profit=[...days].map(d=>paid.filter(x=>x.date===d).reduce((n,x)=>n+(x.inside?x.payout:0)-1000,0));
   emit('RETURN',[period,k,paid.length,hits.length,yen,Math.max(0,...hits.map(x=>x.payout)),days.size,profit.filter(n=>n>0).length,a.length-paid.length]);
  }
 }
}
// Marginal 24. Fit one pre-race split on the earlier days only.
function marginalFields(x){
 const f=filters(x),g=laneFields(x),o=x.order;
 if(!f.drill||f.shape||(g.points!=='close'&&g.st!=='close'))return null;
 const top=o.slice(0,2),mid=o.slice(2,4);
 const compare=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?(a>b?'above':'notAbove'):'NA';
 const m=x.motors,w=x.wins;
 const mean=(v,b)=>v&&b.every(i=>Number.isFinite(v[i-1]))?b.reduce((s,i)=>s+v[i-1],0)/b.length:null;
 return {pair:x.group,points:g.points,st:g.st,both:g.points==='close'&&g.st==='close',
  topInner:o[0]<o[1],midInner:o[2]<o[3],fourTop4:o.indexOf(4)<4,
  neighbor:mid.some(i=>top.includes(i+1)),fourST:g.fourST,
  oneWin:Number.isFinite(x.win)?x.win>=5:'NA',oneST:Number.isFinite(x.st)?x.st>.15:'NA',
  motorMid:compare(mean(m,mid),mean(m,top)),motorFour:compare(m?.[3],m?.[2]),
  winMid:compare(mean(w,mid),mean(w,top)),winFour:compare(w?.[3],w?.[2]),
  fourBoth:[m?.[3],m?.[2],w?.[3],w?.[2]].every(Number.isFinite)?m[3]>m[2]&&w[3]>w[2]:'NA'};
}
function marginalAudit(rows){
 const pool=rows.filter(x=>x.warm&&x.payout>0).map(x=>({...x,fields:marginalFields(x)})).filter(x=>x.fields);
 const hist=pool.filter(x=>x.date<='20261218');
 const early=hist.filter(x=>x.date<'20261212'),late=hist.filter(x=>x.date>='20261212');
 const stats=a=>{
  const hits=a.filter(x=>x.inside),pay=hits.reduce((n,x)=>n+x.payout,0);
  return [a.length,hits.length,pay,Math.max(0,...hits.map(x=>x.payout)),new Set(a.map(x=>x.venue)).size,new Set(a.map(x=>x.date)).size];
 };
 const bins=a=>[...new Set(a.flatMap(x=>Object.entries(x.fields).map(([k,v])=>k+'='+v)))].sort();
 const select=(a,name)=>a.filter(x=>Object.entries(x.fields).some(([k,v])=>k+'='+v===name));
 const candidates=bins(early).filter(k=>!k.endsWith('=NA')).map(k=>{
  const [n,h,y,m,v]=stats(select(early,k));
  return {k,n,v,rate:(y-m)/n};
 }).filter(t=>t.n>=5&&t.n<early.length&&t.v>=2).sort((a,b)=>b.rate-a.rate||b.n-a.n||a.k.localeCompare(b.k));
 const best=candidates[0]?.k;
 emit('R24_PICK',[best,candidates.length,stats(early),stats(late),hist.filter(x=>x.preSD).length,hist.filter(x=>x.morningEntry).length]);
 const slices=[early,late,hist.filter(x=>x.eligible),pool.filter(x=>x.date>'20261218'&&x.eligible)];
 for(const k of bins(hist))emit('R24',[k,...slices.map(a=>stats(select(a,k)))]);
 for(const v of new Set(hist.map(x=>x.venue)))emit('R24_VENUE',[v,...[early,late].map(a=>stats(a.filter(x=>x.venue===v)))]);
 if(best)for(const [k,a] of [['best',select(hist,best)],['all',hist]]){
  const omit=key=>Math.min(...[...new Set(a.map(x=>x[key]))].map(v=>{
   const [n,h,y]=stats(a.filter(x=>x[key]!==v));
   return n?Math.round(y/n):0;
  }));
  emit('R24_RISK',[k,stats(a),omit('venue'),omit('date')]);
 }
}
// Pair discovery used Dec 16-18. Only later dates can be prospective.
function pairCuts(x){
 const [a,b,c,d]=x.order;
 const motor=[a,b,c,d].map(i=>x.motors?.[i-1]);
 const band=(v,yes,no)=>v===null?'missing':v?yes:no;
 const m=band(motor.every(t=>Number.isFinite(t)&&t>0)?
  Math.round(motor[2]*100)+Math.round(motor[3]*100)>Math.round(motor[0]*100)+Math.round(motor[1]*100):null,'mid','topOrEqual');
 const w=band(Number.isFinite(x.win)?x.win>=5:null,'high','low');
 const s=laneFields(x).st;
 const p=c<d?'inner':'outer';
 return {order:p,motor:m,st:s,win:w};
}
function pairAudit(scored){
 const saved=scored.filter(x=>x.eligible&&x.warm&&x.payout>0&&['24','45'].includes(x.group));
 const stats=a=>{
  const hits=a.filter(x=>x.frozen),pay=hits.reduce((n,x)=>n+x.payout,0);
  return [a.length,hits.length,pay,Math.max(0,...hits.map(x=>x.payout)),new Set(a.map(x=>x.venue)).size];
 };
 for(const pair of ['24','45']){
  const pool=saved.filter(x=>x.group===pair);
  const keys=['order','motor','st','win'];
  const bins=new Map([['all',[]]]);
  for(const x of pool){
   assert.equal(typeof x.frozen,'boolean');
   const fields=pairCuts(x);
   bins.get('all').push(x);
   for(const [i,k] of keys.entries()){
    for(const j of [null,...keys.slice(i+1)]){
     if(j&&(fields[k]==='missing'||fields[j]==='missing'||fields.st==='NA'&&[k,j].includes('st')))continue;
     const label=k+'='+fields[k]+(j?'&'+j+'='+fields[j]:'');
     if(!bins.has(label))bins.set(label,[]);
     bins.get(label).push(x);
    }
   }
  }
  for(const [label,a] of bins){
   const past=a.filter(x=>x.date<='20261218');
   if(label.includes('&')&&past.length<5)continue;
   emit('PAIR_CUT',[pair,label,stats(past),...['20261216','20261217','20261218'].map(d=>stats(past.filter(x=>x.date===d))),stats(a.filter(x=>x.date>'20261218'))]);
  }
 }
}
// Apply the same 45 rules to every pair, including small samples.
// Exclusive buckets keep the individual and combined slots disjoint.
function pairMasks(x){
 const f=pairCuts(x),i=f.order==='inner',m=f.motor==='mid';
 return [true,i,m,i&&m,i||m,i!==m];
}
function allPairAudit(scored){
 const saved=scored.filter(x=>x.eligible&&x.warm&&x.payout>0);
 const stats=a=>{
  const hits=a.filter(x=>x.frozen),yen=hits.reduce((n,x)=>n+x.payout,0);
  return [a.length,hits.length,yen,Math.max(0,...hits.map(x=>x.payout))];
 };
 for(const [period,pool] of [['hist',saved.filter(x=>x.date<='20261218')],['future',saved.filter(x=>x.date>'20261218')]]){
  if(!pool.length)continue;
  const groups=lanes.flatMap(a=>lanes.filter(b=>a<b).map(b=>''+a+b));
  assert.ok(pool.every(x=>groups.includes(x.group)&&typeof x.frozen==='boolean'));
  const days=[...new Set(pool.map(x=>x.date))].sort();
  emit('GRID_KEYS',[period,days,['all','inner','motor','both','either','onlyOne'],stats(pool)]);
  for(const k of [...groups,'other13']){
   const rows=pool.filter(x=>k==='other13'?!['24','45'].includes(x.group):x.group===k);
   const bins=pairMasks({order:lanes}).map(()=>[]);
   for(const x of rows)pairMasks(x).forEach((yes,j)=>{if(yes)bins[j].push(x);});
   const results=bins.map(a=>[...stats(a),new Set(a.map(x=>x.venue)).size,
    ...days.map(day=>stats(a.filter(x=>x.date===day)).slice(0,3))]);
   for(let j=0;j<3;j++)assert.equal(results[4][j],results[3][j]+results[5][j]);
   emit('GRID',[period,k,...results]);
  }
 }
}
function replacementReport(scored){
 allPairAudit(scored);
 pairAudit(scored);
 marginalAudit(scored);
 // Exploratory only: these two fields were identified after viewing both periods.
 const extra=scored.filter(x=>x.warm&&x.payout>0&&marginalFields(x));
 for(const [label,test] of Object.entries({early:x=>x.date<'20261212',late:x=>x.date>='20261212'&&x.date<='20261218',all:x=>x.date<='20261218',nonMain:x=>x.eligible&&x.date<='20261218',forward:x=>x.eligible&&x.date>'20261218'})){
  const rows=extra.filter(test),bins=new Map();
  for(const x of rows){
   const f=marginalFields(x),m=f.motorMid==='above',s=f.oneST===true,known=f.motorMid!=='NA'&&f.oneST!=='NA';
   const keys=[known?(m?(s?'both':'motorOnly'):(s?'stOnly':'neither')):'missing'];
   if(m||s)keys.push('either');
   if(m&&s&&f.points==='close')keys.push('three');
   if(m)keys.push('motor');
   if(s)keys.push('st');
   for(const k of keys){
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(x);
   }
  }
  assert.equal(['both','motorOnly','stOnly','neither','missing'].reduce((n,k)=>n+(bins.get(k)?.length||0),0),rows.length);
  for(const [k,a] of bins){
   const h=a.filter(x=>x.inside),v=new Set(a.map(x=>x.venue)),d=new Set(a.map(x=>x.date));
   const pays=h.map(x=>x.payout).sort((a,b)=>b-a);
   emit('JOINT',[label,k,a.length,h.length,pays.reduce((n,y)=>n+y,0),pays[0]||0,pays[1]||0,v.size,d.size]);
  }
 }
 returnReport(scored);
 // Hold the ten fixed. Test the marginal races added by relaxing each rank constraint.
 for(const period of ['early','late','recentNonMain','forward']){
  const bins=new Map();
  for(const x of scored){
   if(!x.warm||!x.payout)continue;
   if(period==='forward'?!(x.date>'20261218'&&x.eligible):x.date>'20261218'||(period==='recentNonMain'?!x.eligible:period!==(x.date<'20261212'?'early':'late')))continue;
   const f=filters(x),g=laneFields(x);
   if(!f.drill||!(g.points==='close'||g.st==='close'))continue;
   const o=x.order;
   const key=f.strict?'core':!f.shape?'otherShape':o[0]>o[1]?(o[2]>o[3]?'bothReverse':'topReverse'):'middleReverse';
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(x);
  }
  for(const [k,a] of bins){
   const h=a.filter(x=>x.inside);
   emit('MARGINAL',[period,k,a.length,h.length,h.reduce((n,x)=>n+x.payout,0),Math.max(0,...h.map(x=>x.payout))]);
  }
 }
 // Lock the discovery cutoff. Subsequent manual runs report new dates separately.
 for(const label of ['replay','replayPool','verified18','forward']){
  const bins=new Map();
  for(const x of scored){
   if(!x.payout||!x.warm)continue;
   if(label==='forward'?!(x.date>'20261218'&&x.eligible):
     x.date>'20261218'||!x.replayed||(label==='replayPool'&&!x.eligible)||(label==='verified18'&&!(x.eligible&&x.date==='20261218'&&x.identical)))continue;
   for(const [key,on] of Object.entries(filters(x)))if(on){
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(x);
   }
  }
  for(const [k,a] of bins){
   const hit=a.filter(x=>label==='forward'?x.frozen:x.current);
   emit('CURRENT',[label,k,a.length,a.filter(x=>x.payout>=3000).length,
    hit.length,hit.reduce((s,x)=>s+x.payout,0),Math.max(0,...hit.map(x=>x.payout)),hit.filter(x=>x.payout>=3000).length,
    new Set(a.map(x=>x.date)).size,a.filter(x=>x.integrated).length]);
  }
 }
 scored=scored.filter(x=>x.date<='20261218');
 for(const label of ['through11','12to17','18','saved','all']){
  const bins=new Map();
  for(const x of scored){
   if(!x.warm||!x.payout)continue;
   if(label==='saved'?!x.eligible:label!=='all'&&label!==(x.date<'20261212'?'through11':x.date<'20261218'?'12to17':'18'))continue;
   for(const [key,on] of Object.entries(filters(x)))if(on){
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(x);
   }
  }
  for(const [key,a] of bins){
   const metrics=k=>{
    const h=a.filter(x=>x[k]);
    return [h.length,h.reduce((s,x)=>s+x.payout,0),Math.max(0,...h.map(x=>x.payout)),h.filter(x=>x.payout>=3000).length];
   };
   emit('SWAP',[label,key,a.length,a.filter(x=>x.payout>=3000).length,...(label==='saved'?[metrics('frozen')]:[]),metrics('inside'),metrics('base'),metrics('adjacent'),metrics('special')]);
  }
 }
}
async function comparisonPool(w,records,date,read){
 const pool=new Map();
 if(date<'20261216')return pool;
 const morning=w.axisG2MorningRows(records,date,null);
 const view=await w.axisG2MorningDisplaySelection({get:async k=>JSON.stringify(await read(k))},date,morning,{main:[],upset:[],chaos:[]},[]);
 if(view.g2PayoutTrialStatus!=='verified'){emit('NO_TRIAL',date);return pool;}
 const trial=view.g2PayoutTrial,at=Date.parse(trial.savedAt);
 const pair=trial.mainSource?w.axisPairBatchRead(await read('axis-pair-batch:v1:'+date),records,date,at):null;
 assert.equal(!!pair,!!trial.mainSource);
 const excluded=new Set((pair?pair.rows:view.g2Categories.main).map(id));
 const keys=k=>new Set(trial.groups[k].map(id)),single=keys('single'),combined=keys('combined');
 const valid=new Set(morning.filter(t=>t.extensionVersion==='g2_order_20_v1').map(id));
 for(const r of records){
  const k=id(r);
  if(excluded.has(k)){pool.set(k,{mainExcluded:true});continue;}
  if(!valid.has(k)||!(Date.parse(r.deadlineAt)>at))continue;
  const s=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at);
  if(s)pool.set(k,{eligible:true,single:single.has(k),combined:combined.has(k),tickets:s.orders});
 }
 emit('POOL',[date,[...pool.values()].filter(x=>x.eligible).length,single.size,combined.size]);
 return pool;
}
// Compare only saved pre-deadline tens on the identical verified main races.
function mainMetrics(a,method){
 let hits=0,yen=0,max=0,first=0,second=0,third=0,top=0;
 for(const x of a){
  const o=x[method],v=x.actual;
  assert.equal(o.length,10);assert.equal(new Set(o.map(t=>t.join(''))).size,10);
  const hit=o.some(t=>t.join('')===v.join(''));
  if(hit){hits++;yen+=x.payout;max=Math.max(max,x.payout);}
  if(o.some(t=>t[0]===v[0]))first++;
  if(o.some(t=>t[0]===v[0]&&t[1]===v[1]))second++;
  if(o.some(t=>t.slice().sort().join('')===v.slice().sort().join('')))third++;
  if(o[0][0]===v[0])top++;
 }
 return [a.length,hits,yen,max,first,second,third,top];
}
// The order of the original ten is the only ranking used to trim the tail.
// Construct alternatives before consulting finishes. Keep every list at ten.
function favoriteVariants(role,integrated,legacy){
 const unique=a=>Array.from(new Map(a.map(t=>[t.join(''),t])).values());
 const out={base:role};
 const rev=role.map(([a,b,c])=>[b,a,c]);
 const third=role.map(([a,b,c])=>[c,b,a]);
 const one=role.flatMap(([a,b,c])=>b===1?[[1,a,c]]:c===1?[[1,a,b]]:[]);
 const reversePair=role.map(([a,b,c])=>[a,c,b]);
 const fill=(extra,n)=>unique([...role.slice(0,10-n),...extra.filter(t=>!role.some(x=>x.join('')===t.join(''))),...role]).slice(0,10);
 for(const [key,extra] of Object.entries({rev,third,reversePair,one,integrated,legacy})){
  for(const n of [1,2,3])out[key+n]=fill(extra,n);
 }
 out.balanced=fill([rev[0],third[0]],2);
 out.cover=fill(rev.flatMap((t,i)=>[t,third[i]]),4);
 out.oneFirst=role[0][0]===1?role:fill(one,3);
 for(const list of Object.values(out)){
  assert.equal(unique(list).length,10);assert.equal(list.length,10);
  assert.ok(list.every(t=>t.length===3&&new Set(t).size===3&&t.every(v=>lanes.includes(v))));
 }
 return out;
}
function favoriteReport(a,tag){
 if(!a.length)return;
 const rows=a.map(x=>({...x,variants:favoriteVariants(x.role,x.integrated,x.legacy)}));
 const hit=(x,k)=>x.variants[k].some(t=>t.join('')===x.actual.join(''));
 const count={},miss=[];
 for(const x of rows){
  const enc=x.actual.join(''),same=x.role.filter(t=>t.slice().sort().join('')===x.actual.slice().sort().join(''));
  const pos=x.actual.indexOf(x.role[0][0])+1;
  const type=hit(x,'base')?'hit':!same.length?'absent':'head'+pos;
  count[type]=(count[type]||0)+1;
  if(type==='hit'||type==='absent'||tag!=='18')continue;
  const from=perm=>x.role.findIndex(t=>perm.map(i=>t[i]).join('')===enc)+1;
  miss.push([pos,x.payout,from([1,0,2]),from([2,1,0]),from([0,2,1]),from([1,2,0]),from([2,0,1])]);
 }
 emit('FAV_MISS',[tag,count,miss]);
 for(const k of Object.keys(rows[0].variants)){
  if(tag.startsWith('control')&&k.startsWith('legacy'))continue;
  const won=rows.filter(x=>hit(x,k)),gain=won.filter(x=>!hit(x,'base')),lost=rows.filter(x=>hit(x,'base')&&!hit(x,k));
  const pay=b=>b.reduce((s,x)=>s+x.payout,0);
  const changed=rows.filter(x=>x.variants[k].some(t=>!x.role.some(v=>v.join('')===t.join(''))));
  emit('FAV_SWAP',[tag,k,rows.length,won.length,pay(won),gain.length,pay(gain),lost.length,pay(lost),Math.max(0,...won.map(x=>x.payout)),changed.length]);
 }
}
// Exploratory only. Lock the morning ticket order before scoring any outcome.
function legacyTrial(rows,tag){
 if(!rows.length)return;
 const plans=rows.map(x=>{
  const v=favoriteVariants(x.legacy,x.integrated,x.legacy);
  const lists={base:x.legacy};
  for(const k of ['third1','third2','third3','reversePair1','reversePair2','reversePair3','role']){
   const alt=k==='role'?x.role:v[k];
   for(const gate of ['all','14','15','25','gapLow','gapHigh']){
    const use=gate==='all'||gate===x.pair||(gate==='gapLow'&&x.gap<20)||(gate==='gapHigh'&&x.gap>=20);
    lists[k+'_'+gate]=use?alt:x.legacy;
   }
  }
  return {...x,lists};
 });
 const hit=(x,k)=>x.lists[k].some(t=>t.join('')===x.actual.join(''));
 const sum=a=>a.reduce((s,x)=>s+x.payout,0);
 for(const k of Object.keys(plans[0].lists)){
  const won=plans.filter(x=>hit(x,k)),gain=won.filter(x=>!hit(x,'base'));
  const lost=plans.filter(x=>hit(x,'base')&&!hit(x,k));
  const changed=plans.filter(x=>x.lists[k].some(t=>!x.legacy.some(v=>v.join('')===t.join(''))));
  assert.equal(sum(won),sum(plans.filter(x=>hit(x,'base')))+sum(gain)-sum(lost));
  emit('OLD10',[tag,k,plans.length,won.length,sum(won),Math.max(0,...won.map(x=>x.payout)),gain.length,sum(gain),lost.length,sum(lost),changed.length]);
 }
}
// Freeze each slate before settlement. No backfill of excluded or unverified races.
// Diagnostic splits are assigned before results. No actual ST or final odds.
function morningFlags(x){
 const b=n=>x.p.ranks.find(r=>r.boat===n);
 return {outerFirst:b(5).rank===1,innerST:x.inner,outerST:x.fast,
  clear4:x.lead>=20,third4:x.third===4,third3:x.third===3,
  thirdInside:x.third<=2,oneTop3:b(1).rank<=3,
  gap20:x.p.gap>=20,gap10:x.p.gap>=10,
  oneFast:b(1).avg<=b(2).avg,oneStrong:b(1).win>=6,
  tight34:Math.abs(b(3).score-b(4).score)<10,
  st34:Math.abs(Math.round(b(3).avg*100)-Math.round(b(4).avg*100))<=1};
}
function payoutSplits(date,key,group){
 const rows=group.filter(x=>x.locked&&x.status==='settled'&&x.payout>0);
 const stats=a=>{
  const hit=a.filter(x=>x.locked.some(t=>t.join('')===x.actual.join('')));
  const pay=hit.map(x=>x.payout).sort((a,b)=>b-a);
  return [a.length,hit.length,pay.reduce((s,x)=>s+x,0),pay[0]||0,
   a.filter(x=>x.payout<1000).length,a.filter(x=>x.payout>=3000).length,
   pay.filter(x=>x>=3000).length,pay.filter(x=>x<1000).length];
 };
 if(!rows.length)return;
 const base=stats(rows),out={};
 for(const name of Object.keys(rows[0].flags)){
  const pair=[false,true].map(v=>stats(rows.filter(x=>x.flags[name]===v)));
  for(const i of [0,1,2,4,5,6,7])assert.equal(pair[0][i]+pair[1][i],base[i]);
  out[name]=pair;
 }
 emit('PAIR_BANDS',[date,key,base,out]);
}
// Favorite objective: exact ordered top-three hits only. Verification uses finish order alone.
function favoriteFinish(r,ar,now){
 if(!ar?.records||!ar.exclusions||ar.date!==r.date||!(Date.parse(r.deadlineAt)<=now))return null;
 const f=ar.records[id(r)];
 if(ar.exclusions[id(r)]||!f||f.verified!==true||f.refundStatus!=='none'||f.excluded===true||f.excludedBoats?.length||
   f.date!==r.date||f.venue!==r.venue||f.race!==r.race||f.boats?.some(b=>/転覆|フライング|返還|^F$/.test(String(b.status))))return null;
 const a=f.finishOrder;
 return Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(b=>lanes.includes(b))?a.slice(0,3):null;
}
// Freeze the Dec 14–18 exploratory choice before Dec 19 morning.
function strictFavorite(x){
 return (x.pair==='15'&&x.flags.gap20&&x.third!==3)||
        (x.pair==='25'&&!x.flags.st34&&!x.flags.gap20);
}
// Longest correct ordered prefix in any ticket. Keep ticket generation blind to results.
function favoriteDepth(orders,actual){
 for(let n=3;n>0;n--)if(orders.some(t=>actual.slice(0,n).every((b,i)=>t[i]===b)))return n;
 return 0;
}
function strictDiagnostics(date,rows){
 const depth=[0,0,0,0],byPair={'15':[0,0,0,0],'25':[0,0,0,0]};
 const swaps={},rankHits=Array(10).fill(0);
 let sameThree=0;
 for(const x of rows){
  const n=favoriteDepth(x.fixed,x.actual);
  depth[n]++;byPair[x.pair][n]++;
  if(n===3)rankHits[x.fixed.findIndex(t=>t.join('')===x.actual.join(''))]++;
  else if(x.fixed.some(t=>x.actual.every(b=>t.includes(b))))sameThree++;
  const variants=favoriteVariants(x.fixed,x.role,x.legacy);
  for(const [key,tickets] of Object.entries({role:x.role,legacyAll:x.legacy,...variants})){
   const counts=swaps[key]??=[0,0];
   const hit=favoriteDepth(tickets,x.actual)===3;
   if(hit&&n!==3)counts[0]++;
   if(!hit&&n===3)counts[1]++;
  }
 }
 assert.equal(depth.reduce((a,b)=>a+b,0),rows.length);
 assert.equal(rankHits.reduce((a,b)=>a+b,0),depth[3]);
 emit('STRICT_DETAIL',{date,depth,byPair,sameThree,rankHits,swaps});
}
// Only morning inputs are available when choosing a replacement.
function adjacentReverse(orders,ranks,mode){
 const b=n=>ranks.find(t=>t.boat===n);
 for(const [a,h,c] of orders){
  if(mode==='outer' && !(h===5 && b(5).avg<b(4).avg && b(5).score-b(4).score>=20))continue;
  if(mode==='inner' && !(a<=2 && h<=2 && b(h).avg<b(a).avg))continue;
  if(mode==='rank' && !(b(h).rank<b(a).rank && b(h).avg<b(a).avg))continue;
  if(orders.some(t=>t.join('')===[h,a,c].join('')))continue;
  return [...orders.slice(0,9),[h,a,c]];
 }
 return orders;
}
function frontAudit(date,rows){
 const groups={};
 for(const {fixed,p,actual,flags,pair,third} of rows){
  const key=[+strictFavorite({flags,pair,third}),+flags.outerST,+flags.clear4,+flags.oneFast,+flags.outerFirst,pair].join('');
  const counts=groups[key]??=Array(12).fill(0);
  const n=favoriteDepth(fixed,actual);
  counts[n]++;
  if(n<3 && fixed.some(([a,b])=>b===actual[0]&&a===actual[1]))counts[4]++;
  if(n<3 && fixed.some(([a,b,c])=>b===actual[0]&&a===actual[1]&&c===actual[2]))counts[5]++;
  for(const [i,mode] of ['outer','inner','rank'].entries()){
   const t=adjacentReverse(fixed,p.ranks,mode);
   assert.equal(new Set(t.map(a=>a.join(''))).size,10);
   const hit=favoriteDepth(t,actual)===3;
   if(hit && n<3)counts[6+2*i]++;
   if(!hit && n===3)counts[7+2*i]++;
  }
 }
 emit('FRONT_AUDIT',[date,groups]);
}
// For every omitted reverse, record the source slot and all eligible drop slots.
// A negative outcome index marks an exact reversal, positive marks an original hit.
function reverseSlots(orders){
 const keys=new Set(orders.map(t=>t.join('')));
 return orders.map(([a,b,c])=>keys.has([b,a,c].join(''))?null:[b,a,c]);
}
function audit25(date,rows){
 const bins={};
 for(const x of rows){
  const b=n=>x.p.ranks.find(t=>t.boat===n);
  const mask=[!x.flags.gap20,x.flags.oneFast,x.flags.outerFirst,x.flags.oneTop3,
   b(3).avg<b(4).avg,b(5).avg<b(2).avg,b(1).score>b(3).score].map(Number).join('');
  const swaps=reverseSlots(x.fixed);
  const match=t=>t?.join('')===x.actual.join('');
  const hit=x.fixed.findIndex(match)+1,rev=swaps.findIndex(match)+1;
  assert(!(hit&&rev));
  const key=[mask,hit-rev,rev?x.actual.slice(0,2).join(''):'-',swaps.map(t=>t?1:0).join('')].join('/');
  bins[key]=(bins[key]||0)+1;
 }
 emit('PAIR25_SLOTS',[date,bins]);
}
// Frozen before Dec 19 morning. Never use finish data to determine eligibility.
function strictST34(x){
 if(!strictFavorite(x))return false;
 if(x.pair==='15')return true;
 const avg=n=>x.p.ranks.find(t=>t.boat===n)?.avg;
 return Number.isFinite(avg(3))&&Number.isFinite(avg(4))&&avg(3)<avg(4);
}
// Exploratory 1/5 comparison. Include the low-gap pool as a separate diagnostic.
function pair15Signals(x){
 const b=n=>x.p.ranks.find(t=>t.boat===n);
 const f=x.flags;
 return [f.outerFirst,f.oneFast,f.outerST,f.oneStrong,f.clear4,f.tight34,f.st34,
  b(3).avg<b(4).avg,b(1).avg<=b(5).avg,b(2).avg<=b(3).avg,
  b(6).avg<b(5).avg,b(4).avg<b(1).avg].map(Number).join('');
}
function audit15(date,pool){
 const bins={};
 for(const x of pool){
  if(x.pair!=='15'||!x.role||!x.actual)continue;
  const section=!x.flags.gap20?'low':strictST34(x)?'kept':'removed';
  const n=favoriteDepth(x.fixed,x.actual);
  const key=[section,x.third,pair15Signals(x),n,n===3?'-':x.actual.slice(0,2).join(''),
   +!!(n<3&&x.legacy.some(t=>t.join('')===x.actual.join('')))].join('/');
  bins[key]=(bins[key]||0)+1;
 }
 emit('PAIR15_DIAG',[date,bins]);
}
// Selection uses only pre-freeze information. Counters: selected, verified, hits.
// The same role tickets across all 15 pairs are separate from the live mixed strategy.
function extensionLabel(x){
 if(!x.flags.gap20)return null;
 if(x.pair==='25')return !x.flags.st34&&x.flags.oneFast?'C':null;
 if(x.pair!=='15')return null;
 if(x.third===6&&!x.flags.st34)return 'A';
 const avg=n=>x.p.ranks.find(t=>t.boat===n).avg;
 return x.third===3&&avg(3)<avg(4)?'B':null;
}
function allMorningPairs(w,live,raw,pair,date,ar,now){
 const at=Date.parse(pair.savedAt),seen=new Set(),duplicates=new Set(),groups={};
 for(const r of raw.records)if(r){
  if(seen.has(id(r)))duplicates.add(id(r));
  seen.add(id(r));
 }
 const candidates=[];
 for(const r of raw.records){
  if(!r||duplicates.has(id(r))||!(Date.parse(r.deadlineAt)>at+120000)||
   r.collectionPhase!=='morning_08'||!(Date.parse(r.capturedAt)<=at)||
   new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()!==8||!w.validSavedMorningRecord(r,date))continue;
  const ranks=live.axisFavoriteLayout(r)?.rows;
  if(!ranks)continue;
  const orders=date<'20261216'?w.replay(r).p?.favorite?.orders:
   w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at)?.favorite?.orders;
  if(!orders)continue;
  assert(orders.length===10&&new Set(orders.map(t=>t.join(''))).size===10&&
   orders.every(t=>t.length===3&&new Set(t).size===3&&t.every(n=>lanes.includes(n))));
  const key=ranks.slice(0,2).map(x=>x.boat).sort().join('');
  candidates.push({r,orders,key,ranks,wide:ranks[1].score-ranks[2].score>=20});
 }
 // Predefined splits for the two best new pair/gap groups. No ticket changes.
 const splits={};
 for(const {r,orders,key,wide,ranks} of candidates){
  const counts=groups[key]??=[0,0,0,0,0,0];
  const i=wide?3:0;
  counts[i]++;
  const actual=favoriteFinish(r,ar,now);
  if((key==='12'&&wide)||(key==='14'&&!wide)){
   const st=n=>Math.round(100*ranks.find(x=>x.boat===n).avg);
   const label=[key,+ (ranks[0].boat===1),+(st(1)<=st(2)),+(st(3)<st(4)),ranks[2].boat].join('/');
   const bin=splits[label]??=[0,0,0];
   bin[0]++;
   if(actual){bin[1]++;bin[2]+=Number(favoriteDepth(orders,actual)===3);}
  }
  if(!actual)continue;
  counts[i+1]++;
  if(favoriteDepth(orders,actual)===3)counts[i+2]++;
 }
 emit('INNER_SPLITS',[date,splits]);
 emit('ROLE_PAIRS',[date,groups]); // [gap<20 triple, gap>=20 triple]
}
function favoriteOnly(pool,date,ar,now){
 for(const x of pool){
  x.flags=morningFlags(x);
  x.fixed=x.pair==='15'?x.role:x.legacy;
  if(!x.role)continue;
  const v=favoriteVariants(x.fixed,x.role,x.legacy);
  x.back=v.reversePair1;x.front=v.rev1;
 }
 const original=date<'20261216'?pool.filter(x=>x.p.gap>=10).slice(0,20):pool.filter(x=>x.prior);
 const a=pool.filter(x=>x.pair==='15'&&x.flags.gap20);
 const b=pool.filter(x=>x.pair==='25'&&!x.flags.st34);
 const previous=[...a,...b],strict=previous.filter(strictFavorite);
 const stKept=strict.filter(strictST34),stDropped=strict.filter(x=>!strictST34(x));
 assert.equal(stKept.length+stDropped.length,strict.length);
 assert(stDropped.every(x=>x.pair==='25'));
 const integrated=stKept.filter(x=>x.pair!=='15'||x.third!==6);
 const extras={A:[],B:[],C:[]};
 for(const x of previous){
  const k=extensionLabel(x);
  if(k&&x.role)extras[k].push(x);
 }
 const baseBC=[...integrated,...extras.B,...extras.C];
 assert.equal(new Set([...baseBC,...extras.A].map(x=>id(x.r))).size,baseBC.length+extras.A.length);
 const sets={...extras,baseBC,original,previous,strict,stKept,stDropped,integrated,removed:previous.filter(x=>!strictFavorite(x)),a,b,
  aNo3:a.filter(x=>x.third!==3),aThird4:a.filter(x=>x.third===4),
  aTop5:a.filter(x=>x.flags.outerFirst),aInner:a.filter(x=>x.inner),
  bNo4:b.filter(x=>x.third!==4),bTight:b.filter(x=>!x.flags.gap20),
  bOne:b.filter(x=>x.flags.oneFast),bInner:b.filter(x=>x.flags.oneTop3),
  bTop2:b.filter(x=>!x.flags.outerFirst)};
 for(const x of pool)x.actual=favoriteFinish(x.r,ar,now);
 audit15(date,pool);
 for(const [k,group] of Object.entries(sets)){
  const rows=group.filter(x=>x.actual&&x.role);
  const hits=['fixed','role','legacy','back','front'].map(m=>rows.filter(x=>{
   const orders=x[m];assert.equal(orders.length,10);assert.equal(new Set(orders.map(t=>t.join(''))).size,10);
   return orders.some(t=>t.join('')===x.actual.join(''));
  }).length);
  if(k==='integrated')emit('INTEGRATED_FAVORITE',[date,group.length,rows.length,hits[0]]);
  if(k==='b')audit25(date,rows);
  if(k==='previous')frontAudit(date,rows);
  if(k==='strict')strictDiagnostics(date,rows);
  if(['original','previous','strict','removed','stKept','stDropped'].includes(k)){
   emit('FAVORITE_PERIOD',[date<'20261219'?'exploration':'forward',date,k,group.length,rows.length,hits[0]]);
  }
  emit('HITS_ONLY',[date,k,group.length,group.filter(x=>x.actual&&!x.role).length,rows.length,...hits]);
 }
}
async function auditFavorite(w,read,now){
 // Keep the original replay model pinned. Validate new snapshots with their own implementation.
 const live=process.argv.includes('--check-integrated')?await import('../trial-src/.favorite-check.mjs'):null;
 for(let d=14;d<=31;d++){
  const date='202612'+d;if(date>day(now))break;
  const raw=await read('morning:'+date);
  if(raw?.date!==date||!raw.records?.length){emit('NO_FAVORITE_MORNING',date);continue;}
  const snap=d<16?null:await read('axis-pair-batch:v1:'+date);
  const pair=d<16?{rows:[],savedAt:'2026-12-'+d+'T08:59:59+09:00'}:snap&&(snap.selection==='strict15_25_v1'&&live?live:w).axisPairBatchRead(snap,raw.records,date,now);
  if(!pair){emit('UNVERIFIED_PAIR',date);continue;}
  if(live){
   const at=Date.parse(pair.savedAt);
   for(const r of raw.records){
    if(!r||Date.parse(r.deadlineAt)<=at+120000)continue;
    const p=w.expandedPair(r,date,null,at);if(!p)continue;
    const x={p,pair:p.pair.join(''),third:p.ranks[2].boat};
    x.flags=morningFlags(x);
    const expected=strictST34(x)&&(x.pair!=='15'||x.third!==6);
    assert.equal(live.axisStrictFavoriteLayout(live.axisFavoriteLayout(r)),expected);
   }
   if(date>='20261219'){
    const selected=live.axisPairBatchSelect(raw.records,date,at);
    if(snap.selection==='strict15_25_v1')assert.deepEqual(selected,pair.rows);
    emit('BATCH_INTEGRATION',[date,snap.selection||'legacy',selected.length]);
   }
  }
  const archive=await read('result-archive:v1:'+date);
  reselect(w,raw,pair,date,archive,now,null);
  if(live)allMorningPairs(w,live,raw,pair,date,archive,now);
  if(live&&pair.selection==='strict15_25_v1'){
   const {rows,status}=live.axisFavoriteSamples(pair,raw.records,date,archive,now);
   assert.equal(status,'verified');
   const ids=new Set(pair.rows.map(id)),counts={B:0,C:0,D:0};
   for(const x of rows){
    assert(!ids.has(id(x)));ids.add(id(x));
    assert(Object.hasOwn(counts,x.kind));counts[x.kind]++;
    const r=raw.records.find(t=>t&&id(t)===id(x));
    const at=Date.parse(pair.savedAt);
    const p=w.expandedPair(r,date,null,at);
    const role=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at)?.favorite;
    assert(role);
    if(x.kind==='D'){
     const ranks=live.axisFavoriteLayout(r).rows;
     assert(ranks[0].boat===2&&ranks[1].boat===1&&ranks[2].boat!==6&&ranks[1].score-ranks[2].score>=20);
    }else{
     const v={p,pair:p.pair.join(''),third:p.ranks[2].boat};
     v.flags=morningFlags(v);
     assert.equal(extensionLabel(v),x.kind);
    }
    assert.deepEqual(x.orders,x.kind==='C'?p.orders:role.orders);
    assert.equal(x.orders.length,10);
   }
   emit('SAMPLE_UI',[date,pair.rows.length,counts,rows.filter(r=>r.status==='settled').length]);
  }
 }
}
function reselect(w,raw,pair,date,ar,now,report){
 const at=Date.parse(pair.savedAt),freq=new Map(),saved=new Map(pair.rows.map(p=>[id(p),p]));
 for(const r of raw.records)if(r)freq.set(id(r),(freq.get(id(r))||0)+1);
 const pool=[];
 for(const r of raw.records){
  if(!r||freq.get(id(r))!==1||!(Date.parse(r.deadlineAt)>at+120000))continue;
  const p=w.expandedPair(r,date,null,at);
  if(!p)continue;
  const prior=saved.get(id(r));
  if(prior)assert.deepEqual(p.orders,prior.orders);
  const role=date<'20261216'?w.replay(r).p?.favorite?.orders:w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at)?.favorite?.orders;
  const [i,o]=p.pair,b=n=>p.ranks.find(t=>t.boat===n);
  const lead=b(o).score-b(o-1).score,fast=b(o).avg<=b(o-1).avg;
  const inner=b(i).avg<=b(i===1?2:1).avg;
  const third=p.ranks[2].boat;
  pool.push({r,p,role,legacy:p.orders,pair:p.pair.join(''),prior:!!prior,lead,fast,inner,third});
 }
 assert.equal(pool.filter(x=>x.prior).length,saved.size);
 pool.sort(({p:a},{p:b})=>b.historyHit/b.historyN-a.historyHit/a.historyN||b.gap-a.gap||Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)||a.venue-b.venue||a.race-b.race);
 if(report===null)return favoriteOnly(pool,date,ar,now);
 const slates={saved:pool.filter(x=>x.prior),relax:pool.slice(0,20),gap5:pool.filter(x=>x.p.gap>=5).slice(0,20)};
 for(const [k,f] of Object.entries({
  inner:x=>x.inner,outer:x=>x.fast,both:x=>x.inner&&x.fast,lead:x=>x.lead>=20,
  lane1:x=>x.p.pair[0]===1,p15:x=>x.pair==='15',p25:x=>x.pair==='25',
  p15fast:x=>x.pair==='15'&&x.fast,p15lead:x=>x.pair==='15'&&x.lead>=20,
  p15rank2:x=>x.pair==='15'&&x.third===2,p15rank3:x=>x.pair==='15'&&x.third===3,p15rank4:x=>x.pair==='15'&&x.third===4
 })){
  slates[k]=pool.filter(f).slice(0,20);
  slates[k+'Strict']=pool.filter(x=>x.p.gap>=10&&f(x)).slice(0,20);
 }
 // Fixed 15/25 combination. No replacement of missing favorite tickets.
 const strict15=pool.filter(x=>x.pair==='15'&&x.p.gap>=10);
 const all25=pool.filter(x=>x.pair==='25');
 const original=date<'20261216'?pool.filter(x=>x.p.gap>=10).slice(0,20):slates.saved;
 const locked=[...strict15,...all25];
 assert.equal(new Set(locked.map(x=>id(x.r))).size,locked.length);
 for(const x of pool){
  x.locked=x.pair==='15'?x.role:x.legacy;
  x.mix=x.pair==='15'&&x.role?x.role:x.legacy;
  x.swap=x.pair==='15'?favoriteVariants(x.legacy,x.legacy,x.legacy).reversePair2:x.legacy;
 }
 for(const x of locked)x.flags=morningFlags(x);
 for(const x of pool)Object.assign(x,settle(w,x.r,ar,now));
 payoutSplits(date,'15',strict15);
 payoutSplits(date,'25',all25);
 for(const [key,group] of Object.entries({original,strict15,all25,locked,added25:all25.filter(x=>!original.includes(x)),removed:original.filter(x=>!locked.includes(x))})){
  const method=['original','removed'].includes(key)?'legacy':'locked';
  const valid=group.filter(x=>x[method]&&x.status==='settled'&&x.payout>0);
  const paid=valid.filter(x=>x[method].some(t=>t.join('')===x.actual.join(''))).map(x=>x.payout).sort((a,b)=>b-a);
  emit('LOCKED_PAIR',[date,key,group.length,group.filter(x=>!x[method]).length,group.filter(x=>x.status==='excluded').length,mainMetrics(valid,method).slice(0,4),paid.slice(0,2),mainMetrics(valid,'legacy').slice(0,4)]);
 }
 if(date<'20261216')return;
 emit('POOL10',[date,raw.records.length,pool.length,pool.filter(x=>x.p.gap>=10).length,pool.filter(x=>!x.role).length]);
 for(const [k,rows] of Object.entries(slates)){
  const a=rows.filter(x=>x.status==='settled'&&x.payout>0);
  const result=[date,k,rows.length,rows.filter(x=>!x.prior).length,...['legacy','mix','swap'].map(m=>mainMetrics(a,m).slice(0,4))];
  report.push(result);
 }
}
async function auditMain(w,read,now){
 const all=[],others=[],report=[];
 for(const date of ['20261214','20261215']){
  const raw=await read('morning:'+date);
  if(raw?.date!==date||!raw.records?.length)continue;
  const savedAt='2026-12-'+date.slice(-2)+'T08:59:59+09:00';
  reselect(w,raw,{rows:[],savedAt},date,await read('result-archive:v1:'+date),now,report);
 }
 for(let d=16;d<=31;d++){
  const date='202612'+d;if(date>day(now))break;
  const raw=await read('morning:'+date),snap=await read('axis-pair-batch:v1:'+date);
  const pair=raw?.date===date&&Array.isArray(raw.records)&&snap?w.axisPairBatchRead(snap,raw.records,date,now):null;
  if(!pair){emit('MAIN_COVER',[date,'unverified']);continue;}
  const ar=await read('result-archive:v1:'+date),counts={};
  const add=k=>counts[k]=(counts[k]||0)+1;
  reselect(w,raw,pair,date,ar,now,report);
  for(const p of pair.rows){
   const r=raw.records.find(t=>t&&id(t)===id(p)),at=Date.parse(pair.savedAt);
   if(!r||!(Date.parse(r.capturedAt)<=at&&at<Date.parse(r.deadlineAt))){add('time');continue;}
   const s=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at);
   const q=settle(w,r,ar,now);add(q.status);
   if(!s)add('noRole');
   if(q.status!=='settled'||!(q.payout>0))continue;
   const legacy=p.orders,role=s?.favorite?.orders,integrated=s?.orders;
   const active=date<'20261218'?legacy:role;
   all.push({date,legacy,role,integrated,active,venue:p.venue,pair:p.pair.join(''),gap:p.gap,actual:q.actual,payout:q.payout});
  }
  // Separate non-selected controls. No legacy batch orders exist for them.
  const selected=new Set(pair.rows.map(id)),freq=new Map(),at=Date.parse(pair.savedAt);
  for(const r of raw.records)if(r)freq.set(id(r),(freq.get(id(r))||0)+1);
  for(const r of raw.records){
   if(!r||selected.has(id(r))||freq.get(id(r))!==1||!(at<Date.parse(r.deadlineAt)))continue;
   const s=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at);
   if(!s)continue;
   const q=settle(w,r,ar,now);
   if(q.status==='settled'&&q.payout>0)others.push({date,role:s.favorite.orders,integrated:s.orders,legacy:s.favorite.orders,actual:q.actual,payout:q.payout});
  }
  emit('MAIN_COVER',[date,pair.rows.length,counts]);
 }
 for(const [tag,rows] of Object.entries({'16':all.filter(x=>x.date==='20261216'),'17':all.filter(x=>x.date==='20261217'),'18':all.filter(x=>x.date==='20261218'),study:all.filter(x=>x.date<='20261218'),future:all.filter(x=>x.date>'20261218'),control18:others.filter(x=>x.date==='20261218'),control:others.filter(x=>x.date<='20261218')}))favoriteReport(rows.filter(x=>x.role&&x.integrated),tag);
 for(const row of report)emit("RESELECT10",row);
 const ready=all.filter(x=>x.role&&x.integrated);
 for(const date of new Set(ready.map(x=>x.date)))legacyTrial(ready.filter(x=>x.date===date),date);
 legacyTrial(ready.filter(x=>x.date<='20261218'),'study');
 legacyTrial(ready.filter(x=>x.date>'20261218'),'future');
 const bins={old:all.filter(x=>x.date<'20261218'),current:all.filter(x=>x.date==='20261218'),study:all.filter(x=>x.date<='20261218'),future:all.filter(x=>x.date>'20261218')};
 for(const date of new Set(all.map(x=>x.date)))bins[date]=all.filter(x=>x.date===date);
 for(const [label,a] of Object.entries(bins)){
  const common=a.filter(x=>x.role&&x.integrated);
  emit('MAIN',[label,mainMetrics(a.filter(x=>x.active),'active'),...['legacy','role','integrated'].map(k=>mainMetrics(common,k))]);
  if(!['study','current','future'].includes(label))continue;
  for(const key of ['head1','headOuter','inner1','inner2','gap10','gap20','14','15','16','24','25','26']){
   const b=common.filter(x=>({head1:x.role[0][0]===1,headOuter:x.role[0][0]!==1,inner1:x.pair[0]==='1',inner2:x.pair[0]==='2',gap10:x.gap<20,gap20:x.gap>=20}[key]??(x.pair===key)));
   if(b.length)emit('MAIN_SPLIT',[label,key,...['role','legacy','integrated'].map(k=>mainMetrics(b,k))]);
  }
  for(const [k,test] of Object.entries({head1:x=>x.role[0][0]===1,inner1:x=>x.pair[0]==='1',gap20:x=>x.gap>=20})){
   const mixed=common.map(x=>({...x,mixed:test(x)?x.role:x.integrated}));
   emit('MAIN_MIX',[label,k,mainMetrics(mixed,'mixed')]);
  }
 }
}
async function auditPairs(w,read,now,compare=false){
 if(compare)await auditMain(w,read,now);
 const rows=[];
 for(let i=-29;i<=(compare?31:18);i++){
  const date=new Date(Date.UTC(2026,11,i)).toISOString().slice(0,10).replaceAll('-','');
  if(date>day(now))break;
  const raw=await read('morning:'+date);
  if(!raw?.records?.length){emit('DAY',[date,0]);continue;}
  assert.equal(raw.date,date);
  const pool=compare?await comparisonPool(w,raw.records,date,read):new Map();
  const freq=new Map(),stats={},stages=[];
  const add=k=>stats[k]=(stats[k]||0)+1;
  for(const r of raw.records)if(r)freq.set(id(r),1+(freq.get(id(r))||0));
  const ar=await read('result-archive:v1:'+date);
  for(const r of raw.records){
   if(!r||r.date!==date||freq.get(id(r))!==1){add('invalid');continue;}
   const time=Date.parse(r.capturedAt);
   if(!Number.isFinite(time)||day(time)!==date||!(time<Date.parse(r.deadlineAt))){add('time');continue;}
   const scores=r.rankedScores;
   if(!Array.isArray(scores)||scores.length!==6||!scores.every(t=>lanes.includes(t?.boat)&&Number.isFinite(t.score))||new Set(scores.map(t=>t.boat)).size!==6){add('scores');continue;}
   const order=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(t=>t.boat);
   if(r.predictedOrder?.length===6&&r.predictedOrder.join('')!==order.join('')){add('conflict');continue;}
   const extra=Date.parse(r.deadlineAt)>Date.parse('2026-12-18T09:24:00.478Z');
   if(compare&&date>='20261216'){
    const p=pool.get(id(r)),boats=card(r)?.boats;
    const x={order,group:order.slice(0,2).sort().join(''),points:lanes.map(b=>scores.find(t=>t.boat===b).score),sts:boats?.map(t=>t.st)};
    const f=filters(x),g=laneFields(x);
    stages.push({bucket:p?.eligible?'nonMain':p?.mainExcluded?'main':'other',both:f.both,drill:f.drill,shape:f.shape,strict:f.strict,core:f.closePoints||f.closeST,missing:f.strict&&(g.points==='NA'||g.st==='NA')});
   }
   const q=settle(w,r,ar,now);
   add(q.status);
   if(q.status!=='settled')continue;
   const payout=Number(q.payout)||0;
   if(!payout)add('missingPay');
   const boats=card(r)?.boats,one=boats?.[0];
   const metaKeys=obj=>Object.keys(obj||{}).filter(k=>obj[k]!=null&&obj[k]!=='');
   const rec=ar.records[id(r)];
   const pre=[...metaKeys(r),...metaKeys(r.raceCard),...(r.raceCard?.statsByBoat||[]).flatMap(metaKeys)];
   const post=[...metaKeys(rec),...(rec?.boats||[]).flatMap(metaKeys)];
   const entry=k=>/entry|course|進入/i.test(k);
   const preRace=pool.get(id(r)),c=card(r);
   const t=c&&r.predictedOrder?.join('')===order.join('')?screen(r,c):null;
   let pred=null;
   if(compare&&date>='20261214'&&date<='20261218'&&r.collectionPhase==='morning_08'&&new Date(time+32400000).getUTCHours()===8&&w.validSavedMorningRecord(r,date)){
    pred=w.replay(r).p;
    if(pred?.orders?.length!==10||new Set(pred.orders.map(v=>v.join(''))).size!==10){pred=null;add('noForecast');}
    else {add('replay');if(pred.integration)add('integrated');if(preRace&&JSON.stringify(preRace.tickets)===JSON.stringify(pred.orders))add('same');}
   }
   rows.push({motors:boats?.map(t=>t.motor),replayed:!!pred,integrated:!!pred?.integration,identical:!!pred&&!!preRace&&JSON.stringify(preRace.tickets)===JSON.stringify(pred.orders),
    current:pred?.orders.some(v=>v.join('')===q.actual.join('')),...preRace,frozen:preRace?.tickets?.some(v=>v.join('')===q.actual.join('')),
    weak:t?.motor&&t.pick,screened:!!t&&chosen(t),tight:t?.innerSpread<100,noInner:t?.labels.innerN===0,points:lanes.map(b=>scores.find(t=>t.boat===b).score),sts:boats?.map(t=>t.st),
    local:one?.local,morningEntry:pre.some(entry),resultEntry:post.some(entry),
    preSD:pre.some(k=>/slow|dash|kado|^sd|角艇/i.test(k)),sd:[...pre,...post].some(k=>/slow|dash|kado|^sd|角艇/i.test(k)),extra,wins:boats?.map(t=>t.win),date,order,actual:q.actual,payout,venue:r.venue,win:one?.win,st:one?.st,group:order.slice(0,2).sort().join('')});
  }
  for(const bucket of ['nonMain','main','other']){
   const a=stages.filter(x=>x.bucket===bucket);
   if(a.length)emit('FUNNEL',[date,bucket,a.length,...['both','drill','shape','strict','core','missing'].map(k=>a.filter(x=>x[k]).length)]);
  }
  emit('DAY',[date,raw.records.length,stats]);
 }
 const scored=allPairs(rows);
 if(compare)return replacementReport(scored);
 headReport(scored);
 directionReport(scored);
 laneReport(scored);
 crossReport(scored);
 detail37(scored);
 fixedReport(scored);
 const results=scored.filter(x=>!x.extra);
 layoutReport(results);
 insideReport(results);
 drill(results);
 outsiderReport(results);
 pairSummary('all',results);
 pairSummary('trained',results.filter(x=>x.warm));
 pairSummary('recent',results.filter(x=>x.date>='20261206'));
 pairSummary('through17',results.filter(x=>x.date<'20261218'&&x.warm));
}
function testPairs(){
 const sampleA={order:[2,5,3,4,1,6],group:'25',points:[1,22,15,11,19,0],sts:[.18,.16,.15,.16,.14,.19]};
 assert.equal(marginalFields(sampleA),null);
 const other={...sampleA,order:[2,5,3,6,1,4],points:[3,20,12,1,18,10]};
 assert.equal(marginalFields(other).motorMid,'NA');
 assert.deepEqual(marginalFields(other),marginalFields({...other,actual:[5,3,1],payout:7000,inside:true}));
 const pick=returnSelection({...sampleA,payout:0});
 assert.ok(pick.single&&pick.overlap&&!pick.combined);
 assert.deepEqual(pick,returnSelection({...sampleA,payout:50000,actual:[6,2,4]}));
 assert.ok(returnSelection({...sampleA,points:[1,22,16,11,19,0]}).combined);
 assert.ok(!returnSelection({...sampleA,points:undefined,sts:undefined}).core);
 assert.ok(!returnSelection({...sampleA,points:undefined,sts:[.18,.16,.15,.17,.14,.19]}).core);
 const f=order=>filters({order,group:order.slice(0,2).sort().join('')});
 assert.ok(f([2,5,3,4,1,6]).A&&f([4,6,1,2,5,3]).B);
 assert.ok(!f([5,2,3,4,1,6]).A&&!f([4,6,2,1,3,5]).B);
 const variants=headLists(triples.map(t=>[t.join(''),1]),lanes);
 assert.ok(variants.oneNear.every(id=>id[0]==='1'));
 assert.ok(variants.rankCond.every(id=>'35'.includes(id[0])));
 assert.deepEqual(crossStats([{order:[4,5,1,2,3,6],actual:[5,1,6],inside:true,base:false,payout:3200}]),
  [1,[1,3200,3200,1],[0,0,0,0],[[0,1,0,0,0,0],[0,0,1,0,0,0],[0,0,0,0,0,1]],0,1,1]);
 assert.equal(laneStudy({group:'45',order:[4,5,1,3,2,6]}),'45');
 assert.equal(laneStudy({group:'45',order:[5,4,1,3,2,6]}),null);
 assert.equal(laneStudy({group:'25',order:[2,5,3,4,1,6]}),'original');
 assert.equal(laneFields({order:lanes,sts:[.2,.2,.17,.15]}).fourST,'fast');
 assert.equal(laneFields({order:lanes}).st,'NA');
 assert.equal(relativeOrder({order:[2,5,3,4,1,6]}),'1342');
 assert.equal(relativeOrder({order:[4,6,1,2,3,5]}),'3412');
 assert.ok(shape({group:'25',order:[5,2,4,3,1,6]}));
 assert.ok(!shape({group:'25',order:[5,2,4,3,6,1]}));
 assert.ok(shape({group:'46',order:[4,6,1,2,5,3]}));
 const blank=finishStats([]);
 const fixed=fixedLists({order:lanes},blank,blank,blank);
 assert.deepEqual(fixed.fixed,fixed.combined);
 assert.ok(fixed.fixed.every(id=>id[0]==='1'&&new Set(id).size===3));
 const check=outsiderTen(lanes,blank,blank);
 for(const k of ['plain','adjacent'])assert.ok(check[k].every(id=>/^[34][12][1-6]$/.test(id)&&new Set(id).size===3));
 function verify(prefix,rest){
  if(rest.length){for(const v of rest)verify([...prefix,v],rest.filter(x=>x!==v));return;}
  const picks=outsiderTen(prefix,blank,blank);
  for(const k of ['inside','addOne'])for(const id of picks[k]){
   const [a,b]=id.split('').map(Number),top=prefix.slice(0,2);
   assert.ok(a===1||prefix.slice(2,4).includes(a));
   assert.ok(top.includes(b)||(k==='inside'&&top.includes(b+1)));
  }
 }
 verify([],lanes);
 const sample={order:lanes,group:'12',actual:[2,1,4],date:'20261201',payout:500};
 const a=allPairs([sample,{...sample,date:'20261202'},sample]);
 assert.deepEqual(a.map(x=>x.warm),[false,false,true]);
 assert.deepEqual(a[0].counts.slice(0,3),[1,1,1]);
 assert.deepEqual(a[0].counts,a[1].counts);
}

function test(){
 const example={pair:'15',third:6,flags:{gap20:true,st34:false,oneFast:true},p:{ranks:[{boat:3,avg:.15},{boat:4,avg:.16}]}};
 assert.equal(extensionLabel(example),'A');
 assert.equal(extensionLabel({...example,third:3}),'B');
 assert.equal(extensionLabel({...example,pair:'25'}),'C');
 assert.equal(extensionLabel({...example,pair:'25',flags:{...example.flags,st34:true}}),null);
 assert.equal(extensionLabel({...example,third:4}),null);
 assert.equal(extensionLabel({...example,flags:{...example.flags,gap20:false}}),null);
 for(const [pair,gap20,st34,third,expected] of [
  ['15',true,true,4,true],['15',true,false,3,false],['15',false,false,2,false],
  ['25',false,false,3,true],['25',false,true,1,false],['25',true,false,4,false],
  ['26',false,false,1,false]
 ])assert.equal(strictFavorite({pair,flags:{gap20,st34},third}),expected);
 for(const [actual,n] of [[[1,2,3],3],[[1,2,5],2],[[1,3,2],1],[[3,2,1],0]])
  assert.equal(favoriteDepth([[2,1,3],[1,2,3]],actual),n);
 const ranksTest=lanes.map(boat=>({boat,rank:7-boat,avg:(20-boat)/100,score:boat*20}));
 for(const mode of ['outer','inner','rank']){
  const first=mode==='outer'?[1,5,3]:[1,2,3];
  const trial=adjacentReverse([first],ranksTest,mode);
  assert.deepEqual(trial.at(-1),[first[1],1,3]);
  assert.deepEqual(adjacentReverse(trial,ranksTest,mode),trial);
 }
 assert.deepEqual(reverseSlots([[1,2,3],[2,1,3],[5,2,4]]),[null,null,[2,5,4]]);
 const stCandidate=(a,b)=>({pair:'25',flags:{gap20:false,st34:Math.abs(Math.round(a*100)-Math.round(b*100))<=1},
  p:{ranks:[{boat:4,avg:b},{boat:3,avg:a}]}});
 assert(strictST34(stCandidate(.14,.16)));
 for(const [a,b] of [[.16,.14],[.15,.16],[.15,.15],[null,.17]])assert(!strictST34(stCandidate(a,b)));
 assert(strictST34({pair:'15',third:4,flags:{gap20:true}}));
 assert(!strictST34({pair:'15',third:3,flags:{gap20:true}}));
 const test15={flags:{outerFirst:true,oneFast:true,outerST:true,oneStrong:true,clear4:true,tight34:false,st34:false},
  p:{ranks:lanes.map(boat=>({boat,avg:boat/10}))}};
 assert.equal(pair15Signals(test15),'111110011100');
 const sampleTen=triples.filter(t=>t[0]===1).slice(0,10);
 const row={date:'20261218',venue:1,race:2,deadlineAt:'2026-12-18T01:00:00Z'};
 const f={...row,verified:true,refundStatus:'none',finishOrder:lanes};
 const archive={date:row.date,records:{[id(row)]:f},exclusions:{}};
 assert.deepEqual(favoriteFinish(row,archive,Date.parse(row.deadlineAt)+1),[1,2,3]);
 for(const patch of [{verified:false},{refundStatus:'yes'},{boats:[{status:'F'}]},{finishOrder:[1,1,2,3,4,5]}])
  assert.equal(favoriteFinish(row,{...archive,records:{[id(row)]:{...f,...patch}}},Date.parse(row.deadlineAt)+1),null);
 const testV=favoriteVariants(sampleTen,sampleTen,sampleTen);
 assert.deepEqual(testV.rev2.slice(0,8),sampleTen.slice(0,8));
 assert.deepEqual(testV.rev2[8],[sampleTen[0][1],sampleTen[0][0],sampleTen[0][2]]);
 assert.deepEqual(testV.oneFirst,sampleTen);
 assert.deepEqual(mainMetrics([sampleTen[1],[2,1,3]].map(actual=>({actual,role:sampleTen,payout:4200})),'role').slice(0,6),[2,1,4200,4200,1,1]);
 const probe={order:[2,4,1,5,3,6],motors:[40,30,20,30,31,20],sts:[.15,.17,.14,.16,.17,.15],win:5};
 assert.deepEqual(pairMasks(probe),[true,true,true,true,true,false]);
 assert.deepEqual(pairMasks({...probe,motors:null}),[true,true,false,false,true,true]);
 assert.deepEqual(pairMasks({...probe,order:[2,4,5,1,3,6]}),[true,false,true,false,true,true]);
 assert.deepEqual(pairCuts(probe),{order:'inner',motor:'mid',st:'apart',win:'high'});
 assert.deepEqual(pairCuts({...probe,motors:[0],sts:null,win:null}),{order:'inner',motor:'missing',st:'NA',win:'missing'});
 assert.deepEqual(pairCuts({...probe,frozen:true,payout:9000}),pairCuts(probe));
 testPairs();
 const r=fixture(),c=card(r);
 r.rankedScores.find(x=>x.boat===1).score=0;
 r.rankedScores.reverse();r.predictedOrder=[2,3,4,5,6,1];
 const a=c.boats;
 a[0].win=5.05;a[3].win=6.05;
 assert.equal(screen(r,c).pick,true);
 a[1].win=6.05;a[2].win=6.04;a[4].win=6.05;a[5].win=6.04;
 assert.equal(screen(r,c).labels.layout,'inMulti');
 assert.equal(screen(r,c).labels.innerN,1);
 assert.equal(screen(r,c).middle,'345');
 a[2].st=.18;a[3].st=.15;a[4].st=.14;c.stComplete=true;
 assert.equal(screen(r,c).stGap,3);
 assert.equal(screen(r,c).stNext,-1);
 a[4].win=6.04;
 assert.equal(screen(r,c).labels.layout,'inSingle');
 a[3].win=6.04;
 assert.equal(screen(r,c).pick,false);
 assert.deepEqual(counts([{pick:true,settled:true,high:true},{pick:true},{pick:false,settled:true,high:true}]),[3,2,2,1,1,1]);
 for(const [pair,edgeN,innerN,expected] of [['26',2,1,true],['26',2,0,false],['56',1,1,false],['56',2,0,true],['25',1,0,true],['45',2,1,true],['46',2,1,false]]){
  const x={motor:true,pick:true,labels:{pair,edgeN,innerN}};
  assert.equal(chosen(x),expected);
  assert.equal(chosen({...x,motor:false}),false);
  assert.equal(chosen({...x,pick:false}),false);
 }
 const trial=finishStats([{actual:[1,3,2],order:[3,2,4,5,6,1]}]);
 assert.deepEqual([trial.rank[0][5],trial.boat[1][2],trial.adjacent,trial.expected,trial.neitherTop],[1,1,1,.5,0]);
 assert.equal(finishStats([{actual:[2,5,6],order:[5,2,1,3,4,6]}]).bothTop,1);
 assert.equal(new Set(triples.map(t=>t.join(''))).size,120);
 const lists=tens(lanes,trial,finishStats([]));
 assert.deepEqual(lists.common,lists.pair);
 assert.deepEqual(returns([{date:'a',common:3200,pair:0,position:800},{date:'a',common:500,pair:0,position:0}]),[[2,3700,3200,1,1],[0,0,0,0,0],[1,800,800,0,1]]);
 emit('TEST','ok');
}
if(process.argv[2]==='--self-test')test();
else if(process.argv[2]==='--favorite-hits'){const w=await worker();await readArchive((read,now)=>auditFavorite(w,read,now));}
else if(process.argv[2]==='--compare'){const w=await worker();await readArchive((read,now)=>auditPairs(w,read,now,true));}
else if(process.argv[2]==='--pairs'){const w=await worker();await readArchive((read,now)=>auditPairs(w,read,now));}
else if(process.argv[2]==='--audit'){const w=await worker();await readArchive((read,now)=>audit(w,read,now));}
else throw Error('Use --self-test or --audit');
