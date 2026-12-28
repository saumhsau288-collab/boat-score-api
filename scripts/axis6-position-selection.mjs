// Six-position research model; preview-only shadow. Never changes baseline forecasts.
import model from './axis6-position-model-data.mjs';
export const POSITION_VERSION='axis6_position_selection_shadow_v1';
const R=[0,1,2,3,4,5], empty6=[0,0,0,0,0,0],empty2=[0,0];
const permutations=a=>a.length===0?[[]]:a.flatMap(i=>permutations(a.filter(j=>j!==i)).map(p=>[i,...p]));
const triples=R.flatMap(i=>R.filter(j=>i!==j).flatMap(j=>R.filter(k=>k!==i&&k!==j).map(k=>[i,j,k])));
const terms=triples.map(o=>({o,rest:permutations(R.filter(i=>!o.includes(i)))}));
const sum=a=>a.reduce((s,x)=>s+x,0), clamp=x=>Math.min(1,Math.max(-1,x)), day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const key=(v,i)=>[i,v.filter(x=>x.ability>v[i].ability).length,v.slice(Math.floor(i/3)*3,Math.floor(i/3)*3+3).filter(x=>x.averageST<v[i].averageST).length];
function posKey(v,i,j){
 const {ability:a,averageST:st}=v[i],ar=v.filter(x=>x.ability>a).length,sr=v.filter(x=>x.averageST<st).length;
 const inner=v[Math.max(0,i-1)],outer=v[Math.min(5,i+1)];
 const f=[[ar],[ar,+(a>=inner.ability),+(a>=outer.ability)],[Math.floor(ar/2),Math.floor(sr/2)],[Math.floor(ar/2),+(sr>=3)],[ar,Math.floor(sr/2)],[ar,sr,+(i>0&&st-inner.averageST>=.02)]];
 return [i,j,...f[j]];
}
const boatOK=b=>Number.isInteger(b)&&b>=1&&b<=6;
const sid=v=>v.venue+':'+v.race;
const slotOK=v=>Number.isInteger(v?.venue)&&v.venue>=1&&v.venue<=24&&Number.isInteger(v?.race)&&v.race>=1&&v.race<=12;
const validInput=x=>Array.isArray(x)&&x.length===6&&x.every((v,i)=>v.boat===i+1&&/^\d{4}$/.test(v.racerId)&&Number.isFinite(model.abilities[v.racerId])&&typeof v.averageST==='number'&&v.averageST>=.01&&v.averageST<=.5)&&new Set(x.map(v=>v.racerId)).size===6;
export function positionPrediction(input){
 if(!validInput(input))return null;
 const v=input.map(x=>({...x,ability:model.abilities[x.racerId]}));
 const q=R.map(i=>{
  const k=key(v,i),c=model.t[k]??empty6,b=model.b[i]??empty6,d=model.pooled[[i,Math.floor(k[1]/2)]]??empty6;
  const p=R.map(j=>(c[j]+20*(b[j]+1)/(sum(b)+6))/(sum(c)+20));
  return R.map(j=>{const c=model.pos[posKey(v,i,j)]??empty2;const pj=(c[1]+20*p[j])/(sum(c)+20);return (d[j]+50*pj)/(sum(d)+50);});
 });
 const product=(o,offset)=>o.reduce((p,i,j)=>p*q[i][j+offset],1);
 const weights=terms.map(({o,rest},i)=>({o,i,w:product(o,0)*sum(rest.map(r=>product(r,3)))}));
 const total=sum(weights.map(x=>x.w));
 weights.sort((a,b)=>b.w-a.w||a.i-b.i);
 const top=weights.slice(0,10),mass=sum(top.map(x=>x.w))/total;
 const st=v.map(x=>x.averageST),slow=clamp((sum(st.slice(3))-sum(st.slice(0,3)))/3/.02),corner=clamp((v[3].ability-v[2].ability)/10);
 return {orders:top.map(x=>x.o.map(i=>i+1)),mass,selectionScore:mass*(1+.20*slow),cornerScore:mass*(1+.15*(slow+corner)/2)};
}
function rowInput(row,date,at){
 if(!slotOK(row)||row.date!==date||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||row.collectionPhase!=='morning_08')return null;
 const c=Date.parse(row.capturedAt),d=Date.parse(row.deadlineAt);
 if(!Number.isFinite(c)||!Number.isFinite(d)||day(c)!==date||day(d)!==date||c>at||d<=at+120000)return null;
 const stats=row.raceCard?.statsByBoat,roster=row.raceCard?.racers;
 if(!Array.isArray(stats)||!Array.isArray(roster)||stats.length!==6||roster.length!==6||new Set(roster.map(x=>x.boat)).size!==6||!roster.every(x=>boatOK(x.boat)))return null;
 const input=stats.map(x=>({boat:x.boat,racerId:String(x.racerId??''),averageST:x.averageST})).sort((a,b)=>a.boat-b.boat);
 if(!validInput(input)||!input.every(x=>roster.some(r=>r.boat===x.boat&&String(r.racerId)===x.racerId)))return null;
 return input;
}
// Before 09:00, only a complete morning collection may be frozen. The existing
// 09:00–09:14 fallback and all previously saved snapshots remain valid.
const windowOK=(date,at,complete=false)=>{
 if(!Number.isFinite(at)||day(at)!==date)return false;
 const t=new Date(at+32400000),h=t.getUTCHours();
 return (h>=(date>='20261229'?5:8)&&h<9&&complete===true)||(h===9&&t.getUTCMinutes()<15);
};
export function positionSelectionSnapshot(records,date,at,collectionComplete=false){
 if(date<model.availableFrom||!windowOK(date,at,collectionComplete)||!Array.isArray(records))return null;
 const counts=new Map();
 for(const r of records)if(slotOK(r))counts.set(sid(r),(counts.get(sid(r))??0)+1);
 const candidates=[];
 for(const row of records){
  if(!slotOK(row)||counts.get(sid(row))!==1)continue;
  const input=rowInput(row,date,at);if(!input)continue;
  const p=positionPrediction(input);if(!p)continue;
  candidates.push({venue:row.venue,race:row.race,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,input,...p});
 }
 if(!candidates.length)return null;
 candidates.sort((a,b)=>b.selectionScore-a.selectionScore||a.venue-b.venue||a.race-b.race);
 const rows=candidates.slice(0,20).map((r,i)=>({...r,rank:i+1}));
 return {version:POSITION_VERSION,modelVersion:model.version,modelAvailableFrom:model.availableFrom,date,savedAt:new Date(at).toISOString(),collectionComplete:collectionComplete===true,eligible:candidates.length,rows};
}
const storageKey=date=>'axis6-position-selection:shadow:v1:'+date;
export function positionSelectionRead(saved,date,now=Date.now()){
 const at=Date.parse(saved?.savedAt);
 if(saved?.version!==POSITION_VERSION||saved.modelVersion!==model.version||saved.modelAvailableFrom!==model.availableFrom||date<model.availableFrom||saved.date!==date||!windowOK(date,at,saved.collectionComplete)||at>now||typeof saved.collectionComplete!=='boolean'||!Number.isInteger(saved.eligible)||saved.eligible<1||saved.eligible>288||!Array.isArray(saved.rows)||saved.rows.length!==Math.min(saved.eligible,20)||new Set(saved.rows.map(sid)).size!==saved.rows.length)return null;
 for(const [i,r] of saved.rows.entries()){
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt);
  if(!slotOK(r)||r.rank!==i+1||!Number.isFinite(c)||!Number.isFinite(d)||day(c)!==date||day(d)!==date||c>at||d<=at+120000)return null;
  const p=positionPrediction(r.input);
  if(!p||JSON.stringify(p.orders)!==JSON.stringify(r.orders)||p.mass!==r.mass||p.selectionScore!==r.selectionScore||p.cornerScore!==r.cornerScore)return null;
  if(i&&[saved.rows[i-1],r].sort((a,b)=>b.selectionScore-a.selectionScore||a.venue-b.venue||a.race-b.race)[0]!==saved.rows[i-1])return null;
 }
 return saved;
}
export async function readPositionSelection(kv,date,now=Date.now()){
 if(date<model.availableFrom)return null;
 const raw=await kv.get(storageKey(date));return raw?positionSelectionRead(JSON.parse(raw),date,now):null;
}
// Only call from the existing morning / before scheduler. No overwrites.
export async function freezePositionSelection(kv,records,date,collectionComplete,clock=Date.now){
 const old=await kv.get(storageKey(date));if(old)return positionSelectionRead(JSON.parse(old),date,clock());
 const snap=positionSelectionSnapshot(records,date,clock(),collectionComplete);if(!snap)return null;
 if(await kv.get(storageKey(date)))return readPositionSelection(kv,date,clock());
 const now=clock();if(!windowOK(date,now,snap.collectionComplete)||snap.rows.some(r=>Date.parse(r.deadlineAt)<=now+120000))return null;
 await kv.put(storageKey(date),JSON.stringify(snap),{expirationTtl:31536000});
 return snap;
}

