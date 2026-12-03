// Read-only historical venue audit. Distinct denominators, no reconstruction or backfill.
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const names=['桐生','戸田','江戸川','平和島','多摩川','浜名湖','蒲郡','常滑','津','三国','びわこ','住之江','尼崎','鳴門','丸亀','児島','宮島','徳山','下関','若松','芦屋','福岡','唐津','大村'];
export function summarizeVenueHistory(days){
 const fields=['matched','mainHits','upsetHits','eitherHits'];
 const venues=Object.fromEntries(names.map((name,i)=>[i+1,{name,methods:{}}]));
 const seen=new Set(),availableDates=[],matchedDates=[];
 const add=(venue,method,src,version=null)=>{
  const v=venues[venue];if(!v)throw Error('Invalid venue');
  if(!fields.every(k=>Number.isSafeInteger(src[k])&&src[k]>=0)||src.eitherHits!==src.mainHits+src.upsetHits||src.eitherHits>src.matched)throw Error('Invalid count '+method);
  const row=v.methods[method]??={matched:0,mainHits:0,upsetHits:0,eitherHits:0,days:0,versions:{}};
  const merge=q=>{for(const k of fields)q[k]=(q[k]||0)+src[k];q.days=(q.days||0)+Number(src.matched>0);};
  if(version!==null)merge(row.versions[version]??={});else merge(row);
 };
 for(const d of days){
  if(d.status!=='ok'||seen.has(d.date)||d.venuePerformance?.version!=='saved_venue_history_v1')throw Error('Invalid historical summary '+d.date);
  seen.add(d.date);availableDates.push(d.date);let any=false;
  for(const [venue,v] of Object.entries(d.venuePerformance.venues)){
   for(const [method,m] of Object.entries(v.methods)){
    add(venue,method,m);for(const [version,src] of Object.entries(m.versions||{}))add(venue,method,src,version);
    any||=m.matched>0;
   }
  }
  for(const [venue,v] of Object.entries(d.researchG?.independent?.venues||{})){if(v.closed){add(venue,'GIndependent',v.closed);any||=v.closed.matched>0;}}
  for(const [venue,v] of Object.entries(d.overlapComparison?.family?.venues||{})){
   for(const [method,x] of Object.entries(v.familyDetails||{})){const q=x.strict?.['1']??x['1'];if(!q)throw Error('Missing family counts '+method);add(venue,method==='G'?'GPaired':method,q);any||=q.matched>0;}
   for(const [n,x] of Object.entries(v.strict||{})){add(venue,'family'+n,x);any||=x.matched>0;}
  }
  if(any)matchedDates.push(d.date);
 }
 const finish=q=>{for(const k of ['main','upset','either'])q[k+'Rate']=q.matched?Math.round(q[k+'Hits']*10000/q.matched)/100:null;q.sample=q.matched>=100?'100plus':q.matched>=30?'30plus':'under30';};
 for(const v of Object.values(venues))for(const m of Object.values(v.methods)){finish(m);for(const x of Object.values(m.versions))finish(x);}
 return {availableDates,matchedDates,venues};
}
async function main(){
 const today=new Date(Date.now()+9*3600000);
 const dates=Array.from({length:30},(_,i)=>new Date(today.getTime()-(29-i)*86400000).toISOString().slice(0,10).replaceAll('-',''));
 const days=[],failed=[];
 for(const date of dates){
  try{
   const r=await fetch(base+'/api/research/yellow-daily-summary?date='+date,{redirect:'error',signal:AbortSignal.timeout(60000)});
   if(!r.ok){failed.push({date,http:r.status});if([401,403,429,503].includes(r.status))break;continue;}
   const d=await r.json();if(d.date!==date||d.status!=='ok'||d.venuePerformance?.version!=='saved_venue_history_v1')throw Error('Version or date mismatch');days.push(d);
  }catch(e){failed.push({date,error:String(e.message).slice(0,200)});break;}
 }
 const result=summarizeVenueHistory(days);
 console.log('AXIS_VENUE_HISTORY '+JSON.stringify({requestedDates:dates,failed,unattempted:dates.filter(d=>!days.some(x=>x.date===d)&&!failed.some(x=>x.date===d)),...result,provisional:true,note:'Distinct cohorts; saved predictions only; no backfill. G paired and independent never pooled. Version changes retained.'}));
 if(!days.length)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
