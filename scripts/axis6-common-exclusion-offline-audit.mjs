// Offline audit of frozen morning archives; no writes or network.
import fs from 'node:fs';
import {commonExclusionAudit} from './axis6-fit-live.mjs';
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const valid=a=>Array.isArray(a)&&a.length===10&&new Set(a.map(String)).size===10&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
const totals={}; const seen=new Set();
for(const r of input){
 const key=[r.date,r.venue,r.race,r.phase].join(':');
 if(seen.has(key))throw Error('duplicate '+key);seen.add(key);
 const g=totals[r.date+':'+r.phase]??={n:0,hit:0,flagged:0,flaggedHit:0,unknown:0,excluded:0,stake:0,return:0,flaggedStake:0,flaggedReturn:0};
 if(r.refundStatus!=='none'||r.verified!==true){g.excluded++;continue;}
 if(!['morning','before'].includes(r.phase)||!Number.isFinite(Date.parse(r.capturedAt))||!(Date.parse(r.capturedAt)<Date.parse(r.deadlineAt))||!Array.isArray(r.candidateSets)||r.candidateSets.length!==3||!r.candidateSets.every(valid)||!Array.isArray(r.actual)||r.actual.length!==3||new Set(r.actual).size!==3||!r.actual.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||!Number.isSafeInteger(r.payout)||r.payout<=0){g.unknown++;continue;}
 const v=commonExclusionAudit(r,r.candidateSets);
 if(v.status==='unknown'){g.unknown++;continue;}
 const tickets=new Set(r.candidateSets.flat().map(String)),hit=tickets.has(String(r.actual)),stake=tickets.size*100,ret=hit?r.payout:0;
 g.n++;g.hit+=+hit;g.stake+=stake;g.return+=ret;
 if(v.status==='candidate'){g.flagged++;g.flaggedHit+=+hit;g.flaggedStake+=stake;g.flaggedReturn+=ret;}
}
for(const g of Object.values(totals)){g.flaggedMiss=g.flagged-g.flaggedHit;g.beforeHitRate=g.n?100*g.hit/g.n:null;g.afterHitRate=g.n>g.flagged?100*(g.hit-g.flaggedHit)/(g.n-g.flagged):null;g.beforeROI=g.stake?100*g.return/g.stake:null;g.afterROI=g.stake>g.flaggedStake?100*(g.return-g.flaggedReturn)/(g.stake-g.flaggedStake):null;}
console.log(JSON.stringify(totals,null,2));
