// Preview-only live audit. All Cloudflare operations are GET; no forecast is generated or written.
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync,unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { positionSelectionRead } from './axis6-position-selection.mjs';
const {ACCOUNT,TOKEN,KV,CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET}=process.env;
assert.ok(/^[a-f0-9]{32}$/i.test(ACCOUNT||'')&&/^[a-f0-9]{32}$/i.test(KV||'')&&TOKEN&&CF_ACCESS_CLIENT_ID&&CF_ACCESS_CLIENT_SECRET,'Missing preview credentials');
const now=Date.now(),jst=new Date(now+9*3600000),today=jst.toISOString().slice(0,10).replaceAll('-','');
const date=process.env.AUDIT_DATE||today;
assert.ok(/^20[0-9]{6}$/.test(date)&&date>='20261227'&&date<=today,'Invalid audit date');
const freezeEnd=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:15:00+09:00');
assert.ok(Number.isFinite(freezeEnd),'Invalid calendar date');
const key='axis6-position-selection:shadow:v1:'+date;
const base='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
async function get(k) {
 const r=await fetch(base+encodeURIComponent(k),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(25000)});
 if(r.status===404)return null;
 assert.ok(r.ok,'KV read HTTP '+r.status);return await r.text();
}
const host='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const auth={'CF-Access-Client-Id':CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':CF_ACCESS_CLIENT_SECRET};
async function api(path,authenticated=true){
 const r=await fetch(host+path,{method:'GET',headers:authenticated?auth:{},redirect:'manual',signal:AbortSignal.timeout(60000)});
 let data=null;if((r.headers.get('content-type')||'').includes('application/json'))data=await r.json();else await r.body?.cancel();
 return {http:r.status,data};
}
const [raw,m,a,version,anon]=await Promise.all([get(key),get('morning:'+date),get('result-archive:v1:'+date),api('/api/version'),api('/api/version',false)]);
assert.equal(version.http,200,'Preview auth failed');assert.ok([302,303,307,308,401,403].includes(anon.http),'Anonymous access not blocked');
const morning=JSON.parse(m||'null'),archive=JSON.parse(a||'null');
const records=morning?.date===date&&Array.isArray(morning.records)?morning.records:[];
const report={date,jst:jst.toISOString().slice(0,19),previewHTTP:version.http,anonymousHTTP:anon.http,morningRecords:records.length,morning08:records.filter(r=>r.collectionPhase==='morning_08'&&r.ready===true&&r.officialVerified===true&&r.statsVerified===true).length,venues:morning?.venues?.length??0,resultRecords:Object.keys(archive?.records||{}).length};
const live=await api('/api/morning/snapshot?date='+date);
report.snapshotHTTP=live.http;
if(live.http===200)assert.equal(live.data?.date,date,'Live snapshot date mismatch');
const shown=live.data?.g2MorningView?.positionSelection??null;
if(!raw){
 report.status=now<freezeEnd?'awaiting_freeze':'missing_after_freeze';
 report.liveSelectionPresent=!!shown;
 console.log('POSITION_LIVE_AUDIT '+JSON.stringify(report));
 assert.ok(!shown,'Live view shows a selection without a stored snapshot');
 assert.ok(now<freezeEnd,'Snapshot missing after freeze window');
 assert.ok([200,404].includes(live.http),'Live snapshot unavailable');
 process.exit(0);
}
const saved=positionSelectionRead(JSON.parse(raw),date,Date.now());
assert.ok(saved,'Stored selection failed canonical validation');
const temp=new URL('../.axis-position-audit-'+randomUUID()+'.mjs',import.meta.url);
writeFileSync(temp,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPositionSelectionResultView};',{flag:'wx'});
let worker;try{worker=await import(temp);}finally{unlinkSync(temp);}
const view=await worker.axisPositionSelectionResultView({MORNING_KV:{get:async k=>{assert.equal(k,key);return raw;}}},date,archive,Date.now());
assert.ok(view,'Canonical display rejected stored snapshot');
const orderKey=v=>JSON.stringify(v.rows.map(r=>[r.rank,r.venue,r.race,r.orders]));
assert.equal(orderKey(view),orderKey(saved),'Canonical view differs from storage');
assert.equal(view.rows.length,Math.min(saved.eligible,20));
assert.ok(view.rows.every(r=>r.orders.length===10&&new Set(r.orders.map(String)).size===10&&!Object.hasOwn(r,'input')));
const tally=rows=>({selected:rows.length,settled:rows.filter(r=>r.status==='settled').length,hit:rows.filter(r=>r.matched===true).length,excluded:rows.filter(r=>r.status==='excluded').length});
assert.deepEqual(view.strict,tally(view.rows.slice(0,10)));assert.deepEqual(view.selection,tally(view.rows));
assert.ok(view.rows.every(r=>r.status==='settled'?typeof r.matched==='boolean':r.matched===null),'Unsettled result incorrectly counted');
Object.assign(report,{status:'validated_storage',savedAt:saved.savedAt,eligible:saved.eligible,collectionComplete:saved.collectionComplete,strict:view.strict,selection:view.selection,liveSelectionPresent:!!shown});
if(shown){
 assert.equal(shown.savedAt,saved.savedAt);assert.equal(orderKey(shown),orderKey(saved),'Live API differs from stored forecasts');
 assert.deepEqual(shown.strict,tally(shown.rows.slice(0,10)));assert.deepEqual(shown.selection,tally(shown.rows));
 report.status='validated_live_api';
}
console.log('POSITION_LIVE_AUDIT '+JSON.stringify(report));
assert.equal(live.http,200,'Live snapshot request failed');assert.ok(shown,'Live snapshot missing position selection');
