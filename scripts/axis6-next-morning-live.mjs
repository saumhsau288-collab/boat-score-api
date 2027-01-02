// Reads existing archives; only the new independent key may be written.
import {buildNextMorningSnapshot,validateNextMorningSnapshot,nextMorningKey,PAYOUT_REVISION_DATE,payoutRevisionKey,buildPayoutRevision,validatePayoutRevision} from './axis6-next-morning-store.mjs';
import {rankSavedPayoutRevision} from './axis6-next-morning-models.mjs';
const dateOf=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const cutoff=d=>Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T09:00:00+09:00');
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(String)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
const id=r=>r.venue+':'+r.race;
export function normalizeNextMorningRows(state,date,membership,at,archive,now,api,history){
 const by=new Map();for(const r of state.records){if(!r)continue;const k=id(r);by.set(k,by.has(k)?null:r);}
 const rows=[];
 for(const r of by.values()){
  if(!r||!(Date.parse(r.capturedAt)<=at&&Date.parse(r.deadlineAt)>at+120000))continue;
  const f=api.saved(r.morningNewResearch,r,date,'morning',null,null,at);
  if(!f||!valid(f.favorite?.orders,10)||!valid(f.scenarioOrders,120))continue;
  const racers=r.raceCard?.racers,scores=r.rankedScores;
  if(!Array.isArray(racers)||racers.length!==6||new Set(racers.map(v=>v.boat)).size!==6||new Set(racers.map(v=>String(v.racerId))).size!==6||!racers.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6&&/^\d{4}$/.test(String(v.racerId))))continue;
  if(!Array.isArray(scores)||scores.length!==6||scores.map(x=>x.boat).sort().join('')!=='123456'||!scores.every(x=>Number.isFinite(x.score)&&x.score>=0)||scores.reduce((n,x)=>n+x.score,0)<=0)continue;
  const sorted=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat),main=api.main({orders:f.favorite.orders},r,api.policy(date)).orders;
  if(!valid(main,10))continue;
  const raw=r.raceCard?.statsByBoat,goodST=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=.5;
  const avg=Array.isArray(raw)&&raw.length===6&&new Set(raw.map(x=>x.boat)).size===6&&raw.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&goodST(x.averageST)&&racers.some(y=>y.boat===x.boat&&String(x.racerId)===String(y.racerId)))?raw.slice().sort((a,b)=>a.boat-b.boat).map(x=>x.averageST):null;
  const z={date,venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,rank:sorted.map(x=>x.boat),scores:sorted.map(x=>x.score),main,scenario:f.scenarioOrders,avg,selected:membership.has(id(r))};
  if(history){const q=api.settle({order:main[0]},r,archive,date,now),rt=Date.parse(archive?.records?.[id(r)]?.capturedAt||'');if(q.status!=='settled'||!valid([q.actual],1)||!Number.isSafeInteger(q.payout)||q.payout<=0||!Number.isFinite(rt)||!(Date.parse(r.deadlineAt)<=rt&&rt<=now))continue;rows.push({...z,actual:q.actual,payout:q.payout,status:'settled'});}
  else rows.push(z);
 }
 return rows;
}
export async function nextMorningMembership(env,state,date,archive,now,api){
 const read=async k=>JSON.parse(await env.MORNING_KV.get(k)||'null');let lists;
 if(date<'20261228'){
  const [raw,trial]=await Promise.all([read('axis-pair-batch:v1:'+date),read('g2-payout-trial:v1:'+date)]);
  const pair=raw&&api.pair(raw,state.records,date,now),morning=pair&&api.morning(state.records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'})),saved=trial&&pair&&api.focus(trial,date,morning,pair,state.records,now);
  lists=[pair?.rows,saved?.groups?.single,saved?.groups?.combined];
 }else{
  const m=await api.mixed(env,date,archive,now,false,state.records);if(!m?.collectionComplete)return null;
  lists=[m.groups?.main,m.groups?.hole,m.groups?.rough,...Object.values(m.comparisonGroups||{})];
  if(date>='20261229'&&date<'20270101'){const i=await api.ichigeki(env.MORNING_KV,date,now);lists.push(i?.rows);}
 }
 return lists.every(Array.isArray)?new Set(lists.flat().map(id)):null;
}
export async function nextMorningHistory(env,date,now,api){
 const history=[],days=[],missingDays=[],read=async k=>JSON.parse(await env.MORNING_KV.get(k)||'null');
 const target=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00:00+09:00');
 if(!Number.isFinite(target)||dateOf(target)!==date)return null;
 const start=Math.max(Date.parse('2026-12-21T00:00:00+09:00'),target-40*86400000);
 for(let t=start;t<target;t+=86400000){
  const d=dateOf(t);
  const [state,archive]=await Promise.all([read('morning:'+d),read('result-archive:v1:'+d)]);
  if(!state||!archive){missingDays.push({date:d,reason:!state?'missing_morning':'missing_results'});continue;}
  if(state.date!==d||!Array.isArray(state.records)||archive.date!==d)return null;
  const membership=await nextMorningMembership(env,state,d,archive,now,api);if(!membership){missingDays.push({date:d,reason:'missing_verified_selection'});continue;}
  const rows=normalizeNextMorningRows(state,d,membership,cutoff(d),archive,now,api,true);if(!rows.length){missingDays.push({date:d,reason:'no_verified_rows'});continue;}
  history.push(...rows);days.push({date:d,n:rows.length});
 }
 return {history,days,missingDays,coverage:days.length/(days.length+missingDays.length||1)};
}
export async function freezeNextMorningCore(env,date,storage,api,clock=Date.now){
 const now=clock(),kv=env.MORNING_KV,key=nextMorningKey(date);
 if(!kv||!api.enabled(env,date))return {status:'disabled_or_outside_window'};
 if(date===PAYOUT_REVISION_DATE&&!api.window(date,now)&&dateOf(now)===date&&new Date(now+32400000).getUTCHours()>=10)return freezePayoutRevisionCore(env,date,storage,api,clock);
 if(!api.window(date,now))return {status:'disabled_or_outside_window'};
 const state=JSON.parse(await kv.get('morning:'+date)||'null');
 if(!api.complete(state,date,now))return {status:'waiting_for_complete_collection'};
 const durable=await storage.get('nextMorningSnapshot'),existing=await kv.get(key);
 if(existing){const snap=validateNextMorningSnapshot(JSON.parse(existing),date,now,state.records);return {status:snap?'already_saved':'invalid_existing'};}
 if(durable){if(!validateNextMorningSnapshot(durable,date,now,state.records))return {status:'invalid_durable_snapshot'};await kv.put(key,JSON.stringify(durable),{expirationTtl:31536000});return {status:'mirrored'};}
 const membership=await nextMorningMembership(env,state,date,null,now,api);if(!membership)return {status:'waiting_for_verified_selection'};
 const h=await nextMorningHistory(env,date,now,api);if(!h||h.history.length<100||h.coverage<.8)return {status:'insufficient_verified_history',trained:h?.history.length??0,coverage:h?.coverage??0,missingDays:h?.missingDays??[]};
 const at=clock();if(!api.window(date,at))return {status:'outside_window'};
 const current=normalizeNextMorningRows(state,date,membership,Math.min(at,cutoff(date)),null,at,api,false),expected=state.venues.length*12;
 // Distinguish normal deadline exclusions from missing usable forecast evidence.
 const eligibleExpected=state.records.filter(r=>state.venues.includes(r.venue)&&Date.parse(r.deadlineAt)>Math.min(at,cutoff(date))+120000).length;
 if(current.length!==eligibleExpected)return {status:'waiting_for_eligible_evidence',expected,eligibleExpected,collected:current.length};
 if(!eligibleExpected)return {status:'no_eligible_races'};
 const p=buildNextMorningSnapshot({date,history:h.history,current,selectionAt:at,savedAt:at,complete:true,expected:eligibleExpected});if(p.status!=='ready')return {status:p.status};
 const end=clock(),snap={...p.snapshot,savedAt:new Date(end).toISOString()};
 if(!api.window(date,end)||!validateNextMorningSnapshot(snap,date,end,state.records))return {status:'deadline_or_validation_failed'};
 if(await kv.get(key))return {status:'already_saved'};
 await storage.put('nextMorningSnapshot',snap);await kv.put(key,JSON.stringify(snap),{expirationTtl:31536000});
 return {status:'saved',trained:h.history.length,days:h.days,missingDays:h.missingDays,coverage:h.coverage,counts:Object.fromEntries(Object.entries(snap.groups).map(([k,v])=>[k,v.length]))};
}

export async function freezePayoutRevisionCore(env,date,storage,api,clock=Date.now){
 const now=clock(),kv=env.MORNING_KV;if(date!==PAYOUT_REVISION_DATE||dateOf(now)!==date||!api.enabled(env,date)||new Date(now+32400000).getUTCHours()<10)return {status:'disabled'};
 const key=payoutRevisionKey(date),read=async k=>JSON.parse(await kv.get(k)||'null');
 const [state,raw,existing]=await Promise.all([read('morning:'+date),read(nextMorningKey(date)),read(key)]);
 const original=state?.date===date&&Array.isArray(state.records)?validateNextMorningSnapshot(raw,date,now,state.records):null;
 if(!original)return {status:'original_unverified'};
 if(existing)return {status:validatePayoutRevision(existing,original,now)?'already_saved':'invalid_existing'};
 const durable=await storage.get('payoutRevision');
 if(durable){if(!validatePayoutRevision(durable,original,now))return {status:'invalid_durable_revision'};await kv.put(key,JSON.stringify(durable),{expirationTtl:31536000});return {status:'mirrored'};}
 const h=await nextMorningHistory(env,date,now,api);if(!h||h.coverage<.8)return {status:'history_unavailable'};
 const at=Math.min(Date.parse(original.selectionAt),cutoff(date));
 const current=normalizeNextMorningRows(state,date,new Set(),at,null,at,api,false);
 const ranked=rankSavedPayoutRevision(date,h.history,current,original);if(!ranked)return {status:'original_replay_mismatch'};
 if(await kv.get(key))return {status:'already_saved'};
 const revision=buildPayoutRevision(original,ranked,clock());if(!revision)return {status:'revision_invalid'};
 await storage.put('payoutRevision',revision);await kv.put(key,JSON.stringify(revision),{expirationTtl:31536000});return {status:'saved',savedAt:revision.savedAt,counts:Object.fromEntries(Object.entries(revision.groups).map(([k,v])=>[k,v.length]))};
}
