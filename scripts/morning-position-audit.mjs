const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const get=async(p,d)=>{const r=await fetch(base+'/api/research/'+p+'?date='+d,{signal:AbortSignal.timeout(60000)});if(r.status===404)return null;if(!r.ok)throw Error(p+' '+d+' HTTP '+r.status);return r.json()};
const valid=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const groups={},venues={},samples=[],coverage=[];let matched=0;
function add(key,finish){const g=groups[key]??={n:0,first:0,second:0,third:0};g.n++;if(finish<3)g[['first','second','third'][finish]]++;}
for(const date of process.argv.slice(2)){const [m,r]=await Promise.all([get('morning-records',date+'&ability=1'),get('result-archive',date)]);if(!m||!r){coverage.push({date,status:'archive_unavailable',missing:[!m?'morning-records':null,!r?'result-archive':null].filter(Boolean)});continue;}if(m.date&&m.date!==date||r.date&&r.date!==date||!Array.isArray(m.records)||!r.records||typeof r.records!=='object')throw Error('Unexpected archive response '+date);const before=matched;const seen=new Set();for(const x of m.records||[]){const id=x.venue+':'+x.race,y=r.records?.[id],rows=x.rankedScores;if(seen.has(id)||x.date!==date||y?.date!==date||y?.venue!==x.venue||y?.race!==x.race||y?.verified!==true||!valid(y.finishOrder)||!Array.isArray(rows)||!valid(rows.map(z=>z.boat))||!rows.every(z=>Number.isFinite(z.score))||!(Date.parse(x.capturedAt)<Date.parse(x.deadlineAt)))continue;seen.add(id);matched++;const v=venues[x.venue]??={n:0,boats:{},ranks:{},boatRank:{},orders:{},days:{}};v.n++;v.days[date]=(v.days[date]||0)+1;const order=y.finishOrder.slice(0,3).join('-');v.orders[order]=(v.orders[order]||0)+1;const a=rows.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);samples.push({date,venue:String(x.venue),race:x.race,deadlineAt:x.deadlineAt,averageST:x.averageST??null,ability:x.ability??null,rank:a.map(z=>z.boat),scores:a.map(z=>({boat:z.boat,score:z.score})),fullFinish:y.finishOrder.join('-'),finish:y.finishOrder.slice(0,3).join('-')});a.forEach((z,i)=>{const f=y.finishOrder.indexOf(z.boat);add('boat:'+z.boat+':rank:'+(i+1),f);for(const [map,key] of [[v.boats,z.boat],[v.ranks,i+1],[v.boatRank,z.boat+':'+(i+1)]]){const counts=map[key]??=[0,0,0,0,0,0];counts[f]++;}if(i===3){const gap=a[2].score-z.score;add('rank4:gap:'+ (gap<=1?'0-1':gap<=3?'1-3':gap<=5?'3-5':'>5'),f);}if(i===0&&z.boat===1){const gap=z.score-a[1].score;add('boat1leader:gap:'+(gap<=1?'0-1':gap<=3?'1-3':gap<=5?'3-5':'>5'),f);}}); }coverage.push({date,status:matched>before?'available':'no_matched_finishes',matched:matched-before});}
console.log('MORNING_VENUE_COVERAGE '+JSON.stringify(coverage));
console.log(JSON.stringify({matched,groups,limitations:'Morning scores only; verified six-boat finishes; individual refund/accident flags unavailable. Descriptive, not prospective validation.'},null,2));

for(const [venue,v] of Object.entries(venues)){for(const map of [v.boats,v.ranks,v.boatRank]){for(let f=0;f<6;f++)if(Object.values(map).reduce((s,a)=>s+a[f],0)!==v.n)throw Error('Venue finish reconciliation '+venue);}if(Object.values(v.orders).reduce((s,n)=>s+n,0)!==v.n)throw Error('Venue order reconciliation '+venue);}
if(Object.values(venues).reduce((s,v)=>s+v.n,0)!==matched)throw Error('Venue total mismatch');
console.log('MORNING_VENUE_FINISH '+JSON.stringify({matched,venues,limitations:'Boat numbers, not actual entry courses; mixed historical morning score versions; verified six-boat finishes only.'}));

const profiles=Object.fromEntries(Array.from({length:24},(_,i)=>[String(i+1),{n:0,counts:Array.from({length:3},()=>Array(7).fill(0))}]));
const global={n:0,counts:Array.from({length:3},()=>Array(7).fill(0))};
const comparisons={},ticketComparisons={},pairedResearch=new Map();
const h2Variants={balanced:[.5,.5,.5],winnerPrior:[.75,.5,.5],winnerRank:[.25,.5,.5],finishPrior:[.5,.75,.75],finishRank:[.5,.25,.25],mixed:[.75,.25,.5]};
for(const w of [.15,.25,.35])for(const second of [.25,.5,.75])for(const third of [.25,.5,.75])h2Variants['grid_'+w+'_'+second+'_'+third]=[w,second,third];
const h2Results={};
const gapTests={};
function auditGapVariants(x,date){
 const a=x.scores,g12=a[0].score-a[1].score,g34=a[2].score-a[3].score;
 for(const threshold of [1,3,5])for(const boost of [0,.1,.2])for(const adaptive of [false,true]){
 const key=[threshold,boost,adaptive].join(':');
 const blend=[adaptive?(g12<=3?.25:g12>10?.45:.35):.35,.5,.5];
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{
 let r=weights[x.rank.indexOf(b)]/21;
 if(j===2&&g34<=threshold&&b===a[3].boat)r*=1+boost;
 return s+Math.log((1-blend[j])*r+blend[j]*(global.counts[j][b]+2)/(global.n+12));
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('Gap tickets');
 const hit=Number(classifyTicket(x.finish,[...main,...upset])==='hit');
 const q=gapTests[key]??={n:0,hit:0,days:{},venues:{},triggered:0};
 for(const v of [q,q.days[date]??={n:0,hit:0},q.venues[x.venue]??={n:0,hit:0}]){v.n++;v.hit+=hit;}
 q.triggered+=Number(g34<=threshold&&boost>0);
 }
}

const h3Tests={};
function auditH3(x,date){
 const p=profiles[x.venue],w=p.n/(p.n+30),blend=[.35,.5,.5];
 for(const local of [false,true])for(const bonus of [-18,-12,-6,0,6,12,18,24]){
 const rank=[...x.scores].sort((a,b)=>(b.score+(b.boat===1?bonus:0))-(a.score+(a.boat===1?bonus:0))||a.boat-b.boat).map(z=>z.boat);
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{const g=(global.counts[j][b]+2)/(global.n+12),l=(p.counts[j][b]+2)/(p.n+12);return s+Math.log((1-blend[j])*weights[rank.indexOf(b)]/21+blend[j]*(local?w*l+(1-w)*g:g));},0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('H3 tickets');
 const hit=Number(classifyTicket(x.finish,[...main,...upset])==='hit'),key=(local?'local':'common')+'_'+bonus;
 const v=h3Tests[x.venue]??={},d=v[date]??={n:0,hits:{}};
 if(!local&&bonus===-18)d.n++;d.hits[key]=(d.hits[key]||0)+hit;
 }
}

function auditH2(x,date){
 for(const [name,blend] of Object.entries(h2Variants)){
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>s+Math.log((1-blend[j])*weights[x.rank.indexOf(b)]/21+blend[j]*(global.counts[j][b]+2)/(global.n+12)),0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(main.length!==10||upset.length!==4)throw Error('H2 ticket count');
 const reason=classifyTicket(x.finish,[...main,...upset]);
 const q=h2Results[name]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,days:{},venues:{}};
 const d=q.days[date]??={n:0,hit:0},v=q.venues[x.venue]??={n:0,hit:0};
 q.n++;q[reason]++;for(const z of [d,v]){z.n++;z.hit+=Number(reason==='hit');}
 }
}

const missAudit={};
function classifyTicket(actual,tickets){
 const a=actual.split('-'), ts=tickets.map(t=>t.key.split('-'));
 if(ts.some(t=>t.join('-')===actual))return 'hit';
 if(!ts.some(t=>t[0]===a[0]))return 'winnerMissing';
 if(!ts.some(t=>t[0]===a[0]&&t[1]===a[1]))return 'secondPrefixMissing';
 return 'thirdPrefixMissing';
}

