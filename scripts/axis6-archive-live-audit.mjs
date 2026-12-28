import {finishModels17} from './axis6-finish-models.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
if(process.env.AXIS_HISTORICAL_GRADES_FILE){
 const grades=JSON.parse(readFileSync(process.env.AXIS_HISTORICAL_GRADES_FILE,'utf8'));
 assert.ok(Object.keys(grades).length);
 globalThis.axisHistoricalGrades=grades;
 console.log('AXIS_HISTORICAL_GRADES_LOADED',Object.keys(grades).length);
}
import {compareRecentAblation} from './axis6-recent-ablation.mjs';
import {venueProfiles,selfTest as venueProfileSelfTest} from './axis6-venue-profile.mjs';
venueProfileSelfTest();
console.log('AXIS_VENUE_PROFILE_FIXTURE passed');
import {summarizeInsideLoss,compareConditionalBonus,selfTest as insideLossSelfTest} from './axis6-inside-loss.mjs';
insideLossSelfTest();
console.log('AXIS_INSIDE_LOSS_FIXTURE passed');
import {compareOuterTrifecta,selfTest as outerTrifectaSelfTest} from './axis6-outer-trifecta.mjs';
outerTrifectaSelfTest();
console.log('AXIS_OUTER_TRIFECTA_FIXTURE passed');
import {compareOuterSelection} from './axis6-outer-selection.mjs';
import {summarizeManualFormation} from './axis6-manual-formation.mjs';
import {summarizeExhibition} from './axis6-exhibition-stats.mjs';
import {summarizeJointAbility} from './axis6-joint-ability.mjs';
import {compareBonus} from './axis6-bonus-compare.mjs';
import {summarizeInnerNeighbor} from './axis6-inner-neighbor.mjs';
import {compareAdjacentST} from './axis6-adjacent-st.mjs';
import {summarizeAbility} from './axis6-ability-stats.mjs';
import {savedMainCohort} from './axis6-main-cohort.mjs';
import {summarizeFirstBoat} from './axis6-first-boat-stats.mjs';
import {aggregateSaved} from './axis6-saved-aggregate.mjs';
import {summarizeRacers} from './axis6-racer-stats.mjs';
import {searchArchive} from './axis6-archive-search.mjs';
import {readArchiveIndex,linkSavedPredictions} from './axis6-archive-index.mjs';
import {chaosSignals,chaosPairTests,chaosMidTests} from './axis6-expansion.mjs';
import {focusOrders as savedSpecialist} from '../axis6-focused-orders.mjs';
// Score only completed, verified races in a separate read-only comparison.
function localThirdComparison(row,p,actual){
 const rank=row.morningNewResearch?.scenarioOrders,wide=row.morningWideDiverse?.orders;
 const stats=row.raceCard?.statsByBoat,points=row.rankedScores;
 if(rank?.length!==120||wide?.length!==10||stats?.length!==6||points?.length!==6)return null;
 const keys=list=>list.map(t=>t.join(''));
 const input={rank:keys(rank),w:keys(wide),a:keys(savedSpecialist(p.rule)),
  pts:points.slice().sort((a,b)=>a.boat-b.boat).map(x=>x.score),
  boats:stats.map(x=>[x.boat,x.nationwide?.winRate,x.local?.winRate,x.motor?.secondPlaceRate,x.averageST])};
 const base=keys(p.forecast.orders);
 const trial=chaosSignals(input,base).direct_local;
 if(!trial)return null;
 assert.equal(new Set(trial).size,10);
 assert.deepEqual(trial.map(t=>t.slice(0,2)),base.map(t=>t.slice(0,2)));
 const pair=chaosPairTests(input,base,trial).attackMotor_keepSet;
 assert.equal(pair.length,10);
 assert.equal(new Set(pair).size,10);
 const trialMid=chaosMidTests(input,base,pair).out.double_newTopPair;
 assert.equal(trialMid.length,10);
 assert.equal(new Set(trialMid).size,10);
 assert(pair.every(x=>trialMid.some(y=>x.slice(0,2)===y.slice(0,2))));
 return {midHit:trialMid.includes(actual.join('')),midChanged:trialMid!==pair,pairHit:pair.includes(actual.join('')),pairChanged:pair!==trial,changed:trial.some((t,i)=>t!==base[i]),hit:trial.includes(actual.join(''))};
}
const {TOKEN,ACCOUNT,KV}=process.env;
assert.ok(TOKEN);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const kv={async get(key){
 for(let attempt=0;attempt<3;attempt++){
  try{
   const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
   if(r.status===404){await r.body?.cancel();return null;}
   if(!r.ok){await r.body?.cancel();const e=Error('Archive read HTTP '+r.status);e.retryable=r.status===429||r.status>=500;throw e;}
   return await r.text();
  }catch(e){
   if(attempt===2||e.retryable===false)throw e;
   await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
  }
 }
}};
// Read the actual post-deployment snapshots. No freeze, selection, repair or KV writes.
// Only grade exact ordered triples. Rank is the raw morning order, not the
// category-specific 40/20 candidate set. Never infer a cut from raw rank.
function missedPlace(orders,actual,ranking){
 const same=(t,n)=>t.slice(0,n).every((b,i)=>b===actual[i]);
 const first=[1,2,3].find(n=>!orders.some(t=>same(t,n)))??0;
 if(!first)return null;
 const rank=Array.isArray(ranking)&&ranking.length===120?ranking.findIndex(t=>same(t,3))+1:0;
 const changes={swap12:'102',swap23:'021',swap13:'210',left:'120',right:'201'};
 const moves=Object.entries(changes).filter(([,order])=>orders.some(t=>
  [...order].every((j,i)=>t[j]===actual[i]))).map(([name])=>name);
 const sameBoats=orders.some(t=>t.every(b=>actual.includes(b)));
 assert.equal(moves.length>0,sameBoats);
 return {first,sameBoats,rawRank:rank||null,primaryMove:moves[0]??null,moves};
}
function savedMetrics(s){
 const pct=(n,d)=>d?Math.round(n*1000/d)/10:null;
 const stake=s.graded*1000;
 return {...s,stake,hitPct:pct(s.hits,s.graded),returnPct:pct(s.paid,stake)};
}
function savedTarget(s){
 return {tenSelected:s.selected>=10,hit70:s.graded?10*s.hits>=7*s.graded:null};
}
async function auditSavedCategory40(kv,now=Date.now()){
 const {readFileSync,writeFileSync,unlinkSync}=await import('node:fs');
 const file=new URL('../.axis-saved40-'+process.pid+'.mjs',import.meta.url);
 const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 writeFileSync(file,src+'\nexport {validSavedMorningRecord,axisNewResearchSaved,axisTailTen,axisPolicyOrders,axisWideDiverse,axisWideDiverseFrozen,axisMain15D,axisFavoriteLayout,axisBandRule,axisKeepFour,axisReserveRule,axisInside12,AXIS_UNIFIED_PROFILE_SEED,axisNewResearchForecastCore,frozenMorningRecent,yellowRecentRows,axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement};',{flag:'wx'});
 try{
  const w=await import(file);frameReport.worker=w;frameReport.source=new Map();frameReport.current=new Map();
  const get=async key=>JSON.parse(await kv.get(key)||'null');
  const local=new Date(now+9*3600000),today=local.toISOString().slice(0,10).replaceAll('-','');
  const report={source:'saved-only',today,days:[]};
  const empty=()=>({selected:0,graded:0,hits:0,misses:0,excluded:0,pending:0,paid:0});
  const tally=(s,status,matched,paid)=>{
   s.selected++;
   if(status==='excluded')s.excluded++;
   else if(status!=='settled')s.pending++;
   else{
    s.graded++;
    if(matched){s.hits++;s.paid+=paid;}else s.misses++;
   }
   assert.equal(s.graded,s.hits+s.misses);
   assert.equal(s.selected,s.graded+s.pending+s.excluded);
  };
  const fixture=empty();
  for(const status of ['upcoming','pending','excluded','settled','settled'])tally(fixture,status,fixture.graded===0,1230);
  assert.deepEqual(fixture,{selected:5,graded:2,hits:1,misses:1,excluded:1,pending:2,paid:1230});
  // Exercise the worker's actual result reader, including a hit on ticket ten.
  const row={date:'20261221',venue:1,race:1,deadlineAt:'2026-12-21T01:00:00Z'};
  const pred={order:[1,2,3],orders:['123','124','125','126','132','134','135','136','142','143'].map(t=>Array.from(t,Number))};
  const result={...row,verified:true,refundStatus:'none',finishOrder:[1,4,3,2,5,6],payouts:[{combination:'1-4-3',yen:1230}]};
  const settle=r=>w.axisNewResearchSettlement(pred,row,{date:row.date,records:{'1:1':r}},row.date,Date.parse(row.deadlineAt)+60000);
  const hit=settle(result);
  assert.equal(hit.status,'settled');
  assert.equal(pred.orders.findIndex(t=>String(t)===String(hit.actual)),9);
  assert.equal(hit.payout,1230);
  assert.equal(settle({...result,refundStatus:'yes'}).status,'excluded');
  assert.equal(settle({...result,verified:false}).status,'pending');
  assert.equal(missedPlace(pred.orders,hit.actual),null);
  assert.deepEqual(missedPlace(pred.orders,[2,1,3]),{first:1,sameBoats:true,rawRank:null,primaryMove:'swap12',moves:['swap12','right']});
  assert.equal(missedPlace([[1,2,3]],[2,3,1]).primaryMove,'left');
  assert.equal(missedPlace([[1,2,3]],[3,2,1]).primaryMove,'swap13');
  assert.equal(missedPlace([[1,2,3]],[1,3,2]).primaryMove,'swap23');
  assert.equal(missedPlace(pred.orders,[1,5,6]).first,2);
  assert.equal(missedPlace(pred.orders,[1,4,6]).first,3);
  assert.equal(savedMetrics(empty()).hitPct,null);
  assert.equal(savedMetrics(fixture).returnPct,61.5);
  assert.deepEqual(savedTarget({selected:10,graded:10,hits:7}),{tenSelected:true,hit70:true});
  const complete=empty(),groups={main:empty(),chaos:empty(),hole:empty()};
  const missTotals={main:[0,0,0],chaos:[0,0,0],hole:[0,0,0]};
  // Group only settled historical snapshots by their stored selection policy.
  function byShortlist(days){
   const out={};
   for(const [policy,list] of Map.groupBy(days.filter(d=>d.status==='complete'),d=>d.shortlist)){
    const sum=rows=>{
     const total=empty();
     for(const s of rows)for(const k of Object.keys(total))total[k]+=s[k];
     return savedMetrics(total);
    };
    const targets=list.map(d=>savedTarget(d.total));
    out[policy]={days:list.length,tenSelected:targets.filter(t=>t.tenSelected).length,
     hit70:targets.filter(t=>t.hit70).length,gradedDays:targets.filter(t=>t.hit70!==null).length,
     total:sum(list.map(d=>d.total)),groups:Object.fromEntries(Object.keys(groups).map(k=>[k,sum(list.map(d=>d.groups[k]))]))};
   }
   return out;
  }
  const sampleDay={status:'complete',total:fixture,groups:{main:empty(),chaos:empty(),hole:fixture}};
  const demo=byShortlist([{...sampleDay,shortlist:'agreement2_v1'},{...sampleDay,shortlist:'agreement2_adjacent_v2'},
   {...sampleDay,shortlist:'agreement2_adjacent_v2',status:'in_progress'}]);
  assert.equal(demo.agreement2_v1.days,1);
  assert.equal(demo.agreement2_adjacent_v2.groups.hole.graded,fixture.graded);
  const shadow=[];
  const daily=[];
  for(let d=21;d<=31;d++){
   const date='202612'+d;
   if(date>today)break;
   const day={date};
   report.days.push(day);
   const [state,pairRaw,trialRaw]=await Promise.all(['morning:','axis-pair-batch:v1:','g2-payout-trial:v1:'].map(prefix=>get(prefix+date)));
   day.records=Array.isArray(state?.records)?state.records.length:0;
   day.mainSaved=!!pairRaw;day.groupsSaved=!!trialRaw;
   if(!pairRaw||!trialRaw){
    const minute=local.getUTCHours()*60+local.getUTCMinutes();
    day.status=date!==today||minute>=555?'missing_snapshot':minute<480?'before_collection':minute<540?'collecting':'freezing';
    continue;
   }
   if(state?.date!==date||!Array.isArray(state.records)){day.status='missing_card';continue;}
   if(!['axis6_category40_v1','axis6_tail_v2'].includes(pairRaw.ticketPolicy)||trialRaw.ticketPolicy!==pairRaw.ticketPolicy){
    day.status='other_or_mixed_policy';continue;
   }
   const records=state.records;
   const pair=w.axisPairBatchRead(pairRaw,records,date,now);
   if(!pair){day.status='invalid_main';continue;}
   const morning=w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
   const saved=w.axisFocusRead(trialRaw,date,morning,pair,records,now);
   if(!saved){day.status='invalid_groups';continue;}
   const archive=await get('result-archive:v1:'+date);
   const index=new Map(records.map(r=>[r.venue+':'+r.race,r])),seen=new Set();
   day.shortlist=saved.shortlist??'legacy';
   day.mainAt=pair.savedAt;day.groupsAt=saved.savedAt;
   day.total=empty();day.groups={};
   const misses=[],pairs=[];
   const localThird={date,double_newTopPair:{changed:0,hits:0,gainVsPair:0,lossVsPair:0,paidDeltaVsPair:0},attackMotor_keepSet:{changed:0,hits:0,gainVsTrial:0,lossVsTrial:0,paidDeltaVsTrial:0},eligible:0,missing:0,changed:0,base:0,trial:0,gain:0,loss:0,paidDelta:0};
   for(const [k,list] of Object.entries({main:pair.rows,chaos:saved.groups.combined,hole:saved.groups.single})){
    const group=day.groups[k]=empty();
    for(const p of list){
     const id=p.venue+':'+p.race;
     assert(!seen.has(id));seen.add(id);
     const pred=k==='main'?p:p.forecast;
     assert.equal(pred.orders.length,10);
     assert.equal(new Set(pred.orders.map(String)).size,10);
     const q=w.axisNewResearchSettlement(pred,index.get(id),archive,date,now);
     const matched=!!q.actual&&pred.orders.some(t=>String(t)===String(q.actual));
     if(k==='chaos'&&q.status==='settled'){
      const v=localThirdComparison(index.get(id),p,q.actual);
      if(!v)localThird.missing++;
      else{
       const mid=localThird.double_newTopPair;
       mid.changed+=+v.midChanged;mid.hits+=+v.midHit;
       mid.gainVsPair+=+(v.midHit&&!v.pairHit);mid.lossVsPair+=+(!v.midHit&&v.pairHit);
       mid.paidDeltaVsPair+=(Number(v.midHit)-Number(v.pairHit))*q.payout;
       const pair=localThird.attackMotor_keepSet;
       pair.changed+=+v.pairChanged;pair.hits+=+v.pairHit;
       pair.gainVsTrial+=+(v.pairHit&&!v.hit);pair.lossVsTrial+=+(!v.pairHit&&v.hit);
       pair.paidDeltaVsTrial+=(Number(v.pairHit)-Number(v.hit))*q.payout;
       localThird.eligible++;localThird.changed+=+v.changed;
       localThird.base+=+matched;localThird.trial+=+v.hit;
       localThird.gain+=+(v.hit&&!matched);localThird.loss+=+(!v.hit&&matched);
       localThird.paidDelta+=(Number(v.hit)-Number(matched))*q.payout;
      }
     }
     if(q.status==='settled'&&!matched){
      const cause=missedPlace(pred.orders,q.actual,index.get(id)?.morningNewResearch?.scenarioOrders);
      assert(cause);
      misses.push({id,k,finish:q.actual.join('-'),...cause});
     }
     if(q.status!=='upcoming')pairs.push({id,k,status:q.status,hit:q.status==='settled'?matched:null});
     if(q.status==='settled'){
      const card=index.get(id);
      const band=p.race===1?'1':p.race<=4?'2-4':p.race<=8?'5-8':'9-12';
      const scores=card?.rankedScores;
      const one=Array.isArray(scores)?scores.find(x=>Number(x.boat)===1):null;
      const others=Array.isArray(scores)?scores.filter(x=>Number(x.boat)!==1):[];
      const gap=one&&others.length===5&&[one,...others].every(x=>x.score!=null&&Number.isFinite(Number(x.score)))?Number(one.score)-Math.max(...others.map(x=>Number(x.score))):null;
      console.log('AXIS_SAVED_CONTEXT '+JSON.stringify({date,category:k,venue:p.venue,race:p.race,band,scoreGap:gap,hit:matched,payout:matched?q.payout:0,stake:1000}));
     }
     for(const s of [group,day.total])tally(s,q.status,matched,q.payout);
    }
   }
   day.status=day.total.selected===0?'empty':date===today?'in_progress':day.total.pending?'pending':'complete';
   assert.equal(misses.length,day.total.misses);
   const target=savedTarget(day.total);
   const dayGroups=Object.fromEntries(Object.entries(day.groups).map(([k,s])=>[k,savedMetrics(s)]));
   console.log('AXIS_SAVED_DAY '+JSON.stringify({date,shortlist:day.shortlist,status:day.status,total:savedMetrics(day.total),groups:dayGroups,
    tenSelected:target.tenSelected,hit70:day.status==='complete'?target.hit70:null,misses,settlements:pairs}));
   if(day.status==='complete'){
    assert.equal(localThird.eligible+localThird.missing,day.groups.chaos.graded);
    shadow.push(localThird);
    daily.push(target);
    for(const key of Object.keys(complete)){
     complete[key]+=day.total[key];
     for(const k of Object.keys(groups))groups[k][key]+=day.groups[k][key];
    }
    for(const m of misses)missTotals[m.k][m.first-1]++;
   }
  }
  console.log('AXIS_CHAOS_LOCAL_SHADOW '+JSON.stringify({source:'complete-saved-only',days:shadow}));
  report.completedDays=report.days.filter(d=>d.status==='complete').length;
  report.complete=savedMetrics(complete);
  const policies=byShortlist(report.days);
  for(const k of Object.keys(complete))assert.equal(Object.values(policies).reduce((n,p)=>n+p.total[k],0),complete[k]);
  console.log('AXIS_SAVED_SELECTION '+JSON.stringify({today,policies}));
  const totals=Object.fromEntries(Object.entries(groups).map(([k,s])=>[k,savedMetrics(s)]));
  assert.equal(complete.misses,Object.values(missTotals).flat().reduce((s,v)=>s+v,0));
  console.log('AXIS_SAVED_TOTALS '+JSON.stringify({today,completedDays:daily.length,gradedDays:daily.filter(x=>x.hit70!==null).length,
   tenSelectedDays:daily.filter(x=>x.tenSelected).length,hit70Days:daily.filter(x=>x.hit70).length,
   overall:report.complete,groups:totals,missByFirstUncoveredPlace:missTotals}));
  console.log('AXIS_CATEGORY40_SAVED '+JSON.stringify(report));
 }finally{unlinkSync(file);}
}
// Keep push logs small enough to retrieve. Manual runs retain the full exploration.
if ((process.env.GITHUB_EVENT_NAME==='push'&&!process.argv.includes('--full'))||process.argv.includes('--paired')) {
 for(const offset of [1,2,3]){
  const date=new Date(Date.now()+9*3600000-offset*86400000).toISOString().slice(0,10).replaceAll('-','');
  const index=await readArchiveIndex(kv,date);
  for(const row of compareAdjacentST(index))console.log('AXIS_ADJACENT_ST '+JSON.stringify({date,...row}));
 }
 await auditSavedCategory40(kv);
 await auditJointFavoritePatterns(kv,frameReport.worker);
 const {runPairedAudit}=await import('./axis6-paired-holdout.mjs');
 const {makePool,replay}=await import('./axis6-focus-replay.mjs');
 // Check the Worker selection against the replay before looking up results.
 const focus=await makePool();
 const runCards=cardAudit(focus);
 const pairedRows=await runPairedAudit(kv,focus);
 const {reportPayouts,payoutOrders,checkWeakOne,reportRouting,sixDailyReplay,auditLate}=await import('./axis6-payout-scan.mjs');
 reportPayouts(pairedRows);
 const {auditHole}=await import('./axis6-hole-screen.mjs');
 await runCards(pairedRows);
 const {readForward}=await import('./axis6-paired-holdout.mjs');
 const future=await makePool(),runForward=cardAudit(future,true);
 const forwardRows=await readForward(kv,future);
 console.log('AXIS_ONE_ROUTE_FIELDS graded hits hit5000 hit10000 paid paidMinusBest positiveDays');
 console.log('AXIS_SIX_FIELDS lane/rank matrix rows=finish columns=1..6; detail=day venue race morningRank finish finishRank yen; methods=graded hits hit5000 hit10000 paid paidMinusBest');
 console.log('AXIS_SIX_SHORTLIST_FIELDS second=0 includes both 2 and 3; grade=graded hits hit5000 hit10000 paid paidMinusBest; changes relative to rank5000; pools for coverage only');
 reportRouting(pairedRows,forwardRows);
 console.log('AXIS_SIX_SWAP_FIELDS day venue race rank actual actualRank yen firstMissingPrefix remainingConsensusPosition reversedTailPresent; changes day venue race dropped added paidDelta');
 console.log('AXIS_RANK_BRIDGE_FIELDS reference=reverse_head other=exclude discovery race; position is consensus order among 20; parts=highRank highBlend allBlend (1-based)');
 console.log('AXIS_SIX_RECOVERY_FIELDS ref=mirror_pair; diagnostic day venue race ranks finish yen consensusPosition firstMissingPrefix tightHit reverseHit finalTickets; outer is separate sensitivity only; sameHead preserves all ten winner slots');
 console.log('AXIS_SIX_EXPAND_FIELDS n hits hit5000 hit10000 paid paidMinusBest gain loss outside20 positiveDays; all ticket plans cost 1000 per graded race');
 console.log('AXIS_ONE_FIRST_FIELDS signals=n oneWinsSixOut sixIn eventIn30; methods=n hits high tenK paid paidMinusBest gain loss eventGain positiveDays lostHigh; ref=without30_weak');
 console.log('AXIS_ONE_REFINE_FIELDS ref=weak2; detail=day venue race actual payout firstMissingPrefix weak; grade=n hits high tenK paid paidMinusBest');
 console.log('AXIS_LATE_ASSOC_FIELDS yes/no counts = races, oneWon, sixPlaced, oneWonSixOut, high5000');
 console.log('AXIS_LATE_SCENARIO_FIELDS yes/no races targetWins targetTop3 high5000; attack=verified dash leader, proxy=course four, inside=boat one, advance/wind/wave=boat six');
 console.log('AXIS_SIX_MOVED_FIELDS day venue race exhibitionCourse6 actual yen morningHit; advanced variants add six-first outside morning pool');
 console.log('AXIS_MIDDLE_FIELDS stats yes/no N wins top3; replay changed totalHits paid gain loss; 0=innermost eligible boat. up=weighted ST 0.02 faster than average');
 console.log('AXIS_MIDDLE_PAIR sixThenThree: 6 inward first, otherwise 3 beats inside neighbor by 0.03s time and 0.02s weighted ST. Three swaps maximum, exploratory through Dec 20.');
 const sixReplay=sixDailyReplay(pairedRows,forwardRows);
 await auditLate(kv,sixReplay,pairedRows.concat(forwardRows));
 await frameReport(kv,pairedRows.concat(forwardRows),sixReplay);
 await morningFieldAudit(kv,frameReport.worker);
 checkWeakOne(pairedRows);
 payoutOrders(pairedRows,forwardRows);
 // Never pool tuning days with the post-freeze replay.
 assert(future.comparison.every(r=>r.day>='20261221'&&r.day<='20261231'));
 assert(forwardRows.every(r=>r.day>='20261221'&&r.day<='20261231'));
 console.log('AXIS_STAGE_FORWARD '+JSON.stringify({
  source:'morning-replay',days:[...new Set(future.comparison.map(r=>r.day))].sort(),
  results:forwardRows.length,trial:'PSL',reference:'704',
  coverageTrial:['motorFlip','newBoat'],coverageReference:'PSL',
  depthTrial:['bandFlip1','bandReverse1'],depthReference:'nextStrong_pair+lastReverse_weak',
  placeTrial:['nextStrong_pair','lastReverse_weak'],placeReference:'innerPosition+outerAboveOne',
  insideTrial:['innerPosition','outerAboveOne'],insideReference:'motorFlip+newBoat',
  mainScreenReference:'motorFlip+newBoat',replacementPool:'same-day eligible hole reserves'
 }));
 if(future.comparison.length)await runForward(forwardRows);
 auditHole(focus.screen,pairedRows);
 // Full scenario ranking audit; distinct from the dedicated favorite ten.
 const rankAudit=(candidates,outcomes)=>{
  const key=r=>r.day+':'+r.venue+':'+r.race;
  const results=new Map(outcomes.map(r=>[key(r),r])),seen=new Set(),groups={};
  let matched=0,invalid=0,unsettled=0;
  for(const c of candidates){
   const k=key(c);if(seen.has(k))continue;seen.add(k);
   const r=results.get(k);if(!r){unsettled++;continue;}
   const a=c.ranking();
   if(!Array.isArray(a)||a.length!==120||new Set(a.map(t=>String(t))).size!==120||!a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))){invalid++;continue;}
   const pos=a.findIndex(t=>String(t)===String(r.actual));
   if(pos<0||!Number.isFinite(r.yen)){invalid++;continue;}
   matched++;
   const band=r.yen<2000?'under2000':r.yen<4000?'2000-3999':r.yen<6000?'4000-5999':r.yen<8000?'6000-7999':'8000plus';
   for(const g of ['all',band]){const q=groups[g]??={n:0,rank:Array(120).fill(0),bands:Array(12).fill(0)};q.n++;q.rank[pos]++;q.bands[Math.floor(pos/10)]++;}
  }
  return {matched,invalid,unsettled,groups};
 };
 console.log('AXIS_FULL_SCENARIO_RANK '+JSON.stringify(rankAudit([...focus.comparison,...future.comparison],[...pairedRows,...forwardRows])));
 replay(pairedRows,focus.pool,focus.historical,focus.favorites,focus.earlier);
 console.log('AXIS_FOCUS_COMPLETE '+JSON.stringify({through:'20261219',rows:pairedRows.filter(r=>r.day<'20261220').length,coverageThrough:'20261220_partial',venueComparison:'AXIS_FOCUS_VENUE_DELTA',jointPlans:'AXIS_FOCUS_PLANS',stability:'AXIS_FOCUS_EXTENDED',outerAudit:'AXIS_FOCUS_OUTER_CHECK',holeScreen:'AXIS_HOLE_REFIT',secondCoverage:true,morningShapes:'AXIS_PAIRED_SHAPES_TOTAL',recordedTechniques:'AXIS_PAIRED_SHAPES_TECH',scope:'retrospective_only',fusion:'AXIS_MIX',summary:'AXIS_FOCUS_TOTAL'}));
} else {
const scoreAudit={};
const band=n=>n<30?'under30':n<40?'30to39':n<60?'40to59':'60plus';
function addScoreAudit(index){
 for(const v of Object.values(index.venues))for(const slot of Object.values(v.races)){
  const row=slot.morning,result=slot.result,finish=result?.finishOrder;
  if(!row||slot.exclusion||result?.refundStatus==='yes'||result?.verified!==true||!Array.isArray(finish)||finish.length!==6||new Set(finish).size!==6||!finish.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||!Number.isFinite(Date.parse(row.capturedAt))||!(Date.parse(row.capturedAt)<Date.parse(row.deadlineAt))||Date.now()<Date.parse(row.deadlineAt))continue;
  const sources=[['legacy',row.rankedScores],['morningNew',row.morningNew?.ready===true&&row.morningNew.capturedAt===row.capturedAt?row.morningNew.rankedScores:null]];
  for(const [method,scores] of sources){
   if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))continue;
   const ordered=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
   const gap=ordered[0].score-ordered[1].score, gapBand=gap<5?'under5':gap<10?'5to9':gap<15?'10to14':'15plus';
   for(const [i,x] of ordered.entries()){
    for(const venue of [0,slot.venue]){
     for(const [type,key] of [['score',band(x.score)],['rank',String(i+1)],...(i===0?[['leaderGap',gapBand]]:[])]){
      const id=[method,venue,type,key].join(':');
      const q=scoreAudit[id]??={method,venue,type,key,n:0,first:0,second:0,third:0};
      q.n++;q.first+=Number(finish[0]===x.boat);q.second+=Number(finish[1]===x.boat);q.third+=Number(finish[2]===x.boat);
     }
    }
   }
  }
 }
}

 // Fixed research cohorts from the previous exploratory run. Never change live predictions.
 const studySpecs=[
 ['hole','share:adjacent:3-4:14|boat',4,'position',2000],
 ['hole','share:adjacent:3-4:12|rank',4,'conditional',2000],
 ['hole','share:pair:2-5:45|rank',3,'conditional',2000],
 ['hole','share:top3:70|rank',4,'position',2000],
 ['chaos','share:adjacent:1-2:14|boat',4,'position',3000],
 ['chaos','share:adjacent:1-2:0|boat',3,'position',3000]
 ].map(([type,id,n,model,threshold])=>({type,id,n,model,threshold,older:[],recent:[],latest:[]}));
 const researchNum=(v,min,max)=>(typeof v==='number'||typeof v==='string')&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
 const researchOrders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)researchOrders.push([a,b,c].join('-'));
 const researchSet=o=>o.split('-').sort().join('-');
 function captureFinishStudy(index,offset){
  const split=offset>=15?'older':offset>=4?'recent':'latest';
  for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
   const m=s.morning,r=s.result,a=m?.rankedScores;
   if(s.exclusion||r?.verified!==true||r.refundStatus!=='none'||!Array.isArray(r.finishOrder)||r.finishOrder.length!==6||new Set(r.finishOrder).size!==6||!r.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||!Array.isArray(a)||a.length!==6||new Set(a.map(x=>x.boat)).size!==6||!a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||!(Date.parse(m.capturedAt)<Date.parse(m.deadlineAt)))continue;
   const pay=r.payouts?.length===1?r.payouts[0]:null;
   if(pay?.combination!==r.finishOrder.slice(0,3).join('-')||!Number.isSafeInteger(pay.yen)||pay.yen<=0)continue;
   const b=a.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),total=b.reduce((n,x)=>n+x.score,0);
   if(!(total>0&&b.every(x=>x.score>=0)))continue;
   const share=b.map(x=>100*x.score/total),band=(v,step)=>Math.floor(v/step)*step,byBoat=a.slice().sort((x,y)=>x.boat-y.boat),pair=b.slice(0,2).map(x=>x.boat).sort().join('-');
   const keys=new Set(['share:top3:'+band(share[0]+share[1]+share[2],5),'share:pair:'+pair+':'+band(share[0]+share[1],5)]);
   for(let k=0;k<5;k++)keys.add('share:adjacent:'+(k+1)+'-'+(k+2)+':'+band(100*Math.abs(byBoat[k].score-byBoat[k+1].score)/total,2));
   const matching=studySpecs.filter(x=>keys.has(x.id.split('|')[0]));
   if(!matching.length)continue;
   const stats=b.map((x,i)=>{const t=s.players?.[x.boat]?.stats;return {boat:x.boat,rank:i+1,win:researchNum(t?.nationwide?.winRate,.01,10),two:researchNum(t?.nationwide?.secondPlaceRate,0,100),three:researchNum(t?.nationwide?.thirdPlaceRate,0,100),st:researchNum(t?.averageST,.001,.5)};});
   const complete=m.ready===true&&m.officialVerified===true&&m.statsVerified===true&&stats.every(x=>[x.win,x.two,x.three,x.st].every(y=>y!==null)&&x.two<=x.three);
   for(const spec of matching){
    const encode=n=>spec.id.endsWith('|rank')?b.findIndex(x=>x.boat===n)+1:n;
    spec[split].push({date:index.date,venue:s.venue,race:s.race,order:r.finishOrder.slice(0,3).map(encode).join('-'),yen:pay.yen,stats:complete?Object.fromEntries(stats.map(x=>[encode(x.boat),x])):null});
   }
  }
 }
 function fitFinishStudy(spec,rows){
  const train=rows.filter(x=>x.yen>=spec.threshold),freq=new Map(),sets=new Map(),pos=Array.from({length:3},()=>new Map());
  for(const x of train){freq.set(x.order,(freq.get(x.order)||0)+1);const k=researchSet(x.order);sets.set(k,(sets.get(k)||0)+1);x.order.split('-').forEach((v,i)=>pos[i].set(v,(pos[i].get(v)||0)+1));}
  const topSets=new Set([...sets.keys()].sort((a,b)=>sets.get(b)-sets.get(a)||a.localeCompare(b)).slice(0,spec.n));
  const pool=researchOrders.filter(o=>topSets.has(researchSet(o)));
  const marginal=o=>o.split('-').reduce((n,v,i)=>n*((pos[i].get(v)||0)+1),1);
  const base=o=>spec.model==='position'?marginal(o):((freq.get(o)||0)+1)*Math.sqrt(marginal(o));
  const top=(orders,score)=>orders.slice().sort((a,b)=>score(b)-score(a)||a.localeCompare(b)).slice(0,10);
  return {train:train.length,baseline:pool.length>=10?top(pool,base):null,base,pool,sets,top};
 }
 function strengthFinishStudy(stats,boat,metric){
  const sign=metric==='st'?-1:1,value=sign*stats[boat][metric],values=Object.values(stats).map(x=>sign*x[metric]);
  return (values.filter(x=>x<value).length+(values.filter(x=>x===value).length-1)/2)/5;
 }
 function picksFinishStudy(spec,fit,row,method){
  if(method==='baseline')return fit.baseline;
  const i=spec.type==='hole'?2:1,metric=i===2?'three':'two',str=(boat,m)=>strengthFinishStudy(row.stats,boat,m);
  const score=(o,all,expand)=>{const a=o.split('-'),strength=all?((str(a[0],'win')+str(a[0],'st'))/2+str(a[1],'two')+str(a[2],'three'))/3:str(a[i],metric);return fit.base(o)*Math.exp(1.5*strength)*(expand?Math.sqrt((fit.sets.get(researchSet(o))||0)+1):1);};
  if(method==='within_target')return fit.top(fit.pool,o=>score(o,false,false));
  if(method==='expanded_target')return fit.top(researchOrders,o=>score(o,false,true));
  if(method==='expanded_all_places')return fit.top(researchOrders,o=>score(o,true,true));
  throw Error('unknown method');
 }
 function tallyFinishStudy(spec,fit,rows,method){
  const out={n:rows.length,hits:0,targetN:0,targetHits:0,returned:0,orderOnly:0,oneBoatWrong:0,twoOrMoreWrong:0,positionMissing:[0,0,0],missingByRank:Array.from({length:3},()=>Array(6).fill(0)),missingByMetricRank:Array.from({length:3},()=>Array(6).fill(0)),byDate:{},byVenue:{}};
  for(const row of rows){
   const picks=picksFinishStudy(spec,fit,row,method);assert.equal(picks.length,10);assert.equal(new Set(picks).size,10);
   const target=row.yen>=spec.threshold,hit=picks.includes(row.order),actual=row.order.split('-'),pp=picks.map(o=>o.split('-')),overlap=Math.max(...pp.map(p=>actual.filter(x=>p.includes(x)).length));
   out.hits+=+hit;out.targetN+=+target;out.targetHits+=+(hit&&target);out.returned+=hit?row.yen:0;
   if(!hit){if(overlap===3)out.orderOnly++;else if(overlap===2)out.oneBoatWrong++;else out.twoOrMoreWrong++;}
   for(const [i,boat] of actual.entries())if(!pp.some(p=>p[i]===boat)){out.positionMissing[i]++;out.missingByRank[i][row.stats[boat].rank-1]++;const metric=['win','two','three'][i],value=row.stats[boat][metric],rank=1+Object.values(row.stats).filter(x=>x[metric]>value).length;out.missingByMetricRank[i][rank-1]++;}
   for(const [key,map] of [[row.date,out.byDate],[row.venue,out.byVenue]]){const g=map[key]??={n:0,hits:0,targetN:0,targetHits:0,returned:0,positionMissing:[0,0,0]};g.n++;g.hits+=+hit;g.targetN+=+target;g.targetHits+=+(hit&&target);g.returned+=hit?row.yen:0;for(let i=0;i<3;i++)g.positionMissing[i]+=+!pp.some(p=>p[i]===actual[i]);}
  }
  return {...out,hitRate:rows.length?100*out.hits/rows.length:null,returnRate:rows.length?100*out.returned/(1000*rows.length):null};
 }
 const studyMethods=['baseline','within_target','expanded_target','expanded_all_places'];
 function finishStudySelfTest(){
  const spec=studySpecs[0],stats=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{boat:i+1,rank:i+1,win:7-i*.5,two:60-i*5,three:80-i*5,st:.12+i*.01}]));
  const rows=['1-2-3','1-2-4','1-3-5','2-4-6'].flatMap(order=>Array.from({length:6},()=>({order,yen:3000,stats,date:'20261201',venue:21})));
  const fit=fitFinishStudy(spec,rows);assert.equal(fit.train,24);assert.equal(fit.pool.length,24);assert.equal(fit.baseline.length,10);
  assert.equal(strengthFinishStudy(stats,1,'win'),1);assert.equal(strengthFinishStudy(stats,6,'st'),0);
  for(const method of studyMethods){const r=tallyFinishStudy(spec,fit,rows,method);assert.equal(r.hits+r.orderOnly+r.oneBoatWrong+r.twoOrMoreWrong,r.n);assert.equal(r.byVenue[21].n,r.n);assert.ok(r.positionMissing.every((n,i)=>n===r.missingByRank[i].reduce((a,b)=>a+b,0)&&n===r.missingByMetricRank[i].reduce((a,b)=>a+b,0)));}
 }
 finishStudySelfTest();
 console.log('AXIS_FINISH_STUDY_FIXTURE passed');

