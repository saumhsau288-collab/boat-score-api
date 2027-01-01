import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {readMixedSelection} from './axis6-mixed-selection.mjs';
import {validTen} from './axis6-batch-before-store.mjs';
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
const matches=(cat,t)=>cat==='hole'?t.includes(1)&&(t[0]!==1||t.some(b=>b>=4)):t[0]!==1&&(!t.includes(1)||t.filter(b=>b>=4).length>=2);
const combine=(a,b,n)=>[...new Map([...a.slice(0,n),...b,...a].map(x=>[k(x),x])).values()].slice(0,10);
const methods=['saved','soft','strict','keep7_strict','keep5_strict'];
const result=(rows,mode)=>{let n=0,hits=0,paid=0,gained=0,lost=0,changed=0,aligned=0,excluded=0,pending=0,high2000=0,high3000=0,hit2000=0,hit3000=0;
 for(const r of rows){
  const o=r[mode];assert(validTen(o));aligned+=o.filter(t=>matches(r.cat,t)).length;changed+=+(sig(o)!==sig(r.saved));
  if(r.status==='excluded'){excluded++;continue;}if(r.status!=='settled'){pending++;continue;}
  n++;const hit=o.some(t=>k(t)===k(r.actual)),old=r.saved.some(t=>k(t)===k(r.actual));hits+=+hit;gained+=+(hit&&!old);lost+=+(!hit&&old);paid+=hit?r.payout:0;
  high2000+=+(r.payout>=2000);high3000+=+(r.payout>=3000);hit2000+=+(hit&&r.payout>=2000);hit3000+=+(hit&&r.payout>=3000);
 }
 return {selected:rows.length,n,hits,hitRate:n?100*hits/n:null,roi:n?paid/(10*n):null,paid,gained,lost,changed,alignedTickets:aligned,totalTickets:rows.length*10,excluded,pending,high2000,high3000,hit2000,hit3000};
};
const report=(rs)=>Object.fromEntries(methods.map(m=>[m,result(rs,m)]));
const workerPath=new URL('../.axis6-v4-review-'+process.pid+'.mjs',import.meta.url);
const fitPath=new URL('./.axis6-v4-review-fit-'+process.pid+'.mjs',import.meta.url);
let wroteWorker=false,wroteFit=false;
try{
 const src=readFileSync(new URL('./axis6-fit-live.mjs',import.meta.url),'utf8');
 const needle='adaptive:list(union?attack:base)';
 assert.equal(src.split(needle).length,2,'exact current fit kernel required');
 const replacement=needle+',auditStrict:list(cat===\'hole\'?exact:(union?attack:base),fn),auditSoft:list(t=>(cat===\'hole\'?exact(t):(union?attack(t):base(t)))*(fn(t)?1.5:1))';
 writeFileSync(fitPath,src.replace(needle,replacement)+'\nexport {features,prediction,calibratedEstimate};\n',{flag:'wx'});wroteFit=true;
 writeFileSync(workerPath,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {validSavedMorningRecord,axisNewResearchSettlement,axisPairBatchRead};\n',{flag:'wx'});wroteWorker=true;
 const f=await import(fitPath.href),w=await import(workerPath.href);
 const total={hole:[],rough:[]},selection={hole:[],rough:[]},fresh={hole:[],rough:[]};
 const dates=['20261229','20261230','20261231','20270101'].filter(d=>d<=day(now));
 for(const date of dates){
  const [state,archive,snap,pairRaw,profile]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now),get('axis-pair-batch:v1:'+date),f.loadFitIndex(kv,date)]);
  if(state?.date!==date||archive?.date!==date||snap?.policy!==f.FIT_POLICY||!profile){log('V4_DAY',{date,status:'missing_or_invalid',state:state?.date===date,archive:archive?.date===date,snapshot:!!snap,profile:!!profile});continue;}
  const at=Date.parse(snap.savedAt),counts=new Map(),source=new Map();
  for(const r of state.records||[]){counts.set(id(r),(counts.get(id(r))||0)+1);source.set(id(r),r);}
  const eligible=[...source.values()].filter(r=>counts.get(id(r))===1&&w.validSavedMorningRecord(r,date)&&r.collectionPhase==='morning_08'&&Date.parse(r.capturedAt)<=at&&Date.parse(r.deadlineAt)>at+480000&&validTen(r.morningG2?.main)&&day(Date.parse(r.capturedAt))===date);
  const pair=w.axisPairBatchRead(pairRaw,state.records,date,now);
  const oldMain=new Set((pair?.rows||[]).map(id));
  const all={hole:[],rough:[]},diag={hole:{saved:0,replayed:0,mismatch:0,missing:0,mainBlockedQualified:0},rough:{saved:0,replayed:0,mismatch:0,missing:0,mainBlockedQualified:0}};
  const qualified={hole:[],rough:[]},preds=new Map();
  for(const r of eligible){
   const x=f.features(r,profile.index);if(!x)continue;const p=f.prediction(x);preds.set(id(r),{r,p});
   for(const cat of ['hole','rough']){
    const score=cat==='hole'?p.hole.score:f.calibratedEstimate(p.rough,f.CALIBRATION),threshold=f.CALIBRATION[cat+'Threshold'];
    if(score<threshold)continue;
    if(oldMain.has(id(r)))diag[cat].mainBlockedQualified++;
    qualified[cat].push({r,score});
   }
  }
  function variants(cat,r,saved,pp){
   const p=pp[cat],q=w.axisNewResearchSettlement({order:saved[0]},r,archive,date,now);
   return {cat,id:id(r),status:q.status,actual:q.actual,payout:q.payout,saved,soft:p.methods.auditSoft,strict:p.methods.auditStrict,keep7_strict:combine(saved,p.methods.auditStrict,7),keep5_strict:combine(saved,p.methods.auditStrict,5)};
  }
  const independentUsed=new Map(snap.groups.main.map(x=>[id(x),new Set([sig(x.orders)])]));
  for(const cat of ['hole','rough']){
   const rows=snap.groups[cat];diag[cat].saved=rows.length;
   let aligned=0;for(const old of rows){
    aligned+=old.orders.filter(t=>matches(cat,t)).length;
    const p=preds.get(id(old));
    if(!p||p.r.capturedAt!==old.capturedAt||p.r.deadlineAt!==old.deadlineAt){diag[cat].missing++;continue;}
    const baseline=p.p[cat].methods[cat==='hole'?'exact':'adaptive'];
    if(JSON.stringify(baseline)!==JSON.stringify(old.orders)){diag[cat].mismatch++;continue;}
    all[cat].push(variants(cat,p.r,old.orders,p.p));diag[cat].replayed++;
   }
   diag[cat].savedAlignedTickets=aligned;diag[cat].savedTotalTickets=rows.length*10;
   (date==='20270101'?fresh:total)[cat].push(...all[cat]);
   // Independent selection comparison only when prior profile coverage, saved baseline and cohort reproduce.
   const rid=r=>date+':'+String(r.venue).padStart(2,'0')+':'+r.race;
   const sorted=qualified[cat].sort((a,b)=>b.score-a.score||(rid(a.r)<rid(b.r)?-1:rid(a.r)>rid(b.r)?1:0));
   const baselineOrders=r=>preds.get(id(r)).p[cat].methods[cat==='hole'?'exact':'adaptive'];
   const oldHole=new Map(snap.groups.hole.map(x=>[id(x),sig(x.orders)]));
   const oldPool=sorted.filter(x=>!oldMain.has(id(x.r))&&(cat!=='rough'||oldHole.get(id(x.r))!==sig(baselineOrders(x.r))));
   const independentPool=sorted.filter(({r})=>!independentUsed.get(id(r))?.has(sig(baselineOrders(r)))).slice(0,20);
   for(const {r} of independentPool){const z=independentUsed.get(id(r))||new Set();z.add(sig(baselineOrders(r)));independentUsed.set(id(r),z);}
   const actualIds=rows.map(id),replayIds=oldPool.slice(0,20).map(x=>id(x.r));
   const baselineSelectionExact=!!pair&&JSON.stringify(actualIds)===JSON.stringify(replayIds)&&diag[cat].replayed===rows.length&&profile.accepted===snap.fitSelection.profileRaces;
   if(baselineSelectionExact){
    const independent=independentPool.map(({r})=>{const p=preds.get(id(r)).p;return variants(cat,r,p[cat].methods[cat==='hole'?'exact':'adaptive'],p);});
    if(date<'20270101')selection[cat].push(...independent);
    diag[cat].independent={...report(independent),added:independent.filter(x=>!actualIds.includes(x.id)).length,removed:actualIds.filter(x=>!independent.some(y=>y.id===x)).length};
   }
   diag[cat].baselineSelectionExact=baselineSelectionExact;diag[cat].qualifiedIncludingMain=sorted.length;diag[cat].qualifiedExcludingMain=oldPool.length;
  }
  log('V4_DAY',{date,status:'checked',savedAt:snap.savedAt,profileRaces:profile.accepted,savedProfileRaces:snap.fitSelection.profileRaces,eligible:eligible.length,pairVerified:!!pair,diag,metrics:Object.fromEntries(['hole','rough'].map(cat=>[cat,report(all[cat])]))});
  cache.clear();
 }
 log('V4_TOTAL',Object.fromEntries(['hole','rough'].map(cat=>[cat,report(total[cat])])));
 log('V4_FRESH_TOTAL',Object.fromEntries(['hole','rough'].map(cat=>[cat,report(fresh[cat])])));
 log('V4_INDEPENDENT_TOTAL',Object.fromEntries(['hole','rough'].map(cat=>[cat,report(selection[cat])])));
}finally{if(wroteFit)unlinkSync(fitPath);if(wroteWorker)unlinkSync(workerPath);}
