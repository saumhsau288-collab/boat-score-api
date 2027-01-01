import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {readMixedSelection} from './axis6-mixed-selection.mjs';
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

const all=[];
function features(r,p,newOrders){
 const x=evidence(r,p),s=r.raceCard?.statsByBoat,a=r.rankedScores;
 if(!Array.isArray(s)||!Array.isArray(a)||a.length!==6||s.length!==6)return x;
 const dif=(getter,aa,bb)=>{const A=getter(aa),B=getter(bb);return A!==null&&B!==null?A-B:null;};
 const st=b=>num(s.find(z=>z.boat===b)?.averageST),rating=b=>num(a.find(z=>z.boat===b)?.score),local=b=>num(s.find(z=>z.boat===b)?.local?.winRate),motor=b=>num(s.find(z=>z.boat===b)?.motor?.secondPlaceRate);
 const added=newOrders.filter(t=>!p.orders.some(z=>k(z)===k(t))),removed=p.orders.filter(t=>!newOrders.some(z=>k(z)===k(t)));
 const avg=(v,f)=>{const t=v.map(f);return t.length&&t.every(n=>n!==null&&Number.isFinite(n))?t.reduce((a,b)=>a+b,0)/t.length:null;};
 const diff=(a,b)=>a!==null&&b!==null?a-b:null;
 const [h,j]=p.orders[0];
 return {...x,topHead:h,topSecond:j,topScoreGap:dif(rating,h,j),topSTGap:dif(st,h,j),topLocalGap:dif(local,h,j),topMotorGap:dif(motor,h,j),newHeadScoreGap:avg(added,t=>dif(rating,t[0],t[1])),newHeadSTGap:avg(added,t=>dif(st,t[0],t[1])),newHeadLocalGap:avg(added,t=>dif(local,t[0],t[1])),newHeadMotorGap:avg(added,t=>dif(motor,t[0],t[1])),newVsRemovedScore:diff(avg(added,t=>rating(t[0])),avg(removed,t=>rating(t[0]))),newVsRemovedST:diff(avg(added,t=>st(t[0])),avg(removed,t=>st(t[0]))),newOne:added.filter(t=>t[0]===1).length,removedOne:removed.filter(t=>t[0]===1).length,addedCount:added.length,newOuter:added.filter(t=>t[0]>=4).length,newAdjacent:added.filter(t=>Math.abs(t[0]-t[1])===1).length};
}
const rules=[];function add(f,op,vals){for(const v of vals)rules.push({f,op,v});}
add('margin12','le',[3,5,8,10]);add('margin12','ge',[8,10,15]);add('oneRank','ge',[2,3]);add('oneLocal','le',[5,5.5,6]);add('oneSTGap','ge',[.01,.02,.03]);add('topScoreGap','le',[0,3,5]);add('topSTGap','ge',[0,.01,.02]);add('topLocalGap','le',[0,.5]);add('topMotorGap','le',[0]);add('newHeadScoreGap','ge',[-5,-3,0]);add('newHeadSTGap','le',[0,.01,.02]);add('newHeadLocalGap','ge',[0]);add('newHeadMotorGap','ge',[0]);add('newVsRemovedScore','ge',[0,3]);add('newVsRemovedST','le',[0,-.01]);add('newOne','ge',[1,2]);add('removedOne','le',[0]);add('newOuter','ge',[1,2]);add('newAdjacent','ge',[2]);add('headCount','ge',[2,3]);add('oneHeadShare','le',[.5,.8]);
const pass=(r,q)=>q&&Number.isFinite(r.x[q.f])&&(q.op==='ge'?r.x[q.f]>=q.v:r.x[q.f]<=q.v);
const isHit=(r,t)=>t.some(o=>k(o)===k(r.actual));
function report(rows,q){let n=0,baseHits=0,hits=0,basePaid=0,paid=0,gained=0,lost=0,changed=0,eligible=0,excluded=0,pending=0;
 for(const r of rows){if(r.status==='excluded'){excluded++;continue;}if(r.status!=='settled'){pending++;continue;}n++;const base=isHit(r,r.saved);baseHits+=+base;basePaid+=base?r.payout:0;const can=r.safe&&sig(r.saved)!==sig(r.next);eligible+=+can;const active=can&&(q==='all'||pass(r,q));changed+=+active;const h=isHit(r,active?r.next:r.saved);hits+=+h;paid+=h?r.payout:0;gained+=+(h&&!base);lost+=+(!h&&base);}
 return {n,baseHits,hits,baseRate:n?100*baseHits/n:null,hitRate:n?100*hits/n:null,baseROI:n?basePaid/(10*n):null,roi:n?paid/(10*n):null,gained,lost,net:gained-lost,changed,eligible,excluded,pending};}
