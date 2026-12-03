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
 const cohorts={};
 for(const cohort of ['three','seven','family']){
  const total={matched:0,methods:{},venues:{},availableDays:0};
  const add=(to,from)=>{
   to.matched+=from.matched;for(const [key,row] of Object.entries(from.methods||{})){const x=to.methods[key]??={mainHits:0,upsetHits:0,eitherHits:0};for(const k of ['mainHits','upsetHits','eitherHits'])x[k]+=row[k];}
   const mergeStrict=(dest,src)=>{
    for(const [threshold,row] of Object.entries(src||{})){
     const x=dest[threshold]??={matched:0,selected:0,full14:0,mainPoints:0,upsetPoints:0,mainHits:0,upsetHits:0,eitherHits:0};
     for(const k of Object.keys(x))x[k]+=row[k];
    }
   };
   mergeStrict(to.strict??={},from.strict);
   for(const [name,row] of Object.entries(from.familyDetails||{}))mergeStrict((to.familyDetails??={})[name]??={},row.strict);
   for(const [name,row] of Object.entries(from.supportDetails||{}))mergeStrict((to.supportDetails??={})[name]??={},row.strict);
  };
  for(const day of days){
   const data=day.overlapComparison?.[cohort];if(!data)continue;
   total.availableDays++;add(total,data);
   for(const [venue,row] of Object.entries(data.venues||{}))add(total.venues[venue]??={matched:0,methods:{}},row);
  }
  for(const group of [total,...Object.values(total.venues)])for(const row of Object.values(group.methods)){for(const k of ['main','upset','either'])row[k+'Rate']=group.matched?Math.round(10000*row[k+'Hits']/group.matched)/100:null;}
  for(const group of [total,...Object.values(total.venues)])for(const row of [...Object.values(group.strict||{}),...Object.values(group.familyDetails||{}).flatMap(x=>Object.values(x)),...Object.values(group.supportDetails||{}).flatMap(x=>Object.values(x))]){
   for(const k of ['main','upset','either'])row[k+'Rate']=row.matched?Math.round(10000*row[k+'Hits']/row.matched)/100:null;
   row.selectedRate=row.selected?Math.round(10000*row.eitherHits/row.selected)/100:null;
   row.averagePoints=row.matched?Math.round(100*(row.mainPoints+row.upsetPoints)/row.matched)/100:null;
   row.averageSelectedPoints=row.selected?Math.round(100*(row.mainPoints+row.upsetPoints)/row.selected)/100:null;
   row.hitPerTicket=(row.mainPoints+row.upsetPoints)?Math.round(10000*row.eitherHits/(row.mainPoints+row.upsetPoints))/100:null;
  }
  cohorts[cohort]=total;
 }
 console.log('AXIS_OVERLAP_MULTIDAY '+JSON.stringify({dates,cohorts,version:'equal_overlap_10_4_v4'}));
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
