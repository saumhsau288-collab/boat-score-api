import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {readMixedSelection,buildSuppressComparison} from './axis6-mixed-selection.mjs';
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


const workerPath=new URL('../.axis6-suppress-audit-'+process.pid+'.mjs',import.meta.url);

const all=[];
const permutations=bs=>bs.flatMap(a=>bs.filter(b=>b!==a).flatMap(b=>bs.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const sortKey=(a,b)=>k(a).localeCompare(k(b));
function build(p,r){
 const base=p.morningOriginalOrders??p.orders,rank=r.rankedScores;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x.boat)).size!==6||!rank.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return null;
 const a=rank.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),score=new Map(a.map(x=>[x.boat,x.score])),ability=a.map(x=>x.boat);
 const role=Array.from({length:3},(_,i)=>new Map(ability.map(b=>[b,base.reduce((s,t,j)=>s+(t[i]===b?10-j:0),0)])));
 const total=b=>role.reduce((s,m)=>s+m.get(b),0);
 const byRole=ability.slice().sort((x,y)=>total(y)-total(x)||score.get(y)-score.get(x)||x-y);
 const stats=r.raceCard?.statsByBoat;
 const st=Array.isArray(stats)&&stats.length===6&&new Set(stats.map(x=>x.boat)).size===6&&stats.every(x=>Number.isFinite(x.averageST)&&x.averageST>0)?new Map(stats.map(x=>[x.boat,x.averageST])):null;
 const byST=st?ability.slice().sort((x,y)=>st.get(x)-st.get(y)||score.get(y)-score.get(x)||x-y):null;
 const byCombined=byST?ability.slice().sort((x,y)=>(2*ability.indexOf(x)+byST.indexOf(x))-(2*ability.indexOf(y)+byST.indexOf(y))||x-y):null;
 const cs=buildSuppressComparison(base,'rough');
 const choices={current10:p.orders,adaptive14:cs.adaptive14};
 const unique=(list,n,initial=[])=>{const out=initial.slice(),seen=new Set(out.map(k));for(const t of list){if(out.length>=n)break;if(!seen.has(k(t))){seen.add(k(t));out.push(t);}}return out.length===n?out:null;};
 const swapPool=base.flatMap(([a,b,c],i)=>[[0,[a,c,b],i],[1,[b,a,c],i],[2,[c,b,a],i]]).sort((x,y)=>x[0]-y[0]||x[2]-y[2]).map(x=>x[1]);
 choices.tail2312=unique(swapPool,12,base);
 for(const [name,ranked] of [['ability',ability],['role',byRole],['stAbility',byCombined]]){
  if(!ranked)continue;
  const pool=permutations(ranked.slice(0,4));
  const merit=t=>[3,2,1].reduce((s,w,i)=>s+w*(6-ranked.indexOf(t[i])),0);
  const position=t=>t.reduce((s,b,i)=>s+role[i].get(b),0);
  const poolRank=pool.slice().sort((x,y)=>merit(y)-merit(x)||position(y)-position(x)||sortKey(x,y));
  const poolRole=pool.slice().sort((x,y)=>position(y)-position(x)||merit(y)-merit(x)||sortKey(x,y));
  choices[name+'Reverse10']=unique(poolRank,10);
  choices[name+'Role10']=unique(poolRole,10);
  choices[name+'Mix12']=unique(poolRole,12,base.slice(0,8));
  choices[name+'Add12']=unique(poolRole,12,base);
  choices[name+'Reverse12']=unique(poolRole,12);
 }
 const x={gap12:a[0].score-a[1].score,gap45:a[3].score-a[4].score,oneRank:ability.indexOf(1)+1,outerRank:ability.findIndex(b=>b>=4)+1,outerGap:Math.max(...a.filter(v=>v.boat>=4).map(v=>v.score))-Math.max(...a.filter(v=>v.boat<=3).map(v=>v.score)),oneSTGap:st?st.get(1)-Math.min(...ability.filter(b=>b!==1).map(b=>st.get(b))):null,fit:Number.isFinite(p.score)?p.score:null};
 return {choices,x,top4:ability.slice(0,4),role4:byRole.slice(0,4),st4:byCombined?.slice(0,4)};
}
const methods=['current10','adaptive14','tail2312',...['ability','role','stAbility'].flatMap(n=>['Reverse10','Role10','Mix12','Add12','Reverse12'].map(s=>n+s))];
const rules=[['all',()=>true],['gap12_5',x=>x.gap12<=5],['gap12_10',x=>x.gap12<=10],['gap45_5',x=>x.gap45>=5],['gap45_10',x=>x.gap45>=10],['oneRank2',x=>x.oneRank>=2],['oneRank3',x=>x.oneRank>=3],['outerTop2',x=>x.outerRank<=2],['outerGap',x=>x.outerGap>=0],['oneSTGap02',x=>x.oneSTGap!==null&&x.oneSTGap>=.02],['oneRank2_outerTop2',x=>x.oneRank>=2&&x.outerRank<=2],['fit50',x=>x.fit!==null&&x.fit>=.5],['fit60',x=>x.fit!==null&&x.fit>=.6]];
function metrics(rows,method){
 const eligible=rows.filter(r=>Array.isArray(r.choices[method]));let hits=0,paid=0,tickets=0,baseHits=0,basePaid=0,gained=0,lost=0,high=0,highHits=0;
 for(const r of eligible){const list=r.choices[method],n=method.endsWith('10')?10:method.endsWith('12')?12:14;assert.equal(list.length,n);assert.equal(new Set(list.map(k)).size,n);const hit=list.some(t=>k(t)===k(r.actual)),base=r.choices.current10.some(t=>k(t)===k(r.actual));hits+=+hit;paid+=hit?r.payout:0;tickets+=n;baseHits+=+base;basePaid+=base?r.payout:0;gained+=+(hit&&!base);lost+=+(base&&!hit);high+=+(r.payout>=2000);highHits+=+(r.payout>=2000&&hit);}
 const n=eligible.length;return {n,hits,paid,tickets,hitRate:n?100*hits/n:null,roi:tickets?paid/tickets:null,baseHits,basePaid,baseROI:n?basePaid/n/10:null,gained,lost,high,highHits};
}
function group(rows){return Object.fromEntries(methods.map(m=>[m,metrics(rows,m)]));}
function split(rows){return {early:rows.filter(r=>r.date<='20261230'),late:rows.filter(r=>r.date>='20261231')};}