const permutations=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)permutations.push([a,b,c]);
const weights=[6,5,4,3,2,1];
function candidates(x,mode){
 const p=profiles[x.venue],w=p.n/(p.n+30);
 return permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{
 const rank=weights[x.rank.indexOf(b)]/21;
 const overall=(global.counts[j][b]+2)/(global.n+12);
 const local=(p.counts[j][b]+2)/(p.n+12);
 const prior=mode==='venue'?w*local+(1-w)*overall:overall;
 return s+Math.log(mode==='rank'?rank:0.5*rank+0.5*prior);
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
}
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 for(const x of day){if(!global.n||!profiles[x.venue])continue;
 auditH2(x,date);
 auditH3(x,date);
 auditGapVariants(x,date);
 const v=comparisons[x.venue]??={n:0,days:{},rank:0,global:0,venue:0,priorVenueN:0};
 v.n++;v.priorVenueN=Math.max(v.priorVenueN,profiles[x.venue].n);
 const d=v.days[date]??={n:0,rank:0,global:0,venue:0};d.n++;
 for(const mode of ['rank','global','venue']){const hit=candidates(x,mode).slice(0,10).some(t=>t.key===x.finish);if(hit){v[mode]++;d[mode]++;}}
 const t=ticketComparisons[x.venue]??={n:0,common:0,local:0,days:{},breakdown:{common:{main:0,upset:0},local:{main:0,upset:0}}};
 const td=t.days[date]??={n:0,common:0,local:0};t.n++;td.n++;
 for(const [key,mode] of [['common','global'],['local','venue']]){
  const ordered=candidates(x,mode),main=ordered.slice(0,10),used=new Set(main.map(z=>z.key));
  const upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
  if(main.length!==10||upset.length!==4||new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('Ticket count mismatch');
  const mh=main.some(z=>z.key===x.finish),uh=upset.some(z=>z.key===x.finish);
  const tickets=[...main,...upset],reason=classifyTicket(x.finish,tickets);
  const m=missAudit[key]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,sameThreeWrongOrder:0,venues:{}};
  const mv=m.venues[x.venue]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,sameThreeWrongOrder:0};
  for(const q of [m,mv]){q.n++;q[reason]++;if(reason!=='hit'&&tickets.some(z=>z.key.split('-').sort().join('-')===x.finish.split('-').sort().join('-')))q.sameThreeWrongOrder++;}

  const id=x.date+':'+x.venue+':'+x.race;
  const pair=pairedResearch.get(id)||{actual:x.finish};pair[key]=mh||uh;pairedResearch.set(id,pair);
  t.breakdown[key].main+=Number(mh);t.breakdown[key].upset+=Number(uh);t[key]+=Number(mh||uh);td[key]+=Number(mh||uh);
 }
 }
 for(const x of day){if(!profiles[x.venue])continue;for(const p of [global,profiles[x.venue]]){p.n++;x.finish.split('-').map(Number).forEach((b,j)=>p.counts[j][b]++);}}
}
console.log('MORNING_VENUE_WALK_FORWARD '+JSON.stringify({comparisons,profiles:Object.fromEntries(Object.entries(profiles).map(([k,v])=>[k,v.n])),limitations:'Experimental top-10 coverage only; rank-only baseline is not current yellow predictions. Earlier dates only; venue prior shrunk toward global with 30 pseudo-races. No actual course or kado inference.'}));

 // Research-only gate: choose using strictly earlier evaluation days.
const gate={minRaces:30,minDays:5,minGain:0.03,minWinningDays:1};
function eligible(h){return h.n>=gate.minRaces&&h.days>=gate.minDays&&h.wins>=gate.minWinningDays&&(h.local-h.common)/h.n>=gate.minGain;}
const history={},selection={};
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 for(const [venue,v] of Object.entries(comparisons)){
  const d=v.days[date];if(!d)continue;
  const h=history[venue]??={n:0,days:0,wins:0,local:0,common:0};
  const s=selection[venue]??={n:0,common:0,selected:0,localRaces:0,days:{}};
  const useLocal=eligible(h);
  s.n+=d.n;s.common+=d.global;s.selected+=useLocal?d.venue:d.global;s.localRaces+=useLocal?d.n:0;
  s.days[date]={mode:useLocal?'venue':'global',n:d.n,hits:useLocal?d.venue:d.global,priorN:h.n};
  h.n+=d.n;h.days++;h.wins+=Number(d.venue>d.global);h.local+=d.venue;h.common+=d.global;
 }
}
const decisions=Object.fromEntries(Array.from({length:24},(_,i)=>{const id=String(i+1),h=history[id]??{n:0,days:0,wins:0,local:0,common:0};return [id,{...h,candidate:eligible(h),mode:'global'}]}));
console.log('MORNING_VENUE_GATE '+JSON.stringify({gate,decisions,selection,limitations:'Research only; no live activation. Candidate threshold provisional; requires independent yellow prediction validation before deployment.'}));

 // Independent course data audit: explicit source supplied through environment.
const courseTemplate=process.env.COURSE_DATA_URL_TEMPLATE||'https://boatraceopenapi.github.io/api/v1/{year}/{date}.json';
const courseSummary={},courseCoverage=[],courseSamples=[];
if(courseTemplate){
 for(const date of [...new Set(samples.map(s=>s.date))].sort()){
  try{
   const url=courseTemplate.replace('{year}',date.slice(0,4)).replace('{date}',date).replace('{isoDate}',date.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'));
   const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();let matched=0,rejected=0;
   for(const x of samples.filter(s=>s.date===date)){
    const race= data.programs?.stadiums?.[x.venue]?.races;
    // Race identity is retained separately in the sample.
    const result=race?.[x.race]?.result;
    const rows=Object.values(result?.racers||{});
    if(result?.date!==date.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')||Number(result?.stadium_number)!==Number(x.venue)||Number(result?.race_number)!==x.race||rows.length!==6||!valid(rows.map(z=>z.entry_number))||!valid(rows.map(z=>z.course_number))||!valid(rows.map(z=>z.place_number))||!rows.every(z=>Number.isFinite(z.start_timing)&&z.start_timing>=0)||result.refunds?.length||/返還|同着/.test(result.remarks||'')||rows.slice().sort((a,b)=>a.place_number-b.place_number).map(z=>z.entry_number).join('-')!==x.fullFinish){rejected++;continue;}
    const v=courseSummary[x.venue]??={n:0,courses:{},orders:{},techniques:{},outer4:{n:0,outer5:0,outer6:0}};
    v.n++;matched++;
    courseSamples.push({date,venue:x.venue,race:x.race,technique:String(result.technique_number??'unknown'),order:rows.slice().sort((a,b)=>a.place_number-b.place_number).slice(0,3).map(z=>z.course_number),rows:rows.map(z=>({boat:z.entry_number,course:z.course_number,place:z.place_number,st:z.start_timing}))});
    for(const z of rows){const p=v.courses[z.course_number]??={finishes:[0,0,0,0,0,0],stSum:0};p.finishes[z.place_number-1]++;p.stSum+=z.start_timing;}
    const order=rows.slice().sort((a,b)=>a.place_number-b.place_number).slice(0,3).map(z=>z.course_number).join('-');v.orders[order]=(v.orders[order]||0)+1;
    const key=String(result.technique_number??'unknown');v.techniques[key]=(v.techniques[key]||0)+1;
    if(rows.find(z=>z.course_number===4).place_number<=2){v.outer4.n++;for(const k of [5,6])if(rows.find(z=>z.course_number===k).place_number<=3)v.outer4['outer'+k]++;}
   }
   courseCoverage.push({date,matched,rejected});
  }catch(e){courseCoverage.push({date,error:String(e.message)});}
 }
}
console.log('MORNING_ACTUAL_COURSE_AUDIT '+JSON.stringify({configured:!!courseTemplate,courseCoverage,courseSummary,limitations:'Research only; actual course and ST are post-race data. Four-course condition is not proof of kado or makuri.'}));

 // Course-only chronological benchmark, not a deployable boat prediction.
const courseProfiles={},courseNational={n:0,orders:{}},courseTests={};
function learnCourse(p,key){p.n++;p.orders[key]=(p.orders[key]||0)+1;}
for(const date of [...new Set(courseSamples.map(x=>x.date))].sort()){
 const day=courseSamples.filter(x=>x.date===date);
 for(const x of day){
  if(!courseNational.n)continue;
  const local=courseProfiles[x.venue]||{n:0,orders:{}};
  const t=courseTests[x.venue]??={n:0,days:{},common:0,local:0};
  const d=t.days[date]??={n:0,common:0,local:0};t.n++;d.n++;
  const key=x.order.join('-');
  for(const mode of ['common','local']){
   const ranked=permutations.map(a=>{const k=a.join('-');const g=((courseNational.orders[k]||0)+1)/(courseNational.n+120);return {k,p:mode==='common'?g:((local.orders[k]||0)+30*g)/(local.n+30)};}).sort((a,b)=>b.p-a.p||a.k.localeCompare(b.k));
   if(ranked.slice(0,10).some(z=>z.k===key)){t[mode]++;d[mode]++;}
  }
 }
 for(const x of day){const key=x.order.join('-');learnCourse(courseNational,key);learnCourse(courseProfiles[x.venue]??={n:0,orders:{}},key);}
}
console.log('MORNING_COURSE_WALK_FORWARD '+JSON.stringify({samples:courseSamples.length,tests:courseTests,limitations:'Course-order top 10 benchmark only; actual entry is post-race and cannot be used as a pre-race boat mapping. Earlier dates only. No yellow prediction or odds comparison.'}));

 // Research-only adaptive selection, independently for each venue and benchmark.
function adaptiveVenueModes(tests,commonKey,localKey){
 const history={},selected={};
 const dates=[...new Set(Object.values(tests).flatMap(v=>Object.keys(v.days)))].sort();
 for(const date of dates)for(const [venue,v] of Object.entries(tests)){
  const d=v.days[date];if(!d)continue;
  const h=history[venue]??={n:0,common:0,local:0};
  const s=selected[venue]??={n:0,common:0,local:0,selected:0,localRaces:0,days:{}};
  const mode=h.n>=30&&h.local>h.common?'local':'common';
  s.n+=d.n;s.common+=d[commonKey];s.local+=d[localKey];s.selected+=d[mode==='local'?localKey:commonKey];s.localRaces+=mode==='local'?d.n:0;
  s.days[date]={mode,n:d.n,priorN:h.n};
  h.n+=d.n;h.common+=d[commonKey];h.local+=d[localKey];
 }
 const decisions=Object.fromEntries(Array.from({length:24},(_,i)=>{const venue=String(i+1),h=history[venue]??{n:0,common:0,local:0};return [venue,{...h,mode:h.n>=30&&h.local>h.common?'local':'common'}]}));
 return {decisions,selected};
}
console.log('MORNING_ADAPTIVE_VENUE_MODES '+JSON.stringify({minRaces:30,rankBenchmark:adaptiveVenueModes(comparisons,'global','venue'),courseBenchmark:adaptiveVenueModes(courseTests,'common','local'),limitations:'Research only. Independent benchmarks, not live yellow predictions. Selection uses earlier evaluation dates only; ties and insufficient data use common.'}));

console.log('MORNING_ADAPTIVE_10_4 '+JSON.stringify({tests:ticketComparisons,adaptive:adaptiveVenueModes(ticketComparisons,'common','local'),limitations:'Experimental morning rank tickets, not saved yellow tickets; no live changes. Upset excludes top-ranked winner and main tickets.'}));

 // Audit actual forward selection gains, not retrospective candidate gains.
const forward14=adaptiveVenueModes(ticketComparisons,'common','local');
const switched14={n:0,common:0,local:0,venues:{}};
for(const [venue,v] of Object.entries(forward14.selected)){
 const q={n:0,common:0,local:0,days:[]};
 for(const [date,d] of Object.entries(v.days)){
  if(d.mode!=='local')continue;
  const t=ticketComparisons[venue].days[date];
  q.n+=t.n;q.common+=t.common;q.local+=t.local;
  q.days.push({date,n:t.n,common:t.common,local:t.local,priorN:d.priorN});
 }
 if(q.n){switched14.venues[venue]=q;for(const k of ['n','common','local'])switched14[k]+=q[k];}
 if(v.selected-v.common!==q.local-q.common)throw Error('Forward selection reconciliation '+venue);
}
console.log('MORNING_10_4_SWITCH_VALIDATION '+JSON.stringify({switched:switched14,decisions:forward14.decisions,limitations:'Morning research only; selected days strictly follow prior evidence; no live activation.'}));

 // Compare fixed rolling calendar windows using strictly earlier evaluation days.
const rolling14={};
const dayNumber=d=>Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8))/86400000;
for(const window of [3,7,14]){
 const totals={n:0,common:0,selected:0,localRaces:0},venues={};
 for(const [venue,v] of Object.entries(ticketComparisons)){
  const history=[],q={n:0,common:0,selected:0,localRaces:0,days:{}};
  for(const [date,d] of Object.entries(v.days).sort(([a],[b])=>a.localeCompare(b))){
   const prior=history.filter(x=>dayNumber(date)-dayNumber(x.date)<=window);
   const h=prior.reduce((a,x)=>({n:a.n+x.n,common:a.common+x.common,local:a.local+x.local}),{n:0,common:0,local:0});
   const local=h.n>=30&&h.local>h.common;
   q.n+=d.n;q.common+=d.common;q.selected+=local?d.local:d.common;q.localRaces+=local?d.n:0;
   q.days[date]={mode:local?'local':'common',prior:h,n:d.n,common:d.common,local:d.local};
   history.push({date,...d});
  }
  venues[venue]=q;for(const k of Object.keys(totals))totals[k]+=q[k];
 }
 if(totals.n!==Object.values(ticketComparisons).reduce((a,v)=>a+v.n,0))throw Error('Rolling cohort mismatch');
 rolling14[window]={totals,venues};
}
console.log('MORNING_10_4_ROLLING_SELECTION '+JSON.stringify({windows:rolling14,minRaces:30,limitations:'Research only; calendar windows, earlier dates only, same evaluation cohort; window comparison is exploratory, not independent validation.'}));

