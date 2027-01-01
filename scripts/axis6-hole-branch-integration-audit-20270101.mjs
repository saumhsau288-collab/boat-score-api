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
const specs=[['swap12',10,12],['swap13',10,12],['swap23',10,12],['outerHead',10,12],['newPair',10,12],['innerOuter12',10,12],['thirdScore',10,12],['swap12',8,12],['swap13',8,12],['swap23',8,12],['outerHead',8,12],['newPair',8,12],['innerOuter12',8,12],['thirdScore',8,12],['mix12_13',10,14],['outerHead',10,14],['newPair',10,14]];
const name=(kind,b,n)=>kind+'_'+b+'_'+n;
function build(p,r){
 const base=p.morningOriginalOrders??p.orders,rank=r.rankedScores;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x.boat)).size!==6||!rank.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return null;
 const a=rank.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),ability=a.map(x=>x.boat);
 const cs=buildSuppressComparison(base,'hole'),choices={current10:p.orders,fixed12:cs.fixed12,fixed14:cs.fixed14,adaptive14:cs.adaptive14};
 for(const [kind,b,n] of specs){
  const fixed=base.slice(0,b),seen=new Set(fixed.map(k)),pairs=new Set(fixed.map(t=>t.slice(0,2).join('-'))),headSet=new Set(fixed.map(t=>t[0])),pool=[];
  for(const [i,[a,b,c]] of base.entries()){
   for(const [type,t] of [['swap12',[b,a,c]],['swap13',[c,b,a]],['swap23',[a,c,b]]])pool.push({type,t,i,rank:0,across:[a,b].includes(1)&&Math.max(a,b)>=4});
   for(const [j,d] of ability.entries())if(![a,b,c].includes(d))pool.push({type:'thirdScore',t:[a,b,d],i,rank:j});
  }
  const priority=z=>kind==='newPair'?(pairs.has(z.t.slice(0,2).join('-'))?1:0):kind==='outerHead'?(z.t[0]>=4&&!headSet.has(z.t[0])?0:z.t[0]>=4?1:2):kind==='innerOuter12'?(z.type==='swap12'&&z.across?0:z.type==='swap12'?1:2):kind==='mix12_13'?(z.type==='swap12'||z.type==='swap13'?0:1):z.type===kind?0:1;
  const eligible=pool.filter(z=>kind==='thirdScore'?z.type==='thirdScore':z.type!=='thirdScore');
  eligible.sort((a,b)=>priority(a)-priority(b)||a.i-b.i||a.rank-b.rank||k(a.t).localeCompare(k(b.t)));
  for(const z of eligible){if(fixed.length>=n)break;if(!seen.has(k(z.t))){fixed.push(z.t);seen.add(k(z.t));}}
  choices[name(kind,b,n)]=fixed.length===n?fixed:null;
 }
 const stats=r.raceCard?.statsByBoat,st=Array.isArray(stats)&&stats.length===6&&new Set(stats.map(x=>x.boat)).size===6&&stats.every(x=>Number.isFinite(x.averageST)&&x.averageST>0)?new Map(stats.map(x=>[x.boat,x.averageST])):null;
 const x={gap12:a[0].score-a[1].score,gap45:a[3].score-a[4].score,oneRank:ability.indexOf(1)+1,outerRank:ability.findIndex(b=>b>=4)+1,outerGap:Math.max(...a.filter(v=>v.boat>=4).map(v=>v.score))-Math.max(...a.filter(v=>v.boat<=3).map(v=>v.score)),oneSTGap:st?st.get(1)-Math.min(...ability.filter(b=>b!==1).map(b=>st.get(b))):null,oneHeadShare:base.filter(t=>t[0]===1).length/10,headCount:new Set(base.map(t=>t[0])).size,pairCount:new Set(base.map(t=>t.slice(0,2).join('-'))).size};
 return {choices,x};
}
const methods=['current10','fixed12','fixed14','adaptive14',...specs.map(a=>name(...a))];
const rules=[['all',()=>true],['gap12_5',x=>x.gap12<=5],['gap12_10',x=>x.gap12<=10],['gap45_5',x=>x.gap45>=5],['oneRank2',x=>x.oneRank>=2],['oneRank3',x=>x.oneRank>=3],['outerTop2',x=>x.outerRank<=2],['outerGap',x=>x.outerGap>=0],['oneSTGap02',x=>x.oneSTGap!==null&&x.oneSTGap>=.02],['oneHeadLow',x=>x.oneHeadShare<=.3],['oneHeadMid',x=>x.oneHeadShare<=.6],['head2',x=>x.headCount>=2],['pair4',x=>x.pairCount>=4],['oneRank2_outerTop2',x=>x.oneRank>=2&&x.outerRank<=2]];
function metrics(rows,method){
 const eligible=rows.filter(r=>Array.isArray(r.choices[method]));let hits=0,paid=0,tickets=0,baseHits=0,basePaid=0,gained=0,lost=0,high=0,highHits=0,high3=0,high3Hits=0,oneWins=0,oneWinsHits=0;
 for(const r of eligible){const list=r.choices[method],n=method.endsWith('10')?10:method.endsWith('12')?12:14;assert.equal(list.length,n);assert.equal(new Set(list.map(k)).size,n);const hit=list.some(t=>k(t)===k(r.actual)),base=r.choices.current10.some(t=>k(t)===k(r.actual));hits+=+hit;paid+=hit?r.payout:0;tickets+=n;baseHits+=+base;basePaid+=base?r.payout:0;gained+=+(hit&&!base);lost+=+(base&&!hit);high+=+(r.payout>=2000);highHits+=+(r.payout>=2000&&hit);high3+=+(r.payout>=3000);high3Hits+=+(r.payout>=3000&&hit);oneWins+=+(r.actual[0]===1);oneWinsHits+=+(r.actual[0]===1&&hit);}
 const n=eligible.length;return {n,hits,paid,tickets,hitRate:n?100*hits/n:null,roi:tickets?paid/tickets:null,baseHits,basePaid,baseROI:n?basePaid/n/10:null,gained,lost,high,highHits,high3,high3Hits,oneWins,oneWinsHits};
}
function group(rows){return Object.fromEntries(methods.map(m=>[m,metrics(rows,m)]));}
function split(rows){return {early:rows.filter(r=>r.date<='20261230'),late:rows.filter(r=>r.date>='20261231')};}

