// Retrospective aggregate analysis only. Frozen morning inputs, then settled results.
// Same date, main and deadline rules as axis6-inner-exclusion-only (9351da0f).
import assert from 'node:assert/strict';
import {worker,card,day,id,settle,selections,fixture,readArchive} from './axis6-mode-replay.mjs';
const modes=['upset','chaos'];
const key=a=>a.join('');
const emit=(name,object)=>console.log('P3000_'+name+' '+JSON.stringify(object));
const count=(rows,fn)=>rows.reduce((s,r)=>s+Number(fn(r)),0);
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
// Morning variables only. Boat number is a proxy, never use final course or ST.
function before(w,x){
 const {row,c,date,inPool}=x;
 const rank=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(t=>t.boat);
 assert.deepEqual(rank,row.predictedOrder);
 const stored=row.rankedScores.map(t=>t.boat);
 const top=rank.slice(0,2),blocked=top.filter(b=>b<=3);
 const original=stored.slice(0,2).filter(b=>b<=3);
 const r1=rank.indexOf(1)+1,outer=top.some(b=>b>=4);
 const [one,,,four]=c.boats,others=c.boats.slice(1),outside=c.boats.slice(3);
 const diff=Math.round(100*(Math.max(...others.map(t=>t.win))-one.win));
 const st=c.stComplete?Math.round(100*(one.st-Math.min(...others.map(t=>t.st)))):null;
 const slower=st!==null&&st>=2;
 const fastOutside=outside.some(t=>t.st!==null&&one.st!==null&&Math.round(100*(one.st-t.st))>=2);
 const strongOutside=outside.some(t=>Math.round(100*(t.win-one.win))>=100);
 const double=outside.some(t=>Math.round(100*(t.win-one.win))>=100&&one.st!==null&&t.st!==null&&Math.round(100*(one.st-t.st))>=2);
 const rankedFast=outside.some(t=>top.includes(t.b)&&one.st!==null&&t.st!==null&&Math.round(100*(one.st-t.st))>=2);
 const features={
  all:true, hasMotor:c.motorComplete, hasST:c.stComplete,
  rank1:r1===1, rank2:r1===2, rank3:r1===3, rank4:r1===4, rank5:r1===5, rank6:r1===6,
  oneTop:r1<=2, oneBelow:r1>=3, oneBottom:r1>=4, oneLastTwo:r1>=5,
  inner2:blocked.length===2, split:blocked.length===1, bothOuter:blocked.length===0,
  top1Outer:rank[0]>=4, fourTop:top.includes(4), fiveSixTop:top.some(b=>b>=5),
  top12:top.includes(1)&&top.includes(2), top13:top.includes(1)&&top.includes(3),
  top23:top.includes(2)&&top.includes(3), top1OuterPair:r1<=2&&outer,
  splitNoOne:r1>=3&&blocked.length===1, belowOuter:r1>=3&&outer,
  below4:r1>=3&&top.includes(4), bottomOuter:r1>=4&&outer,
  winUnder5:one.win<5, win5to6:one.win>=5&&one.win<6, win6to7:one.win>=6&&one.win<7, win7:one.win>=7,
  bestWin:diff<=0, smallGap:diff>0&&diff<100, gap1:diff>=100, gap2:diff>=200,
  gap12:diff>=100&&diff<200, strongOutside,
  slow:slower, notSlow:st!==null&&st<2, fastOutside, rankedFast,
  slow4:one.st!==null&&four.st!==null&&Math.round(100*(one.st-four.st))>=2,
  slowGap:slower&&diff>=100, outsideDouble:double, belowSlow:r1>=3&&slower,
  belowFastOutside:r1>=3&&fastOutside, belowRankedFast:r1>=3&&rankedFast,
  belowGap:r1>=3&&diff>=100, belowGapSlow:r1>=3&&diff>=100&&slower,
  belowDouble:r1>=3&&double, bottomDouble:r1>=4&&double,
  weakMotor:c.motorComplete&&one.motor<30, strongMotor:c.motorComplete&&one.motor>=40,
  innerWeakStart:blocked.length>0&&c.stComplete&&outside.some(t=>top.includes(t.b)&&Math.round(100*(c.boats[blocked[0]-1].st-t.st))>=2),
  slowTop:r1<=2&&slower, topFastOuter:r1<=2&&rankedFast, topGap:r1<=2&&diff>=100,
  block:blocked.length>0, blockNoOne:blocked.length>0&&r1>=3,
  rawDiff:key(stored)!==key(rank), blockChanged:key(original.sort())!==key([...blocked].sort())
 };
 let app=null,cut=null;
 if(inPool&&date>='20261206'){
  const {p,scores}=w.replay(row);
  assert.ok(p&&scores?.length===120);
  app=p.orders.map(key);
  assert.deepEqual(app,scores.slice(0,10).map(t=>key(t.order)));
  // Exclude only from first, leave second/third and all score ordering unchanged.
  cut=scores.filter(t=>!blocked.includes(t.order[0])).slice(0,10).map(t=>key(t.order));
  for(const a of [app,cut])assert.equal(new Set(a).size,10);
 }
 return {date,inPool,venue:c.venue,rank,blocked,features,app,cut};
}
function finish(pre,result){
 const {actual,payout}=result;
 const [a,b,c]=actual,[i,j,k]=actual.map(t=>pre.rank.indexOf(t)+1);
 const cutWin=pre.blocked.includes(a);
 const outcome={
  one:a===1, inner23:a===2||a===3, outer:a>=4, four:a===4, wide:a>=5,
  fav:i===1, top:i<=2, lowWin:i>=4, lastTwoWin:i>=5, blockWin:cutWin,
  blockIn23:!cutWin&&[b,c].some(t=>pre.blocked.includes(t)),
  blockOut:pre.blocked.length>0&&!actual.some(t=>pre.blocked.includes(t)),
  one2:b===1, one3:c===1, oneOut:!actual.includes(1),
  low2:j>=4, low3:k>=4, lastTwo2:j>=5, lastTwo3:k>=5,
  anyLastTwo:Math.max(i,j,k)>=5, tailLastTwo:Math.max(j,k)>=5,
  bothLow:j>=4&&k>=4, topMissing:Math.min(i,j,k)>2,
  tailOuter:b>=4||c>=4, tail56:b>=5||c>=5, outer3:c>=4,
  near1:Math.abs(c-a)===1, near2:Math.abs(c-b)===1, nearEither:Math.abs(c-a)===1||Math.abs(c-b)===1,
  favOrSecondIn23:j<=2||k<=2, outsiderOne23:a>=4&&(b===1||c===1)
 };
 return {...pre,payout,high:payout>=3000,outcome,
  appYen:pre.app?.includes(key(actual))?payout:0,cutYen:pre.cut?.includes(key(actual))?payout:0};
}
function rates(rows){
 return [rows.length,count(rows,r=>r.high),count(rows,r=>r.payout>=5000),count(rows,r=>r.payout>=10000)];
}
function stats(rows){
 const bets=rows.filter(r=>r.app&&r.blocked.length);
 const hi=bets.filter(r=>r.high);
 const ticket=a=>[count(bets,r=>r[a]>0),count(bets,r=>r[a]),count(hi,r=>r[a]>0),Math.max(0,...bets.map(r=>r[a]))];
 return [...rates(rows),...rates(bets).slice(0,2),count(bets,r=>r.outcome.blockWin),count(hi,r=>r.outcome.blockWin),
  ...ticket('appYen'),...ticket('cutYen')];
}
function report(name,rows,detail=true){
 if(!rows.length)return;
 const slice=(a,f)=>a.filter(r=>r.features[f]);
 const features=Object.keys(rows[0].features);
 const early=rows.filter(r=>r.date<'20261214'),late=rows.filter(r=>r.date>='20261214');
 for(const f of features){
  const a=slice(rows,f);
  emit('PRE',[name,f,...stats(a),...rates(slice(early,f)).slice(0,2),...rates(slice(late,f)).slice(0,2)]);
 }
 if(!detail)return;
 for(const [g,filter] of Object.entries({all:r=>true,one:r=>r.outcome.one,other:r=>!r.outcome.one,
  block:r=>r.features.block,oneTop:r=>r.features.oneTop,oneBelow:r=>r.features.oneBelow,
  splitNoOne:r=>r.features.splitNoOne,inner2:r=>r.features.inner2,outer:r=>r.outcome.outer,
  belowDouble:r=>r.features.belowDouble,belowGap:r=>r.features.belowGap,belowRankedFast:r=>r.features.belowRankedFast})){
  for(const [band,min,max] of [['low',1,2999],['high',3000,Infinity],['mid',3000,4999],['upper',5000,9999],['big',10000,Infinity]]){
   if(g!=='all'&&!['low','high'].includes(band))continue;
   const a=rows.filter(r=>filter(r)&&r.payout>=min&&r.payout<=max);
   emit('POST',[name,g,band,a.length,...Object.keys(rows[0].outcome).map(k=>count(a,r=>r.outcome[k]))]);
  }
 }
 for(const group of ['venue','date']){
  for(const id of new Set(rows.map(r=>r[group]))){
   const a=rows.filter(r=>r[group]===id);
   const f=['all','oneBelow','oneBottom','belowOuter','gap1','belowGap','slow','belowRankedFast','outsideDouble','belowDouble'];
   emit('STRATUM',[name,group,id,...f.map(k=>rates(slice(a,k)).slice(0,2))]);
  }
 }
}

