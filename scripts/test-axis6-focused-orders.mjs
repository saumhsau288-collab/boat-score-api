// Offline Worker integration. No Cloudflare bindings, real writes or network.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {focusRule,focusOrders,focusVersion,focusStart} from '../axis6-focused-orders.mjs';

const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const file=new URL('../.axis-focus-test-'+randomUUID()+'.mjs',import.meta.url);
writeFileSync(file,src+'\nexport {axisAdjacentHoles,axisMorningShortlist,axisFusionPlan,axisSharedG2Cards,axisResearchForecastView,axisWideDiverseFrozen,freezeAxisPairBatch,axisPairBatchOverlay,axisFavoriteSamples,axisMain15D,axisPairBatchSelect,axisG2MorningRows,axisG2MorningDisplaySelection,axisPairBatchRead,axisFocusChoose,axisFocusRead,freezeAxisG2PayoutTrial,axisIndividualBatchRead,axisNewResearchAssignments,axisIndividualRaceFit,axisNewResearchSettlement,axisMotorPairEvidence,axisMotorPairRead};',{flag:'wx'});
let w;
try{w=await import(file);}finally{unlinkSync(file);}
const boats=[1,2,3,4,5,6],all=[];
for(const a of boats)for(const b of boats)for(const c of boats)if(a!==b&&b!==c&&a!==c)all.push([a,b,c]);
const scores=values=>values.map((score,i)=>({boat:i+1,score}));
const hole=scores([24,19,18,12,14,13]),chaos=scores([15,21,12,29,13,10]),none=scores([20,20,20,20,10,10]);
assert.equal(focusRule(hole).method,'single');
assert.equal(focusRule(chaos).method,'combined');
assert.equal(focusRule(scores([20,24,16,10,15,15])).method,'combined'); // both
assert.equal(focusRule(scores([20,26,16,15,13,10])),null); // 10 excluded
assert.equal(focusRule(scores([24,19,18,10,16,13])),null); // 8 excluded for 3-4
for(const a of [none,[],[...hole.slice(1),hole[1]],scores([1,2,3,4,-1,5]),scores([1,2,NaN,4,5,6])])assert.equal(focusRule(a),null);
function permute(a){
 if(!a.length)return [[]];
 return a.flatMap(n=>permute(a.filter(b=>b!==n)).map(t=>[n,...t]));
}
for(const rank of permute(boats)){
 const tickets=focusOrders({rank,method:'combined'});
 assert.equal(new Set(tickets.map(t=>t.join(''))).size,10);
 assert(tickets.every(t=>t.length===3&&new Set(t).size===3&&t.every(b=>boats.includes(b))));
 assert(new Set(tickets.map(t=>t[0])).size>=2);assert(new Set(tickets.map(t=>t[1])).size>=3);
}
const date=focusStart,iso=(h,m=0)=>new Date(Date.UTC(2026,11,21,h-9,m)).toISOString();
const at=Date.parse(iso(9,1)),after=Date.parse(iso(13)),capturedAt=iso(8,10),deadlineAt=iso(12);
const main=all.slice(0,10),upset=all.slice(20,30),role=all.slice(-10);
function record(race,rankedScores,venue=1){
 const identity={date,venue,race,capturedAt,deadlineAt};
 return {...identity,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',rankedScores,
  predictedOrder:rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat),
  morningG2:{capturedAt,method:'axis_g2_morning_m5_projection_v1',extensionVersion:'g2_order_20_v1',main,upset,order:main[0],predictedOrder:boats,evaluationOrder:boats},
  morningNewResearch:{...identity,version:'axis_role_rank_hypothesis_v2',manual:false,phase:'morning',beforeCapturedAt:null,coverage:{},order:role[0],orders:role,
   favorite:{version:'axis_favorite_head_hypothesis_v1',order:main[0],orders:main}}};
}
const records=[record(1,hole),record(2,chaos),record(3,none)],state={date,records};
const pair={date,version:'axis_dominant_pair_rate_priority_v1',selection:'strict15_D_v1',savedAt:iso(9),rows:[]};
const key='g2-payout-trial:v1:'+date;
const map=new Map([['morning:'+date,JSON.stringify(state)],['axis-pair-batch:v1:'+date,JSON.stringify(pair)]]);
let writes=0;
const kv={get:async k=>map.get(k)??null,put:async(k,v)=>{assert.equal(k,key);assert(!map.has(k));writes++;map.set(k,v);}};
const env={MORNING_KV:kv};
const freeze=clock=>w.freezeAxisG2PayoutTrial(env,date,clock,pair);
assert.equal(await freeze(()=>after),'outside_window');
assert.equal(await freeze(()=>at),'saved');
assert.equal(await freeze(()=>at+1),'exists');
const missing=JSON.parse(map.get(key));
assert.equal(missing.shortlist,'agreement2_adjacent_v2');
assert.deepEqual(missing.groups,{single:[],combined:[]});
// Already frozen legacy snapshots remain readable without wide data.
const legacy=w.axisFocusChoose(records,w.axisG2MorningRows(records,date,null,at).map(g=>({...g,g2Saved:true})),[],at,date);
const {shortlist,...metadata}=missing;
const original=JSON.stringify({...metadata,...legacy}),saved=JSON.parse(original);
map.set(key,original);
assert.equal(saved.version,focusVersion);assert.equal(saved.eligible,3);
assert.deepEqual(Object.values(saved.groups).map(a=>a.length),[1,1]);
assert.notDeepEqual(saved.groups.single[0].forecast.orders,saved.groups.combined[0].forecast.orders);
const rows=rs=>w.axisG2MorningRows(rs,date,null,at).map(g=>({...g,g2Saved:true}));
const choose=(rs,blocked=[])=>w.axisFocusChoose(rs,rows(rs),blocked,at,date);
assert.equal(choose(records,[records[0]]).groups.single.length,0);
assert.equal(choose([...records,records[0]]).groups.single.length,0);
assert.equal(choose(Array.from({length:25},(_,i)=>record(i%12+1,hole,1+Math.floor(i/12)))).groups.single.length,20);
// Both groups must cap independently even when all 25 chaos rows also
// qualify for single. Never reassign the last five to fill a vacancy.
const overlap=scores([14,12,20,26,14,14]);
const mixed=Array.from({length:50},(_,i)=>record(i%12+1,i<25?overlap:hole,1+Math.floor(i/12)));
const capped=choose(mixed.slice().reverse()).groups;
assert.equal(capped.combined.length,20);
assert.equal(capped.single.length,20);
assert.equal(new Set(Object.values(capped).flat().map(x=>x.venue+':'+x.race)).size,40);
assert.equal(choose(mixed.slice(0,26)).groups.single.length,1);
assert.deepEqual(choose(mixed).groups,capped);
const expired=record(1,hole);expired.deadlineAt=expired.morningNewResearch.deadlineAt=iso(9,3);
assert.equal(choose([expired]).groups.single.length,0);
const read=x=>w.axisFocusRead(x,date,rows(records),pair,records,after);
assert(read(saved));
for(const edit of [
 s=>s.groups.single[0].forecast.orders.reverse(),s=>s.groups.combined[0].forecast.order.splice(0,1,8),
 s=>s.groups.combined.push(s.groups.single[0]),s=>s.savedAt=deadlineAt,s=>s.mainSavedAt=iso(9,2),
 s=>s.groups.single[0].rule.method='combined',s=>s.groups.single[0].capturedAt=iso(8,30)
]){const bad=structuredClone(saved);edit(bad);assert.equal(read(bad),null);}
const result=(race,t,extra={})=>({date,venue:1,race,verified:true,finishOrder:[...t,...boats.filter(b=>!t.includes(b))],refundStatus:'none',payouts:[{combination:t.join('-'),yen:3600}],...extra});
const hit=saved.groups.single[0].forecast.order;
const archive={date,records:{'1:1':result(1,hit)},exclusions:{'1:2':result(2,saved.groups.combined[0].forecast.order,{boats:[{status:'転覆'}]})}};
const now=Date.now;
try{
 Date.now=()=>at;
 assert.deepEqual(w.axisIndividualRaceFit(records[0]).hole.orders,saved.groups.single[0].forecast.orders);
 assert.deepEqual(w.axisIndividualRaceFit(records[1]).hole.orders,saved.groups.combined[0].forecast.orders);
 assert.equal(w.axisIndividualRaceFit(records[2]).hole,null);
 Date.now=()=>Date.parse(deadlineAt);
 for(const r of records.slice(0,2))assert.equal(w.axisIndividualRaceFit(r).hole.orders,undefined);
 Date.now=()=>at;
 assert.equal(w.axisNewResearchSettlement(saved.groups.single[0].forecast,records[0],archive,date).actual,null);
 Date.now=()=>after;
 assert.equal(w.axisIndividualRaceFit(records[0]).hole.orders,undefined);
 const core=w.axisG2MorningRows(records,date,archive);
 const view=await w.axisG2MorningDisplaySelection(kv,date,core,{main:[],upset:[],chaos:[]},[]);
 assert.equal(view.g2PayoutTrialStatus,'verified');
 const assigns=w.axisNewResearchAssignments(date,records,archive,view);
 for(const [category,race,status] of [['single',1,'settled'],['combined',2,'excluded']]){
  const p=assigns[category][0].morning;
  assert.equal(p.status,status);assert.equal(p.matched,true);assert.equal(p.payout,3600);
  assert.deepEqual(p.orders,saved.groups[category][0].forecast.orders);
  assert.notDeepEqual(p.orders,upset);assert.notDeepEqual(p.orders,role);
  const one=await w.axisIndividualBatchRead(env,date,1,race,state,archive,null);
  assert.equal(one.groups.length,1);assert.equal(one.groups[0].category,category);
  assert.deepEqual(one.groups[0].morning,p);
 }
 assert.equal(await w.axisIndividualBatchRead(env,date,1,3,state,archive,null),null);
 for(const patch of [{refundStatus:'yes'},{boats:[{status:'F'}]},{excludedBoats:[{status:'転覆'}]}]){
  const q=w.axisNewResearchSettlement(saved.groups.single[0].forecast,records[0],{date,records:{'1:1':result(1,hit,patch)}},date);
  assert.equal(q.status,'excluded');assert.equal(q.payout,3600);assert.deepEqual(q.actual,hit);
 }
}finally{Date.now=now;}
assert.equal(writes,1);assert.equal(map.get(key),original);
assert.equal(map.get('morning:'+date),JSON.stringify(state));
console.log('Focused orders: 720 ranks, cap, overlap, cutoff, immutable storage, paired reading, payout and accident checks passed.');

