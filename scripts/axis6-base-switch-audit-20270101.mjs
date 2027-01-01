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






const gates=[];function add(field,op,vals){for(const t of vals)gates.push({field,op,t});}
add('margin12','le',[3,5,8,12]);add('margin12','ge',[8,12,18]);add('oneRank','ge',[2,3,4]);add('bottomUniqueHead','le',[0]);add('bottomUniquePair','le',[0,1]);add('bottomOne','le',[0,1]);add('bottomAbility','le',[.35,.45,.55]);add('diffAbility','ge',[-.05,0,.05]);add('diffST','le',[-.01,0,.01]);add('diffHead','ge',[-.05,0,.05]);add('sameHeadTop8','ge',[1,2]);
const configs={saved:{n:10},base8:{n:8}};
for(const n of [12,14,16]){configs['b8_'+n]={n,base:8};configs['b10_'+n]={n,base:10};for(let i=0;i<gates.length;i++)configs['g'+i+'_'+n]={n,gate:gates[i]};}
const methods=Object.keys(configs),target=Object.fromEntries(methods.map(k=>[k,configs[k].n]));
function groupOf(a,b){const [x,y]=[a,b].sort((a,b)=>a-b);if(x===1)return y<=3?'A':'B';if(y<=3)return 'C';if(x<=3)return 'D';return 'E';}
function pool(orders){const seen=new Set(orders.map(k)),out=[];for(let i=0;i<orders.length;i++){const [a,b,c]=orders[i];for(const [kind,t,pair] of [['12',[b,a,c],[a,b]],['13',[c,b,a],[a,c]],['23',[a,c,b],[b,c]]])if(!seen.has(k(t)))out.push({kind,t,rank:i,group:groupOf(...pair)});}return out;}
function plan(orders,base,total,cat){const head=orders.slice(0,base),p=pool(head),seen=new Set(head.map(k)),out=[],match=z=>cat==='main'?z.kind==='13':cat==='hole'?z.kind==='12'&&z.group==='B':z.kind==='23'&&z.group==='D';for(const z of [...p.filter(match),...p.filter(z=>!match(z))]){if(out.length>=total-base)break;if(!seen.has(k(z.t))){out.push(z.t);seen.add(k(z.t));}}return [...head,...out];}
function featuresFor(r,orders,a,b){
 const sc=r?.rankedScores,stats=r?.raceCard?.statsByBoat,validScore=Array.isArray(sc)&&sc.length===6&&new Set(sc.map(x=>x.boat)).size===6&&sc.every(x=>Number.isFinite(x.score));
 const ss=validScore?sc.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat):[],min=validScore?ss[5].score:0,max=validScore?ss[0].score:0;
 const rating=boat=>validScore?(sc.find(z=>z.boat===boat).score-min)/Math.max(1,max-min):null;
 const st=boat=>{const z=Array.isArray(stats)?stats.find(x=>x.boat===boat)?.averageST:null;return Number.isFinite(z)&&z>0?z:null;};
 const val=t=>validScore?.6*rating(t[0])+.27*rating(t[1])+.13*rating(t[2]):null;
 const bottom=orders.slice(8),top=orders.slice(0,8),left=a.filter(t=>!b.some(z=>k(z)===k(t))),right=b.filter(t=>!a.some(z=>k(z)===k(t)));
 const mean=(a,fn)=>{const z=a.map(fn);return z.length&&z.every(Number.isFinite)?z.reduce((s,x)=>s+x,0)/z.length:null;};
 const diff=(a,b)=>a!==null&&b!==null?a-b:null;
 return {margin12:validScore?ss[0].score-ss[1].score:null,oneRank:validScore?ss.findIndex(z=>z.boat===1)+1:null,bottomUniqueHead:bottom.filter(t=>!top.some(z=>z[0]===t[0])).length,bottomUniquePair:bottom.filter(t=>!top.some(z=>z[0]===t[0]&&z[1]===t[1])).length,bottomOne:bottom.filter(t=>t[0]===1).length,bottomAbility:mean(bottom,val),diffAbility:diff(mean(left,val),mean(right,val)),diffST:diff(mean(left,t=>st(t[0])),mean(right,t=>st(t[0]))),diffHead:diff(mean(left,t=>rating(t[0])),mean(right,t=>rating(t[0]))),sameHeadTop8:bottom.filter(t=>top.some(z=>z[0]===t[0])).length};
}
function variants(orders,m,r,cat){const v={saved:orders,base8:orders.slice(0,8)};
 for(const n of [12,14,16]){const a=plan(orders,8,n,cat),b=plan(orders,10,n,cat),x=featuresFor(r,orders,a,b);v['b8_'+n]=a;v['b10_'+n]=b;
 for(let i=0;i<gates.length;i++){const {field,op,t}=gates[i],z=x[field],choose=Number.isFinite(z)&&(op==='le'?z<=t:z>=t);v['g'+i+'_'+n]=choose?a:b;}
 }return v;}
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






 function compare(r,k,n){
  const a=report(r,'b8_'+n),b=report(r,'b10_'+n),v=report(r,k);
  const select8=r.filter(z=>sig(z.v[k])===sig(z.v['b8_'+n])&&sig(z.v['b8_'+n])!==sig(z.v['b10_'+n])&&z.status==='settled').length;
  const select10=r.filter(z=>sig(z.v[k])===sig(z.v['b10_'+n])&&sig(z.v['b8_'+n])!==sig(z.v['b10_'+n])&&z.status==='settled').length;
  return {a,b,v,select8,select10};
 }
 for(const cat of [...swapCats,'pooled']){
  const rs=all.filter(r=>cat==='pooled'||r.cat===cat),train=rs.filter(r=>r.date<'20261231'),test=rs.filter(r=>r.date==='20261231'),fresh=rs.filter(r=>r.date==='20270101'),hist=rs.filter(r=>r.date<'20270101');
  const out=[];for(const n of [12,14,16]){
   const candidates=methods.filter(k=>configs[k].gate&&configs[k].n===n).map(k=>({k,...compare(train,k,n)})).filter(z=>z.select8>=5&&z.select10>=5&&z.v.hits>=Math.max(z.a.hits,z.b.hits)&&z.v.roi>Math.max(z.a.roi,z.b.roi)&&z.v.avgPoints>=n-.05).sort((a,b)=>b.v.roi-a.v.roi||b.v.hits-a.v.hits||a.k.localeCompare(b.k));
   const chosen=candidates[0],ref='b10_'+n;
   out.push({n,candidates:candidates.length,rule:chosen?configs[chosen.k].gate:null,key:chosen?.k??null,train:compare(train,chosen?.k??ref,n),test:compare(test,chosen?.k??ref,n),fresh:compare(fresh,chosen?.k??ref,n),hist:compare(hist,chosen?.k??ref,n)});
  }
  log('BASE_SWITCH_TOTAL',{cat,out});
 }
}finally{if(made)unlinkSync(workerPath);}