// Fixed candidate selection based on the Dec 2 completed-day audit. Do not
// select retrospectively from the evaluation period or activate live predictions.
const lockedVenueCandidates=new Set(['3','12','14','15','19','20','23']);
const lockedFrom='20261204',lockedThrough='20261210';
const lockedTotals={n:0,common:0,local:0,selected:0,localRaces:0};
const lockedVenues={};
for(let i=1;i<=24;i++){
 const venue=String(i),candidate=lockedVenueCandidates.has(venue);
 const q={candidate,n:0,common:0,local:0,selected:0,localRaces:0,days:{},winningDays:0,losingDays:0};
 for(const [date,d] of Object.entries(ticketComparisons[venue]?.days||{}).sort(([a],[b])=>a.localeCompare(b))){
  if(date<lockedFrom||date>lockedThrough)continue;
  if(!Number.isInteger(d.n)||d.n<1||!['common','local'].every(k=>Number.isInteger(d[k])&&d[k]>=0&&d[k]<=d.n))throw Error('Locked venue audit invalid cohort '+venue);
  q.n+=d.n;q.common+=d.common;q.local+=d.local;q.selected+=candidate?d.local:d.common;q.localRaces+=candidate?d.n:0;
  q.winningDays+=Number(d.local>d.common);q.losingDays+=Number(d.local<d.common);
  q.days[date]={n:d.n,common:d.common,local:d.local,selected:candidate?d.local:d.common};
 }
 q.gainPoints=q.n?100*(q.local-q.common)/q.n:null;
 q.status=!candidate?'common_control':q.n<30?'insufficient_future_evidence':q.local>q.common?'positive_future_evidence':'no_future_gain';
 lockedVenues[venue]=q;
 for(const k of Object.keys(lockedTotals))lockedTotals[k]+=q[k];
}
if(lockedTotals.selected-lockedTotals.common!==Object.values(lockedVenues).filter(v=>v.candidate).reduce((s,v)=>s+v.local-v.common,0))throw Error('Locked selection reconciliation');
const lockedCoverage=coverage.filter(x=>x.date>=lockedFrom&&x.date<=lockedThrough);
console.log('MORNING_10_4_LOCKED_FUTURE '+JSON.stringify({selectionAsOf:'20261202',evaluation:{from:lockedFrom,through:lockedThrough},minFutureRaces:30,candidates:[...lockedVenueCandidates],totals:lockedTotals,venues:lockedVenues,coverage:lockedCoverage,limitations:'Predeclared venue selection; rolling prior-day experimental morning model; not saved production predictions. No automatic activation. Missing dates or incomplete archives limit evidence; positive status is descriptive, not statistical proof.'}));

const pairedRows=[];
const pairedAudit={n:0,oldRight:0,common:0,local:0,venues:{},coverage:[]};
for(const date of process.argv.slice(2)){
 if(![...pairedResearch.keys()].some(k=>k.startsWith(date+':')))continue;
 try{
 const d=await get('white-yellow-paired',date);
 if(!d||d.date!==date||!Array.isArray(d.details))throw Error('Unavailable paired details');
 const seen=new Set();let n=0;
 for(const row of d.details){
 const id=date+':'+row.venue+':'+row.race,p=pairedResearch.get(id);
 if(!p||seen.has(id)||p.actual!==row.actual||typeof row.rightHit!=='boolean'||typeof p.common!=='boolean'||typeof p.local!=='boolean')continue;
 seen.add(id);n++;
 pairedRows.push({date,venue:row.venue,old:Number(row.rightHit),common:Number(p.common),local:Number(p.local)});
 const v=pairedAudit.venues[row.venue]??={n:0,oldRight:0,common:0,local:0,commonOnly:0,oldOnly:0,localOnly:0,oldVsLocalOnly:0};
 v.n++;v.oldRight+=Number(row.rightHit);v.common+=Number(p.common);v.local+=Number(p.local);
 v.commonOnly+=Number(p.common&&!row.rightHit);v.oldOnly+=Number(row.rightHit&&!p.common);v.localOnly+=Number(p.local&&!row.rightHit);v.oldVsLocalOnly+=Number(row.rightHit&&!p.local);
 for(const k of ['n','oldRight','common','local'])pairedAudit[k]+=k==='n'?1:Number(k==='oldRight'?row.rightHit:p[k]);
 }
 pairedAudit.coverage.push({date,n});
 }catch(e){pairedAudit.coverage.push({date,error:String(e.message)});}
}
console.log('MORNING_YELLOW_PAIRED_14 '+JSON.stringify({...pairedAudit,limitations:'Saved right yellow 10+4 versus experimental morning 10+4, same race and result; left yellow not exposed by this API. Different pre-race information availability.'}));

const pairedSwitch={n:0,old:0,common:0,local:0,selected:0,venues:{}};
const pairedHistory={};
for(const date of [...new Set(pairedRows.map(x=>x.date))].sort()){
 const rows=pairedRows.filter(x=>x.date===date);
 for(const x of rows){
 const h=pairedHistory[x.venue]??={n:0,old:0,common:0,local:0};
 const mode=h.n<30?'old':['old','common','local'].reduce((a,b)=>h[b]>h[a]?b:a,'old');
 const v=pairedSwitch.venues[x.venue]??={n:0,old:0,common:0,local:0,selected:0,days:{}};
 for(const t of [v,pairedSwitch]){t.n++;for(const k of ['old','common','local'])t[k]+=x[k];t.selected+=x[mode];}
 v.days[date]={mode,priorN:h.n};
 }
 for(const x of rows){const h=pairedHistory[x.venue];h.n++;for(const k of ['old','common','local'])h[k]+=x[k];}
}
if(pairedSwitch.n!==pairedAudit.n||pairedSwitch.old!==pairedAudit.oldRight||pairedSwitch.common!==pairedAudit.common||pairedSwitch.local!==pairedAudit.local)throw Error('Paired selection reconciliation failed');
console.log('MORNING_YELLOW_PAIRED_SWITCH '+JSON.stringify({...pairedSwitch,minRaces:30,limitations:'Research only; prior paired days only, ties retain old; differing information availability.'}));

