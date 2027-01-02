import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync('worker.js','utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i);return src.slice(i,j);};
const code=cut('function officialResultCancelled(','function parseOfficialResultIdentities(')+cut('async function mapOfficialLimited(','// Never share in-flight fetch promises')+cut('function summarizeResultScan(','// Preserve verified individual exhibition readings')+cut('export class YellowRaceLock {','// Strict result-table extraction.').replace('export class','class')+cut('async function axisMorningLiveSettlement(','async function axisMemberMorning(')+'\n({runScheduledResultArchive,YellowRaceLock,axisResultRetryDelay,axisResultDurableLoad,axisMorningLiveSettlement})';
const date='20270102',first=Date.parse('2027-01-02T01:00:00Z'),resultKey='result-archive:v1:'+date;
const times=Array.from({length:12},(_,i)=>new Date(first+i*60000).toISOString());
const jstDateFromUtc=t=>new Date(t.getTime()+32400000).toISOString().slice(0,10).replaceAll('-','');
let now=first+7*60000;
class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
class Storage{
 constructor(map=new Map()){this.map=map;}
 async get(k){return Array.isArray(k)?new Map(k.filter(v=>this.map.has(v)).map(v=>[v,structuredClone(this.map.get(v))])):structuredClone(this.map.get(k));}
 async put(k,v){for(const [id,value] of typeof k==='string'?[[k,v]]:Object.entries(k))this.map.set(id,structuredClone(value));}
 async delete(k){this.map.delete(k);}
}
function make(){
 const map=new Map([['display-timetable:v1:'+date+':1',JSON.stringify({date,venue:1,times})]]);
 const storage=new Storage();let failMirror=false,staleResult=false,mode='ok',calls=[],hold=null,signal=null;
 const kv={get:async k=>k===resultKey&&staleResult?null:map.get(k)??null,put:async(k,v)=>{if(k===resultKey&&failMirror)throw Error('KV down');map.set(k,v);}};
 const fetch=async u=>{const url=new URL(u);if(url.pathname.endsWith('/index')){if(mode==='schedule429'){calls.push('index');return {ok:false,status:429,headers:new Headers({'Retry-After':'1800'})};}return {ok:true,text:async()=>'<a href="/owpc/pc/race/racelist?jcd=01">x</a>'};}const n=Number(url.searchParams.get('rno'));calls.push(n);if(hold)await hold;if(signal)signal();
  if(mode==='429')return {ok:false,status:429,headers:new Headers({'Retry-After':'1800'})};
  if(mode==='403')return {ok:false,status:403,headers:new Headers()};
  return {ok:true,url:mode==='cancelWrongRace'?u.replace('rno='+n+'&','rno=99&'):u,text:async()=>mode==='cancel'||mode==='cancelWrongRace'?'<h3>レース中止</h3>':String(n)};};
 const context=vm.createContext({Date:Clock,URL,Request,Response,AbortSignal,fetch,jstDateFromUtc,reply:(rq,v,status=200)=>new Response(JSON.stringify(v),{status}),validSavedMorningRecord:()=>true,parseOfficialFinishOrder:html=>['pending','cancel','cancelWrongRace'].includes(mode)?{verified:false,reason:'result_rows_incomplete_or_nonstandard'}:mode==='accident'?{verified:false,reason:'official_nonfinish_excluded',excludedBoats:[{boat:6,status:'F'}]}:{verified:true,finishOrder:mode==='conflict'?[2,1,3,4,5,6]:[1,2,3,4,5,6]},axisOfficialSettlement:()=>mode==='accident'?{refundStatus:'yes',payouts:[]}:{refundStatus:'none',payouts:[{combination:mode==='conflict'?'2-1-3':mode==='badpayout'?'1-3-2':'1-2-3',yen:1000}]},axisSettlementShape:()=>({}),parseOfficialResultIdentities:()=>Array.from({length:6},(_,i)=>({boat:i+1})),parseOfficialRaceTraits:()=>({verified:true,kimarite:'逃げ'}),summarizeArchivedRanks:()=>({}),summarizeRacerHistory:()=>({}),summarizeBeforeArchive:()=>({}),console:{log(){},warn(){}}});
 const api=vm.runInContext(code,context),env={MORNING_KV:kv,AXIS_DEPLOYMENT_MODE:'preview'};
 let object=new api.YellowRaceLock({storage},env);
 env.YELLOW_RACE_LOCK={idFromName:n=>{assert.equal(n,'axis6-result-archive:v1');return n;},get:()=>object};
 return {api,env,storage,map,scan:(t=now,today=true,daysAgo=0)=>api.runScheduledResultArchive(env,t,today,null,daysAgo),state:()=>JSON.parse(map.get(resultKey)||'null'),calls,mode:v=>mode=v,fail:v=>failMirror=v,stale:v=>staleResult=v,restart:()=>{object=new api.YellowRaceLock({storage},env);},hold:(p,fn)=>{hold=p;signal=fn;}};
}
// Queue overlapping cron jobs. Even with stale KV reads and object restart, never lose verified races.
const x=make();let resume,firstStarted;const gate=new Promise(r=>resume=r),started=new Promise(r=>firstStarted=r);
x.hold(gate,firstStarted);const a=x.scan(first+7*60000);await Promise.resolve();const b=x.scan(first+8*60000);resume();await started;await Promise.all([a,b]);assert.deepEqual(Object.keys(x.state().records),['1:1','1:2']);
x.stale(true);x.restart();now=first+9*60000;await x.scan();assert.deepEqual(Object.keys(x.state().records),['1:1','1:2','1:3']);assert.deepEqual(x.calls,[1,2,3]);
// Failed KV mirror: durable state survives restart; do not collect further until mirror recovery.
const y=make();now=first+7*60000;y.fail(true);assert.equal((await y.scan()).status,'mirror_pending');assert.equal(y.state(),null);
y.restart();y.fail(false);now+=60000;assert.equal((await y.scan()).status,'mirror_pending');assert.equal(y.calls.length,1);
now+=240000;await y.scan();assert.deepEqual(Object.keys(y.state().records),['1:1','1:2','1:3','1:4','1:5','1:6']);
// No new requests after restriction observed, no retry budget consumed by 429.
const z=make();now=first+12*60000;z.mode('429');const denied=await z.scan();assert.equal(denied.status,'cooldown');assert.equal(z.calls.length,2);assert.equal(denied.deferredCount,4);assert.equal(Object.keys(z.state().attempts).length,0);assert.equal(z.state().resultFailureDetails['1:1'].reason,'http_429');assert.equal(Date.parse(denied.cooldownUntil),now+1800000);
z.restart();now+=60000;assert.equal((await z.scan()).status,'cooldown');assert.equal(z.calls.length,2);assert.equal((await z.scan(now,false,1)).status,'cooldown');assert.equal(z.calls.length,2);
z.mode('ok');now+=1740000;await z.scan();assert.equal(Object.keys(z.state().records).length,12);assert.equal(Object.keys(z.state().resultFailureDetails).length,0);
// 403 and HTTP-date Retry-After.
const w=make();now=first+7*60000;w.mode('403');assert.equal(Date.parse((await w.scan()).cooldownUntil),now+1800000);
assert.equal(w.api.axisResultRetryDelay({status:429,headers:new Headers({'Retry-After':new Date(now+2400000).toUTCString()})},now),2400000);
// Due boundary, pending result, retry reason, accident exclusion.
const q=make();now=first+6*60000;await q.scan();assert.equal(q.calls.length,0);now+=60000;q.mode('pending');await q.scan();assert.equal(q.state().resultFailureDetails['1:1'].reason,'result_rows_incomplete_or_nonstandard');assert.equal(q.state().attempts['1:1'],1);
now+=60000;await q.scan();assert.equal(q.calls.filter(n=>n===1).length,1);
now+=240000;q.mode('accident');await q.scan();assert(q.state().exclusions['1:1']);assert(!q.state().records['1:1']);assert(!q.state().resultFailureDetails['1:1']);
// Jan 02 preview: retry only unpublished results at two minutes for the first three retries.
const fast=make();now=first+7*60000;fast.mode('pending');await fast.scan();
const retry1=fast.state().resultRetryV2['1:1'];assert.equal(retry1.firstTodayAt,new Date(now).toISOString());assert.equal(retry1.firstTodayScheduledAt,new Date(now).toISOString());assert.equal(Date.parse(fast.state().resultFailureDetails['1:1'].retryAt),now+120000);
now+=60000;await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,1);
now+=60000;await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,2);
now+=120000;await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,3);
now+=120000;await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,4);assert.equal(Date.parse(fast.state().resultFailureDetails['1:1'].retryAt),now+300000);
now+=120000;await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,4);
now+=180000;fast.mode('ok');await fast.scan();assert.equal(fast.calls.filter(n=>n===1).length,5);assert(fast.state().records['1:1']);assert.equal(fast.state().resultRetryV2['1:1'].firstTodayAt,retry1.firstTodayAt);
// Existing historical/legacy behavior, retry caps, request budgets and 429 guards remain covered.
// A missing display timetable must not make a verified official deadline inaccessible.
const f=make();now=first+6*60000;f.map.delete('display-timetable:v1:'+date+':1');
f.map.set('before-archive:v1:'+date,JSON.stringify({date,venues:[1],deadlines:{'1:1':{date,venue:1,race:1,deadlineAt:times[0]},'1:2':{date,venue:1,race:2,deadlineAt:times[1]},'1:3':{date:'20270101',venue:1,race:3,deadlineAt:times[0]}}}));
f.map.set('morning:'+date,JSON.stringify({date,venues:[1],records:[{date,venue:1,race:1,deadlineAt:new Date(first+60000).toISOString()}]}));
await f.scan();assert.equal(f.calls.length,0);assert(f.state().deadlineUnverified.includes('1:3'));
now+=60000;await f.scan();assert.deepEqual(f.calls,[1]);now+=60000;await f.scan();assert.deepEqual(f.calls,[1,2]);
// Discovery can be rate limited before any race is identified.
const g=make();now=first+7*60000;g.mode('schedule429');const blocked=await g.scan();assert.equal(blocked.status,'cooldown');assert.equal(blocked.reason,'schedule_http_429');assert.equal(blocked.stage,'venue_discovery');assert.deepEqual(g.calls,['index']);
g.restart();now+=60000;assert.equal((await g.scan()).status,'cooldown');assert.deepEqual(g.calls,['index']);now+=1740000;g.mode('ok');await g.scan();assert.equal(Object.keys(g.state().records).length,12);
// Explicit race-specific cancellation is archived once; a redirected or mismatched race is not.
const c=make();now=first+20*60000;c.mode('cancel');const cancelled=await c.scan();assert.equal(cancelled.status,'completed');assert.equal(Object.keys(c.state().exclusions).length,12);assert.equal(c.state().verifiedCount,0);assert(c.state().exclusions['1:1'].cancelled);assert.deepEqual(c.state().exclusions['1:1'].payouts,[]);assert(!c.state().settlementFailureDetails['1:1']);const cancelledCalls=c.calls.length;now+=300000;await c.scan();assert.equal(c.calls.length,cancelledCalls);
const wrong=make();now=first+7*60000;wrong.mode('cancelWrongRace');await wrong.scan();assert(!wrong.state().exclusions['1:1']);assert.equal(wrong.state().resultFailureDetails['1:1'].reason,'result_rows_incomplete_or_nonstandard');
// A cached display timetable is not allowed to override an official extension or advancement.
const live=make();now=first+7*60000;live.map.set('before-archive:v1:'+date,JSON.stringify({date,venues:[1],deadlines:{'1:1':{date,venue:1,race:1,deadlineAt:new Date(first+30*60000).toISOString()},'1:2':{date,venue:1,race:2,deadlineAt:times[0]}}}));await live.scan();assert.deepEqual(live.calls,[2]);now=first+37*60000;await live.scan();assert(live.calls.includes(1));
// All official exclusions are settled but not counted as verified finishes.
const h=make();now=first+20*60000;h.mode('accident');const settled=await h.scan();assert.equal(settled.status,'completed');assert.equal(h.state().verifiedCount,0);assert.equal(Object.keys(h.state().exclusions).length,12);
// A payout with an incorrect combination is not settled and is eligible for repair.
const k=make();now=first+20*60000;k.mode('badpayout');await k.scan();assert.equal(k.state().lastScan.payoutKnown,0);assert.equal(k.state().settlementFailureDetails['1:1'].reason,'payout_order_mismatch');
const original=k.state().records['1:1'].finishOrder;
k.mode('conflict');now+=300000;await k.scan();assert.deepEqual(k.state().records['1:1'].finishOrder,original);assert.equal(k.state().settlementFailureDetails['1:1'].reason,'settlement_finish_order_conflict');
// Recovery retries are spaced; a conflicting result must not overwrite the stored finish.
const calls1=k.calls.length;k.mode('ok');now+=60000;await k.scan();assert.equal(k.calls.length-calls1,4);assert.equal(k.state().records['1:1'].payouts[0].combination,'1-3-2');
now+=240000;await k.scan();now+=300000;await k.scan();assert.deepEqual(k.state().records['1:1'].finishOrder,original);assert.equal(k.state().records['1:1'].payouts[0].combination,'1-2-3');assert(!k.state().settlementFailureDetails['1:1']);
// After the current-day recovery budget is exhausted, the historical scan gets a separate bounded budget.
const j=make();now=first+20*60000;j.mode('badpayout');await j.scan();for(let i=0;i<9;i++){now+=300000;await j.scan();}
assert.equal(j.state().settlementRecoveryV4['1:1'].today,3);assert.equal(j.state().settlementFailureDetails['1:1'].reason,'payout_order_mismatch');
const exhausted=j.calls.length;now+=300000;await j.scan();assert.equal(j.calls.length,exhausted);
now+=86400000;j.mode('ok');await j.scan(now,false,1);assert.equal(j.state().settlementRecoveryV4['1:1'].history,1);assert.equal(j.state().records['1:1'].payouts[0].combination,'1-2-3');
// Interactive settlement fallback should not fetch upstream during an active cooldown.
const ui=make();now=first+20*60000;ui.map.set('morning:'+date,JSON.stringify({date,records:[{date,venue:1,race:1,collectionPhase:'morning_08',deadlineAt:times[0]}]}));ui.map.set('axis6-result-cooldown:v1',JSON.stringify({until:now+900000,reason:'http_429'}));
const uiResp=await ui.api.axisMorningLiveSettlement(new Request('https://example.invalid'),ui.env,date,'1:1');assert.equal((await uiResp.json()).reason,'result_upstream_cooldown');assert.equal(ui.calls.length,0);
// Missing lock must fail closed.
const no=await q.api.runScheduledResultArchive({MORNING_KV:q.env.MORNING_KV},now,true);assert.equal(no.status,'lock_unavailable');
assert(src.includes('Date.parse(effective)+7*60000<=scheduledTime'));assert(src.includes("d-Date.now()>900000"));assert(src.includes("axisMorningSortControl(root,head)"));
console.log('AXIS6 result archive PASS: serialized concurrent cron, stale KV/restart, failed mirror recovery, 429/403 + Retry-After, historical cooldown, retries, cutoff+7, accident exclusion, missing-lock fail closed, verified deadline fallback, discovery cooldown, excluded completion, payout mismatch repair, conflict preservation, bounded historical recovery, UI cooldown');
