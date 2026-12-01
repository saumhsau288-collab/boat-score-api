// Offline paired ST adjustment audit; input must be independently exported pre-deadline records.
import {readFile} from 'node:fs/promises';
const perm=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
const valid=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
export function audit(records){
 const out={matched:0,excluded:0,substitutedRaces:0,rawWinnerTop1:0,adjustedWinnerTop1:0,rawWinnerTop3:0,adjustedWinnerTop3:0};const seen=new Set();
 for(const r of records){
  const id=[r.date,r.venue,r.race].join(':');
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt);
  if(seen.has(id)||r.verified!==true||r.resultVerified!==true||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||d-c>900000||!perm(r.finishOrder)||!perm(r.rows?.map(x=>x.boat))||!r.rows.every(x=>Number.isFinite(x.baseScore)&&valid(x.exhibitionST,1)&&valid(x.averageST,.5))){out.excluded++;continue;}
  seen.add(id);out.matched++;
  if(r.rows.some(x=>x.exhibitionST>x.averageST))out.substitutedRaces++;
  for(const [label,adjust] of [['raw',false],['adjusted',true]]){
   const a=r.rows.map(x=>({...x,t:adjust?Math.min(x.exhibitionST,x.averageST):x.exhibitionST})).sort((a,b)=>a.t-b.t);
   const ranked=a.map(x=>{const ranks=a.map((y,i)=>y.t===x.t?6-i:null).filter(v=>v!==null);return {...x,score:x.baseScore+(ranks.reduce((s,v)=>s+v,0)/ranks.length-3.5)*.3};}).sort((a,b)=>b.score-a.score||a.boat-b.boat);
   const pos=ranked.findIndex(x=>x.boat===r.finishOrder[0]);if(pos===0)out[label+'WinnerTop1']++;if(pos<3)out[label+'WinnerTop3']++;
  }
 }
 return {...out,note:'Paired ranking audit only; not a trifecta hit-rate comparison. Missing/F exhibition ST excluded to isolate slower valid ST substitution.'};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){try{const rows=JSON.parse(await readFile(process.argv[2],'utf8'));if(!Array.isArray(rows))throw Error('Expected array');console.log(JSON.stringify(audit(rows),null,2));}catch(e){console.error(e);process.exitCode=1;}}