for(const [mode,m] of Object.entries(missAudit)){
 for(const q of [m,...Object.values(m.venues)])if(q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing)throw Error('Miss audit reconciliation '+mode);
}
console.log('MORNING_HYPOTHESIS_MISS '+JSON.stringify({modes:missAudit,limitations:'Research tickets only; prefix categories mutually exclusive; sameThreeWrongOrder is overlapping diagnostic, not causal proof.'}));

for(const q of Object.values(h2Results))if(q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing)throw Error('H2 reconciliation');
console.log('MORNING_HYPOTHESIS_H2 '+JSON.stringify({variants:h2Variants,results:h2Results,limitations:'Exploratory rank and finish prior weighting; earlier dates only; independent future confirmation required.'}));

const h2Forward={n:0,baseline:0,selected:0,days:{}};
const h2History=Object.fromEntries(Object.keys(h2Results).map(k=>[k,0]));
let h2PriorN=0;
for(const date of Object.keys(h2Results.balanced.days).sort()){
 const base=h2Results.balanced.days[date];
 const chosen=h2PriorN>=150?Object.keys(h2History).reduce((a,b)=>h2History[b]>h2History[a]?b:a,'balanced'):'balanced';
 const selected=h2Results[chosen].days[date];
 for(const [k,v] of Object.entries(h2Results)){if(v.days[date]?.n!==base.n)throw Error('H2 grid cohort mismatch');h2History[k]+=v.days[date].hit;}
 h2Forward.n+=base.n;h2Forward.baseline+=base.hit;h2Forward.selected+=selected.hit;
 h2Forward.days[date]={chosen,priorN:h2PriorN,n:base.n,baseline:base.hit,selected:selected.hit};h2PriorN+=base.n;
}
console.log('MORNING_H2_GRID_FORWARD '+JSON.stringify({forward:h2Forward,variants:Object.keys(h2Results).length,limitations:'Exploratory historical selection, not independent future confirmation; no live changes.'}));

const h3Summary={},h3Selection={n:0,baseline:0,selected:0,localRaces:0,venues:{}};
for(const [venue,days] of Object.entries(h3Tests)){
 let n=0;const history={},v={n:0,baseline:0,selected:0,localRaces:0,days:{}};
 for(const [date,d] of Object.entries(days).sort(([a],[b])=>a.localeCompare(b))){
 const keys=Object.keys(d.hits);if(keys.length!==16||keys.some(k=>d.hits[k]>d.n))throw Error('H3 cohort');
 const chosen=n>=30?keys.reduce((a,b)=>(history[b]||0)>(history[a]||0)?b:a,'common_0'):'common_0';
 for(const q of [v,h3Selection]){q.n+=d.n;q.baseline+=d.hits.common_0;q.selected+=d.hits[chosen];q.localRaces+=chosen.startsWith('local')?d.n:0;}
 v.days[date]={chosen,priorN:n,n:d.n,baseline:d.hits.common_0,selected:d.hits[chosen]};
 for(const k of keys){history[k]=(history[k]||0)+d.hits[k];const q=h3Summary[k]??={n:0,hit:0};q.n+=d.n;q.hit+=d.hits[k];}n+=d.n;
 }h3Selection.venues[venue]={...v,history};
}
if(h3Selection.baseline!==h2Results['grid_0.35_0.5_0.5'].hit||h3Selection.n!==h2Results.balanced.n)throw Error('H3 baseline reconciliation');
console.log('MORNING_H3_BATCH '+JSON.stringify({summary:h3Summary,selection:h3Selection,limitations:'Deltas relative to archived scores, not absolute boat1 bonus; historical score versions mixed. Research only, 30-race selection exploratory.'}));

const h4={national:{},venues:{},days:{}};
for(const x of samples){
 const a=x.scores;
 for(const [name,i,j] of [['rank1_2',0,1],['rank2_3',1,2],['rank3_4',2,3],['rank1_6',0,5]]){
 const gap=a[i].score-a[j].score,bucket=gap<=1?'0-1':gap<=3?'1-3':gap<=5?'3-5':gap<=10?'5-10':'over10';
 const key=name+':'+bucket,finish=x.fullFinish.split('-').map(Number);
 for(const map of [h4.national,h4.venues[x.venue]??={},h4.days[x.date]??={}]){
 const q=map[key]??={n:0,higherWins:0,lowerWins:0,higherTop3:0,lowerTop3:0,higherAhead:0};
 q.n++;q.higherWins+=Number(finish[0]===a[i].boat);q.lowerWins+=Number(finish[0]===a[j].boat);q.higherTop3+=Number(finish.indexOf(a[i].boat)<3);q.lowerTop3+=Number(finish.indexOf(a[j].boat)<3);q.higherAhead+=Number(finish.indexOf(a[i].boat)<finish.indexOf(a[j].boat));
 }
 }
}
for(const name of ['rank1_2','rank2_3','rank3_4','rank1_6'])if(Object.entries(h4.national).filter(([k])=>k.startsWith(name+':')).reduce((n,[,v])=>n+v.n,0)!==samples.length)throw Error('H4 cohort mismatch');
console.log('MORNING_H4_SCORE_GAPS '+JSON.stringify({matched:samples.length,...h4,limitations:'Descriptive archived score gaps, mixed score versions; no causal or prospective claims.'}));

const gapBase=gapTests['1:0:false'];
if(gapBase.hit!==h2Results['grid_0.35_0.5_0.5'].hit||gapBase.n!==h2Results.balanced.n)throw Error('Gap baseline mismatch');
const gapForward={n:0,baseline:0,selected:0,days:{}},gapHistory=Object.fromEntries(Object.keys(gapTests).map(k=>[k,0]));
for(const date of Object.keys(gapBase.days).sort()){
 const b=gapBase.days[date],chosen=gapForward.n>=150?Object.keys(gapHistory).reduce((a,k)=>gapHistory[k]>gapHistory[a]?k:a,'1:0:false'):'1:0:false';
 gapForward.days[date]={chosen,n:b.n,baseline:b.hit,selected:gapTests[chosen].days[date].hit};
 gapForward.n+=b.n;gapForward.baseline+=b.hit;gapForward.selected+=gapTests[chosen].days[date].hit;
 for(const [k,v] of Object.entries(gapTests)){if(v.days[date].n!==b.n)throw Error('Gap cohort');gapHistory[k]+=v.days[date].hit;}
}
console.log('MORNING_H4_GAP_VARIANTS '+JSON.stringify({tests:gapTests,forward:gapForward,limitations:'Exploratory rank-weight adjustments; not independent future validation; no live changes.'}));

 // H5: conditional boat-number priors using only earlier dated finishes.
const h5Global={n:0,first:{},pair:{},pos:Array.from({length:3},()=>Array(7).fill(0))},h5Local={},h5Tests={};
const h5Modes=['base','second20','second40','both20','both40','localSecond20','localBoth20','localBoth40'];
function h5Learn(p,x){
 const [a,b,c]=x.finish.split('-').map(Number),f=p.first[a]??={n:0,counts:Array(7).fill(0)},q=p.pair[a+'-'+b]??={n:0,counts:Array(7).fill(0)};
 p.n++;f.n++;f.counts[b]++;q.n++;q.counts[c]++;[a,b,c].forEach((z,i)=>p.pos[i][z]++);
}
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 for(const x of day){
 if(!h5Global.n)continue;
 const lp=h5Local[x.venue];
 for(const mode of h5Modes){
 const strength=mode.endsWith('40')?40:20,local=mode.startsWith('local'),both=/both/i.test(mode),blend=[.35,.5,.5];
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((score,b,j)=>{
 const rank=weights[x.rank.indexOf(b)]/21,g=(h5Global.pos[j][b]+2)/(h5Global.n+12);
 let prior=g;
 if(mode!=='base'&&(j===1||j===2&&both)){
 const k=j===1?t[0]:t[0]+'-'+t[1],table=j===1?'first':'pair';
 const q=h5Global[table][k],r=lp?.[table]?.[k];
 prior=((q?.counts[b]||0)+strength*g)/((q?.n||0)+strength);
 if(local)prior=((r?.counts[b]||0)+strength*prior)/((r?.n||0)+strength);
 }
 return score+Math.log((1-blend[j])*rank+blend[j]*prior);
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('H5 ticket mismatch');
 const reason=classifyTicket(x.finish,[...main,...upset]),q=h5Tests[mode]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,venues:{},days:{}};
 for(const v of [q,q.venues[x.venue]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0},q.days[date]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0}]){v.n++;v[reason]++;}
 }
 }
 for(const x of day){h5Learn(h5Global,x);h5Learn(h5Local[x.venue]??={n:0,first:{},pair:{},pos:Array.from({length:3},()=>Array(7).fill(0))},x);}
}
if(h5Tests.base?.hit!==h2Results['grid_0.35_0.5_0.5'].hit||h5Tests.base.n!==h2Results.balanced.n)throw Error('H5 baseline mismatch');
for(const q of Object.values(h5Tests))if(q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing||q.n!==h5Tests.base.n)throw Error('H5 cohort mismatch');
console.log('MORNING_H5_CONDITIONAL '+JSON.stringify({tests:h5Tests,limitations:'Boat-number priors, earlier dates only, exploratory. No actual entry data used for pre-race mapping.'}));
 // H6: observed actual-course followers and finishing methods, descriptive only.
