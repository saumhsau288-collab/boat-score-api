// Independent append-only experiment snapshot. Does not read or alter existing forecast keys.
import {researchMorningPlan,PAYOUT_SELECTION_START,PAYOUT_SELECTION_POLICY,PAYOUT_SELECTION_LIMIT} from './axis6-next-morning-models.mjs';
export const NEXT_MORNING_VERSION='axis6_next_morning_research_v1';
export const NEXT_MORNING_START='20270101';
export const NEXT_MORNING_POINTS=Object.freeze({agreement5:5,payout6:6,payout12:12});
export const nextMorningKey=date=>'axis6-next-morning:v1:'+date;
const day=ms=>new Date(ms+32400000).toISOString().slice(0,10).replaceAll('-','');
const stamp=s=>typeof s==='string'?Date.parse(s):NaN;
const id=r=>r.venue+':'+r.race;
const identity=r=>r&&Number.isInteger(r.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r.race)&&r.race>=1&&r.race<=12;
const triple=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
const picks=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(triple)&&new Set(a.map(String)).size===n;
const validDate=d=>typeof d==='string'&&/^20\d{6}$/.test(d);
const clockOK=(date,at)=>Number.isFinite(at)&&day(at)===date&&new Date(at+32400000).getUTCHours()>=5&&new Date(at+32400000).getUTCHours()<10;
const sourceOK=(r,date,at)=>identity(r)&&r.date===date&&Number.isFinite(stamp(r.capturedAt))&&Number.isFinite(stamp(r.deadlineAt))&&day(stamp(r.capturedAt))===date&&day(stamp(r.deadlineAt))===date&&stamp(r.capturedAt)<=at&&at<stamp(r.deadlineAt);
function uniqueIndex(rows){const out=new Map();for(const r of rows)out.set(id(r),out.has(id(r))?null:r);return out;}
export function buildNextMorningSnapshot({date,history,current,selectionAt,savedAt,complete,expected}){
 if(!validDate(date)||date<NEXT_MORNING_START||!clockOK(date,selectionAt)||!clockOK(date,savedAt)||savedAt<selectionAt||!Array.isArray(current)||!Number.isInteger(expected)||expected<1||expected>288||current.length>expected||typeof complete!=='boolean'||complete!==(current.length===expected))throw Error('invalid morning snapshot inputs');
 // Freeze only races still eligible at actual persistence time.
 const index=uniqueIndex(current);if(index.size!==current.length||[...index.values()].some(r=>!r))throw Error('duplicate current identity');
 const eligible=current.filter(r=>sourceOK(r,date,selectionAt)&&stamp(r.deadlineAt)>savedAt);
 const plan=researchMorningPlan(date,history,eligible.map(({actual,payout,status,...r})=>r));
 if(plan.status!=='research_only')return {status:plan.status,trained:plan.trained};
 const groups=Object.fromEntries(Object.entries(plan.groups).map(([k,rows])=>[k,rows.map(p=>{const r=index.get(id(p));return {...p,date,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt};})]));
 const candidate={version:NEXT_MORNING_VERSION,date,savedAt:new Date(savedAt).toISOString(),selectionAt:new Date(selectionAt).toISOString(),complete,expected,collected:current.length,eligible:eligible.length,trained:plan.trained,trainedHigh:plan.trainedHigh,trainingThrough:history.filter(r=>r.date<date).map(r=>r.date).sort().at(-1)||null,...(plan.payoutSelection?{payoutSelection:plan.payoutSelection}:{}),groups};
 if(!validateNextMorningSnapshot(candidate,date,savedAt,current))throw Error('invalid generated snapshot');
 return {status:'ready',snapshot:candidate};
}
export function validateNextMorningSnapshot(s,date,now,source){
 if(!validDate(date)||date<NEXT_MORNING_START||s?.version!==NEXT_MORNING_VERSION||s.date!==date||!validDate(s.trainingThrough)||s.trainingThrough>=date||!Number.isInteger(s.trained)||s.trained<100||!Number.isInteger(s.trainedHigh)||s.trainedHigh<0||s.trainedHigh>s.trained||!Number.isInteger(s.expected)||s.expected<1||s.expected>288||!Number.isInteger(s.collected)||s.collected<0||s.collected>s.expected||s.complete!==(s.collected===s.expected)||!Number.isInteger(s.eligible)||s.eligible<0||s.eligible>s.collected)return null;
 const at=stamp(s.selectionAt),saved=stamp(s.savedAt);
 if(!clockOK(date,at)||!clockOK(date,saved)||at>saved||saved>now||!s.groups||Object.keys(s.groups).sort().join(',')!==Object.keys(NEXT_MORNING_POINTS).sort().join(','))return null;
 const capped=date>=PAYOUT_SELECTION_START;
 if(capped?s.payoutSelection!==PAYOUT_SELECTION_POLICY:s.payoutSelection!==undefined)return null;
 const index=Array.isArray(source)?uniqueIndex(source):null;
 for(const [k,n] of Object.entries(NEXT_MORNING_POINTS)){
  const rows=s.groups[k];if(!Array.isArray(rows)||rows.length>s.eligible||(capped&&k!=='agreement5'&&rows.length>PAYOUT_SELECTION_LIMIT))return null;const seen=new Set();let prior=null;
  for(const p of rows){
   if(!sourceOK(p,date,at)||saved>=stamp(p.deadlineAt)||seen.has(id(p))||!picks(p.orders,n)||('actual' in p)||('payout' in p)||('status' in p))return null;
   if(k==='agreement5'?p.score!==null:!Number.isFinite(p.score)||p.score<(k==='payout6'?.7:.5)||p.score>1)return null;
   if(capped&&k==='payout12'){if(!Number.isFinite(p.ticketFit)||p.ticketFit<=0||p.ticketFit>1)return null;}else if(p.ticketFit!==undefined)return null;
   if(capped&&prior&&k!=='agreement5'){const order=(k==='payout12'?prior.ticketFit-p.ticketFit:0)||prior.score-p.score||p.venue-prior.venue||p.race-prior.race;if(order<0)return null;}
   prior=p;
   if(index){const r=index.get(id(p));if(!r||r.date!==date||r.capturedAt!==p.capturedAt||r.deadlineAt!==p.deadlineAt)return null;}
   seen.add(id(p));
  }
 }
 return s;
}
export function settleNextMorningSnapshot(s,settle){
 const groups={},totals={};for(const [k,n] of Object.entries(NEXT_MORNING_POINTS)){
  const t={selected:s.groups[k].length,settled:0,hits:0,paid:0,tickets:0,excluded:0,pending:0};
  groups[k]=s.groups[k].map(p=>{const q=settle(p);let status=q?.status;
   if(status==='settled'&&triple(q.actual)&&Number.isSafeInteger(q.payout)&&q.payout>0){const matched=p.orders.some(o=>String(o)===String(q.actual));t.settled++;t.hits+=Number(matched);t.tickets+=n;t.paid+=matched?q.payout:0;return {...p,status,actual:q.actual,payout:q.payout,matched};}
   if(status==='excluded')t.excluded++;else{t.pending++;status='pending';}
   return {...p,status,actual:null,payout:null,matched:null};
  });
  totals[k]={...t,hitRate:t.settled?100*t.hits/t.settled:null,roi:t.tickets?t.paid/t.tickets:null};
 }
 return {...s,groups,totals};
}

