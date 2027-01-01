import {buildRoughIntegratedShadow} from './axis6-rough-integrated-shadow.mjs';
import assert from 'node:assert/strict';
import {buildRoughStrictResearch,readMixedSelection} from './axis6-mixed-selection.mjs';
const key=t=>t.join('-'),id=r=>r.venue+':'+r.race,B=[1,2,3,4,5,6],lex=(a,b)=>a<b?-1:a>b?1:0;
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>B.includes(x));
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>B.includes(x)))&&new Set(a.map(key)).size===n;
const counts=[6,8,10,12];
const gates=Object.fromEntries([3,5,10].flatMap(a=>[3,5,8].map(b=>[a+'_'+b,{a,b}])));
export function rankedPool(base,scores){
 if(!valid(base,10)||!six(scores?.map(x=>x.boat))||!scores.every(x=>Number.isFinite(x.score)))return null;
 const ranked=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat),ability=ranked.map(x=>x.boat),map=new Map(ranked.map(x=>[x.boat,x.score]));
 const role=Array.from({length:3},(_,i)=>new Map(B.map(b=>[b,base.reduce((s,t,j)=>s+(t[i]===b?10-j:0),0)])));
 const total=b=>role.reduce((s,m)=>s+m.get(b),0),byRole=ability.slice().sort((a,b)=>total(b)-total(a)||map.get(b)-map.get(a)||a-b);
 function pool(order){const bs=order.slice(0,4),perms=bs.flatMap(a=>bs.filter(b=>b!==a).flatMap(b=>bs.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));const merit=t=>[3,2,1].reduce((s,w,i)=>s+w*(6-order.indexOf(t[i])),0),pos=t=>t.reduce((s,b,i)=>s+role[i].get(b),0);return perms.sort((a,b)=>pos(b)-pos(a)||merit(b)-merit(a)||lex(key(a),key(b)));}
 const reverse=pool(byRole),abilityPool=pool(ability),gap12=ranked[0].score-ranked[1].score,gap45=ranked[3].score-ranked[4].score;
 if(gap12<=5&&gap45>=5){const reference=buildRoughStrictResearch(base,scores);assert.deepEqual(reverse.slice(0,10),reference.orders10,'original inverse rule mismatch');}
 return {ranked,reverse,abilityPool,gap12,gap45,oneRank:ability.indexOf(1)+1};
}
function settle(r,archive,date,now,w){
 const q=w.axisNewResearchSettlement({order:[1,2,3]},r,archive,date,now);
 if(q.status==='excluded')return {status:'excluded'};
 if(q.status!=='settled')return {status:'pending'};
 try{
  const f=archive.records[id(r)],u=new URL(f.source),time=Date.parse(f.capturedAt),roster=r.raceCard?.racers,ids=f.racerIdentities;
  if(u.origin!=='https://www.boatrace.jp'||u.pathname!=='/owpc/pc/race/raceresult'||u.searchParams.get('hd')!==date||u.searchParams.get('jcd')!==String(r.venue).padStart(2,'0')||u.searchParams.get('rno')!==String(r.race)||!(time>=Date.parse(r.deadlineAt)&&time<=now)||!six(roster?.map(x=>x.boat))||!six(ids?.map(x=>x.boat))||!roster.every(x=>ids.some(y=>x.boat===y.boat&&String(x.racerId)===String(y.racerId))))return {status:'pending'};
  return {status:'settled',actual:q.actual,payout:q.payout};
 }catch{return {status:'pending'};}
}
const blank=()=>({selected:0,settled:0,excluded:0,pending:0,high5000:0,oneWins:0,methods:{}});
function record(obj,k,ts,q){const v=obj[k]??=blank();v.selected++;v[q.status]++;if(q.status!=='settled')return;v.high5000+=+(q.payout>=5000);v.oneWins+=+(q.actual[0]===1);
 for(const [m,orders] of Object.entries(ts)){const s=v.methods[m]??={races:0,points:0,hits:0,pay:0,max:0};s.races++;s.points+=orders.length;if(orders.some(t=>key(t)===key(q.actual))){s.hits++;s.pay+=q.payout;s.max=Math.max(s.max,q.payout);}}
}
function fmt(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{...v,methods:Object.fromEntries(Object.entries(v.methods).map(([m,s])=>[m,{...s,hitRate:s.races?100*s.hits/s.races:null,roi:s.points?s.pay/s.points:null,roiWithoutMax:s.points?(s.pay-s.max)/s.points:null}]))}]));}
function strata(r,x){
 const st=r.raceCard?.statsByBoat,byBoat=six(st?.map(y=>y.boat))?new Map(st.map(y=>[y.boat,y.averageST])):null;
 let fast='missing';if(byBoat&&B.every(b=>typeof byBoat.get(b)==='number'&&byBoat.get(b)>=.01&&byBoat.get(b)<=.5)){fast=[4,5,6].some(b=>byBoat.get(b-1)-byBoat.get(b)>=.02-1e-9)?'outer_adv':'no_outer_adv';}
 return ['oneRank_'+(x.oneRank===1?'1':x.oneRank<=3?'2_3':'4_6'),'gap12_'+(x.gap12<=3?'0_3':'3_5'),'gap45_'+(x.gap45>=8?'8plus':'5_8'),'top2outer_'+x.ranked.slice(0,2).filter(y=>y.boat>=4).length,'st_'+fast];
}
export function analyzeDay({date,state,archive,snapshot,now},w,aggregate={}){
 const coverage={date,source:state?.records?.length??0,scheduled:state?.venues?.length*12||0,invalid:0,missingForecast:0,eligible:0,cutoff:null};
 if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)||!Array.isArray(state.venues))return {status:'missing_state_or_archive',coverage};
 // Exact saved cutoff for the previously studied dates; explicitly separate early retrospective dates with a fixed 09:10 JST cutoff.
 const at=date>='20261229'?Date.parse(snapshot?.savedAt):Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T09:10:00+09:00');
 if(!Number.isFinite(at)||at>now)return {status:'missing_cutoff',coverage};
 coverage.cutoff=new Date(at).toISOString();
 const n=new Map(),day={};for(const r of state.records)n.set(id(r),(n.get(id(r))||0)+1);
 const add=(k,ts,q)=>{record(day,k,ts,q);record(aggregate,k,ts,q);};
 for(const r of state.records){
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt),hour=new Date(c+32400000).getUTCHours();
  if(n.get(id(r))!==1||!state.venues.includes(r.venue)||!w.validSavedMorningRecord(r,date)||r.collectionPhase!=='morning_08'||hour<5||hour>=9||c>at||d<=at+480000){coverage.invalid++;continue;}
  const f=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,now);
  if(!valid(f?.scenarioOrders,120)){coverage.missingForecast++;continue;}
  const x=rankedPool(f.scenarioOrders.slice(0,10),r.rankedScores);if(!x){coverage.missingForecast++;continue;}
  coverage.eligible++;
  const q=settle(r,archive,date,now,w),methods={};
  if(q.status==='settled'&&x.gap12<=5&&x.gap45>=5){
   const base=f.scenarioOrders.slice(0,10),pool4=[...new Set(x.reverse.flat())],pool5=[...pool4,...x.ranked.map(y=>y.boat).filter(b=>!pool4.includes(b))].slice(0,5);
   const actual=key(q.actual);
   console.log('ROUGH_DIAG '+JSON.stringify({date,venue:r.venue,race:r.race,pool4:q.actual.every(b=>pool4.includes(b)),pool5:q.actual.every(b=>pool5.includes(b)),reverseHit:x.reverse.slice(0,10).some(t=>key(t)===actual),baseHit:base.some(t=>key(t)===actual),swap12:base.some(([a,b,c])=>key([b,a,c])===actual),swap13:base.some(([a,b,c])=>key([c,b,a])===actual),swap23:base.some(([a,b,c])=>key([a,c,b])===actual)}));
  }
  for(const m of ['reverse','abilityPool'])for(const k of counts)methods[m+k]=x[m].slice(0,k);
  for(const k of counts)methods['base'+k]=f.scenarioOrders.slice(0,k);
  for(const [g,{a,b}] of Object.entries(gates))if(x.gap12<=a&&x.gap45>=b)add('gate_'+g,{reverse10:methods.reverse10},q);
  add('all',{reverse10:methods.reverse10,base10:methods.base10},q);
  if(x.gap12<=5&&x.gap45>=5){for(const n of [8,10]){
 const base=f.scenarioOrders.slice(0,n);
 for(const mode of ['swap12','swap13','swap23','mixed']){
 const candidates=base.flatMap(([a,b,c])=>mode==='swap12'?[[b,a,c]]:mode==='swap13'?[[c,b,a]]:mode==='swap23'?[[a,c,b]]:[[b,a,c],[c,b,a],[a,c,b]]);
 const seen=new Set(base.map(key)),extra=candidates.filter(t=>{const k=key(t);if(seen.has(k))return false;seen.add(k);return true;});
 for(const k of [2,4,6,8])methods['base'+n+'_'+mode+'_'+k]=base.concat(extra.slice(0,k));
 }
 }
 if(q.status==='settled'){
 const base=f.scenarioOrders.slice(0,10),actual=key(q.actual);
 const features=[...strata(r,x),'venue_'+r.venue,'leaderBoat_'+x.ranked[0].boat,'orderedLeaderPair_'+x.ranked[0].boat+'_'+x.ranked[1].boat,'leaderPair_'+(Math.abs(x.ranked[0].boat-x.ranked[1].boat)===1?'adjacent':'separated')];
 const variants=Object.fromEntries(Object.entries(methods).filter(([m])=>/^base(8|10)(_|$)/.test(m)));
 console.log('ROUGH_SWAP_STRATA '+JSON.stringify({date,features,payout:q.payout,methods:Object.fromEntries(Object.entries(variants).map(([m,t])=>[m,[t.length,+t.some(z=>key(z)===actual)]]))}));
 }
 const integrated=buildRoughIntegratedShadow(f.scenarioOrders,x.ranked);
 if(integrated){methods.integratedShadow=integrated.orders;add('integratedShadow', {integratedShadow:integrated.orders},q);}
 add('original',methods,q);for(const s of strata(r,x))add(s,{reverse10:methods.reverse10,base10:methods.base10},q);}
 }
 return {status:'ok',coverage,groups:fmt(day)};
}
export async function run(w,kv,dates,now=Date.now()){
 const early={},recent={},coverage=[];
 for(const date of dates){
  const [m,a,s]=await Promise.all([kv.get('morning:'+date),kv.get('result-archive:v1:'+date),date>='20261229'?readMixedSelection(kv,date,now):null]);
  const d=analyzeDay({date,state:m?JSON.parse(m):null,archive:a?JSON.parse(a):null,snapshot:s,now},w,date>='20261229'?recent:early);coverage.push({status:d.status,...d.coverage});
  console.log('ROUGH_REFINE_DAY '+JSON.stringify({status:d.status,coverage:d.coverage,original:d.groups?.original,all:d.groups?.all}));
 }
 const result={scope:'retrospective separate periods; earlier dates fixed 09:10 JST and no exact V4 comparison; no optimization or out-of-sample claim; early may have been used in earlier research',coverage,early:fmt(early),recent:fmt(recent)};
 console.log('ROUGH_REFINE_TOTAL '+JSON.stringify(result));return result;
}
if(process.argv.includes('--self-test')){
 const b=B.flatMap(a=>B.filter(x=>x!==a).flatMap(y=>B.filter(z=>z!==a&&z!==y).map(z=>[a,y,z]))),rank=[80,77,70,65,50,40].map((score,i)=>({boat:i+1,score})),x=rankedPool(b.slice(0,10),rank);
 assert.equal(x.reverse.length,24);assert.ok(valid(x.reverse.slice(0,12),12));assert.ok(valid(x.abilityPool.slice(0,12),12));assert.equal(x.oneRank,1);assert.equal(x.gap12,3);
 assert.equal(rankedPool(b.slice(0,9),rank),null);assert.equal(rankedPool(b.slice(0,10),rank.slice(0,5)),null);
 const t=rankedPool(b.slice(0,10),rank.slice().reverse());assert.deepEqual(t,x);console.log('rough refinement replay parity PASS (fixtures only)');
}
