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




const groups=['A','B','C','D','E','any'],kinds=['12','13','23','all'];
const configs={saved:{mode:'saved',group:'any',kind:'all',n:0}};
for(const group of groups)for(const kind of kinds)for(const mode of ['add','replace'])for(const n of [2,3,4])configs[[mode,group,kind,n].join('_')]={mode,group,kind,n};
const methods=Object.keys(configs),target=Object.fromEntries(methods.map(k=>[k,configs[k].mode==='add'?10+configs[k].n:10]));
function groupOf(a,b){const [x,y]=[a,b].sort((a,b)=>a-b);if(x===1)return y<=3?'A':'B';if(y<=3)return 'C';if(x<=3)return 'D';return 'E';}
function pool(orders){const seen=new Set(orders.map(k)),out=[];for(let i=0;i<orders.length;i++){const [a,b,c]=orders[i];for(const [kind,t,pair] of [['12',[b,a,c],[a,b]],['13',[c,b,a],[a,c]],['23',[a,c,b],[b,c]]])if(!seen.has(k(t)))out.push({kind,t,rank:i,group:groupOf(...pair)});}return out;}
function variants(orders,m,r,cat){
 const p=pool(orders),v={saved:orders};
 for(const key of methods.filter(x=>x!=='saved')){const {mode,group,kind,n}=configs[key],seen=new Set(orders.map(k)),out=[];
  for(const z of p){if(out.length>=n)break;if((group!=='any'&&group!==z.group)||(kind!=='all'&&kind!==z.kind)||seen.has(k(z.t)))continue;out.push(z.t);seen.add(k(z.t));}
  v[key]=mode==='add'?[...orders,...out]:[...orders.slice(0,10-out.length),...out];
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




 function choose(rows,mode,n,scope='all'){const baseline=report(rows,'saved');
  const settled=rows.filter(r=>r.status==='settled');
  return methods.filter(k=>configs[k].mode===mode&&configs[k].n===n&&(scope==='all'||configs[k].group!=='any')).map(k=>({key:k,config:configs[k],...report(settled,k)})).filter(x=>x.changed>=8&&x.gained>=2&&x.roi>baseline.roi&&x.hits>=baseline.hits).sort((a,b)=>b.roi-a.roi||b.hits-a.hits||b.changed-a.changed||a.key.localeCompare(b.key))[0]??null;}
 for(const cat of [...swapCats,'pooled']){
  const rs=all.filter(r=>cat==='pooled'||r.cat===cat),train=rs.filter(r=>r.date<'20261231'),test=rs.filter(r=>r.date==='20261231'),fresh=rs.filter(r=>r.date==='20270101'),hist=rs.filter(r=>r.date<'20270101');
  const baseline={train:report(train,'saved'),test:report(test,'saved'),fresh:report(fresh,'saved'),hist:report(hist,'saved')};
  const chosen=[];for(const mode of ['add','replace'])for(const n of [2,3,4]){const b=choose(train,mode,n,'position');chosen.push(b?{mode,n,key:b.key,config:b.config,train:report(train,b.key),test:report(test,b.key),fresh:report(fresh,b.key),hist:report(hist,b.key)}:{mode,n,key:null});}
  const grouped={};for(const group of groups){const keys=['add','replace'].flatMap(mode=>[2,3,4].map(n=>[mode,group,'all',n].join('_')));grouped[group]=Object.fromEntries(keys.map(k=>[k,{hist:report(hist,k),fresh:report(fresh,k)}]));}
  log('POSITION_SWAP_TOTAL',{cat,baseline,chosen,grouped});
 }
}finally{if(made)unlinkSync(workerPath);}
