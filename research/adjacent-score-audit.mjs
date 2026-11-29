import {adjustAdjacent} from './adjacent-prediction.mjs';
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const modes=[[],[4],[5],[6],[4,5,6]];
for(const date of process.argv.slice(2)){
try{
const get=async p=>{const r=await fetch(base+p+'?date='+date,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(p+' '+r.status);return r.json()};
const [m,s,f]=await Promise.all([get('/api/research/morning-records'),get('/api/research/before-observations'),get('/api/research/result-archive')]);
const starts=new Map();
for(const x of s.records||[]){const t=Date.parse(x.capturedAt),d=Date.parse(x.deadlineAt),k=x.venue+':'+x.race;if(x.date===date&&x.kind==='start'&&x.data?.verified===true&&t<d&&d-t<=900000&&(!starts.has(k)||Date.parse(starts.get(k).capturedAt)<t))starts.set(k,x)}
const totals={};const seen=new Set();
for(const x of m.records||[]){const k=x.venue+':'+x.race,y=f.records?.[k],s=starts.get(k),scores=x.rankedScores;if(seen.has(k)||x.date!==date||!s||y?.verified!==true||y.date!==date||y.venue!==x.venue||y.race!==x.race||y.incident===true||!(Date.parse(x.capturedAt)<Date.parse(s.deadlineAt))||!Array.isArray(scores)||scores.length!==6||new Set(scores.map(z=>z.boat)).size!==6||!scores.every(z=>Number.isInteger(z.boat)&&z.boat>=1&&z.boat<=6&&Number.isFinite(z.score))||!Array.isArray(y.finishOrder)||y.finishOrder.length!==6||new Set(y.finishOrder).size!==6||!y.finishOrder.every(z=>Number.isInteger(z)&&z>=1&&z<=6)||!s.data.rows?.every(z=>Number.isFinite(z.startTiming)&&z.startTiming>=0&&z.startTiming<=1))continue;
seen.add(k);
for(const mode of modes)for(const points of mode.length?[1,2,3]:[0]){
const a=adjustAdjacent(scores,s.data,mode),rank=scores.map((z,i)=>({...z,score:z.score+(a.scores[i].score-z.score)*points/2})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
const key=(mode.join('+')||'base')+':'+points,t=totals[key]??={n:0,active:0,first:0,top2:0,top3:0,unknownIncident:0};t.n++;t.active+=Number(a.applied);t.unknownIncident+=Number(y.incident!==false);const pos=y.finishOrder.indexOf(rank[0].boat);t.first+=Number(pos===0);t.top2+=Number(pos<2);t.top3+=Number(pos<3);
}}
console.log('ADJACENT_SCORE_PROVISIONAL',JSON.stringify({date,totals}));
}catch(e){console.log('ADJACENT_SCORE_ERROR',date,e.message)}
}
