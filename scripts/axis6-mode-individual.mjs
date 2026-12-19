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
 let model;
 for(let d=Date.UTC(2026,10,30);d<=Date.UTC(2026,11,19);d+=86400000){
  const date=new Date(d).toISOString().slice(0,10).replaceAll('-','');
  if(date>day(now))break;
  const test=date>'20261213',later=date>='20261218';
  if(test&&!model){model=fit(training,0);assert(model);log('FIT',{n:model.n,through:'20261213'});}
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
     x.pred=variants(c,b,am,live,model);inc(cov,'replay');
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
   const row={date,venue:r.venue,y:q.actual};
   if(saved)frozen.push({...row,tickets:saved});
   if(!pred)continue;
   pool.push({...row,...pred});
   if(saved&&equal(saved.base,pred.tickets.base)&&equal(saved.am,pred.tickets.am))common.push({...row,...pred});
  }
  if(test)log('DAY',cov);
 }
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
 log('TEST','ok');
}
const w=await engine();
if(process.argv[2]==='--self-test')await test(w);
else if(process.argv[2]==='--audit')await readArchive((read,now)=>audit(w,read,now));
else throw Error('Use --self-test or --audit');
