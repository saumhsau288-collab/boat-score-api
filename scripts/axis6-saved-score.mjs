import assert from 'node:assert/strict';
const boat=x=>Number.isInteger(x)&&x>=1&&x<=6;
const ticket=x=>Array.isArray(x)&&x.length===3&&x.every(boat)&&new Set(x).size===3;
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
const versions=new Set(['fixed_20261202_gap5_10_4_v1','fixed_20261204_boat1_15_adj5_v2']);
export function evaluateSaved(slot,record,kind,now=Date.now()){
 const fail=status=>({status});
 if(slot.exclusion)return fail('excluded');
 const order=slot.result?.finishOrder;
 const same=x=>x?.date===slot.date&&x.venue===slot.venue&&x.race===slot.race;
 if(!same(slot.result)||slot.result.verified!==true||!Array.isArray(order)||order.length!==6||!order.every(boat)||new Set(order).size!==6)return fail('result_unavailable');
 if(!record)return fail('prediction_unavailable');
 if(!same(record))return fail('identity_mismatch');
 const c=Date.parse(record.morningCapturedAt),s=Date.parse(record.savedAt),d=Date.parse(record.deadlineAt);
 if(![c,s,d].every(Number.isFinite)||c>s||s>=d||d>now||[c,s,d].some(t=>day(t)!==slot.date))return fail('invalid_time');
 const p=kind==='yellow'?record.picks:kind==='embeddedG'?record.researchG:record.prediction;
 if(kind!=='yellow'){
  if(!versions.has(p?.version)||p.source!=='morning_saved'||p.trainingN!==965)return fail('invalid_version');
  if(!same(slot.morning)||slot.morning.capturedAt!==record.morningCapturedAt||Date.parse(slot.morning.deadlineAt)!==d)return fail('base_mismatch');
 }
 if(!Array.isArray(p?.main)||p.main.length!==10||!Array.isArray(p?.upset)||p.upset.length!==4||![...p.main,...p.upset].every(ticket)||new Set([...p.main,...p.upset].map(x=>x.join('-'))).size!==14)return fail('invalid_tickets');
 const actual=order.slice(0,3).join('-'),rank=p.main.findIndex(t=>t.join('-')===actual),upset=p.upset.some(t=>t.join('-')===actual);
 return {status:'evaluated',version:kind==='yellow'?'yellow_mode_'+record.mode:p.version,main6:rank>=0&&rank<6,main10:rank>=0,upset4:upset,combined14:rank>=0||upset};
}
if(process.argv.includes('--self-test')){
 const id={date:'20261204',venue:21,race:1},capturedAt='2026-12-04T00:00:00Z',deadlineAt='2026-12-04T01:00:00Z';
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const p={version:'fixed_20261204_boat1_15_adj5_v2',source:'morning_saved',trainingN:965,main:all.slice(0,10),upset:all.slice(10,14)};
 const record={...id,morningCapturedAt:capturedAt,savedAt:'2026-12-04T00:30:00Z',deadlineAt,prediction:p};
 const slot={...id,morning:{...id,capturedAt,deadlineAt},result:{...id,verified:true,finishOrder:[1,2,3,4,5,6]}};
 const now=Date.parse('2026-12-04T02:00:00Z');
 assert.equal(evaluateSaved(slot,record,'independentG',now).main6,true);
 assert.equal(evaluateSaved({...slot,exclusion:{}},record,'independentG',now).status,'excluded');
 assert.equal(evaluateSaved(slot,{...record,savedAt:deadlineAt},'independentG',now).status,'invalid_time');
 assert.equal(evaluateSaved(slot,{...record,race:2},'independentG',now).status,'identity_mismatch');
 assert.equal(evaluateSaved(slot,{...record,prediction:{...p,main:Array(10).fill([1,2,3])}},'independentG',now).status,'invalid_tickets');
 assert.equal(evaluateSaved({...slot,result:null},record,'independentG',now).status,'result_unavailable');
 assert.equal(evaluateSaved(slot,null,'independentG',now).status,'prediction_unavailable');
 assert.equal(evaluateSaved({...slot,morning:null},record,'independentG',now).status,'base_mismatch');
 console.log('AXIS_SAVED_SCORE_FIXTURE passed');
}