const venueProfileIndices=[];
const auditDates=[1,2,3].map(n=>new Date(Date.now()+9*3600000-n*86400000).toISOString().slice(0,10).replaceAll('-',''));
for(const date of auditDates){
 const cache=new Map();
 const cached={async get(key){if(!cache.has(key))cache.set(key,kv.get(key));return cache.get(key);}};
 const index=await readArchiveIndex(cached,date);
 venueProfileIndices.push(index);
 captureFinishStudy(index,auditDates.indexOf(date)+1);
 addScoreAudit(index);
 const morning=JSON.parse(await cached.get('morning:'+date)||'null');
 // Exercise all four search keys against the already loaded archive, without additional KV reads.
 const found=searchArchive([index],{date});
 const slots=Object.values(index.venues).flatMap(v=>Object.values(v.races));
 assert.equal(found.rows.length,slots.length);
 const racerIds=Object.keys(index.racers);
 let racerMatches=0,finishMatches=0;
 for(const racerId of racerIds){
  const q=searchArchive([index],{date,racerId});
  const expected=index.racers[racerId];
  assert.equal(q.rows.length,expected.length);
  for(const x of q.rows){
   assert.equal(x.players.length,1);
   const p=x.players[0];
   assert.ok(expected.some(e=>e.venue===x.venue&&e.race===x.race&&e.boat===p.boat));
   const exact=searchArchive([index],{date,venue:x.venue,race:x.race,racerId});
   assert.equal(exact.rows.length,1);
   const s=index.venues[x.venue].races[x.race];
   if(s.result){assert.equal(p.finish,s.result.finishOrder.indexOf(p.boat)+1);assert.ok(p.finish>=1&&p.finish<=6);finishMatches++;}
   else assert.equal(p.finish,null);
   racerMatches++;
  }
 }
 const missingPlayers=found.playerCoverageMissing;
 console.log('AXIS_ARCHIVE_SEARCH_LIVE '+JSON.stringify({date,slots:found.rows.length,uniqueRacers:racerIds.length,racerMatches,finishMatches,playerCoverageMissing:missingPlayers,scope:found.scope}));

 const health=JSON.parse(await cached.get('scheduler-health:v1:morning:'+date)||'null');
 const safeReason=x=>typeof x==='string'&&/^(official_http_[1-5][0-9]{2}|official_timeout|official_fetch_failed|official_six_boat_stats_unverified|invalid_boat_identity|invalid_or_missing_morning_metrics|invalid_predeadline_record|deadline_order_conflict|invalid_morning_evidence|official_unexpected_content_type|official_response_too_large|deadline_unverified|deadline_passed)$/.test(x)?x:typeof x==='string'&&x.startsWith('race_fetch_or_build_failed:')?'race_fetch_or_build_failed':x?'other_recorded_failure':null;
 const missing=Object.values(index.venues).flatMap(v=>Object.values(v.races).filter(r=>!r.morning).map(r=>({venue:r.venue,race:r.race,scheduledInMorning:morning?.venues?.includes(r.venue)??false,attempts:morning?.attempts?.[r.venue]??0,reason:safeReason(morning?.collectionFailures?.[r.venue+':'+r.race]?.reason),venueFailure:safeReason(morning?.collectionFailures?.['venue:'+r.venue]?.reason)})));
 console.log('AXIS_MORNING_GAPS '+JSON.stringify({date,status:morning?.status??null,scheduleLastCheck:morning?.scheduleLastCheck??null,scheduledVenues:morning?.venues??[],completedVenues:morning?.completedVenues??[],exhaustedVenues:morning?.exhaustedVenues??[],cooldownUntil:morning?.morningCooldownUntil??null,health:health?{status:health.status,scheduledAt:health.scheduledAt,finishedAt:health.finishedAt,errorPresent:!!health.error}:null,missing}));
 const venues=Object.values(index.venues).map(v=>{const rows=Object.values(v.races);return {venue:v.venue,races:rows.length,morning:rows.filter(r=>r.morning).length,before:rows.filter(r=>r.before).length,partial:rows.filter(r=>r.partial).length,results:rows.filter(r=>r.result).length,excluded:rows.filter(r=>r.exclusion).length,identifiedPlayers:rows.reduce((n,r)=>n+Object.keys(r.players).length,0)};});
 // One complete and one missing-morning race per day where available; no archive writes.
 const all=Object.values(index.venues).flatMap(v=>Object.values(v.races));
 const selected=[all.find(r=>r.morning&&r.result),all.find(r=>!r.morning&&r.result)].filter(Boolean);
 for(const r of selected){
  const link=await linkSavedPredictions(cached,index,r.venue,r.race);
  console.log('AXIS_LINK_AUDIT '+JSON.stringify({date,venue:r.venue,race:r.race,morning:!!r.morning,result:!!r.result,players:Object.keys(r.players).length,yellowStatus:link.yellowStatus,yellowSource:link.yellowSource,gStatus:link.gStatus,storage:link.storage,validation:link.validation}));
 }
 // Read only completed eligible slots; reuse cached daily records and sampled links.
 const eligible=all.filter(s=>s.result&&!s.exclusion);
 let readFailures=0;
 for(let i=0;i<eligible.length;i+=4){
  await Promise.all(eligible.slice(i,i+4).map(async s=>{
   if(s.savedPredictions)return;
   try{await linkSavedPredictions(cached,index,s.venue,s.race);}
   catch(e){readFailures++;s.savedPredictions=null;console.log('AXIS_ARCHIVE_READ_FAILURE '+JSON.stringify({date,venue:s.venue,race:s.race,reason:/^Archive read HTTP [0-9]{3}$/.test(e.message)?e.message:e.name}));}
  }));
 }
 const scores=aggregateSaved(index);
 const strictCohort=savedMainCohort(index,morning);
 const cohort=strictCohort.status==='verified_saved_list'?strictCohort:savedMainCohort(index,morning,{allowMissingTimes:true});
 console.log('AXIS_MAIN_COHORT '+JSON.stringify({date,status:cohort.status,strictStatus:strictCohort.status,missingTimes:cohort.missingTimes??null,reason:cohort.reason??null,diagnostic:cohort.diagnostic??null,selected:cohort.selected??null,scope:cohort.scope??null,archiveStatus:cohort.archiveStatus??null}));
 if(['verified_saved_list','reference_saved_list'].includes(cohort.status)){
  const split=selected=>({...index,venues:Object.fromEntries(Object.entries(index.venues).map(([k,v])=>[k,{...v,races:Object.fromEntries(Object.entries(v.races).filter(([r,s])=>cohort.keys.has(s.venue+':'+s.race)===selected))}]))});
  const at=Date.now(),inRows=aggregateSaved(split(true),at),outRows=aggregateSaved(split(false),at);
  for(const method of ['independentG','embeddedG','yellowLeft','yellowRight']){
   const count=rows=>rows.filter(g=>g.venue===0&&g.method===method).reduce((n,g)=>n+g.eligible,0);
   assert.equal(count(inRows)+count(outRows),count(aggregateSaved(index,at)));
  }
  for(const [group,rows] of [['saved_main',inRows],['excluding_saved_main',outRows]])for(const g of rows)console.log('AXIS_COHORT_OUTCOME '+JSON.stringify({...g,group,evidenceStatus:cohort.status,scope:cohort.scope}));
 }

 for(const g of scores)console.log('AXIS_SAVED_OUTCOME '+JSON.stringify(g));
 console.log('AXIS_SAVED_COVERAGE '+JSON.stringify({date,eligibleResultSlots:eligible.length,readFailures,storage:'kv_mirror_only'}));
 const firstBoat=summarizeFirstBoat(index);
 console.log('AXIS_FIRST_BOAT_COVERAGE '+JSON.stringify({date,missing:firstBoat.missing,excluded:firstBoat.excluded,scope:firstBoat.scope}));
 for(const row of firstBoat.rows)console.log('AXIS_FIRST_BOAT_STATS '+JSON.stringify({date,...row}));
 const ability=summarizeAbility(index);
 console.log('AXIS_ABILITY_COVERAGE '+JSON.stringify({date,missing:ability.missing,excluded:ability.excluded,unresolved:ability.unresolved,scope:ability.scope}));
 for(const row of ability.rows)console.log('AXIS_ABILITY_STATS '+JSON.stringify({date,...row}));
 for(const row of compareAdjacentST(index))console.log('AXIS_ADJACENT_ST '+JSON.stringify({date,...row}));
 const neighbor=summarizeInnerNeighbor(index);
 console.log('AXIS_INNER_NEIGHBOR_COVERAGE '+JSON.stringify({date,unresolved:neighbor.unresolved,excluded:neighbor.excluded,outerWins:neighbor.outerWins,missing:neighbor.missing,scope:neighbor.scope}));
 for(const row of neighbor.rows)console.log('AXIS_INNER_NEIGHBOR_STATS '+JSON.stringify({date,...row}));
 const bonus=compareBonus(index);
 console.log('AXIS_BONUS_COVERAGE '+JSON.stringify({date,missing:bonus.missing,excluded:bonus.excluded,scope:bonus.scope}));
 for(const row of bonus.rows)console.log('AXIS_BONUS_STATS '+JSON.stringify({date,...row}));
 const joint=summarizeJointAbility(index);
 console.log('AXIS_JOINT_ABILITY_COVERAGE '+JSON.stringify({date,missing:joint.missing,excluded:joint.excluded,unresolved:joint.unresolved,scope:joint.scope}));
 for(const row of joint.rows)console.log('AXIS_JOINT_ABILITY_STATS '+JSON.stringify({date,...row}));
 const exhibition=summarizeExhibition(index);
 console.log('AXIS_EXHIBITION_COVERAGE '+JSON.stringify({date,...exhibition.coverage,scope:exhibition.scope}));
 for(const row of exhibition.rows)console.log('AXIS_EXHIBITION_STATS '+JSON.stringify({date,...row}));
 for(const row of exhibition.styleRows)console.log('AXIS_SD_COVERAGE '+JSON.stringify({date,...row}));
 for(const row of exhibition.kadoRows)console.log('AXIS_KADO_STATS '+JSON.stringify({date,...row}));
 for(const row of exhibition.abilityRows)console.log('AXIS_KADO_ABILITY '+JSON.stringify({date,...row}));
 const manual=summarizeManualFormation(index);
 console.log('AXIS_MANUAL_SD_COVERAGE '+JSON.stringify({date,...manual.coverage,scope:manual.scope}));
 for(const row of manual.rows)console.log('AXIS_MANUAL_KADO_STATS '+JSON.stringify({date,...row}));
 const ablation=await compareRecentAblation(index,cached);
 console.log('AXIS_RECENT_ABLATION '+JSON.stringify({date,...ablation}));
 const conditional=compareConditionalBonus(index);
 console.log('AXIS_CONDITIONAL_BONUS_COVERAGE '+JSON.stringify({date,...conditional.coverage,scope:conditional.scope}));
 for(const row of conditional.rows)console.log('AXIS_CONDITIONAL_BONUS '+JSON.stringify({date,...row}));
 const insideLoss=summarizeInsideLoss(index);
 console.log('AXIS_INSIDE_LOSS_COVERAGE '+JSON.stringify({date,...insideLoss.coverage,scope:insideLoss.scope}));
 for(const row of insideLoss.rows)console.log('AXIS_INSIDE_LOSS '+JSON.stringify({date,...row}));
 const trifecta=compareOuterTrifecta(index);
 console.log('AXIS_OUTER_TRIFECTA_COVERAGE '+JSON.stringify({date,...trifecta.coverage,scope:trifecta.scope}));
 for(const row of trifecta.rows)console.log('AXIS_OUTER_TRIFECTA '+JSON.stringify({date,...row}));
 const outer=compareOuterSelection(index);
 console.log('AXIS_OUTER_SELECTION_COVERAGE '+JSON.stringify({date,...outer.coverage,scope:outer.scope}));
 for(const row of outer.rows)console.log('AXIS_OUTER_SELECTION '+JSON.stringify({date,...row}));
 for(const row of outer.variantRows)console.log('AXIS_OUTER_VARIANT '+JSON.stringify({date,...row,scope:outer.variantScope}));
 for(const row of outer.innerRows)console.log('AXIS_OUTER_INNER_VARIANT '+JSON.stringify({date,...row,scope:outer.innerScope}));
 for(const row of outer.selectedRows)console.log('AXIS_OUTER_SELECTED_COHORT '+JSON.stringify({date,...row,scope:outer.innerScope}));
 const stats=summarizeRacers(index);
 for(const row of stats.rows.filter(x=>x.type==='venue_boat'))console.log('AXIS_VENUE_BOAT_STATS '+JSON.stringify({date,...row}));
 console.log('AXIS_RACER_STATS_COVERAGE '+JSON.stringify({date,uniqueRacers:stats.rows.filter(x=>x.type==='racer').length,missingPlayers:stats.missingPlayers,missingResult:stats.missingResult,excluded:stats.excluded}));
 if(readFailures)process.exitCode=1;
 console.log('AXIS_ARCHIVE_LIVE '+JSON.stringify({date,venues,uniqueRacers:Object.keys(index.racers).length,warnings:index.warnings,empty:venues.length===0}));
}

const venueProfile=venueProfiles(venueProfileIndices);
for(const row of venueProfile.rows)console.log('AXIS_VENUE_PROFILE '+JSON.stringify({...row,scope:venueProfile.scope}));

for(const q of Object.values(scoreAudit))console.log('AXIS_SCORE_BAND_ACTUAL '+JSON.stringify({...q,firstRate:100*q.first/q.n,secondRate:100*q.second/q.n,thirdRate:100*q.third/q.n,dates:auditDates,scope:'previous_three_jst_days_verified_archives_retrospective'}));

 // Extended read-only coverage census; avoid expensive per-race prediction linking.
 const census=[];
const patterns=new Map();
const finishModels=new Map();
const payoutModels=new Map();
const ten=new Map();
 for(let offset=4;offset<=90;offset++){
  const date=new Date(Date.now()+9*3600000-offset*86400000).toISOString().slice(0,10).replaceAll('-','');
  const raw=await kv.get('morning:'+date);
  if(!raw){census.push({date,available:false});continue;}
  const index=await readArchiveIndex(kv,date);
  captureFinishStudy(index,offset);
  const slots=Object.values(index.venues).flatMap(v=>Object.values(v.races));
  const row={date,available:true,slots:slots.length,results:slots.filter(s=>s.result?.verified===true&&!s.exclusion).length,excluded:slots.filter(s=>s.exclusion).length,morning:slots.filter(s=>s.morning).length};
  for(const s of slots){
 const m=s.morning,r=s.result,a=m?.rankedScores;
 if(s.exclusion||r?.verified!==true||r.refundStatus==='yes'||!Array.isArray(r.finishOrder)||r.finishOrder.length!==6||new Set(r.finishOrder).size!==6||!r.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||!Array.isArray(a)||a.length!==6||new Set(a.map(x=>x.boat)).size!==6||!a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||!(Date.parse(m.capturedAt)<Date.parse(m.deadlineAt)))continue;
 const b=a.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),gap=b[0].score-b[1].score,split=offset>=15?'older':'recent';
 const keys=['all','leader:'+b[0].boat,'top2:'+b.slice(0,2).map(x=>x.boat).sort().join('-'),'gap:'+(gap<3?'0-3':gap<5?'3-5':gap<10?'5-10':gap<15?'10-15':'15+'),'top3:'+b.slice(0,3).map(x=>x.boat).sort().join('-')];
 const gapBand=gap<5?'under5':gap<10?'5to9':gap<15?'10to14':'15plus';
 const pair=b.slice(0,2).map(x=>x.boat).sort().join('-');
 keys.push('pairGap:'+pair+':'+gapBand,'venuePair:'+s.venue+':'+pair,'venueLeader:'+s.venue+':'+b[0].boat);
 const byBoat=a.slice().sort((x,y)=>x.boat-y.boat);
 for(let j=0;j<5;j++)if(Math.abs(byBoat[j].score-byBoat[j+1].score)<5)keys.push('adjacentClose:'+(j+1)+'-'+(j+2));
 if(b[0].boat===1&&gap>=10)keys.push('candidate:innerLeaderGap');
 if(b.slice(0,2).every(x=>x.boat>=4))keys.push('candidate:outerTop2');
 if(b[0].score-b[2].score<5)keys.push('candidate:closeTop3');
 const actual=r.finishOrder.slice(0,3).join('-');
 const orders=[];for(const x of b)for(const y of b)for(const z of b)if(new Set([x.boat,y.boat,z.boat]).size===3)orders.push([x.boat,y.boat,z.boat]);
 const variants={rank:orders.slice().sort((u,v)=> merit(v)-merit(u)),inner:orders.slice().sort((u,v)=> merit(v,true)-merit(u,true)),neighbor:orders.slice().sort((u,v)=>merit(v,true,true)-merit(u,true,true))};
 function merit(o,inner=false,neighbor=false){const ranks=o.map(n=>b.findIndex(x=>x.boat===n));return -3*ranks[0]-2*ranks[1]-ranks[2]+(inner&&o[0]===1?8:0)+(neighbor&&Math.abs(o[1]-o[2])===1?2:0);}
 for(const k of keys.filter(k=>k==='all'||k.startsWith('candidate:')||k.startsWith('pairGap:')||k.startsWith('venuePair:')))for(const [method,list] of Object.entries(variants)){const id=split+':'+k+':'+method,q=ten.get(id)||{split,pattern:k,method,n:0,hits:0};q.n++;q.hits+=Number(list.slice(0,10).some(o=>o.join('-')===actual));ten.set(id,q);}
 const total=b.reduce((n,x)=>n+x.score,0);
 if(total>0&&b.every(x=>x.score>=0)){
  const share=b.map(x=>100*x.score/total);
  const band=(v,step)=>Math.floor(v/step)*step;
  const inner=b.filter(x=>x.boat<=3).reduce((n,x)=>n+100*x.score/total,0);
  const spread=Math.sqrt(share.reduce((n,x)=>n+(x-100/6)**2,0)/6);
  keys.push('share:top1:'+band(share[0],5),'share:top2:'+band(share[0]+share[1],5),'share:top3:'+band(share[0]+share[1]+share[2],5),'share:gap12:'+band(share[0]-share[1],2),'share:gap16:'+band(share[0]-share[5],5),'share:inner:'+band(inner,5),'share:spread:'+band(spread,2),'share:pair:'+pair+':'+band(share[0]+share[1],5));
  for(let k=0;k<5;k++)keys.push('share:adjacent:'+(k+1)+'-'+(k+2)+':'+band(100*Math.abs(byBoat[k].score-byBoat[k+1].score)/total,2));
 }
 const pay=r.payouts?.length===1?r.payouts[0]:null;
 if(r.refundStatus==='none'&&pay?.combination===r.finishOrder.slice(0,3).join('-')&&Number.isSafeInteger(pay.yen)&&pay.yen>0){
  const order=r.finishOrder.slice(0,3).join('-');
  const rank=r.finishOrder.slice(0,3).map(n=>b.findIndex(x=>x.boat===n)+1).join('-');
  for(const cohort of keys.filter(k=>k==='all'||k.startsWith('candidate:')||k.startsWith('pairGap:')||k.startsWith('share:'))){
   for(const [mode,o] of [['boat',order],['rank',rank]]){
    const id=cohort+'|'+mode;
    let q=payoutModels.get(id);if(!q){q={older:[],recent:[]};payoutModels.set(id,q);}
    q[split].push({order:o,yen:pay.yen});
   }
  }
 }
 const rankOrder=r.finishOrder.slice(0,3).map(n=>b.findIndex(x=>x.boat===n)+1).join('-');
 const boatOrder=r.finishOrder.slice(0,3).join('-');
 for(const cohort of keys.filter(k=>k==='all'||k.startsWith('candidate:')||k.startsWith('pairGap:')||k.startsWith('share:'))){
  for(const [mode,order] of [['rank',rankOrder],['boat',boatOrder]]){
   const id=cohort+'|'+mode;let q=finishModels.get(id);if(!q){q={older:new Map(),recent:new Map()};finishModels.set(id,q);}
   q[split].set(order,(q[split].get(order)||0)+1);
  }
 }
 for(const k of keys){const id=split+':'+k,q=patterns.get(id)||{split,pattern:k,n:0,leaderWins:0,top2Wins:0,top3All:0,firstBoatWins:0};q.n++;q.leaderWins+=Number(r.finishOrder[0]===b[0].boat);q.top2Wins+=Number(b.slice(0,2).some(x=>x.boat===r.finishOrder[0]));q.top3All+=Number(r.finishOrder.slice(0,3).every(n=>b.slice(0,3).some(x=>x.boat===n)));q.firstBoatWins+=Number(r.finishOrder[0]===1);patterns.set(id,q);}
 }
 census.push(row);console.log('AXIS_EXTENDED_COVERAGE '+JSON.stringify(row));
 }
 console.log('AXIS_EXTENDED_TOTAL '+JSON.stringify({daysScanned:census.length,daysAvailable:census.filter(x=>x.available).length,results:census.reduce((n,x)=>n+(x.results||0),0),morning:census.reduce((n,x)=>n+(x.morning||0),0),scope:'days_4_to_90_read_only_coverage_not_complete_case_count'}));

for(const q of patterns.values())console.log('AXIS_PATTERN_ACTUAL '+JSON.stringify({...q,leaderRate:100*q.leaderWins/q.n,top2Rate:100*q.top2Wins/q.n,top3AllRate:100*q.top3All/q.n}));

for(const q of ten.values())console.log('AXIS_PATTERN_TEN '+JSON.stringify({...q,hitRate:100*q.hits/q.n}));