export const PAYOUT_REVISION_DATE='20270102';
export const payoutRevisionKey=date=>'axis6-next-morning:payout-revision:v1:'+date;
export function buildPayoutRevision(original,ranked,at){
 const date=original.date;
 if(date!==PAYOUT_REVISION_DATE||!Number.isFinite(at)||day(at)!==date||at<=stamp(original.savedAt))return null;
 const groups={};for(const k of ['payout6','payout12'])groups[k]=ranked[k].filter(p=>stamp(p.deadlineAt)>at+120000).slice(0,PAYOUT_SELECTION_LIMIT);
 const s={version:'axis6_payout_intraday_revision_v1',date,originalSavedAt:original.savedAt,savedAt:new Date(at).toISOString(),groups};
 return validatePayoutRevision(s,original,at);
}
export function validatePayoutRevision(s,original,now){
 const date=original?.date,at=stamp(s?.savedAt);
 if(date!==PAYOUT_REVISION_DATE||s?.version!=='axis6_payout_intraday_revision_v1'||s.date!==date||s.originalSavedAt!==original.savedAt||!Number.isFinite(at)||day(at)!==date||at<=stamp(original.savedAt)||at>now||Object.keys(s.groups||{}).sort().join(',')!=='payout12,payout6')return null;
 for(const [k,n] of [['payout6',6],['payout12',12]]){
  const rows=s.groups[k],by=new Map(original.groups[k].map(p=>[id(p),p])),seen=new Set();let prior=null;
  if(!Array.isArray(rows)||rows.length>PAYOUT_SELECTION_LIMIT)return null;
  for(const p of rows){
   const b=by.get(id(p));if(!b||seen.has(id(p))||stamp(p.deadlineAt)<=at+120000||!picks(p.orders,n)||('actual'in p)||('payout'in p)||('status'in p)||p.date!==b.date||p.capturedAt!==b.capturedAt||p.deadlineAt!==b.deadlineAt||p.score!==b.score||JSON.stringify(p.orders)!==JSON.stringify(b.orders))return null;
   if(k==='payout12'?(!Number.isFinite(p.ticketFit)||p.ticketFit<=0||p.ticketFit>1):p.ticketFit!==undefined)return null;
   if(prior&&((k==='payout12'?prior.ticketFit-p.ticketFit:0)||prior.score-p.score||p.venue-prior.venue||p.race-prior.race)<0)return null;
   seen.add(id(p));prior=p;
  }
 }
 return s;
}
