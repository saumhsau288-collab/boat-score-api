// Offline, read-only comparison. Run from repository root with Node 22+.
// node scripts/research-g2-integrated-trace.mjs --self-test
// node scripts/research-g2-integrated-trace.mjs ./settled-pairs.json
// JSON array: [{row: saved morning record, before: archived pre-deadline evidence,
// result: independently verified official settlement}]. No live APIs or KV writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const source=fs.readFileSync('worker.js','utf8');
const guard='if(traceTrial&&(!trace||interactive||manual||weatherTrial||integratedTrial||motorOmitted||stOmittedBoats.length))return null;';
const replacement='if(traceTrial&&(!trace||interactive||manual||weatherTrial||motorOmitted||stOmittedBoats.length))return null;';
assert.equal(source.split(guard).length,2,'Worker changed; review the research adaptation before using');
async function load(code){
 const filename=path.resolve('.axis-combined-research-'+randomUUID()+'.mjs');
 try{
  fs.writeFileSync(filename,code+'\nexport {axisG2Projection};\n',{flag:'wx'});
  return await import(pathToFileURL(filename).href);
 }finally{if(fs.existsSync(filename))fs.unlinkSync(filename);}
}
const base=await load(source),trial=await load(source.replace(guard,replacement));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function valid(p){
 const ticket=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 return !!p&&ticket(p.order)&&p.main?.length===10&&p.upset?.length===10&&[...p.main,...p.upset].every(ticket)&&new Set([...p.main,...p.upset].map(t=>t.join('-'))).size===20;
}
function calculate(row,before){
 if(!before)return null;
 const d=row?.date;
 const g2=base.axisG2Projection(row,d,before);
 const integrated=base.axisG2Projection(row,d,before,null,false,false,true);
 const trace=base.axisG2Projection(row,d,before,null,false,false,false,false,true);
 const p=trial.axisG2Projection(row,d,before,null,false,false,true,false,true);
 if(![g2,integrated,trace,p].every(valid)||!p.integratedTrial||!p.traceTrial)return null;
 // The original TRACE inverse metrics do not include integrated offsets.
 // Do not present them as calibrated combined-model metrics.
 const {traceInverseMetrics,selectionMetrics,inverseSelectionMetrics,...combined}=p;
 return {g2,integrated,trace,combined:{...combined,method:'axis_g2_before_integrated_trace_research_v1'}};
}
function fixture(){
 const day='20261212',boats=[1,2,3,4,5,6];
 const row={date:day,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:'2026-12-11T23:30:00.000Z',deadlineAt:'2026-12-12T01:00:00.000Z',rankedScores:boats.map(boat=>({boat,score:62-boat*6})),predictedOrder:boats,raceCard:{statsByBoat:boats.map(boat=>({boat,nationwide:{winRate:7.8-boat*.6,secondPlaceRate:40,thirdPlaceRate:60},local:{winRate:7.6-boat*.5},motor:{secondPlaceRate:29+boat*4},averageST:.12+boat*.01})),racers:boats.map(boat=>({boat,name:'試験選手'+boat}))},morningRecent:{version:1,status:'verified',capturedAt:'2026-12-11T23:29:00.000Z',rows:boats.map(boat=>({boat,name:'試験選手'+boat,runs:50,counts:[boat*2,10,8,8,8,16-boat*2]}))}};
 const before={date:day,venue:1,race:1,capturedAt:'2026-12-12T00:50:00.000Z',deadlineAt:row.deadlineAt,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 return {row,before};
}
function selfTest(){
 const {row,before}=fixture(),d=row.date;
 const a=calculate(row,before);assert.ok(a);
 assert.equal(a.combined.traceInverseMetrics,undefined);
 assert.equal(a.combined.selectionMetrics,undefined);
 assert.ok(same(a,calculate(row,before)),'non-deterministic projection');
 for(const args of [[row,d,null],[row,d,before],[row,d,before,null,false,false,true],[row,d,before,null,false,false,false,false,true]]){
  assert.deepEqual(base.axisG2Projection(...args),trial.axisG2Projection(...args),'baseline changed');
 }
 for(const mutate of [
  x=>x.row.morningRecent.rows.pop(),
  x=>x.row.morningRecent.rows[0].name='別人',
  x=>x.row.raceCard.statsByBoat[0].motor.secondPlaceRate=0,
  x=>x.row.raceCard.statsByBoat[0].averageST=0,
  x=>x.before.weather=null,
  x=>x.before.capturedAt=x.row.deadlineAt,
  x=>x.before.exhibition.rows.pop(),
  x=>x.before.race=2
 ]){
  const x=structuredClone({row,before});mutate(x);assert.equal(calculate(x.row,x.before),null);
 }
 assert.equal(calculate(row,null),null);
 console.log('PASS: 4-method paired projection, 20 unique tickets, baseline isolation, 9 rejection cases (synthetic fixture only)');
}
function settlement(x){
 const {row,before,result:r}=x||{};
 if(!row||!before||!r||r.verified!==true||r.refundStatus!=='none'||r.date!==row.date||r.venue!==row.venue||r.race!==row.race||!Number.isFinite(Date.parse(row.deadlineAt))||Date.parse(row.deadlineAt)>=Date.now())return null;
 const f=r.finishOrder;
 if(!Array.isArray(f)||f.length!==6||new Set(f).size!==6||!f.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return null;
 const actual=f.slice(0,3).join('-');
 const payouts=Array.isArray(r.payouts)?r.payouts.filter(p=>p.combination===actual&&Number.isSafeInteger(p.yen)&&p.yen>0):[];
 return {actual,payout:payouts.length===1?payouts[0].yen:null};
}
const blank=()=>({n:0,exact:0,mainHits:0,upsetHits:0,eitherHits:0,payoutMatched:0,mainReturn:0,upsetReturn:0});
function tally(t,p,r){
 const m=p.main.some(x=>x.join('-')===r.actual),u=p.upset.some(x=>x.join('-')===r.actual);
 t.n++;t.exact+=Number(p.order.join('-')===r.actual);t.mainHits+=Number(m);t.upsetHits+=Number(u);t.eitherHits+=Number(m||u);
 if(r.payout!==null){t.payoutMatched++;t.mainReturn+=m?r.payout:0;t.upsetReturn+=u?r.payout:0;}
}
function compare(pairs){
 assert.ok(Array.isArray(pairs),'Expected JSON array of settled pairs');
 const keys=new Map();
 for(const x of pairs){const r=x?.row,k=r?.date+':'+r?.venue+':'+r?.race;keys.set(k,(keys.get(k)||0)+1);}
 const methods=['g2','integrated','trace','combined'],totals=Object.fromEntries(methods.map(k=>[k,blank()])),venues={},dates={};
 const skipped={duplicate:0,invalidSettlement:0,incompleteEvidence:0};
 for(const x of pairs){
  const r=x?.row,k=r?.date+':'+r?.venue+':'+r?.race;
  if(keys.get(k)!==1){skipped.duplicate++;continue;}
  const s=settlement(x);if(!s){skipped.invalidSettlement++;continue;}
  const p=calculate(r,x.before);if(!p){skipped.incompleteEvidence++;continue;}
  const v=venues[r.venue]??=Object.fromEntries(methods.map(k=>[k,blank()]));
  const d=dates[r.date]??=Object.fromEntries(methods.map(k=>[k,blank()]));
  for(const m of methods){tally(totals[m],p[m],s);tally(v[m],p[m],s);tally(d[m],p[m],s);}
 }
 return {mode:'retrospective_research_not_saved_predictions',input:pairs.length,matched:totals.g2.n,skipped,totals,venues,dates};
}
selfTest();
if(process.argv[2]&&process.argv[2]!=='--self-test')console.log(JSON.stringify(compare(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2));