const h6={national:{},venues:{},days:{}};
for(const x of courseSamples){
 const r4=x.rows.find(z=>z.course===4),r5=x.rows.find(z=>z.course===5),r6=x.rows.find(z=>z.course===6);
 const condition=r4.place===1?'first':r4.place===2?'second':'outsideTop2';
 for(const key of [condition,condition+':technique:'+x.technique]){
 for(const map of [h6.national,h6.venues[x.venue]??={},h6.days[x.date]??={}]){
 const q=map[key]??={n:0,c5Top3:0,c6Top3:0,eitherTop3:0,bothTop3:0,c5Ahead:0};
 q.n++;q.c5Top3+=Number(r5.place<=3);q.c6Top3+=Number(r6.place<=3);q.eitherTop3+=Number(r5.place<=3||r6.place<=3);q.bothTop3+=Number(r5.place<=3&&r6.place<=3);q.c5Ahead+=Number(r5.place<r4.place);
 }
 }
}
if(['first','second','outsideTop2'].reduce((n,k)=>n+(h6.national[k]?.n||0),0)!==courseSamples.length)throw Error('H6 cohort mismatch');
console.log('MORNING_H6_COURSE_FOLLOWER '+JSON.stringify({matched:courseSamples.length,...h6,limitations:'Post-race actual course; course 4 not necessarily kado. Technique code describes race winner only; no causal inference or pre-race usage.'}));

 // H7: join verified pre-deadline exhibition observations, without imputing average ST.
const raceKey=x=>x.date+':'+x.venue+':'+x.race;
const h7Course=new Map(courseSamples.map(x=>[raceKey(x),x]));
const h7Before=new Map(),h7Coverage=[];
const validST=t=>typeof t==='number'&&Number.isFinite(t)&&t>=0&&t<=1;
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 try{
 const d=await get('before-observations',date);
 if(!d||d.date!==date||!Array.isArray(d.records)){h7Coverage.push({date,n:day.length,status:'unavailable',matched:0});continue;}
 let n=0;
 for(const x of day){
 const rows=d.records.filter(r=>r.date===date&&Number(r.venue)===Number(x.venue)&&Number(r.race)===x.race&&r.kind==='start'&&r.data?.verified===true&&Date.parse(r.deadlineAt)===Date.parse(x.deadlineAt)&&Date.parse(r.capturedAt)<Date.parse(x.deadlineAt)&&Date.parse(x.deadlineAt)-Date.parse(r.capturedAt)<=900000&&Array.isArray(r.data.rows)&&valid(r.data.rows.map(z=>z.boat)));
 if(!rows.length)continue;
 const r=rows.sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt))[0];
 const timings=r.data.rows.map(z=>({boat:z.boat,st:z.startTiming,course:z.course,style:z.startStyle,styleVerified:z.startStyleVerified===true}));
 if(!timings.every(z=>validST(z.st)))continue;
 h7Before.set(raceKey(x),timings);n++;
 }
 h7Coverage.push({date,n:day.length,status:'ok',matched:n});
 }catch(e){h7Coverage.push({date,n:day.length,status:'error',matched:0,error:String(e.message)});}
}
const h7={n:0,boats:0,absoluteErrorSum:0,slowerBy005:0,fasterBy005:0,fastestActualTop3:0,fastestExhibitionTop3:0,styleComplete:0,venues:{}};
for(const [key,rows] of h7Before){
 const c=h7Course.get(key);if(!c)continue;
 const v=h7.venues[c.venue]??={n:0,boats:0,absoluteErrorSum:0,slowerBy005:0,fasterBy005:0,fastestActualTop3:0,fastestExhibitionTop3:0,styleComplete:0};
 const fastest=arr=>arr.filter(z=>z.st===Math.min(...arr.map(z=>z.st)));
 const top3=arr=>fastest(arr).some(z=>c.rows.find(y=>y.boat===z.boat)?.place<=3);
 for(const q of [h7,v]){
 q.n++;q.fastestActualTop3+=Number(top3(c.rows));q.fastestExhibitionTop3+=Number(top3(rows));q.styleComplete+=Number(rows.every(z=>z.styleVerified&&['S','D'].includes(z.style)));
 for(const r of rows){const a=c.rows.find(z=>z.boat===r.boat);if(!a||!validST(a.st))continue;const delta=a.st-r.st;q.boats++;q.absoluteErrorSum+=Math.abs(delta);q.slowerBy005+=Number(delta>=.05-1e-9);q.fasterBy005+=Number(delta<=-.05+1e-9);}
 }
}
const h7Prior={n:0,pos:Array.from({length:3},()=>Array(7).fill(0))},h7Tests={};
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 for(const x of day){
 const rows=h7Before.get(raceKey(x));if(!rows||!h7Prior.n)continue;
 for(const weight of [0,.1,.2,.3]){
 const stRank=Object.fromEntries(rows.map(r=>[r.boat,(rows.filter(z=>z.st>r.st).length+(rows.filter(z=>z.st===r.st).length+1)/2)/21]));
 const blend=[.35,.5,.5];
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{const rank=weights[x.rank.indexOf(b)]/21,prior=(h7Prior.pos[j][b]+2)/(h7Prior.n+12),p=(1-blend[j])*rank+blend[j]*prior;return s+Math.log((1-weight)*p+weight*stRank[b]);},0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('H7 ticket mismatch');
 const reason=classifyTicket(x.finish,[...main,...upset]),q=h7Tests[weight]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,days:{},venues:{}};
 for(const v of [q,q.days[date]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0},q.venues[x.venue]??={n:0,hit:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0}]){v.n++;v[reason]++;}
 }
 }
 for(const x of day){h7Prior.n++;x.finish.split('-').map(Number).forEach((b,j)=>h7Prior.pos[j][b]++);}
}
for(const q of Object.values(h7Tests))if(q.n!==h7Tests[0].n||q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing)throw Error('H7 cohort mismatch');
console.log('MORNING_H7_START_DIAGNOSTIC '+JSON.stringify({coverage:h7Coverage,observed:h7,tests:h7Tests,limitations:'Complete valid pre-deadline exhibition ST only; This original benchmark does not use archived average ST. Actual ST is post-race diagnostic only, never prediction input. S/D coverage is archived observations only, not manual yellow records. No imputation.'}));
 // H8: relative inner/outer position, with ties excluded; separate boat-number and actual-course views.
const h8={boat:{national:{},venues:{}},actualCourse:{national:{},venues:{}}};
function h8Add(x,ordered,view){
 const scores=new Map(x.scores.map(z=>[z.boat,z.score])),finish=x.fullFinish.split('-').map(Number);
 for(let i=0;i<5;i++)for(let j=i+1;j<6;j++){
 const inner=ordered[i],outer=ordered[j],gap=scores.get(inner.boat)-scores.get(outer.boat);
 if(!(gap>0))continue;
 const delta=gap<=1?'0-1':gap<=3?'1-3':gap<=5?'3-5':gap<=10?'5-10':'over10';
 const keys=['all',i+1+'-'+(j+1),j===i+1?'adjacent':'nonadjacent','gap:'+delta];
 if(validST(inner.st)&&validST(outer.st))keys.push('ST:'+(outer.st<inner.st?'outerFaster':outer.st>inner.st?'innerFaster':'tie'));
 const lost=finish.indexOf(outer.boat)<finish.indexOf(inner.boat);
 for(const k of keys)for(const map of [view.national,view.venues[x.venue]??={}]){
 const q=map[k]??={pairs:0,outerAhead:0,outerWin:0,outerTop3:0,innerOutsideTop3:0,outerAheadInnerOutsideTop3:0};
 q.pairs++;q.outerAhead+=Number(lost);q.outerWin+=Number(finish[0]===outer.boat);q.outerTop3+=Number(finish.indexOf(outer.boat)<3);q.innerOutsideTop3+=Number(finish.indexOf(inner.boat)>=3);q.outerAheadInnerOutsideTop3+=Number(lost&&finish.indexOf(inner.boat)>=3);
 }
 }
}
for(const x of samples){
 h8Add(x,[1,2,3,4,5,6].map(boat=>({boat})),h8.boat);
 const c=h7Course.get(raceKey(x));if(c)h8Add(x,c.rows.slice().sort((a,b)=>a.course-b.course),h8.actualCourse);
}
for(const view of Object.values(h8))for(const map of [view.national,...Object.values(view.venues)])if((map.all?.pairs||0)!==(map.adjacent?.pairs||0)+(map.nonadjacent?.pairs||0))throw Error('H8 cohort mismatch');
console.log('MORNING_H8_RELATIVE_INNER '+JSON.stringify({races:samples.length,actualCourseRaces:courseSamples.length,...h8,limitations:'Pairs, not unique races; equal scores excluded; inner is relative, includes 4 vs 5/6. Actual course and race ST are post-race descriptions, not prediction inputs.'}));

 // H9: equal-size research coverage comparison; never changes saved predictions.
