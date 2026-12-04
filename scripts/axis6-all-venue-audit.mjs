import assert from 'node:assert/strict';
import {readArchiveIndex} from './axis6-archive-index.mjs';
export function summarize(rows,records){
 const byRace=new Map(records.map(r=>[r.race,r]));
 assert.equal(records.length,12);assert.equal(byRace.size,12);
 const out={expected:rows.length,morning:0,before:0,results:0,excluded:0,players:0,yellowPair:0,independentG:0,embeddedG:0,stateMismatch:0,pending:0,baseUnavailable:0};
 for(const r of rows){
  const x=byRace.get(r.race);assert.ok(x,'Missing audited slot');
  out.morning+=Number(!!r.morning);out.before+=Number(!!r.before);out.results+=Number(!!r.result);out.excluded+=Number(!!r.exclusion);out.players+=Object.keys(r.players).length;
  out.yellowPair+=Number(x.yellowPairDurable==='present'||x.yellowPairKV==='present');
  out.independentG+=Number(x.independentDurable==='saved'||x.independentKV==='saved');
  out.embeddedG+=Number(x.pairDurable==='saved'||x.pairKV==='saved');
  out.stateMismatch+=Number(['independent','pair','yellowPair'].some(k=>x[k+'Durable']!==x[k+'KV']));
  out.pending+=Number(x.independentMirrorPending===true||x.pairMirrorPending===true);
  out.baseUnavailable+=Number(['independentDurable','independentKV','pairDurable','pairKV'].some(k=>x[k]==='baseUnavailable'));
 }
 return out;
}
if(process.argv.includes('--self-test')){
 const rows=[{race:1,morning:null,before:{},result:{},players:{}}];
 const records=Array.from({length:12},(_,i)=>({race:i+1,yellowPairDurable:i===0?'present':'absent',yellowPairKV:'absent',independentDurable:i===0?'baseUnavailable':'absent',independentKV:'absent',pairDurable:'absent',pairKV:'absent'}));
 const s=summarize(rows,records);assert.equal(s.expected,1);assert.equal(s.yellowPair,1);assert.equal(s.baseUnavailable,1);assert.equal(s.stateMismatch,1);assert.equal(s.independentG,0);assert.throws(()=>summarize(rows,records.slice(1)));console.log('AXIS_ALL_VENUE_FIXTURE passed');
}else{
 const {TOKEN,ACCOUNT,KV,CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET}=process.env;
 assert.ok(TOKEN&&CF_ACCESS_CLIENT_ID&&CF_ACCESS_CLIENT_SECRET);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
 const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
 const kv={async get(key){const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});if(r.status===404){await r.body?.cancel();return null;}if(!r.ok)throw Error('KV HTTP '+r.status);return r.text();}};
 const origin='https://boat-score-2-preview.saumh-sau-288.workers.dev';
 const validG=new Set(['absent','invalid','noG','baseMismatch','baseUnavailable','saved']),validYellow=new Set(['present','absent','invalid']);
 let incomplete=0;
 for(const date of ['20261202','20261203','20261204']){
  const index=await readArchiveIndex(kv,date),morning=JSON.parse(await kv.get('morning:'+date)||'null');
  const venues=[...new Set([...(morning?.venues||[]),...Object.keys(index.venues).map(Number)])].filter(v=>Number.isInteger(v)&&v>=1&&v<=24).sort((a,b)=>a-b);
  assert.ok(venues.length,'No archived venue coverage');
  const total={};let checked=0;const unavailable=[];
  for(const venue of venues){
   try{
    const u=new URL('/api/research/g-storage-audit',origin);u.searchParams.set('date',date);u.searchParams.set('venue',String(venue));u.searchParams.set('scope','all_slots');
    const r=await fetch(u,{headers:{'CF-Access-Client-Id':CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':CF_ACCESS_CLIENT_SECRET,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error('HTTP '+r.status);
    const d=await r.json();assert.ok(d.date===date&&d.venue===venue&&d.scope==='all_slots'&&d.status==='ok'&&Array.isArray(d.records),'All-slot deployment required');
    assert.ok(d.records.every(x=>Number.isInteger(x.race)&&x.race>=1&&x.race<=12&&['independentDurable','independentKV','pairDurable','pairKV'].every(k=>validG.has(x[k]))&&['yellowPairDurable','yellowPairKV'].every(k=>validYellow.has(x[k]))));
    const rows=Array.from({length:12},(_,i)=>index.venues[venue]?.races[i+1]||{race:i+1,players:{}});
    const s=summarize(rows,d.records);for(const [k,v] of Object.entries(s))total[k]=(total[k]||0)+v;checked++;
    console.log('AXIS_ALL_VENUE '+JSON.stringify({date,venue,...s}));
   }catch(e){unavailable.push(venue);console.log('AXIS_ALL_VENUE_UNAVAILABLE '+JSON.stringify({date,venue}));}
  }
  incomplete+=unavailable.length;
  console.log('AXIS_ALL_DAY '+JSON.stringify({date,archivedVenues:venues.length,checked,unavailable,...total,scope:'archived_venues_only',yellowMeaning:'pair_presence_not_ticket_validation'}));
 }
 if(incomplete)process.exitCode=1;
}
