import {buildAdditionalExclusionAudit} from './axis6-category-exclusion.mjs';
// AXIS6 daily ichigeki shadow storage. Only a single authorized scheduler may write.
// KV is eventually consistent: callers must serialize writes; this module does not provide a lock.
import {selectIchigeki,VERSION as MODEL_VERSION} from './axis6-ichigeki-selection.mjs';
export const SNAPSHOT_VERSION='axis6_ichigeki_daily_shadow_v1',AVAILABLE_FROM='20261229';
const day=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replaceAll('-',''):null;
const slot=r=>Number.isInteger(r?.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r?.race)&&r.race>=1&&r.race<=12;
const sid=r=>r.venue+':'+r.race;
const ticket=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
const key=date=>'axis6-ichigeki:shadow:v1:'+date;
const officialResult=(r,date)=>{try{const u=new URL(r.source);return u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race)}catch{return false;}};
const readJSON=raw=>{try{return JSON.parse(raw)}catch{return null}};
const policy={mode:'unified_attack',minStarts:10,selectionPolicy:'all_eligible'};
const order=(a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race;
function validate(saved,date,now){
 const at=Date.parse(saved?.savedAt),modelAt=Date.parse(saved?.modelAsOf),earliest=Date.parse(saved?.earliestDeadlineAt);
 if(saved?.version!==SNAPSHOT_VERSION||saved.modelVersion!==MODEL_VERSION||saved.date!==date||date<AVAILABLE_FROM||day(at)!==date||at>now||day(modelAt)!==date||modelAt>at||day(earliest)!==date||earliest<=at+120000||!['pooled_attack',policy.mode].includes(saved.mode)||saved.minStarts!==policy.minStarts||saved.selectionPolicy!==policy.selectionPolicy||saved.report?.collectionComplete!==true||!Array.isArray(saved.venues)||!saved.venues.length||new Set(saved.venues).size!==saved.venues.length||!saved.venues.every(v=>Number.isInteger(v)&&v>=1&&v<=24)||saved.report.verified!==12*saved.venues.length||saved.report.expired!==0||!Number.isSafeInteger(saved.trainingRaces)||saved.trainingRaces<1)return null;
 const r=saved.report,rows=saved.rows;
 if(!Number.isInteger(r.profileComplete)||r.profileComplete<1||!Number.isInteger(r.insufficient)||r.insufficient<0||r.profileComplete+r.insufficient!==r.verified||!Array.isArray(rows)||rows.length!==r.eligible||rows.length>r.profileComplete||!rows.every(slot)||new Set(rows.map(sid)).size!==rows.length)return null;
 for(const [i,p] of rows.entries()){
  if(!slot(p)||!saved.venues.includes(p.venue)||p.rank!==i+1||day(Date.parse(p.deadlineAt))!==date||Date.parse(p.deadlineAt)<earliest||!Number.isFinite(p.score)||p.score<0||!Number.isFinite(p.innerWinRate)||p.innerWinRate<0||p.innerWinRate>.5||!Number.isFinite(p.attackRate)||p.attackRate<.05||p.attackRate>2||p.score!==p.attackRate*(1-p.innerWinRate)||!Number.isInteger(p.attackBoat)||p.attackBoat<2||p.attackBoat>6||!Array.isArray(p.orders)||p.orders.length!==10||!p.orders.every(ticket)||new Set(p.orders.map(t=>t.join('-'))).size!==10||p.orders.some(t=>t[0]===1)||!Array.isArray(p.starts)||!Array.isArray(p.allStarts)||p.starts.length!==6||p.allStarts.length!==6||!p.starts.every((n,j)=>Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(p.allStarts[j])&&p.allStarts[j]>=Math.max(n,policy.minStarts)))return null;
  if(saved.mode===policy.mode&&(!Number.isFinite(p.stAdvantage)||p.stAdvantage<.03-1e-9||!Number.isSafeInteger(p.venuePrior)||p.venuePrior<100||typeof p.outerStrong!=='boolean'))return null;
  if(i&&order(rows[i-1],p)>0)return null;
 }
 return saved;
}
export async function readIchigekiSnapshot(kv,date,now=Date.now()){
 if(!kv||typeof date!=='string'||date<AVAILABLE_FROM)return null;
 const raw=await kv.get(key(date));return raw?validate(readJSON(raw),date,now):null;
}
export async function freezeIchigekiSnapshot(kv,state,model,{verify,clock=Date.now}={}){
 const date=state?.date,at=clock();
 if(!kv||typeof verify!=='function'||typeof date!=='string'||date<AVAILABLE_FROM||day(at)!==date)return {status:'outside_window'};
 const existing=await kv.get(key(date));
 if(existing!==null&&existing!==undefined)return {status:validate(readJSON(existing),date,at)?'saved_or_verified':'invalid_existing'};
 if(state.status!=='completed'||!Array.isArray(state.records)||!Array.isArray(state.venues)||!state.venues.length||new Set(state.venues).size!==state.venues.length||state.records.length!==state.venues.length*12||!state.records.every(r=>slot(r)&&state.venues.includes(r.venue)&&verify(r,date)))return {status:'waiting_for_complete_collection'};
 const earliest=Math.min(...state.records.map(r=>Date.parse(r.deadlineAt)));
 if(day(earliest)!==date||earliest<=at+120000)return {status:'deadline_passed'};
 if(model?.version!==MODEL_VERSION||model.date!==date||day(Date.parse(model.asOf))!==date||Date.parse(model.asOf)>at||!Number.isSafeInteger(model.coverage?.accepted)||model.coverage.accepted<1)return {status:'waiting_for_model'};
 const selected=selectIchigeki(state,model,at,policy),r=selected.report;
 if(!r.collectionComplete||r.expired||r.verified!==state.records.length)return {status:'waiting_for_complete_collection'};
 if(!r.profileComplete)return {status:'insufficient_profiles',verified:r.verified,insufficient:r.insufficient};
 const snapshot={version:SNAPSHOT_VERSION,modelVersion:MODEL_VERSION,date,savedAt:new Date(at).toISOString(),modelAsOf:model.asOf,trainingRaces:model.coverage.accepted,earliestDeadlineAt:new Date(earliest).toISOString(),venues:[...state.venues],...policy,report:r,rows:selected.rows.map((p,i)=>({...p,rank:i+1}))};
 snapshot.categoryExclusionAudit=buildAdditionalExclusionAudit({ichigeki:snapshot.rows},state.records);
 if(!validate(snapshot,date,at))return {status:'invalid_selection'};
 const check=await kv.get(key(date));
 if(check!==null&&check!==undefined)return {status:validate(readJSON(check),date,clock())?'saved_or_verified':'invalid_existing'};
 const writeAt=clock();
 if(day(writeAt)!==date||writeAt<at||earliest<=writeAt+120000)return {status:'deadline_passed'};
 await kv.put(key(date),JSON.stringify(snapshot),{expirationTtl:31536000});
 return {status:'saved_or_verified',selected:r.eligible,insufficient:r.insufficient,verified:r.verified};
}
export function settleIchigekiSnapshot(saved,archive,now=Date.now()){
 const snap=validate(saved,saved?.date,now);if(!snap)return null;
 const totals={selected:snap.rows.length,settled:0,hit:0,excluded:0,pending:0,payout:0,highPayoutHit:0};
 const rows=snap.rows.map(p=>{
  const pending=()=>{totals.pending++;return {...p,status:'pending',matched:null,actual:null,payout:null}};
  if(Date.parse(p.deadlineAt)>now||archive?.date!==snap.date)return pending();
  const k=sid(p),x=archive.records?.[k],ex=archive.exclusions?.[k],id=r=>r?.date===snap.date&&r.venue===p.venue&&r.race===p.race&&officialResult(r,snap.date)&&Number.isFinite(Date.parse(r.capturedAt))&&Date.parse(r.capturedAt)>=Date.parse(p.deadlineAt)&&Date.parse(r.capturedAt)<=now;
  if(id(ex)||id(x)&&x.refundStatus==='yes'){totals.excluded++;return {...p,status:'excluded',matched:null,actual:null,payout:null};}
  const f=x?.finishOrder;if(!id(x)||x.verified!==true||x.refundStatus!=='none'||!Array.isArray(f)||f.length!==6||new Set(f).size!==6||!f.every(b=>Number.isInteger(b)&&b>=1&&b<=6))return pending();
  const actual=f.slice(0,3),pay=x.payouts?.length===1?x.payouts[0]:null;
  if(pay?.combination!==actual.join('-')||!Number.isSafeInteger(pay.yen)||pay.yen<=0)return pending();
  const hit=p.orders.some(t=>t.join('-')===pay.combination);totals.settled++;if(hit){totals.hit++;totals.payout+=pay.yen;totals.highPayoutHit+=Number(pay.yen>=10000);}
  return {...p,status:'settled',matched:hit,actual,payout:pay.yen};
 });
 return {...snap,rows,totals:{...totals,hitRate:totals.settled?100*totals.hit/totals.settled:null,roi:totals.settled?100*totals.payout/(1000*totals.settled):null}};
}
