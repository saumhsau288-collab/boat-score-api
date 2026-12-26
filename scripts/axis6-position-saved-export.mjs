// Read-only paired historical diagnostic. No changes to live forecasts or KV.
// Reconstructed prior-day official result evidence is NOT point-in-time captured evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
async function get(key){
 for(let n=0;n<3;n++){
  try {const r=await fetch(root+encodeURIComponent(key),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
   if(r.status===404)return null;if(!r.ok)throw Error('Archive read HTTP '+r.status);return await r.json();
  }catch(e){if(n===2)throw e;await new Promise(r=>setTimeout(r,500*(n+1)));}
 }
}
const temp=new URL('../.axis-grade-compare-'+randomUUID()+'.mjs',import.meta.url);
writeFileSync(temp,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement};',{flag:'wx'});
let w;try{w=await import(temp);}finally{unlinkSync(temp);}
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(String)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));

const records=[],days=[],now=Date.now();
for(let d=21;d<=25;d++){
 const date='202612'+d,day={date,status:'pending',groups:{}};days.push(day);
 const [state,rawMain,rawTrial,archive]=await Promise.all(['morning:','axis-pair-batch:v1:','g2-payout-trial:v1:','result-archive:v1:'].map(p=>get(p+date)));
 if(state?.date!==date||!Array.isArray(state.records)||!rawMain||!rawTrial||archive?.date!==date){day.status='missing';continue;}
 const pair=w.axisPairBatchRead(rawMain,state.records,date,now);
 const morning=w.axisG2MorningRows(state.records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
 const trial=pair&&w.axisFocusRead(rawTrial,date,morning,pair,state.records,now);
 if(!trial){day.status='invalid_saved';continue;}
 const by=new Map();for(const m of state.records){const k=m.venue+':'+m.race;by.set(k,by.has(k)?null:m);}
 for(const [category,list] of Object.entries({main:pair.rows,hole:trial.groups.single,chaos:trial.groups.combined})){
  day.groups[category]={selected:list.length};
  for(const p of list){
   const m=by.get(p.venue+':'+p.race),pred=category==='main'?p:p.forecast;
   const row={date,venue:p.venue,race:p.race,category,status:'invalid_card'};records.push(row);
   if(!m||!valid(pred?.orders,10))continue;
   row.saved=pred.orders;
   const q=w.axisNewResearchSettlement(pred,m,archive,date,now);
   row.status=q.status;
   if(q.status!=='settled')continue;
   if(!valid([q.actual],1)){row.status='invalid_result';continue;}
   row.actual=q.actual;row.payout=q.payout;
   const racers=m.raceCard?.racers;
   if(!Array.isArray(racers)||racers.length!==6||new Set(racers.map(v=>v.boat)).size!==6||new Set(racers.map(v=>String(v.racerId))).size!==6||!racers.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6&&/^\d{4}$/.test(String(v.racerId)))){row.identityStatus='missing';continue;}
   row.identities=racers.slice().sort((a,b)=>a.boat-b.boat).map(v=>String(v.racerId));
   row.identityStatus='valid';
  }
 }
 day.status='read';
}
const report={version:'axis6_saved_position_export_v1',readAt:new Date().toISOString(),days,records};
mkdirSync('results/position-saved',{recursive:true});
writeFileSync('results/position-saved/saved.json',JSON.stringify(report,null,2)+'\n');
console.log('SAVED_POSITION_EXPORT '+JSON.stringify({days,records:records.length}));
