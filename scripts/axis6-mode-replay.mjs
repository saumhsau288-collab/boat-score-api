// AXIS 6 morning audit only. No KV writes, user identifiers, raw exports or deployments.
// Node 22+, repository root. --self-test requires no account or network.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

import {fitTail,pathTerms,auditDay,diagnostics,diagnosticTests} from './axis6-mode-diagnostics.mjs';

import {fitScores,calibrate,assign,lockDay,reportFit,summarizePair,screeningTests} from './axis6-mode-selection.mjs';

const version='axis6_mode_replay_20261218_v5';
const B=[1,2,3,4,5,6], bands=[0,2000,3000,5000], endTrain='20261213';
const perm=(a,n=6)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(x=>B.includes(x));
const key=t=>t.join(''), id=p=>p.venue+':'+p.race;
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(t=>perm(t,3))&&new Set(a.map(key)).size===n;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const num=(x,min,max)=>x!=null&&typeof x!=='boolean'&&String(x).trim()!==''&&Number.isFinite(+x)&&+x>=min&&+x<=max?+x:null;
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
const inc=(o,k)=>o[k]=(o[k]||0)+1;
const sha=x=>createHash('sha256').update(x).digest('hex');

// Same worker code and inputs. Only move the profile activation date in an
// ephemeral, offline module for Dec 14-17. The seed cutoff is never moved.
// Access the 120 post-profile scores before the existing ten-ticket cut.
async function worker(){
 const src=readFileSync('worker.js','utf8');
 assert.equal(sha(src),'7a0169f21e004ff5834a32c1a0395b0e178c9a17f5a476ae83e2aa628a1511be');
 const gate="effective:'20261218',historyThrough:'20261213'";
 const seam='if(unified)candidates.splice(0,candidates.length,...unified.candidates);';
 // Inspect the exact non-main pool inside the original chooser, before ranking.
 const inspect='const hash=s=>{let h=2166136261';
 for(const marker of [gate,seam,inspect])assert.equal(src.split(marker).length,2);
 // Duplicate the frozen morning forecast for research. Only relax the 2nd/3rd gap.
 const pairSource=src.slice(src.indexOf('function axisPairBatchForecast('),src.indexOf(' // Pattern 12 strict favorite:'));
 assert.equal(pairSource.split('if(!g||g.gap<10)return null;').length,2);
 const expanded=pairSource.replace('function axisPairBatchForecast(','export function expandedPair(')
  .replace("if(date<'20261216'||","if(date<'20261214'||")
  .replace('if(!g||g.gap<10)return null;','if(!g)return null;')
  .replace('pair:[i.boat,o.boat],gap:g.gap','ranks:rows,pair:[i.boat,o.boat],gap:g.gap');
 const moduleText=src.replace(gate,"effective:'20261214',historyThrough:'20261213'")
  .replace(inspect,'if(model===null)return pool.map(({p})=>id(p));\n '+inspect)
  .replace(seam,seam+'\n __scores=candidates.map(t=>({order:t.order.slice(),score:t.score}));')+
  '\n'+expanded+'\n'+
  '\nlet __scores=null;\nexport function replay(row){__scores=null;const p=axisNewResearchForecastCore(row,row.date,null,null,false,null,row.date<"20261218");return {p,scores:__scores};}\n'+
  'export {validSavedMorningRecord,axisNewResearchSaved,axisNewResearchSettlement,axisG2MorningRows,axisG2MorningDisplaySelection,axisPairBatchRead,axisG2PayoutTrialChoose,axisNewResearchForecast,axisG2PayoutTrialKeys,axisG2PayoutTrialFit,axisG2ReadMorningSelection};\n';
 const file='./.axis-modes-'+randomUUID()+'.mjs';
 writeFileSync(file,moduleText,{flag:'wx',mode:0o600});
 try{return await import(pathToFileURL(file));}finally{unlinkSync(file);}
}