async function audit(w,reader,now){
 const all=[],seen=new Set();
 assert.ok(day(now)>='20261218');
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
  const pre=data.rows.map(x=>before(w,x));
  const archive=await read('result-archive:v1:'+date);
  assert.ok(archive?.date===date&&archive.records&&archive.exclusions);
  const results=data.rows.map(x=>settle(w,x.row,archive,now));
  for(const [j,result] of results.entries()){
   if(result.status!=='settled')continue;
   const k=date+':'+data.rows[j].id;
   assert.ok(!seen.has(k));seen.add(k);
   all.push(finish(pre[j],result));
  }
  emit('DAY',{date,source:data.source,eligible:pre.length,settled:results.filter(r=>r.status==='settled').length,
   excluded:results.filter(r=>r.status==='excluded').length});
 }
 const rows=all.filter(r=>r.date>='20261206'),pool=rows.filter(r=>r.inPool);
 emit('PRE_FIELDS','set feature n high fiveK tenK betN betHigh blockedWins blockedWinsHigh appHits appYen appHighHits appMax cutHits cutYen cutHighHits cutMax earlyN earlyHigh lateN lateHigh');
 emit('POST_FIELDS',['set','group','band','n',...Object.keys(all[0].outcome)]);
 emit('STRATUM_FIELDS','set type key all oneBelow oneBottom belowOuter gap1 belowGap slow belowRankedFast outsideDouble belowDouble');
 report('all',rows);report('pool',pool);report('prior',all.filter(r=>r.date<'20261206'),false);
 report('motors',rows.filter(r=>r.features.hasMotor),false);
 emit('END',{rows:rows.length,pool:pool.length,prior:all.length-rows.length,venues:new Set(rows.map(r=>r.venue)).size});
}
async function test(w){
 const row=fixture(),c=card(row);
 row.rankedScores.reverse();
 assert.ok(w.validSavedMorningRecord(row,row.date));
 const pre=before(w,{date:row.date,c,row,inPool:true});
 assert.deepEqual(pre.blocked,[1,2]);
 assert.ok(pre.features.rawDiff&&pre.features.blockChanged);
 assert.ok(pre.cut.every(t=>Number(t[0])>2));
 const a=finish(pre,{actual:[1,6,5],payout:3000});
 const b=finish(pre,{actual:[4,3,2],payout:2990});
 assert.deepEqual(rates([a,b]),[2,1,0,0]);
 assert.deepEqual(stats([a,b]).slice(4,8),[2,1,1,1]);
 assert.ok(a.outcome.tailLastTwo&&b.outcome.blockIn23);
 const check=finish(pre,{actual:pre.cut[0].split('').map(Number),payout:10000});
 assert.equal(check.cutYen,10000);
 const mixed=fixture();
 mixed.rankedScores.find(t=>t.boat===4).score=60;
 mixed.predictedOrder=[4,1,2,3,5,6];
 assert.deepEqual(before(w,{date:row.date,c,row:mixed,inPool:false}).blocked,[1]);
 emit('TEST','ok');
}
const w=await worker();
if(process.argv[2]==='--self-test')await test(w);
else if(process.argv[2]==='--audit')await readArchive((read,now)=>audit(w,read,now));
else throw Error('Use --self-test or --audit');