// A saved Dec 19 motor-pair race must keep the former shared assignment.
{
 const d='20261219',old=JSON.parse(JSON.stringify(record(1,scores([12,30,16,10,8,24]))).replaceAll('20261221',d).replaceAll('2026-12-20','2026-12-18').replaceAll('2026-12-21','2026-12-19'));
 old.raceCard={statsByBoat:boats.map(boat=>({boat,nationwide:{winRate:6,secondPlaceRate:30,thirdPlaceRate:50},motor:{secondPlaceRate:[2,6].includes(boat)?20:40}}))};
 const t=Date.parse('2026-12-19T00:01:00Z'),pairOld={...pair,selection:'strict15_25_v1',date:d,savedAt:new Date(t).toISOString()};
 const g=w.axisG2MorningRows([old],d,null,t).map(x=>({...x,g2Saved:true})),rule=w.axisMotorPairEvidence(old);
 const p={venue:1,race:1,capturedAt:old.capturedAt,deadlineAt:old.deadlineAt,referenceOrder:g[0].order,referenceTickets:g[0].upset,rule};
 const snap={date:d,version:'axis_motor_pair_26_45_v1',savedAt:pairOld.savedAt,mainSource:pairOld.version,mainSavedAt:pairOld.savedAt,eligible:1,groups:{single:[],combined:[],[rule.method]:[p]}};
 const trial=w.axisMotorPairRead(snap,d,g,pairOld,[old],t);assert(trial);
 const prev=w.axisNewResearchAssignments(d,[old],null,{g2PayoutTrialStatus:'verified',g2PayoutTrial:trial},t);
 assert.deepEqual(prev[rule.method][0].morning.orders,role);
 assert.notDeepEqual(prev[rule.method][0].morning.orders,upset);
}