// No actual result fields, actual entry, exhibition, final ST, odds or payout in predictors.
function card(row){
 const stats=row.raceCard?.statsByBoat;
 if(!Array.isArray(stats)||!perm(stats.map(x=>x.boat)))return null;
 const boats=B.map(b=>{
  const t=stats.find(x=>x.boat===b),q=t.nationwide;
  return {b,win:num(q?.winRate,.01,10),two:num(q?.secondPlaceRate,0,100),
    three:num(q?.thirdPlaceRate,0,100),motor:num(t.motor?.secondPlaceRate,.01,100),
    st:num(t.averageST,.01,.5),local:num(t.local?.winRate,.01,10)};
 });
 if(boats.some(t=>t.win===null||t.two===null||t.three===null||t.two>t.three))return null;
 // Omit the whole relative term if any boat lacks verified data. Motor 0 is missing.
 for(const f of ['win','two','three','motor','st','local']){
  const ok=boats.every(t=>t[f]!==null);
  for(const t of boats)t[f+'R']=ok?boats.reduce((s,x)=>s+Math.sign(t[f]-x[f]),0)/5*(f==='st'?-1:1):0;
 }
 return {venue:row.venue,boats,stComplete:boats.every(t=>t.st!==null),motorComplete:boats.every(t=>t.motor!==null)};
}

// Fit conditional choices (first, second given first, third given first two).
// The prefixes at inference are enumerated for ALL 120 orders, never observed finishes.
// Venue by inner/outer and venue by boat 1 are shrunk via scaled ridge terms.
function features(c,prefix,b,path=false){
 const t=c.boats[b-1],inside=c.boats[b-2],j=prefix.length,[a,d]=prefix;
 const adj=h=>+(Math.abs(b-h)===1),outside=h=>+(b===h+1);
 const delta=inside&&c.stComplete?Math.max(-2,Math.min(2,(inside.st-t.st)/.03)):0;
 const x=[...B.slice(0,5).map(k=>+(k===b)),t.winR,t.localR,t.twoR,t.threeR,t.motorR,t.stR,delta,
   +(b>=4)*t.stR,+(b===1)*t.winR,inside?t.winR-inside.winR:0];
 if(j>0)x.push(adj(a),outside(a),+(b===1&&a>=4),+(b>a&&a>=3),adj(a)*t.motorR);
 if(j>1)x.push(adj(d),outside(d),+((b-a)*(b-d)<0),+(Math.abs(a-d)===1&&(adj(a)||adj(d))),
    +(a>=3&&d>=3&&b<Math.min(a,d)),+(b>Math.max(a,d)));
 if(path&&j===2)x.push(...pathTerms(c,prefix,b));
 // Sparse venue terms stored as two indices appended separately.
 return {x,v:(c.venue-1)*2,one:.38*+(b===1),outer:.38*+(b>=4)};
}
const logit=(f,w)=>dot(f.x,w.x)+f.one*w.v[f.v]+f.outer*w.v[f.v+1];
function soft(logs){
 const m=Math.max(...logs),e=logs.map(x=>Math.exp(x-m)),s=e.reduce((a,b)=>a+b,0);
 return e.map(x=>x/s);
}
function choice(c,pre,path=false){
 return B.filter(b=>!pre.includes(b)).map(b=>({b,f:features(c,pre,b,path)}));
}
function fitPosition(rows,j,path=false){
 const groups=rows.map(r=>({target:r.actual[j],choices:choice(r.c,r.actual.slice(0,j),path)}));
 const zero=()=>({x:Array(groups[0].choices[0].f.x.length).fill(0),v:Array(48).fill(0)});
 const w=zero(),lambda=12;
 // Deterministic L2-regularized multinomial likelihood, intercept cancels by race.
 for(let it=0;it<95;it++){
  const g=zero();
  for(const {target,choices} of groups){
   const pr=soft(choices.map(q=>logit(q.f,w)));
   for(let i=0;i<choices.length;i++){
    const {b,f}=choices[i],d=+(b===target)-pr[i];
    for(let l=0;l<f.x.length;l++)g.x[l]+=d*f.x[l];
    g.v[f.v]+=f.one*d;g.v[f.v+1]+=f.outer*d;
   }
  }
  for(const k of ['x','v'])for(let l=0;l<w[k].length;l++)w[k][l]+=.44*(g[k][l]-lambda*w[k][l])/groups.length;
 }
 assert.ok([...w.x,...w.v].every(Number.isFinite));return w;
}
function fit(train,h,through=endTrain){
 assert.ok(train.every(r=>r.date<=through&&perm(r.actual,3)&&r.payout>0));
 const rows=train.filter(r=>r.payout>=h);
 return rows.length<80?null:{n:rows.length,weights:[0,1,2].map(j=>fitPosition(rows,j))};
}
// Only the third conditional distribution changes. Preserve the first two
// position fits and the quota of each ordered pair in the current ten.
function fitPath(train,base){
 if(!base)return null;
 const rows=train.filter(r=>r.payout>=2000);
 assert.ok(rows.length===base.n&&rows.every(r=>r.date<=endTrain&&perm(r.actual,3)));
 return {n:rows.length,path:true,weights:[...base.weights.slice(0,2),fitPosition(rows,2,true)]};
}
function distribution(c,model){
 const table=new Map();
 function visit(pre,s){
  const j=pre.length;
  if(j===3){table.set(key(pre),s);return;}
  const qs=choice(c,pre,model.path),p=soft(qs.map(q=>logit(q.f,model.weights[j])));
  qs.forEach(({b},i)=>visit([...pre,b],s+Math.log(p[i])));
 }
 visit([],0);
 assert.equal(table.size,120);assert.ok(Math.abs([...table.values()].reduce((s,v)=>s+Math.exp(v),0)-1)<1e-8);
 return table;
}

