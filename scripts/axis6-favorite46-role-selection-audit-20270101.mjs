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
const baseCats=['four','six'],points={four:4,six:6};

const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(k)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
function evidence(r,p){
 const scores=r.rankedScores,stats=r.raceCard?.statsByBoat;
 if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isFinite(x.score))||!Array.isArray(stats)||stats.length!==6)return {};
 const a=scores.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),s=b=>stats.find(x=>x.boat===b),v=(b,field)=>num(s(b)?.[field]),st1=v(1,'averageST'),other=stats.filter(x=>x.boat!==1).map(x=>num(x.averageST)),winner=p.orders[0][0];
 const heads=new Set(p.orders.map(t=>t[0])),pairs=new Set(p.orders.map(t=>t.slice(0,2).join('-')));
 const topLocal=stats.every(x=>Number.isFinite(x.local?.winRate)&&x.local.winRate>0)?stats.slice().sort((x,y)=>y.local.winRate-x.local.winRate||x.boat-y.boat)[0].boat:null;
 const bw=v(winner,'averageST'),nb=winner>1?v(winner-1,'averageST'):null;
 return {rank:a.map(v=>v.boat),st:stats.every(v=>Number.isFinite(v.averageST)&&v.averageST>0)?stats.slice().sort((a,b)=>a.averageST-b.averageST||a.boat-b.boat).map(v=>v.boat):null,margin12:a[0].score-a[1].score,margin23:a[1].score-a[2].score,margin34:a[2].score-a[3].score,oneRank:a.findIndex(x=>x.boat===1)+1,leader:a[0].boat,leaderMatches:+(a[0].boat===winner),headCount:heads.size,pairCount:pairs.size,oneHeadShare:p.orders.filter(t=>t[0]===1).length/p.orders.length,oneWin:num(s(1)?.nationwide?.winRate),oneLocal:num(s(1)?.local?.winRate),oneMotor:num(s(1)?.motor?.secondPlaceRate),oneST:st1,oneSTGap:st1!==null&&other.every(x=>x!==null)?st1-Math.min(...other):null,headInnerSTGap:bw!==null&&nb!==null?bw-nb:null,localLeaderMatches:topLocal===null?null:+(topLocal===winner),fitScore:p.score??null};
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

const configs=[{key:'base',kind:'base',replace:0},...['12','13','23','both','all','rank'].flatMap(kind=>[1,2].map(replace=>({key:kind+'_'+replace,kind,replace})))];
function candidates(orders,full,cat,kind,replace){const n=points[cat],seen=new Set(orders.map(k)),out=[];
 if(kind==='base')return orders;
 const types=kind==='all'?['12','13','23']:kind==='both'?['12','13']:kind==='rank'?[]:[kind];
 for(const [a,b,c] of orders)for(const t of types.map(type=>type==='12'?[b,a,c]:type==='13'?[c,b,a]:[a,c,b])){if(!seen.has(k(t))&&out.length<replace){seen.add(k(t));out.push(t);}}
 if(kind==='rank')for(const t of full.slice(n)){if(!seen.has(k(t))&&out.length<replace){seen.add(k(t));out.push(t);}}
 return [...orders.slice(0,n-out.length),...out];
}
function compareTickets(rs,cat,c){let n=0,hits=0,paid=0,baseHits=0,gained=0,lost=0,changed=0;
 for(const r of rs){if(r.status!=='settled')continue;n++;
 const v=candidates(r.orders,r.full,cat,c.kind,c.replace);assert(valid(v,points[cat]));changed+=+(sig(v)!==sig(r.orders));
 const a=r.orders.some(o=>k(o)===k(r.actual)),b=v.some(o=>k(o)===k(r.actual));baseHits+=+a;hits+=+b;paid+=b?r.payout:0;gained+=+(b&&!a);lost+=+(a&&!b);}
 return {n,hits,hitRate:n?100*hits/n:null,roi:n?paid/(points[cat]*n):null,paid,baseHits,gained,lost,changed};}