const checkA=r=>r.x.gap45>=5,checkB=r=>r.x.gap12<=5;
const configs=[
 {name:'baseline',pick:()=> 'current10'},
 {name:'tail2312_all',pick:()=> 'tail2312'},
 {name:'A_priority_selected',pick:r=>checkA(r)?'roleRole10':checkB(r)?'abilityMix12':null},
 {name:'B_priority_selected',pick:r=>checkB(r)?'abilityMix12':checkA(r)?'roleRole10':null},
 {name:'A_priority_keep10',pick:r=>checkA(r)?'roleRole10':checkB(r)?'abilityMix12':'current10'},
 {name:'B_priority_keep10',pick:r=>checkB(r)?'abilityMix12':checkA(r)?'roleRole10':'current10'},
 {name:'A_priority_tail',pick:r=>checkA(r)?'roleRole10':checkB(r)?'abilityMix12':'tail2312'},
 {name:'B_priority_tail',pick:r=>checkB(r)?'abilityMix12':checkA(r)?'roleRole10':'tail2312'},
 {name:'both_A',pick:r=>checkA(r)&&checkB(r)?'roleRole10':null},
 {name:'both_B',pick:r=>checkA(r)&&checkB(r)?'abilityMix12':null}
];
function aggregatePolicy(rows,cfg){
 const m={available:rows.length,n:0,hits:0,payout:0,tickets:0,baseHits:0,basePayout:0,gained:0,lost:0,high:0,highHits:0,counts:{}};
 for(const r of rows){const method=cfg.pick(r);if(!method)continue;const list=r.choices[method];assert(Array.isArray(list));assert.equal(new Set(list.map(k)).size,list.length);assert.equal(list.length,method.endsWith('10')?10:12);
 const hit=list.some(t=>k(t)===k(r.actual)),base=r.choices.current10.some(t=>k(t)===k(r.actual));m.n++;m.hits+=+hit;m.payout+=hit?r.payout:0;m.tickets+=list.length;m.baseHits+=+base;m.basePayout+=base?r.payout:0;m.gained+=+(hit&&!base);m.lost+=+(base&&!hit);m.high+=+(r.payout>=2000);m.highHits+=+(r.payout>=2000&&hit);m.counts[method]=(m.counts[method]||0)+1;
 }
 return {...m,hitRate:m.n?100*m.hits/m.n:null,roi:m.tickets?m.payout/m.tickets:null,baseHitRate:m.n?100*m.baseHits/m.n:null,baseROI:m.n?m.basePayout/(10*m.n):null,net:m.payout-100*m.tickets,baseNet:m.basePayout-1000*m.n};
}
const comparePolicies=rows=>Object.fromEntries(configs.map(c=>[c.name,aggregatePolicy(rows,c)]));
function conditionGroups(rows){const parts={Aonly:rows.filter(r=>checkA(r)&&!checkB(r)),Bonly:rows.filter(r=>checkB(r)&&!checkA(r)),both:rows.filter(r=>checkA(r)&&checkB(r)),neither:rows.filter(r=>!checkA(r)&&!checkB(r))};return Object.fromEntries(Object.entries(parts).map(([k,rs])=>[k,{n:rs.length,methods:Object.fromEntries(['current10','tail2312','roleRole10','abilityMix12'].map(m=>[m,metrics(rs,m)]))}]));}

