import assert from 'node:assert/strict';
import {buildProfiles,selectIchigeki} from './axis6-ichigeki-selection.mjs';
// Synthetic unit tests only; never a performance measurement.
const date='20261228',at=Date.parse('2026-12-28T08:30:00+09:00'),ids=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4001+i)}));
const record=(race,extra={})=>({date:'20261227',venue:1,race,verified:true,refundStatus:'none',finishOrder:[4,2,3,1,5,6],source:'https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+race+'&jcd=01&hd=20261227',capturedAt:'2026-12-27T19:00:00+09:00',racerIdentities:ids,raceTraits:{verified:true,rows:ids.map(x=>({boat:x.boat,course:x.boat,st:.15})),kimarite:'まくり'},...extra});
const archive={date:'20261227',records:Object.fromEntries(Array.from({length:12},(_,i)=>['1:'+(i+1),record(i+1)])),exclusions:{}};
const model=buildProfiles([archive],date,at);
assert.equal(model.coverage.accepted,12);assert.equal(model.profiles['4004:4'].m,12);assert.equal(model.profiles['4001:1'].w,0);
const row=(venue,race,extra={})=>({date,venue,race,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:'2026-12-28T08:00:00+09:00',deadlineAt:'2026-12-28T10:00:00+09:00',raceCard:{racers:ids,statsByBoat:ids},...extra});
const state={date,venues:[1,2],records:[1,2].flatMap(v=>Array.from({length:12},(_,i)=>row(v,i+1)))};
let result=selectIchigeki(state,model,at);assert.equal(result.report.eligible,24);assert.equal(result.rows.length,24);assert.equal(result.selectionPolicy,'all_eligible');assert.equal(new Set(result.rows.map(r=>r.venue+':'+r.race)).size,24);assert.equal(result.report.collectionComplete,true);
for(const r of result.rows){assert.equal(r.orders.length,10);assert.equal(new Set(r.orders.map(x=>x.join('-'))).size,10);assert.ok(r.orders.every(o=>o[0]!==1&&new Set(o).size===3));}
assert.equal(selectIchigeki(state,model,at,{minStarts:13}).report.insufficient,24);
assert.equal(selectIchigeki(state,model,at,{minStarts:13}).rows.length,0);
const noAttack={...model,profiles:Object.fromEntries(Object.entries(model.profiles).map(([k,p])=>[k,{...p,m:0}]))};assert.equal(selectIchigeki(state,noAttack,at).rows.length,0);
const strongInner={...model,profiles:{...model.profiles,'4001:1':{...model.profiles['4001:1'],w:7}}};assert.equal(selectIchigeki(state,strongInner,at).rows.length,0);
const partial={...state,records:state.records.map((r,i)=>i===0?{...r,officialVerified:false}:r)};assert.equal(selectIchigeki(partial,model,at).rows.length,23);
const one=selectIchigeki({...state,records:[row(1,1)]},model,at);assert.equal(one.rows.length,1);
const allVenues=Array.from({length:24},(_,i)=>i+1);const full=selectIchigeki({...state,venues:allVenues,records:allVenues.flatMap(v=>Array.from({length:12},(_,i)=>row(v,i+1)))},model,at);assert.equal(full.rows.length,288);assert.equal(full.report.eligible,288);
const dirty={...archive,records:{'1:1':record(1,{refundStatus:'yes'}),'1:2':record(2,{racerIdentities:null}),'1:3':record(3,{raceTraits:null}),'1:4':record(4,{capturedAt:'2026-12-28T09:00:00+09:00'}),'1:5':record(5,{source:'https://example.com'}),'1:6':record(6)}};
const m=buildProfiles([dirty,{...archive,date}],date,at);assert.deepEqual(m.coverage,{archives:1,records:6,accepted:1,excluded:1,invalid:1,missingIdentity:1,missingTraits:1,lateCapture:1});
assert.equal(buildProfiles([archive,archive],date,at).coverage.accepted,0);
let late=selectIchigeki({...state,records:[row(1,1,{deadlineAt:'2026-12-28T08:31:00+09:00'})]},model,at);assert.equal(late.report.expired,1);assert.equal(late.rows.length,0);assert.equal(late.report.collectionComplete,false);
assert.equal(selectIchigeki({...state,records:[row(1,1),row(1,1)]},model,at).report.verified,0);
assert.equal(selectIchigeki({...state,records:[row(1,1,{raceCard:{racers:ids,statsByBoat:ids.map((x,i)=>({...x,racerId:String(5000+i)}))}})]},model,at).report.verified,0);
assert.throws(()=>buildProfiles([], '20260230', at));assert.throws(()=>selectIchigeki(state,model,at-1000));
console.log('AXIS6 ichigeki: archive validation, lookahead, duplicates, sample size, deadline, all eligible races, zero/one/24/288 cases, 10 unique orders PASS');

const modes=['pooled_makuri','pooled_attack','pooled_attack_st','pooled_attack_st_ability'];
const stIds=ids.map(x=>({...x,averageST:x.boat===4?.12:.16}));
const stState={...state,records:state.records.map(r=>({...r,raceCard:{...r.raceCard,statsByBoat:stIds}}))};
for(const mode of modes){
 const r=selectIchigeki(stState,model,at,{mode,minStarts:10});
 assert.equal(r.rows.length,24);assert.equal(r.rows.length,r.report.eligible);
 assert.equal(r.rows[0].attackBoat,4);assert.ok(r.rows.every(x=>x.orders.length===10&&new Set(x.orders.map(o=>o.join('-'))).size===10));
 assert.equal(selectIchigeki(stState,model,at,{mode,minStarts:13}).rows.length,0);
}
assert.equal(selectIchigeki(state,model,at,{mode:'pooled_attack_st'}).rows.length,0);
assert.equal(selectIchigeki(stState,noAttack,at,{mode:'pooled_makuri'}).rows.length,0);
const shifted={...model,profiles:{...model.profiles,'4004:3':{...model.profiles['4004:4'],n:12}}};delete shifted.profiles['4004:4'];
assert.equal(selectIchigeki(stState,shifted,at,{mode:'pooled_attack',minStarts:10}).report.insufficient,0);
assert.equal(selectIchigeki(stState,shifted,at,{mode:'course_only',minStarts:10}).report.insufficient,24);
assert.throws(()=>selectIchigeki(stState,model,at,{mode:'bogus'}));
console.log('AXIS6 pooled features: eligibility, missing ST, archive evidence, cross-course sample fallback and all-race policy PASS');
