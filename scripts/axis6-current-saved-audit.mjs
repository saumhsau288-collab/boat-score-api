import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {validTen,batchBeforeTargets,batchBeforeId,readBatchBeforeDay,batchBeforeComparison} from './axis6-batch-before-store.mjs';
import {readIchigekiSnapshot} from './axis6-ichigeki-store.mjs';
const now=Date.now(),today=new Date(now+32400000).toISOString().slice(0,10).replaceAll('-','');
const {TOKEN,ACCOUNT,KV}=process.env;
assert(TOKEN);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const cache=new Map();
const kv={async get(key){
 if(cache.has(key))return cache.get(key);
 for(let i=0;i<3;i++){
  const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(r.ok||r.status===404){const v=r.ok?await r.text():null;cache.set(key,v);return v;}
  await r.body?.cancel();
  if(i===2||r.status!==429&&r.status<500)throw Error('KV read HTTP '+r.status);
  await new Promise(resolve=>setTimeout(resolve,1000*(i+1)));
 }
}};
const get=async key=>JSON.parse(await kv.get(key)||'null');
const log=(type,data)=>console.log(type+' '+JSON.stringify(data));
const metric=rows=>{
 const done=rows.filter(p=>p.status==='settled'),hit=done.filter(p=>p.matched===true),paid=hit.reduce((n,p)=>n+p.payout,0);
 return {selected:rows.length,settled:done.length,hits:hit.length,excluded:rows.filter(p=>p.status==='excluded').length,pending:rows.filter(p=>p.status!=='settled'&&p.status!=='excluded').length,paid,stake:done.length*1000,hitRate:done.length?100*hit.length/done.length:null,roi:done.length?paid/(10*done.length):null};
};
assert.equal(metric([{status:'settled',matched:true,payout:1500},{status:'settled',matched:false,payout:1000},{status:'excluded'}]).roi,75);
assert.equal(metric([]).hitRate,null);
const file=new URL('../.axis-current-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord};\n',{flag:'wx'});
try{
 const w=await import(file),all={};
 const settle=(p,row,archive,date)=>{assert(validTen(p.orders));const q=w.axisNewResearchSettlement({order:p.orders[0]},row,archive,date,now);return {...p,status:q.status,actual:q.actual,payout:q.payout,matched:q.status==='settled'?p.orders.some(t=>String(t)===String(q.actual)):null};};
 for(let d=24;d<=29;d++){
  const date='202612'+d;if(date>today)break;
  const [state,archive,pairRaw,trialRaw,mixedRaw]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:','axis6-mixed-selection:shadow:v1:'].map(p=>get(p+date)));
  const records=state?.date===date&&Array.isArray(state.records)?state.records:null;
  const info={date,records:records?.length??0,archive:!!archive,pairPolicy:pairRaw?.ticketPolicy??null,groupPolicy:trialRaw?.ticketPolicy??null,mixedPolicy:mixedRaw?.policy??null};
  const groups={};let mixed=null;
  if(records&&date<'20261228'){
   const pair=pairRaw&&w.axisPairBatchRead(pairRaw,records,date,now);
   const morning=pair&&w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
   const saved=trialRaw&&pair&&w.axisFocusRead(trialRaw,date,morning,pair,records,now);
   info.mainStatus=pair?'verified':pairRaw?'invalid':'missing';info.groupStatus=saved?'verified':trialRaw?'invalid':'missing';
   const index=new Map();for(const r of records){const k=r.venue+':'+r.race;index.set(k,index.has(k)?null:r);}
   for(const [cat,list] of Object.entries({main:pair?.rows,hole:saved?.groups.single,rough:saved?.groups.combined})){
    if(!list)continue;
    groups[cat]=list.map(p=>settle(cat==='main'?p:{...p,...p.forecast},index.get(p.venue+':'+p.race),archive,date));
   }
  }else if(records){
   mixed=await w.axisMixedResultView({AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:kv},date,archive,now,false,records);
   info.mixedStatus=mixed?'verified':mixedRaw?'invalid':'missing';
   if(mixed){const fit=mixed.policy==='axis6_fit_threshold_v4';
    groups.main=mixed.groups.main;
    if(fit){groups.v4hole=mixed.groups.hole;groups.v4rough=mixed.groups.rough;if(mixed.comparisonGroups)Object.assign(groups,mixed.comparisonGroups);}
    else{groups.hole=mixed.groups.hole;groups.rough=mixed.groups.rough;}
    info.collectionComplete=mixed.collectionComplete;info.collected=mixed.collected;info.expected=mixed.expected;
   }
  }
  const ichigeki=date>='20261229'?await readIchigekiSnapshot(kv,date,now):null;
  if(date>='20261229'){info.ichigekiStatus=ichigeki?'verified':'missing_or_invalid';if(ichigeki)groups.ichigeki=ichigeki.rows.map(p=>settle(p,p,archive,date));}
  log('AXIS_CURRENT_STATUS',info);
  const targets=batchBeforeTargets(mixed,ichigeki,date),entries=targets.length?await readBatchBeforeDay(kv,date,targets,now):{};
  const targetIndex=new Map(targets.map(p=>[batchBeforeId(p),p]));
  for(const [category,rows] of Object.entries(groups)){
   const key=(date<'20261228'?'legacy:'+String(pairRaw?.ticketPolicy):'mixed:'+String(mixed?.policy))+':'+category;
   (all[key]??=[]).push(...rows);
   log('AXIS_CURRENT_DAY',{date,category,...metric(rows),additional:metric(rows.filter(p=>p.source==='additional'))});
   if(date>='20261229'){
    const eligible=rows.filter(p=>targetIndex.has(category+':'+p.venue+':'+p.race));
    const withBefore=eligible.map(p=>({...p,before:entries[category+':'+p.venue+':'+p.race]??null}));
    log('AXIS_CURRENT_BEFORE',{date,category,eligible:eligible.length,...batchBeforeComparison(withBefore)});
   }
  }
  for(const cat of ['hole','rough']){
   if(!groups[cat]||!groups['v4'+cat])continue;
   const ids=new Set(groups[cat].map(p=>p.venue+':'+p.race)),same=groups['v4'+cat].filter(p=>ids.has(p.venue+':'+p.race)),ids2=new Set(same.map(p=>p.venue+':'+p.race));
   log('AXIS_CURRENT_V4_PAIR',{date,category:cat,old:metric(groups[cat].filter(p=>ids2.has(p.venue+':'+p.race))),v4:metric(same)});
  }
  cache.clear();
 }
 for(const [cohort,rows] of Object.entries(all))log('AXIS_CURRENT_TOTAL',{cohort,...metric(rows)});
}finally{unlinkSync(file);}
