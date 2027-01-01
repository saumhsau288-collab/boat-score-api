import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {readMixedSelection} from './axis6-mixed-selection.mjs';
import {favorite46Select,favorite46FromRecord,FAVORITE46_VERSION,FAVORITE46_THRESHOLDS} from './axis6-favorite-four-six.mjs';
const {TOKEN,ACCOUNT,KV}=process.env;
assert(TOKEN);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const cache=new Map();
async function read(key){
 if(cache.has(key))return cache.get(key);
 for(let i=0;i<4;i++){
  const r=await fetch(root+encodeURIComponent(key),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(r.ok||r.status===404){const v=r.ok?await r.text():null;cache.set(key,v);return v;}
  await r.body?.cancel();
  if(i===3||r.status!==429&&r.status<500)throw Error('KV read HTTP '+r.status);
  await new Promise(resolve=>setTimeout(resolve,1500*(i+1)));
 }
}
const kv={async get(key,options){
 if(!Array.isArray(key))return read(key);
 assert.equal(options?.type,'json');const out=new Map();
 for(let i=0;i<key.length;i+=3){const k=key.slice(i,i+3),v=await Promise.all(k.map(read));k.forEach((x,j)=>out.set(x,v[j]===null?null:JSON.parse(v[j])));}
 return out;
}};
const get=async key=>JSON.parse(await read(key)||'null');
const log=(name,o)=>console.log(name+' '+JSON.stringify(o));
const now=Date.now(),day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const id=r=>r.venue+':'+r.race,k=t=>t.join('-'),sig=a=>a.map(k).sort().join('|');

const workerPath=new URL('../.axis6-favorite-miss-'+process.pid+'.mjs',import.meta.url);
const baseCats=['main','four','six'],points={main:10,four:4,six:6};
const swapCats=['main','hole','rough'],swapAll=Object.fromEntries(swapCats.map(c=>[c,[]]));
const mixedPath=new URL('./.axis6-mixed-comparison-'+process.pid+'.mjs',import.meta.url);
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(k)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
function evidence(r,p){
 const scores=r.rankedScores,stats=r.raceCard?.statsByBoat;
 if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isFinite(x.score))||!Array.isArray(stats)||stats.length!==6)return {};
 const a=scores.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),s=b=>stats.find(x=>x.boat===b),v=(b,field)=>num(s(b)?.[field]),st1=v(1,'averageST'),other=stats.filter(x=>x.boat!==1).map(x=>num(x.averageST)),winner=p.orders[0][0];
 const heads=new Set(p.orders.map(t=>t[0])),pairs=new Set(p.orders.map(t=>t.slice(0,2).join('-')));
 const topLocal=stats.every(x=>Number.isFinite(x.local?.winRate)&&x.local.winRate>0)?stats.slice().sort((x,y)=>y.local.winRate-x.local.winRate||x.boat-y.boat)[0].boat:null;
 const bw=v(winner,'averageST'),nb=winner>1?v(winner-1,'averageST'):null;
 return {margin12:a[0].score-a[1].score,margin23:a[1].score-a[2].score,margin34:a[2].score-a[3].score,oneRank:a.findIndex(x=>x.boat===1)+1,leader:a[0].boat,leaderMatches:+(a[0].boat===winner),headCount:heads.size,pairCount:pairs.size,oneHeadShare:p.orders.filter(t=>t[0]===1).length/p.orders.length,oneWin:num(s(1)?.nationwide?.winRate),oneLocal:num(s(1)?.local?.winRate),oneMotor:num(s(1)?.motor?.secondPlaceRate),oneST:st1,oneSTGap:st1!==null&&other.every(x=>x!==null)?st1-Math.min(...other):null,headInnerSTGap:bw!==null&&nb!==null?bw-nb:null,localLeaderMatches:topLocal===null?null:+(topLocal===winner),fitScore:p.score??null};
}
function result(rows,cat){let n=0,hits=0,paid=0,excluded=0,pending=0,headMiss=0,pairMiss=0,thirdMiss=0,oneWins=0;
 for(const r of rows){if(r.status==='excluded'){excluded++;continue;}if(r.status!=='settled'){pending++;continue;}n++;oneWins+=+(r.actual[0]===1);const hit=r.orders.some(t=>k(t)===k(r.actual));if(hit){hits++;paid+=r.payout;}else if(!r.orders.some(t=>t[0]===r.actual[0]))headMiss++;else if(!r.orders.some(t=>t[0]===r.actual[0]&&t[1]===r.actual[1]))pairMiss++;else thirdMiss++;}
 return {selected:rows.length,n,hits,hitRate:n?100*hits/n:null,roi:n?paid/(points[cat]*n):null,paid,excluded,pending,headMiss,pairMiss,thirdMiss,oneWins};}
