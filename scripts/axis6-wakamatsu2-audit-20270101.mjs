import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {readMixedSelection} from './axis6-mixed-selection.mjs';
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


import {favorite46FromRecord} from './axis6-favorite-four-six.mjs';
const date='20270101',venue=20,race=2,rid='20:2';
const wpath=new URL('../.axis6-wakamatsu-worker-'+process.pid+'.mjs',import.meta.url);
const fpath=new URL('./.axis6-wakamatsu-fit-'+process.pid+'.mjs',import.meta.url);
const valid=(a,n=10)=>Array.isArray(a)&&a.length===n&&new Set(a.map(k)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
function candidates(orders,types,n){
 const out=[],seen=new Set(orders.map(k)),xs=types.map(type=>orders.map(([a,b,c])=>type==='12'?[b,a,c]:type==='13'?[c,b,a]:[a,c,b])),idx=types.map(()=>0);
 for(let loop=0;loop<10&&out.length<n;loop++)for(let i=0;i<types.length&&out.length<n;i++){while(idx[i]<xs[i].length&&seen.has(k(xs[i][idx[i]])))idx[i]++;if(idx[i]<xs[i].length){const t=xs[i][idx[i]++];out.push(t);seen.add(k(t));}}
 return out;
}
let madeW=false,madeF=false;
try{
 writeFileSync(wpath,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {validSavedMorningRecord,axisNewResearchSettlement,axisPairBatchRead};\n',{flag:'wx'});madeW=true;
 writeFileSync(fpath,readFileSync(new URL('./axis6-fit-live.mjs',import.meta.url),'utf8')+'\nexport {features,prediction,calibratedEstimate};\n',{flag:'wx'});madeF=true;
 const w=await import(wpath.href),f=await import(fpath.href);
 const [state,archive,mixed,pairRaw]=await Promise.all([get('morning:'+date),get('result-archive:v1:'+date),readMixedSelection(kv,date,now),get('axis-pair-batch:v1:'+date)]);
 const rows=(state?.records||[]).filter(r=>r.venue===venue&&r.race===race);
 if(state?.date!==date||rows.length!==1||!w.validSavedMorningRecord(rows[0],date)){log('WAKA_MISSING',{date,state:state?.date,rows:rows.length,verified:rows.length===1&&w.validSavedMorningRecord(rows[0],date)});process.exitCode=0;}
 else {
 const r=rows[0],captured=Date.parse(r.capturedAt),deadline=Date.parse(r.deadlineAt);
 assert(Number.isFinite(captured)&&Number.isFinite(deadline)&&captured<deadline);
 const selected={},base={};for(const cat of ['main','hole','rough']){
  const p=mixed?.groups?.[cat]?.find(p=>p.venue===venue&&p.race===race);
  if(p&&valid(p.orders)&&p.capturedAt===r.capturedAt&&p.deadlineAt===r.deadlineAt){selected[cat]=true;base[cat]={orders:p.orders,source:'saved_mixed'};}else selected[cat]=false;
 }
 const pair=w.axisPairBatchRead(pairRaw,state.records,date,now),main=pair?.rows?.find(p=>p.venue===venue&&p.race===race);
 if(!base.main){if(main&&valid(main.orders))base.main={orders:main.orders,source:'saved_pair'};else if(valid(r.morningG2?.main))base.main={orders:r.morningG2.main,source:'saved_morningG2_reference_not_mixed_selected'};}
 const profile=await f.loadFitIndex(kv,date);let fit=null;
 if(profile?.index&&r.collectionPhase==='morning_08'){
  const x=f.features(r,profile.index);if(x){const p=f.prediction(x);
  fit={hole:p.hole.score,holeThreshold:f.CALIBRATION.holeThreshold,rough:f.calibratedEstimate(p.rough,f.CALIBRATION),roughThreshold:f.CALIBRATION.roughThreshold,profileRaces:profile.accepted,profileComplete:!!x.q};
  if(!base.hole&&valid(p.hole.methods.exact))base.hole={orders:p.hole.methods.exact,source:'replay_fit_not_selected'};
  if(!base.rough&&valid(p.rough.methods.adaptive))base.rough={orders:p.rough.methods.adaptive,source:'replay_fit_not_selected'};
  }}
 const fav=favorite46FromRecord(r);
 const reports={};for(const [cat,v] of Object.entries(base)){const o=v.orders;reports[cat]={source:v.source,base:o,swap12:candidates(o,['12'],4),swap13:candidates(o,['13'],4),swap23:candidates(o,['23'],4),mix12_13:candidates(o,['12','13'],4),mix13_23:candidates(o,['13','23'],4),mix123:candidates(o,['12','13','23'],4)};}
 log('WAKA_FORECAST',{date,venue,race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,phase:r.collectionPhase,selected,fit,fav:fav?{fit4:fav.fit4,mass6:fav.mass6,orders:fav.orders.slice(0,6)}:null,scores:r.rankedScores?.map(x=>({boat:x.boat,score:x.score})),stats:r.raceCard?.statsByBoat?.map(x=>({boat:x.boat,ST:x.averageST,national:x.nationwide?.winRate,local:x.local?.winRate})),reports});
 // Result access follows forecast generation; strict identity/source and time checks.
 let q=w.axisNewResearchSettlement({order:Object.values(base)[0]?.orders[0]},r,archive,date,now);
 if(q.status==='settled'){const a=archive?.records?.[rid],ids=a?.racerIdentities,roster=r.raceCard?.racers;let ok=false;try{const u=new URL(a.source);ok=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')==='20'&&u.searchParams.get('rno')==='2';}catch{}
 if(!ok||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(v=>v.boat)).size!==6||!Array.isArray(roster)||roster.length!==6||!roster.every(v=>ids.some(y=>y.boat===v.boat&&String(y.racerId)===String(v.racerId)))||!(Date.parse(a.capturedAt)>=deadline&&Date.parse(a.capturedAt)<=now))q={status:'pending',actual:null,payout:null};}
 const hits=Object.fromEntries(Object.entries(reports).map(([cat,v])=>[cat,Object.fromEntries(Object.entries(v).filter(([key,z])=>Array.isArray(z)).map(([key,z])=>[key,q.status==='settled'?z.some(t=>k(t)===k(q.actual)):null]))]));
 log('WAKA_RESULT',{status:q.status,actual:q.actual,payout:q.payout,hits});
 }
}finally{if(madeW)unlinkSync(wpath);if(madeF)unlinkSync(fpath);}