for(const [id,q] of finishModels){
 const train=[...q.older.values()].reduce((a,b)=>a+b,0),test=[...q.recent.values()].reduce((a,b)=>a+b,0);
 if(train<20||test<20)continue;
 const picks=[...q.older.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(x=>x[0]);
 if(picks.length!==10)continue;
 const hits=picks.reduce((n,k)=>n+(q.recent.get(k)||0),0);
 console.log('AXIS_PATTERN_TEN_HOLDOUT '+JSON.stringify({id,train,test,picks,hits,hitRate:100*hits/test,scope:'older_fit_recent_test_no_payout'}));
}

for(const [id,q] of payoutModels){
 if(q.older.length<30||q.recent.length<30)continue;
 for(const [type,threshold] of [['main',0],['hole',2000],['chaos',3000]]){
  const counts=new Map();
  for(const x of q.older)if(x.yen>=threshold)counts.set(x.order,(counts.get(x.order)||0)+1);
  const picks=[...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(x=>x[0]);
  if(picks.length!==10)continue;
  const matched=q.recent.filter(x=>picks.includes(x.order)),target=q.recent.filter(x=>x.yen>=threshold),targetHits=matched.filter(x=>x.yen>=threshold).length;
  const returned=matched.reduce((n,x)=>n+x.yen,0);
  console.log('AXIS_PAYOUT_TYPE_HOLDOUT '+JSON.stringify({id,type,threshold,train:q.older.length,test:q.recent.length,trainTarget:q.older.filter(x=>x.yen>=threshold).length,testTarget:target.length,picks,hits:matched.length,targetHits,hitRate:100*matched.length/q.recent.length,targetHitRate:target.length?100*targetHits/target.length:null,stake:q.recent.length*1000,returned,returnRate:100*returned/(q.recent.length*1000)}));
 }
}

 // Compare distinct finish-position models on identical verified test races.
 for(const [id,q] of payoutModels){
  if(q.older.length<30||q.recent.length<30)continue;
  for(const [type,threshold] of [['hole',2000],['chaos',3000]]){
   const train=q.older.filter(x=>x.yen>=threshold);
   if(train.length<20)continue;
   const models=finishModels17(train);
   for(const [method,list] of Object.entries(models)){
    const picks=list.slice(0,10),hits=q.recent.filter(x=>picks.includes(x.order)),targetHits=hits.filter(x=>x.yen>=threshold).length,returned=hits.reduce((n,x)=>n+x.yen,0);
    const classify=rows=>{
     const out={n:rows.length,exact:0,orderOnly:0,oneBoatWrong:0,twoBoatsWrong:0,noOverlap:0,positionMissing:[0,0,0]};
     for(const x of rows){
      const actual=x.order.split('-'), pp=picks.map(p=>p.split('-'));
      const overlap=Math.max(...pp.map(p=>actual.filter(v=>p.includes(v)).length));
      if(picks.includes(x.order))out.exact++;
      else if(overlap===3)out.orderOnly++;
      else if(overlap===2)out.oneBoatWrong++;
      else if(overlap===1)out.twoBoatsWrong++;
      else out.noOverlap++;
      actual.forEach((v,i)=>{if(!pp.some(p=>p[i]===v))out.positionMissing[i]++;});
     }
     return out;
    };
    console.log('AXIS_SPECIAL_MISS_AUDIT '+JSON.stringify({id,type,method,threshold,all:classify(q.recent),target:classify(q.recent.filter(x=>x.yen>=threshold)),below:classify(q.recent.filter(x=>x.yen<threshold)),scope:'exploratory_same_period'}));
    console.log('AXIS_SPECIAL_FINISH_HOLDOUT '+JSON.stringify({id,type,method,train:train.length,test:q.recent.length,picks,hits:hits.length,targetHits,hitRate:100*hits.length/q.recent.length,returnRate:100*returned/(1000*q.recent.length),scope:'exploratory_same_period'}));
   }
  }
 }

 for(const spec of studySpecs){
  const fit=fitFinishStudy(spec,spec.older);
  console.log('AXIS_FINISH_STUDY_COVERAGE '+JSON.stringify({id:spec.id,type:spec.type,trainTarget:fit.train,older:spec.older.length,recent:spec.recent.length,latest:spec.latest.length,recentComplete:spec.recent.filter(x=>x.stats).length,latestComplete:spec.latest.filter(x=>x.stats).length,scope:'fixed_exploratory_candidates_train_days15_90_test_days4_14_and1_3_separately'}));
  if(fit.train<20||!fit.baseline)continue;
  for(const split of ['recent','latest']){
   const rows=spec[split].filter(x=>x.stats);if(!rows.length)continue;
   for(const method of studyMethods)console.log('AXIS_FINISH_STUDY '+JSON.stringify({id:spec.id,type:spec.type,threshold:spec.threshold,split,method,...tallyFinishStudy(spec,fit,rows,method),scope:'matched_complete_predeadline_races_research_only'}));
  }
 }
}

// Retrospective only: predictions are built from the morning card before joining outcomes.
function cardAudit(focus,forwardOnly=false){
 const cards=new Map(),add=focus.add,states=[];
 const key=r=>[r.day??r.date,r.venue,r.race].join('/');
 focus.add=state=>{
  add(state);
  for(const m of state.records)if(m.date===state.date)frameReport.source.set(key(m),m);
  if(state.date>='20261219')states.push(state);
  if(state.date<'20261206')return;
  for(const m of state.records){
   const k=key(m),a=m.raceCard?.statsByBoat,ts=Date.parse(m.capturedAt);
   if(cards.has(k)||m.date!==state.date||!Array.isArray(a)||a.length!==6||
      new Date(ts+9*3600000).getUTCHours()!==8||!(Date.parse(m.deadlineAt)>ts+120000)){
    cards.set(k,null);continue;
   }
   const rows=a.slice().sort((x,y)=>x.boat-y.boat).map(x=>
    [x.nationwide?.winRate,x.nationwide?.secondPlaceRate,x.nationwide?.thirdPlaceRate,x.averageST]);
   const missing=[0,1,2,3].map(i=>rows.some(r=>{
    const v=r[i];
    return !['string','number'].includes(typeof v)||String(v).trim()===''||
     !(Number(v)>=[.01,0,0,.001][i]&&Number(v)<=[10,100,100,.5][i]);
   }));
   const valid=!missing.slice(0,3).some(Boolean)&&rows.every(r=>+r[1]<=+r[2])&&
    a.map(x=>x.boat).sort().join('')==='123456';
   const strength=valid?rows.map(r=>r.map((v,i)=>missing[i]?null:rows.reduce((n,t)=>
    n+Math.sign(v-t[i])*(i===3?-1:1),0)/5)):null;
   const scores=Array.isArray(m.rankedScores)?m.rankedScores.slice().sort((x,y)=>x.boat-y.boat):[];
   const points=scores.length===6&&scores.every((x,i)=>x.boat===i+1&&Number.isFinite(x.score))?scores.map(x=>x.score):null;
   const st=a.slice().sort((x,y)=>x.boat-y.boat).map((x,i)=>x.boat===i+1&&+x.averageST>0&&+x.averageST<=.5?Math.round(100*x.averageST):null);
   cards.set(k,{strength,missing,points,st});
  }
 };
 return async outcomes=>{
  const {fit}=await import('./axis6-paired-holdout.mjs');
  const {focusOrders}=await import('../axis6-focused-orders.mjs');
  const results=new Map(outcomes.map(r=>[key(r),r]));
  const current=await replayIntegrated(states,results,key);
  const testStates=states.filter(s=>s.date>='20261220');
  if(testStates.length){
   // Run independent shortlist on forward dates before legacy agreement assertion.
   await replayIntegrated(testStates,results,key,true,true,true,true);
   const {auditExpansion}=await import('./axis6-expansion.mjs');
   const isolated={...focus,comparison:focus.comparison.filter(r=>r.day>='20261220').map(r=>({...r}))};
   // Compare the independently screened list including every unsettled race.
   const expected=auditExpansion({main:[],chaos:[],hole:[]},isolated,results,key,focusOrders,cards,current,true,forwardOnly?'forward':'partial20');
   const actual=await replayIntegrated(testStates,results,key,true);
   const tickets=Object.entries(actual).flatMap(([k,list])=>list.map(p=>[k,key(p),(p.forecast?.orders??p.orders).map(String).sort()])).sort();
   const expectedMap=new Map(expected.map(([k,id,t])=>[k+'/'+id,t]));
   const actualMap=new Map(tickets.map(([k,id,t])=>[k+'/'+id,t]));
   for(const id of new Set([...expectedMap.keys(),...actualMap.keys()])){
    const a=actualMap.get(id),e=expectedMap.get(id);
    if(JSON.stringify(a)===JSON.stringify(e))continue;
    const [category,...parts]=id.split('/'),raceId=parts.join('/');
    const p=actual[category]?.find(q=>key(q)===raceId);
    const prior=current[category]?.find(q=>key(q)===raceId);
    const record=testStates.flatMap(s=>s.records).find(q=>key(q)===raceId);
    const research=isolated.comparison.find(q=>key(q)===raceId);
    console.log('AXIS_AGREEMENT_DIFF '+JSON.stringify({id,actual:a,expected:e,rule:p?.rule,reserve:p?.reserve,prior:prior?.forecast?.orders??prior?.orders,appDedicated:p?.rule?focusOrders(p.rule):record?.morningNewResearch?.favorite?.orders,appWide:record?.morningWideDiverse?.orders,appTop20:record?.morningNewResearch?.scenarioOrders?.slice(0,20),researchWide:research?.w?.picks,researchTop20:research?.w?.top20,researchRank:research?.rank,researchStored:research?.w?.verified}));
   }
   assert.deepEqual(tickets,expected);
   console.log('AXIS_ADJACENT_MATCH '+JSON.stringify({races:tickets.length,policy:'agreement2_adjacent_v2'}));
   const integrated=await replayIntegrated(testStates,results,key,true,true);
   const ids=groups=>Object.entries(groups).flatMap(([k,list])=>list.map(p=>k+'/'+key(p))).sort();
   assert.deepEqual(ids(integrated),ids(actual));
   const expanded=await replayIntegrated(testStates,results,key,true,true,true,true);
   if(!forwardOnly){
    const trial=await replayIntegrated(testStates,results,key,true,true,true);
    console.log('AXIS_OPEN_COUNTS '+JSON.stringify({expanded:ids(expanded).length,legacy:ids(trial).length}));
    assert.deepEqual(ids(trial),ids(integrated));
    let changed=0;
    for(const [category,list] of Object.entries(trial))for(const item of list){
     const prev=integrated[category].find(p=>key(p)===key(item));
     const before=prev.forecast?.orders??prev.orders,after=item.forecast?.orders??item.orders;
     assert.deepEqual(after.slice(0,7),before.slice(0,7));
     assert.deepEqual(after.map(t=>t[0]),before.map(t=>t[0]));
     if(category==='chaos')assert.deepEqual(before,after);
     changed+=+(JSON.stringify(before)!==JSON.stringify(after));
    }
    console.log('AXIS_V2_SNAPSHOT_TEST '+JSON.stringify({races:ids(trial).length,changed}));
   }
   console.log('AXIS_CATEGORY40_MATCH '+JSON.stringify({period:forwardOnly?'forward':'partial20',races:ids(integrated).length,tickets:ids(integrated).length*10}));
   // Diagnose ungraded Dec 20 selections without using this second read to change scores.
   if(!forwardOnly){
    const raw=JSON.parse(await kv.get('result-archive:v1:20261220')||'null');
    for(const [k,id] of tickets){
     const [day,venue,race]=id.split('/'),slot=venue+':'+race;
     const y=results.get(id);
     if(day!=='20261220'||(y&&(k==='main'||y.role&&y.g2)))continue;
     const rec=raw?.records?.[slot],exc=raw?.exclusions?.[slot];
     const reason=exc||rec?.excluded||rec?.excludedBoats?.length||rec?.refundStatus==='refund'?'excluded':
      !rec?'no_record':!rec.verified?'unverified':!y?'not_eligible':'missing_role_or_g2';
     console.log('AXIS_DEC20_STATUS '+JSON.stringify({k,id,reason}));
    }
   }
   console.log('AXIS_FUSION_MATCH '+JSON.stringify({period:forwardOnly?'forward':'partial20',races:tickets.length,tickets:tickets.length*10}));
  }
  if(forwardOnly)return;
  const model=fit(outcomes.filter(r=>r.day<'20261206'&&r.tags.includes('23')),3000)
   .models.find(m=>m.name==='rank-adjacentFinish');
  const daily=a=>[...Map.groupBy(a.filter(r=>r.day>='20261206'&&r.day<'20261220'),r=>r.day).values()]
   .flatMap(g=>g.sort((a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race).slice(0,20));
  const main=[...focus.earlier,...focus.favorites],pool=[...focus.historical,...focus.pool];
  const chosen=daily(main.filter(r=>['15','D'].includes(r.kind)));
  const used=new Set(chosen.map(key));
  const hole=pool.filter(r=>r.rule?.method==='single'&&!used.has(key(r)));
  const chaos=pool.filter(r=>r.rule?.method==='combined'&&!used.has(key(r)));
  // Freeze all base selections before supplementing. No use of outcomes in picking.
  const kept=daily(chaos).filter(r=>{
   const st=cards.get(key(r))?.st;
   return r.rule.rank[0]===4&&(!Number.isFinite(st?.[2])||!Number.isFinite(st?.[3])||st[3]-st[2]<2);
  });
  auditMinimum({main:chosen,hole:daily(hole),chaos:kept},focus,results,key,focusOrders);
  const {auditExpansion}=await import('./axis6-expansion.mjs');
  console.log('AXIS_ORDER_SWAPS_SCOPE fixed entrants and ten tickets, tail versus reciprocal-rank removal; early Dec 06-15, late Dec 16-19; partial20 separate');
  console.log('AXIS_HEAD_SWITCH_FIELDS triggered changed targetWon hits gain loss payout');
  console.log('AXIS_HEAD_FLOORS_FIELDS changed hits gained lost gainedVsReverse lostVsReverse payout');
  console.log('AXIS_CHAOS_SPLIT_FIELDS day venue race evaluationOrder finish hit reversalChanges');
  console.log('AXIS_ORDER_DIAG_FIELDS day venue race firstFailedPrefix sameThree top20Position wide10Position dedicatedPosition dedicatedWeight payout');
  const morningGroups={main:chosen,hole:daily(hole),chaos:kept};
  const selection=Object.values(morningGroups).flat();
  if(new Set(selection.map(key)).size!==selection.length)throw Error('Duplicate morning shortlist input');
  console.log('AXIS_RESERVE_FIELDS same-day hole swaps; gap under 5 to gap at least 5; guard retains incumbents passing the signal; paired excludes either side ungraded; counts follow AXIS_SELECTION_FIELDS');
  console.log('AXIS_SELECTION_FIELDS selected graded appHits appPaid trialHits trialPaid; Cut removes without replacement, other plans preserve daily volume; completed historical grades only');
  auditExpansion(morningGroups,focus,results,key,focusOrders,cards,current,false,'research','20261216');
  const triples=[];
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)
   if(a!==b&&b!==c&&c!==a)triples.push([a,b,c]);
  function adjust(base,s,mode){
   if(!s||(mode!=='ability'&&s[0][3]==null))return base;
   const score=t=>{
    const [a,b,c]=t.map(n=>s[n-1]);
    if(mode==='start')return a[3];
    if(mode==='ability')return a[0]+b[1]+c[2];
    return (a[0]+a[3])/2+b[1]+c[2];
   };
   const keep=base.slice(0,8),tail=base.slice(8);
   const rest=triples.filter(t=>!base.some(u=>u.join('')===t.join(''))&&
    base.some(u=>u.filter((b,i)=>b===t[i]).length===2));
   const rank=t=>score(t)+(tail.includes(t) ? .4 : 0);
   return keep.concat([...tail,...rest].sort((a,b)=>rank(b)-rank(a)).slice(0,2));
  }
  // Freeze all ticket weights before 6 Dec. Count boat and score-rank pairs separately.
  function weights(floor){
   const counts=new Map();
   for(const r of outcomes){
    if(r.day>='20261206'||r.yen<floor)continue;
    for(const space of ['boat','rank']){
     const t=space==='boat'?r.actual:r.actual.map(b=>r.rank.indexOf(b)+1);
     for(const k of [t.join(''),t.slice(0,2).join(''),'s'+t.slice(1).join(''),'t'+t[2]]){
      const id=space+k;
      counts.set(id,(counts.get(id)||0)+1);
     }
    }
   }
   return (ticket,rank,space)=>{
    const [a,b,c]=space==='boat'?ticket:ticket.map(n=>rank.indexOf(n)+1);
    const count=k=>1+(counts.get(space+k)||0);
    return Math.log(count(''+a+b)*count('s'+b+c)*count(''+a+b+c)*Math.sqrt(count('t'+c)));
   };
  }
  const learned={2000:weights(2000),3000:weights(3000)};
  function exchange(base,rank,floor,style,limit){
   const pair=t=>10*t[0]+t[1],pairs=a=>new Set(a.map(pair));
   const initial=pairs(base),hole=floor===2000;
   const score=t=>learned[floor](t,rank,style);
   const candidates=triples.filter(t=>!base.some(u=>u.join('')===t.join(''))&&
    (hole?initial.has(pair(t)):!initial.has(pair(t)))).sort((a,b)=>score(b)-score(a));
   const picks=base.slice();
   for(let i=0;i<limit;i++){
    const drop=base.filter(t=>picks.includes(t)&&picks.some(u=>u!==t&&pair(t)===pair(u)))
     .sort((a,b)=>score(a)-score(b))[0];
    if(!drop)break;
    const next=candidates.find(t=>!picks.includes(t)&&(hole||!pairs(picks).has(pair(t))));
    if(!next)break;
    picks[picks.indexOf(drop)]=next;
   }
   assert([...initial].every(p=>pairs(picks).has(p)));
   if(hole)assert.equal(pairs(picks).size,initial.size);
   return picks;
  }
  // Same frozen weights and diversification as focusOrders, constrained before picking.
  const table=()=>Array.from({length:3},()=>Array(6).fill(1));
  const boats=table(),ranks=table();
  for(const r of outcomes)if(r.day<'20261206'&&r.yen>=3000){
   r.actual.forEach((b,i)=>{boats[i][b-1]++;ranks[i][r.rank.indexOf(b)]++;});
  }
  function outsideOrders(rank,base,st34=null){
   const lead=rank[0],middle=rank.slice(1,4);
   const weight=t=>t.reduce((w,b,i)=>{
    const x=boats[i][b-1]*ranks[i][rank.indexOf(b)];
    return w*(i===2?Math.sqrt(x):x);
   },1);
   const sorted=triples.slice().sort((a,b)=>weight(b)-weight(a));
   function take(test){
    const eligible=sorted.filter(test),picks=eligible.slice(0,7);
    for(const i of [0,1,1]){
     const next=eligible.find(t=>!picks.some(u=>u[i]===t[i]));
     if(next)picks.push(next);
    }
    for(const t of eligible)if(picks.length<10&&!picks.includes(t))picks.push(t);
    assert.equal(picks.length,10);
    return picks;
   }
   assert.deepEqual(take(()=>true),base);
   const split=n=>[...sorted.filter(t=>t[0]===1).slice(0,10-n),...sorted.filter(t=>t[0]===lead).slice(0,n)];
   // Positive edge means 4 has the faster average ST. No outcome or venue input.
   const allocations=lead===4?{
    one8:split(2),one7:split(3),one6:split(4),
    edge:split(st34==null?3:st34>=2?4:st34<=-2?2:3),
    gradual:split(st34==null?3:st34>=4?4:st34>=2?3:2)
   }:{};
   return {
    leaderWin:take(t=>t[0]===lead),
    ...allocations,oneLeader:split(5),
    secondOnly:take(t=>t[1]===lead),
    thirdOnly:take(t=>t[2]===lead),
    splitPlace:[...sorted.filter(t=>t[1]===lead).slice(0,5),...sorted.filter(t=>t[2]===lead).slice(0,5)],
    insideWin:take(t=>t[0]<=3),
    insideBest:take(t=>t[0]===rank.find(b=>b<=3)),
    boatOne:take(t=>t[0]===1),
    insidePlace:take(t=>t[0]<=3&&t.includes(lead)),
    noWin:take(t=>t[0]!==lead),
    place:take(t=>t[1]===lead||t[2]===lead),
    omit:take(t=>!t.includes(lead)),
    inner:take(t=>t[0]===lead-1||t[1]===lead-1),
    middle:take(t=>middle.includes(t[0])&&t.filter(b=>middle.includes(b)).length>=2)
   };
  }
  function study(name,list,floor,outer=false){
   const variants=floor?['boat1','boat2','rank1','rank2']:[];
   const selected=daily(list),samples=[],missing=[0,0,0,0];
   let absent=0,complete=0;
   for(const r of selected){
    const card=cards.get(key(r)),s=card?.strength;
    if(!card)absent++;
    else card.missing.forEach((v,i)=>missing[i]+=Number(v));
    if(s&&s[0][3]!=null)complete++;
    const ref=floor?focusOrders(r.rule):r.tickets?.favorite;
    if(!ref)continue;
    const base=outer?model.orders.map(t=>t.map(n=>r.rule.rank[n-1])):ref;
    const rank=r.rule?.rank,lead=rank?.[0],second=rank?.[1];
    const st34=lead===4&&card?.st?.slice(2,4).every(Number.isFinite)?card.st[2]-card.st[3]:null;
    const modes={ref,base};
    if(name==='chaos'&&r.rule.rank[0]>=4)Object.assign(modes,outsideOrders(r.rule.rank,base,st34));
    for(const v of variants)modes[v]=exchange(base,r.rule.rank,floor,v.slice(0,-1),Number(v.at(-1)));
    for(const m of ['start','ability','both'])modes[m]=adjust(base,s,m);
    for(const a of Object.values(modes)){
     assert.equal(a.length,10);assert.equal(new Set(a.map(t=>t.join(''))).size,10);
    }
    // Features use only the morning snapshot. Missing ST is neither fast nor slow.
    const gates=floor?{
     high:r.rule.gap>=(floor===2000?7:9),
     outside:lead>=4,oneTop2:lead===1||second===1,
     adjacent:Math.abs(lead-second)===1,outerTop2:Math.max(lead,second)>=5,
     slow:s?.[lead-1]?.[3]==null?null:s[lead-1][3]<0,
     weakThree:s?s[lead-1][2]<0:null
    }:{};
    const margin=lead===4&&card?.points?card.points[3]-Math.max(...card.points.slice(0,3)):null;
    const startEdge=lead===4&&card?.st?.slice(0,4).every(Number.isFinite)?Math.min(...card.st.slice(0,3))-card.st[3]:null;
    const gap45=lead===4&&card?.points?card.points[3]-card.points[4]:null;
    const y=results.get(key(r));
    if(!y||floor&&r.day>='20261216'&&(!y.role||!y.g2))continue;
    const hit=Object.fromEntries(Object.entries(modes).map(([k,a])=>[k,a.some(t=>t.join('')===y.actual.join(''))]));
    const miss=base.find(t=>t[0]===y.actual[0])?
     (base.find(t=>t[0]===y.actual[0]&&t[1]===y.actual[1])?2:1):0;
    if(name==='chaos'&&lead===4&&(st34==null||st34>-2)){
     const same=base.some(t=>t.every(b=>y.actual.includes(b)));
     console.log('AXIS_FOUR_RACE '+JSON.stringify({id:key(r),rank:rank.join(''),actual:y.actual.join(''),
      positions:y.actual.map(b=>rank.indexOf(b)+1).join(''),st34,yen:y.yen,
      miss:hit.base?0:miss+1,swapped:!hit.base&&same,tickets:base.map(t=>t.join(''))}));
    }
    samples.push({day:r.day,venue:r.venue,hit,miss,yen:y.yen,gates,
     st34,gap45,order:y.actual.join(''),lead,margin,startEdge,winner:y.actual[0],position:y.actual.indexOf(lead),out:!y.actual.includes(lead),bothOut:!y.actual.includes(lead)&&!y.actual.includes(second)});
   }
   function stats(a,m){
    const hits=a.filter(x=>x.hit[m]),pay=hits.reduce((n,x)=>n+x.yen,0);
    return [a.length,hits.length,pay,Math.max(0,...hits.map(x=>x.yen)),hits.filter(x=>x.yen>=floor).length,
     hits.filter(x=>!x.hit.base).length,a.filter(x=>x.hit.base&&!x.hit[m]).length,
     hits.reduce((n,x)=>n+Math.min(10000,x.yen),0)];
   }
   // Filter already selected races without replacing skipped races.
   if(['hole','outer','chaos'].includes(name)&&samples.length){
    const sets=[samples.filter(x=>x.day<'20261211'),samples.filter(x=>x.day>='20261211'&&x.day<'20261216'),
     samples.filter(x=>x.day>='20261216')];
    if(name==='chaos'){
     const methods=['base','noWin','place','omit','inner','middle'];
     const summary=a=>({
      finish:[0,1,2,-1].map(i=>a.filter(x=>x.position===i).length),
      targets:a.filter(x=>x.yen>=floor).length,
      scores:Object.fromEntries(methods.map(m=>[m,stats(a,m)]))
     });
     const selected=samples.filter(x=>x.gates.outside);
     for(const b of [4,5,6]){
      const rows=selected.filter(x=>x.lead===b);
      const modes=b===4?['base']:b===5?['base','place','secondOnly','thirdOnly','splitPlace']:
       ['base','insideWin','insideBest','boatOne','insidePlace'];
      const slices={all:rows};
      if(b===4){
       for(const [feature,cut] of [['margin',5],['startEdge',0]]){
        const valid=rows.filter(x=>Number.isFinite(x[feature]));
        slices[feature+'Below']=valid.filter(x=>x[feature]<cut);
        slices[feature+'AtLeast']=valid.filter(x=>x[feature]>=cut);
        slices[feature+'Unknown']=rows.filter(x=>!Number.isFinite(x[feature]));
       }
      }
      const describe=a=>Object.fromEntries(modes.map(m=>[m,stats(a,m)]));
      const result=Object.fromEntries(Object.entries(slices).map(([k,a])=>[k,{
       scores:describe(a),blocks:sets.map(g=>describe(a.filter(x=>g.includes(x)))),
       wins:[1,2,3,4,5,6].map(n=>a.filter(x=>x.winner===n).length),
       days:[...Map.groupBy(a,x=>x.day)].map(([day,d])=>[day,d.length, ...modes.map(m=>stats(d,m)[2])])
      }]));
      if(b===4){
       // Finish order alone cannot establish that a losing boat attacked.
       // All margins use pre-race points. ST differences are in hundredths.
       const keys=['base','boatOne','leaderWin','oneLeader','one8','one7','one6','edge','gradual'];
       const data=rows.map(x=>[x.day,x.venue,x.margin,x.startEdge,x.st34,x.gap45,
        x.order,x.yen,...keys.map(k=>Number(x.hit[k]))]);
       const groups={
        kept:x=>x.st34==null||x.st34>-2,
        all:()=>true,closeFast:x=>x.margin!=null&&x.margin<5&&x.startEdge!=null&&x.startEdge>=0,
        ahead3:x=>x.st34!=null&&x.st34>=2,near3:x=>x.st34!=null&&Math.abs(x.st34)<2,
        behind3:x=>x.st34!=null&&x.st34<=-2,
        close5:x=>x.gap45!=null&&x.gap45<5,clear5:x=>x.gap45!=null&&x.gap45>=5
       };
       const summary=Object.fromEntries(Object.entries(groups).map(([k,test])=>{
        const a=rows.filter(test);
        return [k,{wins:[1,2,3,4,5,6].map(n=>a.filter(x=>x.winner===n).length),
         scores:Object.fromEntries(keys.map(m=>[m,stats(a,m)]))}];
       }));
       console.log('AXIS_FOUR_DETAIL '+JSON.stringify({keys,data,summary}));
      }
      console.log('AXIS_LEAD_SPLIT '+JSON.stringify({b,modes,result}));
     }
     const blocks=sets.map(a=>summary(a.filter(x=>x.gates.outside)));
     const grade=m=>Math.min(...blocks.slice(0,2).map(b=>b.scores[m][7]/Math.max(1,b.scores[m][0])));
     const choice=methods.reduce((a,b)=>grade(b)>grade(a)?b:a,'base');
     console.log('AXIS_OUTSIDE_LEAD '+JSON.stringify({choice,blocks,all:summary(selected),
      byBoat:[4,5,6].map(b=>summary(selected.filter(x=>x.lead===b)))}));
    }
    const filters={all:()=>true};
    for(const k of Object.keys(samples[0].gates)){
     filters[k]=x=>x.gates[k]===true;
     filters['not_'+k]=x=>x.gates[k]===false;
    }
    const summarize=a=>({base:stats(a,'base'),swap:floor===2000?stats(a,'boat2'):undefined,
     out:a.filter(x=>x.out).length,bothOut:a.filter(x=>x.bothOut).length,
     targets:a.filter(x=>x.yen>=floor).length});
    const grid=Object.fromEntries(Object.entries(filters).map(([k,f])=>[k,sets.map(a=>summarize(a.filter(f)))]));
    // For hole compare capped gain per original race. For chaos score capped yield on survivors.
    function grade(k){
     return Math.min(...[0,1].map(i=>{
      const {base,swap}=grid[k][i];
      if(base[0]<10)return -Infinity;
      return swap?(swap[7]-base[7])/sets[i].length:base[7]/base[0];
     }));
    }
    let gate=floor===2000?'none':'all';
    for(const k of Object.keys(filters))if(grade(k)>(gate==='none'?0:grade(gate)))gate=k;
    const use=filters[gate]||(()=>false);
    const routed=sets.map(a=>{
     if(floor!==2000)return stats(a.filter(use),'base');
     for(const x of a)x.hit.switch=use(x)?x.hit.boat2:x.hit.base;
     return stats(a,'switch');
    });
    console.log('AXIS_GATE '+JSON.stringify({name,gate,routed,grid}));
   }
   // Venue switch uses only prior blocks, with fallback to the base on small samples.
   for(const x of samples){
    const cutoff=x.day<'20261211'?'20261206':x.day<'20261216'?'20261211':'20261216';
    const prior=samples.filter(t=>t.venue===x.venue&&t.day<cutoff);
    const value=m=>prior.reduce((n,t)=>n+(t.hit[m]?(floor?Math.min(10000,t.yen):1):0),0);
    x.hit.venue=prior.length>=5&&value('both')>value('base')?x.hit.both:x.hit.base;
   }
   // Each tuple: settled, hits, gross yen, peak, target hits, gains, losses, gross capped at 10k per hit.
   const blocks=[['06','10'],['11','15'],['16','19']].map(([l,h])=>{
    const a=samples.filter(x=>x.day>='202612'+l&&x.day<='202612'+h);
    return {scores:Object.fromEntries(['ref','base','start','ability','both','venue',...variants].map(m=>[m,stats(a,m)])),
     targets:a.filter(x=>x.yen>=floor).length,miss:[0,1,2].map(i=>a.filter(x=>!x.hit.base&&x.miss===i).length)};
   });
   // Decide using the weaker of the two early capped returns, ties stay with base.
   const worst=m=>Math.min(...blocks.slice(0,2).map(b=>b.scores[m][7]/Math.max(1,b.scores[m][0])));
   const choice=variants.reduce((a,b)=>worst(b)>worst(a)?b:a,'base');
   console.log('AXIS_CARD '+JSON.stringify({name,n:selected.length,complete,missing,absent,choice,blocks}));
  }
  study('15D',chosen,0);
  study('strict',main.filter(r=>['15','25'].includes(r.kind)),0);
  study('hole',hole,2000);
  study('holeLow',hole.filter(r=>r.rule.gap<7),2000);
  study('chaos',chaos,3000);
  study('outer',chaos.filter(r=>r.rule.rank.slice(0,2).some(b=>b>=5)),3000,true);
 };
}

// Replay the integrated Worker in isolation. Move only the activation date,
// keep archived race identities, 09:00 JST cutoffs and original saved orders.
async function replayIntegrated(states,results,key,fused=false,policy=false,previewTail=false,open=false){
 const {readFileSync,writeFileSync,unlinkSync}=await import('node:fs');
 const file=new URL('../.axis-integrated-'+Number(fused)+'-'+Number(policy)+'-'+Number(previewTail)+'-'+Number(open)+'-'+process.pid+'.mjs',import.meta.url);
 const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8')
  .replace("const axisRepairStart='20261224';","const axisRepairStart='99999999';")
  .replace("const axisRerankStart='20261225';","const axisRerankStart='99999999';")
  .replace("const axisOpenStart='20261222';",open?"const axisOpenStart='20261220';":"const axisOpenStart='99999999';")
  .replace("const axisAdjacentStart='20261221';","const axisAdjacentStart='20261220';")
  .replace("const axisTailStart='20261222';",previewTail?"const axisTailStart='20261220';":"const axisTailStart='20261222';")
  .replace("const axisTicketStart='20261221';",policy?"const axisTicketStart='20261220';":"const axisTicketStart='99999999';")
  .replace("const axisFusionStart='20261221';",fused?"const axisFusionStart='20261220';":"const axisFusionStart='99999999';")
  .replace('import {focusStart,',"const focusStart='20261219'; import {");
 writeFileSync(file,src+'\nexport {freezeAxisPairBatch,freezeAxisG2PayoutTrial,axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisIndividualRaceFit,axisWideDiverseFrozen,axisPairBatchOverlay,axisNewResearchAssignments};',{flag:'wx'});
 try{
  const w=await import(file);
  const current={main:[],hole:[],chaos:[]};
  for(const state of states){
   const {date,records}=state,at=Date.parse('2026-12-'+date.slice(6)+'T09:00:00+09:00');
   const mem=new Map([['morning:'+date,JSON.stringify(state)]]);
   const env={AXIS_PAYOUT_SCREEN_DISABLED:'1',MORNING_KV:{get:k=>mem.get(k),put:(k,v)=>mem.set(k,v)}};
   const pair=await w.freezeAxisPairBatch(env,date,()=>at);
   if(!pair){console.log('AXIS_INTEGRATED unavailable '+date);continue;}
   assert.deepEqual(w.axisPairBatchRead(JSON.parse(mem.get('axis-pair-batch:v1:'+date)),records,date,at),pair);
   const status=await w.freezeAxisG2PayoutTrial(env,date,()=>at,pair);
   const raw=mem.get('g2-payout-trial:v1:'+date);
   assert(raw,status);
   const morning=w.axisG2MorningRows(records,date,null,at).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
   const saved=w.axisFocusRead(JSON.parse(raw),date,morning,pair,records,at);
   assert(saved);
   if(!policy){
    assert.equal(pair.ticketPolicy,undefined);
    assert.equal(saved.ticketPolicy,undefined);
   }
   if(policy){
    assert.equal(pair.ticketPolicy,previewTail||date>='20261222'?'axis6_tail_v2':'axis6_category40_v1');
    assert.equal(saved.ticketPolicy,pair.ticketPolicy);
    assert.equal(w.axisFocusRead({...saved,ticketPolicy:'unknown'},date,morning,pair,records,at),null);
    for(const item of pair.rows){
     const altered=structuredClone(pair);
     const row=altered.rows.find(t=>t.venue===item.venue&&t.race===item.race);
     row.orders[1]=row.orders[0];
     assert.equal(w.axisPairBatchRead(altered,records,date,at),null);
    }
    const again=await w.freezeAxisPairBatch(env,date,()=>at);
    assert.deepEqual(again,pair);
   }
   if(fused){
    assert.equal(saved.shortlist,open?'agreement2_open_v3':'agreement2_adjacent_v2');
    if(!open)assert(w.axisFocusRead({...saved,shortlist:'agreement2_v1'},date,morning,pair,records,at));
    assert.equal(w.axisFocusRead({...saved,shortlist:'unknown'},date,morning,pair,records,at),null);
    const overlay=w.axisPairBatchOverlay(pair,records,null,[],at);
    assert.deepEqual(overlay.map(x=>x.morning.orders),pair.rows.map(x=>x.orders));
    const view=w.axisNewResearchAssignments(date,records,null,{g2PayoutTrialStatus:'verified',g2PayoutTrial:saved},at);
    for(const k of ['single','combined']){
     assert.deepEqual(view[k].map(x=>x.morning.orders),saved.groups[k].map(x=>x.forecast.orders));
    }
    assert.equal(await w.freezeAxisG2PayoutTrial(env,date,()=>at,pair),'exists');
    assert.equal(mem.get('g2-payout-trial:v1:'+date),raw);
   }
   // Independent ST/local shortlist: all archived morning cards, including unselected races.
   if(fused&&policy&&previewTail&&open){
    const selected=new Map(Object.entries({main:pair.rows,...saved.groups}).flatMap(([method,list])=>list.map(p=>[key({...p,date}),method])));
    for(const r of records){
     const id=key(r),rank=r.morningNewResearch?.scenarioOrders,boats=r.raceCard?.statsByBoat;
     const ts=Date.parse(r.capturedAt);
     if(r.date!==date||new Date(ts+9*3600000).getUTCHours()!==8||!(Date.parse(r.deadlineAt)>ts+120000)||!Array.isArray(rank)||!Array.isArray(boats)||boats.length!==6)continue;
     const b=[1,2,3,4,5,6].map(i=>boats.find(x=>x.boat===i));
     if(!b.every(x=>typeof x?.averageST==='number'&&x.averageST>0&&x.averageST<=.5))continue;
     const removed=[];
     for(let i=1;i<6;i++){
      const a=b[i-1],z=b[i],u=a.local?.winRate,v=z.local?.winRate;
      if(Math.abs(a.averageST-z.averageST)<=.02+1e-9&&typeof u==='number'&&typeof v==='number'&&u>0&&v>0&&u-v>=.5-1e-9)removed.push(i+1);
     }
     if(!removed.length)continue;
     const pool=[],seen=new Set();
     for(const t of rank.slice(0,20)){
      if(!Array.isArray(t)||t.length!==3||!t.every(x=>Number.isInteger(+x)&&+x>=1&&+x<=6)||new Set(t.map(Number)).size!==3||seen.has(String(t)))continue;
      seen.add(String(t));pool.push(t);
     }
     const base=pool.slice(0,10),next=pool.filter(t=>!removed.includes(+t[0])).slice(0,10);
     const y=results.get(id),valid=base.length===10&&next.length===10;
     const baseHit=!!y&&base.some(t=>String(t)===String(y.actual)),hit=!!y&&valid&&next.some(t=>String(t)===String(y.actual));
     console.log('AXIS_ST_SHORTLIST '+JSON.stringify({id,date,venue:r.venue,race:r.race,existing:selected.get(id)??'unselected',removed,valid,settled:!!y,baseHit,hit,basePaid:baseHit?y.yen:0,paid:hit?y.yen:0}));
     if(removed.length===1&&[3,5,6].includes(removed[0])){
      const outer=b[removed[0]-1],inner=b[removed[0]-2];
      const diff=(u,v)=>typeof u==='number'&&typeof v==='number'&&u>0&&v>0?u-v:null;
      const national=diff(inner.nationwide?.winRate,outer.nationwide?.winRate),motor=diff(inner.motor?.secondPlaceRate,outer.motor?.secondPlaceRate);
      const scores=Array.isArray(r.rankedScores)?r.rankedScores.slice().sort((a,b)=>b.score-a.score):[];
      console.log('AXIS_ST_ABILITY '+JSON.stringify({id,date,venue:r.venue,existing:selected.get(id)??'unselected',removed,national,motor,outerRank:scores.findIndex(x=>x.boat===outer.boat)+1,innerRank:scores.findIndex(x=>x.boat===inner.boat)+1,valid,settled:!!y,baseHit,hit,basePaid:baseHit?y.yen:0,paid:hit?y.yen:0}));
     }
    }
   }
   const seen=new Set(),summary={date,fused,open};
   for(const [method,list] of Object.entries({main:pair.rows,...saved.groups})){
    assert(list.length<=(open?288:20));
    let n=0,hits=0,paid=0;
    const paired={n:0,saved:0,hits:[0,0,0],yen:[0,0,0]};
    for(const p of list){
     if(date>="20261220")current[({main:"main",single:"hole",combined:"chaos"})[method]].push({...p,day:date});
     const id=key({...p,date}),r=records.find(x=>key(x)===id);
     assert(!seen.has(id));seen.add(id);
     const fit=w.axisIndividualRaceFit(r);
     if(!p.reserve&&!p.rule?.reserve)assert.equal(fit?.main?'main':fit?.hole?.method,method);
     const orders=method==='main'?p.orders:p.forecast.orders;
     if(policy&&!previewTail)frameReport.current.set(id,{category:method,tickets:orders.map(t=>t.join(''))});
     if(policy){
      const phase={...r.morningNewResearch,saved:true};
      const individual=w.axisIndividualRaceFit(r,phase);
      const type=individual?.main?'main':individual?.hole?.method;
      // Daily reserve priority can differ from a single race's fit.
      if(type===method&&(individual?.main?.reserve??individual?.hole?.reserve)===(p.reserve??p.rule?.reserve)){
       assert.deepEqual(individual.recommendation?.orders,orders);
      }
     }
     assert.equal(orders.length,10);assert.equal(new Set(orders.map(String)).size,10);
     const y=results.get(id);if(!y)continue;
     if(policy){
      if(method==='combined'){
       const v=localThirdComparison(r,p,y.actual);
       assert(v);
       if(date==='20261220')assert.equal(v.hit,orders.some(t=>String(t)===String(y.actual)));
      }
      const diagnosis=missedPlace(orders,y.actual,r.morningNewResearch?.scenarioOrders);
      assert.equal(!diagnosis,orders.some(t=>String(t)===String(y.actual)));
      if(diagnosis)console.log('AXIS_REPLAY_MISS '+JSON.stringify({id,method,...diagnosis}));
     }
     n++;
     if(orders.some(t=>String(t)===String(y.actual))){hits++;paid+=y.yen;}
     const rank=r.morningNewResearch?.scenarioOrders;
     // Paired read-only comparison; preserve existing ticket order, refill from frozen ranking.
     const boats=r.raceCard?.statsByBoat;
     if(Array.isArray(rank)&&Array.isArray(boats)&&boats.length===6){
      const b=[1,2,3,4,5,6].map(i=>boats.find(x=>x.boat===i));
      if(b.every(x=>typeof x?.averageST==='number'&&x.averageST>0&&x.averageST<=.5)){
       for(const cut of [0,1,2])for(const ability of ['national','local','national_motor'])for(const gap of (ability==='local'?[.2,.3,.5,.7,1]:[.5])){
        const removed=[];
        const stronger=(a,z,g)=>typeof a==='number'&&typeof z==='number'&&a>0&&z>0&&a-z>=g-1e-9;
        for(let i=1;i<6;i++){
         const a=b[i-1],z=b[i];
         if(Math.abs(a.averageST-z.averageST)>cut/100+1e-9)continue;
         const nat=stronger(a.nationwide?.winRate,z.nationwide?.winRate,.5);
         const loc=stronger(a.local?.winRate,z.local?.winRate,gap);
         const mot=stronger(a.motor?.secondPlaceRate,z.motor?.secondPlaceRate,5);
         if(ability==='national'&&nat||ability==='local'&&loc||ability==='national_motor'&&nat&&mot)removed.push(i+1);
        }
        if(!removed.length)continue;
        const next=[],seenTickets=new Set();
        for(const t of [...orders,...rank.slice(0,20)]){
         if(!Array.isArray(t)||t.length!==3||!t.every(x=>Number.isInteger(+x)&&+x>=1&&+x<=6)||new Set(t.map(Number)).size!==3||removed.includes(+t[0])||seenTickets.has(String(t)))continue;
         seenTickets.add(String(t));next.push(t);if(next.length===10)break;
        }
        const valid=next.length===10,baseHit=orders.some(t=>String(t)===String(y.actual)),hit=valid&&next.some(t=>String(t)===String(y.actual));
        console.log('AXIS_ST_TEN '+JSON.stringify({id,date,venue:p.venue,race:p.race,method,fused,policy,previewTail,open,cut,ability,gap,removed,valid,baseHit,hit,basePaid:baseHit?y.yen:0,paid:hit?y.yen:0}));
       }
      }
     }
     const wide=w.axisWideDiverseFrozen(rank,r.raceCard?.statsByBoat,date);
     if(!wide)continue;
     const old=r.morningWideDiverse;
     paired.n++;
     if(old?.date===date&&old.venue===p.venue&&old.race===p.race&&old.capturedAt===r.capturedAt&&
        old.trainingDate==='20261218'&&old.version==='axis6-wide-diverse-pair-v1'&&
        JSON.stringify(old.orders)===JSON.stringify(wide))paired.saved++;
     // Current category / common direct ten / common twenty reduced to ten.
     [orders,rank.slice(0,10),wide].forEach((a,i)=>{
      if(a.some(t=>String(t)===String(y.actual))){paired.hits[i]++;paired.yen[i]+=y.yen;}
     });
    }
    summary[method]={selected:list.length,n,hits,paid,paired};
   }
   console.log('AXIS_INTEGRATED '+JSON.stringify(summary));
  }
  return current;
 }finally{unlinkSync(file);}
}

function auditMinimum(base,focus,results,key,orders){
 const time=(a,b)=>a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
 const added={main:[],hole:[],chaos:[]},days=[];
 const bands=focus.screen.flatMap(r=>{
  if(r.scores?.length!==6||!r.scores.every(x=>Number.isFinite(x.score)&&x.score>=0))return [];
  const sorted=r.scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
  const rank=sorted.map(x=>x.boat),sum=sorted.reduce((n,x)=>n+x.score,0);
  if(sum<=0||rank.slice().sort().join('')!=='123456')return [];
  const pts=n=>sorted.find(x=>x.boat===n).score;
  return [{...r,rank,hole:Math.abs(pts(3)-pts(4))*100/sum,chaos:Math.abs(pts(2)-pts(3))*100/sum}];
 });
 for(let i=6;i<=19;i++){
  const day='202612'+String(i).padStart(2,'0'),today=r=>r.day===day;
  const occupied=new Set(Object.values(base).flat().filter(today).map(key)),counts=[];
  for(const k of ['main','chaos','hole']){
   const n=base[k].filter(today).length;
   const candidates=k==='main'?focus.reserves.filter(today).sort((a,b)=>b.priority-a.priority||time(a,b)):
    bands.filter(today).sort((a,b)=>Math.abs(a[k]-(k==='hole'?7:9))-Math.abs(b[k]-(k==='hole'?7:9))||time(a,b));
   let count=n;
   for(const r of candidates){
    if(count>=10)break;
    if(occupied.has(key(r)))continue;
    const picks=k==='main'?r.picks():orders({method:k==='hole'?'single':'combined',rank:r.rank});
    if(!picks)continue;
    assert.equal(picks.length,10);assert.equal(new Set(picks.map(String)).size,10);
    added[k].push({...r,picks});occupied.add(key(r));count++;
   }
   counts.push([n,count]);
  }
  days.push([i,...counts]);
 }
 function grade(k,list){
  let n=0,h=0,yen=0;
  for(const r of list){
   const y=results.get(key(r));
   if(!y||k!=='main'&&r.day>='20261216'&&(!y.role||!y.g2))continue;
   const picks=r.picks??(k==='main'?r.tickets?.favorite:orders(r.rule));
   if(!picks)continue;
   n++;
   if(picks.some(t=>String(t)===String(y.actual))){h++;yen+=y.yen;}
  }
  return [list.length,n,h,yen];
 }
 const report={days};
 for(const k of Object.keys(base)){
  report[k]=[base[k],added[k],[...base[k],...added[k]]].map(a=>[grade(k,a),grade(k,a.filter(r=>r.day>='20261216'))]);
 }
 console.log('AXIS_MINIMUM '+JSON.stringify(report));
}

// Same boats and winner. Reverse only unpaired tickets with a positive
// smoothed margin. Missing histories never displace a morning ticket.
function frameSwap(base,h,limit){
 if(!h)return base;
 const options=[];
 for(const t of base){
  const [a,b,c]=t,rev=a+c+b;
  if(base.includes(rev))continue;
  const delta=i=>(h[i-1].counts[1]-h[i-1].counts[2])/(h[i-1].runs+10);
  const edge=delta(c)-delta(b);
  if(edge>1e-9)options.push({t,rev,edge});
 }
 const change=new Map(options.sort((x,y)=>y.edge-x.edge).slice(0,limit).map(x=>[x.t,x.rev]));
 const out=base.map(t=>change.get(t)??t);
 assert.equal(new Set(out).size,10);
 assert(out.every((t,i)=>t[0]===base[i][0]&&[...t].sort().join('')===[...base[i]].sort().join('')));
 return out;
}
async function frameReport(kv,archive,replay){
 const id=x=>[x.day,x.venue,x.race].join('/'), source=frameReport.source;
 const data=archive.map(x=>({...x,m:source.get(id(x))}));
 for(const x of data){
  const m=x.m;
  if(!m||m.capturedAt!==x.preRace.capturedAt||!(Date.parse(m.capturedAt)<Date.parse(m.deadlineAt)))continue;
  x.h=frameReport.worker.frozenMorningRecent(m)?.rows.slice().sort((a,b)=>a.boat-b.boat);
  if(x.h)x.origin='morning';
 }
 // Index only this evidence prefix. No external collection or updates.
 const pending=new Map(data.filter(x=>!x.h&&x.m).map(x=>['recent50-evidence:v1:'+x.day+':'+x.venue+':'+x.race,x]));
 let cursor='',keys=[];
 if(pending.size)do{
  const u=new URL(root.replace(/values\/$/,'keys'));u.searchParams.set('prefix','recent50-evidence:v1:');if(cursor)u.searchParams.set('cursor',cursor);
  const response=await fetch(u,{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok){console.log('AXIS_FRAME_INDEX unavailable '+response.status);break;}
  const page=await response.json();assert(page.success);
  keys.push(...page.result.map(o=>o.name).filter(k=>pending.has(k)));
  cursor=page.result_info?.cursor||'';
 }while(cursor);
 for(let i=0;i<keys.length;i+=5)await Promise.all(keys.slice(i,i+5).map(async k=>{
  const x=pending.get(k),m=x.m,e=JSON.parse(await kv.get(k)||'null');
  if(!e||e.date!==x.day||e.venue!==x.venue||e.race!==x.race||e.morningCapturedAt!==m.capturedAt||m.capturedAt!==x.preRace.capturedAt||m.raceCard?.racers?.length!==6||
    !(Date.parse(e.deadlineAt)===Date.parse(m.deadlineAt)&&Date.parse(m.capturedAt)<=Date.parse(e.capturedAt)&&Date.parse(e.capturedAt)<Date.parse(m.deadlineAt)))return;
  const h=frameReport.worker.yellowRecentRows(e.rows,m).sort((a,b)=>a.boat-b.boat);
  if(h.length===6){x.h=h;x.origin='late';}
 }));
 const lookup=new Map(replay.map(r=>[id(r),r.oneFirst.refined.ref]));
 for(const x of data){
  const chosen=frameReport.current.get(id(x));
  x.lists={role:x.role?.map(t=>t.join('')),six:lookup.get(id(x))};
  if(chosen)x.lists[chosen.category]=chosen.tickets;
 }
 const policyLearned=new Map();
 for(const [period,part] of [...Map.groupBy(data,x=>x.day<'20261221'?'history':'forward')].sort(([a],[b])=>a==='history'?-1:b==='history'?1:0)){
  const covered=part.filter(x=>x.h),groups={};
  for(const [origin,rows] of Map.groupBy(covered,x=>x.origin)){
   const s=groups[origin]={n:rows.length,correct:0,tie:0,wrong:0};
   for(const x of rows){
    const diff=b=>(x.h[b-1].counts[1]-x.h[b-1].counts[2])/(x.h[b-1].runs+10);
    const edge=diff(x.actual[1])-diff(x.actual[2]);
    s[Math.abs(edge)<1e-9?'tie':edge>0?'correct':'wrong']++;
   }
  }
  frameDiagnostics(covered,period);
  compareFrameHeads(covered,period);
  abilityReplay(part,period);
  gradeSlots(covered,period);
  await courseChecks(kv,part,period);
  fusionReport(part,period);
  chaosReport(part,period);
  comparePolicies(part,period,policyLearned);
  const report={};
  for(const k of ['role','six','main','single','combined']){
   const list=part.filter(x=>x.lists[k]);
   const matched=list.filter(x=>x.h);
   report[k]={total:list.length,matched:matched.length};
   for(const n of [0,1,2,10]){
    let changed=0,gain=0,loss=0,hits=0,paid=0;
    for(const x of matched){
     const base=x.lists[k],out=frameSwap(base,x.h,n),actual=x.actual.join('');
     if(out.some((t,i)=>t!==base[i]))changed++;
     const before=base.includes(actual),after=out.includes(actual);
     if(after){hits++;paid+=x.yen;if(!before)gain++;}
     else if(before)loss++;
    }
    report[k][n]={changed,gain,loss,hits,paid};
   }
  }
  console.log('AXIS_FRAME_RESULTS '+JSON.stringify({period,n:part.length,covered:covered.length,groups,report,status:Object.fromEntries([...Map.groupBy(part,x=>x.m?.morningRecent?.status??'none')].map(([k,v])=>[k,v.length]))}));
 }
}

function frameDiagnostics(covered,period){
 const days={},lost=[],ranked={};
 for(const x of covered){
  const b=x.lists.role;
  const win=String(x.rank[0]),actual=x.actual.join('');
  const top=ranked[x.day]??={n:0,won:0,cum:0,exact:0,gain:0,loss:0,cumY:0,exactY:0};
  top.n++;if(actual[0]===win)top.won++;
  const [cum,exact]=framePool(x.h,win).map(t=>t.includes(actual));
  if(cum){top.cum++;top.cumY+=x.yen;if(!exact)top.loss++;}
  if(exact){top.exact++;top.exactY+=x.yen;if(!cum)top.gain++;}
  if(!b)continue;
  const s=days[x.day]??={n:0,hit:0,both:0,reverseOnly:0,wrongWinner:0,other:0,swapHit:0,fixedHit:0,fixedPaid:0,byCount:0,countPaid:0};
  s.n++;
  const [a,c,d]=x.actual.map(String),t=a+c+d,rev=a+d+c;
  const swapped=frameSwap(b,x.h,1);
  if(b.includes(t)){s.hit++;if(b.includes(rev))s.both++;}
  else if(b.includes(rev))s.reverseOnly++;
  else if(!b.some(u=>u[0]===a))s.wrongWinner++;
  else s.other++;
  if(swapped.includes(t))s.swapHit++;
  if(b.includes(t)&&!swapped.includes(t))lost.push([x.day,x.venue,x.race,t,rev,x.yen,[c,d].map(i=>[x.h[i-1].runs,...x.h[i-1].counts.slice(1,3)])]);
  // Preserve the most frequent morning winner (first occurrence breaks ties).
  const freq=h=>b.filter(u=>u[0]===h).length;
  const head=b.map(u=>u[0]).sort((a,b)=>freq(b)-freq(a))[0];
  const [standard,exactOrders]=framePool(x.h,head);
  if(standard.includes(t)){s.fixedHit++;s.fixedPaid+=x.yen;}
  if(exactOrders.includes(t)){s.byCount++;s.countPaid+=x.yen;}
 }
 console.log('AXIS_FRAME_RANK '+JSON.stringify({period,ranked}));
 console.log('AXIS_FRAME_DETAIL '+JSON.stringify({period,days,lost}));
}
function framePool(h,head){
  const pool=[];
  for(const i of '123456')for(const j of '123456')if(i!==j&&i!==head&&j!==head)pool.push(head+i+j);
  assert.equal(pool.length,20);
  const rate=(i,k)=>(h[i-1].counts[k]+1)/(h[i-1].runs+6);
  return [false,true].map(separate=>{
   const score=u=>separate?rate(u[1],1)*rate(u[2],2):(rate(u[1],0)+rate(u[1],1))*(rate(u[2],0)+rate(u[2],1)+rate(u[2],2));
   return pool.slice().sort((u,v)=>score(v)-score(u)||u.localeCompare(v)).slice(0,10);
  });
}

function retainHeads(base,h){
 assert.equal(base.length,10);
 assert.equal(new Set(base).size,10);
 if(!h)return [base,base];
 const pools=new Map();
 for(const t of base)if(!pools.has(t[0]))pools.set(t[0],framePool(h,t[0]));
 return [0,1].map(k=>{
  const next={};
  const out=base.map(t=>{
   const a=t[0],i=next[a]??0;
   next[a]=i+1;
   return pools.get(a)[k][i];
  });
  assert.equal(new Set(out).size,10);
  assert(out.every((t,i)=>t[0]===base[i][0]&&/^[1-6]{3}$/.test(t)&&new Set(t).size===3));
  return out;
 });
}
function compareFrameHeads(rows,period){
 const stats={};
 for(const x of rows){
  const p=frameReport.worker.axisNewResearchForecastCore(x.m,x.day,null,null,false,null,true);
  const lists={...x.lists,replay:p?.orders?.map(t=>t.join('')),favorite:p?.favorite?.orders?.map(t=>t.join(''))};
  x.recalc=lists.replay;
  for(const [name,base] of Object.entries(lists)){
   if(!base)continue;
   const plans=[base,...retainHeads(base,x.h)];
   const result=x.actual.join('');
   for(const label of [name,name+(x.day<'20261206'?'Early':'Recent')]){
    const s=stats[label]??={n:0,head:0,multi:0,hits:[0,0,0],paid:[0,0,0],gain:[0,0,0],loss:[0,0,0],changed:[0,0,0]};
    s.n++;s.head+=+base.some(t=>t[0]===result[0]);s.multi+=+(new Set(base.map(t=>t[0])).size>1);
    plans.forEach((p,i)=>{
     const hit=p.includes(result),was=base.includes(result);
     if(hit){s.hits[i]++;s.paid[i]+=x.yen;}
     s.gain[i]+=+(hit&&!was);s.loss[i]+=+(!hit&&was);
     s.changed[i]+=+p.some(t=>!base.includes(t));
    });
   }
  }
 }
 for(const s of Object.values(stats))for(let i=0;i<3;i++)assert.equal(s.hits[i],s.hits[0]+s.gain[i]-s.loss[i]);
 console.log('AXIS_HEAD_FRAME '+JSON.stringify({period,order:['reference','cumulative','exact'],stats}));
}

// Pre-race only. Preserve all head slots and, for each one-place test,
// the other finishing position. Consensus protects common tickets.
function slotVariants(b,h){
 const out={base:b};
 const pct=(i,k)=>(h[i-1].counts[k]+1)/(h[i-1].runs+6);
 for(const j of [1,2])for(const exact of [false,true]){
  const used=new Set();
  const val=i=>exact?pct(i,j):Array.from({length:j+1},(_,k)=>pct(i,k)).reduce((a,c)=>a+c);
  out[(j===1?'second':'third')+(exact?'Exact':'Cum')]=b.map(t=>{
   const u=Array.from('123456',i=>t.slice(0,j)+i+t.slice(j+1)).filter(t=>new Set(t).size===3&&!used.has(t))
    .sort((a,c)=>val(c[j])-val(a[j])||Number(b.includes(c))-Number(b.includes(a))||a.localeCompare(c))[0];
   assert(u);used.add(u);return u;
  });
 }
 const [cum,exact]=retainHeads(b,h);
 for(const [tag,alt] of [['Cum',cum],['Exact',exact]]){
  for(const n of [2,3]){
   const t=b.slice();
   for(let i=10-n;i<10;i++){
    if(alt.includes(t[i]))continue;
    const u=alt.find(u=>u[0]===t[i][0]&&!t.includes(u));
    if(u)t[i]=u;
   }
   out['tail'+tag+n]=t;
  }
 }
 const common=b.filter(t=>cum.includes(t)||exact.includes(t));
 const consensus=b.slice();
 for(let i=9;i>=0;i--){
  if(common.includes(b[i]))continue;
  const pick=cum.find(t=>t[0]===b[i][0]&&exact.includes(t)&&!consensus.includes(t));
  if(pick)consensus[i]=pick;
 }
 out.consensus=consensus;
 const rate=(i,n)=>h[i-1].counts.slice(0,n).reduce((a,z)=>a+z)/h[i-1].runs;
 for(const boat of ['4','6','46']){
  const want=Array.from(boat).filter(i=>rate(i,3)>=(i==='4'?.50:.40));
  const t=b.slice();
  for(const i of [9,8]){
   if(want.some(z=>t[i].slice(1).includes(z)))continue;
   const u=[...cum,...exact].find(u=>u[0]===t[i][0]&&!t.includes(u)&&want.some(z=>u.slice(1).includes(z)));
   if(u)t[i]=u;
  }
  out['outer'+boat]=t;
 }
 for(const [k,t] of Object.entries(out)){
  assert.equal(t.length,10);assert.equal(new Set(t).size,10);
  assert(t.every((u,i)=>u[0]===b[i][0]&&new Set(u).size===3&&(!k.startsWith('second')||u[2]===b[i][2])&&(!k.startsWith('third')||u[1]===b[i][1])));
 }
 return out;
}
function gradeSlots(rows,period){
 for(const [name,list] of [['all',rows],['recent',rows.filter(x=>x.day>='20261206')],['saved',rows.filter(x=>x.lists.role)]]){
  const stats={};
  for(const x of list){
   const b=name==='saved'?x.lists.role:x.recalc;
   if(!b)continue;
   const plans=slotVariants(b,x.h),a=x.actual.join(''),was=b.includes(a);
   for(const [k,t] of Object.entries(plans)){
    const s=stats[k]??=[0,0,0,0,0,0];
    s[0]++;if(t.some(u=>!b.includes(u)))s[1]++;
    if(t.includes(a)){s[2]++;s[3]+=x.yen;if(!was)s[4]++;}else if(was)s[5]++;
   }
  }
  for(const s of Object.values(stats))assert.equal(s[2],stats.base[2]+s[4]-s[5]);
  console.log('AXIS_SLOTS '+JSON.stringify({period,name,stats}));
 }
}
async function courseChecks(kv,rows,period){
 const s={};
 const add=(label,x,b)=>{
  const a=s[label]??=[0,0,0,0];a[0]++;
  const pos=x.actual.indexOf(b);if(pos>=0)a[pos+1]++;
 };
 for(const [day,list] of Map.groupBy(rows,x=>x.day)){
  const [r,e]=await Promise.all(['result-archive:v1:','before-archive:v1:'].map(async k=>JSON.parse(await kv.get(k+day)||'null')));
  for(const x of list){
   const id=x.venue+':'+x.race,f=r?.records?.[id],m=e?.records?.[id]??e?.partialRecords?.[id];
   const valid=q=>q?.date===day&&q.venue===x.venue&&q.race===x.race;
   const perm=v=>Array.isArray(v)&&v.length===6&&['boat','course'].every(k=>v.map(z=>z[k]).sort().join('')==='123456');
   const actual=valid(f)&&f.verified===true&&f.finishOrder.slice(0,3).join('')===x.actual.join('')&&f.raceTraits?.verified&&perm(f.raceTraits.rows)?f.raceTraits.rows:null;
   const t=Date.parse(m?.capturedAt),d=Date.parse(x.preRace.deadlineAt);
   const pre=valid(m)&&Date.parse(m.deadlineAt)===d&&t<d&&d-t<=900000&&t>Date.parse(x.preRace.capturedAt)&&m.start?.verified&&perm(m.start.rows)?m.start.rows.slice().sort((a,b)=>a.course-b.course):null;
   const kado=pre?.every(v=>v.startStyleVerified===true)&&pre.map(v=>v.startStyle).join('')==='SSSDDD';
   if(x.h)x.outerSignals=outerConditions(x.h,pre,kado,x.preRace.avg,m?.exhibition);
   if(x.course10)x.chaosEntry={middle:middleEdge(pre,x.preRace.avg,m?.exhibition),verified:!!pre,corner:!!kado&&pre[3].boat===4,styles:!!pre?.every(v=>v.startStyleVerified===true),fourth:pre?.[3].boat===4,sixth:pre?.[5].boat===6};
   if(x.course10)x.courseSignals=outerConditions(x.course10,pre,kado,x.preRace.avg,m?.exhibition);
   if(kado)add('exKado4',x,pre[3].boat);
   for(const b of [4,6]){
    const at=actual?.find(y=>y.course===b)?.boat;
    if(at)add('actual'+b,x,at);
    if(pre)add('ex'+b,x,pre[b-1].boat);
    if(!x.h)continue;
    const h=x.h[b-1],top=h.counts.slice(0,3).reduce((a,c)=>a+c)/h.runs;
    const gates=b===4?{fourWin:h.counts[0]/h.runs>=.20,fourPlace:top>=.50}:{sixPlace:top>=.40};
    for(const [key,high] of Object.entries(gates)){
     const label=key+(high?'High':'Low');
     add(label,x,b);
     if(at===b)add(label+'Same',x,b);
     if(pre?.[b-1]?.boat===b)add(label+'Ex',x,b);
     if(kado&&b===4&&pre[3].boat===4)add(label+'Kado',x,b);
    }
   }
  }
 }
 gradeOuter(rows.filter(x=>x.h),period);
 console.log('AXIS_COURSES '+JSON.stringify({period,s}));
}

function outerConditions(h,pre,kado,avg,ex){
 if(!pre)return {};
 const st=i=>{
  const b=pre[i].boat,a=avg[b-1],v=pre[i].startTiming;
  if(!(a>0&&a<=.50))return null;
  if(typeof v==='string'&&v.startsWith('F'))return Math.round(a*300);
  return Number.isFinite(v)&&v>=0&&v<=.5?Math.round(100*(2*a+v)):null;
 };
 const edge=i=>st(i)!=null&&st(i-1)!=null?st(i-1)-st(i):null;
 const four=pre[3].boat===4&&h[3].counts[0]/h[3].runs>=.20;
 const six=pre[5].boat===6&&h[5].counts.slice(0,3).reduce((a,b)=>a+b)/h[5].runs>=.40;
 const times=ex?.verified&&Array.isArray(ex.rows)&&ex.rows.map(x=>x.boat).sort().join('')==='123456'?ex.rows.map(x=>x.exhibitionTime):[];
 const speed=times.length===6&&times.every(n=>Number.isFinite(n)&&n>=5&&n<=9)&&times.filter(n=>n<ex.rows.find(v=>v.boat===6).exhibitionTime).length<3;
 return {four,fourST:four&&edge(3)>=6,kado:four&&!!kado,kadoST:four&&!!kado&&edge(3)>=6,
 six,sixST:six&&edge(5)!=null&&edge(5)>=0,sixTime:six&&speed};
}
function outerPlans(b,h,s){
 const cum=slotVariants(b,h).tailCum3;
 const out={base:b,cum};
 for(const name of ['four','fourST','kado','kadoST','six','sixST','sixTime','pair','pairTime']){
  const four=name.startsWith('pair')?s.fourST:!name.startsWith('six')&&s[name];
  const six=name==='pair'?s.sixST:name==='pairTime'?s.sixTime:name.startsWith('six')&&s[name];
  const t=b.slice();
  // Keep head and the non-targeted position, at most one exchange per boat.
  for(const [on,j,boat] of [[six,2,'6'],[four,1,'4']]){
   if(!on)continue;
   for(let i=9;i>=7;i--){
    if(t[i]!==b[i]||t[i].includes(boat))continue;
    const u=t[i].slice(0,j)+boat+t[i].slice(j+1);
    if(t.includes(u))continue;
    t[i]=u;break;
   }
  }
  out[name]=t;
  if(['pair','pairTime','fourST','sixST','sixTime'].includes(name))out[name+'Cum']=four||six?cum:b;
 }
 for(const t of Object.values(out)){
  assert.deepEqual(t.slice(0,7),b.slice(0,7));
  assert.equal(new Set(t).size,10);
  assert(t.every((u,i)=>u[0]===b[i][0]&&new Set(u).size===3));
 }
 return out;
}
function gradeOuter(rows,period){
 for(const [group,list] of [['all',rows],['recent',rows.filter(x=>x.day>='20261206')],['saved',rows.filter(x=>x.lists.role)]]){
  const stats={},targets={},events={};
  for(const x of list){
   const b=group==='saved'?x.lists.role:x.recalc;
   if(!b)continue;
   const plans=outerPlans(b,x.h,x.outerSignals);
   for(const [k,v] of Object.entries(x.outerSignals)){
    if(!v)continue;
    const boat=k.startsWith('six')?6:4,z=targets[k]??=[0,0,0,0];z[0]++;
    const pos=x.actual.indexOf(boat);if(pos>=0)z[pos+1]++;
   }
   const a=x.actual.join(''),was=b.includes(a);
   for(const [k,t] of Object.entries(plans)){
    const z=stats[k]??=[0,0,0,0,0,0];z[0]++;
    if(t.some(u=>!b.includes(u)))z[1]++;
    const hit=t.includes(a);
    if(hit){z[2]++;z[3]+=x.yen;if(!was)z[4]++;}else if(was)z[5]++;
    if(hit!==was&&k!=='cum'&&group==='all')(events[k]??=[]).push([x.day,x.venue,x.race,a,hit?x.yen:-x.yen]);
   }
  }
  for(const [k,z] of Object.entries(stats)){
   assert.equal(z[2],stats.base[2]+z[4]-z[5]);
   if(group==='all'&&k!=='cum')assert.equal(z[3],stats.base[3]+(events[k]??[]).reduce((n,v)=>n+v[4],0));
  }
  console.log('AXIS_OUTER_TAIL '+JSON.stringify({period,group,stats,targets,events}));
 }
}

// Scope-style proxy, not the membership ranking. For each boat use the
// expected (lane-number) course. Exclude the whole prediction day.
function priorCourses(m,seed){
 const roster=m?.raceCard?.racers;
 if(roster?.length!==6||roster.map(r=>r.boat).sort().join('')!=='123456'||new Set(roster.map(r=>String(r.racerId))).size!==6)return null;
 const day=(Date.UTC(+m.date.slice(0,4),+m.date.slice(4,6)-1,+m.date.slice(6))-Date.UTC(2026,8,15))/86400000;
 const alpha='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
 return roster.slice().sort((a,b)=>a.boat-b.boat).map(r=>{
  const raw=seed[r.racerId]||'',past=[];
  for(let i=0;i+8<=raw.length;i+=8){
   const code=j=>alpha.indexOf(raw[i+j]),d=62*code(0)+code(1);
   if(d>=0&&d<day&&code(4)===r.boat&&code(5)>=1&&code(5)<=6)past.push([d,code(5)]);
  }
  return past.sort((a,b)=>b[0]-a[0]).slice(0,50).map(v=>v[1]);
 });
}
function courseSample(past,n){
 return past.map(arr=>{
  const a=arr.slice(0,n);
  return {runs:a.length,counts:[1,2,3,4,5,6].map(k=>a.filter(v=>v===k).length)};
 });
}
function blendAbility(orders,h){
 const b=orders.slice(0,10),out={base:b};
 assert.equal(new Set(orders).size,120);
 for(const mode of ['cum','exact','head']){
  const rate=(i,j)=>{
   const r=h[i-1],v=mode==='exact'?r.counts[j]+1:r.counts.slice(0,j+1).reduce((s,v)=>s+v,0)+j+1;
   return v/(r.runs+6);
  };
  const scores=orders.map((t,i)=>({t,i,z:mode==='head'?rate(t[0],0):rate(t[0],0)*rate(t[1],1)*rate(t[2],2)}));
  scores.sort((x,y)=>y.z-x.z);
  for(let a=0;a<120;){
   let e=a+1;while(e<120&&Math.abs(scores[e].z-scores[a].z)<1e-12)e++;
   for(let j=a;j<e;j++)scores[j].rank=(a+e-1)/2;
   a=e;
  }
  for(const w of [5,10,20]){
   const val=x=>(100-w)*x.i+w*x.rank;
   const t=scores.slice().sort((a,b)=>val(a)-val(b)||a.i-b.i).slice(0,10).map(x=>x.t);
   assert.equal(new Set(t).size,10);
   out[mode+w]=t;
  }
 }
 return out;
}
function abilityReplay(part,period){
 const worker=frameReport.worker,groups={};
 for(const x of part){
  if(!x.m||x.m.capturedAt!==x.preRace.capturedAt)continue;
  const p=worker.axisNewResearchForecastCore(x.m,x.day,null,null,false,null,true);
  if(!p?.scenarioOrders)continue;
  const orders=p.scenarioOrders.map(t=>t.join(''));
  assert.deepEqual(orders.slice(0,10),p.orders.map(t=>t.join('')));
  const past=priorCourses(x.m,worker.AXIS_UNIFIED_PROFILE_SEED);
  const inputs={};
  if(past?.every(v=>v.length)){
   for(const n of [10,30,50])inputs['course'+n]=courseSample(past,n);
  }
  if(x.h)inputs.frame=x.h;
  x.course10=inputs.course10;x.top120=orders;x.morningPhase=p;
  for(const [name,h] of Object.entries(inputs)){
   const plans=blendAbility(orders,h),a=x.actual.join(''),was=plans.base.includes(a);
   for(const key of [name,name+(x.day<'20261206'?'Early':x.day<'20261218'?'Mid':'Recent')]){
    const g=groups[key]??={n:0,runs:0,days:{},stats:{}};g.n++;g.runs+=h.reduce((s,r)=>s+r.runs,0);
    const d=g.days[x.day]??={};
    for(const [k,t] of Object.entries(plans)){
     const s=g.stats[k]??=[0,0,0,0,0,0,0];
     const hit=t.includes(a);s[0]+=+t.some(u=>!plans.base.includes(u));s[1]+=+hit;s[2]+=hit?x.yen:0;
     s[3]+=+(hit&&!was);s[4]+=+(was&&!hit);s[5]+=+t.some(u=>u[0]===a[0]);s[6]+=+(t[0][0]===a[0]);
     d[k]=(d[k]||0)+Number(hit)-Number(was);
    }
   }
  }
 }
 for(const [name,{n,runs,days,stats}] of Object.entries(groups)){
  for(const [k,s] of Object.entries(stats)){
   assert.equal(s[1],stats.base[1]+s[3]-s[4]);
   s.push(Object.values(days).filter(d=>d[k]>0).length,Object.values(days).filter(d=>d[k]<0).length);
  }
  console.log('AXIS_ABILITY '+JSON.stringify({period,name,n,runs:runs/(6*n),days:Object.keys(days).length,stats}));
 }
}

// Replay the decision order of the individual screen without time gates or daily quotas.
function fusionCategory(w,m){
 const layout=w.axisFavoriteLayout(m);
 if(w.axisMain15D(layout))return 'main';
 const candidate=w.axisBandRule(m);
 let rule=w.axisKeepFour(candidate,m)?candidate:null;
 rule=rule||w.axisReserveRule(m,'adjacent')||w.axisReserveRule(m,'pair');
 if(!rule&&w.axisInside12(layout))return 'main';
 rule=rule||w.axisReserveRule(m,'fourOne')||w.axisReserveRule(m,'twoOne');
 return rule?.method??'skip';
}
function fusionPlans(orders,ability,h,s){
 const blended=blendAbility(orders,ability),base=blended.base;
 const tail=b=>slotVariants(b,h).tailCum3;
 const out={base,tail:tail(base)};
 for(const w of [5,10,20]){
  const b=blended['cum'+w];
  out['ability'+w]=b;
  const t=out['both'+w]=tail(b);
  assert.deepEqual(t.slice(0,7),b.slice(0,7));
  if(w!==10)continue;
  // Distinguish late-only gating from an extra targeted swap after the tail.
  const four=!!s.kadoST,six=!!(s.sixST||s.sixTime);
  out.gate=four||six?t:b;
  const z=t.slice();
  for(const [ok,j,v] of [[six,2,'6'],[four,1,'4']]){
   if(!ok)continue;
   for(let i=9;i>=7;i--){
    if(z[i]!==t[i]||z[i].includes(v))continue;
    const u=z[i].slice(0,j)+v+z[i].slice(j+1);
    if(z.includes(u))continue;
    z[i]=u;break;
   }
  }
  out.late=z;
  assert.deepEqual(z.slice(0,7),b.slice(0,7));
 }
 for(const t of Object.values(out)){
  assert.equal(t.length,10);assert.equal(new Set(t).size,10);
  assert(t.every(u=>/^[1-6]{3}$/.test(u)&&new Set(u).size===3));
 }
 return out;
}
function fusionReport(rows,period){
 for(const source of ['frame','course','mixed']){
  const summary={};
  for(const x of rows){
   const h=source==='course'?x.course10:x.h,ability=source==='frame'?x.h:x.course10;
   if(!h||!ability||!x.top120)continue;
   const plans=fusionPlans(x.top120,ability,h,source==='course'?x.courseSignals:x.outerSignals);
   const cat=fusionCategory(frameReport.worker,x.m),a=x.actual.join(''),was=plans.base.includes(a);
   const window=x.day<'20261206'?'early':x.day<'20261218'?'middle':'recent';
   for(const label of ['all',window,...(cat==='skip'?[]:[cat,'selected',cat+'_'+window])]){
    const group=summary[label]??={n:0,stats:{},days:{}};
    group.n++;
    for(const [k,t] of Object.entries(plans)){
     const hit=t.includes(a),stats=group.stats[k]??=[0,0,0,0,0,0,0,0];
     stats[0]+=+hit;stats[1]+=hit?x.yen:0;stats[2]+=+(hit&&!was);stats[3]+=+(was&&!hit);
     stats[4]+=+t.some(u=>!plans.base.includes(u));
     stats[5]+=+t.some(u=>!plans.both10.includes(u));
     const day=group.days[x.day]??={};
     day[k]=(day[k]||0)+Number(hit)-Number(was);
    }
   }
  }
  for(const [label,{n,stats,days}] of Object.entries(summary)){
   for(const [k,s] of Object.entries(stats)){
    assert.equal(s[0],stats.base[0]+s[2]-s[3]);
    s[6]=Object.values(days).filter(d=>d[k]>0).length;
    s[7]=Object.values(days).filter(d=>d[k]<0).length;
   }
   console.log('AXIS_FUSION_ABILITY '+JSON.stringify({source,period,label,n,days:Object.keys(days).length,stats}));
  }
 }
}

// Only rankings and pre-deadline signals enter ticket construction.
function chaosPlans(orders,h,s,e){
 const b=orders.slice(0,10),heads=new Set(b.map(t=>t[0]));
 const next=orders.find(t=>!heads.has(t[0]))?.[0];
 const rate=i=>(h[i-1].counts[0]+1)/(h[i-1].runs+6);
 const ability=[...'123456'].filter(v=>!heads.has(v)).sort((a,b)=>rate(b)-rate(a)||orders.findIndex(t=>t[0]===a)-orders.findIndex(t=>t[0]===b))[0];
 const insideWeak=rate(1)<.4;
 const gates={all:true,ready:e.verified,fourth:e.fourth,styles:e.styles,corner:e.corner,four:s.four,fourST:s.fourST,
  sixth:e.sixth,six:s.six,sixST:s.sixST,sixTime:s.sixTime,both:s.four&&s.six,either:s.four||s.six,weak:insideWeak,
  weakFour:insideWeak&&s.four,weakSix:insideWeak&&s.six,weakEither:insideWeak&&(s.four||s.six),strong:!insideWeak,strict:s.fourST||s.sixST||s.sixTime};
 function replace(test,n){
  const out=b.slice(),pool=orders.filter(t=>!b.includes(t)&&test(t));
  for(let i=9;i>=7&&n&&pool.length;i--){
   if(test(out[i])||!out.some((t,j)=>i!==j&&t[0]===out[i][0]))continue;
   out[i]=pool.shift();n--;
  }
  return out;
 }
 const add=(boat,n)=>boat?replace(t=>t[0]===boat,n):b;
 const altern=orders.find(t=>t[0]!=='1'&&!heads.has(t[0]))?.[0];
 const plans={base:b,next1:add(next,1),next2:add(next,2),ability:add(ability,2),outside:insideWeak?add(altern,2):b,
  head4:add('4',2),gate4:s.four?add('4',2):b,attack:s.fourST||e.corner?add('4',2):b,
  third6:s.six?replace(t=>t[2]==='6',2):b,place6:s.six?replace(t=>t.slice(1).includes('6'),2):b,
  duo:s.four&&s.six?replace(t=>t.includes('4')&&t.includes('6'),2):b,
  merged:s.fourST||e.corner?add('4',2):s.six?replace(t=>t[2]==='6',2):b,
  reverse:replace(t=>b.includes(t[0]+t[2]+t[1]),2)};
 // Compare original ordering against moving 4 to the front of a strong trio.
 const high4=orders.filter(t=>t[0]==='4');
 const promote=[...new Set([...orders.filter(t=>t.includes('4')).map(t=>'4'+t.replace('4','')),...high4])];
 const keep1=high4.filter(t=>t.slice(1).includes('1'));
 const no1=high4.filter(t=>!t.includes('1'));
 const swapFour=(ranking,n)=>{
  const t=b.slice();
  if(!gates.weakFour)return t;
  const extras=ranking.filter(u=>!b.includes(u));
  for(let i=9;i>=7&&n&&extras.length;i--){
   if(t[i][0]==='4'||!t.some((u,j)=>i!==j&&u[0]===t[i][0]))continue;
   t[i]=extras.shift();n--;
  }
  return t;
 };
 for(const [k,ranking] of Object.entries({high4,promote,keep1,no1}))for(const n of [1,2,3])plans[k+n]=swapFour(ranking,n);
 for(const p of Object.values(plans)){
  assert.deepEqual(p.slice(0,7),b.slice(0,7));assert.equal(new Set(p).size,10);
  assert(p.every(t=>orders.includes(t)));assert([...heads].every(v=>p.some(t=>t[0]===v)));
 }
 return {plans,gates};
}
function chaosReport(rows,period){
 const eligible=rows.filter(x=>x.course10&&x.top120&&fusionCategory(frameReport.worker,x.m)==='combined');
 const cases=eligible.map(x=>({x,...chaosPlans(x.top120,x.course10,x.courseSignals,x.chaosEntry)}));
 chaosSelection(cases,rows,period);
 for(const [label,list] of Object.entries({all:cases,prior:cases.filter(v=>v.x.day<'20261218'),recent:cases.filter(v=>v.x.day>='20261218')})){
  if(list.length)middleReport(list,period,label);
  const methods={},screen={},miss={winner:[0,0,0,0,0,0],ranks:[0,0,0,0,0,0],second:0,third:0,reverse:0};
  for(const {x,plans,gates} of list){
   const a=x.actual.join(''),b=plans.base,was=b.includes(a),[f,g,h]=a;
   if(!was){
    if(!b.some(t=>t[0]===f)){miss.winner[f-1]++;miss.ranks[x.rank.indexOf(+f)]++;}
    else if(b.includes(f+h+g))miss.reverse++;
    else if(b.some(t=>t.startsWith(f+g)))miss.third++;
    else miss.second++;
   }
   for(const [k,on] of Object.entries(gates))if(on){
    const z=screen[k]??=[0,0,0,0,0,0,0,0,0];
    z[0]++;z[1]+=+was;z[2]+=was?x.yen:0;z[3]+=+(f!=='1');z[4]+=+(f==='4');z[5]+=+(h==='6');
    z[6]+=+(a.includes('4')&&a.includes('6'));z[7]+=+(x.yen>=3000);z[8]+=+a.includes('6');
   }
   for(const [k,p] of Object.entries(plans)){
    const z=methods[k]??=[0,0,0,0,0,0];const hit=p.includes(a);
    z[0]+=+p.some(t=>!b.includes(t));z[1]+=+hit;z[2]+=hit?x.yen:0;z[3]+=+(hit&&!was);z[4]+=+(was&&!hit);z[5]+=+p.some(t=>t[0]===f);
   }
  }
  if(!list.length)continue;
  assert.equal(methods.base[1]+miss.winner.reduce((a,b)=>a+b)+miss.second+miss.third+miss.reverse,list.length);
  for(const z of Object.values(methods))assert.equal(z[1],methods.base[1]+z[3]-z[4]);
  console.log('AXIS_CHAOS_HEAD '+JSON.stringify({period,label,n:list.length,miss,methods,screen}));
 }
}

function middleEdge(pre,avg,ex){
 const result={};
 if(!pre)return result;
 const st=i=>{
  const a=avg[pre[i].boat-1],v=pre[i].startTiming;
  if(!(a>0&&a<=.5))return null;
  if(typeof v==='string'&&v.startsWith('F'))return Math.round(a*300);
  return Number.isFinite(v)&&v>=0&&v<=.5?Math.round(100*(2*a+v)):null;
 };
 const times=ex?.verified&&Array.isArray(ex.rows)&&ex.rows.map(r=>r.boat).sort().join('')==='123456'?ex.rows:null;
 const time=i=>times?.find(v=>v.boat===pre[i].boat)?.exhibitionTime;
 for(const b of [2,3,5]){
  const i=b-1;
  if(pre[i].boat!==b)continue;
  const quick=st(i)!=null&&st(i-1)!=null&&st(i-1)-st(i)>=6;
  const fast=[time(i),time(i-1)].every(t=>Number.isFinite(t)&&t>=5&&t<=9)&&Math.round(time(i-1)*100)-Math.round(time(i)*100)>=3;
  result[b]={quick,fast};
 }
 return result;
}
function middleVariants(orders,h,signals,base,gates){
 const out={ref:base},eligible=[];
 if(!gates.weakFour)for(const b of ['2','3','5']){
  const v=signals[b],r=h[b-1];
  if(!v||base.some(t=>t[0]===b))continue;
  const good=r.counts[0]/r.runs>=.20;
  const first=orders.findIndex(t=>t[0]===b);
  eligible.push({b,first,same:gates.weak&&good,rate:good,edge:v.quick&&v.fast,quick:gates.weak&&v.quick,confirm:good&&(v.quick||v.fast),specific:b==='2'?good&&(v.quick||v.fast):v.quick&&v.fast});
 }
 eligible.sort((a,b)=>a.first-b.first);
 for(const gate of ['same','rate','edge','quick','confirm','specific']){
  for(const boat of ['all','2','3','5']){
   const pick=eligible.find(v=>v[gate]&&(boat==='all'||v.b===boat));
   const b=pick?.b;
   const ranking=b?[...new Set(orders.filter(t=>t.includes(b)).map(t=>b+t.replace(b,'')))]:[];
   for(const n of [1,2,3]){
    const t=base.slice();
    for(let i=9,j=0;i>=7&&j<n&&ranking.length;i--){
     if(!t.some((u,k)=>i!==k&&u[0]===t[i][0]))continue;
     t[i]=ranking[j++];
    }
    assert.equal(new Set(t).size,10);
    assert.deepEqual(t.slice(0,7),base.slice(0,7));
    assert(t.every(u=>orders.includes(u))&&base.every(u=>t.some(v=>v[0]===u[0])));
    out[gate+'_'+boat+'_'+n]=t;
   }
  }
 }
 return out;
}
function middleReport(list,period,label){
 const stats={},miss={},events={};
 for(const {x,plans,gates} of list){
  const ref=plans.promote3,signals=x.chaosEntry.middle;
  const variants=middleVariants(x.top120,x.course10,signals,ref,gates);
  const a=x.actual.join(''),was=ref.includes(a),b=a[0];
  if('235'.includes(b)&&!plans.base.some(t=>t[0]===b)){
   const z=miss[b]??=[0,0,0,0,0,0,0,0];
   z[0]++;z[1]+=+!!gates.weakFour;z[2]+=+!!signals[b];z[3]+=+gates.weak;
   z[4]+=+(x.course10[b-1].counts[0]/x.course10[b-1].runs>=.20);
   z[5]+=+!!signals[b]?.quick;z[6]+=+!!signals[b]?.fast;
   z[7]+=+variants['same_'+b+'_3'].includes(a);
  }
  assert(Object.values(miss).every(row=>row.every(Number.isFinite)));
  for(const [k,t] of Object.entries(variants)){
   const z=stats[k]??=[0,0,0,0,0,0];
   const hit=t.includes(a);
   z[0]+=+t.some(u=>!ref.includes(u));z[1]+=+hit;z[2]+=hit?x.yen:0;
   z[3]+=+(hit&&!was);z[4]+=+(was&&!hit);z[5]+=+t.some(u=>u[0]===b);
   if(hit!==was&&label==='all'&&k.includes('_all_'))(events[k]??=[]).push([x.day,x.venue,x.race,a,hit?x.yen:-x.yen]);
  }
 }
 for(const z of Object.values(stats))assert.equal(z[1],stats.ref[1]+z[3]-z[4]);
 console.log('AXIS_MIDDLE_HEAD '+JSON.stringify({period,label,n:list.length,miss,stats,events}));
}

// Selection only: never change the ten previously retained tickets.
// Pre-race flags are independent of payout, finish order and future races.
function chaosFlags(h,avg,base,tickets,g){
 const boats=[1,2,3,4,5,6],rate=b=>(h[b-1].counts[0]+1)/(h[b-1].runs+6);
 const supports=(t,b)=>t.some(v=>+v[0]===b);
 const mass=t=>boats.filter(b=>supports(t,b)).reduce((n,b)=>n+rate(b),0)/boats.reduce((n,b)=>n+rate(b),0);
 const top=boats.slice().sort((a,b)=>rate(b)-rate(a))[0];
 const inside=rate(1)>=.40,changed=tickets.some(t=>!base.includes(t));
 const uncovered=boats.filter(b=>!supports(tickets,b));
 const stOK=avg.every(n=>Number.isFinite(n)&&n>0&&n<=.5);
 const speed=stOK&&supports(tickets,1+avg.indexOf(Math.min(...avg)));
 return {all:true,inside,topMorning:supports(base,top),halfMorning:mass(base)>=.50,
  insideOrWide:inside||new Set(base.map(t=>t[0])).size>=2,
  insideOrChange:inside||changed,insideOrFour:inside||!!g.weakFour,
  topCovered:supports(tickets,top),halfCovered:mass(tickets)>=.50,
  noStrongMiss:uncovered.every(b=>rate(b)<.25),
  coveredOrChange:mass(tickets)>=.5||changed,
  insideOrFast:inside||speed,fastCovered:speed,
  outerCover:!!g.either||changed};
}
function chaosSelection(cases,rows,period){
 if(!cases.length)return;
 const sample=cases.map(({x,plans,gates})=>{
  const tickets=middleVariants(x.top120,x.course10,x.chaosEntry.middle,plans.promote3,gates).specific_all_1;
  assert.equal(tickets.length,10);assert.equal(new Set(tickets).size,10);
  const flags=chaosFlags(x.course10,x.preRace.avg,plans.base,tickets,gates);
  const hit=tickets.includes(x.actual.join(''));
  return {day:x.day,flags,hit,paid:hit?x.yen:0};
 });
 const counts=new Map();
 for(const x of rows){
  if(!x.course10||!x.top120)continue;
  const k=fusionCategory(frameReport.worker,x.m);
  if(!counts.has(x.day))counts.set(x.day,[0,0]);
  if(k==='main'||k==='single')counts.get(x.day)[k==='main'?0:1]++;
 }
 const keys=Object.keys(sample[0].flags);
 function score(list,k){
  const a=list.filter(x=>x.flags[k]),paid=a.reduce((n,x)=>n+x.paid,0);
  return [a.length,a.filter(x=>x.hit).length,paid,paid-Math.max(0,...a.map(x=>x.paid))];
 }
 function summary(list){
  return Object.fromEntries(keys.map(k=>[k,score(list,k)]));
 }
 if(period!=='history'){console.log('AXIS_CHAOS_FORWARD_SCREEN '+JSON.stringify(summary(sample)));return;}
 const fit=sample.filter(x=>x.day<'20261218'),recent=sample.filter(x=>x.day>='20261218');
 if(!fit.length)return;
 const train=summary(fit);
 // Rank by train accuracy only; tie-break by sample size then key.
 const choose=(scores,floor)=>keys.filter(k=>scores[k][0]>=floor*scores.all[0]&&scores[k][0]>0)
  .sort((a,b)=>scores[b][1]*scores[a][0]-scores[a][1]*scores[b][0]||scores[b][0]-scores[a][0]||a.localeCompare(b))[0];
 const winners=[.70,.40].map(f=>choose(train,f));
 const days=[...counts.keys()].sort().map(day=>{
  const part=sample.filter(x=>x.day===day);
  return [day,...counts.get(day),...['all',...winners].map(k=>score(part,k).slice(0,3))];
 });
 const walk=[];
 for(const floor of [.70,.40]){
  const held=[];
  for(const [day] of days){
   const earlier=sample.filter(x=>x.day<day);
   if(earlier.length<50)continue;
   const winner=choose(summary(earlier),floor);
   for(const x of sample.filter(x=>x.day===day))held.push({...x,flags:{all:true,chosen:x.flags[winner]}});
  }
  walk.push([floor,score(held,'all'),score(held,'chosen')]);
 }
 const test=summary(recent),all=summary(sample);
 for(const k of keys)for(let i=0;i<3;i++)assert.equal(train[k][i]+test[k][i],all[k][i]);
 console.log('AXIS_CHAOS_SELECT '+JSON.stringify({winners,train,test,all,days,walk}));
}

// Same individual selector, no daily quota. Before the fixed pair model was
// available, use the previous calendar day only, never future finish orders.
function policyAssignment(w,m){
 const layout=w.axisFavoriteLayout(m);
 let main=w.axisMain15D(layout);
 const candidate=main?null:w.axisBandRule(m);
 let rule=w.axisKeepFour(candidate,m)?candidate:null;
 if(!main&&!rule)rule=w.axisReserveRule(m,'adjacent')||w.axisReserveRule(m,'pair');
 if(!main&&!rule)main=w.axisInside12(layout);
 if(!main&&!rule)rule=w.axisReserveRule(m,'fourOne')||w.axisReserveRule(m,'twoOne');
 return {category:main?'main':rule?.method??'skip',reserve:main?.reserve||rule?.reserve,rule};
}
function policyAlternatives(k,app,orders,h,frame,signals,entry){
 const out={app,raw:orders.slice(0,10)};
 if(k==='combined'){
  const {plans,gates}=chaosPlans(orders,h,signals,entry);
  const improve=(ranking,base)=>{
   const high=[...new Set(ranking.filter(t=>t.includes('4')).map(t=>'4'+t.replace('4','')))].filter(t=>!base.includes(t));
   const four=base.slice();
   if(gates.weakFour)for(let i=9;i>=7&&high.length;i--){
    if(four[i][0]==='4'||!four.some((u,j)=>i!==j&&u[0]===four[i][0]))continue;
    four[i]=high.shift();
   }
   return {four,full:middleVariants(ranking,h,entry.middle,four,gates).specific_all_1};
  };
  const original=improve(orders,plans.base);
  assert.deepEqual(original.four,plans.promote3);
  out.full=original.full;
  const patched=improve(orders,app);
  out.four=patched.four;out.tail=patched.full;
  out.one=middleVariants(orders,h,entry.middle,app,gates).specific_all_1;
 }else{
  const hist=k==='main'?h:frame;
  if(!hist)return {...out,full:app,ability:app,tail:app,one:app};
  const alt=blendAbility(orders,hist)[k==='main'?'cum10':'cum5'];
  out.ability=alt;
  out.full=slotVariants(alt,hist).tailCum3;
  const replacement=n=>{
   const t=app.slice();
   for(let i=9;i>=10-n;i--){
    if(out.full.includes(t[i]))continue;
    const u=out.full.find(v=>v[0]===t[i][0]&&!t.includes(v));
    if(u)t[i]=u;
   }
   return t;
  };
  out.tail=replacement(3);out.one=replacement(1);
 }
 for(const [name,t] of Object.entries(out)){
  assert(t.length===10&&new Set(t).size===10&&t.every(u=>orders.includes(u)));
  if(['tail','one','four'].includes(name)){
   assert.deepEqual(t.slice(0,7),app.slice(0,7));
   assert(app.every(u=>t.some(v=>v[0]===u[0])));
  }
 }
 return out;
}
function comparePolicies(rows,period,learned=new Map()){
 const fields=[];
 const w=frameReport.worker,groups={},coverage={eligible:0,noPolicy:0,matched:0,different:0,savedPhase:0,batch:0},diffs=[],days={};
 const byDay=Map.groupBy(rows,x=>x.day);
 for(const day of [...byDay.keys()].sort()){
  const list=byDay.get(day), pending=[];
  const previous=new Date(Date.UTC(+day.slice(0,4),+day.slice(4,6)-1,+day.slice(6)-1)).toISOString().slice(0,10).replaceAll('-','');
  const history={};
  for(const x of byDay.get(previous)??[]){
   const [a,b,c]=x.actual,s=history[a+'-'+b]??={n:0,third:{}};
   s.n++;s.third[c]=(s.third[c]||0)+1;
  }
  const count=days[day]=[0,0,0];
  for(const x of list){
   if(!x.course10||!x.top120)continue;
   const {category:k,rule,reserve}=policyAssignment(w,x.m);
   assert.equal(k,fusionCategory(w,x.m));
   if(k==='skip')continue;
   coverage.eligible++;
   const saved=x.m.morningNewResearch,stats=x.m.raceCard.statsByBoat;
   const useSaved=x.role&&saved?.scenarioOrders?.length===120&&new Set(saved.scenarioOrders.map(String)).size===120&&saved?.favorite?.orders?.length===10;
   const p=useSaved?saved:x.morningPhase;
   if(useSaved)coverage.savedPhase++;
   const wide=day>'20261218'?w.axisWideDiverseFrozen(p.scenarioOrders,stats,day):w.axisWideDiverse(p.scenarioOrders,stats,history);
   const ticket=w.axisPolicyOrders(x.m,p,rule,reserve,wide,null);
   if(!ticket){coverage.noPolicy++;continue;}
   const individual=ticket.map(t=>t.join(''));
   const batch=x.lists[k];
   if(batch){
    coverage.batch++;
    const match=individual.slice().sort().join()===batch.slice().sort().join();
    coverage[match?'matched':'different']++;
    if(!match)diffs.push({day,venue:x.venue,race:x.race,k,reserve,individual,batch});
   }
   const app=batch??individual;
   count[['main','combined','single'].indexOf(k)]++;
   const ranking=p.scenarioOrders.map(t=>t.join(''));
   const plans=policyAlternatives(k,app,ranking,x.course10,x.h,x.courseSignals,x.chaosEntry);
   plans.integrated=integratedResearchTen(k,app,ranking,x.course10,x.h);
   assert.deepEqual(plans.integrated,k==='combined'?app:plans.tail);
   assert.deepEqual(w.axisTailTen(k,app,ranking,k==='main'?x.course10:x.h),plans.integrated);
   const finish=x.actual.join(''),was=app.includes(finish);
   const prior=app.map(t=>ranking.indexOf(t)),avg=x.preRace.avg;
   const fastest=avg.every(v=>v>0&&v<=.50)?1+avg.indexOf(Math.min(...avg)):0;
   const head=app.filter(t=>t[0]==='1').length;
   const features={day,venue:x.venue,race:x.race,k,deadline:Date.parse(x.m.deadlineAt),
    agreement:prior.filter(i=>i<10).length,covered:app.some(t=>+t[0]===fastest),head,primary:!reserve};
   const hits=plans.integrated.includes(finish);
   fields.push({features,hits,paid:hits?x.yen:0});
   const selectionType=reserve??(k==='main'?(w.axisMain15D(w.axisFavoriteLayout(x.m))?.pair?.join('')==='15'?'main15':'mainD'):(k==='single'?'gap34':'gap23_four'));
   // Prior completed days only; never train on today's finishes.
   const type=k+'_'+selectionType, hist=learned.get(type)??[];
   const venueHist=hist.filter(v=>v.venue===x.venue);
   const rankBoats=x.m.rankedScores?.map(v=>String(v.boat))??[];
   const rankKey=t=>[...t].map(v=>rankBoats.indexOf(v)+1).join('');
   if(rankBoats.length===6&&new Set(rankBoats).size===6&&hist.length>=15){
    const freq=(a,key,field)=>a.filter(v=>v[field]===key).length;
    const score=t=>Math.log1p(120*(freq(hist,t,'finish')+freq(hist,rankKey(t),'rank'))/(2*hist.length+30));
    const local=t=>Math.log1p(120*freq(venueHist,t,'finish')/(venueHist.length+30));
    for(const [name,weight,venueWeight] of [['learned10',1,0],['learnedVenue10',1,.5],['learned20to10',1,0]]){
     const pool=name==='learned20to10'?ranking.slice(0,20):ranking;
     plans[name]=pool.slice().sort((a,b)=>(score(b)*weight+local(b)*venueWeight-Math.log1p(ranking.indexOf(b)/10))-(score(a)*weight+local(a)*venueWeight-Math.log1p(ranking.indexOf(a)/10))).slice(0,10);
    }
   }
   // Partial replacements: preserve the other two finish positions.
   for(const pos of [0,1,2])for(const limit of [1,2,3]){
    const name='partial'+(pos+1)+'_'+limit, out=app.slice();
    if(hist.length>=15&&rankBoats.length===6&&new Set(rankBoats).size===6){
     const count=t=>hist.filter(v=>v.finish[pos]===t[pos]).length+hist.filter(v=>v.rank[pos]===rankKey(t)[pos]).length;
     let changed=0;
     for(let i=9;i>=0&&changed<limit;i--){
      const old=out[i];
      const candidates=ranking.slice(0,20).filter(t=>!out.includes(t)&&[0,1,2].every(j=>j===pos||t[j]===old[j])&&count(t)>count(old));
      candidates.sort((a,b)=>count(b)-count(a)||ranking.indexOf(a)-ranking.indexOf(b));
      if(candidates.length){out[i]=candidates[0];changed++;}
     }
    }
    assert.equal(new Set(out).size,10);
    assert(out.every((t,i)=>[0,1,2].every(j=>j===pos||t[j]===app[i][j])));
    plans[name]=out;
   }
   // Compare independent pre-race signals and their combination.
   for(const mode of ['course','st','local','joint'])for(const limit of [1,3]){
    const out=app.slice(), h=x.course10;
    const valid=h?.length===6&&h.every(v=>v.runs>0)&&avg?.length===6&&avg.every(v=>v>0&&v<=.5);
    const local=Array.from({length:6},(_,i)=>stats.find(v=>v.boat===i+1)?.local?.winRate);
    const localValid=local.every(v=>Number.isFinite(v)&&v>0);
    if(valid&&(!['local','joint'].includes(mode)||localValid)){
     const score=t=>{
      const i=Number(t[2])-1,v=h[i];
      const course=(v.counts.slice(0,3).reduce((a,b)=>a+b,0)+3)/(v.runs+6);
      const st=(.5-avg[i])/.5;
      const loc=localValid?local[i]/10:0;
      return mode==='course'?course:mode==='st'?st:mode==='local'?loc:(course+st+loc)/3;
     };
     let changed=0;
     for(let i=9;i>=7&&changed<limit;i--){
      const old=out[i], choices=ranking.slice(0,20).filter(t=>t.slice(0,2)===old.slice(0,2)&&!out.includes(t)&&score(t)>score(old)+.03);
      choices.sort((a,b)=>score(b)-score(a)||ranking.indexOf(a)-ranking.indexOf(b));
      if(choices.length){out[i]=choices[0];changed++;}
     }
    }
    assert.equal(new Set(out).size,10);
    assert(out.every((t,i)=>t.slice(0,2)===app[i].slice(0,2)&&(i>=7||t===app[i])));
    plans['third_'+mode+'_'+limit]=out;
   }
   // Position-specific course ability, with optional venue history.
   for(const pos of [0,1,2])for(const mode of ['exact','cum','venue','joint'])for(const limit of [1,2,3]){
    const out=app.slice(),h=x.course10;
    if(h?.length===6&&h.every(v=>v.runs>0)&&rankBoats.length===6&&new Set(rankBoats).size===6){
     const score=t=>{
      const v=h[Number(t[pos])-1];
      const exact=(v.counts[pos]+1)/(v.runs+6);
      const cum=(v.counts.slice(0,pos+1).reduce((a,b)=>a+b,0)+pos+1)/(v.runs+6);
      const venue=(venueHist.filter(v=>v.finish[pos]===t[pos]).length+2)/(venueHist.length+12);
      return mode==='exact'?exact:mode==='cum'?cum:mode==='venue'?venue:(cum+venue)/2;
     };
     if(!['venue','joint'].includes(mode)||venueHist.length>=5){
      let changed=0;
      for(let i=9;i>=7&&changed<limit;i--){
       const old=out[i],choices=ranking.slice(0,20).filter(t=>!out.includes(t)&&[0,1,2].every(j=>j===pos||t[j]===old[j])&&score(t)>score(old)+.03);
       choices.sort((a,b)=>score(b)-score(a)||ranking.indexOf(a)-ranking.indexOf(b));
       if(choices.length){out[i]=choices[0];changed++;}
      }
     }
    }
    assert.equal(new Set(out).size,10);
    assert(out.every((t,i)=>[0,1,2].every(j=>j===pos||t[j]===app[i][j])&&(i>=7||t===app[i])));
    plans['position_'+(pos+1)+'_'+mode+'_'+limit]=out;
    if(limit===3)plans['position_'+(pos+1)+'_'+mode]=out;
   }
   for(const name of ['learned10','learnedVenue10','learned20to10']){
    plans[name]??=app;
    assert.equal(new Set(plans[name]).size,10);
   }
   if(rankBoats.length===6&&new Set(rankBoats).size===6)pending.push({type,venue:x.venue,finish,rank:rankKey(finish)});
   for(const tag of ['selection_'+selectionType,'all','pooled','pool_'+(day>'20261218'?'frozen':'previousDay'),...(batch?['batch']:[]),day>'20261218'?'frozen':'previousDay',...(x.h?['frame']:[]),...(reserve?['reserve']:['primary'])]){
    const g=groups[tag.startsWith('pool')||tag==='batch'?tag:k+'_'+tag]??={n:0,methods:{},daily:{}};
    g.n++;const d=g.daily[day]??={};
    for(const [method,t] of Object.entries(plans)){
     if((tag.startsWith('pool')||tag==='batch')&&!['integrated','app','full'].includes(method))continue;
     const hit=t.includes(finish),s=g.methods[method]??=[0,0,0,0,0,0,0,0,0];
     s[0]+=+hit;s[1]+=hit?x.yen:0;s[2]+=+(hit&&!was);s[3]+=+(was&&!hit);
     s[4]+=+t.some(u=>!app.includes(u));s[5]+=+t.some(u=>u[0]===finish[0]);
     s[6]=Math.max(s[6],hit?x.yen:0);
     d[method]=(d[method]||0)+Number(hit)-Number(was);
    }
   }
  }
  for(const v of pending){if(!learned.has(v.type))learned.set(v.type,[]);learned.get(v.type).push(v);}
 }
 for(const [key,{n,methods,daily}] of Object.entries(groups)){
  for(const [k,s] of Object.entries(methods)){
   assert.equal(s[0],methods.app[0]+s[2]-s[3]);
   s[7]=Object.values(daily).filter(d=>d[k]>0).length;
   s[8]=Object.values(daily).filter(d=>d[k]<0).length;
  }
  console.log('AXIS_POLICY_COMPARE '+JSON.stringify({period,key,n,methods}));
 }
 rankFields(fields,period);
 console.log('AXIS_POLICY_COUNTS '+JSON.stringify({period,coverage,days,diffs}));
}

// Research-only integration. This never writes to saved tickets or the Worker.
// The existing first-place allotment stays identical in all ten positions.
function integratedResearchTen(category,app,orders,course10,frame){
 if(!['main','single'].includes(category))return app;
 const h=category==='main'?course10:frame;
 if(!h||h.length!==6||h.some(v=>!v?.runs)||!orders||orders.length!==120)return app;
 const rank=blendAbility(orders,h)[category==='main'?'cum10':'cum5'];
 const alt=retainHeads(rank,h)[0];
 const targets=rank.slice();
 for(let i=7;i<10;i++){
  if(alt.includes(targets[i]))continue;
  const add=alt.find(t=>t[0]===targets[i][0]&&!targets.includes(t));
  if(add)targets[i]=add;
 }
 const out=app.slice();
 for(let i=9;i>=7;i--){
  if(targets.includes(out[i]))continue;
  const add=targets.find(t=>t[0]===out[i][0]&&!out.includes(t));
  if(add)out[i]=add;
 }
 assert.equal(new Set(out).size,10);
 assert(out.every((t,i)=>t[0]===app[i][0]&&(i>=7||t===app[i])));
 return out;
}

// Pre-race features only. Freeze the daily choices before any daily result
// is added to venue history. This is a retrospective, graded-races-only sample.
function rankFields(fields,period){
 const tally=rows=>[rows.length,rows.filter(r=>r.hits).length,rows.reduce((v,r)=>v+r.paid,0),Math.max(0,...rows.map(r=>r.paid))];
 const hist=[],out={},daily=[],ledger=[];
 const groups=Map.groupBy(fields,r=>r.features.day);
 const modes=['all','race','venue','joint','balanced','light'];
 const cats=['main','combined','single'];
 for(const day of [...groups.keys()].sort()){
  const current=groups.get(day);
  assert(hist.every(row=>row.features.day<day));
  const features=morningScores(current,hist,tally);
  const dayLine=[day];
  for(const mode of modes){
   const score=v=>mode==='balanced'?v.joint:v[mode];
   const sorted=mode==='all'?features:features.slice().sort((a,b)=>score(b)-score(a)||a.deadline-b.deadline||a.venue-b.venue||a.race-b.race);
   const chosen=new Set();
   if(mode==='balanced')for(const c of cats)for(const f of sorted.filter(v=>v.k===c).slice(0,2))chosen.add(f.id);
   for(const f of sorted)if(mode==='all'||chosen.size<10)chosen.add(f.id);
   const selected=[...chosen].map(i=>current[i]);
   if(mode!=='all')assert.equal(selected.length,Math.min(10,current.length));
   (out[mode]??=[]).push(...selected);
   dayLine.push(tally(selected).slice(0,3));
  }
  daily.push(dayLine);hist.push(...current);
 }
 for(const [mode,rows] of Object.entries(out)){
  if(mode==='light'){
   const results=[...Map.groupBy(rows,r=>r.features.venue)].map(([v,a])=>[v,...tally(a),...tally(a.filter(r=>r.features.day>='20261212')).slice(0,3)]);
   console.log('AXIS_FIELD_VENUES '+JSON.stringify({period,results}));
  }
  const recent=rows.filter(x=>x.features.day>='20261219');
  const split=rows.filter(x=>x.features.day>='20261212');
  const count=list=>Object.fromEntries(cats.map(k=>[k,tally(list.filter(x=>x.features.k===k))]));
  console.log('AXIS_FIELD '+JSON.stringify({period,mode,all:tally(rows),late:tally(split),recent:tally(recent),cats:count(rows),recentCats:count(recent)}));
 }
 for(const [venue,rows] of Map.groupBy(fields,x=>x.features.venue)){
  const early=rows.filter(x=>x.features.day<'20261212'),late=rows.filter(x=>x.features.day>='20261212');
  ledger.push([venue,...tally(rows),...tally(early).slice(0,2),...tally(late).slice(0,2),new Set(rows.map(x=>x.features.day)).size]);
 }
 console.log('AXIS_FIELD_DAYS '+JSON.stringify({period,modes,daily,ledger}));
}

function morningScores(current,hist,tally){
  const prior=(test)=>tally(hist.filter(x=>test(x.features)));
  const mean=([n,h],p,size)=>(h+size*p)/(n+size);
  const global=mean(tally(hist),.55,20);
  const features=current.map(({features:f},id)=>{
   const same=x=>x.k===f.k;
   const local=x=>x.venue===f.venue;
   const cat=mean(prior(same),f.k==='main'?.70:.50,25);
   const place=mean(prior(local),global,20);
   const both=mean(prior(x=>same(x)&&local(x)),cat,12);
   const venue=.5*(place-global)+.5*(both-cat);
   const signals=[x=>x.agreement>=6,x=>x.covered,x=>x.head>=5,x=>x.primary];
   const race=cat+signals.reduce((s,test)=>s+(mean(prior(x=>same(x)&&test(x)===test(f)),cat,18)-cat),0)/2;
   return {...f,id,race,venue,joint:race+venue,light:race+.5*venue};
  });

 return features;
}
function chooseMorning(pool,hist){
 const tally=a=>[a.length,a.filter(x=>x.hit).length];
 const candidates=morningScores(pool,hist,tally);
 const picks={all:pool};
 for(const key of ['race','venue','light','joint','balanced']){
  const score=t=>key==='balanced'?t.joint:t[key];
  const sorted=candidates.slice().sort((a,b)=>score(b)-score(a)||a.deadline-b.deadline||a.venue-b.venue||a.race-b.race);
  const selected=new Set();
  if(key==='balanced')for(const k of ['main','combined','single'])for(const v of sorted.filter(v=>v.k===k).slice(0,2))selected.add(v.id);
  for(const v of sorted)if(selected.size<10)selected.add(v.id);
  picks[key]=[...selected].map(i=>pool[i]);
  assert.equal(picks[key].length,Math.min(10,pool.length));
 }
 return picks;
}
// Research only. Keep the production assignment first. Widen by one band
// only for otherwise unassigned rows, without displacing any category.
function extraFavorite(layout){
 if(!layout)return null;
 const [a,b,c]=layout.rows,gap=b.score-c.score;
 if(a.boat===1&&b.boat===2&&a.win>=b.win&&gap>=20&&gap<25)return 'inside12';
 if(gap<15||gap>=20)return null;
 if(a.boat===2&&b.boat===1&&c.boat!==6)return 'mainD';
 if(layout.g?.i.boat===1&&layout.g.o.boat===5&&[2,4].includes(c.boat))return 'main15';
 return null;
}
function studyThird(w,m,app,ranking){
 const past=priorCourses(m,w.AXIS_UNIFIED_PROFILE_SEED);
 if(!past?.every(a=>a.length))return app;
 const hist=courseSample(past,10),out=app.slice();
 const score=t=>{const v=hist[Number(t[2])-1];return (v.counts[2]+1)/(v.runs+6);};
 let changed=0;
 for(let i=9;i>=7&&changed<2;i--){
  const old=out[i],choices=ranking.slice(0,20).filter(t=>!out.includes(t)&&t.slice(0,2)===old.slice(0,2)&&score(t)>score(old)+.03);
  choices.sort((a,b)=>score(b)-score(a)||ranking.indexOf(a)-ranking.indexOf(b));
  if(choices.length){out[i]=choices[0];changed++;}
 }
 assert.equal(new Set(out).size,10);
 assert(out.every((t,i)=>i<7?t===app[i]:t.slice(0,2)===app[i].slice(0,2)));
 return out;
}
function studySelection(w,v,layout,rule,reserve,extra,wide,orders){
 const {row:m,features:f}=v;
 const type=extra||reserve||(f.k==='main'?(w.axisMain15D(layout).pair[0]===1?'main15':'mainD'):f.k==='single'?'gap34':'gap23_four');
 const overlap=rule?savedSpecialist(rule).filter(t=>wide.some(u=>String(t)===String(u))).length:null;
 const key=t=>t.join(''),app=v.tickets.map(key);
 const alt=f.k==='combined'?studyThird(w,m,app,orders.map(key)):app;
 const st=n=>{const x=Number(m.raceCard.statsByBoat.find(b=>b.boat===n)?.averageST);return x>0&&x<=.5?Math.round(x*100):null;};
 const [a,b]=m.rankedScores.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat);
 const delta=st(4)===null||st(3)===null?null:st(4)-st(3);
 return {v,type,extra:!!extra,overlap,delta,adj:Math.abs(a.boat-b.boat)===1,lead:Math.round(100*(a.score-b.score))/100,app,alt};
}
// The overlap is specialist vs wide before fusion. Minimum ten across all
// categories when possible. Freeze every variant before reading the archive.
function lockSelection(items){
 const variants={};
 for(const [name,expand,hole,chaos] of [['open',false,2,2],['hole3',false,3,2],['chaos3',false,2,3],['both3',false,3,3],['both4',false,4,4],['expand',true,2,2]]){
  const rows=items.filter(x=>expand||!x.extra);
  const selected=new Set(rows.filter(x=>x.overlap===null||x.overlap>=(x.v.features.k==='single'?hole:chaos)));
  const rest=rows.filter(x=>!selected.has(x)).sort((x,y)=>{
   const a=x.v.features,b=y.v.features;
   return y.overlap-x.overlap||a.deadline-b.deadline||a.venue-b.venue||a.race-b.race;
  });
  for(const x of rest)if(selected.size<10)selected.add(x);
  assert(selected.size>=Math.min(rows.length,10));
  variants[name]=selected;
 }
 return variants;
}
function logSelection(w,day,items,variants,archive,now){
 const rows=items.map(x=>{
  const {row,features:f,tickets}=x.v;
  const q=w.axisNewResearchSettlement({order:tickets[0],orders:tickets},row,archive,day,now);
  const settled=q.status==='settled',finish=settled?q.actual.join(''):null;
  const miss=settled?[1,2,3].find(n=>!x.app.some(t=>t.startsWith(finish.slice(0,n))))||0:null;
  const selected=Object.keys(variants).filter(k=>variants[k].has(x));
  return [f.venue,f.race,x.type,x.extra,x.overlap,x.delta,x.adj,x.lead,selected,q.status,miss,settled?q.payout:null,
   x.alt.some((t,i)=>t!==x.app[i]),settled?x.alt.includes(finish):null];
 });
 assert.equal(new Set(rows.map(r=>r[0]+':'+r[1])).size,rows.length);
 // Avoid long log lines. Never publish racer IDs or raw forecast records.
 for(let i=0;i<rows.length;i+=20)console.log('AXIS_SELECT_AUDIT '+JSON.stringify({day,rows:rows.slice(i,i+20)}));
}
function morningPool(w,state,day,at,history,closed,study){
 const pool=[],byId=Map.groupBy(state?.records??[],r=>r.venue+':'+r.race);
 for(const group of byId.values()){
  const m=group[0],deadline=Date.parse(m.deadlineAt),timestamp=Date.parse(m.capturedAt);
  if(group.length!==1||!w.validSavedMorningRecord(m,day)||timestamp<at-3600000||timestamp>=at||deadline<=at+120000)continue;
  const assigned=policyAssignment(w,m),layout=w.axisFavoriteLayout(m);
  const extra=assigned.category==='skip'?extraFavorite(layout):null;
  if(assigned.category==='skip'&&!extra)continue;
  const k=extra?'main':assigned.category,rule=assigned.rule,reserve=extra==='inside12'?extra:assigned.reserve;
  let phase=w.axisNewResearchSaved(m.morningNewResearch,m,day,'morning',null,null,at);
  if(!phase?.scenarioOrders&&closed)phase=w.axisNewResearchForecastCore(m,day,null,null,false,null,true);
  if(!phase?.favorite||phase.scenarioOrders?.length!==120)continue;
  const stats=m.raceCard.statsByBoat,orders=phase.scenarioOrders;
  const wide=day>'20261218'?w.axisWideDiverseFrozen(orders,stats,day):w.axisWideDiverse(orders,stats,history);
  const base=w.axisPolicyOrders(m,phase,rule,reserve,wide,null);
  if(!base)continue;
  const tickets=w.axisPolicyOrders(m,phase,rule,reserve,wide,null,'axis6_tail_v2');
  assert.equal(new Set(tickets.map(String)).size,10);
  assert.deepEqual(tickets.slice(0,7),base.slice(0,7));
  assert.deepEqual(tickets.map(t=>t[0]),base.map(t=>t[0]));
  const ranking=orders.map(String),avg=[1,2,3,4,5,6].map(b=>Number(stats.find(v=>v.boat===b)?.averageST));
  const fastest=avg.every(v=>v>0&&v<=.5)?1+avg.indexOf(Math.min(...avg)):0;
  const features={day,venue:m.venue,race:m.race,k,deadline,agreement:base.filter(t=>ranking.indexOf(String(t))<10).length,
   covered:base.some(t=>t[0]===fastest),head:base.filter(t=>t[0]===1).length,primary:!reserve};
  const v={features,tickets,base,row:m};
  study.push(studySelection(w,v,layout,rule,reserve,extra,wide,orders));
  if(!extra)pool.push(v);
 }
 return pool;
}
// Lock filters from the 08:00 card before reading results; target is boat numbers, not courses.
// Apply the current chaos ticket engine even outside its normal selection.
// The overlap group separately requires the ordinary chaos category assignment.
function chaos3456(w,m,day,at,history,rows){
 let phase=w.axisNewResearchSaved(m.morningNewResearch,m,day,'morning',null,null,at);
 const replay=!phase?.scenarioOrders;
 if(replay)phase=w.axisNewResearchForecastCore(m,day,null,null,false,null,true);
 const orders=phase?.scenarioOrders,stats=m.raceCard.statsByBoat;
 if(orders?.length!==120||m.rankedScores?.length!==6)return null;
 const wide=day>'20261218'?w.axisWideDiverseFrozen(orders,stats,day):w.axisWideDiverse(orders,stats,history);
 const assignment=policyAssignment(w,m),overlap=assignment.category==='combined';
 const rule=overlap?assignment.rule:{method:'combined',rank:m.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat)};
 const current=w.axisPolicyOrders(m,phase,rule,rule.reserve,wide,null,'axis6_tail_v2');
 if(!current)return null;
 const field=orders.filter(t=>t.every(b=>b>=3&&b<=6));
 assert.equal(field.length,24);
 const score=b=>rows.find(x=>x.boat===b).score;
 const ability=field.slice().sort((a,b)=>value(b)-value(a));
 function value(t){return 3*score(t[0])+2*score(t[1])+score(t[2]);}
 const blend=field.slice().sort((a,b)=>cost(a)-cost(b));
 function cost(t){return field.indexOf(t)+ability.indexOf(t);}
 const hybrid=[...new Map([...current.slice(0,5),...field].map(t=>[String(t),t])).values()].slice(0,10);
 const plans={current,scenario:field.slice(0,10),ability:ability.slice(0,10),blend:blend.slice(0,10),hybrid};
 for(const ts of Object.values(plans)){assert.equal(ts.length,10);assert.equal(new Set(ts.map(String)).size,10);}
 return {plans,overlap,replay,orders};
}
function reportChaos3456(list){
 for(const tag of ['bottom2','top3','top3Fast','overlap']){
  const picked=list.filter(x=>x.test&&(tag==='overlap'?x.tags.bottom2&&x.test.overlap:x.tags[tag]));
  for(const [period,rows] of Object.entries({all:picked,early:picked.filter(x=>x.day<'20261212'),late:picked.filter(x=>x.day>='20261212')})){
   const g=rows.filter(x=>x.status==='settled'),out={};
   for(const k of Object.keys(g[0]?.test.plans??{})){
    const hits=g.filter(x=>x.test.plans[k].some(t=>String(t)===String(x.actual)));
    const paid=hits.reduce((s,x)=>s+x.payout,0);
    out[k]=[hits.length,paid,Math.max(0,...hits.map(x=>x.payout)),hits.filter(x=>x.match).length,new Set(hits.map(x=>x.day)).size];
   }
   console.log('AXIS_CHAOS3456 '+JSON.stringify({tag,period,selected:rows.length,n:g.length,replay:g.filter(x=>x.test.replay).length,sweep:g.filter(x=>x.match).length,out}));
  }
 }
}
// Candidate predicates use only card inputs. Choose a single screen on Dec 1-11.
function outerScreens(rows,stats){
 const at=b=>rows.find(r=>r.boat===b),inside=[at(1),at(2)],outside=rows.filter(r=>r.boat>=3);
 const st=b=>Math.round(at(b).avg*100);
 const motor=b=>Number(stats.find(x=>x.boat===b)?.motor?.secondPlaceRate);
 const motors=[1,2,3,4,5,6].map(motor);
 const motorOK=motors.every(v=>Number.isFinite(v)&&v>0&&v<=100);
 const weakMotor=motorOK&&Math.max(motor(1),motor(2))<=motors.slice(2).reduce((a,b)=>a+b,0)/4;
 const faster=outside.filter(x=>st(x.boat)+2<=Math.min(st(1),st(2))).length>=2;
 const outsideWin=outside.filter(x=>x.win>Math.max(...inside.map(y=>y.win))).length>=3;
 const outsidePlace=outside.filter(x=>x.three>Math.max(...inside.map(y=>y.three))).length>=3;
 return {oneLast:at(1).rank===6,lead34:rows[0].boat<=4,gap:rows[3].score-rows[4].score>=10,
  faster,attack:Math.min(st(3),st(4))+2<=Math.min(st(1),st(2)),outsideWin,outsidePlace,weakMotor,
  votes:[faster,outsideWin,outsidePlace,weakMotor].filter(Boolean).length>=3};
}
function screenReport(data){
 const base=data.filter(x=>x.tags.bottom2&&x.test);
 const split=x=>x.day<'20261212'?'train':x.day<='20261220'?'late':'forward';
 const summarize=a=>{
  const g=a.filter(x=>x.status==='settled'),hits=g.filter(x=>x.test.plans.ability.some(t=>String(t)===String(x.actual)));
  assert(hits.every(x=>x.match));
  const inside=[1,2].map(b=>g.filter(x=>x.actual.includes(b)).length);
  return [a.length,g.length,g.filter(x=>x.match).length,hits.length,hits.reduce((s,x)=>s+x.payout,0),Math.max(0,...hits.map(x=>x.payout)),...inside,g.filter(x=>x.actual.includes(1)&&x.actual.includes(2)).length,g.filter(x=>x.status==='settled'&&x.test.overlap).length];
 };
 const train=base.filter(x=>split(x)==='train');
 if(!train.length)return;
 const keys=Object.keys(train[0].screens);
 const rank=keys.map(k=>{
  const [,n,h]=summarize(train.filter(x=>x.screens[k]));
  // Wilson lower endpoint (z=1.96), require at least half the graded training races.
  const z=1.96,p=h/(n||1);
  const score=n?(p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n):0;
  return {k,n,score};
 }).filter(x=>x.n>=Math.max(10,summarize(train)[1]/2)).sort((a,b)=>b.score-a.score||b.n-a.n);
 const chosen=rank[0]?.k??'all';
 for(const k of ['all',...keys]){
  const group=base.filter(x=>k==='all'||x.screens[k]);
  const summary=Object.fromEntries(['train','late','forward'].map(p=>[p,summarize(group.filter(x=>split(x)===p))]));
  const closed=group.filter(x=>split(x)!=='forward');
  console.log('AXIS_SCREEN3456 '+JSON.stringify({k,chosen:k===chosen,...summary,full:summarize(closed),extra:summarize(closed.filter(x=>!x.test.overlap))}));
 }
}
// Independently test boat 1 retention on a locked morning sample. No actual course inputs.
function retainOne(m,b,rows,orders,base,now){
 const d=Date.parse(m.deadlineAt),t=Date.parse(b?.capturedAt);
 const valid=b?.date===m.date&&b.venue===m.venue&&b.race===m.race&&Date.parse(b.deadlineAt)===d&&
  t>Date.parse(m.capturedAt)&&t<=now&&t<d&&d-t<=900000;
 const six=x=>x?.verified===true&&Array.isArray(x.rows)&&x.rows.map(r=>r.boat).sort().join('')==='123456';
 const start=valid&&six(b.start)&&b.start.rows.map(x=>x.course).sort().join('')==='123456'?b.start.rows:null;
 const ex=valid&&six(b.exhibition)&&b.exhibition.rows.every(x=>Number.isFinite(x.exhibitionTime)&&x.exhibitionTime>=5&&x.exhibitionTime<=9)?b.exhibition.rows:null;
 const times=start?.map(x=>{
  const avg=rows.find(r=>r.boat===x.boat).avg,s=x.startTiming;
  const st=typeof s==='string'&&s.startsWith('F')?avg:s;
  return {boat:x.boat,v:Number.isFinite(st)&&st>=0&&st<=.5?Math.round(100*(2*avg+st)):NaN};
 });
 const top=(a,k)=>a.filter(x=>x[k]<a.find(r=>r.boat===1)[k]).length<3;
 const speed=ex?top(ex,'exhibitionTime'):null,quick=times?.every(x=>Number.isFinite(x.v))?top(times,'v'):null;
 const inside=start?.find(x=>x.boat===1)?.course===1;
 const signals={speed,quick,both:speed!==null&&quick!==null?inside&&(speed||quick):null};
 const pos=i=>orders.filter(x=>x[i]===1&&!x.includes(2)).slice(0,2);
 const plans={base,third:[...base.slice(0,8),...pos(2)],second:[...base.slice(0,8),...pos(1)],
  cover:[...base.slice(0,6),...pos(1),...pos(2)],win:[...base.slice(0,8),...pos(0)]};
 for(const tickets of Object.values(plans))assert(tickets.length===10&&new Set(tickets.map(String)).size===10);
 return {signals,plans,route:outerRoute(inside,speed,quick)};
}
// Fixed before settlement. U = insufficient exhibition data, retain the morning ten.
function outerRoute(inside,speed,quick){
 if(speed===null||quick===null)return 'U';
 if(inside&&speed&&quick)return 'C';
 return speed||quick?'B':'A';
}
function reportOuterRoutes(list){
 const settled=list.filter(x=>x.ret&&x.status==='settled');
 const win=(x,k)=>x.ret.plans[k].some(t=>String(t)===String(x.actual));
 const ab=x=>x.ret.route==='B'?'third':'base';
 function stat(a,choose){
  const hits=a.filter(x=>win(x,choose(x)));
  return [a.length,hits.length,hits.reduce((s,x)=>s+x.payout,0),Math.max(0,...hits.map(x=>x.payout)),a.filter(x=>x.actual[0]===1).length];
 }
 for(const [name,a] of Object.entries({
  past:settled.filter(x=>x.tags.bottom2&&x.day<='20261220'),
  early:settled.filter(x=>x.tags.bottom2&&x.day<'20261212'),
  late:settled.filter(x=>x.tags.bottom2&&x.day>='20261212'&&x.day<='20261220'),
  forward:settled.filter(x=>x.tags.bottom2&&x.day>'20261220'),
  wider:settled.filter(x=>!x.tags.bottom2&&x.tags.top3&&x.day<='20261220')
 })){
  const group=k=>a.filter(x=>x.ret.route===k);
  const kept=a.filter(x=>x.ret.route!=='C');
  const fixed=s=>stat(s,()=> 'base'),third=s=>stat(s,()=> 'third');
  const by=Object.fromEntries(['A','B','C','U'].map(k=>[k,fixed(group(k))]));
  assert.equal(Object.values(by).reduce((n,v)=>n+v[0],0),a.length);
  const gains=group('B').filter(x=>win(x,'third')&&!win(x,'base')).length;
  const losses=group('B').filter(x=>!win(x,'third')&&win(x,'base')).length;
  const abc=stat(kept,ab);
  assert.equal(abc[1],fixed(a)[1]-by.C[1]+gains-losses);
  console.log('AXIS_ROUTE3456 '+JSON.stringify({name,by,base:fixed(a),third:third(a),ab:stat(a,ab),abc,
   known:stat(kept.filter(x=>x.ret.route!=='U'),ab),gains,losses,cThird:third(group('C'))}));
 }
}
function reportRetain(list){
 const rows=list.filter(x=>x.ret&&x.status==='settled');
 function summary(a){
  const pos=[0,1,2].map(i=>a.filter(x=>x.actual[i]===1).length);
  const out={};
  for(const k of ['base','third','second','cover','win','conditional']){
   const wins=a.filter(x=>x.ret.plans[k==='conditional'?(x.ret.signals.both?'cover':'base'):k].some(t=>String(t)===String(x.actual)));
   out[k]=[wins.length,wins.reduce((s,x)=>s+x.payout,0),Math.max(0,...wins.map(x=>x.payout))];
  }
  return {n:a.length,pos,out};
 }
 const past=rows.filter(x=>x.day<='20261220');
 for(const [name,a] of Object.entries({past,early:past.filter(x=>x.day<'20261212'),late:past.filter(x=>x.day>='20261212'),forward:rows.filter(x=>x.day>'20261220')})){
  const signals={};
  for(const k of ['speed','quick','both'])signals[k]=[true,false,null].map(v=>{
   const s=a.filter(x=>x.ret.signals[k]===v);
   return [s.length,s.filter(x=>x.actual.includes(1)).length,s.filter(x=>x.match).length];
  });
  console.log('AXIS_RETAIN '+JSON.stringify({name,...summary(a),signals}));
 }
 for(const v of [true,false,null])console.log('AXIS_RETAIN '+JSON.stringify({both:v,...summary(past.filter(x=>x.ret.signals.both===v))}));
}
function outer3456Card(w,state,day,at,history,before,now){
 const picks=[];
 for(const group of Map.groupBy(state?.records??[],r=>r.venue+':'+r.race).values()){
  const m=group[0],ts=Date.parse(m.capturedAt);
  if(group.length!==1||!w.validSavedMorningRecord(m,day)||!(ts>=at-3600000&&ts<at&&Date.parse(m.deadlineAt)>at+120000))continue;
  const rows=w.axisFavoriteLayout(m)?.rows;
  if(!rows)continue;
  const inner=rows.filter(x=>x.boat<=2),outer=rows.filter(x=>x.boat>=3);
  const top3=rows.slice(0,3).every(x=>x.boat>=3),bottom2=inner[0].rank===5;
  const fast=outer.filter(x=>Math.round(x.avg*100)+2<=Math.min(...inner.map(y=>Math.round(y.avg*100)))).length>=2;
  const edge=outer[2].win>inner[0].win&&outer[2].win>inner[1].win;
  const tags={all:true,top3,bottom2,top3Fast:top3&&fast,top3Win:top3&&edge,top3Lead34:top3&&rows[0].boat<=4,outerPair:rows[1].boat>=3&&rows[0].boat>=3};
  const test=top3?chaos3456(w,m,day,at,history,rows):null;
  const id=m.venue+':'+m.race,b=before?.records?.[id]??before?.partialRecords?.[id];
  const ret=test?retainOne(m,b,rows,test.orders,test.plans.ability,now):null;
  picks.push({m,tags,test,ret,screens:bottom2?outerScreens(rows,m.raceCard.statsByBoat):null});
 }
 return picks;
}
function log3456(list){
 for(const [mode,items] of Object.entries({full:list,early:list.filter(x=>x.day<'20261212'),late:list.filter(x=>x.day>='20261212')})){
  const out={};
  for(const tag of Object.keys(list[0]?.tags??{})){
   const picked=items.filter(x=>x.tags[tag]),graded=picked.filter(x=>x.status==='settled'),matches=graded.filter(x=>x.match);
   out[tag]=[picked.length,graded.length,matches.length,new Set(matches.map(x=>x.day)).size];
  }
  console.log('AXIS_3456 '+JSON.stringify({mode,out}));
 }
}
async function morningFieldAudit(kv,w){
 const four=[];
 const now=Date.now(),hist=[],daily=[],out={},today=new Date(now+32400000).toISOString().slice(0,10).replaceAll('-','');
 const read=async key=>JSON.parse(await kv.get(key)||'null');
 let history={};
 const tally=list=>{
  const good=list.filter(v=>v.status==='settled');
  return [list.length,good.length,good.filter(v=>v.hit).length,good.reduce((s,v)=>s+v.paid,0),list.filter(v=>v.status==='excluded').length,good.filter(v=>v.oldHit).length,good.reduce((s,v)=>s+v.oldPaid,0)];
 };
 for(let i=0;i<=31;i++){
  const at=Date.UTC(2026,11,i),day=new Date(at).toISOString().slice(0,10).replaceAll('-','');
  if(at>now)break;
  const state=await read('morning:'+day);
  if(state)assert.equal(state.date,day);
  const study=[],pool=i?morningPool(w,state,day,at,history,day<today,study):[];
  const variants=lockSelection(study);
  assert(hist.every(v=>v.features.day<day));
  const selected=chooseMorning(pool,hist);
  const outerCards=i?outer3456Card(w,state,day,at,history,await read('before-archive:v1:'+day),now):[];
  // No result archive is passed to either selector. Never replace excluded or pending races.
  const archive=await read('result-archive:v1:'+day);
  if(i)logSelection(w,day,study,variants,archive,now);
  for(const {m,tags,test,screens,ret} of outerCards){
   const q=w.axisNewResearchSettlement({order:[],orders:[]},m,archive,day,now);
   four.push({day,tags,test,screens,ret,actual:q.actual,payout:q.payout,status:q.status,match:q.status==='settled'&&q.actual.length===3&&q.actual.every(b=>b>=3&&b<=6)});
  }
  history={};
  for(const r of state?.records??[]){
   const q=w.axisNewResearchSettlement({order:[],orders:[]},r,archive,day,now);
   if(q?.status!=='settled')continue;
   const [a,b,c]=q.actual,z=history[a+'-'+b]??={n:0,third:{}};
   z.n++;z.third[c]=(z.third[c]||0)+1;
  }
  if(!i)continue;
  for(const v of pool){
   const q=w.axisNewResearchSettlement({order:v.tickets[0],orders:v.tickets},v.row,archive,day,now);
   v.status=q.status;
   if(q.status!=='settled')continue;
   v.hit=v.tickets.some(t=>String(t)===String(q.actual));v.paid=v.hit?q.payout:0;
   v.oldHit=v.base.some(t=>String(t)===String(q.actual));v.oldPaid=v.oldHit?q.payout:0;
   hist.push(v);
  }
  for(const {features:{venue,race},status} of selected.light){
   if(day>=today||status==='settled'||status==='excluded')continue;
   const key=venue+':'+race,f=archive?.records?.[key],e=archive?.exclusions?.[key];
   const same=x=>x.date===day&&x.venue===venue&&x.race===race;
   const reason=archive?.date!==day?'archive_missing_or_mismatch':e&&f?'conflict':
    (e&&!same(e)||f&&!same(f))?'identity':!f?'no_record':f.verified!==true?'unverified':
    f.refundStatus!=='none'?'refund_unknown':!Array.isArray(f.finishOrder)||f.finishOrder.length!==6||
    new Set(f.finishOrder).size!==6||!f.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?'finish_invalid':'payout_invalid';
   console.log('AXIS_AM_DIAG '+JSON.stringify({day,venue,race,status,reason}));
  }
  daily.push([day,pool.length,...tally(selected.light)]);
  for(const [mode,list] of Object.entries(selected))(out[mode]??=[]).push(...list);
 }
 for(const [mode,list] of Object.entries(out)){
  const closed=list.filter(v=>v.features.day<='20261220'),late=closed.filter(v=>v.features.day>='20261212');
  const by=(rows,key)=>Object.fromEntries([...Map.groupBy(rows,v=>v.features[key])].map(([k,a])=>[k,tally(a)]));
  console.log('AXIS_AM_CHECK '+JSON.stringify({mode,base:tally(closed),late:tally(late),fixed:tally(closed.filter(v=>v.features.day>='20261219')),forward:tally(list.filter(v=>v.features.day>'20261220')),cats:by(closed,'k'),venues:mode==='light'?by(closed,'venue'):undefined}));
 }
 reportOuterRoutes(four);
 reportRetain(four.filter(x=>x.tags.bottom2));
 screenReport(four);
 const closedFour=four.filter(x=>x.day<='20261220');
 log3456(closedFour);
 reportChaos3456(closedFour);
 console.log('AXIS_AM_DAYS '+JSON.stringify(daily));
}