// One exploratory first-place change: keep all previously represented
// heads. Take two lowest-ranked tickets of the most frequent head only
// when at least one remains. Use a 3,000+ training model to rank unseen
// heads by marginal probability, then take the best two conditional orders.
function extendHead(base,logMass){
 assert.ok(valid(base,10)&&logMass.size===120);
 const freq=B.map(b=>base.filter(t=>t[0]===b).length);
 const max=Math.max(...freq);
 if(max<3||freq.every(Boolean))return base;
 // Ties favor the head of the earliest original ticket.
 const donor=base.find(t=>freq[t[0]-1]===max)[0];
 const unseen=B.filter(b=>freq[b-1]===0).map(b=>{
  const options=[...logMass.entries()].filter(([k])=>Number(k[0])===b)
   .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return {b,mass:options.reduce((s,[,p])=>s+Math.exp(p),0),options};
 }).sort((a,b)=>b.mass-a.mass||a.b-b.b);
 let n=0;
 const retained=base.filter(t=>t[0]!==donor||++n<=max-2);
 const out=[...retained,...unseen[0].options.slice(0,2).map(([k])=>k.split('').map(Number))];
 assert.ok(valid(out,10)&&retained.length===8&&base.every(t=>out.some(x=>x[0]===t[0])));
 return out;
}
// Keep the existing favorite and saved predictions untouched.
// Primary = 55% conditional model in log space. Secondary = same 1-2 quotas,
// so only third-place choices within existing first/second pairs can change.
function rerank(c,scores,model){
 const orders=scores.map(x=>x.order);
 assert.ok(valid(orders,120)&&scores.every(x=>Number.isFinite(x.score)));
 const m=distribution(c,model),base=orders.slice(0,10),quota=new Map();
 const pair=t=>t[0]*10+t[1];
 for(const t of base)quota.set(pair(t),(quota.get(pair(t))||0)+1);
 const ranked=scores.map(({order,score},i)=>({order,i,value:.45*score+.55*m.get(key(order))}))
   .sort((a,b)=>b.value-a.value||a.i-b.i).map(t=>t.order);
 const primary=ranked.slice(0,10),third=[];
 for(const t of ranked){const n=quota.get(pair(t))||0;if(n){third.push(t);quota.set(pair(t),n-1);}}
 assert.ok(valid(primary,10)&&valid(third,10));
 assert.deepEqual(third.map(pair).sort(),base.map(pair).sort());
 return {primary,third,mass:m};
}

