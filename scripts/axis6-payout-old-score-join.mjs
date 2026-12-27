import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readArchiveIndex} from './axis6-archive-index.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const kv={async get(key){const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===404)return null;if(!r.ok)throw Error('KV HTTP '+r.status);return r.text();}};
const recent=JSON.parse(await fs.readFile('history/payout-joined.json','utf8'));
const fresh=JSON.parse(await fs.readFile('fresh/holdout-joined.json','utf8'));
const groups=new Map();
for(const r of [...recent,...fresh]){const g=groups.get(r.raceId)||[];g.push(r);groups.set(r.raceId,g);}
const dates=[...new Set([...groups.values()].map(rs=>rs[0].date))].sort();
const matched=[],coverage=[];
for(const date of dates){
 const idx=await readArchiveIndex(kv,date);
 const counts={date,source:0,matched:0,invalid:0,noScore:0,identityMismatch:0};
 for(const [id,rs] of groups){
  if(rs[0].date!==date)continue;
  counts.source++;
  const [,v,r]=id.split(':');
  const s=idx.venues[Number(v)]?.races[Number(r)];
  if(rs.length!==6||!s?.morning){counts.invalid++;continue;}
  if(!rs.every(x=>s.players[x.boat]?.racerId===String(x.id))){counts.identityMismatch++;continue;}
  const scores=rs.map(x=>s.players[x.boat]?.score);
  if(!scores.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0)||scores.reduce((a,b)=>a+b,0)<=0){counts.noScore++;continue;}
  for(let i=0;i<rs.length;i++)matched.push({...rs[i],morningScore:scores[i]});
  counts.matched++;
 }
 coverage.push(counts);console.log('OLD_SCORE_JOIN',JSON.stringify(counts));
}
await fs.writeFile('score-joined.json',JSON.stringify(matched));
await fs.writeFile('score-join-report.json',JSON.stringify(coverage));
console.log('OLD_SCORE_TOTAL',JSON.stringify({races:matched.length/6,source:groups.size}));
