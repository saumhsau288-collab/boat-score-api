// Read-only yellow archive audit. Node.js 18+.
const base = 'https://boat-score-2-preview.saumh-sau-288.workers.dev';
export function summarize(days) {
 const totals=[0,1].map(mode=>({mode,matched:0,mainHits:0,upsetHits:0,eitherHits:0,unmatched:0,invalid:0,invalidPicks:0}));
 const seen=new Set();
 for(const day of days){
  if(day.status!=='ok'||seen.has(day.date)||!Array.isArray(day.modes)||day.modes.length!==2||new Set(day.modes.map(m=>m.mode)).size!==2)throw Error('Invalid or duplicate daily summary');
  seen.add(day.date);
  for(const m of day.modes){
   const t=totals[m.mode];if(!t)throw Error('Invalid mode');
   for(const k of Object.keys(t).filter(k=>k!=='mode')){if(!Number.isSafeInteger(m[k])||m[k]<0)throw Error('Invalid count: '+k);t[k]+=m[k];}
   if(m.eitherHits!==m.mainHits+m.upsetHits||m.eitherHits>m.matched)throw Error('Inconsistent hit counts');
  }
 }
 return totals.map(t=>({...t,...Object.fromEntries(['main','upset','either'].map(k=>[k+'Rate',t.matched?100*t[k+'Hits']/t.matched:null]))}));
}
async function main(){
 const dates=process.argv.slice(2);
 if(!dates.length||dates.some(d=>!/^20\d{6}$/.test(d)))throw Error('Supply dates YYYYMMDD');
 const days=[];
 for(const date of dates){
  const res=await fetch(base+'/api/research/yellow-daily-summary?date='+date,{signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error(date+' HTTP '+res.status);
  const d=await res.json();if(d.date!==date)throw Error('Date mismatch');days.push(d);
 }
 console.log(JSON.stringify({dates,totals:summarize(days),provisional:true,limitations:'Six-boat verified finishes only; individual accident/refund flags unavailable'},null,2));
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
