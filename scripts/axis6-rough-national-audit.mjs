import assert from 'node:assert/strict';
import {buildRoughStrictResearch,readMixedSelection} from './axis6-mixed-selection.mjs';
const id=r=>r.venue+':'+r.race;
const key=t=>t.join('-');
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>Number.isInteger(x)&&x>=1&&x<=6))&&new Set(a.map(key)).size===n;
const jstHour=t=>new Date(t+32400000).getUTCHours();
const fresh=()=>({selected:0,settled:0,excluded:0,pending:0,ge2000:0,ge5000:0,ge10000:0,oneWins:0,methods:{}});
function add(out,orders,result){
 out.selected++;out[result.status]++;
 if(result.status!=='settled')return;
 const {actual,payout}=result;
 out.ge2000+=+(payout>=2000);out.ge5000+=+(payout>=5000);out.ge10000+=+(payout>=10000);out.oneWins+=+(actual[0]===1);
 for(const [k,ts] of Object.entries(orders)){
  const s=out.methods[k]??={races:0,points:0,hits:0,payout:0,maxPayout:0};
  s.races++;s.points+=ts.length;
  if(ts.some(t=>key(t)===key(actual))){s.hits++;s.payout+=payout;s.maxPayout=Math.max(s.maxPayout,payout);}
 }
}
function finish(out){for(const s of Object.values(out.methods)){s.hitRate=s.races?100*s.hits/s.races:null;s.roi=s.points?s.payout/s.points:null;s.roiWithoutMax=s.points?(s.payout-s.maxPayout)/s.points:null;}return out;}
function sourceOK(f,r,date,now){
 try{
  const u=new URL(f.source),time=Date.parse(f.capturedAt),roster=r.raceCard?.racers,ids=f.racerIdentities;
  return u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race)&&time>=Date.parse(r.deadlineAt)&&time<=now&&six(roster?.map(x=>x.boat))&&six(ids?.map(x=>x.boat))&&roster.every(x=>ids.some(y=>x.boat===y.boat&&String(x.racerId)===String(y.racerId)));
 }catch{return false;}
}
function settle(r,archive,date,now,w){
 const result=w.axisNewResearchSettlement({order:[1,2,3]},r,archive,date,now);
 if(result.status==='excluded')return {status:'excluded'};
 if(result.status==='settled'&&sourceOK(archive.records[id(r)],r,date,now))return {status:'settled',actual:result.actual,payout:result.payout};
 return {status:'pending'};
}
const cohorts=['v4All','v4Matched','nationalGate','gateInV4','gateOutsideV4','gateV4Unverified','gateInMain','gateOutsideMain','gateRejected'];
const empty=()=>Object.fromEntries(cohorts.map(k=>[k,fresh()]));
export function analyzeDay({date,state,archive,snapshot,now},w,aggregate=empty()){
 const coverage={date,scheduled:state?.venues?.length*12||0,source:state?.records?.length||0,invalid:0,eligible:0,missingForecast:0,v4Saved:snapshot?.groups?.rough?.length??null,v4SourceMismatch:0,eligibleV4:0,gateSelected:0};
 if(state?.date!==date||archive?.date!==date||snapshot?.date!==date||!Array.isArray(state.records)||!Array.isArray(state.venues)||!Array.isArray(snapshot.groups?.rough)||!Array.isArray(snapshot.groups?.main))return {coverage,status:'missing_verified_state_or_snapshot'};
 const at=Date.parse(snapshot.savedAt);
 if(!Number.isFinite(at)||at>now)throw Error('invalid cutoff');
 const counts=new Map(),rough=new Map(snapshot.groups.rough.map(r=>[id(r),r])),main=new Set(snapshot.groups.main.map(id));
 for(const r of state.records)counts.set(id(r),(counts.get(id(r))||0)+1);
 const groups=empty();
 const record=(k,orders,result)=>{add(groups[k],orders,result);add(aggregate[k],orders,result);};
 for(const r of state.records){
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt),slot=id(r),prior=rough.get(slot);
  if(counts.get(slot)!==1||!state.venues.includes(r.venue)||!w.validSavedMorningRecord(r,date)||r.collectionPhase!=='morning_08'||jstHour(c)<5||jstHour(c)>=9||c>at||d<=at+480000){coverage.invalid++;continue;}
  const result=settle(r,archive,date,now,w);
  const matched=prior&&prior.capturedAt===r.capturedAt&&prior.deadlineAt===r.deadlineAt&&valid(prior.orders,10);
  if(prior&&!matched)coverage.v4SourceMismatch++;
  if(matched)record('v4All',{frozenV4:prior.orders},result);
  const forecast=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,now);
  if(!valid(forecast?.scenarioOrders,120)){coverage.missingForecast++;continue;}
  coverage.eligible++;
  const base=forecast.scenarioOrders.slice(0,10);
  const gate=buildRoughStrictResearch(base,r.rankedScores);
  if(matched){coverage.eligibleV4++;record('v4Matched',{frozenV4:prior.orders,common10:base},result);}
  if(gate?.status!=='selected'){record('gateRejected',{common10:base},result);continue;}
  coverage.gateSelected++;
  const orders={common10:base,reverse10:gate.orders10,base8reverse4:gate.orders12};
  record('nationalGate',orders,result);
  record(matched?'gateInV4':prior?'gateV4Unverified':'gateOutsideV4',matched?{...orders,frozenV4:prior.orders}:orders,result);
  record(main.has(slot)?'gateInMain':'gateOutsideMain',orders,result);
 }
 return {status:'ok',coverage,groups:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,finish(v)]))};
}
export async function run(w,kv,dates,now=Date.now()){
 const aggregate=empty(),days=[];
 for(const date of dates){
  const [m,a,s]=await Promise.all([kv.get('morning:'+date),kv.get('result-archive:v1:'+date),readMixedSelection(kv,date,now)]);
  const day=analyzeDay({date,state:m?JSON.parse(m):null,archive:a?JSON.parse(a):null,snapshot:s,now},w,aggregate);
  days.push(day);console.log('ROUGH_NATIONAL_DAY '+JSON.stringify(day));
 }
 const result={scope:'retrospective replay; common frozen scenario top10 across all cohorts; independent selection = gap12<=5 and gap45>=5, no V4 or main filter; no learned claims; 100 yen per ticket',days:days.map(d=>({status:d.status,...d.coverage})),groups:Object.fromEntries(Object.entries(aggregate).map(([k,v])=>[k,finish(v)]))};
 console.log('ROUGH_NATIONAL_TOTAL '+JSON.stringify(result));return result;
}
export function selfTest(){
 const date='20270101',at='2027-01-01T00:00:00Z',c='2026-12-31T23:00:00Z',d='2027-01-01T04:00:00Z',now=Date.parse('2027-01-01T08:00:00Z');
 const b=[1,2,3,4,5,6],scenario=b.flatMap(a=>b.filter(x=>x!==a).flatMap(y=>b.filter(z=>z!==a&&z!==y).map(z=>[a,y,z])));
 const roster=b.map(boat=>({boat,racerId:String(4000+boat)}));
 const mk=(race,scores)=>({date,venue:1,race,capturedAt:c,deadlineAt:d,collectionPhase:'morning_08',rankedScores:scores.map((score,i)=>({boat:i+1,score})),raceCard:{racers:roster}});
 const rows=[mk(1,[80,77,70,65,50,40]),mk(2,[80,77,70,65,50,40]),mk(3,[95,77,70,65,50,40])];
 const archive={date,records:Object.fromEntries(rows.map(r=>[id(r),{capturedAt:'2027-01-01T04:08:00Z',source:'https://www.boatrace.jp/owpc/pc/race/raceresult?hd='+date+'&jcd=01&rno='+r.race,racerIdentities:roster}]))};
 const w={validSavedMorningRecord:()=>true,axisNewResearchSaved:()=>({scenarioOrders:scenario}),axisNewResearchSettlement:()=>({status:'settled',actual:[1,2,3],payout:1200})};
 const snap={date,savedAt:at,groups:{rough:[{...rows[0],orders:scenario.slice(0,10)}],main:[rows[1]]}};
 const a=analyzeDay({date,state:{date,venues:[1],records:rows},archive,snapshot:snap,now},w);
 assert.equal(a.coverage.eligible,3);assert.equal(a.groups.nationalGate.selected,2);assert.equal(a.groups.gateInV4.selected,1);assert.equal(a.groups.gateOutsideV4.selected,1);assert.equal(a.groups.gateInMain.selected,1);assert.equal(a.groups.gateRejected.selected,1);assert.equal(a.groups.nationalGate.methods.base8reverse4.points,24);
 const mismatch=structuredClone(archive);mismatch.records['1:2'].racerIdentities=mismatch.records['1:2'].racerIdentities.map((x,i)=>i===0?{...x,racerId:'9999'}:x);
 assert.equal(analyzeDay({date,state:{date,venues:[1],records:rows},archive:mismatch,snapshot:snap,now},w).groups.nationalGate.pending,1);
 console.log('national rough selection paired cohort self-test PASS (fixtures only)');
}
if(process.argv.includes('--self-test'))selfTest();
