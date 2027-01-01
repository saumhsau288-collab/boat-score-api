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
const cats=['main','hole','rough'],variants=['current10','original10','fixed12','fixed14','adaptive14'];
const counts=()=>({selected:0,pending:0,excluded:0,settled:0,adaptive8:0,adaptive10:0,variants:Object.fromEntries(variants.map(v=>[v,{tickets:0,hits:0,paid:0,gained:0,lost:0}]))});
const totals=Object.fromEntries(cats.map(c=>[c,counts()]));
function count(out,p,cmp,q){out.selected++;if(q.status==='excluded'){out.excluded++;return;}if(q.status!=='settled'){out.pending++;return;}out.settled++;out[cmp.adaptiveBase===8?'adaptive8':'adaptive10']++;
 const lists={current10:p.orders,original10:p.morningOriginalOrders??p.orders,fixed12:cmp.fixed12,fixed14:cmp.fixed14,adaptive14:cmp.adaptive14};
 const hit=ss=>ss.some(t=>k(t)===k(q.actual)),base=hit(p.orders);
 for(const v of variants){const ss=lists[v],n=v.endsWith('10')?10:v==='fixed12'?12:14;assert.equal(ss.length,n);assert.equal(new Set(ss.map(k)).size,n);
 const o=out.variants[v],h=hit(ss);o.tickets+=n;o.hits+=+h;o.paid+=h?q.payout:0;o.gained+=+(h&&!base);o.lost+=+(base&&!h);}
}
function report(c){return {...c,variants:Object.fromEntries(variants.map(v=>{const x=c.variants[v];return [v,{...x,hitRate:c.settled?100*x.hits/c.settled:null,roi:x.tickets?x.paid/x.tickets:null}];}))};}
let made=false;
try{
 const sourceWorker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(workerPath,sourceWorker+'\nexport {validSavedMorningRecord,axisNewResearchSettlement};\n',{flag:'wx'});made=true;
 const w=await import(workerPath.href);
 for(const date of ['20261228','20261229','20261230','20261231','20270101']){
  const [state,archive,snap]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)||!snap){log('SUPPRESS_DAY',{date,status:'missing'});cache.clear();continue;}
  const index=new Map();for(const r of state.records)index.set(id(r),index.has(id(r))?null:r);
  const daily=Object.fromEntries(cats.map(c=>[c,counts()]));const raw={},unverified={};
  for(const cat of cats){const rows=snap.groups[cat]??[];raw[cat]=rows.length;unverified[cat]=0;
   for(const p of rows){const r=index.get(id(p));if(!r||!w.validSavedMorningRecord(r,date)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt){unverified[cat]++;continue;}
    const cmp=buildSuppressComparison(p.morningOriginalOrders??p.orders,cat);if(!cmp){unverified[cat]++;continue;}
    let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
    if(q.status==='settled'){
     const a=archive.records?.[id(r)],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;
     try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
     if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=Date.parse(r.deadlineAt)&&Date.parse(a.capturedAt)<=now)||!Number.isFinite(q.payout))q={status:'pending',actual:null,payout:null};
    }
    count(daily[cat],p,cmp,q);count(totals[cat],p,cmp,q);
   }
  }
  log('SUPPRESS_DAY',{date,policy:snap.policy,raw,unverified,groups:Object.fromEntries(cats.map(c=>[c,report(daily[c])]))});cache.clear();
 }
 log('SUPPRESS_TOTAL',{mode:'retrospective_only',groups:Object.fromEntries(cats.map(c=>[c,report(totals[c])]))});
}finally{if(made)unlinkSync(workerPath);}