const h9Prior={n:0,pos:Array.from({length:3},()=>Array(7).fill(0))},h9Tests={};
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 for(const x of day){
 if(!h9Prior.n)continue;
 for(const model of ['base','gap5']){
 const blend=[.35,.5,.5],a=x.scores,g34=a[2].score-a[3].score;
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{
 let r=weights[x.rank.indexOf(b)]/21;
 if(model==='gap5'&&j===2&&g34<=5&&b===a[3].boat)r*=1.1;
 return s+Math.log((1-blend[j])*r+blend[j]*(h9Prior.pos[j][b]+2)/(h9Prior.n+12));
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 for(const mainN of [6,8,10,12,14]){
 const main=ordered.slice(0,mainN),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,14-mainN);
 if(main.length!==mainN||upset.length!==14-mainN||new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('H9 ticket mismatch');
 const reason=classifyTicket(x.finish,[...main,...upset]),mh=Number(main.some(z=>z.key===x.finish)),uh=Number(upset.some(z=>z.key===x.finish));
 const key=model+'_'+mainN+'_'+(14-mainN),empty=()=>({n:0,hit:0,main:0,upset:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0});
 const q=h9Tests[key]??={...empty(),days:{},venues:{}};
 for(const v of [q,q.days[date]??=empty(),q.venues[x.venue]??=empty()]){v.n++;v[reason]++;v.main+=mh;v.upset+=uh;}
 }
 }
 }
 for(const x of day){h9Prior.n++;x.finish.split('-').map(Number).forEach((b,j)=>h9Prior.pos[j][b]++);}
}
const h9Base=h9Tests.base_10_4;
if(h9Base.hit!==h2Results['grid_0.35_0.5_0.5'].hit||h9Tests.gap5_10_4.hit!==gapTests['5:0.1:false'].hit)throw Error('H9 baseline mismatch');
for(const q of Object.values(h9Tests))if(q.n!==h9Base.n||q.hit!==q.main+q.upset||q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing)throw Error('H9 cohort mismatch');
const h9History=Object.fromEntries(Object.keys(h9Tests).map(k=>[k,0])),h9Forward={n:0,baseline:0,selected:0,days:{}};
for(const date of Object.keys(h9Base.days).sort()){
 const b=h9Base.days[date],chosen=h9Forward.n>=150?Object.keys(h9History).reduce((a,k)=>h9History[k]>h9History[a]?k:a,'base_10_4'):'base_10_4',t=h9Tests[chosen].days[date];
 h9Forward.days[date]={chosen,priorN:h9Forward.n,n:b.n,baseline:b.hit,selected:t.hit};h9Forward.n+=b.n;h9Forward.baseline+=b.hit;h9Forward.selected+=t.hit;
 for(const [k,v] of Object.entries(h9Tests)){if(v.days[date].n!==b.n)throw Error('H9 day cohort');h9History[k]+=v.days[date].hit;}
}
console.log('MORNING_H9_ALLOCATION '+JSON.stringify({tests:h9Tests,forward:h9Forward,limitations:'Exploratory equal-14 coverage benchmark, not profitability; archived morning score only. No deployment or change to fixed live 10+4. Independent future confirmation needed.'}));

 // Compare the archived average ST substitution against actual ST on the same boats.
 // No actual race ST is used to construct a pre-race estimate.
const avgCoverage={races:samples.length,completeAverage:0,completeExhibition:h7Before.size,pairedRaces:0,days:{},venues:{}};
const avgEmpty=()=>({boats:0,averageAbs:0,exhibitionAbs:0,substitutionAbs:0,substituted:0,subImproved:0,subWorse:0,subEqual:0,slowExhibitionAbs:0,slowAverageAbs:0});
const avgMetrics=avgEmpty(),avgVenues={},avgDays={};
const validAverage=t=>typeof t==='number'&&Number.isFinite(t)&&t>=0&&t<=.5;
for(const x of samples){
 const v=avgCoverage.venues[x.venue]??={races:0,completeAverage:0,pairedRaces:0},d=avgCoverage.days[x.date]??={races:0,completeAverage:0,pairedRaces:0};v.races++;d.races++;
 const a=x.averageST;
 if(!Array.isArray(a)||!valid(a.map(z=>z.boat))||!a.every(z=>validAverage(z.st)))continue;
 for(const q of [avgCoverage,v,d])q.completeAverage++;
 const ex=h7Before.get(raceKey(x)),actual=h7Course.get(raceKey(x));if(!ex||!actual||!actual.rows.every(z=>validST(z.st)))continue;
 for(const q of [avgCoverage,v,d])q.pairedRaces++;
 const venue=avgVenues[x.venue]??=avgEmpty(),day=avgDays[x.date]??=avgEmpty();
 for(const z of a){
 const e=ex.find(y=>y.boat===z.boat).st,t=actual.rows.find(y=>y.boat===z.boat).st,sub=Math.min(e,z.st);
 const ae=Math.abs(z.st-t),ee=Math.abs(e-t),se=Math.abs(sub-t);
 for(const q of [avgMetrics,venue,day]){
 q.boats++;q.averageAbs+=ae;q.exhibitionAbs+=ee;q.substitutionAbs+=se;
 if(e>z.st){q.substituted++;q.slowExhibitionAbs+=ee;q.slowAverageAbs+=ae;if(se<ee-1e-9)q.subImproved++;else if(se>ee+1e-9)q.subWorse++;else q.subEqual++;}
 }
 }
}
for(const q of [avgMetrics,...Object.values(avgVenues),...Object.values(avgDays)])if(q.substituted!==q.subImproved+q.subWorse+q.subEqual)throw Error('Average ST subgroup mismatch');
if(avgMetrics.boats!==6*avgCoverage.pairedRaces)throw Error('Average ST cohort mismatch');
console.log('MORNING_AVERAGE_ST_VALIDATION '+JSON.stringify({coverage:avgCoverage,metrics:avgMetrics,venues:avgVenues,days:avgDays,limitations:'Same-boat ST estimation error only, not a ticket-performance comparison. Requires archived numeric average and exhibition ST for all six boats. Invalid exhibition ST substitution excluded; no missing-data imputation. Zero coverage before API deployment is expected.'}));

 // Fixed-cohort comparison of pre-deadline ST inputs; actual ST never enters the model.
