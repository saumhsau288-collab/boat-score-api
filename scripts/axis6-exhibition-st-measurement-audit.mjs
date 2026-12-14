// Read-only paired audit of previously stored start-exhibition observations.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const dates=Array.from({length:14},(_,i)=>new Date(Date.UTC(2026,10,30+i)).toISOString().slice(0,10).replaceAll('-',''));
const perm=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=.5;
const jst=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replaceAll('-',''):null;
const key=r=>r.venue+':'+r.race;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const gap=(values)=>{const d=Math.min(...values.slice(0,3))-Math.min(...values.slice(3));return d>=.05-1e-9?'outer':d<=-.05+1e-9?'inner':'close';};
const identity=(r,date)=>r?.date===date&&Number.isInteger(r.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r.race)&&r.race>=1&&r.race<=12;
const validBefore=(r,date)=>{const c=Date.parse(r?.capturedAt),d=Date.parse(r?.deadlineAt);return identity(r,date)&&jst(c)===date&&jst(d)===date&&c<d&&d-c<=900000&&perm(r.start?.map(x=>x.boat))&&perm(r.start?.map(x=>x.course))&&perm(r.finishOrder);};
function audit(date,before,history){
 const counts={date,observations:0,duplicate:0,invalidBefore:0,unmatched:0,identityMismatch:0,numericSix:0,nonNumericSix:0,matchedRaces:0,matchedStarts:0,identityGapRaces:0};
 const metrics=Object.fromEntries(['average','exhibition','blend'].map(x=>[x,{n:0,abs:0,signed:0,squared:0,gaps:{}}]));
 const groups=new Map();
 for(const r of history.records??[]){const k=key(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 const duplicates=new Set(),seen=new Set();
 for(const r of before.records??[]){const k=key(r);if(seen.has(k))duplicates.add(k);seen.add(k);}
 for(const r of before.records??[]){
  counts.observations++;
  if(duplicates.has(key(r))){counts.duplicate++;continue;}
  if(!validBefore(r,date)){counts.invalidBefore++;continue;}
  const h=groups.get(key(r));
  if(!h||h.length!==6){counts.unmatched++;continue;}
  const hs=[...h].sort((a,b)=>a.boat-b.boat),st=[...r.start].sort((a,b)=>a.boat-b.boat);
  if(!perm(hs.map(x=>x.boat))||!perm(hs.map(x=>x.finish))||new Set(hs.map(x=>x.racerId)).size!==6||!hs.every(x=>identity(x,date)&&/^\d{4}$/.test(String(x.racerId))&&Date.parse(x.capturedAt)<Date.parse(x.deadlineAt)&&Date.parse(x.capturedAt)<=Date.parse(r.capturedAt)&&Date.parse(x.deadlineAt)===Date.parse(r.deadlineAt))||!same([...hs].sort((a,b)=>a.finish-b.finish).map(x=>x.boat),r.finishOrder)){counts.identityMismatch++;continue;}
  counts.matchedRaces++;
  const numeric=st.every(x=>valid(x.startTiming))&&hs.every(x=>valid(x.actualST)&&valid(x.averageST));
  if(!numeric){counts.nonNumericSix++;continue;}
  counts.numericSix++;
  const values={average:hs.map(x=>x.averageST),exhibition:st.map(x=>x.startTiming),blend:hs.map((x,i)=>(x.averageST+st[i].startTiming)/2)};
  const actual=hs.map(x=>x.actualST);
  const identityGap=hs.every((x,i)=>x.actualCourse===i+1&&st[i].course===i+1);
  if(identityGap)counts.identityGapRaces++;
  for(const [m,arr] of Object.entries(values)){
   const v=metrics[m];
   for(let i=0;i<6;i++){const d=arr[i]-actual[i];v.n++;v.abs+=Math.abs(d);v.signed+=d;v.squared+=d*d;}
   if(identityGap){const k=gap(actual)+':'+gap(arr);v.gaps[k]=(v.gaps[k]||0)+1;}
  }
  counts.matchedStarts+=6;
 }
 assert.equal(counts.observations,counts.duplicate+counts.invalidBefore+counts.unmatched+counts.identityMismatch+counts.matchedRaces);
 assert.equal(counts.matchedRaces,counts.numericSix+counts.nonNumericSix);
 assert.ok(Object.values(metrics).every(m=>m.n===counts.matchedStarts&&Object.values(m.gaps).reduce((a,b)=>a+b,0)===counts.identityGapRaces));
 return {counts,metrics};
}
function test(){
 const date='20261213',c='2026-12-13T00:50:00Z',d='2026-12-13T01:00:00Z';
 const rows=Array.from({length:6},(_,i)=>({date,venue:1,race:1,boat:i+1,racerId:String(4001+i),finish:i+1,actualCourse:i+1,actualST:.15,averageST:.16,capturedAt:'2026-12-13T00:00:00Z',deadlineAt:d}));
 const b={date,venue:1,race:1,capturedAt:c,deadlineAt:d,finishOrder:[1,2,3,4,5,6],start:rows.map(x=>({boat:x.boat,course:x.boat,startTiming:.14}))};
 assert.equal(audit(date,{records:[b]},{records:rows}).counts.matchedStarts,6);
 assert.equal(audit(date,{records:[b,b]},{records:rows}).counts.duplicate,2);
 assert.equal(audit(date,{records:[{...b,capturedAt:d}]},{records:rows}).counts.invalidBefore,1);
 assert.equal(audit(date,{records:[{...b,start:b.start.map((x,i)=>i===0?{...x,startTiming:'F.01'}:x)}]},{records:rows}).counts.numericSix,0);
 console.log('AXIS_EXHIBITION_ST_SELF_TEST passed');
}
if(process.argv.includes('--self-test'))test();
else{
 test();
 const {CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET,RUNNER_TEMP}=process.env;
 assert.ok(CF_ACCESS_CLIENT_ID&&CF_ACCESS_CLIENT_SECRET&&RUNNER_TEMP);
 const headers={'CF-Access-Client-Id':CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':CF_ACCESS_CLIENT_SECRET,Accept:'application/json'};
 async function read(path,date,extra=''){
  const r=await fetch(base+path+'?date='+date+extra,{method:'GET',headers,redirect:'manual',signal:AbortSignal.timeout(60000)});
  if(r.status===404)return null;
  // Fail closed; no alternative credential, endpoint or access workaround.
  if(r.status!==200)throw Error(path+' '+date+' HTTP '+r.status+'; no alternate credential attempted');
  assert.ok((r.headers.get('content-type')||'').includes('application/json'));
  const b=await r.json();assert.equal(b.date,date);assert.ok(Array.isArray(b.records));return b;
 }
 const days=[],totals={};
 for(const date of dates){
  const b=await read('/api/research/before-audit',date);
  const h=await read('/api/research/morning-records',date,'&racerHistory=1');
  if(!b||!h){days.push({date,status:'not_available',before:!!b,history:!!h});continue;}
  const result=audit(date,b,h);days.push(result);console.log('AXIS_EXHIBITION_ST_DAY '+JSON.stringify(result.counts));
  for(const [m,v] of Object.entries(result.metrics)){
   const t=totals[m]??={n:0,abs:0,signed:0,squared:0,gaps:{}};
   for(const f of ['n','abs','signed','squared'])t[f]+=v[f];
   for(const [k,n] of Object.entries(v.gaps))t.gaps[k]=(t.gaps[k]||0)+n;
  }
 }
 const summary=Object.fromEntries(Object.entries(totals).map(([m,t])=>[m,{n:t.n,mae:t.n?t.abs/t.n:null,bias:t.n?t.signed/t.n:null,rmse:t.n?Math.sqrt(t.squared/t.n):null,gaps:t.gaps}]));
 const result={scope:'archived_exhibition_ST_measurement_audit_only',days,summary,promotionAllowed:false,limits:'Original stored before-audit, race identity and capture/deadline checked; no independent publication time for outcomes. Complete numeric six-boat subset only; F/L and invalid or missing values excluded, no imputation. No forecasts or model changes. Identity-gap subset uses observed identity course. No live writes.'};
 fs.writeFileSync(RUNNER_TEMP+'/exhibition-st-measurement-audit.json',JSON.stringify(result),{flag:'wx'});
 console.log('AXIS_EXHIBITION_ST_SUMMARY '+JSON.stringify(summary));
}
