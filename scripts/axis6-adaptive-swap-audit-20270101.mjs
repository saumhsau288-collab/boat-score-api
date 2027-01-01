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



const families=['rank','ability','st','balanced','position','adaptive','adaptive_rank','fixed12','fixed13','fixed23','mix'];
const methods=['saved',...families.flatMap(f=>[f+'_2',f+'_4'])],target=Object.fromEntries(methods.map(x=>[x,x==='saved'?10:10+Number(x.slice(-1))]));
function candidatePool(orders){const seen=new Set(orders.map(k)),pool=[];for(let i=0;i<orders.length;i++){const [a,b,c]=orders[i];for(const [kind,t] of [['12',[b,a,c]],['13',[c,b,a]],['23',[a,c,b]]])if(!seen.has(k(t)))pool.push({kind,t,rank:i});}return pool;}
function variants(orders,m,r,cat){
 const p=candidatePool(orders),v={saved:orders},scores=r?.rankedScores,stats=r?.raceCard?.statsByBoat;
 const validScore=Array.isArray(scores)&&scores.length===6&&new Set(scores.map(x=>x.boat)).size===6&&scores.every(x=>Number.isFinite(x.score));
 const min=validScore?Math.min(...scores.map(z=>z.score)):0,max=validScore?Math.max(...scores.map(z=>z.score)):0;
 const rate=b=>validScore?(scores.find(x=>x.boat===b)?.score-min)/Math.max(1,max-min):null;
 const st=b=>{const v=stats?.find(x=>x.boat===b)?.averageST;return typeof v==='number'&&v>0&&Number.isFinite(v)?v:null;};
 const sts=[1,2,3,4,5,6].map(st),stOK=sts.every(x=>x!==null),smin=stOK?Math.min(...sts):0,smax=stOK?Math.max(...sts):0;
 const speed=b=>stOK?(smax-st(b))/Math.max(.005,smax-smin):null;
 const [head]=orders[0],headScore=rate(head),otherBest=validScore?Math.max(...[1,2,3,4,5,6].filter(b=>b!==head).map(rate)):null;
 const strong=validScore&&headScore-otherBest>=.10&&(!stOK||st(head)<=Math.min(...sts)+.02);
 const oneStrong=validScore&&rate(1)>=.85&&(!stOK||st(1)<=smin+.02);
 const ability=t=>validScore?.60*rate(t[0])+.27*rate(t[1])+.13*rate(t[2]):0;
 const fast=t=>stOK?.60*speed(t[0])+.27*speed(t[1])+.13*speed(t[2]):0;
 const pos=t=>((6-t[0])/5*.6+(6-t[1])/5*.27+(6-t[2])/5*.13);
 const prior=z=>1-z.rank/10;
 function value(z,f){const a=ability(z.t),b=fast(z.t),rank=prior(z),inpos=pos(z.t);
  if(f==='rank')return rank;
  if(f==='ability')return validScore?.75*a+.25*rank:rank;
  if(f==='st')return stOK?.75*b+.25*rank:rank;
  if(f==='balanced')return .6*(validScore?a:rank)+.25*(stOK?b:rank)+.15*rank;
  if(f==='position')return .5*(validScore?a:rank)+.20*(stOK?b:rank)+.15*inpos+.15*rank;
  if(f==='adaptive'||f==='adaptive_rank'){
   const hold=strong||oneStrong&&head===1;
   const preference=hold?(z.kind==='23'?1:0):(z.kind==='23'?0:1);
   return f==='adaptive'? .50*(validScore?a:rank)+.15*(stOK?b:rank)+.15*rank+.20*preference : .60*rank+.40*preference;
  }
  return rank;
 }
 for(const f of families){
  let pp=p;
  if(f.startsWith('fixed'))pp=p.filter(z=>z.kind===f.slice(-2));
  if(f==='mix')pp=p.filter(z=>z.kind!=='12');
  const sorted=pp.slice().sort((a,b)=>value(b,f)-value(a,f)||a.rank-b.rank||a.kind.localeCompare(b.kind));
  for(const n of [2,4]){
   const out=[],seen=new Set(orders.map(k));
   if(f==='mix'){
    const lists=['13','23'].map(kind=>sorted.filter(z=>z.kind===kind));let ix=[0,0];
    for(let round=0;round<10&&out.length<n;round++)for(let i=0;i<2&&out.length<n;i++){while(ix[i]<lists[i].length&&seen.has(k(lists[i][ix[i]].t)))ix[i]++;if(ix[i]<lists[i].length){const t=lists[i][ix[i]++].t;out.push(t);seen.add(k(t));}}
   }else for(const z of sorted){if(out.length>=n)break;if(!seen.has(k(z.t))){out.push(z.t);seen.add(k(z.t));}}
   v[f+'_'+n]=[...orders,...out];
  }
 }
 return v;
}
function report(rs,mode){let n=0,hits=0,paid=0,costPoints=0,gained=0,lost=0,excluded=0,pending=0,short=0,blocked=0,changed=0,newTickets=0,removedTickets=0;
 for(const r of rs){const t=r.v[mode];assert(valid(t,t.length));short+=+(t.length<target[mode]);blocked+=+(r.blocked.includes(mode));changed+=+(sig(t)!==sig(r.v.saved));newTickets+=t.filter(o=>!r.v.saved.some(z=>k(z)===k(o))).length;removedTickets+=r.v.saved.filter(o=>!t.some(z=>k(z)===k(o))).length;if(r.status==='excluded'){excluded++;continue;}if(r.status!=='settled'){pending++;continue;}n++;costPoints+=t.length;const h=t.some(o=>k(o)===k(r.actual)),old=r.v.saved.some(o=>k(o)===k(r.actual));hits+=+h;paid+=h?r.payout:0;gained+=+(h&&!old);lost+=+(!h&&old);}
 return {selected:rs.length,n,hits,hitRate:n?100*hits/n:null,roi:costPoints?paid/costPoints:null,paid,costPoints,avgPoints:n?costPoints/n:null,gained,lost,short,blocked,changed,newTickets,removedTickets,excluded,pending};}
