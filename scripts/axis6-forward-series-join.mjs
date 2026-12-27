import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readArchiveIndex} from './axis6-archive-index.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const date=process.argv[2];
assert.match(date||'',/^20\d{6}$/);
assert.ok(date>='20261226');
const directory=process.argv[3]||'fresh';
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const kv={async get(key){const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===404)return null;if(!r.ok)throw Error('KV HTTP '+r.status);return r.text();}};
const official=JSON.parse(await fs.readFile('annual/axis6-official-index.json','utf8'));
const k=JSON.parse(await fs.readFile(directory+'/course-results.json','utf8'));
assert.deepEqual(k.dates,[date]);
const source='https://www.boatrace.jp/owpc/pc/race/index?hd='+date;
const response=await fetch(source,{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(20000)});
assert.ok(response.ok,'grade HTTP '+response.status);
const html=await response.text();assert.ok(html.length<2000000);
const grades={},candidates={},conflicts=new Set();
const gradeMap={'is-SGa':'SG','is-G1a':'PG1','is-G1b':'G1','is-G2b':'G2','is-G3b':'G3','is-ippan':'GENERAL'};
for(const [block] of html.matchAll(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/gi)){
 const venues=[...new Set([...block.matchAll(/(?:[?&]|&amp;)jcd=(\d{1,2})\b/g)].map(m=>Number(m[1])))];
 const dates=[...new Set([...block.matchAll(/(?:[?&]|&amp;)hd=(\d{8})\b/g)].map(m=>m[1]))];
 if(venues.length!==1||dates.length!==1||dates[0]!==date||venues[0]<1||venues[0]>24)continue;
 const tokens=[...new Set([...block.matchAll(/<td\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)].flatMap(m=>m[1].split(/\s+/)).filter(x=>Object.hasOwn(gradeMap,x)))];
 if(tokens.length!==1){conflicts.add(venues[0]);continue;}
 (candidates[venues[0]]??=[]).push(gradeMap[tokens[0]]);
}
for(const [v,labels] of Object.entries(candidates))if(labels.length===1&&!conflicts.has(Number(v)))grades[v]=labels[0];
const a=await readArchiveIndex(kv,date);
const counts={officialNormal:k.raceRecords.length,gradeKnown:0,general:0,matched:0,excluded:{}};
const reject=reason=>counts.excluded[reason]=(counts.excluded[reason]||0)+1;
const rows=[];
for(const r of k.raceRecords){
 if(grades[r.venue])counts.gradeKnown++;
 if(grades[r.venue]!=='GENERAL'){reject('grade_not_general_or_unknown');continue;}
 counts.general++;
 const s=a.venues[r.venue]?.races[r.race];
 if(!s?.result||s.result.refundStatus!=='none'||!s.morning||s.exclusion){reject('archive_missing_or_excluded');continue;}
 const verified=r.rows.length===6&&r.rows.every(([f,b,c,id])=>s.players[b]?.racerId===String(id)&&s.result.finishOrder[f-1]===b);
 if(!verified){reject('identity_or_finish_mismatch');continue;}
 const pay=s.result.payouts?.length===1?s.result.payouts[0]:null;
 if(pay?.combination!==s.result.finishOrder.slice(0,3).join('-')||!Number.isSafeInteger(pay?.yen)||pay.yen<=0){reject('invalid_payout');continue;}
 if(!r.rows.every(([f,b,c,id])=>Number.isFinite(official.racers[String(id)]?.ability)&&typeof s.players[b]?.stats?.averageST==='number'&&s.players[b].stats.averageST>=.01&&s.players[b].stats.averageST<=.5)){reject('ability_or_ST_missing');continue;}
 const raceId=date+':'+String(r.venue).padStart(2,'0')+':'+r.race;
 for(const [finish,boat,course,id] of r.rows){
  rows.push({date,raceId,id:String(id),boat,finish,verified:true,resultStatus:String(finish).padStart(2,'0'),
             grade:'GENERAL',ability:official.racers[String(id)].ability,averageST:s.players[boat].stats.averageST,payout:pay.yen,
             morningCapturedAt:s.morning.capturedAt,deadlineAt:s.morning.deadlineAt});
 }
 counts.matched++;
}
const report={date,gradeSource:source,grades,counts,scope:'K and saved archive identity/finish verification; same frozen annual ability snapshot; retrospective, not live predictions.'};
await fs.writeFile(directory+'/holdout-joined.json',JSON.stringify(rows));
await fs.writeFile(directory+'/holdout-join-report.json',JSON.stringify(report));
console.log('FRESH_HOLDOUT_JOIN',JSON.stringify(report));
