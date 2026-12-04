import assert from 'node:assert/strict';
import {readArchiveIndex} from './axis6-archive-index.mjs';
const {TOKEN,ACCOUNT,KV}=process.env;
assert.ok(TOKEN);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const kv={async get(key){const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});if(r.status===404){await r.body?.cancel();return null;}if(!r.ok){await r.body?.cancel();throw Error('Archive read HTTP '+r.status);}return r.text();}};
for(const date of ['20261202','20261203','20261204']){
 const index=await readArchiveIndex(kv,date);
 const venues=Object.values(index.venues).map(v=>{const rows=Object.values(v.races);return {venue:v.venue,races:rows.length,morning:rows.filter(r=>r.morning).length,before:rows.filter(r=>r.before).length,partial:rows.filter(r=>r.partial).length,results:rows.filter(r=>r.result).length,excluded:rows.filter(r=>r.exclusion).length,identifiedPlayers:rows.reduce((n,r)=>n+Object.keys(r.players).length,0)};});
 console.log('AXIS_ARCHIVE_LIVE '+JSON.stringify({date,venues,uniqueRacers:Object.keys(index.racers).length,warnings:index.warnings,empty:venues.length===0}));
}