const rules=[];
const add=(field,op,values,only=null)=>{for(const threshold of values)rules.push({field,op,threshold,only});};
add('margin12','ge',[3,5,8,10,15]);add('margin23','ge',[3,5,8,10,15]);add('margin34','ge',[3,5,8,10]);add('oneRank','le',[1,2,3]);add('oneHeadShare','ge',[.5,.8,1]);add('oneWin','ge',[5,5.5,6,6.5]);add('oneLocal','ge',[5,5.5,6]);add('oneMotor','ge',[30,35,40]);add('oneST','le',[.15,.17,.19]);add('oneSTGap','le',[.01,.02,.03]);add('headCount','le',[1,2,3]);add('leaderMatches','ge',[1]);add('localLeaderMatches','ge',[1]);add('headInnerSTGap','le',[0,.02]);add('fitScore','ge',[.65,.70,.75,.80],'four');add('fitScore','ge',[.46,.50,.55,.60],'six');
const pass=(r,q)=>{const v=r.x[q.field];return typeof v==='number'&&Number.isFinite(v)&&(q.op==='ge'?v>=q.threshold:v<=q.threshold);};
function compare(rs,q,cat){const base=result(rs,cat),kept=result(rs.filter(r=>pass(r,q)),cat),removed=result(rs.filter(r=>!pass(r,q)),cat);return {base,kept,removed,retention:base.n?kept.n/base.n:null,missRemoved:removed.n-removed.hits,hitRemoved:removed.hits};}
function diagnosis(rows){const settled=rows.filter(x=>x.status==='settled'),features=['margin12','margin23','margin34','oneRank','oneHeadShare','headCount','pairCount','oneWin','oneLocal','oneMotor','oneST','oneSTGap','leaderMatches','localLeaderMatches','fitScore'];
 const hit=r=>r.orders.some(t=>k(t)===k(r.actual)),s=settled.filter(hit),m=settled.filter(r=>!hit(r));
 const mean=(a,key)=>{let z=a.map(x=>x.x[key]).filter(v=>typeof v==='number'&&Number.isFinite(v));return z.length?{n:z.length,mean:z.reduce((p,v)=>p+v,0)/z.length}:null;};
 return Object.fromEntries(features.map(key=>[key,{hit:mean(s,key),miss:mean(m,key)}]));}
