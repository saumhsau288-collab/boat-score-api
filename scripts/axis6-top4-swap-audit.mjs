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
const combos=[];for(let i=0;i<specs.length;i++)for(let j=i+1;j<specs.length;j++)for(let h=j+1;h<specs.length;h++)for(let f=h+1;f<specs.length;f++){const ids=[i,j,h,f];combos.push({ids,keep:6,id:ids.map(n=>specs[n].id).join('+')});}
assert.equal(combos.length,27405);
const references=['1s12+2s23','7s23+10s13','6s23+7s12','2s12+8s23','2s12+5s23','1s12+2s23+4s23','7s23+9s12+10s13','4s23+6s23+7s12','1s23+2s12+8s23','2s12+5s23+6s12','2s12+2s13+5s23'];
for(const id of references)combos.push({ids:id.split('+').map(x=>specs.findIndex(y=>y.id===x)),keep:10-id.split('+').length,id:'ref:'+id});
function swapped(o){return specs.map(({r,s})=>{const [a,b,c]=o[r];return key(s==='12'?[b,a,c]:s==='13'?[c,b,a]:[a,c,b]);});}
function picks(o,ids,keep){const k=o.map(key),q=swapped(o);return [...new Set([...k.slice(0,keep),...ids.map(i=>q[i]),...k])].slice(0,10);}
const fixture=[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]];
assert.deepEqual(picks(fixture,[0,3,6,9],6),['2-1-3','2-1-4','4-5-1','3-1-4','3-1-2','4-2-5','1-2-3','1-2-4','5-4-1','1-3-4']);
for(const {ids,keep} of combos)assert.equal(picks(fixture,ids,keep).length,10);
function summarize(rows){
 const valid=rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0);
 const n=valid.length,methods={};
 for(const id of ['original10',...combos.map(c=>c.id)])methods[id]={hits:0,paid:0,gained:0,lost:0,changedRaces:0,replacedTickets:0};
 const update=(m,hit,old,paid,added)=>{if(hit){m.hits++;m.paid+=paid;}if(hit&&!old)m.gained++;if(!hit&&old)m.lost++;if(added)m.changedRaces++;m.replacedTickets+=added;};
 for(const p of valid){
  const k=p.orders.map(key),q=swapped(p.orders),actual=key(p.actual),old=k.includes(actual),bases=[k.slice(0,6),k.slice(0,7),k.slice(0,8)],tails=[k.slice(6),k.slice(7),k.slice(8)];
  update(methods.original10,old,old,p.payout,0);
  for(const {ids,keep,id} of combos){
   const base=bases[keep-6],tail=tails[keep-6],extra=[];for(const i of ids){const t=q[i];if(!base.includes(t)&&!extra.includes(t))extra.push(t);}
   for(let i=0;extra.length<10-keep;i++){const t=tail[i];if(!extra.includes(t))extra.push(t);}
   let added=0;for(const t of extra)if(!k.includes(t))added++;
   update(methods[id],base.includes(actual)||extra.includes(actual),old,p.payout,added);
  }
 }
 for(const m of Object.values(methods)){m.tickets=n*10;m.hitRate=n?100*m.hits/n:null;m.roi=n?m.paid/(10*n):null;assert.equal(m.hits,methods.original10.hits+m.gained-m.lost);}
 return {selected:rows.length,settled:n,excluded:rows.filter(p=>p.status==='excluded').length,unusable:rows.length-n-rows.filter(p=>p.status==='excluded').length,methods};
}
function merge(a,b){const out={selected:a.selected+b.selected,settled:a.settled+b.settled,excluded:a.excluded+b.excluded,unusable:a.unusable+b.unusable,methods:{}};for(const [id,x] of Object.entries(a.methods)){const y=b.methods[id],m={};for(const k of ['hits','paid','gained','lost','changedRaces','replacedTickets','tickets'])m[k]=x[k]+y[k];m.hitRate=out.settled?100*m.hits/out.settled:null;m.roi=m.tickets?m.paid/m.tickets:null;out.methods[id]=m;}return out;}
function top(s,metric){return Object.entries(s.methods).filter(([k])=>k!=='original10'&&!k.startsWith('ref:')).sort((a,b)=>metric==='hit'?(b[1].hits-a[1].hits||b[1].paid-a[1].paid||a[0].localeCompare(b[0])):(b[1].paid-a[1].paid||b[1].hits-a[1].hits||a[0].localeCompare(b[0]))).slice(0,5).map(([k])=>k);}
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
 const allRows=all.all||[];
 all.allFirst1=allRows.filter(p=>validTen(p.orders)&&p.orders[0][0]===1);
 all.allFirstOther=allRows.filter(p=>validTen(p.orders)&&p.orders[0][0]!==1);
 for(const [cat,rows] of Object.entries(all)){
  const early=summarize(rows.filter(p=>p.auditDay<'20261229')),late=summarize(rows.filter(p=>p.auditDay>='20261229'&&p.auditDay<'20270101')),total=merge(early,late),fresh=summarize(rows.filter(p=>p.auditDay==='20270101'));
  const best={totalHit:top(total,'hit'),totalROI:top(total,'roi'),earlyHit:top(early,'hit'),earlyROI:top(early,'roi')};
  const keys=[...new Set(['original10',...references.map(id=>'ref:'+id),...Object.values(best).flat()])];
  const periods={};for(const [name,v] of Object.entries({total,early,late,fresh})){const {methods,...counts}=v;periods[name]={...counts,methods:Object.fromEntries(keys.map(k=>[k,methods[k]]))};}
  log('FOUR_TOTAL',{cat,best,periods});
 }
}finally{unlinkSync(file);}
