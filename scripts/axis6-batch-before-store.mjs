// Independent additional 10 tickets; no mutation of frozen morning snapshots.
// The caller must be a serialized, authorized scheduler; KV is not a lock.
export const VERSION='axis6_batch_before_v1';
export const CATEGORIES=['main','hole','rough','v4hole','v4rough','ichigeki'];
const dateAt=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replaceAll('-',''):null;
const stamp=t=>Date.parse(t||'');
const slot=p=>Number.isInteger(p?.venue)&&p.venue>=1&&p.venue<=24&&Number.isInteger(p.race)&&p.race>=1&&p.race<=12;
const ticket=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
export const validTen=t=>Array.isArray(t)&&t.length===10&&t.every(ticket)&&new Set(t.map(String)).size===10;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identity=p=>p.venue+':'+p.race;
const key=(date,category,p)=>'axis6-batch-before:v1:'+date+':'+category+':'+identity(p);
const validDate=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&d>='20261229';
const sourceOK=(s,date,p)=>{try{const u=new URL(s);return u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/beforeinfo'&&u.searchParams.get('hd')===date&&Number(u.searchParams.get('jcd'))===p.venue&&Number(u.searchParams.get('rno'))===p.race;}catch{return false;}};
function six(rows,check){return Array.isArray(rows)&&rows.length===6&&new Set(rows.map(r=>r.boat)).size===6&&rows.every(r=>Number.isInteger(r.boat)&&r.boat>=1&&r.boat<=6&&check(r));}
export function batchBeforeTargets(mixed,ichigeki,date){
 if(!validDate(date))return [];
 const groups=mixed?.date===date?mixed.groups:null,comparison=mixed?.date===date?mixed.comparisonGroups:null,fit=mixed?.policy==='axis6_fit_threshold_v4';
 const sources=[['main',groups?.main,mixed],['hole',fit?comparison?.hole:groups?.hole,mixed],['rough',fit?comparison?.rough:groups?.rough,mixed],['v4hole',fit?groups?.hole:null,mixed],['v4rough',fit?groups?.rough:null,mixed],['ichigeki',ichigeki?.date===date?ichigeki.rows:null,ichigeki]];
 return sources.flatMap(([category,rows,snapshot])=>{
  if(!Array.isArray(rows)||dateAt(stamp(snapshot?.savedAt))!==date)return [];
  const counts=new Map();for(const p of rows)if(slot(p))counts.set(identity(p),(counts.get(identity(p))||0)+1);
  return rows.filter(p=>slot(p)&&counts.get(identity(p))===1&&validTen(p.orders)&&dateAt(stamp(p.deadlineAt))===date&&stamp(snapshot.savedAt)<stamp(p.deadlineAt))
    .map(p=>({...p,date,category,morningSavedAt:snapshot.savedAt}));
 });
}
export function verifiedBatchBefore(target,evidence,now){
 const end=stamp(target?.deadlineAt),b=stamp(evidence?.capturedAt),m=stamp(target?.morningSavedAt);
 if(!slot(target)||!validDate(target.date)||!CATEGORIES.includes(target.category)||!validTen(target.orders)||![m,b,end,now].every(Number.isFinite)||dateAt(now)!==target.date||!(m<=b&&end-b<=900000&&b<=now&&now<end)||evidence?.date!==target.date||evidence.venue!==target.venue||evidence.race!==target.race||stamp(evidence.deadlineAt)!==end||!sourceOK(evidence.source,target.date,target))return false;
 const ex=evidence.exhibition,st=evidence.start;
 return ex?.verified===true&&six(ex.rows,r=>Number.isFinite(r.exhibitionTime)&&r.exhibitionTime>=5&&r.exhibitionTime<=9)&&st?.verified===true&&six(st.rows,r=>Number.isInteger(r.course)&&r.course>=1&&r.course<=6)&&new Set(st.rows.map(r=>r.course)).size===6;
}
export function validateBatchBefore(saved,target,now=Date.now()){
 if(!saved||saved.version!==VERSION||!target||!slot(target)||!CATEGORIES.includes(target.category)||saved.category!==target.category||saved.date!==target.date||saved.venue!==target.venue||saved.race!==target.race||saved.deadlineAt!==target.deadlineAt||saved.morningSavedAt!==target.morningSavedAt||!validTen(saved.orders)||!validTen(target.orders)||!same(saved.morningOrders,target.orders)||typeof saved.model!=='string'||!saved.model||!sourceOK(saved.source,target.date,target))return null;
 const m=stamp(saved.morningSavedAt),b=stamp(saved.beforeCapturedAt),s=stamp(saved.savedAt),d=stamp(saved.deadlineAt);
 return [m,b,s,d,now].every(Number.isFinite)&&m<=b&&d-b<=900000&&b<=s&&s<d&&s<=now&&dateAt(d)===target.date?saved:null;
}
const parse=raw=>{try{return JSON.parse(raw);}catch{return null;}};
export async function readBatchBefore(kv,target,now=Date.now()){
 if(!kv||!target||!slot(target)||!validDate(target.date)||!CATEGORIES.includes(target.category))return null;
 return validateBatchBefore(parse(await kv.get(key(target.date,target.category,target))),target,now);
}
export async function saveBatchBefore(kv,target,evidence,generate,clock=Date.now){
 if(!kv||typeof generate!=='function'||!verifiedBatchBefore(target,evidence,clock()))return {status:'not_eligible'};
 const k=key(target.date,target.category,target);
 const existing=await kv.get(k);
 if(existing!=null)return {status:validateBatchBefore(parse(existing),target,clock())?'exists':'invalid_existing'};
 if(!verifiedBatchBefore(target,evidence,clock()))return {status:'deadline_passed'};
 const result=await generate(target,evidence);
 if(!validTen(result?.orders)||typeof result.model!=='string'||!result.model)return {status:'prediction_unavailable'};
 // Do not deduplicate against morning tickets, even if all ten are identical.
 const at=clock();if(!verifiedBatchBefore(target,evidence,at))return {status:'deadline_passed'};
 const saved={version:VERSION,date:target.date,category:target.category,venue:target.venue,race:target.race,deadlineAt:target.deadlineAt,morningSavedAt:target.morningSavedAt,morningOrders:target.orders,beforeCapturedAt:evidence.capturedAt,source:evidence.source,savedAt:new Date(at).toISOString(),orders:result.orders,model:result.model};
 if(!validateBatchBefore(saved,target,at))return {status:'invalid_prediction'};
 const check=await kv.get(k);if(check!=null)return {status:validateBatchBefore(parse(check),target,clock())?'exists':'invalid_existing'};
 if(!verifiedBatchBefore(target,evidence,clock()))return {status:'deadline_passed'};
 await kv.put(k,JSON.stringify(saved),{expirationTtl:31536000});
 return {status:'saved',saved};
}
// Caller supplies the already verified official settlement; refunds/accidents are excluded.
export function batchBeforeTotals(rows){
 const total=()=>({settled:0,hit:0,payout:0,stake:0,hitRate:null,roi:null});
 const morning=total(),before=total(),combined=total();let pending=0,excluded=0,missing=0;
 for(const p of rows){
  if(p.status==='excluded'){excluded++;continue;}
  if(p.status!=='settled'||!ticket(p.actual)||!Number.isSafeInteger(p.payout)||p.payout<=0||!validTen(p.orders)){pending++;continue;}
  const mh=p.orders.some(t=>same(t,p.actual)),add=p.before?.orders;
  morning.settled++;morning.hit+=+mh;morning.stake+=1000;morning.payout+=mh?p.payout:0;
  if(!validTen(add)){missing++;continue;}
  const bh=add.some(t=>same(t,p.actual));before.settled++;before.hit+=+bh;before.stake+=1000;before.payout+=bh?p.payout:0;
  combined.settled++;combined.hit+=+(mh||bh);combined.stake+=2000;combined.payout+=(+mh + +bh)*p.payout;
 }
 for(const t of [morning,before,combined])if(t.settled){t.hitRate=100*t.hit/t.settled;t.roi=100*t.payout/t.stake;}
 return {morning,before,combined,pending,excluded,missing};
}
