import assert from 'node:assert/strict';
import fs from 'node:fs';
export function analyze(records){
 const counts={eligible:0,excluded:0,first:{n:0,hit:0},second:{n:0,hit:0},makuri:{n:0,hit:0}};
 const seen=new Set();
 for(const r of records){
  const b=r.manualEntry?.boats,s=r.manualEntry?.styles,o=r.finishOrder;
  const valid=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
  const id=[r.date,r.venue,r.race].join(':');
  if(!/^\d{8}:\d+:\d+$/.test(id)||seen.has(id)||!valid(b)||!valid(o)||!Array.isArray(s)||s.length!==6||!/^S+D+$/.test(s.join(''))||!s.every(x=>x==='S'||x==='D')||r.excluded!==false||r.officialVerified!==true||!(Date.parse(r.capturedAt)<Date.parse(r.deadlineAt))){counts.excluded++;continue;}
  seen.add(id);const k=s.indexOf('D');if(k===5){counts.excluded++;continue;}
  counts.eligible++;const rank=o.indexOf(b[k])+1,hit=o.indexOf(b[k+1])<3;
  const add=x=>{x.n++;if(hit)x.hit++;};
  if(rank===1){add(counts.first);if(r.kimarite==='まくり')add(counts.makuri);}
  if(rank===2)add(counts.second);
 }
 for(const k of ['first','second','makuri']){const x=counts[k];x.rate=x.n?x.hit/x.n:null;}
 return counts;
}
if(process.argv.includes('--self-test')){
 const base={date:'20261201',venue:1,officialVerified:true,excluded:false,capturedAt:'2026-12-01T01:00:00Z',deadlineAt:'2026-12-01T02:00:00Z',manualEntry:{boats:[1,3,2,4,5,6],styles:['S','S','D','D','D','D']}};
 const a=analyze([{...base,race:1,finishOrder:[2,4,1,3,5,6],kimarite:'まくり'},{...base,race:2,finishOrder:[1,2,5,4,3,6]},{...base,race:3,finishOrder:[2,4,1,3,5,6],officialVerified:false}]);
 assert.equal(a.first.rate,1);assert.equal(a.second.rate,0);assert.equal(a.makuri.rate,1);assert.equal(a.excluded,1);console.log('KADO_LINK_SELF_TEST passed');
}else if(process.argv[2]){const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));console.log(JSON.stringify(analyze(data),null,2));}