// The cap applies before the 4/ST gate. The 21st cannot replace a rejected row.
const slow=structuredClone(mixed.slice(0,25));
slow[0].raceCard={statsByBoat:[{boat:4,averageST:.17},{boat:3,averageST:.15}]};
assert.equal(choose(slow).groups.combined.length,19);
assert.equal(w.axisIndividualRaceFit(slow[0]).hole,null);
slow[0].raceCard.statsByBoat[0].averageST=.16;
assert.equal(choose(slow).groups.combined.length,20);
assert.equal(w.axisIndividualRaceFit(slow[0]).hole.method,'combined');
assert.equal(choose([record(1,scores([21,25,16,15,13,10]))]).groups.combined.length,0);
for(const [first,second,third,ok] of [[2,1,3,true],[1,5,2,true],[5,1,4,true],[2,1,6,false],[1,2,3,false],[1,5,3,false]]){
 const m=record(1,chaos);
 m.raceCard={statsByBoat:boats.map(boat=>{
  const n=boat===first?3:boat===second?2:boat===third?1:0;
  return {boat,averageST:.18-n*.01,nationwide:{winRate:4+n,secondPlaceRate:20+n*5,thirdPlaceRate:40+n*5}};
 })};
 // Increase the 2-3 gap by tying the bottom four when testing a positive D.
 if(first===2&&third===3)Object.assign(m.raceCard.statsByBoat[2],{averageST:.18,nationwide:m.raceCard.statsByBoat[3].nationwide});
 const picked=w.axisPairBatchSelect([m],date,at);
 const samples=w.axisFavoriteSamples(pair,[m],date,null,at);
 assert.equal(samples.status,"verified");
 assert.deepEqual(samples.rows.map(p=>p.kind),first===1&&second===5&&third===3?["B"]:[]);
 assert.equal(picked.length,Number(ok),[first,second,third].join('-'));
 assert.equal(!!w.axisIndividualRaceFit(m).main,ok);
 if(ok){
  assert.deepEqual(picked[0].orders,main);
  assert(w.axisPairBatchRead({...pair,rows:picked},[m],date,at));
 }
}

