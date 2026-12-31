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
const pairs={'12':[0,1],'13':[0,2],'23':[1,2]};
const positions=['any','adjacent','nonadjacent','outer','inner','with1','without1','adjacentOuter','adjacentInner','cross34'];
const positionOK=(pos,a,b)=>pos==='any'||(pos==='adjacent'&&Math.abs(a-b)===1)||(pos==='nonadjacent'&&Math.abs(a-b)>1)||(pos==='outer'&&b>a)||(pos==='inner'&&b<a)||(pos==='with1'&&(a===1||b===1))||(pos==='without1'&&a!==1&&b!==1)||(pos==='adjacentOuter'&&b===a+1)||(pos==='adjacentInner'&&b===a-1)||(pos==='cross34'&&((a<=3&&b>=4)||(a>=4&&b<=3)));
const candidates=[{id:'original10',family:'original',keep:10}];
for(const keep of [8,9])for(const source of [4,10])for(const kind of transforms)for(const gap of [.05,.10,.20])for(const pos of positions)candidates.push({id:[keep,source,kind,gap,pos].join(':'),family:'score',keep,source,kind,gap,pos});
assert.equal(candidates.length,361);
const lookup=new Map(candidates.map(c=>[c.id,c]));
function make(p,c){
 const o=p.orders,k=o.map(key);if(c.keep===10)return k;
 if((c.gap!==undefined&&!p.scoreByBoat)||(c.st!==undefined&&!p.avg))return k;
 const extra=[],base=k.slice(0,c.keep);
 for(const t of o.slice(0,c.source)){
  for(const kind of c.kind==='all'?transforms:[c.kind]){
   const [i,j]=pairs[kind],a=t[i],b=t[j];
   if(c.pos&&!positionOK(c.pos,a,b))continue;
   if(c.gap!==undefined){const x=p.scoreByBoat[a],y=p.scoreByBoat[b];if(Math.abs(x-y)/Math.max(x,y,1e-9)>c.gap+1e-9)continue;}
   if(c.st!==undefined&&p.avg[a-1]-p.avg[b-1]+1e-9<c.st)continue;
   const q=t.slice();[q[i],q[j]]=[q[j],q[i]];const z=key(q);
   if(!k.includes(z)&&!extra.includes(z))extra.push(z);
   if(extra.length===10-c.keep)break;
  }
  if(extra.length===10-c.keep)break;
 }
 return [...new Set([...base,...extra,...k])].slice(0,10);
}
const fixture={orders:[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]],scoreByBoat:{1:50,2:51,3:55,4:70,5:65,6:20},avg:[.13,.16,.18,.18,.17,.19]};
assert.deepEqual(make(fixture,{keep:9,source:4,kind:'12',gap:.10,st:.02}),[...fixture.orders.slice(0,9).map(key),'1-2-3']);
assert.deepEqual(make({...fixture,avg:null},{keep:9,source:4,kind:'12',gap:.10,st:.02}),fixture.orders.map(key));
for(const c of candidates)assert.equal(new Set(make(fixture,c)).size,10);
function prepare(rows){return rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0).map(p=>{
 const k=p.orders.map(key),actual=key(p.actual),hit={},changed={},added={};
 for(const c of candidates){const v=make(p,c);assert.equal(v.length,10);hit[c.id]=v.includes(actual);added[c.id]=v.filter(x=>!k.includes(x)).length;changed[c.id]=added[c.id]>0;}
 return {...p,hit,changed,added};
});}
function evaluate(rows,id){let hits=0,paid=0,gained=0,lost=0,changed=0,added=0;for(const p of rows){const h=p.hit[id],old=p.hit.original10;assert.equal(typeof h,'boolean');if(h){hits++;paid+=p.payout;}if(h&&!old)gained++;if(!h&&old)lost++;if(p.changed[id])changed++;added+=p.added[id];}return {n:rows.length,hits,paid,hitRate:rows.length?100*hits/rows.length:null,roi:rows.length?paid/(10*rows.length):null,gained,lost,changed,added};}
function pick(rows,pos){const old=evaluate(rows,'original10');if(rows.length<12)return 'original10';
 const best=candidates.filter(c=>c.family!=='original'&&(!pos||c.pos===pos)).map(c=>({id:c.id,...evaluate(rows,c.id)})).filter(x=>x.hits>=old.hits+2&&x.paid>=old.paid&&x.changed>=5).sort((a,b)=>b.hits-a.hits||b.paid-a.paid||a.id.localeCompare(b.id))[0];return best?.id||'original10';}