async function auditJointFavoritePatterns(kv,w){
 const {axisJointFavoritePatternSelect,axisJointFavoritePatternAudit}=await import('./axis6-joint-favorite-integration.mjs');
 const {axisJointPriorFromKV}=await import('./axis6-joint-prior-kv.mjs');
 const cache=new Map(),read={async get(k){if(!cache.has(k))cache.set(k,await kv.get(k));return cache.get(k);}};
 const today=new Date(Date.now()+32400000).toISOString().slice(0,10).replaceAll('-','');
 const totals=new Map(),days=[],splits={train:{},test:{}};
 for(let d=1;d<=31;d++){
  const date='202612'+String(d).padStart(2,'0');if(date>today)break;
  const state=JSON.parse(await read.get('morning:'+date)||'null');
  if(state?.date!==date||!Array.isArray(state.records)){days.push({date,status:'missing_morning'});continue;}
  const history=await axisJointPriorFromKV(read,date);
  if(!history?.coverage){days.push({date,status:'missing_prior'});continue;}
  const at=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00');
  const records=state.records.filter(r=>w.validSavedMorningRecord(r,date));
  const selection=axisJointFavoritePatternSelect(records,date,at,history.prior,w.axisFavoriteLayout,w.axisMain15D);
  const archive=JSON.parse(await read.get('result-archive:v1:'+date)||'null');
  const settlements={};
  for(const p of selection.rows){
   const row=records.find(r=>r.venue===p.venue&&r.race===p.race);
   const q=w.axisNewResearchSettlement(p,row,archive,date,Date.now());
   const key=date+':'+p.venue+':'+p.race;
   if(q.status==='excluded')settlements[key]={excluded:true};
   else if(q.status==='settled')settlements[key]={verified:true,refundStatus:'none',finishOrder:q.actual,payouts:[{combination:q.actual.join('-'),yen:q.payout}]};
  }
  const metrics=axisJointFavoritePatternAudit(selection,settlements);
  const bands={}, prospective={}, traitDaily={coverage:{eligible:0,grade:0,course:0,both:0,prior:0},methods:{},common:{},priorCommon:{}};
  const counts=new Map();for(const row of records){const k=row.venue+':'+row.race;counts.set(k,(counts.get(k)||0)+1);}
  for(const row of records){
   if(counts.get(row.venue+':'+row.race)!==1||row.collectionPhase!=='morning_08'||!Number.isFinite(Date.parse(row.capturedAt))||!(Date.parse(row.capturedAt)<Date.parse(row.deadlineAt)))continue;
   const f=archive?.date===date?archive.records?.[row.venue+':'+row.race]:null;
   const q=w.axisNewResearchSettlement({order:[1,2,3]},row,archive,date,Date.now());
   if(q.status!=='settled')continue;
   const band=q.payout<2000?'under_2000':q.payout<4000?'2000_3999':q.payout<6000?'4000_5999':q.payout<8000?'6000_7999':'8000_plus';
   const b=bands[band]??={n:0,boats:{},evaluationRanks:{},scenarioRanks:{},simple:{}};
   b.n++;
   const add=(obj,key)=>{obj[key]=(obj[key]||0)+1;};
   add(b.boats,q.actual.join('-'));
   b.shapes??={};b.venues??={};b.winner??={};b.adjacent??={};
   add(b.venues,String(row.venue));
   add(b.winner,String(q.actual[0]));
   add(b.shapes,'outer_4to6_count_'+q.actual.filter(x=>x>=4).length);
   add(b.shapes,'inner_1to2_count_'+q.actual.filter(x=>x<=2).length);
   add(b.shapes,'boat1_'+(q.actual.includes(1)?'place_'+(q.actual.indexOf(1)+1):'absent'));
   add(b.shapes,'adjacent_finish_pairs_'+[[0,1],[0,2],[1,2]].filter(([i,j])=>Math.abs(q.actual[i]-q.actual[j])===1).length);
   const scores=new Map(row.rankedScores.map(x=>[x.boat,x.score]));
   for(let x=1;x<6;x++)if(Math.abs(scores.get(x)-scores.get(x+1))<=5){
    add(b.adjacent,'similar_pair_'+x+'_'+(x+1));
    if(q.actual[0]===x+1)add(b.adjacent,'outer_winner_'+x+'_'+(x+1));
    if(q.actual.includes(x)&&q.actual.includes(x+1))add(b.adjacent,'both_placed_'+x+'_'+(x+1));
   }
   const ranked=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
   add(b.evaluationRanks,q.actual.map(x=>ranked.findIndex(y=>y.boat===x)+1).join('-'));
   const scenarios=row.morningNewResearch?.scenarioOrders;
   if(Array.isArray(scenarios)&&scenarios.length===120&&new Set(scenarios.map(String)).size===120&&scenarios.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(x=>Number.isInteger(x)&&x>=1&&x<=6))){
    const pos=scenarios.findIndex(o=>String(o)===String(q.actual))+1;
    if(pos>0)add(b.scenarioRanks,String(Math.floor((pos-1)/10)*10+1));
    b.rankWindowN=(b.rankWindowN||0)+1;
    const gap=ranked[0].score-ranked[1].score;
    const features=['leader_'+(ranked[0].boat<=2?'inner':ranked[0].boat<=4?'middle':'outer'),'gap_'+(gap<=5?'close':gap<=10?'medium':'wide'),'outer_top2_'+ranked.slice(0,2).filter(x=>x.boat>=4).length];
    for(const feature of features){
     const m=prospective[feature]??={n:0,high:0,windows:Array.from({length:12},()=>({hit:0,payout:0}))};
     m.n++;m.high+=Number(q.payout>=2000);
     if(pos>0){const w=m.windows[Math.floor((pos-1)/10)];w.hit++;w.payout+=q.payout;}
    }
    b.featureWindows??={};
    for(const feature of features){
     const m=b.featureWindows[feature]??={n:0,windows:Array(12).fill(0)};m.n++;if(pos>0)m.windows[Math.floor((pos-1)/10)]++;
    }
    b.rankWindows??={};
    for(let start=0;start<=110;start+=10){
     const key=(start+1)+'_'+(start+10),m=b.rankWindows[key]??={n:0,hit:0};m.n++;m.hit+=Number(pos>start&&pos<=start+10);
    }
   }
   if(Array.isArray(scenarios)&&scenarios.length===120&&new Set(scenarios.map(String)).size===120&&scenarios.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(x=>Number.isInteger(x)&&x>=1&&x<=6))&&ranked.length===6&&ranked.every(x=>Number.isFinite(x.score))){
    const gap=ranked[0].score-ranked[1].score;
    const outer=ranked.slice(0,2).filter(x=>x.boat>=4).length;
    const closePairs=[1,2,3,4,5].filter(x=>Math.abs(scores.get(x)-scores.get(x+1))<=5).length;
    const features=['all','venue_'+row.venue,'leader_'+ranked[0].boat,'outer_'+outer,'gap_'+(gap<=5?'close':gap<=10?'medium':'wide'),'adjacent_'+closePairs,'leader_'+ranked[0].boat+'_outer_'+outer,'outer_'+outer+'_gap_'+(gap<=5?'close':gap<=10?'medium':'wide')];
    const methods={};
    for(const [name,start] of Object.entries({main:0,hole:3,chaos:9})){
     const orders=scenarios.slice(start,start+10);
     methods[name]=+orders.some(o=>String(o)===String(q.actual));
    }
    const base=row.morningNewResearch?.favorite?.orders;
    if(Array.isArray(base)&&base.length===10&&new Set(base.map(String)).size===10)methods.existing=+base.some(o=>String(o)===String(q.actual));
    const input=Array.from({length:6},(_,i)=>{const b=row.raceCard?.statsByBoat?.find(x=>Number(x.boat)===i+1);const rid=b?.racerId??row.raceCard?.racers?.find(x=>Number(x.boat)===i+1)?.racerId;const g=globalThis.axisHistoricalGrades?.[date]?.[String(rid)];return [b?.nationwide?.winRate,b?.averageST,b?.motor?.secondPlaceRate,({A1:3,A2:2,B1:1,B2:0})[typeof g==='string'?g:g?.grade]];});
    const valid=j=>input.every(v=>Number.isFinite(v[j])&&(j===3||v[j]>0));
    const gradeOK=valid(3),sixOK=valid(0)&&valid(1),motorOK=valid(2);
    const grade=input.map(v=>v[3]),six=input.map(([w,t])=>(w>=7?3:w>=5.5?2:w>=4?1:0)+(t<.14?3:t<.17?2:t<.20?1:0));
    const nine=six.map((v,i)=>v+(input[i][2]>=45?3:input[i][2]>=35?2:input[i][2]>=25?1:0));
    const models={};if(gradeOK)models.grade=grade;if(sixOK)models.six=six;if(sixOK&&gradeOK)models.sixGrade=six.map((v,i)=>v+grade[i]);if(sixOK&&motorOK)models.nine=nine;if(sixOK&&motorOK&&gradeOK){models.twelve=nine.map((v,i)=>v+grade[i]);models.gradeDouble=nine.map((v,i)=>v+2*grade[i]);}
    const norm=(j,reverse=false)=>{if(!valid(j))return null;const v=input.map(x=>x[j]),lo=Math.min(...v),hi=Math.max(...v);return v.map(x=>hi===lo?.5:reverse?(hi-x)/(hi-lo):(x-lo)/(hi-lo));};
    const N=norm(0),S=norm(1,true),M=norm(2),F=N&&M?N.map((v,i)=>(v+M[i])/2):null;
    const patterns={national:[N,N,N],motor:[M,M,M],A:[N,N,M],G:[M,S,N],E:[F,F,F]};
    const corrected={};
    for(const [label,points] of Object.entries(models))for(const weights of [[3,2,1],[5,2,1],[1,2,3]])for(const [pattern,values] of Object.entries(patterns)){
     if(values.some(v=>!v))continue;
     const rankedOrders=scenarios.map(o=>({o,s:o.reduce((sum,b,j)=>sum+weights[j]*points[b-1],0),t:o.reduce((sum,b,j)=>sum+weights[j]*values[j][b-1],0)})).sort((x,y)=>y.s-x.s||y.t-x.t||String(x.o).localeCompare(String(y.o))).map(x=>x.o);
     for(const [name,start] of Object.entries({main:0,hole:3,chaos:9})){
      const key=[name,label,weights.join(''),pattern].join('_'),orders=rankedOrders.slice(start,start+10),original=scenarios.slice(start,start+10),keys=new Set(original.map(String)),incoming=orders.filter(o=>!keys.has(String(o)));
      corrected[key]=+orders.some(o=>String(o)===String(q.actual));
      for(const count of [1,2,3]){const swapped=incoming.length>=count?[...original.slice(0,10-count),...incoming.slice(0,count)]:original;corrected[key+'_swap'+count]=+swapped.some(o=>String(o)===String(q.actual));}
     }
    }
    const exclusion={};
    for(const [name,skip] of Object.entries({hole:1,chaos:2})){
     const blocked=new Set(ranked.slice(0,skip).map(x=>x.boat));
     const allowed=o=>!blocked.has(o[0]);
     const base=scenarios.filter(allowed).slice(0,10);
     exclusion[name+'_base']=+base.some(o=>String(o)===String(q.actual));
     for(const [label,points] of Object.entries(models))for(const weights of [[3,2,1],[5,2,1],[1,2,3]])for(const [pattern,values] of Object.entries(patterns)){
      if(values.some(v=>!v))continue;
      const orders=scenarios.filter(allowed).map(o=>({o,s:o.reduce((sum,b,j)=>sum+weights[j]*points[b-1],0),t:o.reduce((sum,b,j)=>sum+weights[j]*values[j][b-1],0)})).sort((x,y)=>y.s-x.s||y.t-x.t||String(x.o).localeCompare(String(y.o))).slice(0,10).map(x=>x.o);
      const key=[name,label,weights.join(''),pattern].join('_');
      exclusion[key]=+orders.some(o=>String(o)===String(q.actual));
      const keys=new Set(base.map(String)),incoming=orders.filter(o=>!keys.has(String(o)));
      for(const count of [1,2,3]){const swapped=incoming.length>=count?[...base.slice(0,10-count),...incoming.slice(0,count)]:base;exclusion[key+'_swap'+count]=+swapped.some(o=>String(o)===String(q.actual));}
     }
    }
    const placement={};
    const aBoat=ranked[0].boat,bBoat=ranked[1].boat;
    const shape=o=>o.map(b=>b===aBoat?'A':b===bBoat?'B':'X').join('');
    for(const [name,skip] of Object.entries({hole:1,chaos:2})){
     const blocked=new Set(ranked.slice(0,skip).map(x=>x.boat));
     const pool=scenarios.filter(o=>!blocked.has(o[0]));
     const shapes=[...new Set(pool.map(shape))];
     const rules=Object.fromEntries(shapes.map(k=>[k,o=>shape(o)===k]));
     Object.assign(rules,{both:o=>shape(o).includes('A')&&shape(o).includes('B'),onlyA:o=>shape(o).includes('A')&&!shape(o).includes('B'),onlyB:o=>shape(o).includes('B')&&!shape(o).includes('A'),neither:o=>!shape(o).includes('A')&&!shape(o).includes('B'),atLeastOne:o=>shape(o).includes('A')||shape(o).includes('B')});
     for(const [key,rule] of Object.entries(rules)){
      const candidates=pool.filter(rule),orders=candidates.slice(0,10);
      const filled=[...orders,...pool.filter(o=>!orders.some(x=>String(x)===String(o)))].slice(0,10);
      placement[name+'_'+key]={n:orders.length,hit:+orders.some(o=>String(o)===String(q.actual)),filledHit:+filled.some(o=>String(o)===String(q.actual))};
     }
    }
    const allocation={};
    const layouts=[[4,3,3,0,0],[2,4,4,0,0],[2,2,6,0,0],[2,2,2,2,2]];
    const labels=['XAB','XXB','XAX','XBA','XBX'];
    for(const [name,skip] of Object.entries({hole:1,chaos:2})){
     const blocked=new Set(ranked.slice(0,skip).map(x=>x.boat));
     const pool=scenarios.filter(o=>!blocked.has(o[0]));
     const variants={base:pool};
     for(const [label,points] of Object.entries(models)){
      if(!['six','sixGrade','gradeDouble'].includes(label))continue;
      variants[label]=pool.map(o=>({o,s:o.reduce((sum,b,j)=>sum+[3,2,1][j]*points[b-1],0)})).sort((a,b)=>b.s-a.s).map(x=>x.o);
     }
     for(const [variant,ordered] of Object.entries(variants))for(const [i,layout] of layouts.entries()){
      const orders=labels.flatMap((k,j)=>ordered.filter(o=>shape(o)===k).slice(0,layout[j]));
      if(orders.length!==10)continue;
      allocation[name+'_'+variant+'_'+(i+1)]=+orders.some(o=>String(o)===String(q.actual));
     }
    }
    console.log('AXIS_PLACEMENT_ALLOCATION_COMPARE '+JSON.stringify({date,venue:row.venue,race:row.race,payout:q.payout,allocation}));
    console.log('AXIS_TOP_TWO_PLACEMENT_COMPARE '+JSON.stringify({date,venue:row.venue,race:row.race,payout:q.payout,actualShape:shape(q.actual),placement}));
    if(process.env.AXIS_VERBOSE_ALL==='1')console.log('AXIS_WINNER_EXCLUSION_COMPARE '+JSON.stringify({date,venue:row.venue,race:row.race,payout:q.payout,features,baseline:methods,exclusion,actualWinnerRank:ranked.findIndex(x=>x.boat===q.actual[0])+1}));
    if(process.env.AXIS_VERBOSE_ALL==='1')console.log('AXIS_ALL_CORRECTED_COMPARE '+JSON.stringify({date,venue:row.venue,race:row.race,features,payout:q.payout,baseline:methods,complete:gradeOK&&sixOK&&motorOK,corrected}));
    console.log('AXIS_ALL_RACE_SELECTION_COMPARE '+JSON.stringify({date,venue:row.venue,race:row.race,features,methods,payout:q.payout}));
   }
   const stats=row.raceCard?.statsByBoat;
   if(!Array.isArray(stats)||stats.length!==6)continue;
   const permutations=[1,2,3,4,5,6].flatMap(a=>[1,2,3,4,5,6].filter(x=>x!==a).flatMap(c=>[1,2,3,4,5,6].filter(x=>x!==a&&x!==c).map(d=>[a,c,d])));
   const raceHits={};
   const compare=(name,score)=>{
    const top=permutations.slice().sort((a,b)=>score(b)-score(a)).slice(0,10);
    b.positions??={};const pos=b.positions[name]??={n:0,first:0,second:0,third:0};pos.n++;for(const [i,k] of ['first','second','third'].entries())pos[k]+=Number(top[0][i]===q.actual[i]);
    const m=b.simple[name]??={n:0,hit:0};m.n++;raceHits[name]=Number(top.some(o=>String(o)===String(q.actual)));m.hit+=raceHits[name];
   };
   const rankValue=new Map(ranked.map((x,i)=>[x.boat,6-i]));
   const motor=new Map(stats.map(x=>[x.boat,x.motor?.secondPlaceRate??x.motorSecondPlaceRate]));
   if([...motor.values()].every(v=>typeof v==='number'&&v>0&&v<=100))compare('motor_only',o=>motor.get(o[0])+.7*motor.get(o[1])+.4*motor.get(o[2]));
   compare('evaluation_only',o=>rankValue.get(o[0])*rankValue.get(o[1])*rankValue.get(o[2])+rankValue.get(o[0])*.01+rankValue.get(o[1])*.001);
   const st=new Map(stats.map(x=>[x.boat,x.averageST]));
   if([...st.values()].every(v=>typeof v==='number'&&v>0&&v<=.5))compare('average_st_only',o=>1/st.get(o[0])+0.7/st.get(o[1])+0.4/st.get(o[2]));
   const cs=row.courseStats;
   if(cs?.ready===true&&typeof cs.periodEnd==='string'&&cs.periodEnd.replace(/-/g,'')<date&&Array.isArray(cs.rows)&&cs.rows.length===6&&new Set(cs.rows.map(x=>x.boat)).size===6&&[1,2,3,4,5,6].every(x=>cs.rows.some(y=>y.boat===x))&&cs.rows.every(x=>x.status==='available'&&Array.isArray(x.rates)&&x.rates.length===3&&x.rates.every(v=>Number.isFinite(v)&&v>=0&&v<=100))){
    const rates=new Map(cs.rows.map(x=>[x.boat,x.rates]));
    compare('course_only',o=>rates.get(o[0])[0]*rates.get(o[1])[1]*rates.get(o[2])[2]);
   }
   const independent={};
   const gradeValues=new Map(stats.map(x=>{const rid=x.racerId??row.raceCard?.racers?.find(y=>Number(y.boat)===Number(x.boat))?.racerId;const g=globalThis.axisHistoricalGrades?.[date]?.[String(rid)];return [Number(x.boat),({A1:4,A2:3,B1:2,B2:1})[typeof g==='string'?g:g?.grade]];}));
   const gradeReady=gradeValues.size===6&&[1,2,3,4,5,6].every(i=>Number.isFinite(gradeValues.get(i)));
   const courseReady=Object.hasOwn(raceHits,'course_only');
   const cr=courseReady?new Map(cs.rows.map(x=>[x.boat,x.rates])):null;
   const runIndependent=(name,score)=>{const ordered=permutations.slice().sort((a,b)=>score(b)-score(a));independent[name]={orders:ordered.slice(0,15),hit:+ordered.slice(0,10).some(o=>String(o)===String(q.actual)),tie:score(ordered[9])===score(ordered[10])};};
   if(gradeReady)runIndependent('grade_only',o=>o.reduce((v,b,j)=>v+[3,2,1][j]*gradeValues.get(b),0));
   if(courseReady)runIndependent('course_only',o=>o.reduce((v,b,j)=>v*Math.max(.001,cr.get(b)[j]/100),1));
   if(gradeReady&&courseReady)for(const weight of [.25,.5,1,2])runIndependent('grade_course_'+weight,o=>o.reduce((v,b,j)=>v*Math.max(.001,cr.get(b)[j]/100)*Math.pow(gradeValues.get(b)/4,weight),1));
   // Research only: ten distinct permutations, without evaluation scores.
   const sequential=(o,rate)=>{
    let left=[1,2,3,4,5,6],v=1;
    for(const [j,boat] of o.entries()){
     const denom=left.reduce((sum,b)=>sum+rate(b,j),0);
     v*=rate(boat,j)/denom;left=left.filter(b=>b!==boat);
    }
    return v;
   };
   if(gradeReady&&courseReady){
    const rate=(b,j)=>Math.max(.001,cr.get(b)[j]/100)*Math.pow(gradeValues.get(b)/4,[.75,.5,.25][j]);
    runIndependent('grade_course_position',o=>o.reduce((v,b,j)=>v*rate(b,j),1));
    runIndependent('grade_course_conditional',o=>sequential(o,rate));
    const neighbor=(b,j)=>rate(b,j)*(j===0&&b>1?Math.exp((gradeValues.get(b)-gradeValues.get(b-1))/12):1);
    runIndependent('grade_course_neighbor',o=>sequential(o,neighbor));
   }
   const past=gradeReady&&w.AXIS_UNIFIED_PROFILE_SEED?priorCourses({...row,date},w.AXIS_UNIFIED_PROFILE_SEED):null;
   const hist=past?courseSample(past,50):null;
   const priorReady=!!hist&&hist.every(x=>x.runs>=3);
   if(priorReady){
    // Exact-place historical counts, strictly earlier dates, additive smoothing.
    const exact=(b,j)=>(hist[b-1].counts[j]+1)/(hist[b-1].runs+6);
    const gr=(b,j)=>exact(b,j)*Math.pow(gradeValues.get(b)/4,[.75,.5,.25][j]);
    runIndependent('prior_exact_only',o=>o.reduce((v,b,j)=>v*exact(b,j),1));
    runIndependent('prior_exact_grade',o=>o.reduce((v,b,j)=>v*gr(b,j),1));
    runIndependent('prior_exact_conditional',o=>sequential(o,gr));
   }
   const existing=row.morningNewResearch?.favorite?.orders;
   const baselineValid=Array.isArray(existing)&&existing.length===10&&new Set(existing.map(String)).size===10&&existing.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
   const tally=(target,name,v)=>{
    const m=target[name]??={n:0,hit:0,tie:0};m.n++;
    m.hit+=v.hit;m.tie+=Number(!!v.tie);
   };
   traitDaily.coverage.eligible++;traitDaily.coverage.grade+=Number(gradeReady);
   traitDaily.coverage.course+=Number(courseReady);traitDaily.coverage.both+=Number(gradeReady&&courseReady);
   traitDaily.coverage.prior+=Number(priorReady);
   if(baselineValid)independent.existing_favorite={hit:Number(existing.some(o=>String(o)==String(q.actual))),tie:false};
   for(const [k,v] of Object.entries(independent))tally(traitDaily.methods,k,v);
   if(gradeReady&&courseReady&&baselineValid)for(const [k,v] of Object.entries(independent))if(!k.startsWith('prior_'))tally(traitDaily.common,k,v);
   if(priorReady&&gradeReady&&courseReady&&baselineValid)for(const [k,v] of Object.entries(independent))tally(traitDaily.priorCommon,k,v);
   if(process.env.AXIS_VERBOSE_ALL==='1')console.log('AXIS_GRADE_TRAIT_INDEPENDENT '+JSON.stringify({date,venue:row.venue,race:row.race,payout:q.payout,gradeReady,courseReady,independent,actual:q.actual,baselineOrders:existing,baseline:Array.isArray(existing)&&existing.length===10?+existing.some(o=>String(o)===String(q.actual)):null}));

   const base=row.morningNewResearch?.favorite?.orders;
   if(Array.isArray(base)&&base.length===10){const m=b.simple.existing_favorite??={n:0,hit:0};m.n++;m.hit+=Number(base.some(o=>String(o)===String(q.actual)));}
   for(const scope of ['nationwide','local']){
    const vals=new Map(stats.map(x=>[x.boat,[x[scope]?.winRate,x[scope]?.secondPlaceRate,x[scope]?.thirdPlaceRate]]));
    if(![...vals.values()].every(a=>a.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)))continue;
    const score=o=>vals.get(o[0])[0]/10*vals.get(o[1])[1]/100*vals.get(o[2])[2]/100;
    compare(scope+'_position_product',score);
    compare(scope+'_position_conditional',o=>vals.get(o[0])[0]/10*Math.max(0,vals.get(o[1])[1]/100-vals.get(o[1])[0]/10)*Math.max(0,(vals.get(o[2])[2]-vals.get(o[2])[1])/100));
    const top=permutations.slice().sort((a,b)=>score(b)-score(a)).slice(0,10);
    const m=b.simple[scope]??={n:0,hit:0};m.n++;m.hit+=Number(top.some(o=>String(o)===String(q.actual)));
   }
   const fusionRates=new Map(stats.map(x=>[x.boat,{national:[x.nationwide?.winRate,x.nationwide?.secondPlaceRate,x.nationwide?.thirdPlaceRate],local:[x.local?.winRate,x.local?.secondPlaceRate,x.local?.thirdPlaceRate]}]));
   if([...fusionRates.values()].every(v=>[...v.national,...v.local].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0))){
    const f=(boat,scope,i)=>fusionRates.get(boat)[scope][i]/(i===0?10:100);
    compare('fusion_local_eval_national',o=>f(o[0],'local',0)*rankValue.get(o[1])/6*f(o[2],'national',2));
    compare('fusion_national_local_national',o=>f(o[0],'national',0)*f(o[1],'local',1)*f(o[2],'national',2));
    if(Object.hasOwn(raceHits,'course_only')){
     const cr=new Map(cs.rows.map(x=>[x.boat,x.rates]));
     compare('fusion_course_eval_local',o=>cr.get(o[0])[0]/100*rankValue.get(o[1])/6*f(o[2],'local',2));
     compare('fusion_course_national_local',o=>cr.get(o[0])[0]/100*f(o[1],'national',1)*f(o[2],'local',2));
    }
    const names=['fusion_local_eval_national','fusion_national_local_national','fusion_course_eval_local','fusion_course_national_local','evaluation_only','course_only'];
    if(Array.isArray(base)&&base.length===10&&names.every(name=>Object.hasOwn(raceHits,name))){
     raceHits.existing_favorite=Number(base.some(o=>String(o)===String(q.actual)));
     b.fusionCommon??={n:0,methods:{}};
     const gap=ranked[0].score-ranked[1].score;
     const features=['all','leader_'+ranked[0].boat,'outer_top2_'+ranked.slice(0,2).filter(x=>x.boat>=4).length,'gap_'+(gap<=5?'close':gap<=10?'medium':'wide')];
     const outerCount=ranked.slice(0,2).filter(x=>x.boat>=4).length;
     const gapBand=gap<=5?'close':gap<=10?'medium':'wide';
     features.push('joint_leader_'+ranked[0].boat+'_outer_'+outerCount,'joint_outer_'+outerCount+'_gap_'+gapBand);
     if(outerCount===2&&gapBand==='close'&&Array.isArray(base)&&base.length===10&&base.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3)){
      const e=b.favoriteMissAudit??={n:0,hit:0,sameBoats:0,onePositionWrong:0,twoPositionsWrong:0,threePositionsWrong:0,missingOneBoat:0,missingTwoBoats:0,missingThreeBoats:0,positionAbsent:[0,0,0]};
      e.n++;
      if(base.some(o=>String(o)===String(q.actual)))e.hit++;
      else{
       const overlap=Math.max(...base.map(o=>o.filter(x=>q.actual.includes(x)).length));
       const exact=Math.max(...base.map(o=>o.filter((x,i)=>x===q.actual[i]).length));
       if(overlap===3)e.sameBoats++;else e[['missingThreeBoats','missingTwoBoats','missingOneBoat'][overlap]]++;
       e[['threePositionsWrong','twoPositionsWrong','onePositionWrong'][exact]]++;
       for(let i=0;i<3;i++)e.positionAbsent[i]+=Number(!base.some(o=>o[i]===q.actual[i]));
      }
     }
     if(Array.isArray(base)&&base.length===10&&base.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3)){
      const e=b.favoriteMissAuditAll??={n:0,hit:0,sameBoats:0,sameBoatsFirstAbsent:0,onePositionWrong:0,twoPositionsWrong:0,threePositionsWrong:0,missingOneBoat:0,missingTwoBoats:0,missingThreeBoats:0,positionAbsent:[0,0,0]};
      e.n++;
      if(base.some(o=>String(o)===String(q.actual)))e.hit++;
      else{
       const overlap=Math.max(...base.map(o=>o.filter(x=>q.actual.includes(x)).length));
       const exact=Math.max(...base.map(o=>o.filter((x,i)=>x===q.actual[i]).length));
       if(overlap===3){e.sameBoats++;e.sameBoatsFirstAbsent+=Number(!base.some(o=>o[0]===q.actual[0]));}else e[['missingThreeBoats','missingTwoBoats','missingOneBoat'][overlap]]++;
       e[['threePositionsWrong','twoPositionsWrong','onePositionWrong'][exact]]++;
       for(let i=0;i<3;i++)e.positionAbsent[i]+=Number(!base.some(o=>o[i]===q.actual[i]));
      }
     }
     b.fusionFeatures??={};
     for(const feature of features){
      const c=b.fusionFeatures[feature]??={n:0,methods:{}};
      c.n++;
      for(const name of [...names,'existing_favorite']){const m=c.methods[name]??={hit:0,payout:0};m.hit+=raceHits[name];m.payout+=raceHits[name]*q.payout;}
     }
     b.fusionCommon.n++;
     for(const name of [...names,'existing_favorite']){const m=b.fusionCommon.methods[name]??={hit:0,payout:0};m.hit+=raceHits[name];m.payout+=raceHits[name]*q.payout;}
    }
   }
   if(Array.isArray(scenarios)&&scenarios.length===120&&new Set(scenarios.map(String)).size===120&&scenarios.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(x=>Number.isInteger(x)&&x>=1&&x<=6))&&ranked.slice(0,2).every(x=>x.boat>=4)){
    const cohort=prospective.outer_top2_2;
    if(Array.isArray(base)&&base.length===10)raceHits.existing_favorite=Number(base.some(o=>String(o)===String(q.actual)));
    const names=['course_only','evaluation_only','average_st_only','motor_only','nationwide_position_product','local_position_product','existing_favorite'];
    if(cohort&&names.every(name=>Object.hasOwn(raceHits,name))){
     const c=cohort.commonComparison??={n:0,methods:{}};
     c.n++;
     for(const name of names){const m=c.methods[name]??={hit:0,payout:0};m.hit+=raceHits[name];m.payout+=raceHits[name]*q.payout;}
    }
   }
   b.paired??={};
   for(const [name,hit] of Object.entries(raceHits))if(name!=='course_only'&&Object.hasOwn(raceHits,'course_only')){
    const p=b.paired[name]??={n:0,courseHit:0,otherHit:0,courseOnly:0,otherOnly:0};p.n++;p.courseHit+=raceHits.course_only;p.otherHit+=hit;p.courseOnly+=Number(raceHits.course_only&&!hit);p.otherOnly+=Number(hit&&!raceHits.course_only);
   }
  }
  const split=splits[d<=14?'train':'test'];
  for(const [key,m] of Object.entries(prospective)){
   const t=split[key]??={n:0,high:0,windows:Array.from({length:12},()=>({hit:0,payout:0}))};
   t.n+=m.n;t.high+=m.high;m.windows.forEach((v,i)=>{t.windows[i].hit+=v.hit;t.windows[i].payout+=v.payout;});
  }
  console.log('AXIS_GRADE_TRAIT_DAILY '+JSON.stringify({date,...traitDaily}));
  console.log('AXIS_PAYOUT_BAND_PROFILE '+JSON.stringify({date,bands,prospective}));
  const pairRaw=JSON.parse(await read.get('axis-pair-batch:v1:'+date)||'null');
  const trialRaw=JSON.parse(await read.get('g2-payout-trial:v1:'+date)||'null');
  const now=Date.now(),pair=w.axisPairBatchRead(pairRaw,records,date,now);
  const morning=w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
  const saved=pair&&trialRaw?w.axisFocusRead(trialRaw,date,morning,pair,records,now):null;
  const independent=Object.fromEntries(['A','B','C','D','E','F','union','multi'].map(k=>[k,{selected:0,n:0,hit:0,excluded:0,pending:0,missingRank:0}]));
  const top30Candidates=[];
  const mainIds=new Set((pair?.rows??[]).map(p=>p.venue+':'+p.race));
  for(const row of records){
   const stats=row.raceCard?.statsByBoat,points=row.rankedScores;
   const st=Array.from({length:6},(_,i)=>stats?.find(b=>Number(b.boat)===i+1)?.averageST);
   const scores=Array.from({length:6},(_,i)=>points?.find(b=>Number(b.boat)===i+1)?.score);
   const valid=st.every(v=>typeof v==='number'&&v>0&&v<=.5);
   const gap=valid?Math.round((st[0]-Math.min(...st))*100):Infinity;
   const flags={A:mainIds.has(row.venue+':'+row.race),B:gap===0,C:gap===0&&scores.every(Number.isFinite)&&scores[0]>=Math.max(...scores),D:gap<=1,E:gap<=1&&stats?.length===6&&stats.every(b=>Number(b.motor?.secondPlaceRate)>0),F:gap<=2};
   const keys=Object.keys(flags).filter(k=>flags[k]);if(!keys.length)continue;
   keys.push('union');if(Object.values(flags).filter(Boolean).length>=2)keys.push('multi');
   const fit=(flags.A?1:0)+(flags.B?2:flags.D?1:0)+(scores.every(Number.isFinite)&&scores[0]>=Math.max(...scores)?2:0)+(stats?.length===6&&stats.every(b=>Number(b.motor?.secondPlaceRate)>0)?1:0);
   const candidate={venue:row.venue,race:row.race,flags,fit,gap,scoreGap:scores.every(Number.isFinite)?scores[0]-Math.max(...scores.slice(1)):-Infinity,status:'missingRank',hit:0};top30Candidates.push(candidate);
   const rank=row.morningNewResearch?.scenarioOrders;
   const validRank=Array.isArray(rank)&&rank.length===120&&new Set(rank.map(String)).size===120&&rank.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
   for(const k of keys)independent[k].selected++;
   if(!validRank){for(const k of keys)independent[k].missingRank++;continue;}
   const pred={venue:row.venue,race:row.race,order:rank[0],orders:rank.slice(0,10)};
   const q=w.axisNewResearchSettlement(pred,row,archive,date,now);
   candidate.status=q.status;candidate.hit=Number(pred.orders.some(o=>String(o)===String(q.actual)));
   candidate.rankOrders=rank;
   candidate.payout=q.payout;
   candidate.racerIds=Array.from({length:6},(_,i)=>stats?.find(b=>Number(b.boat)===i+1)?.racerId??row.raceCard?.racers?.find(b=>Number(b.boat)===i+1)?.racerId??null);
   candidate.scoreInputs=Array.from({length:6},(_,i)=>{const b=stats?.find(b=>Number(b.boat)===i+1);return [b?.nationwide?.winRate,b?.averageST,b?.motor?.secondPlaceRate];});
   candidate.actual=q.actual;candidate.actualRank=rank.findIndex(o=>String(o)===String(q.actual))+1;
   candidate.firstBoatTickets=pred.orders.filter(o=>o[0]===1).length;
   candidate.st=st;candidate.scores=scores;
   for(const k of keys){const m=independent[k];if(q.status==='excluded')m.excluded++;else if(q.status!=='settled')m.pending++;else{m.n++;m.hit+=Number(pred.orders.some(o=>String(o)===String(q.actual)));}}
  }
  const top30=top30Candidates.sort((a,b)=>b.fit-a.fit||a.gap-b.gap||b.scoreGap-a.scoreGap||String(a.venue).localeCompare(String(b.venue))||Number(a.race)-Number(b.race)).slice(0,30);
  const fitVariants={
   current:c=>c.fit,
   stHeavy:c=>(c.flags.B?4:c.flags.D?1:0)+(c.scoreGap>=0?1:0)+(c.flags.A?1:0),
   scoreHeavy:c=>(c.scoreGap>=0?4:0)+(c.flags.B?2:c.flags.D?1:0)+(c.flags.A?1:0),
   equal:c=>Number(c.flags.B)+Number(c.scoreGap>=0)+Number(c.flags.A),
   noMotor:c=>c.fit-Number(c.flags.E),
   noSavedA:c=>c.fit-Number(c.flags.A),
   simpleST:c=>-c.gap
  };
  const variantResults={};
  for(const [name,score] of Object.entries(fitVariants)){
   const list=top30Candidates.slice().sort((a,b)=>score(b)-score(a)||a.gap-b.gap||b.scoreGap-a.scoreGap||String(a.venue).localeCompare(String(b.venue))||Number(a.race)-Number(b.race)).slice(0,30);
   variantResults[name]={selected:list.length,n:list.filter(c=>c.status==='settled').length,hit:list.filter(c=>c.status==='settled'&&c.hit).length};
  }
  console.log('AXIS_INDEPENDENT_FIT_VARIANTS '+JSON.stringify({date,variantResults}));
  console.log('AXIS_TOP30_MISS_AUDIT '+JSON.stringify({date,rows:top30.filter(c=>c.status==='settled').map(c=>({venue:c.venue,race:c.race,fit:c.fit,flags:c.flags,hit:c.hit,actual:c.actual,actualRank:c.actualRank,firstBoatTickets:c.firstBoatTickets,st:c.st,scores:c.scores}))}));
  const swaps={};
  for(const count of [10,9,8,7,6]){
   const m=swaps[count]={n:0,hit:0,gained:0,lost:0};
   for(const c of top30.filter(c=>c.status==='settled')){
    const orders=[...c.rankOrders.filter(o=>o[0]===1).slice(0,count),...c.rankOrders.filter(o=>o[0]!==1).slice(0,10-count)];
    const hit=Number(orders.some(o=>String(o)===String(c.actual)));
    m.n++;m.hit+=hit;m.gained+=Number(hit&&!c.hit);m.lost+=Number(!hit&&c.hit);
   }
  }
  console.log('AXIS_TOP30_SWAP '+JSON.stringify({date,swaps}));
  const conditionalSwaps={};
  const conditions={
   stNotFast:c=>!c.flags.B,
   scoreNotTop:c=>c.scores.every(Number.isFinite)&&c.scores[0]<Math.max(...c.scores.slice(1)),
   both:c=>!c.flags.B&&c.scores.every(Number.isFinite)&&c.scores[0]<Math.max(...c.scores.slice(1)),
   either:c=>!c.flags.B||(c.scores.every(Number.isFinite)&&c.scores[0]<Math.max(...c.scores.slice(1))),
   threeThreat:c=>c.st.every(v=>typeof v==='number'&&v>0)&&c.scores.every(Number.isFinite)&&c.st[2]<=c.st[1]&&c.st[2]<=c.st[0]&&c.scores[2]>=c.scores[1],
   fourThreat:c=>c.st.every(v=>typeof v==='number'&&v>0)&&c.scores.every(Number.isFinite)&&c.st[3]<=c.st[2]&&c.st[3]<=c.st[0]&&c.scores[3]>=c.scores[2]
  };
  for(const [name,test] of Object.entries(conditions))for(const k of [1,2,3]){
   const m=conditionalSwaps[name+':'+k]={n:0,triggered:0,hit:0,gained:0,lost:0};
   for(const c of top30.filter(c=>c.status==='settled')){
    const inner=c.rankOrders.filter(o=>o[0]===1),outer=c.rankOrders.filter(o=>o[0]!==1);
    const change=test(c)?k:0;
    const base=inner.slice(0,10).some(o=>String(o)===String(c.actual));
    const hit=[...inner.slice(0,10-change),...outer.slice(0,change)].some(o=>String(o)===String(c.actual));
    m.n++;m.triggered+=Number(change>0);m.hit+=Number(hit);m.gained+=Number(hit&&!base);m.lost+=Number(!hit&&base);
   }
  }
  console.log('AXIS_TOP30_CONDITIONAL_SWAP '+JSON.stringify({date,conditionalSwaps}));
  const coverage=top30.filter(c=>c.status==='settled').map(c=>({venue:c.venue,race:c.race,ids:c.racerIds,inputs:c.scoreInputs}));
  console.log('AXIS_SCORE_INPUT_COVERAGE '+JSON.stringify({date,n:coverage.length,completeIds:coverage.filter(c=>c.ids.every(v=>v!=null&&/^\d{4}$/.test(String(v)))).length,completeInputs:coverage.filter(c=>c.inputs.every(a=>a.every(v=>typeof v==='number'&&Number.isFinite(v)))).length}));
  // Historical grade comparison must use race-date registration mappings.
  const gradeAudit={n:0,missing:0,matched:0,baseline:0,nineFree:0,nineFixed:0,twelveFree:0,twelveFixed:0,paid:{}};
  const gradeMap=globalThis.axisHistoricalGrades?.[date]??{};
  const gradePoints={A1:3,A2:2,B1:1,B2:0};
  for(const c of top30.filter(c=>c.status==='settled')){
    if(!c.scoreInputs?.every(a=>a.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)))continue;
    const gp=c.racerIds.map(id=>{const g=gradeMap[String(id)];return gradePoints[typeof g==='string'?g:g?.grade];});
    gradeAudit.matched+=gp.filter(Number.isFinite).length;
    if(!gp.every(Number.isFinite)){gradeAudit.missing++;continue;}
    const nine=c.scoreInputs.map(([w,t,m])=>(w>=7?3:w>=5.5?2:w>=4?1:0)+(t<.14?3:t<.17?2:t<.20?1:0)+(m>=45?3:m>=35?2:m>=25?1:0));
    const twelve=nine.map((v,i)=>v+gp[i]);
    const picks=(p,f)=>{const score=o=>3*p[o[0]-1]+2*p[o[1]-1]+p[o[2]-1];return [...c.rankOrders].filter(o=>!f||o[0]===1).sort((a,b)=>score(b)-score(a)).slice(0,10);};
    const sets={baseline:c.rankOrders.slice(0,10),nineFree:picks(nine,false),nineFixed:picks(nine,true),twelveFree:picks(twelve,false),twelveFixed:picks(twelve,true)};
    for(const mask of [1,2,3,4,5,6,7]){
      for(const fixed of [false,true]){
        const key='mix'+mask+(fixed?'Fixed':'Free');
        const score=o=>o.reduce((sum,b,i)=>sum+(3-i)*((mask&(1<<i))?twelve:nine)[b-1],0);
        sets[key]=[...c.rankOrders].filter(o=>!fixed||o[0]===1).sort((a,b)=>score(b)-score(a)).slice(0,10);
        gradeAudit[key]??=0;
      }
    }
    for(const [label,p] of [['nine',nine],['twelve',twelve]]){
      for(const weight of [0.25,0.5,1,2]){
        const key='hybrid_'+label+'_'+weight;
        const ranked=c.rankOrders.slice(0,20).map((o,i)=>({o,i,s:i-weight*(3*p[o[0]-1]+2*p[o[1]-1]+p[o[2]-1])}));
        sets[key]=ranked.sort((a,b)=>a.s-b.s||a.i-b.i).slice(0,10).map(x=>x.o);
        gradeAudit[key]??=0;
      }
    }
    gradeAudit.n++;
    const hits=Object.fromEntries(Object.entries(sets).map(([k,orders])=>[k,orders.some(o=>String(o)===String(c.actual))]));
    console.log('AXIS_GRADE_DISAGREEMENT '+JSON.stringify({date,actual:c.actual,payout:c.payout,baselineRank:c.rankOrders.findIndex(o=>String(o)===String(c.actual))+1,nine,twelve,gp,inputs:c.scoreInputs,hits}));
    for(const [k,orders] of Object.entries(sets))if(orders.some(o=>String(o)===String(c.actual))){gradeAudit[k]++;gradeAudit.paid[k]=(gradeAudit.paid[k]??0)+Number(c.payout||0);}
  }
  console.log('AXIS_TWELVE_POINT_AUDIT '+JSON.stringify({date,...gradeAudit}));
  const nineAudit={n:0,missing:0,baseline:0,free:0,fixed:0,payoutBaseline:0,payoutFree:0,payoutFixed:0};
  for(const c of top30.filter(c=>c.status==='settled')){
    if(!c.scoreInputs?.every(a=>a.every(v=>typeof v==='number'&&Number.isFinite(v))&&a[0]>0&&a[1]>0&&a[2]>0)){nineAudit.missing++;continue;}
    const points=c.scoreInputs.map(([w,t,m])=>(w>=7?3:w>=5.5?2:w>=4?1:0)+(t<.14?3:t<.17?2:t<.20?1:0)+(m>=45?3:m>=35?2:m>=25?1:0));
    const score=o=>3*points[o[0]-1]+2*points[o[1]-1]+points[o[2]-1];
    const ranked=[...c.rankOrders].sort((a,b)=>score(b)-score(a));
    const sets={baseline:c.rankOrders.slice(0,10),free:ranked.slice(0,10),fixed:ranked.filter(o=>o[0]===1).slice(0,10)};
    nineAudit.n++;
    for(const [k,orders] of Object.entries(sets))if(orders.some(o=>String(o)===String(c.actual))){nineAudit[k]++;nineAudit['payout'+k[0].toUpperCase()+k.slice(1)]+=Number(c.payout)||0;}
  }
  console.log('AXIS_NINE_POINT_AUDIT '+JSON.stringify({date,...nineAudit}));
  const innerVariants={};
  for(const name of ['baseline','scoreSecond','scoreThird','stSecond','stThird','balanced','reverseRank']){
   const m=innerVariants[name]={n:0,hit:0,gained:0,lost:0,stake:0,paid:0,payoutMissing:0,bands:[0,0,0,0,0]};
   for(const c of top30.filter(c=>c.status==='settled')){
    const inner=c.rankOrders.filter(o=>o[0]===1);
    const idx=new Map(inner.map((o,i)=>[o,i]));
    const valid=c.scores.every(Number.isFinite)&&c.st.every(v=>typeof v==='number'&&v>0&&v<=.5);
    const sr=b=>c.scores.filter(v=>v>c.scores[b-1]).length;
    const tr=b=>c.st.filter(v=>v<c.st[b-1]).length;
    const score=o=>{const i=idx.get(o);if(!valid)return i;switch(name){case 'scoreSecond':return i+2*sr(o[1]);case 'scoreThird':return i+2*sr(o[2]);case 'stSecond':return i+2*tr(o[1]);case 'stThird':return i+2*tr(o[2]);case 'balanced':return i+sr(o[1])+sr(o[2])+tr(o[1])+tr(o[2]);case 'reverseRank':return i+2*(idx.get(inner.find(p=>p[1]===o[2]&&p[2]===o[1]))??i);default:return i;}};
    const base=inner.slice(0,10).some(o=>String(o)===String(c.actual));
    const hit=inner.slice().sort((a,b)=>score(a)-score(b)||idx.get(a)-idx.get(b)).slice(0,10).some(o=>String(o)===String(c.actual));
    m.n++;m.hit+=Number(hit);if(Number.isFinite(c.payout)&&c.payout>0){m.stake+=1000;if(hit){m.paid+=c.payout;m.bands[c.payout<2000?0:c.payout<4000?1:c.payout<6000?2:c.payout<8000?3:4]++;}}else m.payoutMissing++;m.gained+=Number(hit&&!base);m.lost+=Number(!hit&&base);
   }
  }
  console.log('AXIS_TOP30_INNER_VARIANTS '+JSON.stringify({date,innerVariants}));
  const fitProfiles={};
  for(const [i,c] of top30Candidates.entries()){
   if(c.status!=='settled')continue;
   const band=i<10?'01-10':i<15?'11-15':i<20?'16-20':i<25?'21-25':i<30?'26-30':i<40?'31-40':'41+';
   for(const key of ['band:'+band,'fit:'+c.fit,'gap:'+c.gap,'scoreGap:'+(c.scoreGap>=5?'5+':c.scoreGap>=0?'0-5':'negative'),...Object.keys(c.flags).filter(k=>c.flags[k]).map(k=>'flag:'+k)]){
    const v=fitProfiles[key]??={n:0,hit:0};v.n++;v.hit+=c.hit;
   }
  }
  console.log('AXIS_INDEPENDENT_FIT_PROFILES '+JSON.stringify({date,fitProfiles}));
  const fitWindows=[10,15,20,25,30,40,50].map(limit=>{const rows=top30Candidates.slice(0,limit);return {limit,selected:rows.length,n:rows.filter(x=>x.status==='settled').length,hit:rows.filter(x=>x.status==='settled'&&x.hit).length,excluded:rows.filter(x=>x.status==='excluded').length,missingRank:rows.filter(x=>x.status==='missingRank').length,pending:rows.filter(x=>x.status!=='settled'&&x.status!=='excluded'&&x.status!=='missingRank').length};});
  console.log('AXIS_INDEPENDENT_FIT_WINDOWS '+JSON.stringify({date,fitWindows}));
  console.log('AXIS_INDEPENDENT_TOP30 '+JSON.stringify({date,selected:top30.length,n:top30.filter(x=>x.status==='settled').length,hit:top30.filter(x=>x.status==='settled'&&x.hit).length,excluded:top30.filter(x=>x.status==='excluded').length,missingRank:top30.filter(x=>x.status==='missingRank').length}));
  console.log('AXIS_INDEPENDENT_MAIN_SELECTION '+JSON.stringify({date,records:records.length,hasSavedA:!!pair,independent}));

  if(pair&&saved){
   const id=p=>p.venue+':'+p.race;
   const fusion=selection.rows.filter(p=>p.patterns.includes('strict')||(p.patterns.includes('balanced')&&p.patterns.includes('start'))||(p.patterns.includes('expanded')&&p.patterns.includes('ability')));
   const ids=new Set(fusion.map(id));
   for(const [name,list] of Object.entries({main:pair.rows,hole:saved.groups.single,chaos:saved.groups.combined})){
    // Compare frozen morning selection on identical settled races.
    const offset={main:0,hole:3,chaos:9}[name];
    const comparison={date,name,selected:list.length,excluded:0,pending:0,missingRank:0,n:0,oldHit:0,newHit:0,oldPay:0,newPay:0,stake:0};
    const abilityAudit={n:0,missing:0,methods:{}};
    const mainWindows={top10:0,rank5to14:0,rank5to15:0},mainHistogram=Array(120).fill(0),mainMisses=[],mainFeatures=[];
    for(const p of list){
     const pred=name==='main'?p:p.forecast,row=records.find(r=>id(r)===id(p));
     if(!row||!Array.isArray(pred?.orders)||pred.orders.length!==10){comparison.pending++;continue;}
     const q=w.axisNewResearchSettlement(pred,row,archive,date,now);
     if(q.status==='excluded'){comparison.excluded++;continue;}
     if(q.status!=='settled'){comparison.pending++;continue;}
     const a=row.morningNewResearch?.scenarioOrders;
     if(!Array.isArray(a)||a.length!==120||new Set(a.map(String)).size!==120||!a.every(o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6))){comparison.missingRank++;continue;}
     const old=pred.orders.some(o=>String(o)===String(q.actual)),fresh=a.slice(offset,offset+10).some(o=>String(o)===String(q.actual));
     const inputs=Array.from({length:6},(_,i)=>{const b=row.raceCard?.statsByBoat?.find(x=>Number(x.boat)===i+1);const rid=b?.racerId??row.raceCard?.racers?.find(x=>Number(x.boat)===i+1)?.racerId;const g=globalThis.axisHistoricalGrades?.[date]?.[String(rid)];return [b?.nationwide?.winRate,b?.averageST,b?.motor?.secondPlaceRate,({A1:3,A2:2,B1:1,B2:0})[typeof g==='string'?g:g?.grade]];});
     {
      const gradeOK=inputs.every(v=>Number.isFinite(v[3])),sixOK=inputs.every(v=>v.slice(0,2).every(x=>Number.isFinite(x)&&x>0)),motorOK=inputs.every(v=>Number.isFinite(v[2])&&v[2]>0);
      const grade=inputs.map(v=>v[3]),six=inputs.map(([w,t])=>(w>=7?3:w>=5.5?2:w>=4?1:0)+(t<.14?3:t<.17?2:t<.20?1:0));
      const nine=six.map((v,i)=>v+(inputs[i][2]>=45?3:inputs[i][2]>=35?2:inputs[i][2]>=25?1:0));
      const models={};if(gradeOK)models.grade=grade;if(sixOK)models.six=six;if(sixOK&&gradeOK)models.sixGrade=six.map((v,i)=>v+grade[i]);if(sixOK&&motorOK)models.nine=nine;if(sixOK&&motorOK&&gradeOK){models.twelve=nine.map((v,i)=>v+grade[i]);models.gradeDouble=nine.map((v,i)=>v+2*grade[i]);}
      const keys=new Set(pred.orders.map(String)),pool=[...pred.orders,...a.filter(o=>!keys.has(String(o))).slice(0,10)],methods={};
      for(const [label,points] of Object.entries(models))for(const mask of [1,2,4,7])for(const weight of [0.25,0.5,1,2]){
       const orders=pool.map((o,i)=>({o,i,s:i-weight*o.reduce((sum,b,j)=>sum+((mask&(1<<j))?(3-j)*points[b-1]:0),0)})).sort((x,y)=>x.s-y.s||x.i-y.i).slice(0,10).map(x=>x.o);
       methods[label+'_'+mask+'_'+weight]=+orders.some(o=>String(o)===String(q.actual));
      }
      // Independent full 120-order scoring; no saved rank in score or tie break.
      const independent={};
      for(const [label,points] of Object.entries(models)){
       for(const weights of [[3,2,1],[5,2,1],[1,2,3]]){
        const ranked=a.map(o=>({o,s:o.reduce((sum,b,j)=>sum+weights[j]*points[b-1],0)})).sort((x,y)=>y.s-x.s||String(x.o).localeCompare(String(y.o)));
        for(const start of [0,3,9]){
         const orders=ranked.slice(start,start+10).map(x=>x.o);
         independent[[label,weights.join(''),start].join('_')]={hit:+orders.some(o=>String(o)===String(q.actual)),overlap:orders.filter(o=>keys.has(String(o))).length,boundaryTie:ranked[start+9]?.s===ranked[start+10]?.s};
        }
       }
      }
      const tieMethods={};
      const local=Array.from({length:6},(_,i)=>row.raceCard?.statsByBoat?.find(x=>Number(x.boat)===i+1)?.local?.winRate);
      const tieVectors={national:inputs.map(v=>v[0]),st:inputs.map(v=>Number.isFinite(v[1])&&v[1]>0?-v[1]:NaN),motor:inputs.map(v=>v[2]),local};
      for(const [label,points] of Object.entries(models))for(const weights of [[3,2,1],[5,2,1],[1,2,3]])for(const [tie,values] of Object.entries(tieVectors)){
       if(!values.every(Number.isFinite)|| (tie!=='st'&&values.some(v=>v<=0)))continue;
       const ranked=a.map(o=>({o,s:o.reduce((sum,b,j)=>sum+weights[j]*points[b-1],0),t:o.reduce((sum,b,j)=>sum+weights[j]*values[b-1],0)})).sort((x,y)=>y.s-x.s||y.t-x.t||String(x.o).localeCompare(String(y.o)));
       for(const start of [0,3,9]){
        const orders=ranked.slice(start,start+10).map(x=>x.o);
        tieMethods[[label,weights.join(''),start,tie].join('_')]={hit:+orders.some(o=>String(o)===String(q.actual)),overlap:orders.filter(o=>keys.has(String(o))).length,boundaryTie:ranked[start+9].s===ranked[start+10].s&&Math.abs(ranked[start+9].t-ranked[start+10].t)<1e-9};
       }
      }
      const roleTieMethods={};
      const norm=(v,reverse=false)=>{if(!v.every(x=>Number.isFinite(x)&&x>0))return null;const lo=Math.min(...v),hi=Math.max(...v);return v.map(x=>hi===lo?0.5:reverse?(hi-x)/(hi-lo):(x-lo)/(hi-lo));};
      const N=norm(inputs.map(v=>v[0])),S=norm(inputs.map(v=>v[1]),true),M=norm(inputs.map(v=>v[2]));
      const blend=(x,y,r)=>x&&y?x.map((v,i)=>r*v+(1-r)*y[i]):null;
      const F50=blend(N,M,.5),F70=blend(N,M,.7),F30=blend(N,M,.3);
      const patterns={national:[N,N,N],motor:[M,M,M],st:[S,S,S],A:[N,N,M],B:[N,M,M],C:[M,N,N],D:[N,S,M],E:[F50,F50,F50],F:[N,M,S],G:[M,S,N],H:[S,N,M],fusion70:[F70,F70,F70],fusion30:[F30,F30,F30],roleFusion1:[N,F50,M],roleFusion2:[M,F50,N],roleFusion3:[F70,S,F30]};
      for(const [label,points] of Object.entries(models))for(const weights of [[3,2,1],[5,2,1],[1,2,3]])for(const [pattern,values] of Object.entries(patterns)){
       if(values.some(v=>!v))continue;
       const ranked=a.map(o=>({o,s:o.reduce((sum,b,j)=>sum+weights[j]*points[b-1],0),t:o.reduce((sum,b,j)=>sum+weights[j]*values[j][b-1],0)})).sort((x,y)=>y.s-x.s||y.t-x.t||String(x.o).localeCompare(String(y.o)));
       for(const start of [0,3,9]){
        const orders=ranked.slice(start,start+10).map(x=>x.o);
        roleTieMethods[[label,weights.join(''),start,pattern].join('_')]={hit:+orders.some(o=>String(o)===String(q.actual)),overlap:orders.filter(o=>keys.has(String(o))).length,boundaryTie:ranked[start+9].s===ranked[start+10].s&&Math.abs(ranked[start+9].t-ranked[start+10].t)<1e-9,orders};
       }
      }
      const actualKey=String(q.actual);
      const actualParts=actualKey.split(/[^0-9]+/).filter(Boolean).map(Number);
      if(actualParts.length===3){
       const diagnose=orders=>{
        const masks=orders.map(o=>o.reduce((mask,b,j)=>mask|(Number(b)===actualParts[j]?1<<j:0),0));
        return {hit:+orders.some(o=>String(o)===actualKey),onePositionMiss:[6,5,3].map(m=>masks.includes(m)),positionCovered:[0,1,2].map(j=>masks.some(m=>m&(1<<j))),maxMatches:Math.max(0,...masks.map(m=>((m&1)>0)+((m&2)>0)+((m&4)>0)))};
       };
       const fixed={main:'nine_123_0_B',hole:'gradeDouble_321_3_G',chaos:'nine_321_9_B'}[name];
       const candidate=roleTieMethods[fixed]?.orders;
       const incoming=candidate?.filter(o=>!keys.has(String(o)))??[];
       const count=name==='main'?0:3;
       const swapped=count&&incoming.length>=count?[...pred.orders.slice(0,10-count),...incoming.slice(0,count)]:pred.orders;
       console.log('AXIS_POSITION_MISS_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,actual:actualParts,old:diagnose(pred.orders),new:diagnose(swapped),oldOrders:pred.orders,newOrders:swapped,applied:swapped!==pred.orders}));
      }
      const partialSwap={};
      const original=pred.orders;
      if(original.length===10&&new Set(original.map(String)).size===10){
       for(const [pattern,method] of Object.entries(roleTieMethods)){
        const incoming=method.orders.filter(o=>!keys.has(String(o)));
        for(const count of [1,2,3]){
         if(incoming.length<count)continue;
         const orders=[...original.slice(0,10-count),...incoming.slice(0,count)];
         partialSwap[pattern+'_'+count]=+orders.some(o=>String(o)===String(q.actual));
        }
       }
       console.log('AXIS_PARTIAL_SWAP_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods:partialSwap}));
      }
      console.log('AXIS_ROLE_TIE_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods:roleTieMethods}));
      console.log('AXIS_INDEPENDENT_TIE_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods:tieMethods}));
      console.log('AXIS_INDEPENDENT_GRADE_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods:independent}));
      const mixed={},choices=['none',...Object.keys(models)],zero=Array(6).fill(0);
      for(const f of choices)for(const g of choices)for(const h of choices){
       const pts=[models[f]??zero,models[g]??zero,models[h]??zero];
       for(const weight of [0.5,1,2]){
        const orders=pool.map((o,i)=>({o,i,s:i-weight*o.reduce((sum,b,j)=>sum+(3-j)*pts[j][b-1],0)})).sort((x,y)=>x.s-y.s||x.i-y.i).slice(0,10).map(x=>x.o);
        mixed[[f,g,h,weight].join('_')]=+orders.some(o=>String(o)===String(q.actual));
       }
      }
      console.log('AXIS_MIXED_GRADE_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods:mixed}));
      console.log('AXIS_GRADE_ONLY_COMPARE '+JSON.stringify({date,name,venue:p.venue,race:p.race,old,payout:q.payout,complete:gradeOK&&sixOK&&motorOK,methods}));
     }
     if(inputs.every(v=>v.slice(0,3).every(x=>Number.isFinite(x)&&x>0)&&Number.isFinite(v[3]))){
      abilityAudit.n++;
      const nine=inputs.map(([w,t,m])=>(w>=7?3:w>=5.5?2:w>=4?1:0)+(t<.14?3:t<.17?2:t<.20?1:0)+(m>=45?3:m>=35?2:m>=25?1:0));
      const twelve=nine.map((v,i)=>v+inputs[i][3]);
      const sets={saved:pred.orders,window:a.slice(offset,offset+10)};
      for(const [label,points] of [['nine',nine],['twelve',twelve]])for(const weight of [0.25,0.5,1,2]){
       const pool=a.slice(offset,offset+20);
       sets[label+'_'+weight]=pool.map((o,i)=>({o,i,s:i-weight*(3*points[o[0]-1]+2*points[o[1]-1]+points[o[2]-1])})).sort((x,y)=>x.s-y.s||x.i-y.i).slice(0,10).map(x=>x.o);
      }
      // Preserve saved category tickets as the primary ranking; append scenario alternatives.
      const savedKeys=new Set(pred.orders.map(String));
      const pool=[...pred.orders,...a.filter(o=>!savedKeys.has(String(o))).slice(0,10)];
      for(const [label,points] of [['nine',nine],['twelve',twelve]])for(const mask of [1,2,4,7])for(const weight of [0.25,0.5,1,2]){
       const key='saved_'+label+'_'+mask+'_'+weight;
       sets[key]=pool.map((o,i)=>({o,i,s:i-weight*o.reduce((sum,b,j)=>sum+((mask&(1<<j))?(3-j)*points[b-1]:0),0)})).sort((x,y)=>x.s-y.s||x.i-y.i).slice(0,10).map(x=>x.o);
      }
      for(const [key,orders] of Object.entries(sets)){const m=abilityAudit.methods[key]??={hit:0,paid:0,gained:0,lost:0};const hit=orders.some(o=>String(o)===String(q.actual));m.hit+=+hit;m.paid+=hit?Number(q.payout||0):0;m.gained+=+(hit&&!old);m.lost+=+(!hit&&old);}
      const chosen={main:'saved_twelve_2_1',hole:'saved_twelve_7_2',chaos:'saved_nine_1_2'}[name];
      const revised=sets[chosen],hit=revised.some(o=>String(o)===String(q.actual));
      console.log('AXIS_CATEGORY_PAIRED_DETAIL '+JSON.stringify({date,name,venue:p.venue,race:p.race,actual:q.actual,payout:q.payout,old,hit,chosen,inputs,nine,twelve,before:pred.orders,after:revised,added:revised.filter(o=>!savedKeys.has(String(o))),removed:pred.orders.filter(o=>!revised.some(x=>String(x)===String(o)))}));
     }else{
      abilityAudit.missing++;
      console.log('AXIS_CATEGORY_INPUT_MISSING '+JSON.stringify({date,name,venue:p.venue,race:p.race,missing:inputs.map((v,i)=>({boat:i+1,fields:v.map((x,j)=>Number.isFinite(x)&&(j===3||x>0)?null:['win','st','motor','grade'][j]).filter(Boolean)})).filter(x=>x.fields.length)}));
     }
     if(name==='main'){const pos=a.findIndex(o=>String(o)===String(q.actual))+1;assert(pos>=1&&pos<=120);mainHistogram[pos-1]++;
     const stats=row.raceCard?.statsByBoat,points=row.rankedScores;
     const boats=Array.from({length:6},(_,i)=>{const boat=i+1,b=stats?.find(x=>Number(x.boat)===boat),v=points?.find(x=>Number(x.boat)===boat);return {boat,score:v?.score??null,st:b?.averageST??null,national:b?.nationwide?.winRate??null,local:b?.local?.winRate??null,motor:b?.motor?.secondPlaceRate??null};});
     mainFeatures.push({venue:p.venue,race:p.race,actual:q.actual,rank:pos,boats,firstBoatTickets:a.slice(0,10).filter(o=>o[0]===1).length});if(pos>10)mainMisses.push({venue:p.venue,race:p.race,actual:q.actual,rank:pos,top10:a.slice(0,10),payout:q.payout});mainWindows.top10+=+(pos<=10);mainWindows.rank5to14+=+(pos>=5&&pos<=14);mainWindows.rank5to15+=+(pos>=5&&pos<=15);}
     comparison.n++;comparison.stake+=1000;comparison.oldHit+=+old;comparison.newHit+=+fresh;comparison.oldPay+=old?q.payout:0;comparison.newPay+=fresh?q.payout:0;
    }
    console.log('AXIS_CATEGORY_ABILITY_AUDIT '+JSON.stringify({date,name,...abilityAudit}));
    console.log('AXIS_SAVED_RANK_WINDOW '+JSON.stringify(comparison));
    if(name==='main'){assert.equal(mainWindows.top10,comparison.newHit);console.log('AXIS_MAIN_RANK_WINDOWS '+JSON.stringify({...comparison,hits:mainWindows,histogram:mainHistogram,misses:mainMisses,features:mainFeatures}));}
    for(const [mode,subset] of Object.entries({all:list,overlap:list.filter(p=>ids.has(id(p))),without:list.filter(p=>!ids.has(id(p)))})){
     const m={id:'fusion_overlap_'+name+'_'+mode,selected:subset.length,settled:0,hit:0,excluded:0,pending:0,payout:0,stake:0};
     for(const p of subset){
      const pred=name==='main'?p:p.forecast,row=records.find(r=>id(r)===id(p));
      if(!row||!Array.isArray(pred?.orders)||pred.orders.length!==10){m.pending++;continue;}
      const q=w.axisNewResearchSettlement(pred,row,archive,date,now);
      if(q.status==='excluded')m.excluded++;
      else if(q.status==='settled'){m.settled++;m.stake+=1000;if(pred.orders.some(o=>String(o)===String(q.actual))){m.hit++;m.payout+=q.payout;}}
      else m.pending++;
     }
     metrics.push(m);
    }
   }
  }
  const {axisJointFavoriteFusionSnapshot}=await import('./axis6-joint-favorite-snapshot.mjs');
  const snapshot=axisJointFavoriteFusionSnapshot(records,date,at,history,w.axisFavoriteLayout,w.axisMain15D);
  const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
  days.push({date,records:records.length,priorDays:history.coverage,storage:snapshot?{totalBytes:bytes(snapshot),recordsBytes:bytes(snapshot.frozenRecords),historyBytes:bytes(snapshot.history),limitBytes:24*1024*1024}:null,metrics});
  for(const m of metrics){const t=totals.get(m.id)||{id:m.id,selected:0,settled:0,hit:0,excluded:0,pending:0,payout:0,stake:0};for(const k of ['selected','settled','hit','excluded','pending','payout','stake'])t[k]+=m[k];totals.set(m.id,t);}
 }
 const holdout=Object.entries(splits.train).filter(([k,m])=>m.n>=30).map(([feature,m])=>{
  const window=m.windows.map((v,i)=>({...v,i})).sort((a,b)=>b.hit-a.hit||a.i-b.i)[0].i;
  const t=splits.test[feature];return {feature,window:[window*10+1,window*10+10],train:{n:m.n,high:m.high,...m.windows[window]},test:t?{n:t.n,high:t.high,...t.windows[window]}:null};
 });
 console.log('AXIS_PAYOUT_HOLDOUT '+JSON.stringify(holdout));
 console.log('AXIS_JOINT_PATTERN_DAYS '+JSON.stringify(days));
 console.log('AXIS_JOINT_PATTERN_TOTAL '+JSON.stringify([...totals.values()].map(t=>({...t,hitRate:t.settled?100*t.hit/t.settled:null,returnRate:t.stake?100*t.payout/t.stake:null}))));
}