// Round-trip every supplemental rule through the same paths used by the mobile view.
{
 const fixtures=[
  ['mix80',[15,21,12,29,13,10],'combined'],
  ['adjacent',[15,14,20,25,13,13],'combined'],
  ['pair',[27,15,16,11,21,10],'single'],
  ['fourOne',[21,13,15,27,14,10],'combined'],
  ['twoOne',[22,25,15,10,14,14],'single'],
  ['inside12',[20,20,20,20,10,10],'main'],
  ['dedicated',[24,19,18,12,14,13],'single']
 ];
 const inputs=fixtures.map(([type,points],i)=>{
  const m=record(i+1,scores(points));
  m.raceCard={statsByBoat:boats.map(boat=>{
   const v=type==='inside12'?(boat===1?3:boat===2?2:0):0;
   return {boat,averageST:type==='inside12'?.18-v*.01:boat===4?.14:.16,
    nationwide:{winRate:5+v,secondPlaceRate:20+v*5,thirdPlaceRate:40+v*5}};
  })};
  const f=m.morningNewResearch;
  const lead=type==='inside12'?[]:focusOrders({method:fixtures[i][2],rank:m.predictedOrder});
  f.scenarioOrders=lead.concat(all.filter(t=>!lead.some(a=>String(a)===String(t))));
  m.morningWideDiverse={date,venue:1,race:i+1,capturedAt,trainingDate:'20261218',version:'axis6-wide-diverse-pair-v1',
   orders:w.axisWideDiverseFrozen(f.scenarioOrders,m.raceCard.statsByBoat,date)};
  return m;
 });
 const snapshot={date,records:inputs},db=new Map([['morning:'+date,JSON.stringify(snapshot)]]);
 const local={MORNING_KV:{get:async k=>db.get(k),put:async(k,v)=>{assert(!db.has(k));db.set(k,v);}}};
 const frozen=await w.freezeAxisPairBatch(local,date,()=>at);
 assert.equal(await w.freezeAxisG2PayoutTrial(local,date,()=>at,frozen),'saved');
 const stored=JSON.parse(db.get(key));
 const displayed=w.axisFocusRead(stored,date,rows(inputs),frozen,inputs,after);
 assert(displayed);
 assert.equal(stored.shortlist,'agreement2_adjacent_v2');
 const pool=w.axisFusionPlan(inputs,rows(inputs),frozen.rows,at,date,false);
 assert(w.axisFocusRead({...stored,shortlist:'agreement2_v1'},date,rows(inputs),frozen,inputs,after));
 assert.equal(w.axisFocusRead({...stored,shortlist:'unknown'},date,rows(inputs),frozen,inputs,after),null);
 const clipped=w.axisMorningShortlist(pool,inputs,6,date);
 assert.equal(clipped.shortlist,'agreement2_adjacent_v2');
 assert.equal(w.axisMorningShortlist(pool,inputs,6,'20261220').shortlist,'agreement2_v1');
 {
  const candidates=[1,2,3,4].map(race=>({venue:1,race,deadlineAt:iso(10+race)}));
  const source=new Map([[10,1,9],[10,9,0],[10,5,1],[10,1,5]].map((pts,i)=>['1:'+(i+1),
   {rankedScores:pts.concat([0,0,0]).map((score,k)=>({score,boat:k+1}))}]));
  const pick=n=>w.axisAdjacentHoles(candidates,n,source).map(x=>x.race);
  assert.deepEqual(pick(0),[]);
  assert.deepEqual(pick(2),[3,2]);
  assert.deepEqual(pick(4),[1,2,3,4]);
  source.delete('1:3');
  assert.deepEqual(pick(2),[1,2]);
 }
 assert.equal(clipped.groups.combined.length,3);
 assert.equal(clipped.groups.single.length,1);
 assert.equal(w.axisMorningShortlist(pool,inputs,8,date).groups.single.length,0);
 assert.equal(stored.groups.single.length,3);
 for(const p of Object.values(stored.groups).flat())assert(p.agreement>=2);
 const altered=structuredClone(stored);altered.groups.single[0].agreement++;
 assert.equal(w.axisFocusRead(altered,date,rows(inputs),frozen,inputs,after),null);
 const view={g2PayoutTrial:displayed,g2PayoutTrialStatus:'verified'};
 const assigned=w.axisNewResearchAssignments(date,inputs,null,view,after);
 assigned.main=w.axisPairBatchOverlay(frozen,inputs,null,[],after);
 const previousDocument=globalThis.document;
 const element=tag=>({tag,style:{},dataset:{},children:[],append(...nodes){this.children.push(...nodes);},focus(){},select(){},setAttribute(){}});
 const flatten=node=>[node,...node.children.flatMap(flatten)];
 try{
  Date.now=()=>after;
  globalThis.document={createElement:element};
  for(const [i,[type,,category]] of fixtures.entries()){
   const m=inputs[i],fit=w.axisIndividualRaceFit(m,{...m.morningNewResearch,saved:true});
   const a=assigned[category].find(x=>x.race===m.race);
   assert(a,type);assert.equal(fit.recommendation?.type,type);
   assert.equal(fit.recommendation.selectionLabel,a.selectionLabel);
   assert.deepEqual(fit.recommendation.orders,a.morning.orders);
   assert.equal(new Set(a.morning.orders.map(String)).size,10);
   const archive={date,records:{['1:'+m.race]:result(m.race,a.morning.orders[0])}};
   const batch=await w.axisIndividualBatchRead(local,date,1,m.race,snapshot,archive,null);
   assert.equal(batch.groups.length,1);
   const [g]=batch.groups;
   assert.equal(g.category,category);assert.equal(g.selectionLabel,a.selectionLabel);
   assert.deepEqual(g.morning.orders,a.morning.orders);assert.equal(g.morning.matched,true);
   const host=element('div');
   w.axisSharedG2Cards(host,{date,venue:1,race:m.race,batchAssignment:batch,newResearch:{morning:{...m.morningNewResearch,saved:true,raceFit:fit}}});
   const nodes=flatten(host),buttons=nodes.filter(x=>x.tag==='button'&&x.textContent.includes(a.selectionLabel));
   assert.equal(nodes.filter(x=>x.dataset.raceFit===category).length,1);
   assert(nodes.some(x=>x.textContent?.includes('的中🎯')));
   assert.equal(buttons.length,1);
   await buttons[0].onclick();
   assert.equal(flatten(host).find(x=>x.tag==='textarea')?.value,a.morning.orders.map(t=>t.join('-')).join('\n'));
  }
  const bad=structuredClone(inputs[0]);bad.morningWideDiverse.orders.reverse();
  const fallback=w.axisIndividualRaceFit(bad,{...bad.morningNewResearch,saved:true});
  assert.equal(fallback.recommendation.type,'dedicated');
  assert.equal(w.axisFocusRead(stored,date,rows(inputs),frozen,[bad,...inputs.slice(1)],after),null);
 }finally{Date.now=now;globalThis.document=previousDocument;}
 console.log('Fusion: all seven routes agree across selection, storage, individual view, settlement and copy.');
}