function reports(rs){return Object.fromEntries(methods.map(m=>[m,report(rs,m)]));}
let made=false;
try{
 const source=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,source+'\nexport {validSavedMorningRecord,axisNewResearchSettlement};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href),m=await import('./axis6-mixed-selection.mjs');
 for(const date of ['20261229','20261230','20261231','20270101'].filter(d=>d<=day(now))){
  const [state,archive,mixed]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!mixed?.groups){log('GATE_MISSING',{date});cache.clear();continue;}
  const index=new Map();for(const r of state.records||[])index.set(id(r),index.has(id(r))?null:r);
  const groupRows=Object.entries(mixed.groups).flatMap(([cat,rs])=>rs.map(p=>({cat,p,v:swapCats.includes(cat)?variants(p.orders,m,index.get(id(p)),cat):Object.fromEntries(methods.map(mode=>[mode,p.orders]))})));
  for(const z of groupRows){
   const {cat,p,v}=z;if(!swapCats.includes(cat))continue;const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!valid(p.orders,10))continue;
   const blocked=[];const vSafe={...v};for(const mode of methods.filter(x=>x!=='saved')){if(groupRows.some(y=>y!==z&&y.p.raceId===p.raceId&&(sig(y.p.orders)===sig(v[mode])||sig(y.v[mode])===sig(v[mode])))&&sig(v[mode])!==sig(p.orders)){vSafe[mode]=p.orders;blocked.push(mode);}}
   let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
   if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};
   }
   all.push({date,cat,id:id(r),status:q.status,actual:q.actual,payout:q.payout,v:vSafe,blocked});
  }
  cache.clear();
 }



 function select(rows,n){const list=methods.filter(m=>target[m]===10+n&&!m.startsWith('fixed')&&!m.startsWith('mix')).map(m=>({mode:m,...report(rows,m)})).filter(x=>x.n&&x.avgPoints>=10+n-.05&&x.gained>=2);
 return list.sort((a,b)=>b.roi-a.roi||b.hits-a.hits||a.mode.localeCompare(b.mode))[0]??null;}
 for(const cat of [...swapCats,'pooled']){
  const rs=all.filter(r=>cat==='pooled'||r.cat===cat),train=rs.filter(r=>r.date<'20261231'),test=rs.filter(r=>r.date==='20261231'),fresh=rs.filter(r=>r.date==='20270101'),hist=rs.filter(r=>r.date<'20270101');
  const chosen=[2,4].map(n=>{const b=select(train,n);return b?{n,mode:b.mode,train:report(train,b.mode),test:report(test,b.mode),fresh:report(fresh,b.mode),historical:report(hist,b.mode)}:{n,mode:null};});
  log('ADAPTIVE_SWAP_TOTAL',{cat,chosen,train:reports(train),test:reports(test),historical:reports(hist),fresh:reports(fresh)});
 }
}finally{if(made)unlinkSync(workerPath);}
