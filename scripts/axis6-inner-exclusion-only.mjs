// Read-only rolling morning replay. Never call the live forecast endpoints.
// Every fit uses earlier race dates. The historical app is a retrospective
// comparator. Its static coefficients are not inputs to the new selector.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {worker,card,day,id,settle,fit,distribution,rerank,selections,fixture,readArchive} from './axis6-mode-replay.mjs';
import {fitTail} from './axis6-mode-diagnostics.mjs';

const modes=['upset','chaos'],target={upset:3000,chaos:5000};
const strategies=['app','previous','clean','eight','six','band','third','adaptive','reserve2','conditional'];
const screens=['replay','screened','joint','plain','strict','saved','savedScreen','savedTarget'];
const mapMode=fn=>Object.fromEntries(modes.map(m=>[m,fn(m)]));
const total=(xs,fn)=>xs.reduce((n,x)=>n+Number(fn(x)),0);
const key=t=>t.join('');
const log=(tag,x)=>console.log('WALK_'+tag+' '+JSON.stringify(x));
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const quantile=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.ceil(q*a.length)-1];
const top=m=>[...m].sort(([i,a],[j,b])=>b-a||i.localeCompare(j)).map(([t])=>t);
const pairs=a=>a.map(k=>k.slice(0,2)).sort();
const mass=(m,a)=>total(a,k=>Math.exp(m.get(k)));
const unique=a=>new Set(a).size===a.length;
function ten(a){
 assert.ok(a.length===10&&unique(a)&&a.every(k=>/^[1-6]{3}$/.test(k)&&unique(k)));
 return a;
}
function replaceTail(a,b,n){
 return ten([...new Set([...a.slice(0,n),...b,...a])].slice(0,10));
}
function trainDay(w,history,date){
 const through=history.at(-1)?.date;
 assert.ok(through<date&&history.every(x=>x.date<=through&&x.date<date));
 const fitBand=h=>fit(history,h,through);
 const any=fitBand(0),mid=fitBand(2000),up=fitBand(3000),high=fitBand(5000);
 assert.ok(any&&mid&&up);
 const base=w.axisG2PayoutTrialFit(history.filter(x=>x.inPool));
 assert.ok(base);
 return {through,any,mid,base,highN:high?.n||0,
   band:{upset:up,chaos:high??up},
   tails:mapMode(m=>fitTail(history,target[m],through))};
}
// A pre-race surrogate only when the saved main assignment is unavailable.
// Use exactly the same card features for every date, with no results or odds.
function reserve(rows){
 const strength=r=>{
  const a=r.c.boats[0];
  return 2*a.winR+a.twoR+a.threeR+a.stR;
 };
 return new Set(rows.slice().sort((a,b)=>strength(b)-strength(a)||a.id.localeCompare(b.id))
   .slice(0,20).map(x=>x.id));
}
async function morning(w,records,date,read){
 let at=Date.parse('2026-12-'+date.slice(-2)+'T09:15:00+09:00');
 const freq=new Map();
 for(const r of records)if(r)freq.set(id(r),1+(freq.get(id(r))||0));
 const rows=[];
 for(const r of records){
  if(!r||freq.get(id(r))!==1||!w.validSavedMorningRecord(r,date)||
    r.collectionPhase!=='morning_08'||new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()!==8)continue;
  const c=card(r),keys=w.axisG2PayoutTrialKeys(r);
  if(!c||!keys)continue;
  rows.push({id:id(r),date,c,keys,row:r});
 }
 const open=rows.filter(x=>Date.parse(x.row.deadlineAt)>at);
 let main,source='proxy',eligible=null;
 const saved=new Map();
 if(date>='20261216'){
  const cov={};
  const set=await selections(w,records,date,read,cov);
  assert.ok(cov.poolVerified&&cov.main===20&&!cov.ambiguous);
  eligible=set.eligible;source='pair';
  at=Date.parse((await read('g2-payout-trial:v1:'+date)).savedAt);
  for(const [k,v] of set.labels)saved.set(k,[...v][0]);
 }else if(date>='20261210'){
  const morning=w.axisG2MorningRows(records,date,null).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
  const fixed=w.axisG2ReadMorningSelection(await read('g2-morning-selection:v1:'+date),date,morning);
  if(fixed){
   main=new Set(fixed.categories.main.map(id));source='g2';at=Date.parse(fixed.savedAt);
   for(const m of modes)for(const r of fixed.categories[m])saved.set(id(r),m);
  }
 }
 if(!eligible&&!main)main=reserve(open);
 for(const x of rows){
  x.inPool=Date.parse(x.row.deadlineAt)>at&&(eligible?eligible.has(x.id):!main.has(x.id));
  x.saved=saved.get(x.id)??null;
 }
 assert.ok(Number.isFinite(at)&&day(at)===date);
 assert.ok(rows.every(x=>!x.saved||x.inPool));
 return {rows,source,at,main:main?.size??20,saved:saved.size};
}
// Simulate the existing ranking and cap using only prior-day non-main
// training observations. A conflicting category is left unassigned.
function simulate(w,pool,model,at){
 const records=pool.map(x=>x.row);
 const template=records.map(({venue,race,capturedAt,deadlineAt})=>({venue,race,capturedAt,deadlineAt,g2Saved:true}));
 const trial=w.axisG2PayoutTrialChoose(records,template,[],model,at);
 assert.equal(trial.eligible,pool.length);
 const labels=new Map();
 for(const r of Object.values(trial.groups).flat()){
  const k=id(r);
  labels.set(k,labels.has(k)&&labels.get(k)!==r.category?null:r.category);
 }
 return labels;
}
// The archive may store scores in boat-number order. The validated morning
// predictedOrder is the independent reference for the descending score order.
function innerTop(row){
 const rank=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(r=>r.boat);
 assert.deepEqual(rank,row.predictedOrder);
 return rank.slice(0,2).filter(b=>b<=3);
}
function withoutInnerTop(scores,blocked){
 if(!blocked.length)return null;
 return ten(scores.filter(t=>!blocked.includes(t.order[0])).slice(0,10).map(t=>key(t.order)));
}
function forecast(w,x,model){
 const {p,scores}=w.replay(x.row);
 assert.ok(p&&scores&&scores.length===120&&(!p.integration||x.date>'20261213'));
 if(x.date==='20261218'){
  const saved=w.axisNewResearchSaved(x.row.morningNewResearch,x.row,x.date,'morning');
  assert.deepEqual(saved?.orders,p.orders);
  assert.deepEqual(saved?.favorite?.orders,p.favorite?.orders);
 }
 const app=ten(p.orders.map(key));
 assert.deepEqual(app,scores.slice(0,10).map(y=>key(y.order)));
 const all=rerank(x.c,scores,model.any),mid=rerank(x.c,scores,model.mid);
 const clean=ten(top(all.mass).slice(0,10));
 const third=ten(mid.third.map(key));
 assert.deepEqual(pairs(third),pairs(app));
 const cut=withoutInnerTop(scores,innerTop(x.row));
 const mode=mapMode(m=>{
  const tail=model.tails[m],b=distribution(x.c,model.band[m]),order=top(b);
  const previous=m==='upset'?ten(all.primary.map(key)):third;
  const tickets={app,previous,clean,eight:replaceTail(clean,order,8),
    six:replaceTail(clean,order,6),band:ten(order.slice(0,10)),third};
  const chance=tail.venue(x.c),plain=tail.plain(x.c),prior=tail.prior;
  // 'screened' is the previous rule with rolling fits and a same-morning
  // median. Independent joint gates use only rolling predictions.
  const within=mass(b,tickets.six);
  // Follow-up trial: on the same 10-order budget, prefer two otherwise
  // missing combinations from the target-band model. Never use outcomes.
  const extra=order.filter(k=>!previous.includes(k));
  tickets.reserve2=replaceTail(previous,extra,8);
  assert.equal(tickets.reserve2.filter(k=>!previous.includes(k)).length,2);
  if(cut)tickets.onlyBlock=cut;
  return {tickets,chance,plain,prior,cover:mass(all.mass,previous),
   oldJoint:chance*mass(b,previous),joint:chance*within,plainJoint:plain*within};
 });
 return {id:x.id,date:x.date,deadline:Date.parse(x.row.deadlineAt),venue:x.c.venue,mode,saved:x.saved,profile:!!p.integration};
}
function thresholds(rows){
 return mapMode(m=>{
  const q=(f,p=.5)=>quantile(rows.map(r=>r.mode[m][f]),p);
  return {cover:q('cover'),oldJoint:q('oldJoint'),joint:q('joint'),plainJoint:q('plainJoint'),strict:q('joint',.75)};
 });
}
function route(row,label,limits){
 const filter=m=>{
  if(!m)return null;
  const p=row.mode[m],t=limits[m];
  return (m==='upset'?p.chance>=p.prior&&p.oldJoint>=t.oldJoint:p.cover>=t.cover)?m:null;
 };
 function choose(rule){
  const plain=rule==='plain',chance=plain?'plain':'chance',joint=plain?'plainJoint':'joint';
  const cut=rule==='strict'?'strict':joint;
  const lift=m=>row.mode[m][joint]/limits[m][cut];
  const ok=m=>row.mode[m][chance]>=row.mode[m].prior&&lift(m)>=1;
  return modes.filter(ok).sort((a,b)=>lift(b)-lift(a))[0]??null;
 }
 return {replay:label,screened:filter(label),joint:choose('joint'),plain:choose('plain'),
   strict:choose('strict'),saved:row.saved,savedScreen:filter(row.saved),
   savedTarget:row.saved&&row.mode[row.saved].chance>=row.mode[row.saved].prior&&
    row.mode[row.saved].oldJoint>=limits[row.saved].oldJoint?row.saved:null};
}
// Decide from past out-of-sample results only. Give one extra point for a
// hit above the mode's payout target. A one-point margin favors continuity.
function adapt(history,date,m){
 assert.ok(history.every(r=>r.date<date));
 const rows=history.filter(r=>r.status==='settled'&&r.routes.joint===m);
 const arms=['clean','eight','six','band'];
 if(rows.length<30)return 'clean';
 const utility=k=>total(rows,r=>r.mode[m].tickets[k].includes(key(r.actual))*(1+Number(r.payout>=target[m])));
 const score=k=>utility(k)-(k==='clean'?0:1);
 return arms.sort((a,b)=>score(b)-score(a))[0];
}
function plan(w,data,model,earlier,date){
 const {rows,at}=data,pool=rows.filter(x=>x.inPool);
 const labels=simulate(w,pool,model.base,at);
 const forecasts=pool.map(x=>forecast(w,x,model)),limits=thresholds(forecasts);
 const active=mapMode(m=>adapt(earlier,date,m));
 for(const f of forecasts){
  f.routes=route(f,labels.get(f.id)??null,limits);
  for(const m of modes){
   const t=f.mode[m].tickets;
   t.adaptive=t[active[m]];
   // Protect strong coverage. Reallocate only when coverage is low
   // and the payout band is at least as likely as in prior races.
   const q=f.mode[m];
   t.conditional=q.cover<limits[m].cover&&q.chance>=q.prior?t.reserve2:t.previous;
   assert.ok(strategies.every(k=>ten(t[k])));
  }
 }
 assert.ok(unique(forecasts.map(f=>f.id)));
 const digest=lock(forecasts);
 return {forecasts,digest,active,conflicts:total([...labels.values()],m=>m===null)};
}
const lock=rows=>sha(rows.map(f=>[f.date,f.id,f.deadline,f.routes,...modes.map(m=>f.mode[m].tickets)]).sort((a,b)=>a[1].localeCompare(b[1])));
function summarize(group,m){
 const rows=group.filter(r=>r.status==='settled');
 const high=r=>r.payout>=target[m],hit=(r,k)=>r.mode[m].tickets[k].includes(key(r.actual));
 const excluded=total(group,r=>r.status==='excluded');
 const stats={};
 for(const k of strategies){
  const a=total(rows,r=>hit(r,k)),h=total(rows,r=>high(r)&&hit(r,k));
  const added=total(rows,r=>hit(r,k)&&!hit(r,'app')),lost=total(rows,r=>!hit(r,k)&&hit(r,'app'));
  const addHigh=total(rows,r=>high(r)&&hit(r,k)&&!hit(r,'app'));
  const lostHigh=total(rows,r=>high(r)&&!hit(r,k)&&hit(r,'app'));
  assert.equal(stats.app?.[0]??a,a-added+lost);
  assert.equal(stats.app?.[1]??h,h-addHigh+lostHigh);
  const miss=[0,0,0];
  for(const r of rows){
   if(!high(r)||hit(r,k))continue;
   const t=r.mode[m].tickets[k],s=key(r.actual);
   miss[t.some(v=>v.startsWith(s.slice(0,2)))?2:t.some(v=>v[0]===s[0])?1:0]++;
  }
  assert.equal(h+miss.reduce((x,y)=>x+y),total(rows,high));
  stats[k]=[a,h,added,lost,addHigh,lostHigh,...miss];
 }
 return {picks:group.length,n:rows.length,excluded,waiting:group.length-rows.length-excluded,
  high:total(rows,high),stats};
}
const forMode=(rows,rule,m)=>rows.filter(r=>r.routes[rule]===m);
function compact(rows,rule,m){
 const t=summarize(forMode(rows,rule,m),m);
 return [t.n,t.high,...strategies.flatMap(k=>t.stats[k].slice(0,2))];
}
function report(rows,emit){
 for(const [period,group] of Object.entries({historical:rows.filter(r=>r.date<'20261216'),recent:rows.filter(r=>r.date>='20261216')}))for(const m of modes)for(const rule of ['replay','joint','strict','saved']){
 const all=group.filter(r=>r.status==='settled'&&r.routes[rule]===m),valid=all.filter(r=>r.mode[m].tickets.onlyBlock);
 for(const venue of [0,...new Set(valid.map(r=>r.venue))]){
 const rs=valid.filter(r=>!venue||r.venue===venue);
 const stats={};
 for(const k of ['app','onlyBlock']){
 const wins=rs.filter(r=>r.mode[m].tickets[k].includes(key(r.actual))).map(r=>r.payout);
 const returned=wins.reduce((a,b)=>a+b,0),stake=rs.length*1000,max=Math.max(0,...wins);
 stats[k]={hits:wins.length,returned,stake,roi:stake?100*returned/stake:null,roiWithoutLargest:stake?100*(returned-max)/stake:null};
 }
 emit('FINISH_EXPANDED',{period,m,rule,venue,n:rs.length,noInnerTop:venue?null:all.length-valid.length,stats});
 }
 }

 emit('KEY',{strategies,stats:'hits,highHits,new,lost,newHigh,lostHigh,highMiss1,highMiss2,highMiss3',
  compact:'n,high,then hits and highHits for each strategy'});
 const parts={all:rows,early:rows.filter(r=>r.date<='20261211'),late:rows.filter(r=>r.date>='20261212'),
   historical:rows.filter(r=>r.date<'20261216'),recent:rows.filter(r=>r.date>='20261216')};
 for(const [period,group] of Object.entries(parts))for(const m of modes){
  for(const rule of screens)emit('RESULT',{period,m,rule,...summarize(forMode(group,rule,m),m)});
 }
 for(const m of modes)for(const rule of screens){
  const venues=Array.from({length:24},(_,i)=>[i+1,...compact(rows.filter(r=>r.venue===i+1),rule,m)]);
  emit('VENUE',{m,rule,venues});
 }
}
// Descriptive check on all settled mornings with six positive motor rates.
// Do not use outcomes to choose cards or form tickets.
function breakdown(rows,emit){
 for(const [period,group] of Object.entries({
  primary:rows.filter(r=>r.date>='20261206'),
  prior:rows.filter(r=>r.date<'20261206')
 })){
  for(const pair of [0,1,3,5])for(const outside of [null,true,false]){
   const a=group.filter(r=>(!pair||r.pair===pair)&&(outside===null||r.outside===outside));
   const boxes=[a.filter(r=>r.payout<3000),a.filter(r=>r.payout>=3000)];
   const data=boxes.map(rs=>{
    const one=rs.filter(r=>r.actual[0]===1);
    return {n:rs.length,one:one.length,outer:total(rs,r=>r.actual[0]>=4),
     oneTail56:total(one,r=>r.actual.slice(1).some(b=>b>=5)),
     one2:total(rs,r=>r.actual[1]===1),one3:total(rs,r=>r.actual[2]===1),
     tail56:total(rs,r=>r.actual.slice(1).some(b=>b>=5)),
     lowRankTail:total(rs,r=>r.actual.slice(1).some(b=>r.bottom.includes(b))),
     highRankWin:total(rs,r=>r.top.includes(r.actual[0])),
     firstHalf:total(rs,r=>r.date<'20261214')};
   });
   emit('MOTOR_BANDS',{period,pair,outside,low:data[0],high:data[1]});
  }
 }
}
async function walk(w,reader,now,emit=log){
 const completed=[];
 assert.ok(day(now)>='20261218');
 const history=[],evaluated=[];
 let compared=0,settled=0;
 for(let i=3;i<=17;i++){
  const date='202612'+String(i).padStart(2,'0'),cache=new Map();
  const read=k=>{
   assert.ok(['morning:','result-archive:v1:','g2-morning-selection:v1:','g2-payout-trial:v1:','axis-pair-batch:v1:'].some(p=>k===p+date));
   if(!cache.has(k))cache.set(k,reader(k));
   return cache.get(k);
  };
  const raw=await read('morning:'+date);
  assert.ok(raw?.date===date&&Array.isArray(raw.records));
  const data=await morning(w,raw.records,date,read);
  const meta={date,raw:raw.records.length,cards:data.rows.length,source:data.source,main:data.main,saved:data.saved,
   size:total(data.rows,x=>x.inPool),prior:history.length};
  let out=[];
  if(i>=6){
   const model=trainDay(w,history,date);
   const lock=plan(w,data,model,evaluated,date);
   out=lock.forecasts;
   emit('LOCK',{date,through:model.through,n:history.length,trained5000:model.highN,
    digest:lock.digest,active:lock.active,conflicts:lock.conflicts});
  }
  // Evaluation data is not loaded until the day's complete list is sealed.
  const archive=await read('result-archive:v1:'+date);
  assert.ok(archive?.date===date&&archive.records&&archive.exclusions);
  const results=new Map();
  for(const x of data.rows){
   const q=settle(w,x.row,archive,now);
   results.set(x.id,q);
   if(q.status==='settled'){
    const {date,c,keys,inPool}=x;
    history.push({date,c,keys,inPool,actual:q.actual,payout:q.payout});
    if(c.motorComplete){
     const order=x.row.predictedOrder;
     completed.push({date,actual:q.actual,payout:q.payout,top:order.slice(0,2),bottom:order.slice(4),
      pair:1+2*Math.floor(order.indexOf(1)/2),
      outside:c.boats.slice(3).some(t=>Math.round(100*(t.win-c.boats[0].win))>=100)});
    }
   }
  }
  meta.valid=history.length-meta.prior;
  meta.excluded=total([...results.values()],q=>q.status==='excluded');
  meta.waiting=meta.cards-meta.valid-meta.excluded;
  if(i>=6){
   compared+=meta.valid;
   out=out.map(f=>({...f,...results.get(f.id)}));
   settled+=total(out,r=>r.status==='settled');
   evaluated.push(...out);
   meta.poolSettled=total(out,r=>r.status==='settled');
   meta.savedOpen=total(out,r=>!!r.saved);
   meta.summary=Object.fromEntries(screens.map(rule=>[rule,mapMode(m=>compact(out,rule,m))]));
  }
  emit('DAY',meta);
 }
 assert.equal(new Set(evaluated.map(r=>r.date+':'+r.id)).size,evaluated.length);
 breakdown(completed,emit);
 report(evaluated,emit);
 emit('END',{history:history.length,afterWarmup:compared,pool:evaluated.length,settled,venues:new Set(evaluated.filter(r=>r.status==='settled').map(r=>r.venue)).size});
 await followUp(w,reader,history,evaluated,now,emit);
}
// A separate, append-only comparison of the Dec 18 afternoon. Do not
// select a winning rule from these outcomes or merge with historical days.
async function followUp(w,reader,history,evaluated,now,emit){
 const date='20261218',cutoff=Date.parse('2026-12-18T12:30:00+09:00');
 const cache=new Map();
 const read=k=>{
  assert.ok(['morning:','g2-morning-selection:v1:','g2-payout-trial:v1:','axis-pair-batch:v1:'].some(p=>k===p+date));
  if(!cache.has(k))cache.set(k,reader(k));
  return cache.get(k);
 };
 const raw=await read('morning:'+date);
 assert.equal(raw.date,date);
 const data=await morning(w,raw.records,date,read);
 const model=trainDay(w,history,date);
 const {forecasts}=plan(w,data,model,evaluated,date);
 const later=forecasts.filter(r=>r.deadline>=cutoff);
 const digest=lock(later);
 const size=Object.fromEntries(screens.map(rule=>[rule,mapMode(m=>forMode(later,rule,m).length)]));
 assert.equal(size.saved.upset+size.saved.chaos,25);
 emit('FORWARD_LOCK',{digest,pool:later.length,size});
 const expected=null;
 if(!expected)return;
 assert.equal(digest,expected);
 const archive=await reader('result-archive:v1:'+date);
 const index=new Map(data.rows.map(x=>[x.id,x.row]));
 const scored=later.map(f=>({...f,...settle(w,index.get(f.id),archive,now)}));
 for(const rule of screens)for(const m of modes)emit('FORWARD_RESULT',{rule,m,...summarize(forMode(scored,rule,m),m)});
}
async function selfTest(w){
 const date='20261206',r=fixture(date),rows=Array.from({length:36},(_,i)=>({...r,venue:1+Math.floor(i/12),race:1+i%12}));
 const shuffled={...r,rankedScores:r.rankedScores.slice().reverse()};
 assert.deepEqual(innerTop(shuffled),[1,2]);
 const testScores=['123','321','412','234','512','623','421','532','631','345','632','456'].map(t=>({order:t.split('').map(Number)}));
 assert.deepEqual(withoutInnerTop(testScores,innerTop(shuffled)),['321','412','512','623','421','532','631','345','632','456']);
 assert.equal(withoutInnerTop(testScores,[]),null);
 const data=await morning(w,rows,date,()=>{throw Error('no archive access')});
 assert.equal(data.rows.length,36);assert.equal(data.rows.filter(x=>x.inPool).length,16);
 const dup=await morning(w,[...rows,rows[0]],date,null);
 assert.equal(dup.rows.length,35);
 const sample=data.rows[0];
 const hist=Array.from({length:240},(_,i)=>({date:'20261205',keys:sample.keys,c:sample.c,
  inPool:true,actual:[[1,3,4],[2,1,3],[4,1,2]][i%3],payout:[1000,3000,5000][i%3]}));
 const model=trainDay(w,hist,date);
 assert.throws(()=>trainDay(w,[...hist,{...hist[0],date}],date));
 assert.throws(()=>adapt([{date}],date,'chaos'));
 assert.throws(()=>fitTail([...hist,{...hist[0],date}],3000,'20261205'));
 const a=plan(w,data,model,[],date);
 const changed=await morning(w,rows.map(r=>({...r,finishOrder:[6,5,4,3,2,1],payout:100000})),date,null);
 assert.equal(a.digest,plan(w,changed,model,[],date).digest);
 const f=a.forecasts[0],t=f.mode.upset.tickets;
 assert.ok(t.onlyBlock.every(k=>Number(k[0])>=3));
 assert.deepEqual(plan(w,{...data,rows:data.rows.map(x=>({...x,row:{...x.row,rankedScores:x.row.rankedScores.slice().reverse()}}))},model,[],date).forecasts[0].mode.upset.tickets.onlyBlock,t.onlyBlock);
 assert.deepEqual(pairs(t.app),pairs(t.third));
 assert.equal(t.reserve2.filter(k=>!t.previous.includes(k)).length,2);
 assert.ok(t.conditional===t.previous||t.conditional===t.reserve2);
 assert.equal(lock(a.forecasts.slice().reverse()),a.digest);
 assert.notEqual(lock(a.forecasts.slice(1)),a.digest);
 for(const [k,n] of [['eight',8],['six',6]])assert.deepEqual(t[k].slice(0,n),t.clean.slice(0,n));
 const group=['settled','excluded','pending'].map(status=>({...f,status,actual:t.app[0].split('').map(Number),payout:3000}));
 const res=summarize(group,'upset');
 assert.deepEqual([res.n,res.high,res.stats.app[0],res.excluded,res.waiting],[1,1,1,1,1]);
 assert.equal(summarize(group,'chaos').high,0);
 report(group,()=>{});
 console.log('WALK_SELF_TEST_OK');
}
const w=await worker();
if(process.argv[2]==='--self-test')await selfTest(w);
else if(process.argv[2]==='--audit')await readArchive((read,now)=>walk(w,read,now));
else throw Error('Use --self-test or --audit');