function variant(r,cat,name){
 const base=r.orders,n=points[cat],seen=new Set(base.map(k)),rank=r.x.rank,st=r.x.st;
 const headSet=new Set(base.map(t=>t[0])),pairSet=new Set(base.map(t=>t.slice(0,2).join('-')));
 const replace=(pool,count=1)=>{const added=[];for(const t of pool){if(added.length>=count)break;if(!seen.has(k(t))){seen.add(k(t));added.push(t);}}return [...base.slice(0,n-added.length),...added];};
 const sw12=base.map(([a,b,c])=>[b,a,c]),sw23=base.map(([a,b,c])=>[a,c,b]),tail=r.full.slice(n);
 if(name==='base')return base;
 if(name==='swap12')return replace(sw12);
 if(name==='swap23')return replace(sw23);
 if(name==='rankNext')return replace(tail);
 if(name==='headFromRank')return replace([...tail,...sw12].filter(t=>!headSet.has(t[0])));
 if(name==='headFromRank2')return replace([...tail,...sw12].filter(t=>!headSet.has(t[0])),2);
 if(name==='conditionalST')return r.x.oneSTGap!==null&&r.x.oneSTGap>.02?replace(sw12):base;
 if(name==='conditionalClose')return Number.isFinite(r.x.margin12)&&r.x.margin12<=5?replace(sw12):base;
 if(name==='twoHeads')return headSet.size===1?replace([...tail,...sw12].filter(t=>!headSet.has(t[0]))):base;
 if(name==='headBestST'||name==='headBestAbility'){
  const order=name==='headBestST'?st:rank;if(!Array.isArray(order))return base;
  const pool=[...tail,...sw12,...base.map(([a,b,c])=>[c,b,a])].filter(t=>!headSet.has(t[0])).sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
  return replace(pool);
 }
 if(name==='thirdRank')return replace(tail.filter(t=>pairSet.has(t.slice(0,2).join('-'))));
 if(name==='thirdRank2')return replace(tail.filter(t=>pairSet.has(t.slice(0,2).join('-'))),2);
 if(name==='thirdScore'||name==='thirdScore2'){
  if(!Array.isArray(rank))return base;
  const pool=base.flatMap(([a,b])=>rank.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])).filter(t=>!seen.has(k(t))).sort((a,b)=>rank.indexOf(a[2])-rank.indexOf(b[2])||base.findIndex(t=>t[0]===a[0]&&t[1]===a[1])-base.findIndex(t=>t[0]===b[0]&&t[1]===b[1]));
  return replace(pool,name.endsWith('2')?2:1);
 }
 if(name==='thirdRole'){
  const role=new Map([1,2,3,4,5,6].map(b=>[b,r.full.reduce((s,t,i)=>s+(t[2]===b?10-i:0),0)]));
  const pool=base.flatMap(([a,b])=>[1,2,3,4,5,6].filter(c=>c!==a&&c!==b).map(c=>[a,b,c])).filter(t=>!seen.has(k(t))).sort((a,b)=>role.get(b[2])-role.get(a[2])||base.findIndex(t=>t[0]===a[0]&&t[1]===a[1])-base.findIndex(t=>t[0]===b[0]&&t[1]===b[1])||a[2]-b[2]);
  return replace(pool);
 }
 if(name==='thirdIfPairWide')return pairSet.size>=3?replace(tail.filter(t=>pairSet.has(t.slice(0,2).join('-')))):base;
 throw Error('unknown variant '+name);
}
const choices={four:['base','swap12','rankNext','headFromRank','headFromRank2','conditionalST','conditionalClose','twoHeads','headBestST','headBestAbility'],six:['base','swap23','rankNext','thirdRank','thirdRank2','thirdScore','thirdScore2','thirdRole','thirdIfPairWide']};
const filters={four:[['all',()=>true],['ST02',x=>Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.02],['ST01',x=>Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.01],['margin5',x=>x.margin12>=5],['margin10',x=>x.margin12>=10],['ST02_margin5',x=>Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.02&&x.margin12>=5],['rank1',x=>x.oneRank===1],['ST02_rank1',x=>Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.02&&x.oneRank===1]],six:[['all',()=>true],['pair2',x=>x.pairCount<=2],['pair3',x=>x.pairCount<=3],['margin5',x=>x.margin12>=5],['margin10',x=>x.margin12>=10],['ST02',x=>Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.02],['rank1',x=>x.oneRank===1],['pair3_ST02',x=>x.pairCount<=3&&Number.isFinite(x.oneSTGap)&&x.oneSTGap<=.02]]};
function evalNew(rs,cat,name){
 let n=0,hits=0,paid=0,baseHits=0,basePaid=0,gained=0,lost=0,changed=0,headMiss=0,pairMiss=0,thirdMiss=0;
 for(const r of rs){if(r.status!=='settled')continue;n++;const v=variant(r,cat,name);assert(valid(v,points[cat]));changed+=+(sig(v)!==sig(r.orders));const a=r.orders.some(t=>k(t)===k(r.actual)),b=v.some(t=>k(t)===k(r.actual));baseHits+=+a;basePaid+=a?r.payout:0;hits+=+b;paid+=b?r.payout:0;gained+=+(b&&!a);lost+=+(a&&!b);if(!b){if(!v.some(t=>t[0]===r.actual[0]))headMiss++;else if(!v.some(t=>t[0]===r.actual[0]&&t[1]===r.actual[1]))pairMiss++;else thirdMiss++;}}
 return {n,hits,hitRate:n?100*hits/n:null,roi:n?paid/(n*points[cat]):null,paid,baseHits,baseROI:n?basePaid/(n*points[cat]):null,gained,lost,changed,headMiss,pairMiss,thirdMiss};
}

