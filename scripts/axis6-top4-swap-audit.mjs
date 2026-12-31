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
function variants(o){
 const first=o.slice(0,4),swap12=first.map(([a,b,c])=>[b,a,c]),swap13=first.map(([a,b,c])=>[c,b,a]),all=[...first,...swap12,...swap13];
 const swap23=first.map(([a,b,c])=>[a,c,b]);
 const fill=(n,extra)=>unique([...o.slice(0,n),...extra,...o]).slice(0,10);
 const result={original10:o,original8:o.slice(0,8),top4:first,swap12only:unique(swap12),swap13only:unique(swap13),new8:unique(all.slice(0,8)),new10:unique(all.slice(0,10)),new12:unique(all),
 keep6swap12:fill(6,swap12),keep6swap13:fill(6,swap13),keep6swap23:fill(6,swap23),
 keep6mixed:fill(6,[...swap12.slice(0,2),...swap13.slice(0,2)]),
 keep8swap12:fill(8,swap12.slice(0,2)),keep8swap13:fill(8,swap13.slice(0,2)),keep8swap23:fill(8,swap23.slice(0,2)),
 keep4swap12:fill(4,o.slice(0,6).map(([a,b,c])=>[b,a,c])),
 keep6raw12:unique([...o.slice(0,6),...swap12])};
 for(let n=5;n<=9;n++){
  const m=10-n,source=o.slice(0,m);
  for(const [id,transform] of Object.entries({s12:([a,b,c])=>[b,a,c],s13:([a,b,c])=>[c,b,a],s23:([a,b,c])=>[a,c,b]}))result['grid'+n+id]=fill(n,source.map(transform));
  const k=Math.ceil(m/2);result['grid'+n+'mix']=fill(n,[...o.slice(0,k).map(([a,b,c])=>[b,a,c]),...o.slice(0,m-k).map(([a,b,c])=>[c,b,a])]);
 }
 for(let r=0;r<10;r++){
  const [a,b,c]=o[r];for(const [id,t] of Object.entries({s12:[b,a,c],s13:[c,b,a],s23:[a,c,b]}))result['rank'+(r+1)+id]=fill(9,[t]);
 }
 return result;
}
assert.deepEqual(variants([[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]]).new12.map(key),['2-1-3','2-1-4','4-5-1','3-1-4','1-2-3','1-2-4','5-4-1','1-3-4','3-1-2','4-1-2','1-5-4','4-1-3']);
function summarize(rows){
 const valid=rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0);
 const out={selected:rows.length,settled:valid.length,excluded:rows.filter(p=>p.status==='excluded').length,unusable:rows.length-valid.length-rows.filter(p=>p.status==='excluded').length,methods:{}};
 const compiled=valid.map(p=>({p,v:variants(p.orders),actual:key(p.actual),oldKeys:new Set(p.orders.map(key))}));
 const fixture=[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]];
 for(const name of Object.keys(variants(fixture)).filter(n=>n==='original10'||n.startsWith('rank')||['grid8s12','grid5s23','grid5mix'].includes(n))){
  let hits=0,tickets=0,paid=0,gained=0,lost=0,changedRaces=0,replacedTickets=0;
  for(const {p,v:map,actual,oldKeys} of compiled){const v=map[name],hit=v.some(t=>key(t)===actual),old=oldKeys.has(actual);if(name.startsWith('rank')||name.startsWith('grid')||(name.startsWith('keep')&&name!=='keep6raw12'))assert(validTen(v));const added=v.filter(t=>!oldKeys.has(key(t))).length;if(added)changedRaces++;replacedTickets+=added;tickets+=v.length;if(hit){hits++;paid+=p.payout;}if(hit&&!old)gained++;if(!hit&&old)lost++;}
  out.methods[name]={hits,tickets,paid,hitRate:valid.length?100*hits/valid.length:null,roi:tickets?paid/tickets:null,gained,lost,changedRaces,replacedTickets};
 }
 return out;
}
const file=new URL('../.axis-swap-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi};\n',{flag:'wx'});
try{
 const w=await import(file),api=w.axisNextMorningApi(),all={};
 const env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
 for(let d=24;d<=31;d++){
  const date='202612'+d;if(date>today)break;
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
  if(d>=29){const x=await readIchigekiSnapshot(kv,date,now);if(x)groups.ichigeki=x.rows.map(p=>settle(p,idx.get(p.venue+':'+p.race)));}
  log('SWAP_STATUS',{date,records:records.length,groups:Object.keys(groups),allValid:whole.length});
  for(const [cat,rows] of Object.entries(groups)){(all[cat]??=[]).push(...rows);log('SWAP_DAY',{date,cat,...summarize(rows)});}
  cache.clear();
 }
 for(const [cat,rows] of Object.entries(all))log('SWAP_TOTAL',{cat,...summarize(rows)});
}finally{unlinkSync(file);}