// The result check is a scoring step, never an input to card(), replay() or rerank().
function settle(w,r,a,now){
 if(a?.date!==r.date||!a.records||!a.exclusions)return {status:'missingArchive'};
 const k=id(r),f=a.records[k];
 if(a.exclusions[k]||f?.refundStatus==='yes'||f?.excluded===true||f?.excludedBoats?.length||
    f?.boats?.some(x=>/転覆|フライング|返還|^F$/.test(String(x.status))))return {status:'excluded'};
 if(Date.parse(r.deadlineAt)>now)return {status:'upcoming'};
 if(!f||!perm(f.finishOrder))return {status:'pending'};
 const q=w.axisNewResearchSettlement({order:[1,2,3]},r,a,r.date,now);
 if(q.status!=='settled')return {status:q.status};
 return {status:'settled',actual:q.actual,payout:q.payout};
}
function predict(w,row,c,models,savedOnly){
 const {p,scores}=w.replay(row);
 if(!p||!scores||!valid(p.orders,10)||!valid(scores.map(x=>x.order),120)||
   !equal(p.orders,scores.slice(0,10).map(x=>x.order)))return {error:'noReplay'};
 if(savedOnly){
  const s=w.axisNewResearchSaved(row.morningNewResearch,row,row.date,'morning');
  if(!s)return {error:'noFrozen'};
  if(!equal(p.orders,s.orders)||!equal(p.favorite?.orders,s.favorite?.orders))return {error:'frozenMismatch'};
 }
 const hitset=arr=>new Set(arr.map(key));
 const tickets={base:hitset(p.orders)},masses={};
 for(const h of bands){
  const m=models[h];if(!m)continue;
  const {primary,third,mass}=rerank(c,scores,m);
  masses[h]=mass;
  if(h===3000)tickets.head2=hitset(extendHead(p.orders,mass));
  tickets['mix'+h]=hitset(primary);tickets['third'+h]=hitset(third);
 }
 if(models.path)tickets.path2000=hitset(rerank(c,scores,models.path).third);
 return {tickets,masses,profile:!!p.integration};
}
function aggregate(data){
 const table={};
 for(const r of data){
  const win=key(r.actual),base=r.tickets.base.has(win);
  for(const h of bands){
   if(r.payout<h)continue;
   const t=table[h]??={n:0,base:0,models:{}};t.n++;t.base+=+base;
   for(const [k,p] of Object.entries(r.tickets)){
    if(k==='base')continue;
    const m=t.models[k]??={hits:0,gain:0,loss:0};
    const hit=p.has(win);m.hits+=+hit;m.gain+=+(hit&&!base);m.loss+=+(!hit&&base);
   }
  }
 }
 return table;
}
function print(name,x){console.log('AXIS_MODE_'+name+' '+JSON.stringify(x));}
async function selections(w,records,date,read,coverage){
 const labels=new Map(),eligible=new Set();
 if(date<'20261216')return {labels,eligible};
 const kv={get:async k=>JSON.stringify(await read(k))};
 const morning=w.axisG2MorningRows(records,date,null);
 const view=await w.axisG2MorningDisplaySelection(kv,date,morning,
  {main:[],upset:[],chaos:[]},[]);
 coverage.selection=view.g2PayoutTrialStatus;
 if(coverage.selection==='verified')for(const method of ['single','combined']){
  for(const t of view.g2PayoutTrial.groups[method]){
   const a=labels.get(id(t))||new Set();a.add(t.category);labels.set(id(t),a);
  }
 }
 coverage.selected=labels.size;coverage.ambiguous=[...labels.values()].filter(s=>s.size>1).length;
 if(coverage.selection==='verified'){
  const trial=view.g2PayoutTrial,at=Date.parse(trial.savedAt);
  const pair=trial.mainSource? w.axisPairBatchRead(await read('axis-pair-batch:v1:'+date),records,date,at):null;
  const main=pair?pair.rows:view.g2Categories.main;
  assert.equal(!!pair,!!trial.mainSource);
  assert.equal(pair?pair.savedAt:view.g2SelectionSavedAt,trial.mainSavedAt);
  const rows=morning.map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
  const ids=w.axisG2PayoutTrialChoose(records,rows,main,null,at,!!pair,date);
  coverage.main=main.length;coverage.expectedPool=trial.eligible;coverage.rebuiltPool=ids.length;
  // Require the original pool size and all saved picks. Never use a fallback main.
  const members=new Set(ids);
  if(members.size===trial.eligible&&ids.length===members.size&&[...labels.keys()].every(k=>members.has(k))
     &&main.every(p=>!members.has(id(p)))){
   for(const k of ids)eligible.add(k);
   coverage.poolVerified=true;
  }else coverage.poolVerified=false;
 }
 return {labels,eligible};
}
async function evaluate(w,reader,now){
 const train=[],replay=[],frozen=[],counts=[],today=day(now);
 const reference=[],screened=[];
 let models=null,tail=null,tails=null,limits=null;
 for(let t=Date.UTC(2026,10,30);t<=Date.UTC(2026,11,22);t+=86400000){
  const date=new Date(t).toISOString().slice(0,10).replaceAll('-','');
  if(date>today)break;
  const test=date>endTrain,savedOnly=date>='20261218';
  if(test&&!models){
   models=Object.fromEntries(bands.map(h=>[h,fit(train,h)]));
   print('FIT',{endTrain,N:train.length,models:Object.fromEntries(bands.map(h=>[h,models[h]?.n||0])),
     hash:sha(JSON.stringify(models))});
   assert.equal(sha(JSON.stringify(models)),'1da6ad64281f691e04180aaafcf3080b0d19aec8fa564e26fa58b97cca162397');
   models.path=fitPath(train,models[2000]);
   tail=fitTail(train);
   tails={3000:fitTail(train,3000),5000:tail};
  }
  if(date==='20261216'){
   limits=calibrate(reference,tails);
   print('LIMITS',{n:reference.length,limits});
  }
  const cache=new Map();
  const read=k=>{
   assert.ok(['morning:','result-archive:v1:','g2-morning-selection:v1:','g2-payout-trial:v1:','axis-pair-batch:v1:'].some(p=>k===p+date));
   if(!cache.has(k))cache.set(k,reader(k));
   return cache.get(k);
  };
  const m=await read('morning:'+date);
  const records=m?.date===date&&Array.isArray(m.records)?m.records:[];
  const cov={date,input:records.length,accepted:0};counts.push(cov);
  const n={};for(const row of records)if(row)inc(n,id(row));
  const {labels,eligible}=test&&records.length?await selections(w,records,date,read,cov):{labels:new Map(),eligible:new Set()};
  const cards=[],pool=[];
  for(const row of records){
   if(!row||n[id(row)]!==1||!w.validSavedMorningRecord(row,date)||row.collectionPhase!=='morning_08'||
    new Date(Date.parse(row.capturedAt)+32400000).getUTCHours()!==8||Date.parse(row.capturedAt)>now){inc(cov,'invalid');continue;}
   const c=card(row);
   if(!c){inc(cov,'missingCard');continue;}
   const selected=labels.get(id(row));
   const category=selected?.size===1?[...selected][0]:null;
   if(category)pool.push({id:id(row),category,c});
   const pred=test?predict(w,row,c,models,savedOnly):null;
   let pick=null;
   if(test&&!pred.error){
    const scores=fitScores(c,pred,tails);
    if(!limits)reference.push({date,scores});
    else{
     const allowed=eligible.has(id(row));
     pick={date,venue:row.venue,id:id(row),deadline:Date.parse(row.deadlineAt),category,eligible:allowed,tickets:pred.tickets,
       decision:assign(scores,limits,category,allowed)};
    }
    delete pred.masses;
   }else if(test)inc(cov,'unscored');
   cards.push({row,c,category,pred,pick});
  }
  // Lock the list before looking at any outcomes (including exclusion status).
  const flags=test&&date>='20261216'?auditDay(pool,tail,print,date):new Map();
  if(limits)lockDay(date,cards.flatMap(p=>p.pick?[p.pick]:[]),(tag,value)=>{
   // Compare all tickets and decisions against the pre-settlement log for the late races.
   if(date==='20261218'){
    assert.equal(value.later,100);
    assert.equal(value.laterHash,'053c5e53553fa311b59f15d02976223b57534d78255903ec233860b8ded1018a');
   }
   print(tag,value);
  });
  const a=await read('result-archive:v1:'+date);
  for(const {row,c,category,pred,pick} of cards){
   const q=settle(w,row,a,now);
   if(pick)screened.push({...pick,...q});
   if(q.status!=='settled'){inc(cov,q.status);continue;}
   if(!test){train.push({date,c,actual:q.actual,payout:q.payout});cov.accepted++;continue;}
   if(pred.error){inc(cov,pred.error);continue;}
   const group=savedOnly?frozen:replay;
   group.push({date,venue:row.venue,category,flags:flags.get(id(row)),profile:pred.profile,tickets:pred.tickets,actual:q.actual,payout:q.payout});
   cov.accepted++;
   if(pred.profile)inc(cov,'profile');
   if(category)inc(cov,category);
   if(!c.stComplete)inc(cov,'incompleteST');
   if(!c.motorComplete)inc(cov,'incompleteMotor');
  }
  print('DAY',cov);
 }
 summarizePair(screened,print);
 reportFit(screened,print);
 for(const [name,rows] of Object.entries({replay,frozen})){
  diagnostics(name,rows,print);
  const cohorts={all:rows,upset:rows.filter(r=>r.category==='upset'),chaos:rows.filter(r=>r.category==='chaos'),
    profile:rows.filter(r=>r.profile),fallback:rows.filter(r=>!r.profile)};
  for(const [cohort,a] of Object.entries(cohorts))print('REPORT',{name,cohort,table:aggregate(a)});
  for(const date of new Set(rows.map(r=>r.date)))print('SPLIT',{date,table:aggregate(rows.filter(r=>r.date===date))});
  for(const venue of new Set(rows.map(r=>r.venue))){
   const a=rows.filter(r=>r.venue===venue);
   const all=aggregate(a)[0];
   print('VENUE',{name,venue,n:a.length,base:all.base,hits:Object.fromEntries(Object.entries(all.models).map(([k,v])=>[k,v.hits]))});
  }
 }
 print('END',{version,retrospective:replay.length,frozen:frozen.length,days:counts.length,
  limits:'Research only. Dec14-17 historical replay, Dec18 onward matching stored forecasts as of run. Paid bands overlap. No adoption or live performance claim.'});
 return {train,replay,frozen,counts};
}

