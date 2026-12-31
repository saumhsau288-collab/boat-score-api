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

import {normalizeNextMorningRows} from './axis6-next-morning-live.mjs';
const triple=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const key=t=>t.join('-');
const unique=a=>[...new Map(a.map(t=>[key(t),t])).values()];
const transforms=['12','13','23'];
const specs=Array.from({length:10},(_,i)=>transforms.map(t=>({r:i,s:t,id:(i+1)+'s'+t}))).flat();
const candidates=[{id:'original10',keep:10,ids:[]}];
const find=id=>specs.findIndex(s=>s.id===id);
for(const keep of [6,7,8]){const m=10-keep;for(let start=1;start<=11-m;start++)for(const x of transforms)for(const y of transforms){
 const ids=Array.from({length:m},(_,i)=>find((start+i)+'s'+(i%2?y:x)));
 candidates.push({id:keep+':'+ids.map(i=>specs[i].id).join('+'),keep,ids});
}}
assert.equal(candidates.length,217);
function swapped(o){return specs.map(({r,s})=>{const [a,b,c]=o[r];return key(s==='12'?[b,a,c]:s==='13'?[c,b,a]:[a,c,b]);});}
function picks(o,ids,keep){const k=o.map(key),q=swapped(o);return [...new Set([...k.slice(0,keep),...ids.map(i=>q[i]),...k])].slice(0,10);}
const fixture=[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]];
for(const {ids,keep} of candidates)assert.equal(picks(fixture,ids,keep).length,10);
function prepare(rows){return rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0).map(p=>{
 const k=p.orders.map(key),q=swapped(p.orders),actual=key(p.actual),hit={};
 for(const c of candidates){const v=[...new Set([...k.slice(0,c.keep),...c.ids.map(i=>q[i]),...k])].slice(0,10);assert.equal(v.length,10);hit[c.id]=v.includes(actual);}
 return {...p,hit,first:p.orders[0][0]===1?'first1':'other',spread:new Set(p.orders.slice(0,4).map(t=>t[0])).size===1?'concentrated':'mixed'};
});}
function evaluate(rows,choose){let hits=0,paid=0,gained=0,lost=0,usage={};for(const p of rows){const id=choose(p),h=p.hit[id],old=p.hit.original10;assert.equal(typeof h,'boolean');usage[id]=(usage[id]||0)+1;if(h){hits++;paid+=p.payout;}if(h&&!old)gained++;if(!h&&old)lost++;}return {n:rows.length,hits,paid,hitRate:rows.length?100*hits/rows.length:null,roi:rows.length?paid/(10*rows.length):null,gained,lost,usage};}
const fixed=id=>()=>id;
function pick(rows,base='original10',minN=12){const old=evaluate(rows,fixed(base));if(rows.length<minN)return base;
 const best=candidates.map(c=>({id:c.id,...evaluate(rows,fixed(c.id))})).filter(x=>x.hits>=old.hits+2&&x.paid>=old.paid).sort((a,b)=>b.hits-a.hits||b.paid-a.paid||a.id.localeCompare(b.id))[0];return best?.id||base;}
const features={first:p=>p.first,spread:p=>p.spread,both:p=>p.first+'|'+p.spread};
function fit(rows){const base=pick(rows),out={fixed:{base,overrides:{}}};for(const [name,field] of Object.entries(features)){const overrides={};for(const value of new Set(rows.map(field))){const group=rows.filter(p=>field(p)===value),id=pick(group,base);if(id!==base)overrides[value]=id;}out[name]={base,overrides};}return out;}
function choosePolicy(name,rule){return p=>rule.overrides[features[name]?.(p)]||rule.base;}
const file=new URL('../.axis-swap-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi};\n',{flag:'wx'});
try{
 const w=await import(file),api=w.axisNextMorningApi(),all={};
 const env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
 for(const date of [...Array.from({length:14},(_,i)=>'202612'+(18+i)),'20270101']){
  if(date>today)break;
  const [state,archive,pairRaw,trialRaw]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:'].map(p=>get(p+date)));
  if(state?.date!==date||!Array.isArray(state.records)||archive?.date!==date){log('SWAP_STATUS',{date,status:'missing_archive'});continue;}
  const records=state.records,idx=new Map();
  for(const r of records){const k=r.venue+':'+r.race;idx.set(k,idx.has(k)?null:r);}
  const groups={};
  const settle=(p,row)=>{if(!validTen(p?.orders)||!row)return {...p,status:'invalid'};const q=w.axisNewResearchSettlement({order:p.orders[0]},row,archive,date,now);return {...p,status:q.status,actual:q.actual,payout:q.payout};};
  if(date<'20261228'){
   const pair=pairRaw&&w.axisPairBatchRead(pairRaw,records,date,now);
   const morning=pair&&w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
   const trial=trialRaw&&pair&&w.axisFocusRead(trialRaw,date,morning,pair,records,now);
   for(const [cat,lst] of Object.entries({main:pair?.rows,hole:trial?.groups.single,rough:trial?.groups.combined}))if(Array.isArray(lst))groups[cat]=lst.map(p=>settle(cat==='main'?p:{...p,...p.forecast},idx.get(p.venue+':'+p.race)));
  }else{
   const m=await w.axisMixedResultView(env,date,archive,now,false,records);
   if(m)for(const cat of ['main','hole','rough'])if(Array.isArray(m.groups?.[cat]))groups[cat]=m.groups[cat];
  }
  // All-race baseline: verified stored morning main orders, with no selection filter.
  const whole=[];
  for(const r of idx.values()){
   if(!r||!w.validSavedMorningRecord(r,date))continue;
   const cutoff=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00');
   const at=Math.min(cutoff,Date.parse(r.deadlineAt)-120001,now);
   const rows=normalizeNextMorningRows({records:[r]},date,new Set(),at,null,now,api,false);
   if(rows.length===1)whole.push(settle({orders:rows[0].main,venue:r.venue,race:r.race},r));
  }
  groups.all=whole;
  if(date>='20261229'){const x=await readIchigekiSnapshot(kv,date,now);if(x)groups.ichigeki=x.rows.map(p=>settle(p,idx.get(p.venue+':'+p.race)));}
  log('SWAP_STATUS',{date,records:records.length,groups:Object.keys(groups),allValid:whole.length});
  for(const [cat,rows] of Object.entries(groups)){(all[cat]??=[]).push(...rows.map(p=>({...p,auditDay:date})));}
  cache.clear();
 }
 for(const [cat,raw] of Object.entries(all)){
  const rows=prepare(raw),oldPeriod=rows.filter(p=>p.auditDay<'20261224'),train=rows.filter(p=>p.auditDay>='20261224'&&p.auditDay<'20261229'),test=rows.filter(p=>p.auditDay>='20261229'&&p.auditDay<'20270101'),fresh=rows.filter(p=>p.auditDay==='20270101');
  const rules=fit(train),periods={};
  for(const [name,rs] of Object.entries({oldPeriod,train,test,fresh})){periods[name]={original10:evaluate(rs,fixed('original10'))};for(const [id,rule] of Object.entries(rules))periods[name][id]=evaluate(rs,choosePolicy(id,rule));}
  log('SWITCH_TOTAL',{cat,rules,periods});
 }
}finally{unlinkSync(file);}
