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
const specs=Array.from({length:10},(_,i)=>['12','13','23'].map(s=>({r:i,s,id:(i+1)+'s'+s}))).flat();
const combos=[];for(let i=0;i<specs.length;i++)for(let j=i+1;j<specs.length;j++)combos.push({i,j,id:specs[i].id+'+'+specs[j].id});
assert.equal(combos.length,435);
function swapped(o){return specs.map(({r,s})=>{const [a,b,c]=o[r];return key(s==='12'?[b,a,c]:s==='13'?[c,b,a]:[a,c,b]);});}
function picks(o,i,j){const k=o.map(key),q=swapped(o);return [...new Set([...k.slice(0,8),q[i],q[j],...k])].slice(0,10);}
const fixture=[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]];
assert.deepEqual(picks(fixture,0,3),['2-1-3','2-1-4','4-5-1','3-1-4','3-1-2','4-2-5','4-1-5','4-1-2','1-2-3','1-2-4']);
for(const {i,j} of combos)assert.equal(picks(fixture,i,j).length,10);
function summarize(rows){
 const valid=rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0);
 const n=valid.length,methods={};
 for(const id of ['original10',...combos.map(c=>c.id)])methods[id]={hits:0,paid:0,gained:0,lost:0,changedRaces:0,replacedTickets:0};
 const update=(m,hit,old,paid,added)=>{if(hit){m.hits++;m.paid+=paid;}if(hit&&!old)m.gained++;if(!hit&&old)m.lost++;if(added)m.changedRaces++;m.replacedTickets+=added;};
 for(const p of valid){
  const k=p.orders.map(key),q=swapped(p.orders),actual=key(p.actual),old=k.includes(actual),base=k.slice(0,8),baseHit=base.includes(actual);
  update(methods.original10,old,old,p.payout,0);
  for(const {i,j,id} of combos){
   const extra=[];for(const t of [q[i],q[j],k[8],k[9]]){if(!base.includes(t)&&!extra.includes(t))extra.push(t);if(extra.length===2)break;}
   assert.equal(extra.length,2);
   update(methods[id],baseHit||extra.includes(actual),old,p.payout,extra.filter(t=>!k.includes(t)).length);
  }
 }
 for(const m of Object.values(methods)){m.tickets=n*10;m.hitRate=n?100*m.hits/n:null;m.roi=n?m.paid/(10*n):null;assert.equal(m.hits,methods.original10.hits+m.gained-m.lost);}
 return {selected:rows.length,settled:n,excluded:rows.filter(p=>p.status==='excluded').length,unusable:rows.length-n-rows.filter(p=>p.status==='excluded').length,methods};
}
function top(s,metric){return Object.entries(s.methods).filter(([k])=>k!=='original10').sort((a,b)=>metric==='hit'?(b[1].hits-a[1].hits||b[1].paid-a[1].paid||a[0].localeCompare(b[0])):(b[1].paid-a[1].paid||b[1].hits-a[1].hits||a[0].localeCompare(b[0]))).slice(0,5).map(([k])=>k);}
const file=new URL('../.axis-swap-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi};\n',{flag:'wx'});
try{
 const w=await import(file),api=w.axisNextMorningApi(),all={};
 const env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
 for(const date of [...Array.from({length:8},(_,i)=>'202612'+(24+i)),'20270101']){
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
 for(const [cat,rows] of Object.entries(all)){
  const early=summarize(rows.filter(p=>p.auditDay<'20261229')),late=summarize(rows.filter(p=>p.auditDay>='20261229'&&p.auditDay<'20270101')),total=summarize(rows.filter(p=>p.auditDay<'20270101')),fresh=summarize(rows.filter(p=>p.auditDay==='20270101'));
  const best={totalHit:top(total,'hit'),totalROI:top(total,'roi'),earlyHit:top(early,'hit'),earlyROI:top(early,'roi')};
  const keys=[...new Set(['original10','1s12+2s12',...Object.values(best).flat()])];
  const periods={};for(const [name,v] of Object.entries({total,early,late,fresh})){const {methods,...counts}=v;periods[name]={...counts,methods:Object.fromEntries(keys.map(k=>[k,methods[k]]))};}
  log('PAIR_TOTAL',{cat,best,periods});
 }
}finally{unlinkSync(file);}
