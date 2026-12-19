// Individual ten-ticket audit. No deployment, archive mutation or race-level output.
// Fit on validated cards through Dec 13. Dec 14-17 = historical, Dec 18+ = later.
// The explicit saved cohort uses only pre-deadline snapshots, never review picks.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {fixture,readArchive,settle,day,card,fit,distribution,id} from './axis6-mode-replay.mjs';

const B=[1,2,3,4,5,6], key=t=>t.join(''), log=(name,x)=>console.log('IND10_'+name,JSON.stringify(x));
const inc=(o,k)=>o[k]=(o[k]||0)+1;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function check(arr,n=10){
 assert.equal(arr.length,n);
 assert.equal(new Set(arr.map(key)).size,n);
 assert(arr.every(t=>t.length===3&&new Set(t).size===3&&t.every(x=>B.includes(x))));
 return arr;
}
async function engine(){
 const s=readFileSync('worker.js','utf8');
 assert.equal(createHash('sha256').update(s).digest('hex'),'ea67cbf01ddcae0506e2f96ca87a7bd2069e3381f7cf16f38ff8b9a609096983');
 const gate="effective:'20261218',historyThrough:'20261213'";
 const hook='if(unified)candidates.splice(0,candidates.length,...unified.candidates);';
 for(const marker of [gate,hook])assert.equal(s.split(marker).length,2);
 // Temporary analysis copy: retain the seed cutoff; capture the 120 scores.
 const code=s.replace(gate,"effective:'20261214',historyThrough:'20261213'")
  .replace(hook,hook+'\n auditScores=candidates.map(x=>({t:x.order,s:x.score}));')+
  '\nlet auditScores=null; export function replay(r,b=null,late=null){auditScores=null;const p=axisNewResearchForecastCore(r,r.date,b,null,false,late,true);return {p,scores:auditScores};}\n'+
  'export {validSavedMorningRecord,axisNewResearchSettlement,axisNewResearchSaved,axisUnifiedSavedBefore,axisNewResearchForecast};\n';
 const file='./.individual-test-'+randomUUID()+'.mjs';
 writeFileSync(file,code,{flag:'wx',mode:0o600});
 try{return await import(pathToFileURL(file));}finally{unlinkSync(file);}
}
function inspect(c,b){
 const course=B.map(i=>b.start.rows.find(x=>x.course===i).boat);
 assert.deepEqual([...course].sort(),B);
 const ex=B.map(i=>b.exhibition.rows.find(x=>x.boat===i).exhibitionTime);
 const slow=ex.filter(x=>x<ex[0]).length>=3;
 const weak=c.boats.filter(t=>t.win>c.boats[0].win).length>=3;
 const behind=c.stComplete&&c.boats.filter(t=>t.st<c.boats[0].st).length>=3;
 const risk=course[0]!==1||(+slow + +weak + +behind)>=2;
 return {risk,course,slow,weak,behind};
}
// Exploratory decomposition. Convert each score table to a probability tree,
// then replace a single conditional stage. Keep all 120 orders in the support.
function stages(ranked){
 const prep=field=>{
  const max=Math.max(...ranked.map(x=>x[field])), m=new Map();
  for(const x of ranked){
   const p=Math.exp(x[field]-max);
   for(let j=0;j<=3;j++){
    const k=key(x.t.slice(0,j));m.set(k,(m.get(k)||0)+p);
   }
  }
  return ranked.map(x=>[0,1,2].map(j=>Math.log(m.get(key(x.t.slice(0,j+1)))/m.get(key(x.t.slice(0,j))))));
 };
 const old=prep('s'),alt=prep('m');
 const change=(mask)=>{
  const out=ranked.map(({t,i})=>({t,i,s:old[i].reduce((z,v,j)=>z+((mask & (1<<j)) ? .45*v + .55*alt[i][j] : v),0)}));
  assert(out.every(x=>Number.isFinite(x.s)));
  return out.sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,10).map(x=>x.t);
 };
 return {firstOnly:change(1),secondOnly:change(2),thirdOnly:change(4),pairOnly:change(3)};
}
// Comparison fixed before this audit. Use only pre-race ten-ticket lists and verified entry.
// The original and combined intersection is immutable; only the newly added tail can move.
const referenceTime=Date.parse('2026-12-19T02:29:22.785Z');
const contains=(xs,t)=>xs.some(x=>key(x)===key(t));
const samePair=(xs,t)=>xs.some(x=>x[0]===t[0]&&x[1]===t[1]);
const guardNames=['consensus','single','pairOne','sameHead','pairAll','favoriteVote','strong','limitTwo','fullOne'];
// Follow-up to the first retention audit. Compare ALL five second-place
// boats, including their exposure (how many tickets were actually removed).
// No result is consumed when creating the five alternative sets.
const seconds=B.slice(1);
function priority(t){
 const data=t.base.filter(x=>x[0]===1&&!contains(t.combined,x));
 const visible=seconds.map(b=>data.filter(x=>x[1]===b));
 return {data,visible};
}
function byPair(t,flags,restore){
 const {data,visible}=priority(t), alt={};
 for(const [i,b] of seconds.entries()){
  const choose=flags.course[0]===1?visible[i]:[];
  alt['only1'+b]=restore(choose,1);
  alt['first1'+b]=restore(choose.length?choose:flags.course[0]===1?data:[],1);
 }
 return alt;
}
function pairSummary(group,rows){
 if(!rows.length)return;
 const table=seconds.map(b=>({b,base:0,removed:0,races:0,loss:0,kept:0,attempts:0,restored:0,surrendered:0,first:0,firstRestore:0,firstGive:0,rank:[0,0,0,0]}));
 let current=0,combined=0,single=0,allLost=0;
 for(const {tickets:t,y} of rows){
  const before=contains(t.base,y),hit=contains(t.combined,y);
  current+=+before;combined+=+hit;single+=+contains(t.single,y);
  allLost+=+(before&&!hit);
  const {visible}=priority(t);
  for(const [i,v] of table.entries()){
   const {b}=v,removed=visible[i];
   v.base+=t.base.filter(x=>x[0]===1&&x[1]===b).length;
   v.removed+=removed.length;v.races+=+(removed.length>0);
   if(y[0]===1&&y[1]===b&&before){
    if(hit)v.kept++;
    else {assert(contains(removed,y));v.loss++;v.rank[removed.findIndex(x=>key(x)===key(y))]++;}
   }
   const only=t['only1'+b],first=t['first1'+b],o=contains(only,y),f=contains(first,y);
   v.attempts+=+(!equal(only,t.combined));v.restored+=+(!hit&&o);v.surrendered+=+(hit&&!o);
   v.first+=+f;v.firstRestore+=+(!hit&&f);v.firstGive+=+(hit&&!f);
  }
 }
 assert(table.reduce((s,v)=>s+v.loss,0)<=allLost);
 for(const v of table)assert.equal(v.first,combined+v.firstRestore-v.firstGive);
 log('PAIR',{group,n:rows.length,current,combined,single,table});
}
// Chronological diagnostic only. Do not use today's outcomes in choosing a pair.
// At least one completed day required. Keep the default single restoration on ties.
function walkPairs(rows){
 const dates=[...new Set(rows.map(r=>r.date))].sort();
 const names=['single',...seconds.map(b=>'first1'+b)];
 const totals=Object.fromEntries(names.map(n=>[n,0]));
 const byDay=[];let hits=0,n=0;
 for(const date of dates){
  const group=rows.filter(r=>r.date===date);
  const pick=names.reduce((a,b)=>totals[b]>totals[a]?b:a);
  const dayHits=Object.fromEntries(names.map(k=>[k,group.filter(r=>contains(r.tickets[k],r.y)).length]));
  byDay.push({date,pick,n:group.length,hits:dayHits[pick],single:dayHits.single});
  hits+=dayHits[pick];n+=group.length;
  for(const k of names)totals[k]+=dayHits[k];
 }
 log('WALK',{n,hits,totals,byDay});
}
function protect(t,flags){
 const {base,combined,am,favorite}=t;
 const removed=base.filter(x=>x[0]===1&&!contains(combined,x));
 const extra=combined.filter(x=>!contains(base,x));
 const inside=flags.course[0]===1;
 const morning=x=>contains(am,x), pair=x=>samePair(combined,x);
 const agreed=removed.filter(x=>inside&&morning(x)&&pair(x));
 function restore(want,cap=10,headOnly=false){
  const out=combined.slice();
  const spare=extra.filter(x=>!headOnly||x[0]===1).reverse();
  for(const x of want.slice(0,Math.min(spare.length,cap))){
   const lose=spare.shift();
   out[out.indexOf(lose)]=x;
  }
  assert(base.filter(x=>contains(combined,x)).every(x=>contains(out,x)));
  assert(out.every(x=>contains(base,x)||contains(combined,x)));
  return check(out);
 }
 // Primary: at most one former 1-X-Y, also held in the morning and still 1-X in the blend.
 const tests={
  ...byPair(t,flags,restore),
  consensus:restore(agreed,1),
  single:restore(removed.filter(x=>inside),1),
  pairOne:restore(removed.filter(x=>inside&&pair(x)),1),
  sameHead:restore(removed.filter(x=>inside&&pair(x)),1,true),
  pairAll:restore(removed.filter(x=>inside&&pair(x))),
  favoriteVote:restore(removed.filter(x=>inside&&contains(favorite,x)),1),
  strong:restore(!flags.risk?removed:[],1),
  limitTwo:restore(removed,Math.max(0,extra.length-2)),
  fullOne:restore(removed)
 };
 assert(base.filter(x=>x[0]===1).every(x=>contains(tests.fullOne,x)));
 return tests;
}
function guardReport(group,rows){
 if(!rows.length)return;
 const base={n:rows.length,current:0,both:0,gains:0,losses:0,neither:0,combined:0};
 const methods=Object.fromEntries(guardNames.map(n=>[n,{hits:0,kept:0,recovered:0,forgone:0,remaining:0,changed:0,slots:0}]));
 const lost={byRank:Array(10).fill(0),depth:[0,0,0],second:Array(6).fill(0),third:Array(6).fill(0),trim:0,entry:0,regular:0,morning:0,inFavorite:0,inside:0,consensus:0};
 for(const {tickets:t,flags:f,y} of rows){
  const before=contains(t.base,y),after=contains(t.combined,y);
  base.current+=+before;base.combined+=+after;
  inc(base,before?(after?'both':'losses'):(after?'gains':'neither'));
  if(before&&!after){
   lost.byRank[t.base.findIndex(x=>key(x)===key(y))]++;
   lost.depth[depth(t.combined,y)]++;
   lost.second[y[1]-1]++;lost.third[y[2]-1]++;
   inc(lost,f.changed?'entry':f.risk?'trim':'regular');
   lost.morning+=+contains(t.am,y);lost.inFavorite+=+contains(t.favorite,y);
   lost.inside+=+(f.course[0]===1);
   lost.consensus+=+(y[0]===1&&f.course[0]===1&&contains(t.am,y)&&samePair(t.combined,y));
  }
  for(const name of guardNames){
   const m=methods[name],hit=contains(t[name],y);
   const count=t[name].filter(x=>!contains(t.combined,x)).length;
   m.changed+=+(count>0);m.slots+=count;m.hits+=+hit;
   if(!before&&after)inc(m,hit?'kept':'forgone');
   if(before&&!after)inc(m,hit?'recovered':'remaining');
   if(before===after)assert.equal(hit,before);
  }
 }
 for(const v of Object.values(methods)){
  assert.equal(v.kept+v.forgone,base.gains);
  assert.equal(v.recovered+v.remaining,base.losses);
  assert.equal(v.hits,base.both+v.kept+v.recovered);
 }
 log('GUARD',{group,base,lost,methods});
}
function checkReference(rows){
 const data=rows.filter(x=>x.date<'20261219'||x.observed<=referenceTime);
 const expected=[[127,56,57],[129,52,54],[101,47,48],[132,74,73],[127,59,67],[27,16,15]];
 const tally=expected.map((_,i)=>{
  const a=data.filter(r=>r.date==='202612'+(14+i));
  return [a.length,...['base','combined'].map(k=>a.filter(x=>contains(x.tickets[k],x.y)).length)];
 });
 const winners=Array(6).fill(0),losers=Array(6).fill(0);
 for(const {tickets:t,y} of data){
  const x=contains(t.base,y),z=contains(t.combined,y);
  if(x!==z)(x?losers:winners)[y[0]-1]++;
 }
 const ok=equal(tally,expected)&&equal(winners,[11,9,10,0,2,0])&&equal(losers,[22,0,0,0,0,0]);
 log('REFERENCE',{ok,tally,winners,losers});
 guardReport(ok?'reference':'cutoffOnly',data);
 pairSummary(ok?'reference':'cutoffOnly',data);walkPairs(data);
 pairSummary('firstFour',data.filter(x=>x.date<'20261218'));
 pairSummary('lastTwo',data.filter(x=>x.date>='20261218'));
 pairSummary('risk',data.filter(x=>x.flags.risk&&!x.flags.changed));
 pairSummary('other',data.filter(x=>!x.flags.risk||x.flags.changed));
 for(const date of new Set(data.map(x=>x.date)))pairSummary(date,data.filter(x=>x.date===date));
 pairSummary('extra',rows.filter(x=>x.date==='20261219'&&x.observed>referenceTime));
 guardReport('old14_17',data.filter(x=>x.date<'20261218'));
 guardReport('old18_19',data.filter(x=>x.date>='20261218'));
 guardReport('completeDays',data.filter(x=>x.date<'20261219'));
 for(const date of new Set(data.map(x=>x.date)))guardReport(date,data.filter(x=>x.date===date));
 for(const venue of new Set(data.map(x=>x.venue)))guardReport('venue'+venue,data.filter(x=>x.venue===venue));
 guardReport('newResults',rows.filter(x=>x.date==='20261219'&&x.observed>referenceTime));
}
// Inner neighbour analysis. Decisions use only morning stats and verified
// exhibition entry. Actual kimarite is read after all ten-ticket sets are fixed.
const followCut=Date.parse('2026-12-19T02:36:00Z');
function neighbour(c,s,order=B){
 const boat=c.boats[s-1],inner=c.boats[s-2];
 if(order[0]!==1||order.indexOf(s)!==order.indexOf(s-1)+1)return 'entry';
 if(![boat.st,inner.st].every(Number.isFinite))return 'missing';
 const better=boat.win>inner.win,faster=boat.st<inner.st;
 return better?(faster?'both':'win'):(faster?'st':'neither');
}
function learnThird(training){
 assert(training.length&&training.every(r=>r.date<='20261213'));
 const prior={};
 for(const s of [3,5]){
  const a={all:[0,0,0,0,0,0],both:[0,0,0,0,0,0],n:0};
  for(const r of training){
   const [first,second,third]=r.actual;
   if(first!==1)continue;
   const up=neighbour(r.c,s)==='both';
   if(up)a.n++;
   if(second!==s)continue;
   a.all[third-1]++;
   if(up)a.both[third-1]++;
  }
  const count=a.all.reduce((x,y)=>x+y,0),sum=a.both.reduce((x,y)=>x+y,0);
  a.prob=a.all.map((v,i)=>i===0||i===s-1?0:(a.both[i]+12*(v+1)/(count+4))/(sum+12));
  assert(Math.abs(a.prob.reduce((x,y)=>x+y)-1)<1e-9);
  prior[s]=a;
 }
 return prior;
}
// Post-hoc 1-5 experiment. Only the entry, ST and ability flag is used.
// No result, actual method or actual winner can trigger a change.
function protectFive(picks,flag){
 const picks15=[[1,5,2],[1,5,3]];
 const same=x=>x[0]===1&&x[1]===5;
 const run=(source,mode)=>{
  const t=source.slice();
  if(flag[5]!=='both')return t;
  // Exchange 1-5-4 / 1-5-6 first. Never remove existing 1-5-2 or 1-5-3.
  for(const want of picks15){
   if(contains(t,want))continue;
   let idx=t.findLastIndex(x=>same(x)&&!contains(picks15,x));
   if(idx<0&&mode==='one')idx=t.findLastIndex(x=>x[0]===1&&!same(x));
   if(idx<0&&mode==='any')idx=t.findLastIndex(x=>!same(x));
   if(idx>=0)t[idx]=want;
  }
  if(mode==='pair')assert.deepEqual(t.map(x=>key(x.slice(0,2))),source.map(x=>key(x.slice(0,2))));
  if(mode==='one')assert.deepEqual(t.map(x=>x[0]),source.map(x=>x[0]));
  if(mode==='any')assert(picks15.every(x=>contains(t,x)));
  return check(t);
 };
 return {fivePair:run(picks.single,'pair'),fiveOne:run(picks.single,'one'),
  fiveForce:run(picks.single,'any'),fiveQuota:run(picks.quota,'pair')};
}
function edgeChoices(t,c,course,prior){
 const flag=Object.fromEntries([3,5].map(s=>[s,neighbour(c,s,course)]));
 const fav=x=>x[0]===1&&flag[x[1]]==='both';
 const {data}=priority(t),pool=data.filter(fav);
 // Preserve the same ten-ticket budget and destination slot as the single restoration.
 const replace=(ticket)=>{
  if(!ticket)return t.single;
  const i=t.single.findIndex(x=>!contains(t.combined,x));
  if(i<0||contains(t.combined,ticket))return t.single;
  const out=t.single.slice();out[i]=ticket;
  assert(out.filter(x=>!contains(t.single,x)).length<=1);
  return check(out);
 };
 const picks={current:t.base,combined:t.combined,single:t.single,prior13:t.first13,prior15:t.first15};
 picks.neighbour=replace(pool[0]);
 const forSecond=(xs,s)=>xs.filter(x=>x[1]===s).sort((x,y)=>prior[s].prob[y[2]-1]-prior[s].prob[x[2]-1])[0];
 picks.third=replace(pool.length?forSecond(pool,pool[0][1]):null);
 // Third-only test: keep the number of tickets for every ordered pair in the single restoration.
 const t3=t.single.slice();
 for(const s of [3,5]){
  if(flag[s]!=='both')continue;
  const options=B.filter(b=>b!==1&&b!==s).map(b=>[1,s,b]);
  const slots=t3.map((x,i)=>x[0]===1&&x[1]===s?i:-1).filter(i=>i>=0);
  if(!slots.length||slots.length===4)continue;
  const newOne=forSecond(options.filter(x=>!contains(t3,x)),s);
  const p=x=>prior[s].prob[x[2]-1];
  const old=slots.reduce((i,j)=>p(t3[i])>=p(t3[j])?j:i);
  if(p(newOne)>p(t3[old]))t3[old]=newOne;
 }
 assert.deepEqual(t.single.map(x=>key(x.slice(0,2))),t3.map(x=>key(x.slice(0,2))));
 picks.quota=check(t3);
 Object.assign(picks,protectFive(picks,flag));
 for(const x of Object.values(picks))check(x);
 return {flag,picks};
}
function edgeReport(group,rows){
 if(!rows.length)return;
 const n=rows.length,one=rows.filter(r=>r.y[0]===1),escape=one.filter(r=>r.method==='逃げ');
 const score={},stats={};
 for(const {edge:{picks},y} of rows){
  const base=contains(picks.single,y);
  for(const [k,ts] of Object.entries(picks)){
   const z=score[k]??={hit:0,gain:0,loss:0,changed:0,onePair:0,oneExact:0};
   const hit=contains(ts,y);
   z.hit+=+hit;z.gain+=+(hit&&!base);z.loss+=+(!hit&&base);
   z.changed+=+(!equal(ts.map(key).sort(),picks.single.map(key).sort()));
   if(y[0]===1){z.onePair+=+samePair(ts,y);z.oneExact+=+hit;}
  }
 }
 for(const v of Object.values(score))assert.equal(v.hit,score.single.hit+v.gain-v.loss);
 for(const s of [3,5]){
  const breakdown=stats[s]={};
  for(const {edge:{flag,picks},y,method} of rows){
   const v=breakdown[flag[s]]??={n:0,one:0,escape:0,second:0,escapeSecond:0,third:[0,0,0,0,0,0],escapeThird:[0,0,0,0,0,0],hit:0};
   v.n++;
   if(y[0]!==1)continue;
   v.one++;v.escape+=+(method==='逃げ');
   if(y[1]!==s)continue;
   v.second++;v.third[y[2]-1]++;v.hit+=+contains(picks.single,y);
   if(method==='逃げ'){v.escapeSecond++;v.escapeThird[y[2]-1]++;}
  }
  assert.equal(Object.values(breakdown).reduce((z,x)=>z+x.n,0),n);
 }
 log('EDGE',{group,n,one:one.length,escape:escape.length,noMethod:one.filter(x=>!x.method).length,score,stats});
}
function edgeAudit(rows,common){
 const old=r=>r.date<'20261219'||r.observed<=referenceTime;
 const fresh=r=>r.date==='20261219'&&r.end>followCut&&r.observed>followCut;
 const ref=rows.filter(old),next=rows.filter(fresh);
 const lockedEnd=Date.parse('2026-12-19T06:55:01.298Z');
 const initial=rows.filter(x=>x.date<'20261219'||x.observed<=lockedEnd);
 edgeReport('locked',initial);
 edgeReport('lockedExtra',initial.filter(x=>!old(x)));
 edgeReport('lockedFollow',initial.filter(fresh));
 edgeReport('lockedFive',initial.filter(x=>x.edge.flag[5]==='both'));
 edgeReport('additional',rows.filter(x=>x.date==='20261219'&&x.observed>lockedEnd));
 edgeReport('reference',ref);edgeReport('later',next);
 edgeReport('all',rows);edgeReport('sinceReference',rows.filter(r=>!old(r)));
 edgeReport('priorDays',ref.filter(r=>r.date<'20261218'));
 edgeReport('lastDays',ref.filter(r=>r.date>='20261218'));
 edgeReport('matchedLater',common.filter(fresh));
 for(const d of new Set(rows.map(x=>x.date)))edgeReport(d,rows.filter(x=>x.date===d));
 for(const [label,rs] of [['ref',ref],['later',next]]){
  edgeReport(label+'Both',rs.filter(x=>Object.values(x.edge.flag).includes('both')));
 }
}
function variants(c,b,am,{p,scores},model){
 const base=check(p.orders),favorite=check(p.favorite.orders);
 check(scores.map(x=>x.t),120);
 assert(scores.every(x=>Number.isFinite(x.s)));
 assert.deepEqual(scores.slice(0,10).map(x=>x.t),base);
 const flags=inspect(c,b),{course,risk}=flags;
 // Translate verified entry order back to boat numbers for every alternative.
 const mapped={...c,boats:course.map((boat,i)=>({...c.boats[boat-1],b:i+1}))};
 const mass=distribution(mapped,model);
 const ranked=scores.map(({t,s},i)=>{
  const m=mass.get(t.map(x=>course.indexOf(x)+1).join(''));
  return {t,i,s,m,mix:.45*s+.55*m};
 });
 const sort=k=>ranked.slice().sort((a,b)=>b[k]-a[k]||a.i-b.i).map(x=>x.t);
 const all=sort('mix'), raw=sort('s'), noOne=all.filter(t=>t[0]!==1);
 const pair=t=>10*t[0]+t[1],quota=new Map();
 for(const t of base)quota.set(pair(t),(quota.get(pair(t))||0)+1);
 const third=all.filter(t=>{const k=pair(t),n=quota.get(k)||0;if(!n)return false;quota.set(k,n-1);return true;});
 assert.deepEqual(third.map(pair).sort(),base.map(pair).sort());
 // Change at most 3 boat-one wins, keeping the leading seven tickets if all ten use 1.
 const cut=new Set(base.filter(x=>x[0]===1).slice(-3).map(key));
 const partial=base.filter(x=>!cut.has(key(x)));
 for(const t of noOne){if(partial.length===10)break;if(!partial.some(x=>key(x)===key(t)))partial.push(t);}
 const moved=course.some((x,i)=>x!==i+1);
 const tickets={am:am.orders,base,favorite,mix:all.slice(0,10),third,free:raw.slice(0,10),
  ...stages(ranked),modelOnly:sort('m').slice(0,10),
  combined:risk&&!moved?partial:all.slice(0,10),
  targeted:moved?all.slice(0,10):risk?partial:base,
  conditional:risk?noOne.slice(0,10):base,trim:risk?partial:base,
  head1:raw.filter(t=>t[0]===1).slice(0,10),drop1:noOne.slice(0,10),
  selective:p.integration?base:all.slice(0,10),amFavorite:am.favorite.orders};
 Object.assign(tickets,protect(tickets,flags));
 for(const x of Object.values(tickets))check(x);
 return {tickets,flags:{...flags,profile:!!p.integration,weather:p.coverage.weather,trace:p.coverage.trace,
  changed:course.some((x,i)=>x!==i+1)}};
}
const depth=(ts,y)=>ts.reduce((m,x)=>Math.max(m,x[0]!==y[0]?0:x[1]!==y[1]?1:x[2]!==y[2]?2:3),0);
function changes(group,rs){
 if(!rs.length)return;
 const table={};
 for(const {tickets:t,y} of rs){
  const d=depth(t.base,y);
  for(const name of ['trim','mix','combined','targeted','firstOnly','secondOnly','thirdOnly','pairOnly','modelOnly']){
   const q=table[name]??={depth:[0,0,0,0],from:[0,0,0],to:[0,0,0],gainWinner:[0,0,0,0,0,0],lossWinner:[0,0,0,0,0,0]};
   const next=depth(t[name],y);q.depth[next]++;
   if(next===3&&d!==3){q.from[d]++;q.gainWinner[y[0]-1]++;}
   if(next!==3&&d===3){q.to[next]++;q.lossWinner[y[0]-1]++;}
  }
 }
 log('CHANGES',{group,n:rs.length,table});
}
function report(group,rs){
 if(!rs.length)return;
 const out={group,n:rs.length,venues:new Set(rs.map(x=>x.venue)).size,one:0,depth:[0,0,0,0],amDepth:[0,0,0,0],methods:{}};
 for(const {tickets:t,y} of rs){
  const hit=depth(t.base,y)===3;
  out.one+=+(y[0]===1);out.depth[depth(t.base,y)]++;out.amDepth[depth(t.am,y)]++;
  for(const [name,ts] of Object.entries(t)){
   const v=out.methods[name]??=[0,0,0,0];
   const h=depth(ts,y)===3;
   v[0]+=+h;v[1]+=+(h&&!hit);v[2]+=+(!h&&hit);
   v[3]+=+(!equal(ts.map(key).sort(),t.base.map(key).sort()));
  }
 }
 for(const [h,g,l] of Object.values(out.methods))assert.equal(h,out.depth[3]+g-l);
 log('GROUP',out);
}
async function audit(w,read,now){
 const training=[],pool=[],frozen=[],common=[];
 let model,prior;
 for(let d=Date.UTC(2026,10,30);d<=Date.UTC(2026,11,19);d+=86400000){
  const date=new Date(d).toISOString().slice(0,10).replaceAll('-','');
  if(date>day(now))break;
  const test=date>'20261213',later=date>='20261218';
  if(test&&!model){model=fit(training,0);assert(model);prior=learnThird(training);log('THIRD_TRAIN',prior);log('FIT',{n:model.n,through:'20261213'});}
  const m=await read('morning:'+date);
  const records=m?.date===date&&Array.isArray(m.records)?m.records.filter(Boolean):[];
  if(!records.length)continue;
  const seen={},cov={date,total:records.length},ready=[];
  for(const r of records)inc(seen,id(r));
  const archive=test?await read('before-archive:v1:'+date):null;
  for(const r of records){
   const k=id(r),end=Date.parse(r.deadlineAt),start=Date.parse(r.capturedAt);
   if(seen[k]!==1||r.date!==date||!w.validSavedMorningRecord(r,date)||r.collectionPhase!=='morning_08'||
      new Date(start+32400000).getUTCHours()!==8||!(start<end&&start<=now)){inc(cov,'invalid');continue;}
   if(!(end<=now)){inc(cov,'future');continue;}
   const c=card(r);
   if(!test){if(c)ready.push({r,c});continue;}
   const b=archive?.date===date?archive.records?.[k]:null;
   const at=Date.parse(b?.capturedAt);
   const timed=b&&b.reviewReference!==true&&at>=start&&at<end&&end-at<=900000;
   if(!c)inc(cov,'missingCard');
   if(!timed)inc(cov,'noTimedBefore');
   ready.push({r,c,b:timed?b:null});
  }
  // Before reading outcomes, build all ten-ticket sets. Also audit stored
  // predictions independently of whether the last exhibition archive survived.
  if(test){
   let i=0;
   async function collect(){
    while(i<ready.length){
     const x=ready[i++],{r,c,b}=x,k=date+':'+id(r);
     let late=null;
     if(later){
      const snapshot=await read('g2-before-frozen:v1:'+k);
      const saved=w.axisUnifiedSavedBefore(snapshot,r,date,now);
      const morning=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,now);
      if(saved&&morning){
       x.saved={base:check(saved.orders),am:check(morning.orders),favorite:check(saved.favorite.orders),amFavorite:check(morning.favorite.orders)};
       inc(cov,'frozenPair');
      }
      if(c&&b)late=await read('recent50-evidence:v1:'+k);
     }
     if(!c||!b)continue;
     const am=w.replay(r).p,live=w.replay(r,b,late);
     if(!am||!live.p||live.p.beforeCapturedAt!==b.capturedAt){inc(cov,'unavailable');continue;}
     x.pred=variants(c,b,am,live,model);x.pred.edge=edgeChoices(x.pred.tickets,c,x.pred.flags.course,prior);inc(cov,'replay');
     if(x.saved&&equal(x.saved.base,live.p.orders)&&equal(x.saved.am,am.orders))inc(cov,'same');
    }
   }
   await Promise.all(Array.from({length:4},collect));
  }
  const a=await read('result-archive:v1:'+date);
  for(const {r,c,pred,saved} of ready){
   const q=settle(w,r,a,now);
   inc(cov,q.status);
   if(q.status!=='settled')continue;
   if(!test){training.push({date,c,actual:q.actual,payout:q.payout});continue;}
   const row={date,venue:r.venue,y:q.actual,end:Date.parse(r.deadlineAt),method:a.records[id(r)].raceTraits?.kimarite??null,observed:Date.parse(a.records[id(r)].capturedAt)};
   if(saved)frozen.push({...row,tickets:saved});
   if(!pred)continue;
   pool.push({...row,...pred});
   if(saved&&equal(saved.base,pred.tickets.base)&&equal(saved.am,pred.tickets.am))common.push({...row,...pred});
  }
  if(test)log('DAY',cov);
 }
 checkReference(pool);
 edgeAudit(pool,common);
 pairSummary('matched',common.filter(x=>x.date<'20261219'||x.observed<=referenceTime));
 guardReport('matchedBeforeCut',common.filter(x=>x.date<'20261219'||x.observed<=referenceTime));
 log('KEY','methods = [hits, gained vs before, lost vs before, changed sets]. depth = [no winner, no pair, no third, hit]');
 for(const date of new Set(pool.map(x=>x.date)))report(date,pool.filter(x=>x.date===date));
 for(const [name,rows] of [['early',pool.filter(x=>x.date<'20261218')],['later',pool.filter(x=>x.date>='20261218')],['all',pool]]){
  report(name,rows);
  for(const f of ['risk','profile','changed','weather','trace','weak','behind','slow']){
   for(const val of [true,false])report(name+'_'+f+'_'+val,rows.filter(x=>x.flags[f]===val));
  }
 }
 for(const [name,rs] of [['all',pool],['matched',common],['early',pool.filter(x=>x.date<'20261218')],['closed',pool.filter(x=>x.date<'20261219')]]){
  changes(name,rs);
  if(name==='closed')report(name,rs);
 }
 for(const date of new Set(pool.map(x=>x.date)))changes(date,pool.filter(x=>x.date===date));
 report('saved',frozen);report('matched',common);
 for(const date of new Set(frozen.map(x=>x.date)))report('saved_'+date,frozen.filter(x=>x.date===date));
 for(const venue of new Set(pool.map(x=>x.venue)))report('venue_'+venue,pool.filter(x=>x.venue===venue));
 log('END',{n:pool.length,saved:frozen.length,matched:common.length});
}
async function test(w){
 const r=fixture('20261218'),c=card(r),am=w.replay(r).p;
 const b={date:r.date,venue:r.venue,race:r.race,deadlineAt:r.deadlineAt,capturedAt:new Date(Date.parse(r.deadlineAt)-600000).toISOString(),
  exhibition:{verified:true,rows:r.raceCard.racers.map(x=>({...x,exhibitionTime:6.8-.01*x.boat}))},
  start:{verified:true,rows:B.map(boat=>({boat,course:boat}))}};
 const orig=JSON.stringify([r,b]);
 const live=w.replay(r,b);
 assert(live.p&&am);
 assert.deepEqual(w.axisNewResearchForecast(r,r.date,b).orders,live.p.orders);
 assert(!w.replay(r,{...b,capturedAt:r.deadlineAt}).p);
 const train=live.scores.map(x=>({date:'20261213',actual:x.t,c,payout:100}));
 assert.throws(()=>fit([{...train[0],date:r.date}],0));
 const model=fit(train,0),q=variants(c,b,am,live,model);
 assert.deepEqual(q.tickets.firstOnly.length,10);
 assert.deepEqual(q.tickets.targeted,q.tickets.base);
 assert(!q.flags.risk);assert.deepEqual(q.tickets.base,q.tickets.trim);
 assert.equal(JSON.stringify([r,b]),orig);
 b.start.rows[0].course=2;b.start.rows[1].course=1;
 const z=variants(c,b,am,w.replay(r,b),model);
 assert(z.flags.risk);assert.deepEqual(z.tickets.targeted,z.tickets.mix);assert(z.tickets.conditional.every(t=>t[0]!==1));
 assert.deepEqual([[4,5,6],[1,5,6],[1,2,6],[1,2,3]].map(t=>depth([[1,2,3]],t)),[0,1,2,3]);
 const ten=s=>check(s.split(' ').map(x=>Array.from(x,Number)));
 const base=ten('123 124 125 126 132 134 135 136 142 143');
 const combined=ten('123 124 125 126 132 134 135 136 152 213');
 const tests=protect({base,am:base,favorite:base,combined},{course:B,risk:false});
 assert.deepEqual(tests.consensus,combined);
 assert(contains(tests.single,[1,4,2])&&!contains(tests.single,[2,1,3]));
 assert(contains(tests.sameHead,[2,1,3]));
 const alt=ten('123 124 125 126 132 134 135 136 145 213');
 const a=protect({base,am:base,favorite:base,combined:alt},{course:B,risk:false});
 assert(contains(a.consensus,[1,4,2])&&!contains(a.consensus,[2,1,3]));
 assert(contains(a.sameHead,[1,4,2])&&contains(a.sameHead,[2,1,3]));
 assert.deepEqual(protect({base,am:alt,favorite:base,combined:alt},{course:B,risk:false}).consensus,alt);
 assert.deepEqual(protect({base,am:base,favorite:base,combined:alt},{course:[2,1,3,4,5,6],risk:true}).consensus,alt);
 const other=ten('123 124 125 126 132 134 135 142 145 213');
 const y=protect({base,am:base,favorite:base,combined:other},{course:B,risk:false});
 assert(contains(y.first13,[1,3,6])&&!contains(y.first13,[1,4,3]));
 assert(contains(y.first14,[1,4,3])&&!contains(y.first14,[1,3,6]));
 assert.deepEqual(y.only15,other);
 assert.deepEqual(y.first15,y.single);
 for(const b of seconds)assert.deepEqual(y['first1'+b].filter(t=>contains(base,t)).length,9);
 const prior=learnThird(train);
 assert.throws(()=>learnThird([{...train[0],date:r.date}]));
 const trial=structuredClone(c);
 trial.boats[2].st=.1;trial.boats[2].win=9;
 assert.equal(neighbour(trial,3),'both');
 assert.equal(neighbour(trial,3,[1,2,4,3,5,6]),'entry');
 trial.boats[2].st=trial.boats[1].st;
 assert.equal(neighbour(trial,3),'win');
 trial.boats[2].st=null;
 assert.equal(neighbour(trial,3),'missing');
 trial.boats[2].st=.1;
 const swap=ten('123 124 125 126 132 134 135 142 145 213');
 const t={base,combined:swap,...protect({base,am:base,favorite:base,combined:swap},{course:B,risk:false})};
 const probe=edgeChoices(t,trial,B,prior);
 assert(contains(probe.picks.neighbour,[1,3,6]));
 assert.deepEqual(edgeChoices(t,trial,[2,1,3,4,5,6],prior).picks.neighbour,t.single);
 const example=ten('123 124 125 126 132 134 135 142 154 213');
 const f=protectFive({single:example,quota:example},{5:'both'});
 assert(contains(f.fivePair,[1,5,2])&&!contains(f.fivePair,[1,5,3]));
 assert(contains(f.fiveOne,[1,5,3])&&contains(f.fiveOne,[2,1,3]));
 assert(contains(f.fiveForce,[1,5,3])&&!contains(f.fiveForce,[2,1,3]));
 assert.deepEqual(protectFive({single:example,quota:example},{5:'win'}).fiveForce,example);
 log('TEST','ok');
}
const w=await engine();
if(process.argv[2]==='--self-test')await test(w);
else if(process.argv[2]==='--audit')await readArchive((read,now)=>audit(w,read,now));
else throw Error('Use --self-test or --audit');
