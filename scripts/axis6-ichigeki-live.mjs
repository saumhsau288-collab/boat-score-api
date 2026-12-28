// Preview scheduled reader only. Never called from a browser/HTTP request.
import {buildProfiles,VERSION as MODEL_VERSION} from './axis6-ichigeki-selection.mjs';
import {freezeIchigekiSnapshot,AVAILABLE_FROM} from './axis6-ichigeki-store.mjs';
const day=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replaceAll('-',''):null;
const WINDOW=90,BATCH=10;
function enabled(env,date,now){
 if(!env?.MORNING_KV||env.AXIS_DEPLOYMENT_MODE!=='preview'||env.AXIS_PUBLIC_HOST_ONLY==='1'||env.AXIS_ICHIGEKI_SHADOW==='0'||date<AVAILABLE_FROM||day(now)!==date)return false;
 const t=new Date(now+32400000);return t.getUTCHours()>=5&&t.getUTCHours()<9||t.getUTCHours()===9&&t.getUTCMinutes()<15;
}
const inFlight=new Map();
// Read in bounded batches and merge additive sufficient statistics, not raw archives.
export async function loadIchigekiDailyModel(kv,date,at){
 if(day(at)!==date)throw Error('invalid model date');
 const dates=Array.from({length:WINDOW},(_,i)=>day(at-(i+1)*86400000));
 const model=buildProfiles([],date,at,{windowDays:WINDOW});
 for(let i=0;i<dates.length;i+=BATCH){
  const chunk=dates.slice(i,i+BATCH),keys=chunk.map(d=>'result-archive:v1:'+d);
  const values=await kv.get(keys,{type:'json'});
  if(!(values instanceof Map))throw Error('bulk archive read unavailable');
  const archives=chunk.flatMap((d,j)=>{const a=values.get(keys[j]);if(a==null)return [];if(a.date!==d)throw Error('archive date mismatch');return [a]});
  const part=buildProfiles(archives,date,at,{windowDays:WINDOW});
  for(const [k,v] of Object.entries(part.profiles)){
   const p=model.profiles[k];if(!p)model.profiles[k]={...v};else for(const field of Object.keys(v))p[field]+=v[field];
  }
  for(const k of Object.keys(model.coverage))model.coverage[k]+=part.coverage[k];
  Object.assign(model.byDate,part.byDate);
  for(const k of ['n','escape','attack'])model.context.global[k]+=part.context.global[k];
  for(const [venue,z] of Object.entries(part.context.venues)){const v=model.context.venues[venue]??={n:0,escape:0,attack:0};for(const k of ['n','escape','attack'])v[k]+=z[k];}
  for(const [key,z] of Object.entries(part.context.pairs)){const p=model.context.pairs[key]??={n:0,counts:{}};p.n+=z.n;for(const [k,n] of Object.entries(z.counts))p.counts[k]=(p.counts[k]||0)+n;}
 }
 if(model.version!==MODEL_VERSION)throw Error('model version mismatch');
 return model;
}
// Call only from the existing preview scheduler after the morning archive has been persisted.
// The per-isolate guard is not a distributed lock; the existing scheduled path is the sole writer.
export async function runIchigekiDaily(env,date,verify,clock=Date.now){
 const at=clock();if(!enabled(env,date,at)||typeof verify!=='function')return {status:'outside_window'};
 if(inFlight.has(date))return inFlight.get(date);
 const run=(async()=>{
  const kv=env.MORNING_KV,raw=await kv.get('morning:'+date);
  if(!raw)return {status:'waiting_for_complete_collection'};
  const state=JSON.parse(raw);
  if(state?.date!==date||state.status!=='completed'||!Array.isArray(state.records)||!state.records.length||!Array.isArray(state.venues)||state.records.length!==state.venues.length*12||!state.records.every(r=>verify(r,date)))return {status:'waiting_for_complete_collection'};
  const preflight=await freezeIchigekiSnapshot(kv,state,null,{verify,clock});
  if(preflight.status!=='waiting_for_model')return preflight;
  const model=await loadIchigekiDailyModel(kv,date,at);
  return freezeIchigekiSnapshot(kv,state,model,{verify,clock});
 })();
 inFlight.set(date,run);try{return await run;}finally{if(inFlight.get(date)===run)inFlight.delete(date);}
}
