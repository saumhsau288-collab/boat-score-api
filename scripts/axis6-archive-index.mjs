// Read-only derived archive index. Never writes KV or reconstructs predictions.
import assert from 'node:assert/strict';
const validDate=d=>typeof d==='string'&&/^20\d{6}$/.test(d)&&(()=>{const t=new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00Z');return Number.isFinite(+t)&&t.toISOString().slice(0,10).replace(/-/g,'')===d;})();
const boatOK=n=>Number.isInteger(n)&&n>=1&&n<=6;
const slotOK=(v,r)=>Number.isInteger(v)&&v>=1&&v<=24&&Number.isInteger(r)&&r>=1&&r<=12;
const orderOK=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(boatOK);
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
function timed(x,date){const c=Date.parse(x?.capturedAt),d=Date.parse(x?.deadlineAt);return Number.isFinite(c)&&Number.isFinite(d)&&c<d&&day(c)===date&&day(d)===date;}
export function buildArchiveIndex(date,morning,before,results){
 if(!validDate(date))throw Error('Invalid archive date');
 for(const s of [morning,before,results])if(s!=null&&s.date!==date)throw Error('Archive date mismatch');
 const venues={},racers={},warnings=[];
 const slot=(v,r)=>{if(!slotOK(v,r))return null;const venue=venues[v]??={venue:v,races:{}};return venue.races[r]??={date,venue:v,race:r,players:{},morning:null,before:null,partial:null,result:null,exclusion:null};};
 const idOK=x=>x?.date===date&&slotOK(x.venue,x.race);
 for(const s of [morning,before,results])for(const v of Array.isArray(s?.venues)?s.venues:[])if(slotOK(v,1))for(let r=1;r<=12;r++)slot(v,r);
 const grouped=new Map();
 for(const x of Array.isArray(morning?.records)?morning.records:[])if(idOK(x)){const k=x.venue+':'+x.race;const a=grouped.get(k)||[];a.push(x);grouped.set(k,a);}
 for(const [k,a] of grouped){
  const x=a[0],s=slot(x.venue,x.race);
  if(a.length!==1){warnings.push({race:k,reason:'duplicate_morning'});continue;}
  s.morning=x;
  const stats=x.raceCard?.statsByBoat;
  if(!(x.ready===true&&x.officialVerified===true&&x.statsVerified===true&&timed(x,date)&&orderOK(stats?.map(y=>y.boat))))continue;
  const ids=stats.map(y=>String(y.racerId??''));
  if(ids.some(y=>!/^\d{4}$/.test(y))||new Set(ids).size!==6){warnings.push({race:k,reason:'invalid_racer_identity'});continue;}
  for(const y of stats){const racerId=String(y.racerId);const scores=Array.isArray(x.rankedScores)?x.rankedScores.filter(z=>z.boat===y.boat):[];s.players[y.boat]={boat:y.boat,racerId,stats:y,score:scores.length===1&&Number.isFinite(scores[0].score)?scores[0].score:null};(racers[racerId]??=[]).push({date,venue:x.venue,race:x.race,boat:y.boat});}
 }
 for(const [kind,source] of [['before',before?.records],['result',results?.records],['exclusion',results?.exclusions]])for(const [k,x] of Object.entries(source||{})){
  if(!idOK(x)||k!==x.venue+':'+x.race){warnings.push({race:k,reason:'identity_mismatch_'+kind});continue;}
  const s=slot(x.venue,x.race);
  if(kind==='result'&&!(x.verified===true&&orderOK(x.finishOrder))){warnings.push({race:k,reason:'unverified_result'});continue;}
  s[kind]=x;
 }
 for(const [k,x] of Object.entries(before?.partialRecords||{})){const m=/^(\d+):(\d+)$/.exec(k);if(m&&slotOK(+m[1],+m[2])&&k===+m[1]+':'+ +m[2])slot(+m[1],+m[2]).partial=x;}
 for(const v of Object.values(venues))for(const s of Object.values(v.races))if(s.result&&s.exclusion){warnings.push({race:s.venue+':'+s.race,reason:'result_exclusion_conflict'});s.result=null;}
 return {version:1,date,venues,racers,warnings};
}
export async function readArchiveIndex(kv,date){
 if(!validDate(date))throw Error('Invalid archive date');
 const states=await Promise.all(['morning:','before-archive:v1:','result-archive:v1:'].map(async p=>{const raw=await kv.get(p+date);return raw===null?null:JSON.parse(raw);}));
 return buildArchiveIndex(date,...states);
}
// Inspect one race at a time to bound KV reads; do not treat absent mirrors as absent durable records.
export async function linkSavedPredictions(kv,index,venue,race){
 const s=index?.venues?.[venue]?.races?.[race];
 if(!s||!slotOK(venue,race)||!validDate(index.date))throw Error('Unknown race');
 const date=index.date,id=date+':'+venue+':'+race;
 const read=async key=>{const raw=await kv.get(key);return raw===null?null:JSON.parse(raw);};
 const [pair,g]=await Promise.all([read('yellow-final:v2:'+id+':pair'),read('research-g:v1:'+id)]);
 const identity=p=>p?.date===date&&p.venue===venue&&p.race===race;
 const timestamp=p=>{const b=Date.parse(p?.morningCapturedAt),t=Date.parse(p?.savedAt),d=Date.parse(p?.deadlineAt);return Number.isFinite(b)&&Number.isFinite(t)&&Number.isFinite(d)&&b<=t&&t<d&&day(b)===date&&day(t)===date&&day(d)===date;};
 const yellowOK=(p,mode)=>identity(p)&&timestamp(p)&&p.mode===mode&&Array.isArray(p.picks?.main)&&p.picks.main.length===10&&Array.isArray(p.picks?.upset)&&p.picks.upset.length===4;
 const base=pair?.base?.baseSource==='official_fallback'?pair.base:s.morning;
 const matches=(p,b)=>identity(b)&&p.morningCapturedAt===b.capturedAt&&Date.parse(p.deadlineAt)===Date.parse(b.deadlineAt);
 const pairOK=Array.isArray(pair?.snapshots)&&pair.snapshots.length===2&&pair.snapshots.every((p,i)=>yellowOK(p,i)&&matches(p,base)&&p.manualRevision===(pair.manual?.revision??null));
 let yellow=pairOK?pair.snapshots:[null,null],yellowSource=pairOK?'pair':'none';
 if(!pairOK&&!pair){
  const legacy=await Promise.all([0,1].map(i=>read('yellow-final:v2:'+id+':'+i)));
  if(legacy.every((p,i)=>yellowOK(p,i)&&matches(p,s.morning))&&(legacy[0].manualRevision??null)===(legacy[1].manualRevision??null)){yellow=legacy;yellowSource='legacy';}
 }
 const gOK=identity(g)&&timestamp(g)&&matches(g,s.morning)&&g.prediction&&typeof g.prediction==='object';
 const linked={yellow,g:gOK?g:null,yellowSource,yellowStatus:yellowSource!=='none'?'linked':pair?'unverified':'not_linked',gStatus:gOK?'linked':g?'unverified':'mirror_not_found',storage:'kv_mirror_only',validation:'identity_timestamp_structure_only'};
 s.savedPredictions=linked;
 return linked;
}
export async function selfTest(){
 const date='20261204',base={date,venue:21,race:1},stats=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4001+i)}));
 const m={date,venues:[21],records:[{...base,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z',raceCard:{statsByBoat:stats},rankedScores:stats.map(x=>({boat:x.boat,score:50}))}]};
 const f={date,records:{'21:1':{...base,verified:true,finishOrder:[1,2,3,4,5,6]}}};
 const a=buildArchiveIndex(date,m,null,f);
 assert.equal(Object.keys(a.venues[21].races).length,12);
 assert.equal(a.venues[21].races[1].players[1].racerId,'4001');
 assert.equal(a.racers['4001'][0].race,1);
 assert.equal(a.venues[21].races[1].result.finishOrder[0],1);
 assert.equal(a.venues[21].races[2].result,null);
 assert.equal(buildArchiveIndex(date,{...m,records:[...m.records,...m.records]},null,f).racers['4001'],undefined);
 assert.equal(buildArchiveIndex(date,m,null,{date,records:{'21:2':f.records['21:1']}}).venues[21].races[1].result,null);
 assert.throws(()=>buildArchiveIndex('20260230',null,null,null));
 assert.throws(()=>buildArchiveIndex(date,{date:'20261203'},null,null));
 const k='20261204:21:1',prefix='yellow-final:v2:'+k+':';
 const snapshot={...base,morningCapturedAt:m.records[0].capturedAt,deadlineAt:m.records[0].deadlineAt,savedAt:'2026-12-04T00:30:00Z',manualRevision:null,picks:{main:Array(10).fill('1-2-3'),upset:Array(4).fill('1-3-2')}};
 const pair={snapshots:[{...snapshot,mode:0},{...snapshot,mode:1}]};
 const g={...snapshot,prediction:{fixture:true}};
 const data=new Map([[prefix+'pair',pair],['research-g:v1:'+k,g]]);
 const reads=[];const kv={async get(key){reads.push(key);return data.has(key)?JSON.stringify(data.get(key)):null;}};
 let linked=await linkSavedPredictions(kv,a,21,1);
 assert.equal(linked.yellowSource,'pair');assert.equal(linked.gStatus,'linked');assert.equal(reads.length,2);
 assert.equal(a.venues[21].races[1].savedPredictions,linked);
 data.set(prefix+'pair',{snapshots:[pair.snapshots[0],{...pair.snapshots[1],race:2}]});
 data.set('research-g:v1:'+k,{...g,savedAt:g.deadlineAt});
 linked=await linkSavedPredictions(kv,a,21,1);
 assert.equal(linked.yellowStatus,'unverified');assert.equal(linked.gStatus,'unverified');
 data.delete(prefix+'pair');data.delete('research-g:v1:'+k);data.set(prefix+'0',pair.snapshots[0]);data.set(prefix+'1',pair.snapshots[1]);
 linked=await linkSavedPredictions(kv,a,21,1);
 assert.equal(linked.yellowSource,'legacy');assert.equal(linked.gStatus,'mirror_not_found');
 data.set(prefix+'1',{...pair.snapshots[1],manualRevision:'different'});
 assert.equal((await linkSavedPredictions(kv,a,21,1)).yellowStatus,'not_linked');
 await assert.rejects(()=>linkSavedPredictions(kv,a,24,1),/Unknown race/);
 console.log('AXIS_ARCHIVE_INDEX_FIXTURE passed');
}
if(process.argv.includes('--self-test'))await selfTest();