let made=false;
try{
 const sourceWorker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,sourceWorker+'\nexport {validSavedMorningRecord,axisNewResearchSettlement,axisPairBatchRead,axisFavorite46Verified,axisFavorite46View,axisFavorite46Window};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href),all=Object.fromEntries(baseCats.map(c=>[c,[]]));
 for(const date of Array.from({length:15},(_,i)=>day(Date.parse('2026-12-18T00:00:00+09:00')+i*86400000)).filter(d=>d<='20270101'&&d<=day(now))){
  const [state,archive,pairRaw,mixed]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),get('axis-pair-batch:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)){log('F46_DAY',{date,status:'missing_state_or_result'});cache.clear();continue;}
  const pair=w.axisPairBatchRead(pairRaw,state.records,date,now),index=new Map();
  for(const r of state.records){index.set(id(r),index.has(id(r))?null:r);}
  const env={AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:kv};
  const favorite=date>='20261230'?await w.axisFavorite46View(env,state,date,archive,now):null;
  const source={},mode={};
  if(date>='20261230'){if(favorite?.status==='saved'){source.four=favorite.groups.four;source.six=favorite.groups.six;mode.four=mode.six='saved46';}}
  else{
   const at=Date.parse(mixed?.savedAt||pair?.savedAt||'');
   if(Number.isFinite(at)){const plan=favorite46Select(state.records,date,at,w.axisFavorite46Verified);source.four=plan.groups.four;source.six=plan.groups.six;mode.four=mode.six='historical_replay46';}
  }
  const daily={};
  for(const cat of baseCats){
   const rows=source[cat]||[],verified=[];
   for(const p of rows){const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!valid(p.orders,points[cat]))continue;
    const pp=favorite46FromRecord(r);if(!pp||!valid(pp.orders,10)||JSON.stringify(pp.orders.slice(0,points[cat]))!==JSON.stringify(p.orders))continue;
    let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
    if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};
    }
    if(mode[cat]==='saved46'&&(p.status!==q.status||k(p.actual||[])!==k(q.actual||[])))q={status:'pending',actual:null,payout:null};
    verified.push({date,cat,mode:mode[cat],orders:p.orders,full:pp.orders,status:q.status,actual:q.actual,payout:q.payout,x:evidence(r,p)});
   }
   all[cat].push(...verified);daily[cat]={mode:mode[cat]||'unavailable',raw:rows.length,...result(verified,cat),ticket:Object.fromEntries(configs.map(c=>[c.key,compareTickets(verified,cat,c)]))};
  }
  log('F46_DAY',{date,status:'checked',favoriteStatus:favorite?.status||null,daily});cache.clear();
 }
 for(const cat of baseCats){
 const rows=all[cat],split={training:rows.filter(r=>r.date<'20261228'),replay:rows.filter(r=>r.date>='20261228'&&r.date<'20261230'),saved:rows.filter(r=>r.date>='20261230'),preJan:rows.filter(r=>r.date>='20261228'&&r.date<'20270101'),jan:rows.filter(r=>r.date==='20270101')};
 for(const [filter,pass] of filters[cat]){const rs=Object.fromEntries(Object.entries(split).map(([k,v])=>[k,v.filter(r=>pass(r.x))]));log('F46_NEXT',{cat,filter,methods:Object.fromEntries(choices[cat].map(m=>[m,Object.fromEntries(Object.entries(rs).map(([k,v])=>[k,evalNew(v,cat,m)]))]))});}
 }
}finally{if(made)unlinkSync(workerPath);}