function swapReport(rows){const methods=['saved','top3','next'];return Object.fromEntries(methods.map(mode=>{let n=0,hits=0,paid=0,gained=0,lost=0,changed=0,excluded=0,pending=0;for(const r of rows){changed+=+(sig(r[mode])!==sig(r.saved));if(r.status==='excluded'){excluded++;continue;}if(r.status!=='settled'){pending++;continue;}n++;const h=r[mode].some(t=>k(t)===k(r.actual)),old=r.saved.some(t=>k(t)===k(r.actual));hits+=+h;gained+=+(h&&!old);lost+=+(!h&&old);paid+=h?r.payout:0;}return [mode,{selected:rows.length,n,hits,hitRate:n?100*hits/n:null,roi:n?paid/(10*n):null,paid,gained,lost,changed,excluded,pending,blocked:mode==='next'?rows.filter(r=>r.blocked).length:undefined,addedTickets:mode==='next'?rows.reduce((a,r)=>a+r.newCount,0):undefined}];}));}
let made=false,madeMixed=false;
try{
 const sourceWorker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,sourceWorker+'\nexport {validSavedMorningRecord,axisNewResearchSettlement,axisPairBatchRead,axisFavorite46Verified,axisFavorite46View,axisFavorite46Window};\n',{flag:'wx'});made=true;
 writeFileSync(mixedPath,readFileSync(new URL('./axis6-mixed-selection.mjs',import.meta.url),'utf8')+'\nexport {applyMorningSwapGroups};\n',{flag:'wx'});madeMixed=true;
 const m=await import(mixedPath.href);
 const w=await import(workerPath.href),all=Object.fromEntries(baseCats.map(c=>[c,[]]));
 for(const date of Array.from({length:15},(_,i)=>day(Date.parse('2026-12-18T00:00:00+09:00')+i*86400000)).filter(d=>d<='20270101'&&d<=day(now))){
  const [state,archive,pairRaw,mixed]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),get('axis-pair-batch:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)){log('FAVORITE_DAY',{date,status:'missing_state_or_result'});cache.clear();continue;}
  const pair=w.axisPairBatchRead(pairRaw,state.records,date,now),index=new Map();
  for(const r of state.records){index.set(id(r),index.has(id(r))?null:r);}
  const env={AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:kv};
  const favorite=date>='20261230'?await w.axisFavorite46View(env,state,date,archive,now):null;
  if(date>='20261230'&&favorite?.status==='unverified'){
   const z=await get('axis6-favorite46:v1:'+date),at=Date.parse(z?.selectionAt),saved=Date.parse(z?.savedAt);
   const head={present:!!z,version:z?.version===FAVORITE46_VERSION,date:z?.date===date,mode:date!=='20261230'||z?.mode==='same_day_catchup',selectionWindow:w.axisFavorite46Window(date,at),saveWindow:w.axisFavorite46Window(date,saved),timestamp:at<=saved&&saved<=now,eligible:Number.isSafeInteger(z?.eligible)&&z.eligible>=0,selectionAt:z?.selectionAt,savedAt:z?.savedAt};
   const groups={};for(const [cat,n,field] of [['four',4,'fit4'],['six',6,'mass6']]){
    const list=z?.groups?.[cat],seen=new Set(),bad=[];if(Array.isArray(list))for(const p of list){const r=index.get(id(p)),v=r&&favorite46FromRecord(r);let reasons=[];if(!r)reasons.push('missing_or_duplicate_source');if(seen.has(id(p)))reasons.push('duplicate_prediction');if(r&&!w.axisFavorite46Verified(r,date,at))reasons.push('source_forecast_invalid');if(r&&p.capturedAt!==r.capturedAt)reasons.push('capture_mismatch');if(r&&p.deadlineAt!==r.deadlineAt)reasons.push('deadline_mismatch');if(r&&!(Date.parse(r.capturedAt)<=at&&saved<Date.parse(r.deadlineAt)))reasons.push('source_time');if(!v)reasons.push('forecast_missing');if(v&&p.score!==v[field])reasons.push('score_mismatch');if(p.score<FAVORITE46_THRESHOLDS[cat])reasons.push('threshold');if(v&&JSON.stringify(p.orders)!==JSON.stringify(v.orders.slice(0,n)))reasons.push('orders_mismatch');if(reasons.length)bad.push({race:id(p),reasons,score:typeof p.score==='number'?p.score:null,recomputed:v?.[field]??null,delta:v&&typeof p.score==='number'?p.score-v[field]:null});seen.add(id(p));}
    groups[cat]={count:Array.isArray(list)?list.length:null,listValid:Array.isArray(list)&&list.length<=20&&list.length<=z?.eligible,bad};
   }
   log('FAVORITE_INVALID_REASON',{date,head,groups});
  }
  const source={main:mixed?.groups?.main||pair?.rows||[]},mode={main:mixed?.groups?.main?'saved_mixed':'saved_pair'};
  if(date>='20261230'){if(favorite?.status==='saved'){source.four=favorite.groups.four;source.six=favorite.groups.six;mode.four=mode.six='saved46';}}
  else{
   const at=Date.parse(mixed?.savedAt||pair?.savedAt||'');
   if(Number.isFinite(at)){const plan=favorite46Select(state.records,date,at,w.axisFavorite46Verified);source.four=plan.groups.four;source.six=plan.groups.six;mode.four=mode.six='historical_replay46';}
  }
  const daily={};
  for(const cat of baseCats){
   const rows=source[cat]||[],verified=[];
   for(const p of rows){const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!valid(p.orders,points[cat]))continue;
    let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
    // Use strict result source + six registered racer identity for normal settled races, as the live 4/6 validator does.
    if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};
    }
    if(cat!=='main'&&mode[cat]==='saved46'&&(p.status!==q.status||k(p.actual||[])!==k(q.actual||[])))q={status:'pending',actual:null,payout:null};
    verified.push({date,cat,mode:mode[cat],orders:p.orders,status:q.status,actual:q.actual,payout:q.payout,x:evidence(r,p)});
   }
   all[cat].push(...verified);daily[cat]={mode:mode[cat]||'unavailable',raw:rows.length,...result(verified,cat)};
  }

  if(mixed?.groups&&date>='20261229'){
   const cloned=structuredClone(mixed.groups);m.applyMorningSwapGroups(cloned);
   for(const cat of swapCats){
    const out=[];
    for(let i=0;i<mixed.groups[cat].length;i++){
     const p=mixed.groups[cat][i],next=cloned[cat][i],r=index.get(id(p));
     if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!valid(p.orders,10)||!valid(next.orders,10))continue;
     let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
     if(q.status==='settled'){
      const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
      try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
      if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};
     }
     const old=m.applyMorningSwapTop3(p.orders);assert(valid(old,10));
     out.push({date,status:q.status,actual:q.actual,payout:q.payout,saved:p.orders,top3:old,next:next.orders,blocked:sig(next.orders)===sig(p.orders)&&sig(m.applyMorningSwapNext(p.orders))!==sig(p.orders),newCount:next.orders.filter(t=>!p.orders.some(x=>k(x)===k(t))).length});
    }
    swapAll[cat].push(...out);log('SWAP_DAY',{date,cat,raw:mixed.groups[cat].length,...swapReport(out)});
   }
  }
  log('FAVORITE_DAY',{date,status:'checked',pairVerified:!!pair,mixedVerified:!!mixed,favoriteStatus:favorite?.status||null,daily});cache.clear();
 }
 for(const cat of baseCats){
  const rows=all[cat],train=rows.filter(r=>cat==='main'?r.date>='20261225'&&r.date<'20261229':r.date<'20261228'),test=rows.filter(r=>cat==='main'?r.date>='20261229'&&r.date<'20270101':r.date>='20261228'&&r.date<'20270101'),actual=test.filter(r=>r.mode==='saved46'),replay=test.filter(r=>r.mode==='historical_replay46'),fresh=rows.filter(r=>r.date==='20270101');
  const options=rules.filter(q=>!q.only||q.only===cat).map(q=>({q,train:compare(train,q,cat)})).filter(x=>x.train.base.n>=15&&x.train.kept.n>=10&&x.train.retention>=.60&&x.train.removed.n>=3&&x.train.kept.hitRate>x.train.base.hitRate).sort((a,b)=>b.train.kept.hitRate-a.train.kept.hitRate||b.train.kept.n-a.train.kept.n||a.q.field.localeCompare(b.q.field)||a.q.threshold-b.q.threshold);
  const best=options[0]||null;
  log('FAVORITE_TOTAL',{cat,train:result(train,cat),test:result(test,cat),actualSaved46:result(actual,cat),historicalReplay46:result(replay,cat),fresh:result(fresh,cat),trainDiagnosis:diagnosis(train),testDiagnosis:diagnosis(test),trainEligibleRules:options.length,chosen:best?{rule:best.q,train:best.train,test:compare(test,best.q,cat),actualSaved46:compare(actual,best.q,cat),historicalReplay46:compare(replay,best.q,cat),fresh:compare(fresh,best.q,cat)}:null,otherTrainingCandidates:options.slice(1,4).map(x=>({rule:x.q,train:x.train}))});
 }
 for(const cat of swapCats)log('SWAP_TOTAL',{cat,historical:swapReport(swapAll[cat].filter(r=>r.date<'20270101')),fresh:swapReport(swapAll[cat].filter(r=>r.date==='20270101'))});
}finally{if(made)unlinkSync(workerPath);if(madeMixed)unlinkSync(mixedPath);}
