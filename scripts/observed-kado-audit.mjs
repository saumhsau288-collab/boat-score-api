// Read-only observed formation audit. No inferred S/D is counted.
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const permutation=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
export function audit(date,observations,results){
 const groups={};const excluded={invalid:0,missingResult:0,unverifiedStyle:0,noOuter:0,duplicate:0};const seen=new Set();
 for(const x of observations){
  if(x.kind!=='start')continue;
  const id=x.venue+':'+x.race;
  if(seen.has(id)){excluded.duplicate++;continue;}seen.add(id);
  const rows=x.data?.rows;const c=Date.parse(x.capturedAt),d=Date.parse(x.deadlineAt);
  if(x.date!==date||x.data?.verified!==true||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||d-c>900000||!permutation(rows?.map(r=>r.boat))||!permutation(rows?.map(r=>r.course))){excluded.invalid++;continue;}
  const r=results[id];
  if(r?.verified!==true||r.date!==date||String(r.venue)!==String(x.venue)||String(r.race)!==String(x.race)||!permutation(r.finishOrder)){excluded.missingResult++;continue;}
  const sorted=rows.slice().sort((a,b)=>a.course-b.course);
  const styles=sorted.map(r=>r.startStyle);
  if(!sorted.every(r=>r.startStyleVerified===true)||!/^S+D+$/.test(styles.join(''))||styles.some(s=>s!=='S'&&s!=='D')){excluded.unverifiedStyle++;continue;}
  const k=styles.indexOf('D');if(k===5){excluded.noOuter++;continue;}
  const g=groups[k+1]??={course:k+1,total:0,kadoTop2:0,outerTop3:0,both:0};
  const a=r.finishOrder.indexOf(sorted[k].boat)<2,b=r.finishOrder.indexOf(sorted[k+1].boat)<3;
  g.total++;if(a)g.kadoTop2++;if(b)g.outerTop3++;if(a&&b)g.both++;
 }
 return {date,groups:Object.values(groups).map(g=>({...g,outerGivenKadoTop2:g.kadoTop2?100*g.both/g.kadoTop2:null})),excluded};
}
async function get(path,date){const r=await fetch(base+'/api/research/'+path+'?date='+date,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(path+' '+date+' HTTP '+r.status);return r.json();}
async function main(){const dates=process.argv.slice(2);if(!dates.length||dates.some(d=>!/^20\d{6}$/.test(d)))throw Error('Supply YYYYMMDD');for(const date of [...new Set(dates)]){const [a,b]=await Promise.all([get('before-observations',date),get('result-archive',date)]);if(a.date!==date||!Array.isArray(a.records)||!b.records)throw Error('Invalid archive');console.log(JSON.stringify(audit(date,a.records,b.records),null,2));}}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
