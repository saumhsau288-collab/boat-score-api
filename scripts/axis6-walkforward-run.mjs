import assert from 'node:assert/strict';
import {collect} from './axis6-walkforward-archive.mjs';
import {evaluate} from './axis6-walkforward-core.mjs';
import {models} from './axis6-walkforward-models.mjs';
const {TOKEN,ACCOUNT,KV}=process.env;
assert.ok(TOKEN,'Missing archive read token');assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const rawKV={async get(key){const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/'+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});if(r.status===404)return null;if(!r.ok)throw Error('Archive HTTP '+r.status);return r.text();}};
const kv={async get(key){for(let attempt=0;;attempt++){try{return await rawKV.get(key);}catch(e){if(attempt>=3||(!['TypeError','TimeoutError'].includes(e.name)&&!/^Archive HTTP (429|5\d\d)$/.test(e.message)))throw e;await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));}}}};
const dates=process.argv.slice(2);assert.ok(dates.length>=4&&dates.every(d=>/^20\d{6}$/.test(d)));
const {rows,coverage}=await collect(kv,dates);
console.log('AXIS_ARCHIVE_COVERAGE '+JSON.stringify(coverage));
assert.ok(rows.length,'No eligible historical races');
const result=evaluate(rows,models);
console.log('AXIS_WALKFORWARD '+JSON.stringify(result));
assert.ok(result.total.length,'No common eligible test races');

const {readResultTraits}=await import('./axis6-result-traits.mjs');
for(const date of dates){
 const records=await readResultTraits(kv,date);
 const counts={date,races:records.length,identity:0,course:0,kimarite:0,linkedWinner:0,methods:{}};
 for(const r of records){counts.identity+=+r.quality.identity;counts.course+=+r.quality.course;counts.kimarite+=+r.quality.kimarite;counts.linkedWinner+=+(r.quality.kimarite&&r.players[0].racerId!==null);if(r.kimarite)counts.methods[r.kimarite]=(counts.methods[r.kimarite]??0)+1;}
 console.log('AXIS_RESULT_TRAITS '+JSON.stringify(counts));
}