function cases(rs){return rs.filter(r=>r.status==='settled'&&isHit(r,r.saved)!==isHit(r,r.next)).map(r=>({date:r.date,cat:r.cat,race:r.id,safe:r.safe,change:isHit(r,r.next)?'gained':'lost',actual:r.actual,payout:r.payout,x:r.x}));}
function mean(rs){return Object.fromEntries([...new Set(rs.flatMap(r=>Object.keys(r.x)))].map(k=>{const a=rs.map(r=>r.x[k]).filter(Number.isFinite);return [k,a.length?{n:a.length,mean:a.reduce((a,b)=>a+b,0)/a.length}:null];}));}
let made=false;
try{
 const source=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,source+'\nexport {validSavedMorningRecord,axisNewResearchSettlement};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href),m=await import('./axis6-mixed-selection.mjs');
 for(const date of ['20261229','20261230','20261231','20270101'].filter(d=>d<=day(now))){
  const [state,archive,mixed]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!mixed?.groups){log('GATE_MISSING',{date});cache.clear();continue;}
  const index=new Map();for(const r of state.records||[])index.set(id(r),index.has(id(r))?null:r);
  const groupRows=Object.entries(mixed.groups).flatMap(([cat,rs])=>rs.map(p=>({cat,p,next:swapCats.includes(cat)?m.applyMorningSwapNext(p.orders):p.orders})));
  for(const z of groupRows){
   const {cat,p,next}=z;if(!swapCats.includes(cat))continue;const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!valid(p.orders,10)||!valid(next,10))continue;
   const safe=!groupRows.some(y=>y!==z&&y.p.raceId===p.raceId&&(sig(y.p.orders)===sig(next)||sig(y.next)===sig(next)));
   let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
   if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};
   }
   all.push({date,cat,id:id(r),safe,status:q.status,actual:q.actual,payout:q.payout,saved:p.orders,next,x:features(r,p,next)});
  }
  cache.clear();
 }
 for(const cat of [...swapCats,'pooled']){
  const rs=all.filter(r=>cat==='pooled'||r.cat===cat),train=rs.filter(r=>r.date<'20261231'),test=rs.filter(r=>r.date==='20261231'),fresh=rs.filter(r=>r.date==='20270101'),hist=rs.filter(r=>r.date<'20270101');
  const daily=(rows,q)=>Object.fromEntries([...new Set(rows.map(r=>r.date))].map(d=>[d,report(rows.filter(r=>r.date===d),q)]));
  const options=rules.map(q=>({q,train:report(train,q),days:daily(train,q)})).filter(z=>z.train.changed>=8&&z.train.gained>=2&&z.train.net>=2&&Object.values(z.days).every(d=>d.net>=0)).sort((a,b)=>b.train.net-a.train.net||b.train.gained-a.train.gained||a.train.lost-b.train.lost||b.train.changed-a.train.changed);
  const best=options[0];
  const discord=hist.filter(r=>r.status==='settled'&&r.safe&&isHit(r,r.saved)!==isHit(r,r.next));
  log('GATE_TOTAL',{cat,historical:report(hist,'all'),fresh:report(fresh,'all'),train:report(train,'all'),test:report(test,'all'),gainedFeatures:mean(discord.filter(r=>isHit(r,r.next))),lostFeatures:mean(discord.filter(r=>isHit(r,r.saved))),eligibleRules:options.length,best:best?{q:best.q,train:best.train,days:best.days,test:report(test,best.q),fresh:report(fresh,best.q),hist:report(hist,best.q)}:null,runnerUps:options.slice(1,4).map(z=>({q:z.q,train:z.train}))});
  if(cat!=='pooled')log('GATE_CASES',{cat,historical:cases(hist),fresh:cases(fresh)});
 }
}finally{if(made)unlinkSync(workerPath);}
