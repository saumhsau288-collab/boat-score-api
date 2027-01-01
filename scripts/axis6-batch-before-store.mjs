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
const revision=p=>p.morningDeadlineAt&&stamp(p.morningDeadlineAt)!==stamp(p.deadlineAt)?':deadline:'+stamp(p.deadlineAt):'';
const key=(date,category,p)=>'axis6-batch-before:v1:'+date+':'+category+':'+identity(p)+revision(p);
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
    .map(p=>({...p,date,category,morningSavedAt:snapshot.savedAt,...(snapshot.policy?{selectionPolicy:snapshot.policy}:{})}));
 });
}
// A verified official timetable is a separate input, not a change to the morning snapshot.
export function applyBatchBeforeDeadlines(targets,archive,date){
 if(archive?.date!==date||date<'20270101')return targets;
 return targets.map(t=>{
  const d=archive.deadlines?.[identity(t)],end=stamp(d?.deadlineAt),original=stamp(t.deadlineAt);
  if(d?.date!==date||d.venue!==t.venue||d.race!==t.race||dateAt(end)!==date||end===original)return t;
  return {...t,morningDeadlineAt:t.deadlineAt,deadlineAt:new Date(end).toISOString()};
 });
}
export function verifiedBatchBefore(target,evidence,now){
 const end=stamp(target?.deadlineAt),b=stamp(evidence?.capturedAt),m=stamp(target?.morningSavedAt);
 if(!slot(target)||!validDate(target.date)||!CATEGORIES.includes(target.category)||!validTen(target.orders)||![m,b,end,now].every(Number.isFinite)||dateAt(now)!==target.date||!(m<=b&&end-b<=900000&&b<=now&&now<end)||evidence?.date!==target.date||evidence.venue!==target.venue||evidence.race!==target.race||stamp(evidence.deadlineAt)!==end||!sourceOK(evidence.source,target.date,target))return false;
 const ex=evidence.exhibition,st=evidence.start;
 return ex?.verified===true&&six(ex.rows,r=>Number.isFinite(r.exhibitionTime)&&r.exhibitionTime>=5&&r.exhibitionTime<=9)&&st?.verified===true&&six(st.rows,r=>Number.isInteger(r.course)&&r.course>=1&&r.course<=6)&&new Set(st.rows.map(r=>r.course)).size===6;
}
export function validateBatchBefore(saved,target,now=Date.now()){
 if(!saved||saved.version!==VERSION||!target||!slot(target)||!CATEGORIES.includes(target.category)||saved.category!==target.category||saved.date!==target.date||saved.venue!==target.venue||saved.race!==target.race||saved.deadlineAt!==target.deadlineAt||saved.morningDeadlineAt!==target.morningDeadlineAt||saved.morningSavedAt!==target.morningSavedAt||!validTen(saved.orders)||!validTen(target.orders)||!same(saved.morningOrders,target.orders)||typeof saved.model!=='string'||!saved.model||!sourceOK(saved.source,target.date,target))return null;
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
 if(existing!=null){const saved=validateBatchBefore(parse(existing),target,clock());return saved?{status:'exists',saved}:{status:'invalid_existing'};}
 if(!verifiedBatchBefore(target,evidence,clock()))return {status:'deadline_passed'};
 const result=await generate(target,evidence);
 if(!validTen(result?.orders)||typeof result.model!=='string'||!result.model)return {status:'prediction_unavailable'};
 // Do not deduplicate against morning tickets, even if all ten are identical.
 const at=clock();if(!verifiedBatchBefore(target,evidence,at))return {status:'deadline_passed'};
 const saved={version:VERSION,date:target.date,category:target.category,venue:target.venue,race:target.race,deadlineAt:target.deadlineAt,...(target.morningDeadlineAt?{morningDeadlineAt:target.morningDeadlineAt}:{}),morningSavedAt:target.morningSavedAt,morningOrders:target.orders,beforeCapturedAt:evidence.capturedAt,source:evidence.source,savedAt:new Date(at).toISOString(),orders:result.orders,model:result.model};
 if(!validateBatchBefore(saved,target,at))return {status:'invalid_prediction'};
 const check=await kv.get(k);if(check!=null){const saved=validateBatchBefore(parse(check),target,clock());return saved?{status:'exists',saved}:{status:'invalid_existing'};}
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

// Category-conditioned rank movement. The common before/after rank movement is
// applied to each category's own morning tickets, not to a common replacement list.
// Coefficients are a prospective comparison, not validated gains.
export function batchBeforePrediction(target,morning,revised){
 const full=a=>Array.isArray(a)&&a.length===120&&a.every(ticket)&&new Set(a.map(String)).size===120;
 if(!validTen(target?.orders)||!CATEGORIES.includes(target.category)||!full(morning?.scenarioOrders)||!full(revised?.scenarioOrders)||revised.phase!=='before'||revised.coverage?.exhibition!==true||revised.coverage?.course!==true)return null;
 const a=new Map(morning.scenarioOrders.map((t,i)=>[String(t),i])),b=new Map(revised.scenarioOrders.map((t,i)=>[String(t),i]));
 const base=new Map(target.orders.map((t,i)=>[String(t),i]));
 const sameHead=new Set(target.orders.map(t=>t[0]));
 // Preserve the first-place scenario of each selected category. Ichigeki
 // explicitly excludes boat 1 as winner, just as the frozen selection does.
 const allowed=t=>sameHead.has(t[0])&&(target.category!=='ichigeki'||t[0]!==1);
 const rank=t=>{const k=String(t),i=base.get(k);
  if(i!==undefined)return i;
  const distance=Math.min(...target.orders.map(o=>o.reduce((n,x,j)=>n+Number(x!==t[j]),0)));
  return 10+8*(distance-1)+(a.get(k)/120)*8;
 };
 const scored=revised.scenarioOrders.filter(allowed).map(t=>({t,s:rank(t)+(b.get(String(t))-a.get(String(t)))*.20}));
 const orders=scored.sort((x,y)=>x.s-y.s||b.get(String(x.t))-b.get(String(y.t))).slice(0,10).map(x=>x.t.slice());
 return validTen(orders)?{model:'axis6_category_rank_movement_before_trial_v1:'+target.category,orders}:null;
}
export const batchBeforeId=target=>target.category+':'+identity(target)+revision(target);
const dayKey=date=>'axis6-batch-before:day-index:v1:'+date;
export async function readBatchBeforeDay(kv,date,targets,now=Date.now()){
 const raw=parse(await kv.get(dayKey(date))),result={};
 if(raw?.date!==date||raw.version!==VERSION||!raw.entries)return result;
 for(const t of targets){const id=batchBeforeId(t),v=validateBatchBefore(raw.entries[id],t,now);if(v)result[id]=v;}
 return result;
}
// Read model output only through the daily index to minimize phone refresh KV reads.
// Only scheduler writes this derived index; authoritative per-category save stays immutable.
export async function publishBatchBeforeDay(kv,date,targets,additions,now=Date.now()){
 if(!Object.keys(additions).length)return;
 const old=parse(await kv.get(dayKey(date))),entries=old?.date===date&&old.version===VERSION&&old.entries?{...old.entries}:{};
 for(const t of targets){const id=batchBeforeId(t),v=validateBatchBefore(additions[id],t,now);if(v&&!validateBatchBefore(entries[id],t,now))entries[id]=v;}
 await kv.put(dayKey(date),JSON.stringify({date,version:VERSION,entries}),{expirationTtl:31536000});
}
// Equal-cohort comparison in addition to all-morning totals.
export function batchBeforeComparison(rows){
 const available=rows.filter(p=>validTen(p.before?.orders));
 return {...batchBeforeTotals(rows),matchedMorning:batchBeforeTotals(available).morning,added:available.length};
}