const stMethods={average:0,weighted75:.25,weighted50:.5,weighted25:.75,exhibition:1,substitution:null};
const stPrior={n:0,pos:Array.from({length:3},()=>Array(7).fill(0))};
const stAudit={paired:{},averageAvailable:{}};
const stEmpty=()=>({n:0,hit:0,main:0,upset:0,winnerMissing:0,secondPrefixMissing:0,thirdPrefixMissing:0,gain:0,loss:0});
function stEvaluate(x,values,weight){
 const ranks=values?Object.fromEntries(values.map(r=>[r.boat,(values.filter(z=>z.st>r.st).length+(values.filter(z=>z.st===r.st).length+1)/2)/21])):null;
 const blend=[.35,.5,.5];
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((s,b,j)=>{
 const rank=weights[x.rank.indexOf(b)]/21,prior=(stPrior.pos[j][b]+2)/(stPrior.n+12),p=(1-blend[j])*rank+blend[j]*prior;
 return s+Math.log(weight===0?p:(1-weight)*p+weight*ranks[b]);
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('ST comparison count');
 return {reason:classifyTicket(x.finish,[...main,...upset]),main:Number(main.some(z=>z.key===x.finish)),upset:Number(upset.some(z=>z.key===x.finish))};
}
function stRecord(group,key,x,result,baseResult){
 const q=group[key]??={...stEmpty(),days:{},venues:{}};
 for(const v of [q,q.days[x.date]??=stEmpty(),q.venues[x.venue]??=stEmpty()]){
 v.n++;v[result.reason]++;v.main+=result.main;v.upset+=result.upset;
 v.gain+=Number(result.reason==='hit'&&baseResult.reason!=='hit');v.loss+=Number(result.reason!=='hit'&&baseResult.reason==='hit');
 }
}
for(const date of [...new Set(samples.map(x=>x.date))].sort()){
 const day=samples.filter(x=>x.date===date);
 for(const x of day){
 const a=x.averageST;if(!stPrior.n||!Array.isArray(a)||!valid(a.map(z=>z.boat))||!a.every(z=>validAverage(z.st)))continue;
 const baseline=stEvaluate(x,null,0);
 stRecord(stAudit.averageAvailable,'baseline',x,baseline,baseline);
 for(const w of [.1,.2,.3])stRecord(stAudit.averageAvailable,'average_'+w,x,stEvaluate(x,a,w),baseline);
 const ex=h7Before.get(raceKey(x));if(!ex)continue;
 stRecord(stAudit.paired,'baseline',x,baseline,baseline);
 for(const [method,f] of Object.entries(stMethods)){
 const values=a.map(z=>{const e=ex.find(y=>y.boat===z.boat).st;return {boat:z.boat,st:Math.round((f===null?Math.min(z.st,e):(1-f)*z.st+f*e)*1000000)/1000000};});
 for(const w of [.1,.2,.3])stRecord(stAudit.paired,method+'_'+w,x,stEvaluate(x,values,w),baseline);
 }
 }
 for(const x of day){stPrior.n++;x.finish.split('-').map(Number).forEach((b,j)=>stPrior.pos[j][b]++);}
}
for(const group of Object.values(stAudit))for(const q of Object.values(group)){
 if(q.n!==group.baseline.n||q.hit!==q.main+q.upset||q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing||q.hit-group.baseline.hit!==q.gain-q.loss)throw Error('ST paired reconciliation');
}
console.log('MORNING_ST_PAIRED_METHODS '+JSON.stringify({groups:stAudit,limitations:'Research-only 10+4 coverage comparison. Identical cohorts within each group, prior dates only for historical position frequencies. Average-only cohort is larger and must not be compared directly with paired cohort. Missing data excluded; actual race ST not used as input. Exploratory historical results, not independent validation.'}));

 // Fixed research reference derived from the 965 verified results in Actions 46797828916 attempt 4.
 // Future dates cannot modify these counts, modes or thresholds.
const fixedPrior=Object.freeze({n:965,pos:[[0,541,136,120,97,51,20],[0,156,254,228,143,121,63],[0,93,172,183,181,171,165]].map(Object.freeze)});
const fixedStart='20261202',fixedModes=['baseline','gap5','average10','substitution10'],fixedGroups={all:{},averageAvailable:{},paired:{}};
const fixedCoverage={n:0,averageAvailable:0,paired:0,days:{}};
function fixedEvaluate(x,mode,avg,ex){
 const gap=x.scores[2].score-x.scores[3].score;
 const st=mode==='average10'?avg:mode==='substitution10'&&avg&&ex?avg.map(z=>({boat:z.boat,st:Math.min(z.st,ex.find(e=>e.boat===z.boat).st)})):null;
 const sr=st?Object.fromEntries(st.map(z=>[z.boat,(st.filter(e=>e.st>z.st).length+(st.filter(e=>e.st===z.st).length+1)/2)/21])):null;
 const ordered=permutations.map(t=>({key:t.join('-'),score:t.reduce((sum,b,j)=>{
 let rank=weights[x.rank.indexOf(b)]/21;
 if(mode==='gap5'&&j===2&&gap<=5&&b===x.scores[3].boat)rank*=1.1;
 const w=[.35,.5,.5][j],p=(1-w)*rank+w*(fixedPrior.pos[j][b]+2)/(fixedPrior.n+12);
 return sum+Math.log(sr?.[b]!=null?.9*p+.1*sr[b]:p);
 },0)})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=ordered.slice(0,10),used=new Set(main.map(z=>z.key)),upset=ordered.filter(z=>!used.has(z.key)&&Number(z.key.split('-')[0])!==x.rank[0]).slice(0,4);
 if(new Set([...main,...upset].map(z=>z.key)).size!==14)throw Error('Fixed holdout ticket count');
 return {reason:classifyTicket(x.finish,[...main,...upset]),main:Number(main.some(z=>z.key===x.finish)),upset:Number(upset.some(z=>z.key===x.finish))};
}
for(const x of samples.filter(x=>x.date>=fixedStart)){
 const avg=Array.isArray(x.averageST)&&valid(x.averageST.map(z=>z.boat))&&x.averageST.every(z=>validAverage(z.st))?x.averageST:null;
 const ex=h7Before.get(raceKey(x)),day=fixedCoverage.days[x.date]??={n:0,averageAvailable:0,paired:0};
 for(const q of [fixedCoverage,day]){q.n++;q.averageAvailable+=Number(!!avg);q.paired+=Number(!!avg&&!!ex);}
 const baseline=fixedEvaluate(x,'baseline',null,null);
 for(const [key,eligible,modes] of [['all',true,fixedModes.slice(0,2)],['averageAvailable',!!avg,fixedModes.slice(0,3)],['paired',!!avg&&!!ex,fixedModes]]){
 if(!eligible)continue;
 for(const mode of modes)stRecord(fixedGroups[key],mode,x,fixedEvaluate(x,mode,avg,ex),baseline);
 }
}
for(const group of Object.values(fixedGroups))for(const q of Object.values(group)){
 if(q.n!==group.baseline.n||q.hit!==q.main+q.upset||q.n!==q.hit+q.winnerMissing+q.secondPrefixMissing+q.thirdPrefixMissing||q.hit-group.baseline.hit!==q.gain-q.loss)throw Error('Fixed holdout reconciliation');
}
console.log('MORNING_FIXED_HOLDOUT '+JSON.stringify({version:'20261202-v1',start:fixedStart,training:fixedPrior,coverage:fixedCoverage,groups:fixedGroups,status:fixedCoverage.n?'available':'awaiting_completed_dates',limitations:'Frozen reference counts and coefficients; retrospective replay of archived pre-deadline inputs on new completed dates, not timestamped live predictions. Rolling archive window; no deployment. Same-cohort comparisons only. No result on dates without verified records.'}));


function auditAbilityInner(samples,courseSamples){
 const key=x=>x.date+':'+x.venue+':'+x.race,actual=new Map(courseSamples.map(x=>[key(x),x])),groups={},coverage={races:samples.length,national:0,local:0,averageST:0,actualCourse:0};
 const winBand=d=>d<-.5?'inner_stronger':d>.5?'outer_stronger':'within_0.5';
 const stBand=d=>d<-.025?'inner_faster':d>.025?'outer_faster':'within_0.025';
 const validNum=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
 const add=(k,f,win,technique)=>{const g=groups[k]??={n:0,oneFirst:0,oneSecond:0,oneThird:0,oneOut:0,outerWins:0,techniques:{}};g.n++;g[f===0?'oneFirst':f===1?'oneSecond':f===2?'oneThird':'oneOut']++;g.outerWins+=+win;if(win&&technique!=null)g.techniques[technique]=(g.techniques[technique]||0)+1;};
 for(const x of samples){
  const a=x.ability;if(!Array.isArray(a)||a.length!==6||new Set(a.map(z=>z.boat)).size!==6||!a.every(z=>Number.isInteger(z.boat)&&z.boat>=1&&z.boat<=6))continue;
  const by=new Map(a.map(z=>[z.boat,z])),order=x.fullFinish.split('-').map(Number),f=order.indexOf(1),c=actual.get(key(x)),hasST=a.every(z=>validNum(z.averageST,.5));coverage.averageST+=+hasST;coverage.actualCourse+=+!!c;
  for(const field of ['national','local']){
   if(!a.every(z=>validNum(z[field],10)&&z[field]>0))continue;coverage[field]++;
   const g12=winBand(by.get(2)[field]-by.get(1)[field]),st12=hasST?stBand(by.get(1).averageST-by.get(2).averageST):'missing',tech=c?.technique;
   add(field+'|one_two|'+g12,f,order[0]===2,tech);add(field+'|one_two|'+g12+'|'+st12,f,order[0]===2,tech);
   // Denominators include ALL eligible races for each outer boat; no winner-only selection.
   for(let b=2;b<=6;b++){
    const inner=by.get(b-1),outer=by.get(b),g=winBand(outer[field]-inner[field]),st=hasST?stBand(inner.averageST-outer.averageST):'missing';
    add(field+'|boat'+b+'|'+g,f,order[0]===b,tech);add(field+'|boat'+b+'|'+g+'|'+st,f,order[0]===b,tech);
    if(b>=3)add(field+'|boat'+b+'|one_two:'+g12+'|'+g+'|'+st,f,order[0]===b,tech);
   }
   if(c){
    const rs=c.rows.slice().sort((a,b)=>a.course-b.course);if(rs[0].boat!==1)continue;
    for(let i=1;i<6;i++){const inner=by.get(rs[i-1].boat),outer=by.get(rs[i].boat),g=winBand(outer[field]-inner[field]),st=hasST?stBand(inner.averageST-outer.averageST):'missing';add(field+'|actualCourse'+(i+1)+'|'+g+'|'+st,f,order[0]===outer.boat,tech);}
   }
  }
 }
 for(const g of Object.values(groups))if(g.n!==g.oneFirst+g.oneSecond+g.oneThird+g.oneOut||g.outerWins>g.n)throw Error('Ability count reconciliation');
 return {coverage,groups,note:'National and local win rates independent; local 0 excluded, no substitution. Thresholds exploratory: win rate 0.5, average ST 0.025 s. Actual course and technique are post-race diagnostics. No direct turn-position evidence. No saved predictions changed.'};
}

console.log('MORNING_ABILITY_INNER_AUDIT '+JSON.stringify(auditAbilityInner(samples,courseSamples)));


function auditAbilityThresholds(samples,courseSamples){
 const key=x=>x.date+':'+x.venue+':'+x.race,actual=new Map(courseSamples.map(x=>[key(x),x]));
 const validNum=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max;
 const wins=[.3,.5,1],starts=[.01,.02,.03],split='20261201',out={};
 const bucket=()=>({n:0,first:0,second:0,third:0,out:0,outerWins:0,outerWinOneSecond:0,outerWinOneOut:0,techniqueKnown:0,techniques:{}});
 function add(q,x,b){
  const f=x.finish.indexOf(1),win=x.finish[0]===b;
  q.n++;q[['first','second','third','out','out','out'][f]]++;q.outerWins+=+win;
  q.outerWinOneSecond+=+(win&&f===1);q.outerWinOneOut+=+(win&&f>=3);
  if(win&&x.technique!=null){q.techniqueKnown++;q.techniques[x.technique]=(q.techniques[x.technique]||0)+1;}
 }
 for(const field of ['national','local']){
  const rows=samples.flatMap(x=>{
   const a=x.ability;
   if(!Array.isArray(a)||a.length!==6||new Set(a.map(z=>z.boat)).size!==6||!a.every(z=>Number.isInteger(z.boat)&&z.boat>=1&&z.boat<=6&&validNum(z[field],10)&&validNum(z.averageST,.5)))return [];
   const by=Object.fromEntries(a.map(z=>[z.boat,z])),finish=x.fullFinish.split('-').map(Number);
   if(finish.length!==6||new Set(finish).size!==6||!finish.every(b=>b>=1&&b<=6))return [];
   return [{date:x.date,venue:x.venue,by,finish,technique:actual.get(key(x))?.technique}];
  });
  const sets={all:rows,train:rows.filter(x=>x.date<split),test:rows.filter(x=>x.date>=split)};
  const baselines={},rules={};
  for(const b of [2,3,4,5,6]){
   baselines[b]={};
   for(const [name,xs] of Object.entries(sets)){const q=bucket();for(const x of xs)add(q,x,b);baselines[b][name]=q;}
   for(const w of wins)for(const st of starts)for(const type of b===2?['parity_fast','strong_fast']:['strong_fast','parity_12_strong_fast','parity_12_fast','fast_only','strong_only']){
    if((type==='fast_only'&&w!==wins[0])||(type==='strong_only'&&st!==starts[0]))continue;
    const id=[b,type,w,st].join('|');
    const match=x=>{
     const a=x.by,delta=a[b][field]-a[b-1][field],speed=a[b-1].averageST-a[b].averageST,parity=Math.abs(a[1][field]-a[2][field])<=w+1e-9,fast=speed>=st-1e-9,strong=delta>=w-1e-9;
     return type==='parity_fast'?parity&&fast:type==='parity_12_strong_fast'?parity&&strong&&fast:type==='parity_12_fast'?parity&&fast:type==='fast_only'?fast:type==='strong_only'?strong:strong&&fast;
    };
    const r={boat:b,type,winGap:w,stGap:st,groups:{}};
    for(const [name,xs] of Object.entries(sets)){
     const yes=bucket(),no=bucket();for(const x of xs)add(match(x)?yes:no,x,b);
     if(yes.n+no.n!==xs.length||yes.outerWins+no.outerWins!==baselines[b][name].outerWins)throw Error('Threshold partition mismatch');
     r.groups[name]={yes,no};
    }
    rules[id]=r;
   }
  }
  // Freeze selection to early dates only; later samples assess the chosen conditions.
  // Ranking uses shrinkage towards the boat-specific training baseline and minimum support.
  const chosen={};
  for(const b of [2,3,4,5,6]){
   const base=baselines[b].train,p=base.n?base.outerWins/base.n:0;
   chosen[b]=Object.entries(rules).filter(([id,r])=>r.boat===b&&r.groups.train.yes.n>=30).map(([id,r])=>({id,score:(r.groups.train.yes.outerWins+30*p)/(r.groups.train.yes.n+30)-p})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,3);
  }
  out[field]={coverage:Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,v.length])),baselines,rules,chosen};
 }
 return {split,wins,starts,...out,note:'Complete six-boat original positive win rates and average ST only. No imputation. Same cohort yes/no. Boat numbers as provisional entry; actual technique is diagnostic only. Earlier dates choose candidate rules, later dates evaluate; exploratory because dates already inspected. No turn-position evidence or live model changes.'};
}