// Freeze only after the persisted, verified scheduled cohort is complete at 08:xx.
// At 09:10–09:14 the caller may explicitly permit the existing partial fallback.
export async function freezePositionFromMorningState(kv,state,date,verify,allowPartial=false,clock=Date.now){
 const now=clock();
 if(!kv||date<model.availableFrom||!windowOK(date,now,true))return {status:'outside_window'};
 const old=await readPositionSelection(kv,date,now);
 if(old)return {status:'saved_or_verified',eligible:old.eligible,selected:old.rows.length,collectionComplete:old.collectionComplete};
 const venues=state?.date===date&&Array.isArray(state.venues)?state.venues:[];
 if(!venues.length||new Set(venues).size!==venues.length||!venues.every(v=>Number.isInteger(v)&&v>=1&&v<=24)||!Array.isArray(state.records))return {status:'waiting_for_collection',count:0};
 const scheduled=new Set(venues),counts=new Map();
 for(const r of state.records)if(slotOK(r)&&scheduled.has(r.venue))counts.set(sid(r),(counts.get(sid(r))??0)+1);
 const candidates=state.records.filter(r=>slotOK(r)&&scheduled.has(r.venue)&&counts.get(sid(r))===1&&r.collectionPhase==='morning_08'&&verify(r,date));
 const complete=venues.every(v=>candidates.filter(r=>r.venue===v).length===12);
 const h=new Date(now+32400000);
 const fallback=allowPartial===true&&h.getUTCHours()===9&&h.getUTCMinutes()>=10;
 if(!complete&&!fallback)return {status:'waiting_for_collection',count:candidates.length};
 const snap=await freezePositionSelection(kv,candidates,date,complete,clock);
 return snap?{status:'saved_or_verified',eligible:snap.eligible,selected:snap.rows.length,collectionComplete:snap.collectionComplete}:{status:'unavailable'};
}
