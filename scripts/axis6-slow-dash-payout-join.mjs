import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readArchiveIndex} from './axis6-archive-index.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const kv={async get(key){const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===404)return null;if(!r.ok)throw Error('KV HTTP '+r.status);return r.text();}};
const rows=JSON.parse(await fs.readFile('joined/matched.json','utf8'));
const groups=new Map();
for(const r of rows){const g=groups.get(r.raceId)||[];g.push(r);groups.set(r.raceId,g);}
const num=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi?v:null;
const report=[],matched=[];
for(let day=1;day<=25;day++){
 const date='202612'+String(day).padStart(2,'0'),idx=await readArchiveIndex(kv,date);
 const c={date,source:0,identity:0,averageST:0,tilt:0,exhibitionST:0,all:0};
 for(const [id,rs] of groups){if(rs[0].date!==date)continue;c.source++;
 const parts=id.split(':');const s=idx.venues[Number(parts[1])]?.races[Number(parts[2])];
 if(!s||rs.length!==6||!rs.every(r=>s.players[r.boat]?.racerId===String(r.id))||!s.result||s.result.refundStatus!=='none'||!rs.every(r=>s.result.finishOrder[r.finish-1]===r.boat))continue;
 c.identity++;
 const pay=s.result.payouts?.length===1?s.result.payouts[0]:null;
 if(pay?.combination!==s.result.finishOrder.slice(0,3).join("-")||!Number.isSafeInteger(pay.yen)||pay.yen<=0)continue;
 c.payout=(c.payout||0)+1;
 const b=s.before,cap=Date.parse(b?.capturedAt),end=Date.parse(s.morning.deadlineAt);
 const ok=Number.isFinite(cap)&&cap<end&&cap>=Date.parse(s.morning.capturedAt)&&Date.parse(b?.deadlineAt)===end;
 const ex=ok&&b.exhibition?.verified===true?b.exhibition.rows:[],st=ok&&b.start?.verified===true?b.start.rows:[];
 const rr=rs.map(r=>({...r,payout:pay.yen,assumedCourse:r.boat,assumedStyle:r.boat>=4?'D':'S',averageST:num(s.players[r.boat].stats.averageST,.01,.5),tilt:num(ex?.find(x=>x.boat===r.boat)?.tilt,-2,3),exhibitionST:num(st?.find(x=>x.boat===r.boat)?.startTiming,0,.5)}));
 for(const k of ['averageST','tilt','exhibitionST'])c[k]+=Number(rr.every(r=>r[k]!==null));
 c.all+=Number(rr.every(r=>['averageST','tilt','exhibitionST'].every(k=>r[k]!==null)));
 matched.push(...rr);
 }
 report.push(c);console.log('START_TILT_JOIN_DAY',JSON.stringify(c));
}
await fs.writeFile('payout-join-report.json',JSON.stringify(report));
await fs.writeFile('payout-joined.json',JSON.stringify(matched));