const testA=r=>r.x.gap12<=10,testB=r=>r.x.gap45>=5;
const cohorts=[['all',()=>true],['A',testA],['B',testB],['both',r=>testA(r)&&testB(r)],['either',r=>testA(r)||testB(r)],['Aonly',r=>testA(r)&&!testB(r)],['Bonly',r=>testB(r)&&!testA(r)],['neither',r=>!testA(r)&&!testB(r)]];
const baseMethods=['current10','fixed12','fixed14','adaptive14'];
const byCohort=rows=>Object.fromEntries(cohorts.map(([label,select])=>{const rs=rows.filter(select);return [label,Object.fromEntries(baseMethods.map(m=>[m,metrics(rs,m)]))];}));
const policies=[
 ['current10_all',()=> 'current10'],['fixed12_all',()=> 'fixed12'],['adaptive14_all',()=> 'adaptive14'],
 ['either_adaptive14',r=>testA(r)||testB(r)?'adaptive14':null],
 ['both_adaptive14',r=>testA(r)&&testB(r)?'adaptive14':null],
 ['either14_else12',r=>testA(r)||testB(r)?'adaptive14':'fixed12'],
 ['both14_else12',r=>testA(r)&&testB(r)?'adaptive14':'fixed12'],
 ['A14_else12',r=>testA(r)?'adaptive14':'fixed12'],
 ['B14_else12',r=>testB(r)?'adaptive14':'fixed12'],
 ['both14_either12',r=>testA(r)&&testB(r)?'adaptive14':testA(r)||testB(r)?'fixed12':null],
 ['both12_either14',r=>testA(r)&&testB(r)?'fixed12':testA(r)||testB(r)?'adaptive14':null],
 ['either14_else10',r=>testA(r)||testB(r)?'adaptive14':'current10']
];
function policy(rows,pick){
 let n=0,hits=0,paid=0,tickets=0,baseHits=0,basePaid=0,gained=0,lost=0,high=0,highHits=0,high3=0,high3Hits=0;const counts={};
 for(const r of rows){const method=pick(r);if(!method)continue;const list=r.choices[method];assert(Array.isArray(list));assert.equal(list.length,method.endsWith('10')?10:method.endsWith('12')?12:14);assert.equal(new Set(list.map(k)).size,list.length);
 const h=list.some(t=>k(t)===k(r.actual)),b=r.choices.current10.some(t=>k(t)===k(r.actual));n++;hits+=+h;paid+=h?r.payout:0;tickets+=list.length;baseHits+=+b;basePaid+=b?r.payout:0;gained+=+(h&&!b);lost+=+(b&&!h);high+=+(r.payout>=2000);highHits+=+(r.payout>=2000&&h);high3+=+(r.payout>=3000);high3Hits+=+(r.payout>=3000&&h);counts[method]=(counts[method]||0)+1;}
 return {n,hits,hitRate:n?100*hits/n:null,roi:tickets?paid/tickets:null,paid,tickets,baseHits,baseROI:n?basePaid/(10*n):null,gained,lost,high,highHits,high3,high3Hits,counts};
}
const byPolicy=rows=>Object.fromEntries(policies.map(([label,pick])=>[label,policy(rows,pick)]));

let made=false;
try{
 const sourceWorker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,sourceWorker+'\nexport {validSavedMorningRecord,axisNewResearchSettlement};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href);
 for(const date of ['20261228','20261229','20261230','20261231','20270101']){
  const [state,archive,snap]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)||!snap){log('HOLE_DAY',{date,status:'missing'});cache.clear();continue;}
  const index=new Map();for(const r of state.records)index.set(id(r),index.has(id(r))?null:r);
  const daily=[];let raw=0,unverified=0,excluded=0,pending=0,missingRank=0;
  for(const cat of ['hole']){const rows=snap.groups[cat]??[];raw=rows.length;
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
  log('HOLE_BRANCH_DAY',{date,policy:snap.policy,raw,unverified,excluded,pending,missingRank,cohorts:byCohort(daily),policies:byPolicy(daily)});cache.clear();
 }
 const {early,late}=split(all);
 log('HOLE_BRANCH_TOTAL',{mode:'retrospective_only',n:all.length,all:byPolicy(all),early:byPolicy(early),late:byPolicy(late),cohorts:byCohort(all),earlyCohorts:byCohort(early),lateCohorts:byCohort(late)});
}finally{if(made)unlinkSync(workerPath);}