function evidence(z){if(!z)return {};const scoreByBoat=Object.fromEntries(z.rank.map((b,i)=>[b,z.scores[i]]));return {scoreByBoat,avg:z.avg};}
const file=new URL('../.axis-swap-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi};\n',{flag:'wx'});
try{
 const w=await import(file),api=w.axisNextMorningApi(),all={},schema={card:{},stats:{},statsNested:{},ranked:{},recordRelevant:{}};
 const inc=(obj,k)=>obj[k]=(obj[k]||0)+1;
 function inspect(r){for(const k of Object.keys(r.raceCard||{}))inc(schema.card,k);for(const k of Object.keys(r).filter(k=>/course|attack|defen|entry|motor/i.test(k)))inc(schema.recordRelevant,k);for(const p of r.raceCard?.statsByBoat||[]){for(const [k,v] of Object.entries(p||{})){inc(schema.stats,k);if(v&&typeof v==='object'&&!Array.isArray(v))for(const sub of Object.keys(v))inc(schema.statsNested,k+'.'+sub);}}for(const p of r.rankedScores||[])for(const k of Object.keys(p||{}))inc(schema.ranked,k);}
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
  const whole=[],featuresByRace=new Map();
  for(const r of idx.values()){
   if(!r||!w.validSavedMorningRecord(r,date))continue;
   const cutoff=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00');
   const at=Math.min(cutoff,Date.parse(r.deadlineAt)-120001,now);
   const rows=normalizeNextMorningRows({records:[r]},date,new Set(),at,null,now,api,false);
   if(rows.length===1){inspect(r);featuresByRace.set(r.venue+':'+r.race,evidence(rows[0]));whole.push(settle({orders:rows[0].main,venue:r.venue,race:r.race},r));}
  }
  groups.all=whole;
  if(date>='20261229'){const x=await readIchigekiSnapshot(kv,date,now);if(x)groups.ichigeki=x.rows.map(p=>settle(p,idx.get(p.venue+':'+p.race)));}
  log('SWAP_STATUS',{date,records:records.length,groups:Object.keys(groups),allValid:whole.length});
  for(const [cat,rows] of Object.entries(groups)){(all[cat]??=[]).push(...rows.map(p=>({...p,...featuresByRace.get(p.venue+':'+p.race),auditDay:date})));}
  cache.clear();
 }
 for(const [cat,raw] of Object.entries(all)){
  const rows=prepare(raw),train=rows.filter(p=>p.auditDay<'20261224'),test1=rows.filter(p=>p.auditDay>='20261224'&&p.auditDay<'20261229'),test2=rows.filter(p=>p.auditDay>='20261229'&&p.auditDay<'20270101'),fresh=rows.filter(p=>p.auditDay==='20270101');
  const ids={original10:'original10',selected:pick(train),...Object.fromEntries(positions.map(pos=>['fixed_'+pos,'8:4:12:0.1:'+pos])),...Object.fromEntries(positions.map(pos=>['fit_'+pos,pick(train,pos)]))};
  const periods={};for(const [name,rs] of Object.entries({train,test1,test2,holdout:[...test1,...test2],fresh})){
   periods[name]={coverage:{n:rs.length,score:rs.filter(p=>p.scoreByBoat).length,st:rs.filter(p=>p.avg).length},methods:Object.fromEntries(Object.entries(ids).map(([k,id])=>[k,evaluate(rs,id)]))};
  }
  log('POSITION_TOTAL',{cat,ids,periods});
 }
 log('POSITION_SCHEMA',schema);
}finally{unlinkSync(file);}
