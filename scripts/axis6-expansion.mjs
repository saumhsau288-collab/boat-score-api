// Morning-only alternatives. Preserve every existing selection, even unsettled rows.
// Fit third-place counts on the preceding day only. From Dec 19 use the actual frozen model.
import assert from 'node:assert/strict';
// Select on morning information only. Missing results never free a slot.
function auditMorningShortlist(period,days,entries,outcomes){
 const tally=list=>{
  const graded=list.map(x=>outcomes.get(x.id)).filter(Boolean);
  return {selected:list.length,n:graded.length,hits:graded.filter(x=>x.hit).length,paid:graded.reduce((s,x)=>s+x.paid,0)};
 };
 for(const mode of ['all','core','deadline','agreement','gap','st']){
  const picked=[],daily={};
  for(const day of days){
   const pool=entries.filter(x=>x.day===day);
   const base=pool.filter(x=>x.k!=='hole'&&(mode!=='gap'||x.k!=='main'||x.gap>=25)&&(mode!=='st'||x.k!=='chaos'||x.st>=1));
   const extra=pool.filter(x=>x.k==='hole'&&(mode==='deadline'||x.common>=2))
    .sort((a,b)=>(mode==='deadline'?0:b.common-a.common)||a.deadline-b.deadline||a.venue-b.venue||a.race-b.race);
   const selected=mode==='all'?pool:mode==='core'?base:base.concat(extra.slice(0,Math.max(0,10-base.length)));
   daily[day]=selected.length;
   picked.push(...selected);
  }
  assert.equal(new Set(picked.map(x=>x.id)).size,picked.length);
  const groups=Object.fromEntries(['main','chaos','hole'].map(k=>[k,tally(picked.filter(x=>x.k===k))]));
  console.log('AXIS_MORNING_SHORTLIST '+JSON.stringify({period,mode,daily,groups,total:tally(picked)}));
 }
}
// Retrospective only. The first failed prefix and unordered coverage are separate axes.
export function diagnoseOrders(actual,final,dedicated,w,percent,yen){
 const pos=list=>list.findIndex(t=>String(t)===String(actual))+1;
 const sameSet=final.some(t=>t.every(b=>actual.includes(b)));
 const prefix=[1,2,3].find(n=>!final.some(t=>t.slice(0,n).every((b,i)=>b===actual[i])))||0;
 assert.equal(prefix===0,!!pos(final));
 const top=pos(w.top20),wide=pos(w.picks);
 assert(!wide||top);
 return [prefix,Number(sameSet),top,wide,pos(dedicated),percent,yen];
}
// Fixed alternatives use only pre-race ticket lists. Protect common tickets and
// the last ticket for every existing winner (and for every exacta in hole).
export function orderSwaps(k,final,a,w){
 const has=(arr,t)=>arr.some(u=>String(u)===String(t));
 const samePair=(u,t)=>u[0]===t[0]&&u[1]===t[1];
 const target=t=>k==='main'?!final.some(u=>u[0]===t[0]):
  k==='chaos'?final.some(u=>u[0]===t[0])&&!final.some(u=>samePair(u,t)):
  final.some(u=>samePair(u,t));
 const out={base:final};
 for(const removal of ['tail','support'])for(const [label,source] of Object.entries({
  wide:w.picks,top:w.top20,dedicated:a,
  reverse:w.top20.filter(t=>final.some(u=>u.every(b=>t.includes(b))))
 })){
  const next=final.slice();
  const pool=source.filter(t=>!has(final,t)&&target(t));
  for(const n of [1,2]){
   const add=pool.shift();
   if(add){
    const options=next.map((u,i)=>({u,i})).filter(({u,i})=>i>=5&&has(final,u)&&!(has(a,u)&&has(w.picks,u))&&
     [...next,add].some((v,j)=>i!==j&&(k==='hole'?samePair(u,v):u[0]===v[0])));
    // Lower reciprocal rank across both source lists is weaker. Break ties by final rank.
    const support=u=>[a,w.top20].reduce((s,list)=>{
     const j=list.findIndex(t=>String(t)===String(u));
     return s+(j<0?0:1/(j+1));
    },0);
    if(removal==='support')options.sort((x,y)=>support(y.u)-support(x.u)||x.i-y.i);
    const i=options.at(-1)?.i??-1;
    if(i>=0)next[i]=add;
   }
   assert.equal(new Set(next.map(String)).size,10);
   assert.equal(next.length,10);
   out[(removal==='support'?'weak_':'')+label+n]=next.slice();
  }
 }
 return out;
}
// Generate exact reversals from the frozen list without consulting the finish.
export function chaosReversals(final,a,w,rank){
 const has=(arr,t)=>arr.some(u=>String(u)===String(t));
 const out={};
 for(const i of [0,1]){
  const pool=final.map((u,j)=>{
   const t=u.slice();
   [t[i],t[i+1]]=[t[i+1],t[i]];
   return {t,j,x:t[i],y:t[i+1]};
  }).filter(({t})=>!has(final,t));
  const filters={
   any:()=>true,better:({x,y})=>rank?.length===6&&rank.indexOf(x)<rank.indexOf(y),
   inside:({x,y})=>x<y,outside:({x,y})=>x>y,
   adjacent:({x,y})=>Math.abs(x-y)===1,
   top20:({t})=>has(w.top20,t)
  };
  for(const [name,test] of Object.entries(filters)){
   const next=final.slice(),locked=new Set();
   const adds=pool.filter(test);
   for(const n of [1,2]){
    while(adds.length){
     const {t,j}=adds.shift();
     if(!has(next,final[j]))continue;
     const drop=next.findLastIndex((u,h)=>h>=5&&h!==j&&!locked.has(h)&&
      !(has(a,u)&&has(w.picks,u))&&[...next,t].some((v,m)=>h!==m&&v[0]===u[0]));
     if(drop<0)continue;
     locked.add(j);locked.add(drop);next[drop]=t;break;
    }
    assert.equal(next.length,10);
    assert.equal(new Set(next.map(String)).size,10);
    out[(i?'23':'12')+'_'+name+n]=next.slice();
   }
  }
 }
 return out;
}
// Keep the original ten where possible. Each floor is a minimum number of
// tickets headed by the second and third evaluation ranks, not boat numbers.
export function chaosHeadFloors(base,rank,ranking){
 assert.equal(rank.slice().sort().join(''),'123456');
 const heads=[rank[1],rank[2]],out={};
 for(const [n,m] of [[3,2],[4,3],[5,3],[5,5],[6,4]]){
  const floor=[n,m],next=base.slice();
  const count=b=>next.filter(t=>t[0]===b).length;
  for(const [i,b] of heads.entries()){
   for(const t of ranking){
    if(count(b)>=floor[i])break;
    if(t[0]!==b||next.some(u=>String(u)===String(t)))continue;
    const j=next.findLastIndex(u=>{
     const k=heads.indexOf(u[0]);
     return k<0||count(u[0])>floor[k];
    });
    assert(j>=0);
    next[j]=t;
   }
  }
  assert(heads.every((b,i)=>count(b)>=floor[i]));
  assert.equal(next.length,10);
  assert.equal(new Set(next.map(String)).size,10);
  out[n+'_'+m]=next;
 }
 return out;
}
// Only one replacement. Retain the 2-3 reversal baseline unless morning
// features support another winner. No finish or payout is available here.
export function headSwitches(base,rank,card,stats,a,w){
 const lead=rank[0],rest=rank.slice(1,3);
 const pt=b=>card?.points?.[b-1],st=b=>card?.st?.[b-1];
 const rate=(b,k)=>{const n=Number(stats?.find(x=>x.boat===b)?.[k]?.winRate);return n>0&&n<=10?n:null;};
 const fast=b=>st(b)!=null&&st(lead)!=null&&st(lead)-st(b)>=2;
 const higher=(b,k)=>rate(b,k)!=null&&rate(lead,k)!=null&&Math.round(100*rate(b,k))-Math.round(100*rate(lead,k))>=50;
 const close=b=>pt(lead)-pt(b)<=5;
 const inside=b=>b<lead,adj=b=>lead===4&&Math.abs(b-lead)===1;
 const rules={close,inside,outer:b=>b>lead,adjacent:adj,fast,
  nation:b=>higher(b,'nationwide'),local:b=>higher(b,'local'),
  innerClose:b=>inside(b)&&close(b),nearFast:b=>adj(b)&&fast(b),
  twoSignals:b=>[close(b),inside(b),fast(b),higher(b,'nationwide'),higher(b,'local')].filter(Boolean).length>=2};
 const has=(list,t)=>list.some(u=>String(u)===String(t));
 const out={};
 for(const [name,test] of Object.entries(rules)){
  const b=rest.find(test);
  for(const [src,source] of [['wide',w.picks],['rank',w.top20]]){
   const next=base.slice(),t=source.find(u=>u[0]===b&&!has(base,u));
   if(t){
    const j=base.findLastIndex((u,i)=>i>=5&&u[0]!==b&&!(has(a,u)&&has(w.picks,u))&&base.some((v,m)=>m!==i&&v[0]===u[0]));
    if(j>=0)next[j]=t;
   }
   assert.equal(next.length,10);assert.equal(new Set(next.map(String)).size,10);
   out[name+'_'+src]={target:b,tickets:next};
  }
 }
 return out;
}
function summarizeSwitch(period,list,outcomes){
 const rows={};
 for(const x of list){
  const y=outcomes.get(x.id),ref=y.swaps['23_any1'][0];
  for(const [name,[target,hit,changed]] of Object.entries(y.switches)){
   const s=rows[name]??=[0,0,0,0,0,0,0];
   s[0]+=+!!target;s[1]+=+changed;s[2]+=+(target===y.finish[0]);s[3]+=+hit;
   s[4]+=+(hit&&!ref);s[5]+=+(!hit&&ref);s[6]+=hit?y.detail[6]:0;
  }
 }
 const ref=list.filter(x=>outcomes.get(x.id).swaps['23_any1'][0]).length;
 for(const s of Object.values(rows))assert.equal(s[3],ref+s[4]-s[5]);
 console.log('AXIS_HEAD_SWITCH '+JSON.stringify({period,n:list.length,ref,rows}));
}
function reportHeadFloors(period,list,outcomes){
 const rows={};
 for(const x of list){
  const y=outcomes.get(x.id);
  for(const [name,[hit,changed]] of Object.entries(y.swaps)){
   if(!name.startsWith('head_'))continue;
   const s=rows[name]??=[0,0,0,0,0,0,0];
   const ref=y.swaps['23_any1'][0];
   s[0]+=+changed;s[1]+=+hit;s[2]+=+(hit&&!y.hit);s[3]+=+(!hit&&y.hit);
   s[4]+=+(hit&&!ref);s[5]+=+(!hit&&ref);s[6]+=hit?y.detail[6]:0;
  }
 }
 console.log('AXIS_HEAD_FLOORS '+JSON.stringify({period,n:list.length,rows}));
}
function reportSwaps(period,k,list,outcomes){
 const rows={};
 for(const x of list){
  const y=outcomes.get(x.id);
  for(const [name,[hit,changed]] of Object.entries(y.swaps)){
   const s=rows[name]??={changed:0,hits:0,gain:0,loss:0,paid:0};
   s.changed+=+changed;s.hits+=+hit;s.gain+=+(hit&&!y.hit);s.loss+=+(!hit&&y.hit);
   if(hit)s.paid+=y.detail[6];
  }
 }
 for(const s of Object.values(rows))assert.equal(s.hits,rows.base.hits+s.gain-s.loss);
 console.log('AXIS_ORDER_SWAPS '+JSON.stringify({period,k,n:list.length,rows}));
}
// Pre-race screens. Select first, then grade. Compare each change to agreement alone.
// Freeze the Dec 20 research candidate. Compare on identical races, never fill
// a vacant slot after a missing result, and keep each JST day separate.
// Exploratory Dec 20 rules, frozen separately from 704. No results enter refine.
// P: protect top-three reversals corroborated by the specialist.
// S: consider a missing national and local leader by reversing first and second.
// L: back an uncovered score leader with local win rate then motor top-two rate.
// M: control using the highest ranked ticket for that same score leader.
function refine({a,w,b,rank,k,pts,boats},mode){
 const next=b.slice(),flip=t=>t[1]+t[0]+t[2],rev=t=>t[0]+t[2]+t[1];
 const put=t=>{
  if(!t||next.includes(t)||next.some(u=>!b.includes(u)))return;
  const j=next.findLastIndex((u,i)=>i>=5&&!w.slice(0,3).includes(u)&&!(a.includes(u)&&w.includes(u))&&next.some((v,m)=>i!==m&&v[0]===u[0]));
  if(j>=0)next[j]=t;
 };
 if(k==='chaos'&&mode.includes('P'))put(w.slice(0,3).find(t=>!b.includes(t)&&rank.slice(0,3).includes(t)&&b.includes(rev(t))&&a.includes(flip(t))));
 if(k==='chaos'&&mode.includes('S')){
  const top=i=>boats.filter(x=>+x[i]>0).sort((a,b)=>b[i]-a[i])[0]?.[0];
  const h=top(1);
  if(h&&h===top(2)&&!b.some(t=>+t[0]===h))put(b.map(flip).find(t=>+t[0]===h));
 }
 if(k==='main'&&pts&&mode.includes('M')){
  const h=pts.indexOf(Math.max(...pts))+1;
  if(!b.some(t=>+t[0]===h))put(rank.find(t=>+t[0]===h));
 }
 if(k==='main'&&pts&&mode.includes('L')){
  const h=pts.indexOf(Math.max(...pts))+1;
  if(!b.some(t=>+t[0]===h)){
   const best=(i,exclude)=>boats.filter(x=>!exclude.includes(x[0])&&+x[i]>0).sort((a,b)=>b[i]-a[i])[0]?.[0];
   const second=best(2,[h]),third=best(3,[h,second]);
   if(second&&third)put(''+h+second+third);
  }
 }
 return next;
}
// Exploratory comparisons against frozen PSL. Generate tickets before
// grouping by low-hit days. Only morning features enter the exchange.
function alternatives({a,w,b,rank,k,pts,boats},n){
 const out={};
 function swap(name,t){
  const copy=n.slice();
  const j=n.findLastIndex((u,i)=>i>=5&&b.includes(u)&&!(a.includes(u)&&w.includes(u))&&n.some((v,m)=>i!==m&&v[0]===u[0]));
  if(j>=0&&t&&!n.includes(t))copy[j]=t;
  out[name]=copy;
 }
 if(k==='main'&&n.every(t=>t[0]==='1')){
  swap('rotate',n[0][2]+n[0].slice(0,2));
  swap('flip',n[0][1]+n[0][0]+n[0][2]);
  swap('rotateSecond',n[1][2]+n[1].slice(0,2));
 }
 if(k==='chaos'&&boats.length===6&&boats.every(x=>+x[3]>0)){
  const [x,y,z]=boats.slice().sort((a,b)=>b[3]-a[3]||a[0]-b[0]).map(x=>String(x[0]));
  swap('motor',x+y+z);
  if(n.some(t=>t[0]===y))swap('motorFlip',y+x+z);
 }
 if(k==='hole'){
  const pool=rank.slice(0,20).filter(t=>!n.includes(t)&&n.some(u=>u.slice(0,2)===t.slice(0,2)));
  swap('third',pool[0]);
  swap('wide',w.find(t=>pool.includes(t)));
  swap('six',pool.find(t=>t[2]==='6'));
  swap('newBoat',pool.find(t=>n.every(u=>!u.includes(t[2]))));
 }
 return out;
}
const coverageModes=['rotate','flip','rotateSecond','motor','motorFlip','third','wide','six','newBoat','combined'];
function coverageAudit(period,chosen,rows){
 const tally=(list,name)=>list.reduce((s,r)=>{
  const v=r.coverage[name];
  s.n++;s.base+=+r.base;s.hits+=+v.hit;s.changed+=+v.changed;
  s.gain+=+(v.hit&&!r.base);s.loss+=+(!v.hit&&r.base);
  if(r.base)s.basePaid+=r.yen;
  if(v.hit)s.paid+=r.yen;
  s.prefix[r.prefix]++;
  return s;
 },{n:0,base:0,hits:0,changed:0,gain:0,loss:0,basePaid:0,paid:0,prefix:[0,0,0,0]});
 const modes=Object.fromEntries(coverageModes.map(m=>[m,tally(rows,m)]));
 const days=Object.fromEntries([...Map.groupBy(chosen,x=>x.day)].map(([day,list])=>
  [day,{selected:list.length,...tally(rows.filter(r=>r.day===day),'combined')}]));
 const groups=Object.fromEntries(['main','chaos','hole'].map(k=>[k,tally(rows.filter(r=>r.k===k),'combined')]));
 const low=rows.filter(r=>days[r.day].base*10<=6*days[r.day].n);
 const changes=rows.filter(r=>r.coverage.combined.hit!==r.base).map(r=>[r.id,r.k,r.base?-1:1,r.yen]);
 console.log('AXIS_COVERAGE_TEST '+JSON.stringify({period,modes,days,groups,low:tally(low,'combined'),changes}));
}
// Exploratory Dec 20 trial. Compare against motorFlip + newBoat, not the live worker.
function nextOrders({k,pts,a,w,rank,boats},p,b){
 const out={};
 const lead=pts?pts.indexOf(Math.max(...pts))+1:0;
 const hasPair=t=>p.some(u=>u.slice(0,2)===t.slice(0,2));
 const put=(name,t,j)=>{
  const list=p.slice();
  if(j>=0&&t&&!p.includes(t))list[j]=t;
  out[name]=list;
 };
 if(k==='main'&&lead>=4){
  // Reuse only the prior outside-head correction. Leave original consensus intact.
  const j=p.findIndex(t=>!b.includes(t)&&+t[0]===lead);
  const t=p.find(u=>u[0]==='1'&&'23'.includes(u[1]));
  if(t){
   const h=t[1];
   put('innerCycle',h+t[2]+'1',j);
   put('innerFlip',h+'1'+t[2],j);
   put('innerRank',rank.find(u=>u[0]===h),j);
   put('innerOuter',h+lead+'1',j);
   put('innerRun',h+(+h+1)+(+h+2),j);
   put('innerPosition',+h+2===lead?h+(+h+1)+lead:h+lead+'1',j);
   put('innerStrength',pts[h-1]>pts[0]?h+(+h+1)+(+h+2):h+'1'+(+h+1),j);
   put('innerNeighbor',h+'1'+(+h+1),j);
  }
 }
 if(k==='chaos'){
  const j=p.findLastIndex((u,i)=>i>=5&&b.includes(u)&&!(a.includes(u)&&w.includes(u))&&p.some((v,m)=>i!==m&&u[0]===v[0]));
  const missing=t=>!hasPair(t)&&p.some(u=>u[0]===t[0]);
  put('secondRank',rank.slice(0,20).find(missing),j);
  put('secondWide',w.find(missing),j);
  put('secondReverse',p.map(u=>u[0]+u[2]+u[1]).find(missing),j);
  put('secondCycle',p.map(u=>u[1]+u[2]+u[0]).find(missing),j);
  const adj=p.map(u=>u[1]+u[2]+u[0]).find(t=>missing(t)&&+t[1]===+t[0]+1);
  put('secondAdjacent',adj,j);
  // The outside neighbor is one slot beyond the leader in the zero-based points array.
  const edge=rank.find(t=>missing(t)&&+t[0]===lead&&+t[1]===lead+1);
  put('secondEdge',edge,j);
  if(edge&&lead>1&&lead<6){
   const ticket=''+lead+(lead+1)+'1';
   const jj=p.findLastIndex((u,i)=>i>=5&&b.includes(u)&&!(a.includes(u)&&w.includes(u))&&p.some((v,m)=>i!==m&&u.slice(0,2)===v.slice(0,2)));
   put('protectedEdge',ticket,jj);
   if(p.includes('1'+lead+(lead+1)))put('cycleEdge',ticket,jj);
   if(pts[lead]>=Math.max(...pts.filter((_,i)=>i!==0&&i!==lead-1)))put('strongEdge',ticket,jj);
   if(pts[lead]>=pts[0])put('outerAboveOne',ticket,jj);
  }
  put('secondEdgeOne',edge&&lead>1?''+lead+(lead+1)+'1':null,j);
 }
 return out;
}
function auditInside(period,chosen,rows){
 const summarize=(list,mode)=>list.reduce((s,r)=>{
  const v=r.inside[mode];
  const hit=v?.hit??r.coverage.combined.hit;
  const base=r.coverage.combined.hit;
  s.n++;s.changed+=+(v?.changed??false);s.hits+=+hit;s.base+=+base;
  s.gain+=+(hit&&!base);s.loss+=+(!hit&&base);
  if(hit)s.paid+=r.yen;
  if(base)s.basePaid+=r.yen;
  s.prefix[r.inside.prefix]++;
  return s;
 },{n:0,base:0,hits:0,changed:0,gain:0,loss:0,basePaid:0,paid:0,prefix:[0,0,0,0]});
 const names=new Set(rows.flatMap(r=>Object.keys(r.inside)));
 names.delete('prefix');names.add('joint');
 const modes=Object.fromEntries([...names].map(m=>[m,summarize(rows,m)]));
 const groups=Object.fromEntries(['main','chaos','hole'].map(k=>[k,summarize(rows.filter(r=>r.k===k),'joint')]));
 const days=Object.fromEntries([...Map.groupBy(chosen,x=>x.day)].map(([day,list])=>
  [day,{selected:list.length,...summarize(rows.filter(r=>r.day===day),'joint')}]));
 const changes=rows.filter(r=>r.inside.joint.changed).map(r=>[r.id,r.inside.joint.drop,r.inside.joint.add,
   +r.inside.joint.hit-Number(r.coverage.combined.hit)]);
 assert.equal(modes.joint.hits,modes.joint.base+modes.joint.gain-modes.joint.loss);
 console.log('AXIS_INSIDE_TRIAL '+JSON.stringify({period,modes,groups,days,changes}));
}
// Freeze exploratory pair repairs separately from the prior inside trial.
// Only morning ranks and tickets may enter this function.
function placeTests({k,rank,a,w,pts},v){
 const choices={};
 if(k==='main'||!pts)return choices;
 const same=(t,i)=>v.some(u=>u.slice(0,i)===t.slice(0,i));
 const pool=rank.slice(0,20).filter(t=>!v.includes(t));
 const missing=t=>same(t,1)&&!same(t,2);
 const reverse=t=>t[0]+t[2]+t[1];
 const support=t=>v.filter(u=>t[0]===u[0]&&t[2]===u[2]).length;
 const top=pool.filter(missing);
 const lead=pts.indexOf(Math.max(...pts))+1;
 const outer=lead+1;
 const inner=top.filter(t=>t[0]==='1'&&'23'.includes(t[1]));
 const picks={
  next:inner.find(t=>+t[2]===outer),
  nextStrong:inner.find(t=>+t[2]===outer&&pts[outer-1]>=pts[+t[1]-1]),
  nextOrLead:inner.find(t=>+t[2]===outer)??inner.find(t=>+t[2]===lead),
  nextOrBest:inner.find(t=>+t[2]===outer)??inner[0],
  bestOuter:inner.filter(t=>+t[2]>=4).sort((a,b)=>pts[b[2]-1]-pts[a[2]-1])[0],
  reverseTop:rank.find(t=>missing(t)&&v.includes(reverse(t))&&t[2]==='1'&&+t[0]>1),
  strongReverse:v.map(reverse).findLast(t=>missing(t)&&t[2]==='1'&&Math.max(pts[t[0]-1],pts[t[1]-1])>=pts[0]),
  pair:top[0],third:pool.find(t=>same(t,2)),reverse:rank.filter(missing).find(t=>v.includes(reverse(t))),
  consensus:top.find(t=>support(t)>=2),
  strong:top.find(t=>+t[2]===pts.indexOf(Math.max(...pts))+1),
  inside:top.find(t=>+t[1]<=3&&+t[2]>=4),
  leader:pool.find(t=>t[0]==='1'&&same(t,2)),
  highThird:pool.find(t=>same(t,2)&&rank.indexOf(t)<5),
  innerReverse:v.map(reverse).find(t=>missing(t)&&+t[0]>1&&t[2]==='1'),
  lastReverse:v.map(reverse).findLast(t=>missing(t)&&t[2]==='1')
 };
 const droppable=v.filter(t=>!(a.includes(t)&&w.includes(t))&&rank.indexOf(t)>=3);
 const weak=list=>list.slice().sort((x,y)=>rank.indexOf(y)-rank.indexOf(x))[0];
 const original=droppable.filter(t=>a.includes(t)||w.includes(t));
 const drops={orig:weak(original.filter(t=>v.some(u=>t!==u&&t[0]===u[0]))),weak:weak(droppable),dup:weak(droppable.filter(t=>v.some(u=>u!==t&&u[0]===t[0]))),pair:weak(droppable.filter(t=>v.some(u=>u!==t&&u.slice(0,2)===t.slice(0,2))))};
 for(const [name,add] of Object.entries(picks))for(const [label,drop] of Object.entries(drops)){
  choices[name+'_'+label]=add&&drop?v.map(u=>u===drop?add:u):v;
 }
 return choices;
}
function evaluatePlaces(input,v,actual){
 const options=placeTests(input,v);
 const selected=input.k==='chaos'?options.nextStrong_pair:options.lastReverse_weak;
 // Never remove the last ticket for a previously covered winner.
 const joint=selected&&v.every(u=>selected.some(t=>t[0]===u[0]))?selected:v;
 const prefix=list=>[1,2,3].find(i=>!list.some(t=>t.startsWith(actual.slice(0,i))))||0;
 const variants={};
 for(const [name,list] of Object.entries({...options,joint})){
  assert.equal(list.length,10);
  assert.equal(new Set(list).size,10);
  assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
  const add=list.filter(t=>!v.includes(t));
  assert(add.length<=1);
  variants[name]={hit:list.includes(actual),add:add[0],drop:v.find(t=>!list.includes(t))};
 }
 return {before:prefix(v),after:prefix(joint),variants,orders:joint};
}
function reportPlaces(period,chosen,rows){
 const stats=(list,name='joint')=>{
  const s={n:list.length,changed:0,base:0,hits:0,gain:0,loss:0,basePaid:0,paid:0};
  for(const r of list){
   const base=r.inside.joint.hit,v=r.place.variants[name];
   const hit=v?.hit??base;
   s.changed+=Number(!!v?.add);s.base+=+base;s.hits+=+hit;
   s.gain+=+(hit&&!base);s.loss+=+(!hit&&base);
   if(hit)s.paid+=r.yen;
   if(base)s.basePaid+=r.yen;
  }
  assert.equal(s.base+s.gain-s.loss,s.hits);
  return s;
 };
 const groups={};
 for(const k of ['main','chaos','hole']){
  const list=rows.filter(r=>r.k===k);
  const counts=key=>[0,1,2,3].map(i=>list.filter(r=>r.place[key]===i).length);
  groups[k]={...stats(list),before:counts('before'),after:counts('after')};
  const modes=[...new Set(list.flatMap(r=>Object.keys(r.place.variants)))];
  // Compact controls: exchanged, gained, lost, payout delta.
  const controls=Object.fromEntries(modes.map(name=>{
   const s=stats(list,name);
   return [name,[s.changed,s.gain,s.loss,s.paid-s.basePaid]];
  }));
  console.log('AXIS_PLACE_CONTROLS '+JSON.stringify({period,k,controls}));
 }
 const days=Object.fromEntries([...Map.groupBy(chosen,x=>x.day)].map(([day,list])=>
  [day,{selected:list.length,...stats(rows.filter(r=>r.day===day))}]));
 const changes=rows.filter(r=>r.place.variants.joint.add).map(r=>{
  const v=r.place.variants.joint;
  return [r.id,v.drop,v.add,+v.hit-Number(r.inside.joint.hit)];
 });
 console.log('AXIS_PLACE_TRIAL '+JSON.stringify({period,total:stats(rows),groups,days,changes}));
}
// Diagnostic only. Decide all exchanges before grouping days by realized accuracy.
// Suffix 1 retains each winner, suffix 2 retains each ordered first-second pair.
function depthOptions({k,rank,a,w},p){
 const out={};
 if(k==='main')return out;
 const has=(t,n)=>p.some(u=>u.slice(0,n)===t.slice(0,n));
 const flip=t=>t[1]+t[0]+t[2];
 const heads=t=>'23'.includes(t[0])&&t[1]==='1'&&!has(t,1);
 const third=t=>!p.includes(t)&&has(t,2);
 const band=rank.slice(20,40).filter(t=>!p.includes(t));
 const adds={
  bandFlip:band.find(t=>heads(t)&&p.includes(flip(t))),
  bandHead:band.find(heads),
  bandThird:band.find(third),
  bandPair:band.find(t=>has(t,1)&&!has(t,2)),
  bandBacked:band.find(t=>a.includes(t)),
  bandReverse:band.find(t=>p.includes(t[0]+t[2]+t[1])),
  bandMiddle:band.find(t=>t[0]==='2'&&has(t,1)&&!has(t,2)),
  specialist:a.find(t=>!p.includes(t)),
  restore:a.find(t=>!p.includes(t)&&p.includes(flip(t))),
  rotate:a.find(t=>!p.includes(t)&&p.some(u=>[...u].sort().join('')===[...t].sort().join(''))),
  flip:p.map(flip).find(heads),
  rankedFlip:rank.find(t=>heads(t)&&p.includes(flip(t))),
  inside:rank.find(heads),
  wideThird:w.find(third),
  topThird:rank.slice(0,10).find(third),
  bothThird:rank.slice(0,10).find(t=>third(t)&&w.includes(t)),
  topThree:rank.slice(0,3).find(t=>third(t)&&w.includes(t))
 };
 const candidates=p.filter(t=>!(a.includes(t)&&w.includes(t))&&rank.indexOf(t)>=3);
 for(const [key,add] of Object.entries(adds)){
  for(const size of [1,2]){
   const possible=candidates.filter(t=>p.some(u=>u!==t&&u.slice(0,size)===t.slice(0,size)));
   const drop=possible.sort((x,y)=>rank.indexOf(y)-rank.indexOf(x))[0];
   out[key+size]=add&&drop?p.map(t=>t===drop?add:t):p;
  }
 }
 return out;
}
// 40 -> 20 -> 10 research. Strict starts from raw ranks, specialist includes
// both pre-existing lists, mixed additionally protects the prior band orders.
// Keep variants are filters of that benchmark, not independent forecasts.
function fortyPlans({rank,a,w},base){
 const unique=list=>[...new Set(list)];
 const top=rank.slice(0,40);
 const specialist=unique([...a,...w,...rank]).slice(0,40);
 const mixed=unique([...base,...a,...w,...rank]).slice(0,40);
 // Keep the best ticket per first-second pair, then fill by support.
 const pair=t=>t.slice(0,2);
 // Fixed exploratory rank bonus per supporting list; no outcomes in selection.
 const priority=t=>rank.indexOf(t)-12*Number(a.includes(t))-12*Number(w.includes(t));
 function reduce(pool,seed){
  const sorted=pool.slice().sort((x,y)=>priority(x)-priority(y));
  const reps=sorted.filter((t,i)=>sorted.findIndex(u=>pair(u)===pair(t))===i);
  return unique([...seed,...reps,...sorted]).slice(0,20);
 }
 const out={};
 for(const [key,pool] of Object.entries({strict:top,specialist,mixed})){
  const anchors=base.filter(t=>pool.includes(t));
  const supported=pool.filter(t=>a.includes(t)||w.includes(t)).sort((x,y)=>priority(x)-priority(y));
  const backed=reduce(pool,supported);
  out[key+'Support']=[pool,backed,backed.slice().sort((x,y)=>priority(x)-priority(y)).slice(0,10)];
  const mid=reduce(pool,[]);
  const sorted=mid.slice().sort((x,y)=>priority(x)-priority(y));
  out[key+'Score']=[pool,mid,sorted.slice(0,10)];
  if(key==='specialist')continue;
  const wide=reduce(pool,anchors);
  const rest=wide.filter(t=>!anchors.includes(t)).sort((x,y)=>priority(x)-priority(y));
  out[key+'Keep']=[pool,wide,anchors.concat(rest).slice(0,10)];
  // At most one exchange in the mixed pool. Keep all prior winner lanes.
  const drop=anchors.findLast(t=>!(a.includes(t)&&w.includes(t))&&rank.indexOf(t)>=3&&
   anchors.some(u=>u!==t&&pair(u)===pair(t)));
  const swap=t=>anchors.length===10&&drop&&t?anchors.map(u=>u===drop?t:u):anchors.concat(rest).slice(0,10);
  const available=rest.filter(t=>anchors.some(u=>u[0]===t[0])&&!anchors.some(u=>pair(u)===pair(t)));
  out[key+'Pair']=[pool,wide,swap(available[0])];
  out[key+'Reverse']=[pool,wide,swap(available.find(t=>anchors.includes(t[0]+t[2]+t[1])))];
  out[key+'Third']=[pool,wide,swap(rest.find(t=>anchors.some(u=>pair(u)===pair(t))&&w.includes(t)))];
 }
 return out;
}
// Fixed order for disjoint reporting: one transposition before a three-cycle.
const moves={swap12:'102',swap23:'021',swap13:'210',left:'120',right:'201'};
const tripleKey=t=>[...t].sort().join('');
const permute=(t,order)=>[...order].map(i=>t[i]).join('');
function reorderTrials({a,w,rank},p,size,sameSource){
 const out={};
 const weak=p.filter(t=>!(a.includes(t)&&w.includes(t))&&rank.indexOf(t)>=3&&
  p.some(u=>u!==t&&u.slice(0,size)===t.slice(0,size))&&p.some(u=>u!==t&&tripleKey(u)===tripleKey(t)))
  .sort((x,y)=>rank.indexOf(y)-rank.indexOf(x));
 for(const [name,order] of Object.entries(moves)){
  const options=p.map(t=>permute(t,order)).filter(t=>!p.includes(t))
   .sort((x,y)=>rank.indexOf(x)-rank.indexOf(y));
  const add=sameSource?options.find(t=>weak.some(u=>permute(u,order)===t)):options[0];
  const drop=weak.find(t=>sameSource?permute(t,order)===add:permute(t,order)!==add);
  for(const mode of ['all','higher','backed']){
   const accept=add&&drop&&(mode==='all'||(mode==='higher'?rank.indexOf(add)<rank.indexOf(drop):a.includes(add)||w.includes(add)));
   out[(sameSource?'replace':size===2?'pair':'head')+'_'+name+'_'+mode]=accept?p.map(t=>t===drop?add:t):p;
  }
 }
 return out;
}
function reorderAnalysis(input,p,actual){
 const base=p.includes(actual);
 const tags=base?[]:Object.entries(moves).filter(([,order])=>p.some(t=>permute(t,order)===actual)).map(([name])=>name);
 assert.equal(tags.length>0,!base&&p.some(t=>tripleKey(t)===tripleKey(actual)));
 const trials={};
 for(const [size,sameSource] of [[1,false],[2,false],[1,true]]){
  for(const [key,list] of Object.entries(reorderTrials(input,p,size,sameSource))){
   assert.equal(list.length,10);
   assert.equal(new Set(list).size,10);
   assert.deepEqual(new Set(list.map(tripleKey)),new Set(p.map(tripleKey)));
   assert(p.every(t=>list.some(u=>u.slice(0,size)===t.slice(0,size))));
   const changed=list.filter(t=>!p.includes(t)).length;
   assert(changed<=1);
   trials[key]={changed,hit:list.includes(actual)};
  }
 }
 return {base,tags,trials};
}
function reportReorders(period,rows){
 const results={};
 const misses=[];
 for(const r of rows){
  const {base,tags,trials}=r.depth.forty.reorder;
  assert.equal(base,r.depth.forty.result.holeOnly.hit);
  if(tags.length)misses.push([r.id,r.k,tags[0],tags]);
  for(const [key,{changed,hit}] of Object.entries(trials)){
   const a=results[key]??=[0,0,0,0];
   const delta=Number(hit)-Number(base);
   a[0]+=changed;a[1]+=+(delta>0);a[2]+=+(delta<0);a[3]+=delta*r.yen;
  }
 }
 console.log('AXIS_REORDER '+JSON.stringify({period,n:rows.length,misses,fields:['changed','gain','loss','paidDelta'],results}));
}
// Dec 21 exploratory trials. Select at most one change using morning data.
// Zero/missing ST, motor or rate cannot establish an advantage.
export function chaosSignals({pts,boats,rank,a,w},p){
 const by=new Map(boats.map(x=>[String(x[0]),x]));
 const gap=(x,y,i)=>{
  const u=Number(by.get(x)?.[i]),v=Number(by.get(y)?.[i]);
  if(!(u>0&&v>0))return 0;
  return i===4?Math.round(v*100)-Math.round(u*100):Math.round((u-v)*100)/100;
 };
 const tests={
  points:(x,y)=>pts[x-1]-pts[y-1]>=5,
  start:(x,y)=>gap(x,y,4)>=2,
  motor:(x,y)=>gap(x,y,3)>=5,
  national:(x,y)=>gap(x,y,1)>=0.5,
  local:(x,y)=>gap(x,y,2)>=0.5
 };
 if(!Array.isArray(pts)||pts.length!==6||!pts.every(Number.isFinite))return {};
 const candidates=[];
 for(const t of p)for(const [i,j] of [[0,1],[1,2],[0,2]]){
  const x=t[j],y=t[i],u=t.split('');
  u[i]=x;u[j]=y;
  const add=u.join('');
  if(p.includes(add))continue;
  const votes=Object.keys(tests).filter(key=>tests[key](x,y));
  candidates.push({t,add,votes,adjacent:Math.abs(x-y)===1});
 }
 candidates.sort((a,b)=>b.votes.length-a.votes.length||rank.indexOf(a.add)-rank.indexOf(b.add));
 const rules={};
 for(const key of Object.keys(tests))rules[key]=c=>c.votes.includes(key);
 rules.majority=c=>c.votes.length>=3;
 rules.adjacent=c=>c.adjacent&&c.votes.length>=2;
 rules.backed=c=>c.votes.length>=2&&(a.includes(c.add)||w.includes(c.add));
 const out={};
 for(const [name,test] of Object.entries(rules)){
  const c=candidates.find(test);
  for(const mode of ['rotate','cover']){
   const drop=c&&(mode==='rotate'?c.t:p.findLast((t,i)=>i>=5&&t!==c.t&&!(a.includes(t)&&w.includes(t))&&
    p.some(u=>u!==t&&u[0]===t[0])&&p.some(u=>u!==t&&tripleKey(u)===tripleKey(t))));
   out[name+'_'+mode]=drop?p.map(t=>t===drop?c.add:t):p;
  }
 }
 // Retain every winner and ordered pair when adding a new combination.
 const pair=t=>t.slice(0,2),hasPair=t=>p.some(u=>pair(u)===pair(t));
 const lead=pts.indexOf(Math.max(...pts))+1;
 const addOne=(key,t)=>{
  const drop=t&&p.findLast((u,i)=>i>=5&&!(a.includes(u)&&w.includes(u))&&
    p.some(v=>v!==u&&pair(v)===pair(u)));
  out[key]=drop?p.map(u=>u===drop?t:u):p;
 };
 const fresh=rank.filter(t=>!p.some(u=>tripleKey(t)===tripleKey(u)));
 const third=fresh.filter(t=>hasPair(t));
 const edge=fresh.filter(t=>+t[0]===lead&&+t[1]===lead+1&&p.some(u=>u[0]===t[0]));
 addOne('rankThird',third[0]);
 addOne('wideThird',third.find(t=>w.includes(t)));
 addOne('nearThird',third.find(t=>Math.abs(t[1]-t[2])===1));
 addOne('edgeSecond',edge[0]);
 addOne('edgeInside',edge.find(t=>+t[2]===lead-1));
 for(const [name,test] of Object.entries(tests)){
  const better=third.find(t=>p.filter(u=>pair(u)===pair(t)).every(u=>test(t[2],u[2])));
  addOne('third_'+name,better);
  // Replace a weaker third only within the same ordered pair.
  const remove=better&&p.findLast(u=>pair(u)===pair(better)&&!(a.includes(u)&&w.includes(u)));
  out['direct_'+name]=remove?p.map(u=>u===remove?better:u):p;
  const extra=better&&p.filter(u=>pair(u)===pair(better)).length>=2;
  out['duplicate_'+name]=extra?out['direct_'+name]:p;
  addOne('edge_'+name,edge.find(t=>p.filter(u=>u[0]===t[0]).some(u=>test(t[1],u[1]))));
 }
 return out;
}
// Exploratory only. Never consult the finish order when selecting tickets.
export function chaosPairTests({a,w,rank,pts,boats},original,t){
 const out={};
 const hasHead=h=>t.some(u=>u[0]===h);
 const hasPair=x=>t.some(u=>u.slice(0,2)===x.slice(0,2));
 const lead=String(pts.indexOf(Math.max(...pts))+1);
 const next=String(+lead+1);
 const stats=b=>boats.find(x=>String(x[0])===b)??[];
 const order=rank.filter(u=>!hasPair(u));
 const heads=order.filter(u=>!hasHead(u[0]));
 const seconds=order.filter(u=>hasHead(u[0]));
 const edge=seconds.filter(u=>u[0]===lead&&u[1]===next);
 const reversed=x=>x[1]+x[0]+x[2];
 const under=u=>t.includes(reversed(u));
 const outer=seconds.filter(u=>u[0]===lead&&+u[1]>+lead);
 const best=(list,i)=>list.filter(u=>+stats(u[1])[i]>0).sort((x,y)=>stats(y[1])[i]-stats(x[1])[i])[0];
 const st=b=>stats(b)?.[4];
 const inside=String(+lead-1);
 const attack=st(inside)>0&&st(lead)>0&&Math.round(100*st(inside))-Math.round(100*st(lead))>=3;
 const strong=stats(lead)?.[3]>0&&stats(next)?.[3]>0&&stats(lead)[3]>=stats(next)[3];
 const follow=edge.find(u=>u[2]==='1');
 const swap=heads.find(u=>u[0]===next&&u[1]===lead&&u[2]==='1');
 const options={
  attackFollow:attack&&follow,attackFlip:attack&&swap,
  attackMotor:attack&&strong&&follow,
  attackSplit:attack&&stats(lead)?.[3]>0&&stats(next)?.[3]>0&&(strong?follow:swap),
  headRank:heads[0],headFlip:heads.find(under),
  headAdjacent:heads.find(u=>Math.abs(+u[0]-lead)===1&&under(u)),
  headNeighbor:heads.find(u=>u[0]===next&&u[1]===lead&&u[2]==='1'),
  headInner:heads.find(u=>'23'.includes(u[0])&&u[1]==='1'&&under(u)),
  pairRank:seconds[0],pairWide:w.find(u=>seconds.includes(u)),
  edgeRank:edge[0],edgeOne:edge.find(u=>u[2]==='1'),
  edgeThree:edge.find(u=>+u[2]===+lead-1),
  edgeRun:outer.find(u=>u[2]===next),
  edgeLocal:best(outer,2),edgeMotor:best(outer,3),
  edgeReverse:edge.find(u=>t.includes(u[0]+u[2]+u[1]))
 };
 const canDrop=(u,i)=>original.includes(u)&&!(a.includes(u)&&w.includes(u))&&rank.indexOf(u)>=3&&
  t.some((v,m)=>m!==i&&u.slice(0,2)===v.slice(0,2));
 for(const [name,add] of Object.entries(options)){
  const drops=t.filter(canDrop);
  const key=tripleKey;
  const safe=drops.filter(u=>add&&key(u)!==key(add)).sort((x,y)=>rank.indexOf(y)-rank.indexOf(x));
  for(const [mode,drop] of [['keepSet',safe[0]],['tail',drops.at(-1)],['weak',drops.slice().sort((x,y)=>rank.indexOf(y)-rank.indexOf(x))[0]]]){
   out[name+'_'+mode]=add&&drop?t.map(u=>u===drop?add:u):t;
  }
 }
 return out;
}
export function chaosMidTests(input,p,z){
 const {rank,a,w}=input;
 const [pool,mid]=fortyPlans(input,p).mixedKeep;
 const key=tripleKey;
 const support=x=>Number(a.includes(x))+Number(w.includes(x));
 const priority=x=>rank.indexOf(x)-12*support(x);
 const open=mid.filter(x=>!z.includes(x)&&support(x)&&!p.includes(x)).sort((x,y)=>priority(x)-priority(y));
 const options={
  backed:open[0],
  topTen:open.find(x=>rank.indexOf(x)<10),
  flip:open.find(x=>z.includes(x[1]+x[0]+x[2])),
  sameThree:open.find(x=>z.some(y=>key(x)===key(y))),
  newTopPair:open.find(x=>rank.indexOf(x)<10&&!z.some(y=>x.slice(0,2)===y.slice(0,2))),
  newPair:open.find(x=>!z.some(y=>x.slice(0,2)===y.slice(0,2))),
 };
 const out={};
 for(const [mode,min,supportLimit] of [['pair',2,1],['winner',1,1],['single',2,2],['double',3,2]]){
  const size=min===1?1:2;
  const drops=z.filter(x=>p.includes(x)&&support(x)<supportLimit&&rank.indexOf(x)>=3&&
   z.filter(y=>x.slice(0,size)===y.slice(0,size)).length>=Math.max(min,2)).sort((x,y)=>priority(y)-priority(x));
  for(const [name,add] of Object.entries(options)){
  const drop=drops[0];
  out[mode+"_"+name]=add&&drop&&priority(add)<priority(drop)?z.map(x=>x===drop?add:x):z;
 }
 }
 return {pool,mid,out};
}
function scoreMid(input,p,z,actual){
 const {pool,mid,out}=chaosMidTests(input,p,z);
 const miss=[1,2,3].find(n=>!z.some(x=>x.startsWith(actual.slice(0,n))))||0;
 const stage=mid.includes(actual)?'mid':pool.includes(actual)?'poolOnly':'outside';
 const results={};
 for(const [name,t] of Object.entries(out)){
  assert.equal(t.length,10);
  assert.equal(new Set(t).size,10);
  assert(t.every(x=>/^[1-6]{3}$/.test(x)&&new Set(x).size===3));
  assert(t.filter(x=>!z.includes(x)).length<=1);
  const add=t.find(x=>!z.includes(x)),drop=z.find(x=>!t.includes(x));
  if(add)assert(mid.includes(add)&&p.includes(drop));
  if(name.startsWith('double_')&&add){
   assert(t.filter(x=>x.slice(0,2)===drop.slice(0,2)).length>=2);
   assert(z.every(x=>t.some(y=>y.slice(0,2)===x.slice(0,2))));
  }
  results[name]={hit:t.includes(actual),add,drop};
 }
 return {miss,stage,results};
}
function reportChaosMid(period,rows){
 const methods={},changes=[],miss=[0,0,0,0],stages={mid:0,poolOnly:0,outside:0};
 for(const r of rows.filter(x=>x.k==='chaos')){
  const item=r.depth.forty.signals.pairs?.mid;
  if(!item)continue;
  miss[item.miss]++;
  if(item.miss)stages[item.stage]++;
  for(const [name,v] of Object.entries(item.results)){
   const s=methods[name]??=[0,0,0,0],d=+v.hit-Number(!item.miss);
   s[0]+=Number(!!v.add);s[1]+=+(d>0);s[2]+=+(d<0);s[3]+=d*r.yen;
   if(name==='double_newTopPair'&&d)changes.push([r.id,v.drop,v.add,d,r.yen]);
  }
 }
 console.log('AXIS_CHAOS_MID '+JSON.stringify({period,reference:'attackMotor_keepSet',hit:miss[0],miss:miss.slice(1),
  stages,fields:['changed','gain','loss','paidDelta'],methods,changes}));
}
function scorePairs(input,p,t,actual){
 const plans=chaosPairTests(input,p,t),results={};
 for(const [name,v] of Object.entries(plans)){
  assert.equal(v.length,10);
  assert.equal(new Set(v).size,10);
  assert(v.every(x=>/^[1-6]{3}$/.test(x)&&new Set(x).size===3));
  assert(t.every(x=>v.some(y=>x.slice(0,2)===y.slice(0,2))));
  assert(v.filter(x=>!t.includes(x)).length<=1);
  results[name]={hit:v.includes(actual),add:v.find(x=>!t.includes(x)),drop:t.find(x=>!v.includes(x))};
 }
 const miss=[1,2,3].find(i=>!t.some(x=>x.startsWith(actual.slice(0,i))))||0;
 return {miss,results,mid:scoreMid(input,p,plans.attackMotor_keepSet,actual)};
}
function reportChaosPairs(period,rows){
 const methods={},changes=[],miss=[0,0,0,0];
 for(const r of rows.filter(x=>x.k==='chaos')){
  const pairs=r.depth.forty.signals.pairs;
  if(!pairs)continue;
  miss[pairs.miss]++;
  for(const [name,v] of Object.entries(pairs.results)){
   const s=methods[name]??=[0,0,0,0],d=+v.hit-Number(!pairs.miss);
   s[0]+=+!!v.add;s[1]+=+(d>0);s[2]+=+(d<0);s[3]+=d*r.yen;
   if(name==='attackMotor_keepSet'&&d)changes.push([r.id,v.drop,v.add,d,r.yen]);
  }
 }
 console.log('AXIS_CHAOS_PAIRS '+JSON.stringify({period,reference:'direct_local',hit:miss[0],miss:miss.slice(1),
  fields:['changed','gain','loss','paidDelta'],methods,changes}));
}
function scoreChaosSignals(input,p,actual){
 if(input.k!=='chaos')return null;
 const base=p.includes(actual),results={};
 const plans=chaosSignals(input,p);
 for(const [name,t] of Object.entries(plans)){
  assert.equal(t.length,10);
  assert.equal(new Set(t).size,10);
  assert(t.every(u=>/^[1-6]{3}$/.test(u)&&new Set(u).size===3));
  const diff=t.filter(u=>!p.includes(u));
  assert(diff.length<=1);
  if(name.startsWith('direct_'))assert.deepEqual(t.map(u=>u.slice(0,2)),p.map(u=>u.slice(0,2)));
  results[name]={hit:t.includes(actual),add:diff[0],drop:p.find(u=>!t.includes(u))};
 }
 return {base,results,pairs:plans.direct_local?scorePairs(input,p,plans.direct_local,actual):null};
}
function reportChaosSignals(period,rows){
 const list=rows.filter(r=>r.k==='chaos'),methods={},changes=[];
 let hits=0,paid=0;
 for(const r of list){
  const {base,results}=r.depth.forty.signals;
  assert.equal(base,r.depth.forty.result.holeOnly.hit);
  if(base){hits++;paid+=r.yen;}
  for(const [name,v] of Object.entries(results)){
   const s=methods[name]??=[0,0,0,0];
   const d=Number(v.hit)-Number(base);
   s[0]+=Number(!!v.add);s[1]+=Number(d>0);s[2]+=Number(d<0);s[3]+=d*r.yen;
   if(name==='direct_local'&&d)changes.push([r.id,v.drop,v.add,d,r.yen]);
  }
 }
 console.log('AXIS_CHAOS_SIGNALS '+JSON.stringify({period,n:list.length,hits,paid,
  fields:['changed','gain','loss','paidDelta'],methods,changes}));
}
function fortyRow(input,base,actual){
 const plans=fortyPlans(input,base);
 plans.holeOnly=input.k==='hole'?plans.strictKeep:plans.mixedKeep;
 const result={};
 for(const [name,stages] of Object.entries(plans)){
  for(const [i,list] of stages.entries()){
   assert.equal(list.length,[40,20,10][i]);
   assert.equal(new Set(list).size,list.length);
   assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
   if(i)assert(list.every(t=>stages[i-1].includes(t)));
  }
  const [pool,mid,final]=stages;
  if(name==='mixedKeep')assert.deepEqual(final,base);
  result[name]={pool:pool.includes(actual),mid:mid.includes(actual),hit:final.includes(actual),
   changes:final.filter(t=>!base.includes(t)).length};
 }
 return {signals:scoreChaosSignals(input,plans.holeOnly[2],actual),base:base.includes(actual),result,reorder:reorderAnalysis(input,plans.holeOnly[2],actual)};
}
function reportForty(period,chosen,rows){
 reportReorders(period,rows);
 reportChaosSignals(period,rows);
 reportChaosPairs(period,rows);
 reportChaosMid(period,rows);
 const stats=(list,name)=>list.reduce((s,r)=>{
  const {base,result}=r.depth.forty,v=result[name];
  s.n++;s.base+=+base;s.changed+=+(v.changes>0);s.swaps+=v.changes;
  s.pool+=+v.pool;s.mid+=+v.mid;s.hits+=+v.hit;
  s.gain+=+(v.hit&&!base);s.loss+=+(!v.hit&&base);
  if(v.hit)s.paid+=r.yen;
  if(base)s.basePaid+=r.yen;
  return s;
 },{n:0,base:0,changed:0,swaps:0,pool:0,mid:0,hits:0,gain:0,loss:0,paid:0,basePaid:0});
 const methods=Object.fromEntries(Object.keys(rows[0]?.depth.forty.result??{}).map(name=>[name,stats(rows,name)]));
 for(const s of Object.values(methods)){
  assert(s.pool>=s.mid&&s.mid>=s.hits);
  assert.equal(s.hits,s.base+s.gain-s.loss);
 }
 const groups=Object.fromEntries(['main','chaos','hole'].map(k=>[k,stats(rows.filter(r=>r.k===k),'strictKeep')]));
 const days=Object.fromEntries([...Map.groupBy(chosen,x=>x.day)].map(([day,list])=>
  [day,{selected:list.length,...stats(rows.filter(r=>r.day===day),'holeOnly')}]));
 const changes=rows.filter(r=>r.depth.forty.base!==r.depth.forty.result.strictKeep.hit)
  .map(r=>[r.id,r.k,r.depth.pos,r.depth.forty.base?-1:1,r.yen]);
 console.log('AXIS_FORTY '+JSON.stringify({period,methods,groups,days,changes}));
}
function depthRow(input,p,actual){
 const variants={};
 const options=depthOptions(input,p);
 const base=(input.k==='chaos'?options.bandFlip1:options.bandReverse1)??p;
 const forty=fortyRow(input,base,actual);
 for(const [name,list] of Object.entries(options)){
  assert.equal(list.length,10);
  assert.equal(new Set(list).size,10);
  assert(list.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
  const size=Number(name.at(-1));
  assert(p.every(t=>list.some(u=>u.slice(0,size)===t.slice(0,size))));
  const added=list.filter(t=>!p.includes(t));
  assert(added.length<=1);
  variants[name]={changed:added.length,hit:list.includes(actual)};
 }
 const pos=input.rank.indexOf(actual)+1;
 const key=t=>[...t].sort().join('');
 return {forty,pos,narrow:input.w.includes(actual),dedicated:input.a.includes(actual),
  unordered:p.some(t=>key(t)===key(actual)),variants};
}
function reportDepth(period,chosen,rows){
 const stats=list=>{
  const misses=list.filter(r=>r.place.after!==0);
  const count=fn=>misses.filter(r=>fn(r.depth)).length;
  const outside=count(d=>d.pos>20||!d.pos);
  const narrow=count(d=>d.narrow);
  const cut=count(d=>d.pos>0&&d.pos<=20&&!d.narrow);
  assert.equal(outside+narrow+cut,misses.length);
  return {n:list.length,hits:list.length-misses.length,
   firstMiss:[1,2,3].map(i=>misses.filter(r=>r.place.after===i).length),
   outside,cut,narrow,unranked:count(d=>!d.pos),
   within:[20,30,40,60].map(i=>count(d=>d.pos>0&&d.pos<=i)),
   sameBoats:count(d=>d.unordered),dedicated:count(d=>d.dedicated)};
 };
 const byKind=list=>Object.fromEntries(['main','chaos','hole'].map(k=>[k,stats(list.filter(r=>r.k===k))]));
 const days=Object.fromEntries([...Map.groupBy(chosen,r=>r.day)].map(([day,list])=>
  [day,{selected:list.length,...stats(rows.filter(r=>r.day===day))}]));
 // Exploratory combination, selected on these historical data. Keep the
 // previous benchmark unchanged for independent future comparisons.
 const trial=list=>list.reduce((s,r)=>{
  const v=r.depth.variants[r.k==='chaos'?'bandFlip1':'bandReverse1'];
  const base=r.place.after===0,hit=v?.hit??base;
  s.n++;s.changed+=v?.changed??0;s.hits+=+hit;s.base+=+base;
  s.gain+=+(hit&&!base);s.loss+=+(!hit&&base);
  if(hit)s.paid+=r.yen;
  if(hit!==base)s.changes.push([r.id,hit?1:-1,r.yen]);
  return s;
 },{n:0,base:0,hits:0,gain:0,loss:0,changed:0,paid:0,changes:[]});
 const byDay=Object.fromEntries(Object.keys(days).map(d=>[d,trial(rows.filter(r=>r.day===d))]));
 console.log('AXIS_BAND_TRIAL '+JSON.stringify({period,total:trial(rows),byDay}));
 const low=rows.filter(r=>days[r.day].hits*10<days[r.day].n*7);
 const rest=rows.filter(r=>days[r.day].hits*10>=days[r.day].n*7);
 for(const k of ['chaos','hole']){
  const controls={};
  for(const r of rows.filter(r=>r.k===k)){
   for(const [name,v] of Object.entries(r.depth.variants)){
    const a=controls[name]??=[0,0,0,0];
    const delta=Number(v.hit)-Number(r.place.after===0);
    a[0]+=v.changed;a[1]+=+(delta>0);a[2]+=+(delta<0);a[3]+=delta*r.yen;
   }
  }
  console.log('AXIS_DEPTH_CONTROLS '+JSON.stringify({period,k,fields:['changed','gain','loss','paidDelta'],controls}));
 }
 console.log('AXIS_DEPTH '+JSON.stringify({period,total:stats(rows),groups:byKind(rows),days,
  low:stats(low),lowGroups:byKind(low),rest:stats(rest),restGroups:byKind(rest),
  misses:rows.filter(r=>r.place.after).map(r=>[r.id,r.k,r.place.after,r.depth.pos,r.depth.narrow,r.depth.dedicated,r.depth.unordered])}));
}
function reportStage(period,chosen,outcomes){
 const rows=chosen.flatMap(x=>{
  const y=outcomes.get(x.id);
  if(!y)return [];
  const {orders,pts,boats,actual,yen}=y.trace;
  const [a,w,f,b,rank]=orders.map(l=>l.split(' '));
  const input={a,w,b,rank,k:x.k,pts,boats};
  const variants={};
  for(const mode of ['M','P','S','L','PSL']){
   const tickets=refine(input,mode);
   assert.equal(tickets.length,10);
   assert.equal(new Set(tickets).size,10);
   assert(tickets.every(t=>/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
   const added=tickets.filter(t=>!b.includes(t));
   assert(added.length<=1);
   variants[mode]={hit:tickets.includes(actual),changed:added.length};
  }
  if(period==='partial20'&&!b.includes(actual)){
   console.log('AXIS_STAGE_MISS '+JSON.stringify({id:x.id,k:x.k,actual,position:rank.indexOf(actual)+1,
    dedicated:a,narrow:w,deployed:f,frozen:b,trial:refine(input,'PSL'),pts,st:y.trace.st,boats}));
  }
  const n=refine(input,'PSL'),options=alternatives(input,n);
  options.combined=options.motorFlip??options.newBoat??n;
  const coverage={};
  for(const name of coverageModes){
   const t=options[name]??n;
   assert.equal(t.length,10);
   assert.equal(new Set(t).size,10);
   assert(t.every(u=>/^[1-6]{3}$/.test(u)&&new Set(u).size===3));
   const added=t.filter(u=>!n.includes(u));
   assert(added.length<=1);
   coverage[name]={hit:t.includes(actual),changed:added.length>0};
  }
  const first=options.combined,orders2=nextOrders(input,first,b);
  orders2.joint=orders2.innerPosition??orders2.outerAboveOne??first;
  const inside={prefix:[1,2,3].find(i=>!first.some(u=>u.startsWith(actual.slice(0,i))))||0};
  for(const [name,t] of Object.entries(orders2)){
   assert.equal(t.length,10);
   assert.equal(new Set(t).size,10);
   assert(t.every(u=>/^[1-6]{3}$/.test(u)&&new Set(u).size===3));
   const added=t.filter(u=>!first.includes(u));
   assert(added.length<=1);
   inside[name]={hit:t.includes(actual),changed:added.length>0,add:added[0],drop:first.find(u=>!t.includes(u))};
  }
  const prefix=[1,2,3].find(i=>!n.some(u=>u.startsWith(actual.slice(0,i))))||0;
  assert.equal(prefix===0,variants.PSL.hit);
  const place=evaluatePlaces(input,orders2.joint,actual);
  const depth=depthRow(input,place.orders,actual);
  return [{...x,depth,place,inside,variants,hit:b.includes(actual),yen,coverage,prefix,base:variants.PSL.hit}];
 });
 const summarize=(list,mode)=>list.reduce((s,r)=>{
  const v=r.variants[mode];
  s.n++;s.changed+=v.changed;s.fixed+=+r.hit;s.hits+=+v.hit;
  s.gain+=+(v.hit&&!r.hit);s.loss+=+(!v.hit&&r.hit);
  if(v.hit)s.paid+=r.yen;
  return s;
 },{n:0,changed:0,fixed:0,hits:0,gain:0,loss:0,paid:0});
 const by=key=>Object.fromEntries([...Map.groupBy(chosen,x=>x[key])].map(([v,list])=>
  [v,{selected:list.length,...summarize(rows.filter(r=>r[key]===v),'PSL')}]));
 const modes=Object.fromEntries(['M','P','S','L','PSL'].map(m=>[m,summarize(rows,m)]));
 console.log('AXIS_STAGE_TRIAL '+JSON.stringify({period,modes,groups:by('k'),days:by('day')}));
 coverageAudit(period,chosen,rows);
 auditInside(period,chosen,rows);
 reportPlaces(period,chosen,rows);
 reportDepth(period,chosen,rows);
 reportForty(period,chosen,rows);
 return modes.PSL;
}
export function fixedComparison(period,chosen,outcomes){
 const summary=list=>{
  const s={selected:list.length,n:0,base:0,candidate:0,gain:0,loss:0,basePaid:0,candidatePaid:0};
  for(const x of list){
   const y=outcomes.get(x.id);
   if(!y)continue;
   const hit=x.k==='main'?y.hit:x.k==='hole'?y.swaps.dedicated1[0]:y.switches.innerClose_rank[1];
   assert.equal(typeof hit,'boolean');
   s.n++;s.base+=+y.hit;s.candidate+=+hit;s.gain+=+(hit&&!y.hit);s.loss+=+(!hit&&y.hit);
   if(y.hit)s.basePaid+=y.detail[6];
   if(hit)s.candidatePaid+=y.detail[6];
  }
  assert.equal(s.base+s.gain-s.loss,s.candidate);
  return s;
 };
 const groups=Object.fromEntries(['main','chaos','hole'].map(k=>[k,summary(chosen.filter(x=>x.k===k))]));
 const days=Object.fromEntries([...Map.groupBy(chosen,x=>x.day)].map(([d,list])=>[d,summary(list)]));
 const missing=chosen.filter(x=>!outcomes.has(x.id)).map(x=>x.id);
 const total=summary(chosen);
 assert.equal(total.n+missing.length,total.selected);
 console.log('AXIS_FIXED_704 '+JSON.stringify({period,total,groups,days,missing}));
 return total;
}
// Research only. Freeze replacements before consulting the result map.
// Keep all original slots, including excluded and ungraded selections.
function mainTests({pts,rank,n,a,w}){
 const lead=pts?.indexOf(Math.max(...pts))+1;
 const out={};
 const add=(key,t)=>{
  const list=n.slice();
  const i=n.findLastIndex((v,j)=>j>=5&&!(a.includes(v)&&w.includes(v))&&n.some((u,m)=>m!==j&&u[0]===v[0]));
  if(t&&i>=0&&!list.includes(t))list[i]=t;
  out[key]=list;
 };
 const pool=rank.slice(0,20).filter(t=>!n.includes(t));
 add('corner',pool.find(t=>t==='145'));
 add('adjacent',pool.find(t=>t[0]==='1'&&+t[1]>=3&&+t[2]===+t[1]+1));
 add('pair',pool.find(t=>n.some(u=>u[0]===t[0]&&u[1]===t[2]&&u[2]===t[1])));
 if(lead===5){
  const top=n[0];
  add('swap',top[1]+top[0]+top[2]);
  add('cycle',top[1]+top[2]+top[0]);
  add('reverse',top[2]+top[1]+top[0]);
 }
 return out;
}
function mainScreenAudit(period,chosen,entries,outcomes,byTime){
 const rules={
  five:x=>x.lead===5,
  outer:x=>x.lead>=4,
  fiveFast:x=>x.lead===5&&x.faster,
  fiveClear:x=>x.lead===5&&x.margin>=10,
  fiveClose:x=>x.lead===5&&x.margin<10,
  fiveWeakGap:x=>x.lead===5&&x.gap<25,
  faster:x=>x.lead>1&&x.faster,
  gap:x=>x.gap<25
 };
 const used=new Set(chosen.map(x=>x.id));
 const plans={};
 for(const [day,list] of Map.groupBy(chosen,x=>x.day)){
  const reserves=entries.filter(x=>x.day===day&&x.k==='hole'&&x.common>=2&&!used.has(x.id))
   .sort((a,b)=>b.common-a.common||byTime(a,b));
  for(const [name,test] of Object.entries(rules)){
   const flagged=list.filter(x=>x.k==='main'&&test(x)).sort(byTime);
   const pairs=flagged.slice(0,reserves.length).map((x,i)=>[x,reserves[i]]);
   const next=list.map(x=>pairs.find(([u])=>u===x)?.[1]??x);
   assert.equal(new Set(next.map(x=>x.id)).size,list.length);
   (plans[name]??=[]).push({day,flagged:flagged.length,pairs,next});
  }
 }
 const cache=new Map();
 function grade(x){
  if(cache.has(x.id))return cache.get(x.id);
  const y=outcomes.get(x.id);
  if(!y)return null;
  const {orders,pts,boats,actual,yen}=y.trace;
  const [a,w,,b,rank]=orders.map(l=>l.split(' '));
  const input={a,w,b,rank,k:x.k,pts,boats};
  const n=refine(input,'PSL'),alt=alternatives(input,n);
  const picks=alt.motorFlip??alt.newBoat??n;
  const tests=x.k==='main'?mainTests({...input,n}):{};
  for(const t of [picks,...Object.values(tests)]){
   assert.equal(t.length,10);
   assert.equal(new Set(t).size,10);
   assert(t.every(u=>/^[1-6]{3}$/.test(u)&&new Set(u).size===3));
  }
  const g={hit:picks.includes(actual),yen,actual,tests,picks};
  cache.set(x.id,g);return g;
 }
 function tally(list,method){
  const s={selected:list.length,n:0,h:0,paid:0};
  for(const x of list){
   const g=grade(x);
   if(!g)continue;
   s.n++;
   if((g.tests[method]??g.picks).includes(g.actual)){s.h++;s.paid+=g.yen;}
  }
  return s;
 }
 const base=tally(chosen),screens={},tickets={};
 for(const [name,days] of Object.entries(plans)){
  const pairs=days.flatMap(d=>d.pairs);
  const result=tally(days.flatMap(d=>d.next));
  const counts={gain:0,loss:0,unpaired:0};
  for(const [x,y] of pairs){
   const a=grade(x),b=grade(y);
   if(!a||!b)counts.unpaired++;
   else if(a.hit!==b.hit)counts[b.hit?'gain':'loss']++;
  }
  screens[name]={...result,flagged:days.reduce((s,d)=>s+d.flagged,0),exchanged:pairs.length,...counts,
   dec8:days.find(d=>d.day==='20261208')?.next.map(x=>grade(x)?+grade(x).hit:null)};
 }
 for(const m of ['corner','adjacent','pair','swap','cycle','reverse']){
  const s=tally(chosen,m);
  let changed=0,gain=0,loss=0;
  for(const x of chosen){
   const g=grade(x),t=g?.tests[m];
   if(!t||String(t)===String(g.picks))continue;
   changed++;
   if(g.hit!==t.includes(g.actual)){if(g.hit)loss++;else gain++;}
  }
  tickets[m]={...s,changed,gain,loss};
 }
 console.log('AXIS_MAIN_SCREEN '+JSON.stringify({period,base,screens,tickets,
  minSelected:chosen.length?Math.min(...[...Map.groupBy(chosen,x=>x.day).values()].map(l=>l.length)):0,
  five:chosen.filter(x=>x.k==='main'&&x.lead===5).map(x=>[x.id,x.margin,x.faster,x.gap,grade(x)?.hit])}));
}
// Make each daily roster from morning fields only. Outcomes enter after all rosters are locked.
function selectionRosters(chosen,entries,days,byTime){
 const plans={};
 const rules={
  current:()=>false,
  mainGap:x=>x.k==='main'&&x.gap<25,
  mainOuter:x=>x.k==='main'&&x.lead>=4,
  mainFastOuter:x=>x.k==='main'&&x.lead>=4&&x.faster,
  chaosOverlap:x=>x.k==='chaos'&&x.overlap===2,
  chaosSlow:x=>x.k==='chaos'&&x.st!=null&&x.st<0,
  chaosNoEdge:x=>x.k==='chaos'&&x.st!=null&&x.st<=0,
  chaosClose:x=>x.k==='chaos'&&x.spread!=null&&x.spread<5,
  holeClose:x=>x.k==='hole'&&x.spread!=null&&x.spread<5,
  holeClear:x=>x.k==='hole'&&x.spread>=10
 };
 for(const day of days){
  const base=chosen.filter(x=>x.day===day);
  const holes=entries.filter(x=>x.day===day&&x.k==='hole'&&x.common>=2&&!base.some(y=>x.id===y.id))
   .sort((a,b)=>b.common-a.common||byTime(a,b));
  function save(name,list){
   assert.equal(new Set(list.map(x=>x.id)).size,list.length);
   (plans[name]??=[]).push({day,list});
  }
  for(const [name,flag] of Object.entries(rules)){
   const flagged=base.filter(flag).sort(byTime);
   if(name!=='current')save(name+'Cut',base.filter(x=>!flag(x)));
   const reserves=holes.filter(x=>!flag(x));
   const replacements=new Map(flagged.slice(0,reserves.length).map((x,i)=>[x,reserves[i]]));
   save(name,base.map(x=>replacements.get(x)??x));
  }
  const slots=base.filter(x=>x.k==='hole');
  const pool=slots.concat(holes);
  for(const sign of [1,-1]){
   const ranked=pool.slice().sort((a,b)=>b.common-a.common||
    (a.spread!=null&&b.spread!=null?sign*(a.spread-b.spread):Number(b.spread!=null)-Number(a.spread!=null))||byTime(a,b));
   save(sign===1?'holeCloseTie':'holeClearTie',base.filter(x=>x.k!=='hole').concat(ranked.slice(0,slots.length)));
  }
  save('extraAgree3',base.concat(holes.filter(x=>x.common>=3).slice(0,1)));
 }
 return plans;
}
function selectionGrade(k,{orders,pts,boats,actual,yen}){
 const [a,w,,b,rank]=orders.map(l=>l.split(' '));
 const input={a,w,b,rank,k,pts,boats};
 const n=refine(input,'PSL'),alt=alternatives(input,n);
 const first=alt.motorFlip??alt.newBoat??n,second=nextOrders(input,first,b);
 const v=second.innerPosition??second.outerAboveOne??first;
 const place=evaluatePlaces(input,v,actual).orders;
 const d=depthOptions(input,place);
 const base=(k==='chaos'?d.bandFlip1:d.bandReverse1)??place;
 const app=k==='hole'?fortyPlans(input,base).strictKeep[2]:base;
 let trial=app;
 if(k==='chaos'){
  const local=chaosSignals(input,app).direct_local??app;
  const pair=chaosPairTests(input,app,local).attackMotor_keepSet;
  trial=chaosMidTests(input,app,pair).out.double_newTopPair;
 }
 for(const t of [app,trial]){
  assert.equal(t.length,10);assert.equal(new Set(t).size,10);
  assert(t.every(x=>/^[1-6]{3}$/.test(x)&&new Set(x).size===3));
 }
 return {app:app.includes(actual),trial:trial.includes(actual),yen};
}
// Only pre-race data. Missing or zero values cannot establish an advantage.
function reserveSignals(points,boats){
 if(points?.length!==6||!points.every(Number.isFinite)||!Array.isArray(boats))return {};
 const [i,j]=[0,1,2,3,4,5].sort((a,b)=>points[b]-points[a]||a-b);
 const a=boats.find(x=>+x.boat===i+1),b=boats.find(x=>+x.boat===j+1);
 const better=(x,y)=>Number.isFinite(+x)&&Number.isFinite(+y)&&+x>+y&&+y>0;
 const fast=better(b?.averageST,a?.averageST);
 const motor=better(a?.motor?.secondPlaceRate,b?.motor?.secondPlaceRate);
 const local=better(a?.local?.winRate,b?.local?.winRate);
 const national=better(a?.nationwide?.winRate,b?.nationwide?.winRate);
 return {fast,motor,local,national,outer:i>=3,adjacent:Math.abs(i-j)===1,
  votes:[fast,motor,local,national].filter(Boolean).length};
}
function reservePlans(base,holes,byTime){
 const flagged=base.filter(x=>x.k==='hole'&&x.spread!=null&&x.spread<5).sort(byTime);
 const pool=holes.filter(x=>x.spread>=5);
 const tests={
  gap:x=>true,agree:x=>x.common>=3,fast:x=>x.fast,motor:x=>x.motor,
  local:x=>x.local,national:x=>x.national,outer:x=>x.outer,adjacent:x=>x.adjacent,
  two:x=>x.votes>=2,three:x=>x.votes>=3,fastMotor:x=>x.fast&&x.motor,
  fastLocal:x=>x.fast&&x.local
 };
 const plans={};
 for(const [rule,pass] of Object.entries(tests)){
  const reserves=pool.filter(pass);
  for(const [mode,targets] of [['all',flagged],['guard',flagged.filter(x=>!pass(x))]]){
   if(mode==='guard'&&rule==='gap')continue;
   const swaps=targets.slice(0,reserves.length).map((x,i)=>[x,reserves[i]]);
   const map=new Map(swaps);
   const list=base.map(x=>map.get(x)??x);
   assert.equal(new Set(list.map(x=>x.id)).size,base.length);
   assert(swaps.every(([x,y])=>x.day===y.day&&x.k===y.k&&y.common>=2));
   plans[rule+'_'+mode]={list,swaps};
  }
 }
 return plans;
}
function reportReserves(period,locked,tally,grade){
 for(const name of Object.keys(locked[0]??{})){
  const daily=locked.map(d=>d[name]),list=daily.flatMap(d=>d.list);
  const swaps=daily.flatMap(d=>d.swaps);
  const paired=swaps.filter(([a,b])=>grade(a)&&grade(b));
  const delta=paired.map(([a,b])=>Number(grade(b).trial)-Number(grade(a).trial));
  const scores=daily.map(x=>tally(x.list));
  console.log('AXIS_RESERVE '+JSON.stringify({period,name,total:tally(list),hole:tally(list.filter(x=>x.k==='hole')),
   days10:scores.filter(s=>s[0]>=10).length,days70:scores.filter(s=>s[1]&&10*s[4]>=7*s[1]).length,
   removed:tally(swaps.map(x=>x[0])),added:tally(swaps.map(x=>x[1])),
   paired:paired.length,gain:delta.filter(x=>x>0).length,loss:delta.filter(x=>x<0).length,
   paidDelta:paired.reduce((sum,[a,b])=>sum+grade(b).trial*grade(b).yen-grade(a).trial*grade(a).yen,0)}));
 }
}
function auditSelection(period,chosen,entries,outcomes,days,byTime){
 const plans=selectionRosters(chosen,entries,days,byTime);
 const locked=plans.current.map(({day,list})=>reservePlans(list,entries.filter(x=>x.day===day&&x.k==='hole'&&x.common>=2&&!list.some(y=>y.id===x.id))
  .sort((a,b)=>b.common-a.common||byTime(a,b)),byTime));
 const selected=locked.flatMap(d=>d.adjacent_guard.list);
 for(const [i,{day}] of plans.current.entries()){
  const d=locked[i],base=d.adjacent_guard.list;
  const holes=entries.filter(x=>x.day===day&&x.k==='hole'&&x.common>=2&&x.adjacent&&x.spread>=5&&!base.some(y=>y.id===x.id))
   .sort((a,b)=>b.common-a.common||byTime(a,b));
  for(const k of ['main','chaos','both']){
   for(const close of [true,false]){
    const targets=base.filter(x=>x.k!=='hole'&&(k==='both'||k===x.k)&&x.adjacent===false&&(!close||x.spread<5)).sort(byTime);
    const swaps=targets.slice(0,holes.length).map((x,j)=>[x,holes[j]]);
    const replacements=new Map(swaps);
    const list=base.map(x=>replacements.get(x)??x);
    assert.equal(new Set(list.map(x=>x.id)).size,base.length);
    d[k+(close?'Close':'Any')]={list,swaps};
   }
  }
 }
 const cache=new Map(),ids=new Set(chosen.map(x=>x.id));
 function grade(x){
  if(!outcomes.has(x.id))return null;
  if(!cache.has(x.id))cache.set(x.id,selectionGrade(x.k,outcomes.get(x.id).trace));
  return cache.get(x.id);
 }
 function tally(list){
  const g=list.map(grade).filter(Boolean);
  return [list.length,g.length,...['app','trial'].flatMap(key=>{
   const wins=g.filter(x=>x[key]);
   return [wins.length,wins.reduce((s,x)=>s+x.yen,0)];
  })];
 }
 reportReserves(period,locked,tally,grade);
 for(const k of ['main','chaos']){
  const group=selected.filter(x=>x.k===k);
  console.log('AXIS_ADJACENT_GROUP '+JSON.stringify({period,k,adjacent:tally(group.filter(x=>x.adjacent===true)),
   separate:tally(group.filter(x=>x.adjacent===false)),unknown:tally(group.filter(x=>x.adjacent==null))}));
 }
 for(const [name,rosters] of Object.entries(plans)){
  const list=rosters.flatMap(x=>x.list),used=new Set(list.map(x=>x.id));
  const daily=rosters.map(x=>tally(x.list));
  assert.equal(used.size,list.length);
  if(!name.endsWith('Cut'))assert(rosters.every((r,i)=>r.list.length>=plans.current[i].list.length));
  console.log('AXIS_SELECTION_FIXED '+JSON.stringify({period,name,total:tally(list),days10:daily.filter(d=>d[0]>=10).length,
   days70:daily.filter(d=>d[1]&&10*d[4]>=7*d[1]).length,
   removed:tally(chosen.filter(x=>!used.has(x.id))),added:tally(list.filter(x=>!ids.has(x.id))),
   ...Object.fromEntries(['main','chaos','hole'].map(k=>[k,tally(list.filter(x=>x.k===k))]))}));
 }
 return selected;
}
export function auditCategoryScreens(period,entries,outcomes,days){
 const byTime=(a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
 const stats=list=>{
  const g=list.map(x=>outcomes.get(x.id)).filter(Boolean);
  return [list.length,g.length,g.filter(y=>y.hit).length,g.reduce((s,y)=>s+y.paid,0)];
 };
 const shortlist=new Set();
 const cuts={
  agreement:()=>true,
  mainGap:x=>x.k!=='main'||x.gap>=25,
  chaosST:x=>x.k!=='chaos'||x.st>=1,
  chaosAgree:x=>x.k!=='chaos'||x.overlap>=2,
  holeAgree:x=>x.k!=='hole'||x.common>=3,
  both:x=>(x.k!=='chaos'||x.st>=1)&&(x.k!=='hole'||x.common>=3),
  cap10:()=>true
 };
 for(const [mode,keep] of Object.entries(cuts)){
  const daily=[],chosen=[],removed=[];
  for(const day of days){
   const pool=entries.filter(x=>x.day===day);
   const base=pool.filter(x=>x.k!=='hole').sort((a,b)=>Number(b.k==='main')-Number(a.k==='main')||byTime(a,b));
   const holes=pool.filter(x=>x.k==='hole'&&x.common>=2).sort((a,b)=>b.common-a.common||byTime(a,b));
   const top=fn=>{
    const core=base.filter(fn);
    return core.concat(holes.filter(fn).slice(0,Math.max(0,10-core.length)));
   };
   const list=top(keep).slice(0,mode==='cap10'?10:Infinity);
   removed.push(...top(()=>true).filter(x=>!list.includes(x)));
   daily.push(list.length);chosen.push(...list);
  }
  assert.equal(new Set(chosen.map(x=>x.id)).size,chosen.length);
  if(mode==='chaosAgree'){
   const selected=auditSelection(period,chosen,entries,outcomes,days,byTime);
   mainScreenAudit(period,chosen,entries,outcomes,byTime);
   const benchmark=fixedComparison(period,chosen,outcomes);
   const trial=reportStage(period,chosen,outcomes);
   assert.equal(trial.fixed,benchmark.candidate);
   assert.equal(trial.n,benchmark.n);
   for(const x of (period==='partial20'||period==='forward'?selected:chosen))shortlist.add(x.id);
   for(const k of ['main','chaos','hole']){
    const list=chosen.filter(x=>x.k===k&&outcomes.has(x.id));
    reportSwaps(period,k,list,outcomes);
    if(k==='chaos')summarizeSwitch(period,list,outcomes);
    if(k==='chaos')reportHeadFloors(period,list,outcomes);
    if(k==='chaos')console.log('AXIS_CHAOS_SPLIT '+JSON.stringify({period,rows:list.map(x=>{
     const y=outcomes.get(x.id);
     const changes=Object.keys(y.swaps).filter(n=>/^(12|23)_/.test(n)&&y.swaps[n][0]!==y.hit);
     return [x.day,x.venue,x.race,y.ranking?.join(''),y.finish.join(''),+y.hit,changes];
    })}));
    const detail=list.map(x=>[x.day,x.venue,x.race,...outcomes.get(x.id).detail]);
    assert.equal(detail.filter(d=>d[3]===0).length,stats(list)[2]);
    console.log('AXIS_ORDER_DIAG '+JSON.stringify({period,k,detail}));
   }
  }
  const group=k=>stats(chosen.filter(x=>x.k===k));
  console.log('AXIS_CATEGORY_SCREEN '+JSON.stringify({period,mode,daily,total:stats(chosen),main:group('main'),chaos:group('chaos'),hole:group('hole'),removed:stats(removed)}));
 }
 return shortlist;
}
export function auditExpansion(base,focus,results,key,orders,cards,current,forwardOnly=false,sample='forward',splitAt=null){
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
  return r.w={ranking,top20:ranking.slice(0,20),direct,picks,verified:stored?.capturedAt===r.capturedAt&&stored?.date===r.day&&stored.venue===r.venue&&stored.race===r.race&&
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
 // Keep common tickets, then take a fixed percentage of the unique slots
 // from the specialist in original order. Outcomes never influence allocation.
 function mix(a,b,p){
  const only=(x,y)=>x.filter(t=>!y.some(u=>String(t)===String(u)));
  const x=only(a,b),y=only(b,a),shared=only(a,x),n=Math.round(x.length*p/100);
  const picks=[...shared,...x.slice(0,n),...y.slice(0,y.length-n)];
  assert.equal(picks.length,10);
  assert.equal(new Set(picks.map(String)).size,10);
  return picks;
 }
 const weights=[0,20,35,50,65,80,100];
 function compare(k,list,label){
  const detail=[];
  for(const q of list){
   const id=key(q),r=rows.get(id),y=results.get(id);
   if(!r||!y||k!=='main'&&r.day>='20261216'&&(!y.role||!y.g2))continue;
   const w=wide(r);
   if(!w||r.day>='20261220'&&!w.verified)continue;
   const a=q.forecast?.orders??q.orders??(k==='main'?r.picks():orders(q.rule||{method:k==='chaos'?'combined':'single',rank:r.rank}));
   if(!a)continue;
   const b=w.picks,contains=(x,t)=>x.some(u=>String(t)===String(u));
   const hits=weights.map(p=>+contains(mix(a,b,p),y.actual));
   assert.equal(hits[0],+contains(b,y.actual));
   assert.equal(hits.at(-1),+contains(a,y.actual));
   detail.push([id,y.yen,hits.join(''),a.filter(t=>contains(b,t)).length,
    ...[a,b].map(x=>x.findIndex(t=>String(t)===String(y.actual))+1)]);
  }
  console.log('AXIS_MIX '+JSON.stringify({k,label,count:list.length,weights,detail}));
 }
 if(!forwardOnly)compare('chaos',base.chaos,'base');
 if(!forwardOnly)compare('chaos',current.chaos,'partial');
 // Explore additional morning-only screens after locking the original additions.
 const locked=new Set(ids);
 const fixed={};
 for(const [k,test] of [['chaos',plans.chaos.adjacent],['hole',plans.hole.pair]]){
  fixed[k]=supplement(k,r=>test(r)&&wide(r),locked);
  if(!forwardOnly)compare(k,fixed[k],'reserve');
 }
 const candidates={
  main:{
   twelve:r=>r.pair==='12'&&r.gap>=20,
   one:r=>r.pair.startsWith('1')&&r.gap>=20,
   similar:r=>['15','51','21'].includes(r.pair)&&r.gap>=12,
   inside:r=>r.pair==='12'&&r.gap>=25&&r.win,
   agree:r=>r.pair.startsWith('1')&&r.gap>=20&&r.win&&r.fast&&r.rank?.[0]===1
  },
  chaos:{fast:plans.chaos.fast,one:plans.chaos.one,near:plans.chaos.near,
   inside:r=>r.rank[0]===4&&r.rank[1]<=2&&r.st>=2,
   adjacent:r=>r.rank[0]===4&&[3,5].includes(r.rank[1])&&r.st===0},
  hole:{low:plans.hole.low,two:plans.hole.two,inner:plans.hole.inner,
   first:r=>r.rank[0]===1&&r.h>=4&&r.h<10}
 };
 // Frozen Dec 20. Apply the same priorities in discovery and forward replay.
 function joint(fixed,period){
  const forward=period!=='research';
  const pool=[...rows.values()].filter(r=>forward?r.day>='20261220':r.day<'20261220').sort(time);
  const seen=new Set(Object.values(fixed).flat().map(key));
  const lists=Object.fromEntries(methods.map(k=>[k,fixed[k].slice()]));
  const daily={},stats={},expected=[],entries=[],outcomes=new Map();
  function grade(k,name,list,p){
   let n=0,hits=0,paid=0,max=0;
   for(const q of list){
    const id=key(q),r=rows.get(id),y=results.get(id);
    let entry;
    // The deployed chaos list uses mix80. Skip its dedicated-only comparison.
    if(name!=='chaos'){
     entry={id,k,day:q.day,venue:q.venue,race:q.race,deadline:r?.deadline??q.deadline,gap:r?.gap,st:r?.st,common:0};
     if(k==='main'){
      const {points,st}=cards.get(id)??{};
      if(points){
       const lead=points.indexOf(Math.max(...points));
       entry.lead=lead+1;
       entry.margin=Math.round((points[lead]-points[0])*100)/100;
       entry.faster=st?.[lead]!=null&&st[0]!=null&&st[lead]<st[0];
      }
     }
     const scores=cards.get(id)?.points;
     if(scores?.length===6&&scores.every(Number.isFinite)){
      const sorted=scores.slice().sort((a,b)=>b-a);
      entry.spread=Math.round((sorted[0]-sorted[1])*100)/100;
     }
     Object.assign(entry,reserveSignals(scores,r?.stats));
     entries.push(entry);
     if(k==='hole'&&r){
      const alt=wide(r),dedicated=q.forecast?.orders??q.orders??(r.rank?orders(q.rule||{method:'single',rank:r.rank}):null);
      if(alt&&(!forward||alt.verified)&&dedicated)entry.common=dedicated.filter(t=>alt.picks.some(u=>String(u)===String(t))).length;
     }
    }
    if(entry&&k==='chaos'&&r){
     const w=wide(r),a=q.forecast?.orders??q.orders??(r.rank?orders(q.rule||{method:'combined',rank:r.rank}):null);
     if(w&&(!forward||w.verified)&&a)entry.overlap=a.filter(t=>w.picks.some(u=>String(u)===String(t))).length;
    }
    if(forward&&name!=='chaos'){
     const a=q.forecast?.orders??q.orders??(k==='main'?r.picks():orders({method:k==='chaos'?'combined':'single',rank:r.rank}));
     const w=r&&wide(r);
     expected.push([k,id,(w?.verified?mix(a,w.picks,p):a).map(String).sort()]);
    }
    if(!r||!y||k!=='main'&&r.day>='20261216'&&(!y.role||!y.g2))continue;
    const w=wide(r);
    if(!w||forward&&!w.verified)continue;
    const a=q.forecast?.orders??q.orders??(k==='main'?r.picks():orders(q.rule||{method:k==='chaos'?'combined':'single',rank:r.rank}));
    if(!a)continue;
    n++;
    const final=mix(a,w.picks,p),hit=final.some(t=>String(t)===String(y.actual));
    if(entry){
     const variants=orderSwaps(k,final,a,w);
     const ranking=r.rank??q.rule?.rank;
     if(k==='chaos')Object.assign(variants,chaosReversals(final,a,w,ranking));
     if(k==='chaos'){
      for(const [label,base] of [['current',final],['reverse',variants['23_any1']]]){
       for(const [name,t] of Object.entries(chaosHeadFloors(base,ranking,w.ranking)))variants['head_'+label+'_'+name]=t;
      }
     }
     const swaps=Object.fromEntries(Object.entries(variants).map(([name,t])=>[name,[
      t.some(u=>String(u)===String(y.actual)),String(t)!==String(final)
     ]]));
     let frozen=k==='hole'?variants.dedicated1:final;
     const switches={};
     if(k==='chaos'){
      const base=variants['23_any1'];
      for(const [name,{target,tickets}] of Object.entries(headSwitches(base,ranking,cards.get(id),r.stats,a,w))){
       if(name==='innerClose_rank')frozen=tickets;
       switches[name]=[target,tickets.some(t=>String(t)===String(y.actual)),String(base)!==String(tickets)];
      }
     }
     const card=cards.get(id);
     const trace={
      p,pts:card?.points,st:card?.st,
      boats:r.stats.map(b=>[b.boat,b.nationwide?.winRate,b.local?.winRate,b.motor?.secondPlaceRate,b.averageST]),
      orders:[a,w.picks,final,frozen,w.ranking].map(list=>list.map(t=>t.join('')).join(' ')),
      actual:y.actual.join(''),yen:y.yen
     };
     outcomes.set(id,{trace,hit,switches,paid:hit?y.yen:0,detail:diagnoseOrders(y.actual,final,a,w,p,y.yen),swaps,ranking,finish:y.actual});
    }
    if(hit){
     hits++;paid+=y.yen;max=Math.max(max,y.yen);
    }
   }
   stats[name]={selected:list.length,n,hits,paid,max};
  }
  for(const k of methods)grade(k,k,fixed[k],100);
  grade('chaos','mix80',fixed.chaos,80);
  for(const [k,name,test,p] of [
   ['chaos','adjacent',plans.chaos.adjacent,0],
   ['hole','pair',plans.hole.pair,0],
   ['main','inside',candidates.main.inside,0],
   ['chaos','fourOnePrimary',r=>plans.chaos.one(r)&&r.c>=8&&r.c<10,80],
   ['chaos','fourOne',r=>plans.chaos.one(r)&&!(r.c>=8&&r.c<10),50],
   ['hole','twoOne',plans.hole.two,100]
  ]){
   const added=[];
   for(const r of pool){
    if(seen.has(key(r))||lists[k].filter(q=>q.day===r.day).length>=10||
       (k==='main'?!r.rows||!r.picks():!r.rank)||!test(r))continue;
    const w=wide(r);
    if(!w||forward&&!w.verified)continue;
    seen.add(key(r));lists[k].push(r);added.push(r);
   }
   grade(k,name,added,p);
  }
  assert.equal(seen.size,Object.values(lists).flat().length);
  for(const day of new Set([...pool,...Object.values(lists).flat()].map(r=>r.day))){
   daily[day]=methods.map(k=>lists[k].filter(q=>q.day===day).length);
  }
  console.log('AXIS_JOINT_FIXED '+JSON.stringify({period,stats,methods,daily}));
  assert.equal(entries.length,seen.size);
  auditMorningShortlist(period,Object.keys(daily).sort(),entries,outcomes);
  const dates=Object.keys(daily).sort().filter(day=>forward||day>='20261206'&&day<'20261220');
  if(splitAt&&!forward){
   auditCategoryScreens('early',entries,outcomes,dates.filter(d=>d<splitAt));
   auditCategoryScreens('late',entries,outcomes,dates.filter(d=>d>=splitAt));
  }else{
   const shortlist=auditCategoryScreens(period,entries,outcomes,dates);
   if(forward){
    const screened=expected.filter(([,id])=>shortlist.has(id));
    assert.equal(screened.length,shortlist.size);
    return screened.sort();
   }
  }
  return expected.sort();
 }
 if(forwardOnly){
  compare('chaos',current.chaos,sample);
  return joint(current,sample);
 }
 joint(base,'research');
 for(const k of methods)for(const [name,test] of Object.entries(candidates[k])){
  const taken=[...base[k],...(fixed[k]||[])],list=[];
  for(const r of others){
   if(locked.has(key(r))||(k==='main'?!r.rows:!r.rank)||!test(r)||
     taken.filter(x=>x.day===r.day).length>=10||k==='main'&&!r.picks()||!wide(r))continue;
   list.push(r);taken.push(r);
  }
  compare(k,list,name);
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
