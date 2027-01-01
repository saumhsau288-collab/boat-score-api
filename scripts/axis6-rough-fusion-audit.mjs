import assert from 'node:assert/strict';
import {readMixedSelection} from './axis6-mixed-selection.mjs';
import {rankedPool} from './axis6-rough-refine-audit.mjs';
const key=t=>t.join('-'),id=r=>r.venue+':'+r.race,B=[1,2,3,4,5,6],lex=(a,b)=>a<b?-1:a>b?1:0;
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>B.includes(x));
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>B.includes(x)))&&new Set(a.map(key)).size===n;
const append=(head,pool,count)=>{const out=head.map(t=>t.slice()),seen=new Set(out.map(key));for(const t of pool){if(out.length===count)break;if(!seen.has(key(t))){out.push(t.slice());seen.add(key(t));}}if(!valid(out,count))throw Error('incomplete fusion');return out;};
export function methods(scenario,reverse){
 if(!valid(scenario,120)||!valid(reverse,24))throw Error('bad ranking');
 const out={};
 for(const n of [6,8,10,12]){
  out['base'+n]=scenario.slice(0,n);out['reverse'+n]=reverse.slice(0,n);
  for(const a of [2,4,6,8,10])if(a<n){out['b'+a+'r'+(n-a)]=append(scenario.slice(0,a),reverse,n);out['r'+a+'b'+(n-a)]=append(reverse.slice(0,a),scenario,n);}
  // Preserve the prefix. Fill duplicate swaps with the next ranked swap rather than repeating tickets.
  const tail= scenario.flatMap(t=>[[t[1],t[0],t[2]],[t[2],t[1],t[0]]]);
  out['swap'+n]=append(scenario.slice(0,n-2),tail,n);
 }
 return out;
}
function settle(r,archive,date,now,w){
 const q=w.axisNewResearchSettlement({order:[1,2,3]},r,archive,date,now);
 if(q.status==='excluded')return {status:'excluded'};if(q.status!=='settled')return {status:'pending'};
 try{const f=archive.records[id(r)],u=new URL(f.source),time=Date.parse(f.capturedAt),roster=r.raceCard?.racers,ids=f.racerIdentities;
 if(u.origin!=='https://www.boatrace.jp'||u.pathname!=='/owpc/pc/race/raceresult'||u.searchParams.get('hd')!==date||u.searchParams.get('jcd')!==String(r.venue).padStart(2,'0')||u.searchParams.get('rno')!==String(r.race)||!(time>=Date.parse(r.deadlineAt)&&time<=now)||!six(roster?.map(x=>x.boat))||!six(ids?.map(x=>x.boat))||!roster.every(x=>ids.some(y=>x.boat===y.boat&&String(x.racerId)===String(y.racerId))))return {status:'pending'};
 return {status:'settled',actual:q.actual,payout:q.payout};}catch{return {status:'pending'};}
}
function conditions(r,x){
 const groups=['all'];const gate=x.gap12<=5&&x.gap45>=5,one=x.oneRank,outer=x.ranked.slice(0,2).filter(y=>y.boat>=4).length;
 const stats=r.raceCard?.statsByBoat,st=six(stats?.map(y=>y.boat))?new Map(stats.map(y=>[y.boat,y.averageST])):null;
 const complete=st&&B.every(b=>typeof st.get(b)==='number'&&st.get(b)>=.01&&st.get(b)<=.5);
 const score=new Map(x.ranked.map(y=>[y.boat,y.score])),adv=complete&&[4,5,6].some(b=>st.get(b-1)-st.get(b)>=.02-1e-9);
 const strongAdv=complete&&[4,5,6].some(b=>st.get(b-1)-st.get(b)>=.02-1e-9&&score.get(b)>=score.get(b-1));
 if(one>=4)groups.push('oneWeak');if(outer>=1)groups.push('outerLeader');if(outer===2)groups.push('twoOuterLeaders');if(adv)groups.push('outerSTAdv');if(strongAdv)groups.push('outerScoreSTAdv');
 if(one>=4&&outer>=1)groups.push('weakOneOuterLeader');if(one>=4&&strongAdv)groups.push('weakOneOuterScoreSTAdv');
 if(gate){groups.push('gate');if(one>=4)groups.push('gateWeakOne');if(outer>=1)groups.push('gateOuterLeader');if(outer===2)groups.push('gateTwoOuterLeaders');if(strongAdv)groups.push('gateOuterScoreSTAdv');if(one>=4&&outer>=1)groups.push('gateWeakOneOuterLeader');}
 return groups;
}
const blank=()=>({selected:0,settled:0,excluded:0,pending:0,high5000:0,methods:{}});
const targetNames=['base6','reverse6','b4r2','r4b2','swap6','base8','reverse8','b4r4','b6r2','r6b2','swap8','base10','reverse10','b4r6','b6r4','b8r2','r6b4','r8b2','swap10','base12','reverse12','b6r6','b8r4','r6b6','swap12'];
function record(obj,k,ts,q){
 const v=obj[k]??=blank();v.selected++;v[q.status]++;if(q.status!=='settled')return;v.high5000+=+(q.payout>=5000);
 for(const m of targetNames){const orders=ts[m],n=orders.length,base=ts['base'+n],hit=orders.some(t=>key(t)===key(q.actual)),was=base.some(t=>key(t)===key(q.actual));const s=v.methods[m]??={races:0,points:0,hits:0,pay:0,max:0,gain:0,loss:0};s.races++;s.points+=n;s.gain+=+(hit&&!was);s.loss+=+(!hit&&was);if(hit){s.hits++;s.pay+=q.payout;s.max=Math.max(s.max,q.payout);}}
}
function fmt(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{...v,methods:Object.fromEntries(Object.entries(v.methods).map(([m,s])=>[m,{...s,hitRate:s.races?100*s.hits/s.races:null,roi:s.points?s.pay/s.points:null,roiWithoutMax:s.points?(s.pay-s.max)/s.points:null}]))}]));}
function analyze({date,state,archive,snapshot,now},w,aggregate,days){
 const coverage={date,source:state?.records?.length??0,invalid:0,missingForecast:0,eligible:0,cutoff:null};
 if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records)||!Array.isArray(state.venues))return {status:'missing_state_or_archive',coverage};
 const at=date>='20261229'?Date.parse(snapshot?.savedAt):Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T09:10:00+09:00');
 if(!Number.isFinite(at)||at>now)return {status:'missing_cutoff',coverage};coverage.cutoff=new Date(at).toISOString();
 const ct=new Map(),day={};for(const r of state.records)ct.set(id(r),(ct.get(id(r))||0)+1);
 for(const r of state.records){
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt),h=new Date(c+32400000).getUTCHours();
  if(ct.get(id(r))!==1||!state.venues.includes(r.venue)||!w.validSavedMorningRecord(r,date)||r.collectionPhase!=='morning_08'||h<5||h>=9||c>at||d<=at+480000){coverage.invalid++;continue;}
  const f=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,now);if(!valid(f?.scenarioOrders,120)){coverage.missingForecast++;continue;}
  const x=rankedPool(f.scenarioOrders.slice(0,10),r.rankedScores);if(!x){coverage.missingForecast++;continue;}coverage.eligible++;
  const ts=methods(f.scenarioOrders,x.reverse),q=settle(r,archive,date,now,w);
  for(const k of conditions(r,x)){record(aggregate,k,ts,q);record(day,k,ts,q);}
 }
 days[date]=day;return {status:'ok',coverage};
}
// Select one candidate per fixed cohort and budget using only previous-period ROI.
// Require >=50 settled races and positive ROI delta versus the same-budget base; no fallback on target results.
function trainThenTest(early,recent,days){
 const out=[];
 for(const [k,v] of Object.entries(early))for(const n of [6,8,10,12]){
  const base=v.methods['base'+n],test=recent[k],testBase=test?.methods['base'+n];if(!base||!testBase||v.settled<50||test.settled<20)continue;
  const all=Object.entries(v.methods).filter(([m,s])=>m!=='base'+n&&s.points===s.races*n).sort((a,b)=>b[1].pay/b[1].points-a[1].pay/a[1].points||lex(a[0],b[0]));
  const best=all[0];if(!best||best[1].pay/best[1].points<=base.pay/base.points)continue;const [method,s]=best,t=test.methods[method];if(!t)continue;
  const perDay=Object.entries(days).filter(([d])=>d>='20261229').map(([d,x])=>({date:d,n:x[k]?.settled??0,roi:x[k]?.methods[method]?.points?x[k].methods[method].pay/x[k].methods[method].points:null,base:x[k]?.methods['base'+n]?.points?x[k].methods['base'+n].pay/x[k].methods['base'+n].points:null}));
  out.push({cohort:k,n,method,early:{n:s.races,roi:s.pay/s.points,baseROI:base.pay/base.points,hit:100*s.hits/s.races,baseHit:100*base.hits/base.races},recent:{n:t.races,roi:t.pay/t.points,baseROI:testBase.pay/testBase.points,hit:100*t.hits/t.races,baseHit:100*testBase.hits/testBase.races,gain:t.gain,loss:t.loss,roiWithoutMax:(t.pay-t.max)/t.points},perDay});
 }
 return out;
}
export async function run(w,kv,dates,now=Date.now()){
 const early={},recent={},days={},coverage=[];
 for(const date of dates){const [m,a,s]=await Promise.all([kv.get('morning:'+date),kv.get('result-archive:v1:'+date),date>='20261229'?readMixedSelection(kv,date,now):null]);const d=analyze({date,state:m?JSON.parse(m):null,archive:a?JSON.parse(a):null,snapshot:s,now},w,date>='20261229'?recent:early,days);coverage.push({status:d.status,...d.coverage});console.log('ROUGH_FUSION_DAY '+JSON.stringify(d));}
 const locked=trainThenTest(early,recent,days);
 // Report same fixed cohorts and budgets; limit each log line to avoid GitHub log truncation.
 for(const [k,v] of Object.entries(fmt(early)))console.log('ROUGH_FUSION_EARLY '+JSON.stringify({cohort:k,...v}));
 for(const [k,v] of Object.entries(fmt(recent)))console.log('ROUGH_FUSION_RECENT '+JSON.stringify({cohort:k,...v}));
 for(const v of locked)console.log('ROUGH_FUSION_LOCKED '+JSON.stringify(v));
 console.log('ROUGH_FUSION_COMPLETE '+JSON.stringify({coverage,lockedCandidates:locked.length,scope:'retrospective; early-selected, later compared, both dates already researched; fixed 09:10 vs saved cutoff; no actual attack rate, ST/score proxy only'}));
}
if(process.argv.includes('--self-test')){
 const b=B.flatMap(a=>B.filter(x=>x!==a).flatMap(y=>B.filter(z=>z!==a&&z!==y).map(z=>[a,y,z]))),r=rankedPool(b.slice(0,10),[80,77,70,65,50,40].map((score,i)=>({boat:i+1,score}))).reverse,ts=methods(b,r);
 for(const k of targetNames)assert.ok(valid(ts[k],ts[k].length));
 assert.deepEqual(ts.b6r4.slice(0,6),b.slice(0,6));assert.deepEqual(ts.r6b4.slice(0,6),r.slice(0,6));assert.equal(ts.swap10.length,10);
 console.log('rough fusion unique tickets and fixed budgets PASS (fixtures only)');
}