const abilityThresholdAudit=auditAbilityThresholds(samples,courseSamples);
console.log('MORNING_ABILITY_THRESHOLD_COVERAGE '+JSON.stringify({split:abilityThresholdAudit.split,note:abilityThresholdAudit.note,national:abilityThresholdAudit.national.coverage,local:abilityThresholdAudit.local.coverage}));
for(const field of ['national','local']){
 const d=abilityThresholdAudit[field];
 for(const boat of [2,3,4,5,6]){
  console.log('MORNING_ABILITY_THRESHOLD_GROUP '+JSON.stringify({field,boat,baseline:d.baselines[boat],chosen:d.chosen[boat].map(x=>({...x,...d.rules[x.id]})),grid:Object.entries(d.rules).filter(([k,r])=>r.boat===boat).map(([id,r])=>({id,counts:Object.fromEntries(Object.entries(r.groups).map(([k,v])=>[k,[v.yes.n,v.yes.outerWins,v.yes.second,v.yes.out,v.yes.outerWinOneSecond,v.yes.outerWinOneOut]]))}))}));
 }
}


function auditOneSurvival(samples,courseSamples){
 const split='20261201',key=x=>x.date+':'+x.venue+':'+x.race,actual=new Map(courseSamples.map(x=>[key(x),x]));
 const ok=(v,m)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=m;
 const bucket=()=>({n:0,first:0,second:0,third:0,out:0,winners:[0,0,0,0,0,0],lostToInner:0,lostToOuter:0});
 const labels=['first','second','third','out'];
 const add=(q,x)=>{q.n++;q[x.finish]++;q.winners[x.winner-1]++;q.lostToInner+=+(x.winner===2||x.winner===3);q.lostToOuter+=+(x.winner>=4);};
 const thresholds={national:{2:[1,.02],3:[1,.02],4:[.5,.02],5:[1,.03]},local:{2:[1,.03],3:[1,.01],4:[.3,.03],5:[.3,.03]}};
 const output={};
 for(const field of ['national','local']){
  const rows=samples.flatMap(x=>{
   const a=x.ability;
   if(!Array.isArray(a)||a.length!==6||new Set(a.map(z=>z.boat)).size!==6||!a.every(z=>Number.isInteger(z.boat)&&z.boat>=1&&z.boat<=6&&ok(z[field],10)&&ok(z.averageST,.5)))return [];
   const b=Object.fromEntries(a.map(z=>[z.boat,z])),f=x.fullFinish.split('-').map(Number),pos=f.indexOf(1);
   if(f.length!==6||new Set(f).size!==6||!f.every(z=>z>=1&&z<=6))return [];
   const gap=b[1][field]-Math.max(...a.filter(z=>z.boat!==1).map(z=>z[field])),stGap=b[1].averageST-Math.min(...a.filter(z=>z.boat!==1).map(z=>z.averageST));
   const ability=gap>=-.5-1e-9?'competitive':gap>=-1.5-1e-9?'moderate':'weak';
   const speed=stGap<=.02+1e-9?'competitive':'slow';
   const attacks=[2,3,4,5].filter(n=>{const [w,t]=thresholds[field][n];return b[n][field]-b[n-1][field]>=w-1e-9&&b[n-1].averageST-b[n].averageST>=t-1e-9;});
   const threat=attacks.some(n=>n<=3)?(attacks.some(n=>n>=4)?'both':'inner'):attacks.length?'outer':'none';
   const rank=1+a.filter(z=>z.boat!==1&&z[field]>b[1][field]).length;
   return [{date:x.date,venue:x.venue,ability,speed,threat,attacks,rank:rank<=2?'top2':rank<=4?'mid':'bottom2',finish:labels[Math.min(pos,3)],winner:f[0],technique:actual.get(key(x))?.technique}];
  });
  const sets={all:rows,train:rows.filter(x=>x.date<split),test:rows.filter(x=>x.date>=split)};
  const maps={};
  const own=x=>x.ability+'|'+x.speed,combined=x=>own(x)+'|'+x.threat;
  for(const [name,xs] of Object.entries(sets)){
   const total=bucket(),ability={},speed={},rank={},threat={},ownGroups={},joint={},lossOnly={},attackGroups={},venues={};
   for(const x of xs){
    add(total,x);for(const [m,k] of [[ability,x.ability],[speed,x.speed],[rank,x.rank],[threat,x.threat],[ownGroups,own(x)],[joint,combined(x)]])add(m[k]??=bucket(),x);
    if(x.finish!=='first'){const k=combined(x);add(lossOnly[k]??=bucket(),x);}
    for(const n of x.attacks)add(attackGroups[n]??=bucket(),x);
    add(venues[x.venue]??=bucket(),x);
   }
   for(const m of [ability,speed,rank,threat,ownGroups,joint,venues])if(Object.values(m).reduce((n,q)=>n+q.n,0)!==total.n)throw Error('One survival partition');
   if(Object.values(lossOnly).reduce((n,q)=>n+q.n,0)!==total.n-total.first)throw Error('One survival losses');
   maps[name]={total,ability,speed,rank,threat,ownGroups,joint,lossOnly,attackGroups,venues};
  }
  // Compare four-class probabilities on later dates, without using the later outcomes in fitting.
  const tr=maps.train,models={baseline:{},own:{},ownThreat:{}};
  const prior=labels.map(k=>(tr.total[k]+1)/(tr.total.n+4));
  const shrink=(q,p)=>labels.map((k,i)=>((q?.[k]||0)+30*p[i])/((q?.n||0)+30));
  for(const x of sets.test){
   const pOwn=shrink(tr.ownGroups[own(x)],prior),pJoint=shrink(tr.joint[combined(x)],pOwn);
   for(const [name,p] of [['baseline',prior],['own',pOwn],['ownThreat',pJoint]]){
    const q=models[name];q.n=(q.n||0)+1;q.brier=(q.brier||0)+p.reduce((sum,v,i)=>sum+(v-Number(labels[i]===x.finish))**2,0);
    q.logLoss=(q.logLoss||0)-Math.log(p[labels.indexOf(x.finish)]);
    q.correct=(q.correct||0)+Number(labels[p.indexOf(Math.max(...p))]===x.finish);
   }
  }
  for(const q of Object.values(models))if(q.n){q.brier/=q.n;q.logLoss/=q.n;}
  output[field]={coverage:Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,v.length])),thresholds:thresholds[field],maps,models};
 }
 return {split,...output,note:'Ability is boat 1 win rate relative to highest rival; competitive within 0.5, moderate within 1.5, weak below. ST competitive within 0.02 s of fastest rival. Attack flags from previous exploratory thresholds; boat numbers are provisional course. Earlier dates fit, later dates evaluate; reused dates, not independent validation. Loss-only groups descriptive, never predictor input. No turn evidence or live changes.'};
}

const oneSurvival=auditOneSurvival(samples,courseSamples);
console.log('MORNING_ONE_SURVIVAL_COVERAGE '+JSON.stringify({split:oneSurvival.split,note:oneSurvival.note,national:oneSurvival.national.coverage,local:oneSurvival.local.coverage}));
for(const field of ['national','local']){
 const d=oneSurvival[field];
 for(const [period,m] of Object.entries(d.maps))console.log('MORNING_ONE_SURVIVAL_GROUP '+JSON.stringify({field,period,...m}));
 console.log('MORNING_ONE_SURVIVAL_MODELS '+JSON.stringify({field,models:d.models,thresholds:d.thresholds}));
}
