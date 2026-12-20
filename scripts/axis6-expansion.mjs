// Morning-only alternatives. Preserve every existing selection, even unsettled rows.
// Fit third-place counts on the preceding day only. From Dec 19 use the actual frozen model.
import assert from 'node:assert/strict';
export function auditExpansion(base,focus,results,key,orders,cards,current){
 const rows=new Map(focus.comparison.map(r=>[key(r),r]));
 const screen=new Set(focus.screen.map(key));
 const ids=new Set(Object.values(base).flat().map(key));
 const prior=new Map(),time=(a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
 for(const y of results.values()){
  const [a,b,c]=y.actual;
  if(!prior.has(y.day))prior.set(y.day,{});
  const cell=prior.get(y.day)[a+'-'+b]??={n:0,third:{}};
  cell.n++;cell.third[c]=(cell.third[c]||0)+1;
 }
 for(const r of rows.values()){
  const c=cards.get(key(r)),pts=c?.points;
  if(r.rows){
  const [a,b,d]=r.rows;
  r.pair=''+a.boat+b.boat;r.gap=b.score-d.score;
  r.fast=a.avg<=b.avg; r.win=a.win>=b.win;
  }
  r.st=c?.st?.[2]!=null&&c.st[3]!=null?c.st[2]-c.st[3]:null;
  if(!screen.has(key(r))||!pts||pts.some(v=>v<0))continue;
  const total=pts.reduce((n,v)=>n+v,0);
  if(!total)continue;
  r.rank=[1,2,3,4,5,6].sort((a,b)=>pts[b-1]-pts[a-1]||a-b);
  r.h=100*Math.abs(pts[2]-pts[3])/total;
  r.c=100*Math.abs(pts[1]-pts[2])/total;
 }
 const methods=['main','chaos','hole'],others=[...rows.values()].filter(r=>!ids.has(key(r))&&r.day<'20261220').sort(time);
 const plans={
  main:{
   insideST:r=>r.pair==='12'&&r.gap>=20&&r.fast,
   insideWin:r=>r.pair==='12'&&r.gap>=20&&r.win,
   insideBoth:r=>r.pair==='12'&&r.gap>=20&&r.fast&&r.win,
   insideAgree:r=>r.pair==='12'&&r.gap>=20&&r.rank?.[0]===1,
   inside:r=>r.pair==='12'&&r.gap>=20,
   fifteen:r=>['15','51'].includes(r.pair)&&r.gap>=20,
   near:r=>['15','51','21'].includes(r.pair)&&r.gap>=15&&r.gap<20,
   dual:r=>r.priority>=20&&r.rank?.[0]===1,
   clear:r=>r.priority>=30,
   double:r=>r.pair[0]==='1'&&r.gap>=20&&r.rank?.[0]===1
  },
  chaos:{
   near:r=>r.rank[0]===4&&r.st>=2&&r.c>=6&&r.c<12,
   fast:r=>r.rank[0]===4&&r.st>=3,
   adjacent:r=>r.rank[0]===4&&[3,5].includes(r.rank[1])&&r.st>=1,
   outer:r=>r.rank[0]===5&&r.c>=8&&r.c<10,
   one:r=>r.rank[0]===4&&r.rank[1]===1&&r.st>=1
  },
  hole:{
   low:r=>r.h>=5&&r.h<6,
   high:r=>r.h>=8&&r.h<9,
   inner:r=>r.h>=5&&r.h<9&&r.rank[0]<=2,
   pair:r=>r.h>=4&&r.h<10&&r.rank.slice(0,2).includes(1)&&r.rank.slice(0,2).includes(5),
   two:r=>r.h>=4&&r.h<10&&r.rank[0]===2&&r.rank[1]===1
  }
 };
 function supplement(k,test,used){
  const counts=new Map([...Map.groupBy(base[k],r=>r.day)].map(([d,a])=>[d,a.length]));
  const out=[];
  for(const r of others){
   if(used.has(key(r))||(k==='main'&&!r.rows)||(k!=='main'&&!r.rank)||!test(r)||(counts.get(r.day)||0)>=10)continue;
   if(k==='main'&&!r.picks())continue;
   used.add(key(r));out.push(r);counts.set(r.day,(counts.get(r.day)||0)+1);
  }
  return out;
 }
 function wide(r){
  if('w' in r)return r.w;
  const ranking=r.ranking();
  const prev=String(+r.day-1);
  const picks=r.day>='20261219'?focus.frozen(ranking,r.stats,r.day):focus.wide(ranking,r.stats,prior.get(prev));
  if(!picks)return r.w=null;
  const direct=ranking.slice(0,10);
  assert.equal(new Set(picks.map(String)).size,10);
  assert(picks.every(t=>ranking.slice(0,20).some(u=>String(t)===String(u))));
  const stored=r.stored;
  return r.w={direct,picks,verified:stored?.capturedAt===r.capturedAt&&stored?.date===r.day&&stored.venue===r.venue&&stored.race===r.race&&
   stored.version==='axis6-wide-diverse-pair-v1'&&stored.trainingDate==='20261218'&&JSON.stringify(stored.orders)===JSON.stringify(picks)};
 }
 function score(k,list,onlyStored=false){
  let n=0,paid=[0,0,0],hits=[0,0,0],won=0,lost=0,stored=0,days=new Set();
  for(const q of list){
   const r=rows.get(key(q)),y=results.get(key(q));
   if(!r||!y||k!=='main'&&k!=='all'&&r.day>='20261216'&&(!y.role||!y.g2))continue;
   const w=wide(r);if(!w||onlyStored&&!w.verified)continue;
   const tickets=k==='main'?r.picks():k==='all'?w.direct:orders(q.rule||{method:k==='chaos'?'combined':'single',rank:r.rank});
   if(!tickets)continue;
   n++;days.add(r.day);stored+=Number(w.verified);
   const hit=[tickets,w.direct,w.picks].map(a=>a.some(t=>String(t)===String(y.actual)));
   hit.forEach((v,i)=>{if(v){paid[i]+=y.yen;hits[i]++;}});
   won+=Number(hit[2]&&!hit[1]);lost+=Number(hit[1]&&!hit[2]);
  }
  return [list.length,n,hits,paid,won,lost,stored,days.size];
 }
 const blocks=a=>[a.filter(r=>r.day<'20261216'),a.filter(r=>r.day>='20261216')];
 for(const k of methods){
  const report={base:blocks(base[k]).map(a=>score(k,a))};
  for(const [name,test] of Object.entries(plans[k])){
   const a=supplement(k,test,new Set());
   report[name]=blocks(a).map(b=>score(k,b));
  }
  console.log('AXIS_EXPAND '+JSON.stringify({k,report}));
 }
 // Joint exploratory plans. Keep the full original set even when a comparison is missing.
 for(const [name,plan] of Object.entries({
  small:{main:'insideBoth',chaos:'adjacent',hole:'low'},
  broad:{main:'inside',chaos:'adjacent',hole:'low'}
 })){
  const used=new Set(),summary={name};
  const total=Object.values(base).flat().slice();
  for(const k of methods){
   const a=supplement(k,plans[k][plan[k]],used);
   total.push(...a);
   summary[k]=score(k,a);
   summary[k+'Late']=score(k,a.filter(r=>r.day>='20261216'));
   summary[k+'ByDay']=a.map(r=>r.day.slice(-2));
  }
  summary.daily=Array.from({length:14},(_,i)=>total.filter(r=>+r.day===20261206+i).length);
  console.log('AXIS_JOINT_RESERVE '+JSON.stringify(summary));
 }
 // Selective expansion: no replacements, no minimum forced, no cross-category duplicates.
 // The 20th is partial and evaluated separately. Earlier cohorts informed this choice.
 for(const [period,fixed] of [['research',base],['partial20',current]]){
  const locked=new Set(Object.values(fixed).flat().map(key)),total=Object.values(fixed).flat().slice();
  if(!total.length)continue;
  const summary={period};
  for(const [k,test] of [['chaos',plans.chaos.adjacent],['hole',plans.hole.pair]]){
   const selected=[];
   for(const r of [...rows.values()].sort(time)){
    if((r.day==='20261220')!==(period==='partial20')||locked.has(key(r))||!r.rank||!test(r))continue;
    if(fixed[k].concat(selected).filter(x=>x.day===r.day).length>=10)continue;
    const w=wide(r);
    if(!w||period==='partial20'&&!w.verified)continue;
    locked.add(key(r));total.push(r);selected.push(r);
   }
   summary[k]={stats:score(k,selected),ids:selected.map(key)};
  }
  summary.daily=Object.fromEntries([...Map.groupBy(total,r=>r.day)].map(([d,g])=>[d,g.length]));
  assert.equal(locked.size,total.length);
  console.log('AXIS_SELECTIVE '+JSON.stringify(summary));
 }
 for(const day of [...new Set([...rows.values()].map(r=>r.day))].sort()){
  const a=[...rows.values()].filter(r=>r.day===day);
  console.log('AXIS_NARROW '+JSON.stringify({day,all:score('all',a),saved:score('all',a,true)}));
 }
}
