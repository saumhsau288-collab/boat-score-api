import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
// Historical replay only: import a temporary copy with the start date shifted, never modify live modules.
import {nextMorningHistory,nextMorningMembership,normalizeNextMorningRows} from './axis6-next-morning-live.mjs';
import {researchMorningPlan} from './axis6-next-morning-models.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const cache=new Map(),kv={get:async k=>{if(!cache.has(k)){const r=await fetch(root+encodeURIComponent(k),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===404)cache.set(k,null);else{if(!r.ok)throw Error('read '+r.status);cache.set(k,await r.text());}}return cache.get(k);}};
const env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
const tmp=new URL('../.axis-next-audit-'+randomUUID()+'.mjs',import.meta.url);writeFileSync(tmp,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisNextMorningApi};',{flag:'wx'});
let w;try{w=await import(tmp);}finally{unlinkSync(tmp);}
const api=w.axisNextMorningApi(),now=Date.now(),date='20261231',at=Date.parse('2026-12-31T09:00:00+09:00');
const h=await nextMorningHistory(env,date,at,api);assert(h&&h.history.length>=100,'strict point-in-time history unavailable');
const state=JSON.parse(await kv.get('morning:'+date)||'null'),archive=JSON.parse(await kv.get('result-archive:v1:'+date)||'null');
assert(state?.date===date&&archive?.date===date);
const membership=await nextMorningMembership(env,state,date,archive,now,api);assert(membership,'verified selection missing');
const rows=normalizeNextMorningRows(state,date,membership,at,archive,now,api,true),raw=normalizeNextMorningRows(state,date,membership,at,null,at,api,false),plan=researchMorningPlan(date,h.history,raw),idx=new Map(rows.map(r=>[r.venue+':'+r.race,r]));
const results={};
for(const [k,list] of Object.entries(plan.groups)){const g={selected:list.length,settled:0,hits:0,paid:0,tickets:0};for(const p of list){const r=idx.get(p.venue+':'+p.race);if(!r)continue;g.settled++;g.tickets+=p.orders.length;if(p.orders.some(o=>String(o)===String(r.actual))){g.hits++;g.paid+=r.payout;}}results[k]={...g,hitRate:g.settled?100*g.hits/g.settled:null,roi:g.tickets?g.paid/g.tickets:null};}
console.log('AXIS_NEXT_LIVE_ADAPTER '+JSON.stringify({date,trained:h.history.length,days:h.days,eligible:raw.length,settled:rows.length,results}));

const suffix=randomUUID(),storeTmp=new URL('./.replay-store-'+suffix+'.mjs',import.meta.url),liveTmp=new URL('./.replay-live-'+suffix+'.mjs',import.meta.url);
writeFileSync(storeTmp,readFileSync(new URL('./axis6-next-morning-store.mjs',import.meta.url),'utf8').replace("NEXT_MORNING_START='20270101'","NEXT_MORNING_START='20261231'"),{flag:'wx'});
writeFileSync(liveTmp,readFileSync(new URL('./axis6-next-morning-live.mjs',import.meta.url),'utf8').replace('./axis6-next-morning-store.mjs','./.replay-store-'+suffix+'.mjs'),{flag:'wx'});
let freezeNextMorningCore;try{({freezeNextMorningCore}=await import(liveTmp));}finally{unlinkSync(liveTmp);unlinkSync(storeTmp);}
const local=new Map(),durable=new Map();
const isolated={...env,AXIS_NEXT_MORNING_SHADOW:'1',MORNING_KV:{get:async k=>local.has(k)?local.get(k):k.startsWith('axis6-next-morning:v1:')?null:kv.get(k),put:async(k,v)=>{assert.equal(k,'axis6-next-morning:v1:'+date);local.set(k,v)}}};
const storage={get:async k=>durable.get(k),put:async(k,v)=>durable.set(k,v)};
const result=await freezeNextMorningCore(isolated,date,storage,{...api,enabled:()=>true},()=>at);
console.log('AXIS_NEXT_FREEZE_ISOLATED '+JSON.stringify({result,expected:state.venues?.length*12,eligible:raw.length,kvWrites:local.size,durableWrites:durable.size}));
if(result.status==='saved'){assert.equal(local.size,1);assert.equal((await freezeNextMorningCore(isolated,date,storage,{...api,enabled:()=>true},()=>at)).status,'already_saved');}
else assert.equal(local.size,0);

const included=new Set(raw.map(r=>r.venue+':'+r.race));
const omitted=state.records.filter(r=>!included.has(r.venue+':'+r.race)).map(r=>({venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,lateCapture:!(Date.parse(r.capturedAt)<=at),deadlineGuard:!(Date.parse(r.deadlineAt)>at+120000),savedModel:!!api.saved(r.morningNewResearch,r,date,'morning',null,null,at),scoreCount:r.rankedScores?.length,racerCount:r.raceCard?.racers?.length}));
console.log('AXIS_NEXT_OMITTED '+JSON.stringify({expected:state.venues.length*12,records:state.records.length,omitted}));