function fixture(date='20261214'){
 const midnight=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00:00Z');
 const ts=h=>new Date(midnight+h*3600000).toISOString();
 return {date,venue:7,race:2,capturedAt:ts(-1),deadlineAt:ts(2),collectionPhase:'morning_08',ready:true,
  officialVerified:true,statsVerified:true,rankedScores:B.map(boat=>({boat,score:50-boat})),predictedOrder:B.slice(),
  raceCard:{racers:B.map(boat=>({boat,name:'fixture'+boat,racerId:String(4120+boat)})),
   statsByBoat:B.map(boat=>({boat,nationwide:{winRate:7.3-boat*.42,secondPlaceRate:48-boat,thirdPlaceRate:62-boat},
    local:{winRate:4+.4*boat},averageST:.13+boat*.01,motor:{secondPlaceRate:30+boat}}))}};
}
async function selfTest(w){
 const r=fixture(),c=card(r),{p,scores}=w.replay(r);
 assert.ok(p?.integration);assert.ok(valid(scores.map(x=>x.order),120));assert.ok(valid(p.orders,10));
 const snapshot=JSON.stringify(r);
 const train=Array.from({length:150},(_,i)=>({date:endTrain,c,actual:scores[(i*7)%120].order,payout:6000}));
 assert.throws(()=>fit([{...train[0],date:r.date}],2000));
 diagnosticTests(c);screeningTests();
 const at=Date.parse(r.capturedAt),asSaved={...r,g2Saved:true};
 const check=(main,t)=>w.axisG2PayoutTrialChoose([r],[asSaved],main,null,t);
 assert.deepEqual(check([],at),[id(r)]);
 assert.deepEqual(check([r],at),[]);
 assert.deepEqual(check([],at-1),[]);
 assert.deepEqual(check([],Date.parse(r.deadlineAt)),[]);
 const tails=fitTail(train.map((r,i)=>({...r,payout:i<75?3000:1000})),3000);
 assert.equal(tails.prior,.5);
 const model=fit(train,2000),path=fitPath(train,model);
 assert.ok(path.path&&path.n===train.length);
 assert.ok(model);assert.equal(fit(train.slice(0,10),0),null);
 const {primary,third}=rerank(c,scores,model);
 assert.ok(valid(primary,10)&&valid(third,10));
 const pairs=a=>a.map(t=>t.slice(0,2).join('')).sort();
 assert.deepEqual(pairs(rerank(c,scores,path).third),pairs(p.orders));
 assert.deepEqual(pairs(third),pairs(p.orders));assert.throws(()=>rerank(c,scores.slice(1),model));
 assert.deepEqual(card({...r,payout:42,finishOrder:B}),c);
 const now=Date.parse('2026-12-18T13:00:00Z'),a={date:r.date,records:{'7:2':{date:r.date,venue:7,race:2,verified:true,refundStatus:'none',
  finishOrder:B,payouts:[{combination:'1-2-3',yen:5000}]}},exclusions:{}};
 assert.equal(settle(w,r,a,now).payout,5000);
 assert.equal(settle(w,r,a,Date.parse(r.capturedAt)).status,'upcoming');
 for(const status of ['F','転覆','返還'])assert.equal(settle(w,r,{...a,exclusions:{'7:2':{status}}},now).status,'excluded');
 a.records['7:2'].refundStatus='yes';assert.equal(settle(w,r,a,now).status,'excluded');
 a.records['7:2'].refundStatus='none';a.records['7:2'].payouts[0].combination='1-3-2';
 assert.equal(settle(w,r,a,now).status,'pending');
 const m=fixture('20261218');m.morningNewResearch=w.axisNewResearchForecast(m,m.date);
 const original=JSON.stringify(m);
 const sample=predict(w,m,card(m),{0:model,2000:model,3000:model,path},true);
 const all=scores.map(v=>v.order),onlyOne=all.filter(t=>t[0]===1).slice(0,10);
 const mass=new Map(all.map(t=>[key(t),Math.log(t[0]===4 ? .025 : .005)]));
 const multi=extendHead(onlyOne,mass);
 assert.equal(multi.filter(t=>t[0]===4).length,2);
 assert.deepEqual(multi.slice(0,8),onlyOne.slice(0,8));
 const full=[...B.map(b=>all.find(t=>t[0]===b)),...onlyOne.slice(1,5)];
 assert.deepEqual(extendHead(full,mass),full);
 assert.equal(sample.tickets.head2.size,10);
 assert.ok(sample.tickets.path2000.size===10);
 const incomplete=fixture();incomplete.raceCard.statsByBoat[1].averageST=null;
 const missing=card(incomplete);
 assert.ok(!missing.stComplete&&rerank(missing,scores,path).third.length===10);
 assert.equal(JSON.stringify(m),original);
 assert.equal(predict(w,{...m,morningNewResearch:null},card(m),{},true).error,'noFrozen');
 assert.equal(JSON.stringify(r),snapshot);
 const z=fixture();z.raceCard.statsByBoat[0].motor.secondPlaceRate=0;
 assert.ok(card(z).boats.every(b=>b.motorR===0));
 assert.ok(!w.replay(fixture('20261213')).p?.integration);
 const set=t=>new Set([t]);
 const t=aggregate([{actual:[1,2,3],payout:3000,tickets:{base:set('123'),trial:set('321')}},
  {actual:[3,2,1],payout:2000,tickets:{base:set('123'),trial:set('321')}}]);
 assert.deepEqual(t[2000].models.trial,{gain:1,loss:1,hits:1});assert.equal(t[3000].n,1);assert.equal(t[5000],undefined);
 console.log('AXIS_MODE_SELF_TEST_OK',version);
}
export {worker,card,day,id,settle,fit,distribution,rerank,selections,fixture,readArchive};
async function readArchive(run){

 const {ACCOUNT,KV,TOKEN}=process.env;
 if(!/^[a-f0-9]{32}$/i.test(ACCOUNT||'')||!/^[a-f0-9]{32}$/i.test(KV||'')||!TOKEN)throw Error('Read-only archive configuration unavailable');
 const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
 const now=Date.now();
 print('START',{version,asOf:new Date(now).toISOString()});
 async function read(k){
  for(let i=0;i<3;i++){
   const r=await fetch(root+encodeURIComponent(k),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(30000)});
   if(r.status===404)return null;
   if(r.ok){try{return await r.json();}catch{throw Error('Malformed archive');}}
   if(r.status!==429&&r.status<500)throw Error('Archive HTTP '+r.status);
   await new Promise(ok=>setTimeout(ok,1200*(i+1)));
  }
  throw Error('Archive unavailable');
 }
 try{await run(read,now);}catch(e){console.error('Aggregate audit stopped:',e?.name,/^Archive HTTP \d+$/.test(e?.message)?e.message:'validation or archive error',String(e?.stack).split('\n').filter(x=>x.includes('axis6-mode-')).slice(0,3).join(' '));process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const w=await worker();
 if(process.argv[2]==='--self-test')await selfTest(w);
 else if(process.argv[2]==='--audit')await readArchive((read,now)=>evaluate(w,read,now));
 else throw Error('Use --self-test or --audit');
}
