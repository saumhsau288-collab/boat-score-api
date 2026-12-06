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
// Fixed chronological replay of the proposed boat-1 midpoint correction.
// Compare identical ten-ticket cohorts with only the explicit first-place bonus changed.
function auditFirstPlaceBonus(rows,rank){
 const bucket=()=>({n:0,hit0:0,hit8:0,hit18:0,gain8:0,loss8:0,changed8:0,oneSecondN:0,oneSecondHit8:0,oneSecondHit18:0,oneFirstN:0,oneFirstHit8:0,oneFirstHit18:0});
 const total=bucket(),days={},venues={};
 for(const x of rows){
  const picks=[0,8,18].map(b=>rank(x.s,b,null,0));
  if(!picks.every(p=>p?.main?.length===10&&new Set(p.main.map(t=>t.join('-'))).size===10))throw Error('Invalid main ten');
  const actual=x.actual.join('-'),[h0,h8,h18]=picks.map(p=>p.main.some(t=>t.join('-')===actual));
  const changed=JSON.stringify(picks[1].main)!==JSON.stringify(picks[2].main);
  for(const q of [total,days[x.date]??=bucket(),venues[x.venue]??=bucket()]){
   q.n++;q.hit0+=+h0;q.hit8+=+h8;q.hit18+=+h18;q.gain8+=+(h8&&!h18);q.loss8+=+(h18&&!h8);q.changed8+=+changed;
   if(x.actual[1]===1){q.oneSecondN++;q.oneSecondHit8+=+h8;q.oneSecondHit18+=+h18;}
   if(x.actual[0]===1){q.oneFirstN++;q.oneFirstHit8+=+h8;q.oneFirstHit18+=+h18;}
  }
 }
 for(const q of [total,...Object.values(days),...Object.values(venues)])if(q.hit8-q.hit18!==q.gain8-q.loss8)throw Error('Bonus reconciliation failed');
 return {total,days,venues};
}
// Chronological adaptive bonus test: thresholds fitted on earlier dates only.
function auditAdaptiveOneBonus(train,test,rank){
 const bonuses=[8,12,15,16,17,18,19,20,21,22,23,24],thresholds=[-20,-10,-5,0,5,10,15,20];
 const prepare=xs=>xs.map(x=>{
  const scores=new Map(x.s.map(z=>[z.boat,z.score])),gap=scores.get(1)-Math.max(scores.get(2),scores.get(3)),actual=x.actual.join('-'),hits={};
  for(const b of bonuses){const p=rank(x.s,b,null,0);if(p?.main?.length!==10||new Set(p.main.map(t=>t.join('-'))).size!==10)throw Error('Invalid adaptive main ten');hits[b]=p.main.some(t=>t.join('-')===actual);}
  return {...x,gap,hits};
 });
 const tr=prepare(train),te=prepare(test);
 const rules=[{name:'fixed18',fixed:18},...bonuses.filter(b=>![8,12,18].includes(b)).map(b=>({name:'fixed'+b,fixed:b})),{name:'fixed12',fixed:12},{name:'fixed8',fixed:8},...thresholds.flatMap(lo=>thresholds.filter(hi=>hi>lo).map(hi=>({name:'adaptive',lo,hi})))];
 const pick=(x,r)=>r.fixed??(x.gap<r.lo?8:x.gap<r.hi?12:18);
 const bucket=()=>({n:0,hit:0,baseline:0,gain:0,loss:0,uses:Object.fromEntries(bonuses.map(b=>[b,0])),oneFirst:{n:0,hit:0,baseline:0},oneSecond:{n:0,hit:0,baseline:0}});
 const evaluate=(xs,r,details=false)=>{
  const total=bucket(),days={},venues={};
  for(const x of xs){const b=pick(x,r),h=x.hits[b],g=x.hits[18];for(const q of details?[total,days[x.date]??=bucket(),venues[x.venue]??=bucket()]:[total]){
   q.n++;q.hit+=+h;q.baseline+=+g;q.gain+=+(h&&!g);q.loss+=+(g&&!h);q.uses[b]++;
   for(const [pos,k] of [[0,'oneFirst'],[1,'oneSecond']])if(x.actual[pos]===1){q[k].n++;q[k].hit+=+h;q[k].baseline+=+g;}
  }}
  for(const q of [total,...Object.values(days),...Object.values(venues)])if(q.hit-q.baseline!==q.gain-q.loss||Object.values(q.uses).reduce((a,b)=>a+b,0)!==q.n)throw Error('Adaptive reconciliation failed');
  return {total,days,venues};
 };
 const ranked=rules.map(r=>({rule:r,training:evaluate(tr,r).total})).sort((a,b)=>b.training.hit-a.training.hit||a.training.loss-b.training.loss||b.training.uses[18]-a.training.uses[18]);
 const chosen=ranked[0].rule,adaptive=ranked.find(x=>x.rule.name==='adaptive').rule;
 const fixed=Object.fromEntries(rules.filter(r=>r.fixed).map(r=>[r.name,evaluate(te,r,true)]));
 return {gapDefinition:'score1 - max(score2,score3)',thresholdGrid:thresholds,trainingN:tr.length,testN:te.length,trainingRanking:ranked,chosen,chosenTest:evaluate(te,chosen,true),bestAdaptive:adaptive,adaptiveTest:evaluate(te,adaptive,true),fixedTest:fixed,fixedAll:Object.fromEntries(rules.filter(r=>r.fixed).map(r=>[r.name,evaluate([...tr,...te],r,true)])),predeclaredTest:evaluate(te,{name:'adaptive',lo:0,hi:10},true),note:'Earlier dates select thresholds; later dates never choose them. Same 10 main tickets, morning scores only. Exploratory because dates inspected previously; no live writes.'};
}
async function auditGOneMidpoint(rankBandsOnly=false){
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 const extract=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);if(i<0||j<=i)throw Error('G source missing');return src.slice(i,j);};
 const validSource=extract('function yellowScoresValid(','function yellowStartValid(');
 const original=extract('function rankFrozenResearchG(','// G+ v1:');
 const rank=runInNewContext(validSource+original+'\nrankFrozenResearchG');
 const fullSource=original.replace(' return {version,',' return {all:comb.map(x=>x.boats),version,');
 if(fullSource===original)throw Error('Full ranking anchor missing');
 const rankFull=runInNewContext(validSource+fullSource+'\nrankFrozenResearchG');
 async function auditRankBands(){
  const targets=new Set(Array.from({length:24},(_,i)=>i+1)),dates=['20261202','20261203','20261204','20261205'],version='fixed_20261204_boat1_15_adj5_v2';
  const bucket=()=>({n:0,top10:0,next10:0,third10:0,mixed10:0,middle10:0,top10Miss:0,next10OnMiss:0,payoutN:0,top10Paid:0,next10Paid:0,third10Paid:0,mixed10Paid:0,middle10Paid:0});
  const total=bucket(),venues={},days={},coverage=[],wak=[];
  const scoreBands=['below30','30to40','40to60','60plus'];
  const scoreBand=v=>v<30?'below30':v<40?'30to40':v<60?'40to60':'60plus';
  const scoreBucket=()=>({n:0,first:0,second:0,third:0,outside:0});
  const scoreGroups=()=>Object.fromEntries(scoreBands.map(k=>[k,scoreBucket()]));
  const scoreScope=()=>({all:scoreGroups(),boats:Object.fromEntries([1,2,3,4,5,6].map(b=>[b,scoreGroups()]))});
  const scoreNational=scoreScope(),scoreVenues={};
  const addScore=(scope,boat,score,finish)=>{for(const b of [scope.all[scoreBand(score)],scope.boats[boat][scoreBand(score)]]){b.n++;b[finish===1?'first':finish===2?'second':finish===3?'third':'outside']++;}};
  const sumScore=g=>Object.values(g).reduce((a,b)=>a+b.n,0);
  const checkScore=(scope,n)=>{if(sumScore(scope.all)!==6*n)throw Error('Score band national/venue reconciliation');for(const g of Object.values(scope.boats))if(sumScore(g)!==n)throw Error('Score band boat reconciliation');for(const g of [scope.all,...Object.values(scope.boats)])for(const b of Object.values(g)){if(b.first+b.second+b.third+b.outside!==b.n)throw Error('Score band finish reconciliation');b.firstRate=b.n?100*b.first/b.n:null;b.top3Rate=b.n?100*(b.first+b.second+b.third)/b.n:null;}};
  for(const date of dates){
   let m,a;try{m=await get('morning-records',date);a=await get('result-archive',date);}catch(e){coverage.push({date,status:'unavailable',reason:e.message});continue;}
   const seen=new Set();let n=0;
   for(const x of m.records||[]){
    const id=x.venue+':'+x.race,y=a.records?.[id],s=x.rankedScores;
    if(!targets.has(x.venue)||seen.has(id)||x.date!==date||!Number.isInteger(x.race)||x.race<1||x.race>12||a.exclusions?.[id]||y?.refundStatus==='yes'||y?.verified!==true||y.date!==date||y.venue!==x.venue||y.race!==x.race||!six(y.finishOrder)||!Array.isArray(s)||!six(s.map(z=>z.boat))||!s.every(z=>Number.isFinite(z.score))||!(Date.parse(x.capturedAt)<Date.parse(x.deadlineAt)))continue;
    const p=rankFull(s,version),q=rank(s,version),key=t=>t.join('-');
    if(p?.all?.length!==120||new Set(p.all.map(key)).size!==120||JSON.stringify(p.all.slice(0,10))!==JSON.stringify(q.main))throw Error('Rank band invariant failed');
    const actual=key(y.finishOrder.slice(0,3)),i=p.all.map(key).indexOf(actual)+1;
    if(i<1)throw Error('Official combination absent');
    const hit={top10:i<=10,next10:i>=11&&i<=20,third10:i>=21&&i<=30,mixed10:i<=5||i>=11&&i<=15,middle10:i>=6&&i<=15};
    const localScore=scoreVenues[x.venue]??=scoreScope();
    for(const z of s){const finish=y.finishOrder.indexOf(z.boat)+1;addScore(scoreNational,z.boat,z.score,finish);addScore(localScore,z.boat,z.score,finish);}
    if(x.venue===20){
     const scores=Object.fromEntries(s.map(z=>[z.boat,z.score]));
     const st=Object.fromEntries((Array.isArray(x.averageST)?x.averageST:[]).filter(z=>Number.isInteger(z?.boat)&&z.boat>=1&&z.boat<=6&&typeof z.st==='number'&&Number.isFinite(z.st)&&z.st>=0&&z.st<=.5).map(z=>[z.boat,z.st]));
     const order=y.finishOrder,ranked=s.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(z=>z.boat);
     wak.push({date,race:x.race,actual:order.slice(0,3),actualRank:i,band:i<=10?'top10':i<=20?'next10':'other',oneFinish:order.indexOf(1)+1,oneScore:scores[1],oneGap2:scores[1]-scores[2],oneGapBestOuter:scores[1]-Math.max(...[2,3,4,5,6].map(b=>scores[b])),adjacentGaps:[1,2,3,4,5].map(b=>scores[b+1]-scores[b]),scores:[1,2,3,4,5,6].map(b=>scores[b]),winnerScoreRank:ranked.indexOf(order[0])+1,finishScoreRanks:order.slice(0,3).map(b=>ranked.indexOf(b)+1),outerTop3:order.slice(0,3).filter(b=>b>=4).length,averageST:[1,2,3,4,5,6].map(b=>st[b]??null),oneST:st[1]??null,oneSTGap2:st[1]!=null&&st[2]!=null?st[1]-st[2]:null});
    }
    const pay=y.payouts?.length===1?y.payouts[0]:null,validPay=pay?.combination===actual&&Number.isSafeInteger(pay.yen)&&pay.yen>0&&y.refundStatus==='none';
    const day=days[date]??={total:bucket(),venues:{}};
    for(const b of [total,venues[x.venue]??=bucket(),day.total,day.venues[x.venue]??=bucket()]){
     b.n++;b.top10Miss+=+(i>10);b.next10OnMiss+=+hit.next10;
     for(const k of Object.keys(hit)){b[k]+=+hit[k];if(validPay&&hit[k])b[k+'Paid']+=pay.yen;}
     b.payoutN+=+validPay;
    }
    seen.add(id);n++;
   }
   coverage.push({date,matched:n});
  }
  for(const b of [total,...Object.values(venues),...Object.values(days).flatMap(d=>[d.total,...Object.values(d.venues)])]){
   if(b.top10+b.next10+b.third10>b.n||b.next10OnMiss>b.top10Miss)throw Error('Band totals invalid');
   b.next10MissRate=b.top10Miss?100*b.next10OnMiss/b.top10Miss:null;
   for(const k of ['top10','next10','third10','mixed10','middle10']){b[k+'Rate']=b.n?100*b[k]/b.n:null;b[k+'ROI']=b.payoutN?100*b[k+'Paid']/(1000*b.payoutN):null;}
  }
  checkScore(scoreNational,total.n);
  for(const [v,scope] of Object.entries(scoreVenues))checkScore(scope,venues[v].n);
  console.log('AXIS_SCORE_BANDS_NATIONAL '+JSON.stringify({coverage,scoreBands,scope:scoreNational,note:'Original frozen morning score; 30 inclusive, 40 inclusive, 60 inclusive; observed finish proportions, not calibrated forecasts.'}));
  for(const [venue,scope] of Object.entries(scoreVenues))console.log('AXIS_SCORE_BANDS_VENUE '+JSON.stringify({venue,races:venues[venue].n,scope}));
  console.log('AXIS_G_RANK_BANDS '+JSON.stringify({version,coverage,total,venues,days,note:'Retrospective frozen G ranking only, fixed current version, no outcome inputs or live writes. Raw ranks 11-20, NOT the filtered upset list. ROI on verified payout subset only.'}));
  const stats=values=>{const a=values.filter(v=>typeof v==='number'&&Number.isFinite(v)).sort((a,b)=>a-b);return {n:a.length,mean:a.length?a.reduce((s,v)=>s+v,0)/a.length:null,median:a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null};};
  const groups={};
  for(const name of ['top10','next10','other']){
   const a=wak.filter(x=>x.band===name);
   const count=fn=>a.filter(fn).length;
   groups[name]={n:a.length,oneFinish:[1,2,3,4,5,6].map(p=>count(x=>x.oneFinish===p)),winnerBoat:[1,2,3,4,5,6].map(b=>count(x=>x.actual[0]===b)),top3Boat:[1,2,3,4,5,6].map(b=>count(x=>x.actual.includes(b))),winnerScoreRank:[1,2,3,4,5,6].map(r=>count(x=>x.winnerScoreRank===r)),oneScore:stats(a.map(x=>x.oneScore)),oneGap2:stats(a.map(x=>x.oneGap2)),oneGapBestOuter:stats(a.map(x=>x.oneGapBestOuter)),adjacentGaps:[0,1,2,3,4].map(j=>stats(a.map(x=>x.adjacentGaps[j]))),outerTop3:stats(a.map(x=>x.outerTop3)),oneST:stats(a.map(x=>x.oneST)),oneSTGap2:stats(a.map(x=>x.oneSTGap2)),averageST:[0,1,2,3,4,5].map(j=>stats(a.map(x=>x.averageST[j])))};
  }
  if(wak.length!==(venues[20]?.n??0)||groups.top10.n!==(venues[20]?.top10??0)||groups.next10.n!==(venues[20]?.next10??0))throw Error('Wakamatsu group reconciliation');
  console.log('AXIS_WAKAMATSU_RANK_FEATURES '+JSON.stringify({version,coverage,groups,rows:wak,note:'Exploratory descriptive comparison of original predeadline morning scores and archived average ST; no fitted rules, no writes, actual result labels used only for grouping.'}));
  if(rankBandsOnly&&!total.n)process.exitCode=1;
 }

 // For the position-specific variant only the second-place rank is recalculated.
 const secondSource=original.replace(/^function rankFrozenResearchG\([^\n]*\)\{/,'function rankFrozenResearchG(rows,delta=0){\n const version=\'fixed_20261202_gap5_10_4_v1\',recentBonus=null;').replace(' const counts=',' const second=rows.map(x=>({...x,score:x.score+(x.boat===1?delta:0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat);\n const counts=').replace('weights[ranked.findIndex(x=>x.boat===boat)]','weights[(j===1?second:ranked).findIndex(x=>x.boat===boat)]');
 if(secondSource===original||!secondSource.startsWith('function rankFrozenResearchG(rows,delta=0){')||!secondSource.includes('j===1?second:ranked'))throw Error('G second rank injection failed');
 const secondRank=runInNewContext(validSource+secondSource+'\nrankFrozenResearchG');
 const trainDates=['20261129','20261130','20261201'],testDates=['20261202','20261203'];
 const rows=[],coverage=[];
 const get=async(path,date,extra='')=>{
  for(let attempt=0;attempt<3;attempt++){
   try{
    const r=await fetch(base+'/api/research/'+path+'?date='+date+extra,{redirect:'error',signal:AbortSignal.timeout(60000)});
    if(!r.ok){const e=Error(path+' '+date+' HTTP '+r.status);e.retryable=[429,500,502,503,504].includes(r.status);throw e;}
    const d=await r.json();if(d.date!==date)throw Error('Date mismatch');return d;
   }catch(e){if(attempt===2||!(e.retryable||e.name==='TimeoutError'||e.name==='TypeError'))throw e;console.warn('AUDIT_RETRY '+path+' '+date+' '+(attempt+1));await new Promise(resolve=>setTimeout(resolve,2000*2**attempt));}
  }
 };
 const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 if(rankBandsOnly){
  await auditRankBands();
  const end=new Date(Date.now()+9*3600000),dates=Array.from({length:8},(_,i)=>new Date(end.getTime()-(7-i)*86400000).toISOString().slice(0,10).replaceAll('-',''));
  const coverage=[],history=[],seen=new Set();
  // Include today's scheduler heartbeat separately from the seven completed days.
  const healthDates=dates.slice(-4);
  const health=await Promise.all(healthDates.map(async date=>{
   try{const d=await get('scheduler-health',date);return {date,health:d};}
   catch(e){return {date,reason:e.message};}
  }));
  console.log('AXIS_RACER_SCHEDULER_HEALTH '+JSON.stringify(health));
  const archives=await Promise.all(dates.slice(-4).map(async date=>{
   try{const d=await get('result-archive',date),rows=Object.values(d.records||{});return {date,records:rows.length,traits:rows.filter(x=>x.raceTraits?.verified===true).length,methods:rows.filter(x=>x.raceTraits?.kimarite).length,refundUnknown:rows.filter(x=>!['yes','none'].includes(x.refundStatus)).length,lastScan:d.lastScan??null,updatedAt:d.updatedAt??null};}
   catch(e){return {date,reason:e.message};}
  }));
  console.log('AXIS_RACER_ARCHIVE_HEALTH '+JSON.stringify(archives));
  for(const date of dates){
   try{
    const d=await get('morning-records',date,'&racerHistory=1');
    if(!Array.isArray(d.records)||!Number.isInteger(d.matched)||d.records.length!==6*d.matched)throw Error('Invalid racer history count');
    const daily=new Set();
    for(const x of d.records){
     if(x.date!==date||!/^\d{4}$/.test(x.racerId)||!Number.isInteger(x.venue)||x.venue<1||x.venue>24||!Number.isInteger(x.race)||x.race<1||x.race>12||!Number.isInteger(x.boat)||x.boat<1||x.boat>6||!Number.isInteger(x.finish)||x.finish<1||x.finish>6||x.key!==date+':'+x.venue+':'+x.race+':'+x.racerId||daily.has(x.key)||seen.has(x.key))throw Error('Invalid or duplicate racer observation');
     daily.add(x.key);
    }
    for(const x of d.records){seen.add(x.key);history.push(x);}
    coverage.push({date,matched:d.matched,missingIdentity:d.missingIdentity,excluded:d.excluded,boats:d.records.length,actualCourse:d.records.filter(x=>Number.isInteger(x.actualCourse)&&x.actualCourse>=1&&x.actualCourse<=6).length,exhibitionCourse:d.records.filter(x=>Number.isInteger(x.exhibitionCourse)).length,actualST:d.records.filter(x=>typeof x.actualST==='number'&&Number.isFinite(x.actualST)).length,kimarite:d.records.filter(x=>x.finish===1&&typeof x.kimarite==='string').length});
   }catch(e){coverage.push({date,status:'unavailable',reason:e.message});}
  }
  // Read-only sample of official result HTML, independent of scheduled archive writes.
  const parseTraits=runInNewContext(extract('function parseOfficialRaceTraits(','function parseOfficialFinishOrder(')+'\nparseOfficialRaceTraits');
  const parseFinish=runInNewContext(extract('function parseOfficialFinishOrder(','// Normalize harmless typography')+'\nparseOfficialFinishOrder');
  const samples=[...new Map(history.filter(x=>x.finish===1).map(x=>[x.venue,x])).values()].slice(0,6);
  const diagnostic=await Promise.all(samples.map(async x=>{
   const url='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+x.race+'&jcd='+String(x.venue).padStart(2,'0')+'&hd='+x.date;
   try{
    const res=await fetch(url,{redirect:'error',headers:{Accept:'text/html'},signal:AbortSignal.timeout(10000)});
    if(!res.ok)return {date:x.date,venue:x.venue,race:x.race,http:res.status};
    const html=await res.text();if(html.length>1000000)throw Error('response too large');
    const f=parseFinish(html),expected=history.filter(z=>z.date===x.date&&z.venue===x.venue&&z.race===x.race).sort((a,b)=>a.finish-b.finish).map(z=>z.boat);
    if(!f.verified||JSON.stringify(f.finishOrder)!==JSON.stringify(expected))return {date:x.date,venue:x.venue,race:x.race,reason:'finish mismatch'};
    const t=parseTraits(html,x.boat);
    const shape=[...html.matchAll(/<[^>]+class=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]).filter(v=>/start|kimari|result/i.test(v));
    return {date:x.date,venue:x.venue,race:x.race,verified:t.verified,rows:t.rows,kimarite:t.kimarite,classes:[...new Set(shape)].slice(0,40)};
   }catch(e){return {date:x.date,venue:x.venue,race:x.race,reason:String(e.message).slice(0,160)};}
  }));
  console.log('AXIS_OFFICIAL_TRAITS_DIAGNOSTIC '+JSON.stringify(diagnostic));
  const byVenue={};
  for(const x of history){const q=byVenue[x.venue]??={boats:0,exhibitionKnown:0,inward:0,unchanged:0,outward:0};q.boats++;if(Number.isInteger(x.exhibitionCourse)&&x.exhibitionCourse>=1&&x.exhibitionCourse<=6){q.exhibitionKnown++;q.inward+=+(x.exhibitionCourse<x.boat);q.unchanged+=+(x.exhibitionCourse===x.boat);q.outward+=+(x.exhibitionCourse>x.boat);}}
  console.log('AXIS_EXHIBITION_COURSE_VENUES '+JSON.stringify(byVenue));
  const todayDate=dates[dates.length-1];
  const completed=history.filter(x=>x.date!==todayDate),todayRows=history.filter(x=>x.date===todayDate);
  const courseMatrix=xs=>Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>xs.filter(x=>x.boat===i+1&&x.actualCourse===j+1).length));
  const dayStats=xs=>({boats:xs.length,races:xs.length/6,racers:new Set(xs.map(x=>x.racerId)).size,courseKnown:xs.filter(x=>Number.isInteger(x.actualCourse)).length,courseMatrix:courseMatrix(xs),stKnown:xs.filter(x=>typeof x.actualST==='number'&&Number.isFinite(x.actualST)).length,kimarite:xs.filter(x=>x.finish===1&&x.kimarite).length});
  const venueStats=Object.fromEntries([...new Set(history.map(x=>x.venue))].sort((a,b)=>a-b).map(v=>[v,dayStats(history.filter(x=>x.venue===v))]));
  console.log('AXIS_RACER_TODAY_COMPARISON '+JSON.stringify({todayDate,today:dayStats(todayRows),completed:dayStats(completed),venues:venueStats,note:'Today is provisional; only verified completed races, no inferred courses.'}));
  const profiles=new Map();
  for(const x of history){const a=profiles.get(x.racerId)||[];a.push(x);profiles.set(x.racerId,a);}
  const summarize=a=>{const known=a.filter(x=>Number.isInteger(x.actualCourse)&&x.actualCourse>=1&&x.actualCourse<=6),st=a.filter(x=>typeof x.actualST==='number'&&Number.isFinite(x.actualST));return {n:a.length,finish:Array.from({length:6},(_,i)=>a.filter(x=>x.finish===i+1).length),courseN:known.length,inward:known.filter(x=>x.actualCourse<x.boat).length,unchanged:known.filter(x=>x.actualCourse===x.boat).length,outward:known.filter(x=>x.actualCourse>x.boat).length,outerEligible:known.filter(x=>x.boat>=4).length,outerInward:known.filter(x=>x.boat>=4&&x.actualCourse<x.boat).length,meanST:st.length?st.reduce((s,x)=>s+x.actualST,0)/st.length:null};};
  console.log('AXIS_RACER_HISTORY_COVERAGE '+JSON.stringify({coverage,uniqueRacers:profiles.size,total:summarize(history),windows:Object.fromEntries([10,30,50].map(n=>[n,[...profiles.values()].filter(a=>a.length>=n).length])),note:'Observed histories only; actual course never inferred from exhibition or boat number.'}));
  for(const [racerId,a] of profiles){const ordered=a.sort((x,y)=>y.date.localeCompare(x.date)||Date.parse(y.deadlineAt)-Date.parse(x.deadlineAt)||y.race-x.race);console.log('AXIS_RACER_PROFILE '+JSON.stringify({racerId,windows:Object.fromEntries([10,30,50].map(n=>[n,summarize(ordered.slice(0,n))]))}));}
  return;
 }
 for(const date of [...trainDates,...testDates]){
  let m,a;
  try{[m,a]=await Promise.all([get('morning-records',date),get('result-archive',date)]);}catch(e){coverage.push({date,matched:0,status:'unavailable',reason:e.message});console.warn('AUDIT_DATE_UNAVAILABLE '+date+' '+e.message);continue;}
  const seen=new Set();let n=0;
  for(const x of m.records||[]){
   const id=x.venue+':'+x.race,y=a.records?.[id],s=x.rankedScores;
   if(seen.has(id)||x.date!==date||!Number.isInteger(x.venue)||x.venue<1||x.venue>24||!Number.isInteger(x.race)||x.race<1||x.race>12||a.exclusions?.[id]||y?.verified!==true||y.date!==date||y.venue!==x.venue||y.race!==x.race||!six(y.finishOrder)||!Array.isArray(s)||!six(s.map(z=>z.boat))||!s.every(z=>Number.isFinite(z.score))||!(Date.parse(x.capturedAt)<Date.parse(x.deadlineAt)))continue;
   const scores=new Map(s.map(z=>[z.boat,z.score])),[first,second]=y.finishOrder;
   rows.push({date,venue:x.venue,race:x.race,s,actual:y.finishOrder.slice(0,3),delta:(scores.get(first)+scores.get(second))/2-scores.get(1)});seen.add(id);n++;
  }coverage.push({date,matched:n});
 }

 // Independent replay of the deployed revised G: retain the original top ten
 // main exclusions and upset ordering, expand only the upset cap from 4 to 10.
 const expandedG=original.replace(').slice(0,4);',').slice(0,10);');
 if(expandedG===original)throw Error('G upset cap anchor missing');
 const rankExpanded=runInNewContext(validSource+expandedG+'\nrankFrozenResearchG');
 const version='fixed_20261204_boat1_15_adj5_v2';
 const bucket=()=>({n:0,main6:0,main10:0,upset6:0,upset10:0});
 const total=bucket(),venues={},days={};
 for(const x of rows){
  const p=rankExpanded(x.s,version),q=rank(x.s,version),key=t=>t.join('-');
  if(p?.main?.length!==10||p?.upset?.length!==10||new Set([...p.main,...p.upset].map(key)).size!==20||JSON.stringify(p.main)!==JSON.stringify(q.main)||JSON.stringify(p.upset.slice(0,4))!==JSON.stringify(q.upset))throw Error('G extended replay invariant');
  const actual=key(x.actual),m=p.main.map(key).indexOf(actual),u=p.upset.map(key).indexOf(actual);
  for(const b of [total,venues[x.venue]??=bucket(),days[x.date]??=bucket()]){
   b.n++;b.main6+=+(m>=0&&m<6);b.main10+=+(m>=0);b.upset6+=+(u>=0&&u<6);b.upset10+=+(u>=0);
  }
 }
 for(const b of [total,...Object.values(venues),...Object.values(days)])if(b.main6>b.main10||b.upset6>b.upset10||b.main10+b.upset10>b.n)throw Error('G extended replay counts');
 if(Object.values(venues).reduce((n,b)=>n+b.n,0)!==total.n)throw Error('G extended venue reconciliation');
 console.log('G_MAIN_UPSET_6_10_AUDIT '+JSON.stringify({version,coverage,total,venues,days,note:'Retrospective morning scores; same races for all four methods; upset excludes original main ten and top-ranked first boat; no verified course or recent data; no live writes. Previously examined dates, not independent validation.'}));

 // Exact saved main list, never reconstructed from later outcomes.
 const {summarizeGReplay,parseTrifectaPayout}=await import('./g-exclude-main20-roi.mjs');
 const excludedKeys=new Set(),eligibleDates=new Set(),mainCoverage=[];
 for(const {date} of coverage){
  try{
   const response=await fetch(base+'/api/morning/snapshot?date='+date,{redirect:'error',signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const snap=await response.json(),main=snap.categories?.main,verified=snap.verifiedCategories?.main;
   console.log('G_MAIN20_SOURCE_DIAG '+JSON.stringify({date,returnedDate:snap.date,status:snap.status,viewSource:snap.evidence?.categoryViewSource??null,originalMainCount:Array.isArray(main)?main.length:null,verifiedMainCount:Array.isArray(verified)?verified.length:null,originalUnique:Array.isArray(main)?new Set(main.map(x=>x.venue+':'+x.race)).size:null,originalDateMatches:Array.isArray(main)?main.filter(x=>x.date===date).length:null,links:snap.candidateLinkSummary??null,issues:snap.evidence?.candidateEvidenceIssues??null}));
   if(snap.date!==date||!['saved_categories','read_only_verified_archived_records'].includes(snap.evidence?.categoryViewSource)||!Array.isArray(main)||main.length!==20||!Array.isArray(verified)||verified.length!==20)throw Error('Original verified main20 unavailable');
   const key=x=>x.date+':'+x.venue+':'+x.race;
   const keys=main.map(key),vkeys=new Set(verified.map(key));
   if(new Set(keys).size!==20||!main.every(x=>x.date===date&&Number.isInteger(Number(x.venue))&&Number(x.venue)>=1&&Number(x.venue)<=24&&Number.isInteger(Number(x.race))&&Number(x.race)>=1&&Number(x.race)<=12&&vkeys.has(key(x))))throw Error('Invalid main20 identities');
   keys.forEach(k=>excludedKeys.add(k));eligibleDates.add(date);mainCoverage.push({date,status:'verified_saved_main20',excludedList:20});
  }catch(e){mainCoverage.push({date,status:'excluded_day',reason:e.message});}
 }
 const replay=rows.filter(x=>eligibleDates.has(x.date)).map(x=>({...x,main:rank(x.s,'fixed_20261204_boat1_15_adj5_v2').main,payout:null}));
 // Read only official results; bound requests and report missing payout coverage.
 const payoutTargets=replay.filter(x=>!excludedKeys.has(x.date+':'+x.venue+':'+x.race));
 const payoutFailures={};let payoutCursor=0;
 await Promise.all(Array.from({length:2},async()=>{
  while(payoutCursor<payoutTargets.length){
   const x=payoutTargets[payoutCursor++];
   try{
    const url='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+x.race+'&jcd='+String(x.venue).padStart(2,'0')+'&hd='+x.date;
    const response=await fetch(url,{redirect:'error',headers:{Accept:'text/html'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('http_'+response.status);
    const html=await response.text();if(html.length>1000000)throw Error('oversize');
    x.payout=parseTrifectaPayout(html,x.actual);
    if(x.payout===null)throw Error('unverified_payout');
   }catch(e){const reason=e.message;payoutFailures[reason]=(payoutFailures[reason]||0)+1;}
   await new Promise(resolve=>setTimeout(resolve,250));
  }
 }));
 console.log('G_EXCLUDE_MAIN20_PAYOUT_COVERAGE '+JSON.stringify({requested:payoutTargets.length,verified:payoutTargets.filter(x=>x.payout!==null).length,failures:payoutFailures}));
 console.log('G_EXCLUDE_MAIN20_REPLAY '+JSON.stringify({mainCoverage,...summarizeGReplay(replay,excludedKeys),note:'Exact saved main20 identities; dates without verified lists excluded. ROI uses only races with verified official payouts; missing payouts excluded from ROI, not hit rate. Morning score retrospective replay only.'}));
 const tr=rows.filter(x=>trainDates.includes(x.date)),te=rows.filter(x=>testDates.includes(x.date));
 if(coverage.some(x=>!x.matched)){console.warn('G_BONUS_AUDIT_SKIPPED '+JSON.stringify({reason:'Incomplete cohort',coverage}));return;}
 const bonusRank=runInNewContext(extract('function rankServerYellowTrifectaCandidates(','\nfunction rankTrifectaCandidates(')+'\nrankServerYellowTrifectaCandidates');
 console.log('ONE_BONUS_8_VS_18 '+JSON.stringify({coverage,all:auditFirstPlaceBonus(rows,bonusRank),historical:auditFirstPlaceBonus(tr,bonusRank),recent:auditFirstPlaceBonus(te,bonusRank),note:'Morning archived score replay; exact same ten main tickets count, no upset tickets, no direct G formula change, no live writes. No verified predeadline course or recent data in this cohort.'}));
 console.log('ONE_ADAPTIVE_BONUS_AUDIT '+JSON.stringify(auditAdaptiveOneBonus(tr,te,bonusRank)));
 if(!tr.length||!te.length||coverage.some(x=>!x.matched)){console.warn('G_ONE_MIDPOINT_SKIPPED '+JSON.stringify({reason:'Incomplete midpoint cohort',coverage}));return;}
 const mean=xs=>xs.length?xs.reduce((a,x)=>a+x.delta,0)/xs.length:null;
 const secondTrain=tr.filter(x=>x.actual[1]===1),allDelta=mean(tr),secondDelta=mean(secondTrain);
 if(!Number.isFinite(allDelta)||!Number.isFinite(secondDelta))throw Error('Missing training correction');
 const adjusted=(x,k)=>x.s.map(z=>({...z,score:z.score+(z.boat===1?k:0)}));
 const methods={G:x=>rank(x.s),allMean:x=>rank(adjusted(x,allDelta)),secondMeanAll:x=>rank(adjusted(x,secondDelta)),secondMeanSecondOnly:x=>secondRank(x.s,secondDelta),allMeanSecondOnly:x=>secondRank(x.s,allDelta)};
 const valid=p=>p?.main?.length===10&&p?.upset?.length===4&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===14;
 const evaluate=xs=>{
  const out={};
  for(const x of xs){const g=rank(x.s),actual=x.actual.join('-'),hit=p=>p.main.some(t=>t.join('-')===actual)||p.upset.some(t=>t.join('-')===actual),gh=hit(g);
   if(JSON.stringify(g)!==JSON.stringify(secondRank(x.s,0)))throw Error('Zero correction mismatch');
   for(const [name,fn] of Object.entries(methods)){const p=fn(x);if(!valid(p))throw Error('Invalid '+name);const q=out[name]??={n:0,main:0,upset:0,hit:0,gain:0,loss:0,oneSecondN:0,oneSecondHit:0};const ph=hit(p);q.n++;q.main+=+p.main.some(t=>t.join('-')===actual);q.upset+=+p.upset.some(t=>t.join('-')===actual);q.hit+=+ph;q.gain+=+(ph&&!gh);q.loss+=+(gh&&!ph);if(x.actual[1]===1){q.oneSecondN++;q.oneSecondHit+=+ph;}}
  }return out;
 };
 console.log('G_ONE_MIDPOINT_AUDIT '+JSON.stringify({coverage,training:{n:tr.length,allDelta,secondN:secondTrain.length,secondDelta,position:[1,2,3,4,5,6].map(p=>{const a=tr.filter(x=>p===1?x.actual[0]===1:p===2?x.actual[1]===1:p===3?x.actual[2]===1:p===4?!x.actual.includes(1):false);return {position:p,n:a.length,mean:mean(a)}}).slice(0,4)},test:evaluate(te),days:Object.fromEntries(testDates.map(d=>[d,evaluate(te.filter(x=>x.date===d))])),note:'Historical morning-score replay, not original saved G or G+. Signed mean correction estimated Nov29-Dec1; Dec2-3 scored without their results as inputs. Exploratory because these holdout dates were previously examined. No application writes.'}));
}
async function main(){
 const dates=process.argv.slice(2);
 if(dates.length===1&&dates[0]==='--rank-bands-only'){await auditGOneMidpoint(true);return;}
 if(!dates.length||dates.some(d=>!/^20\d{6}$/.test(d)))throw Error('Supply dates YYYYMMDD');
 await auditGOneMidpoint(true);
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
 await auditGOneMidpoint();
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1;});