let made=false;
try{
 const sourceWorker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,sourceWorker+'\nexport {validSavedMorningRecord,axisNewResearchSettlement};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href);
 for(const date of ['20261228','20261229','20261230','20261231','20270101']){
  const [state,archive,snap]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)||!snap){log('ROUGH_DAY',{date,status:'missing'});cache.clear();continue;}
  const index=new Map();for(const r of state.records)index.set(id(r),index.has(id(r))?null:r);
  const daily=[];let raw=0,unverified=0,excluded=0,pending=0,missingRank=0;
  for(const cat of ['rough']){const rows=snap.groups[cat]??[];raw=rows.length;
   for(const p of rows){const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt){unverified++;continue;}
    const cmp=buildSuppressComparison(p.morningOriginalOrders??p.orders,cat);if(!cmp){unverified++;continue;}
    let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
    if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now)||!Number.isFinite(q.payout))q={status:'pending',actual:null,payout:null};
    }
    if(q.status==='excluded'){excluded++;continue;}if(q.status!=='settled'){pending++;continue;}
    const m=build(p,r);if(!m){missingRank++;continue;}
    const item={date,...m,actual:q.actual,payout:q.payout};daily.push(item);all.push(item);
   }
  }
  log('BRANCH_DAY',{date,policy:snap.policy,raw,unverified,excluded,pending,missingRank,conditions:conditionGroups(daily),policies:comparePolicies(daily)});cache.clear();
 }
 const {early,late}=split(all);
 log('BRANCH_TOTAL',{mode:'retrospective_only',n:all.length,all:comparePolicies(all),early:comparePolicies(early),late:comparePolicies(late),conditions:conditionGroups(all),earlyConditions:conditionGroups(early),lateConditions:conditionGroups(late)});
}finally{if(made)unlinkSync(workerPath);}