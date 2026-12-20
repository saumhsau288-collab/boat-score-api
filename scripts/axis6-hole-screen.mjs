// Read-only hole screens. Strict favorites were removed by makePool.
import assert from 'node:assert/strict';
import {focusOrders,focusRule} from '../axis6-focused-orders.mjs';
import {fit,project,evaluate} from './axis6-paired-holdout.mjs';

const key=r=>[r.day,r.venue,r.race].join(':');
function features(scores){
 if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x?.boat)).size!==6||
    !scores.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)&&x.score>=0))return null;
 const total=scores.reduce((a,x)=>a+x.score,0);
 if(!Number.isFinite(total)||total<=0)return null;
 const rule=focusRule(scores);
 if(rule?.method==='combined')return null; // reserve even unselected overflow
 const rank=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
 const by=scores.slice().sort((a,b)=>a.boat-b.boat).map(x=>100*x.score/total);
 const [a,b,c]=rank,outer=Math.max(a,b),inner=Math.min(a,b);
 const tags=['all'];
 if(rule?.method==='single')tags.push('current');
 if(a!==1)tags.push('oneOff');
 if(![a,b].includes(1))tags.push('oneBelow2');
 if(![a,b,c].includes(1))tags.push('oneBelow3');
 if(inner<=2&&outer>=4)tags.push('split');
 if(inner>=3)tags.push('bothOutside12');
 if(outer-inner===1)tags.push('adjacentTop');
 if(a>=4)tags.push('outerFirst');
 if(a>=4&&Math.abs(by[0]-by[1])<2)tags.push('outerInnerClose');
 if(outer>=4&&Math.max(...by.slice(0,3))-Math.min(...by.slice(0,3))<4)tags.push('outerInnerFlat');
 if(by[a-1]-by[c-1]<3)tags.push('closeTop3');
 for(let i=0;i<5;i++){
  const gap=Math.abs(by[i]-by[i+1]),pair=''+(i+1)+(i+2);
  if(gap<2)tags.push(pair+'Close');
  if(gap>=6)tags.push(pair+'Wide');
  if(by[i+1]-by[i]>=4)tags.push(pair+'OuterLead');
 }
 return {rank,tags};
}
function select(pool){
 const groups=new Map();
 for(const rows of Map.groupBy(pool,r=>r.day).values()){
  const counts=new Map();
  for(const r of rows.slice().sort((a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race)){
   const f=features(r.scores);
   if(!f)continue;
   for(const tag of f.tags){
    if((counts.get(tag)||0)>=20)continue;
    counts.set(tag,(counts.get(tag)||0)+1);
    if(!groups.has(tag))groups.set(tag,[]);
    groups.get(tag).push({...r,rank:f.rank});
   }
  }
 }
 return groups;
}
const period=d=>d<'20261211'?0:d<'20261216'?1:d<'20261220'?2:3;
function score(rows,model,results){
 const x={selected:rows.length,n:0,target:0,hit:0,th:0,pay:0,max:0,capped:0,days:0,plus:0};
 const days=new Map();
 for(const r of rows){
  const picks=model?project(model,r):focusOrders({method:'single'});
  assert.equal(picks.length,10);
  assert.equal(new Set(picks.map(t=>t.join(''))).size,10);
  const result=results.get(key(r));
  if(!result||r.day>='20261216'&&(!result.role||!result.g2))continue;
  assert.deepEqual(r.rank,result.rank);
  const high=result.yen>=2000,hit=picks.some(t=>t.join('')===result.actual.join(''));
  const pay=hit?result.yen:0;
  x.n++;x.target+=+high;x.hit+=+hit;x.th+=+(high&&hit);
  x.pay+=pay;x.max=Math.max(x.max,pay);if(high)x.capped+=Math.min(pay,10000);
  days.set(r.day,(days.get(r.day)||0)+pay-1000);
 }
 x.days=days.size;x.plus=[...days.values()].filter(v=>v>0).length;
 return x;
}
const worst=(a,fn)=>Math.min(...a.map(x=>fn(x)/x.n));
export function auditHole(pool,rows){
 assert.equal(new Set(pool.map(key)).size,pool.length);
 const groups=select(pool),results=new Map(rows.map(r=>[key(r),r]));
 const {models,train}=fit(rows.filter(r=>r.day<'20261206'),2000);
 // One choice prioritizes incidence alone, another the returns on target hits.
 const screens=[],pairs=[];
 for(const [tag,list] of groups){
  const blocks=[0,1,2,3].map(i=>list.filter(r=>period(r.day)===i));
  const early=model=>blocks.slice(0,2).map(a=>score(a,model,results));
  const base=early(null);
  if(!base.every(x=>x.n>=15&&x.days>=4))continue;
  const screen={tag,blocks,base,rate:worst(base,x=>x.target)};
  screens.push(screen);
  for(const model of [null,...models]){
   const sample=model?early(model):base;
   if(sample.every(x=>x.th>=2))pairs.push({...screen,model,quality:worst(sample,x=>x.capped)});
  }
 }
 const byQuality=(a,b)=>b.quality-a.quality||b.rate-a.rate;
 screens.sort((a,b)=>b.rate-a.rate);pairs.sort(byQuality);
 assert(screens.length&&pairs.length);
 // Refit the order frequencies only on training races where boat 1
 // is outside the top three. Keep the same selection and target for all methods.
 const low=screens.find(s=>s.tag==='oneBelow3');
 if(low){
  const conditional=fit(rows.filter(r=>r.day<'20261206'&&r.rank.indexOf(1)>=3),2000);
  const trials=conditional.models.map(model=>{
   const first=low.blocks.slice(0,2).map(a=>score(a,model,results));
   return {model,first,quality:worst(first,x=>x.capped)};
  }).filter(o=>o.first.every(x=>x.th>=2)).sort((a,b)=>b.quality-a.quality);
  const best=trials[0]?.model;
  const current={mode:'boat',orders:focusOrders({method:'single'})};
  const diagnostics=(a,m)=>{
   const sample=a.map(r=>results.get(key(r))).filter(r=>r&&r.yen>=2000&&(r.day<'20261216'||r.role&&r.g2));
   const x=evaluate(sample,m,2000);
   const first=Array(6).fill(0);
   for(const r of sample)first[r.actual[0]-1]++;
   return {n:x.n,h:x.h,first,miss:x.miss,winnerMiss:x.missing[0].boat,order:x.order,one:x.one,more:x.more};
  };
  // Keep the first and third positions represented while adding missing
  // runners-up in baseline ticket order. Each step costs one redundant ticket.
  const swaps=[];
  if(best?.mode==='boat'){
   const picks=best.orders.slice();
   for(const t of current.orders){
    if(picks.some(a=>a[1]===t[1]))continue;
    const old=picks.slice().reverse().find(a=>a.every((b,i)=>t[i]===b||picks.some(q=>q!==a&&q[i]===b)));
    if(!old)continue;
    picks[picks.indexOf(old)]=t;
    assert(best.orders.every(a=>a.every((b,i)=>picks.some(q=>q[i]===b))));
    swaps.push({name:'coverSecond'+(swaps.length+1),mode:'boat',orders:picks.slice()});
   }
  }
  for(const m of [current,best,...swaps].filter(Boolean)){
   console.log('AXIS_HOLE_REFIT '+JSON.stringify({tag:low.tag,train:conditional.train,model:m.name||'current',
    tickets:m.orders.map(t=>t.join('')),scores:low.blocks.map(a=>score(a,m,results)),
    targets:low.blocks.map(a=>diagnostics(a,m))}));
  }
 }
 const winners=[];
 for(const p of pairs){
  const summaries=p.blocks.slice(0,3).map(a=>score(a,p.model,results));
  if(summaries.every(x=>x.pay>=1000*x.n))winners.push({tag:p.tag,model:p.model?.name||'current',
   robust:summaries.every(x=>x.pay-x.max>=1000*x.n),summaries});
 }
 console.log('AXIS_HOLE_PASS '+JSON.stringify({total:winners.length,robust:winners.filter(w=>w.robust).length,
  sample:winners.slice(0,2)}));
 const chosen=[screens.find(s=>s.tag==='current'),screens[0],pairs.find(p=>p.tag===screens[0].tag),pairs[0]].filter(Boolean);
 console.log('AXIS_HOLE_GRID '+JSON.stringify({train,models:models.length,eligible:screens.length,pairs:pairs.length,bestPair:[pairs[0].tag,pairs[0].model?.name||'current'],
  incidence:screens.map(s=>[s.tag,...s.base.map(x=>[x.n,x.target])])}));
 for(const {tag,blocks,model} of new Set(chosen)){
  const metrics=m=>blocks.map(a=>score(a,m,results));
  console.log('AXIS_HOLE_CHOICE '+JSON.stringify({tag,model:model?.name||'current',scores:metrics(model),
   baseline:model?metrics(null):undefined}));
 }
}
if(process.argv.includes('--self-test')){
 const scores=a=>a.map((score,i)=>({boat:i+1,score}));
 const input=scores([24,19,18,12,14,13]);
 assert(features(input).tags.includes('current'));
 assert.equal(features(scores([20,24,16,10,15,15])),null);
 assert.equal(features(scores([1,2,3,4,5,NaN])),null);
 const a=Array.from({length:23},(_,i)=>({day:'20261216',venue:1+(i/12|0),race:i%12+1,deadline:23-i,scores:input}));
 const list=select(a).get('current');
 assert.equal(list.length,20);assert.equal(list.at(-1).deadline,20);
 assert.equal(score(list,null,new Map()).n,0);
 assert.equal(select(a.slice(0,2)).get('current').length,2);
 console.log('Hole screen tests passed');
}
