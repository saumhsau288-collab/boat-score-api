import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {buildArchiveIndex} from './axis6-archive-index.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const now=Date.now(),date=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
assert.ok(date>='20261227');
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const r=await fetch(root+encodeURIComponent('morning:'+date),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
assert.ok(r.ok,'morning archive HTTP '+r.status);
const morning=await r.json();
// Intentionally do not request before/result/exclusion archives for today's prediction.
const idx=buildArchiveIndex(date,morning,null,null);
const official=JSON.parse(await fs.readFile('annual/axis6-official-index.json','utf8'));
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
const counts={morningRecords:0,closedOrNear:0,notGeneral:0,missingFeatures:0,eligible:0};
const races=[];
for(const venue of Object.values(idx.venues))for(const s of Object.values(venue.races)){
 if(!s.morning)continue;
 counts.morningRecords++;
 if(grades[s.venue]!=='GENERAL'){counts.notGeneral++;continue;}
 const deadline=Date.parse(s.morning.deadlineAt),captured=Date.parse(s.morning.capturedAt);
 // Leave five minutes for workflow completion; verify again while generating.
 if(!Number.isFinite(deadline)||deadline-now<300000||!Number.isFinite(captured)||captured>now){counts.closedOrNear++;continue;}
 const players=Object.values(s.players).sort((a,b)=>a.boat-b.boat);
 if(players.length!==6||!players.every(y=>Number.isFinite(official.racers[y.racerId]?.ability)&&typeof y.stats?.averageST==='number'&&y.stats.averageST>=.01&&y.stats.averageST<=.5&&typeof y.score==='number'&&Number.isFinite(y.score)&&y.score>=0)||players.reduce((v,y)=>v+y.score,0)<=0){counts.missingFeatures++;continue;}
 races.push({date,id:date+':'+String(s.venue).padStart(2,'0')+':'+s.race,deadlineAt:s.morning.deadlineAt,morningCapturedAt:s.morning.capturedAt,grade:'GENERAL',
 players:players.map(y=>({boat:y.boat,id:y.racerId,ability:official.racers[y.racerId].ability,averageST:y.stats.averageST,morningScore:y.score}))});
 counts.eligible++;
}
const report={date,asOf:new Date(now).toISOString(),counts,grades,races,scope:'Morning-only input; no current outcome, payout, before-info or actual entry read. Upcoming eligible subset only.'};
await fs.writeFile('shadow-input.json',JSON.stringify(report));
console.log('SHADOW_INPUT',JSON.stringify({date,asOf:report.asOf,counts,grades}));
