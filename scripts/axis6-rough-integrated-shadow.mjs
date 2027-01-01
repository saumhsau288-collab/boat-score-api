// Frozen retrospective candidate; shadow only, no production activation.
export const ROUGH_INTEGRATED_VERSION='axis6_rough_integrated_shadow_v1';
const key=t=>t.join('-');
export function buildRoughIntegratedShadow(base,rank){
 if(!Array.isArray(base)||base.length<10||!base.slice(0,10).every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))||new Set(base.slice(0,10).map(key)).size!==10)return null;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x?.boat)).size!==6||!rank.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return null;
 const r=rank.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const gap12=r[0].score-r[1].score,gap45=r[3].score-r[4].score;
 if(gap12>5||gap45<5)return null;
 const outer=r.slice(0,2).filter(x=>x.boat>=4).length,one=r.findIndex(x=>x.boat===1)+1;
 const group=outer===2?'B':one===2||one===3?'A':outer===1?'C':null;
 if(!group)return null;
 const orders=base.slice(0,group==='A'?8:10).map(t=>t.slice()),seen=new Set(orders.map(key)),extra=[];
 for(const [a,b,c] of orders){
  const candidates=group==='A'?[[b,a,c]]:group==='C'?[[a,c,b]]:[[b,a,c],[c,b,a],[a,c,b]];
  for(const t of candidates){const k=key(t);if(!seen.has(k)){seen.add(k);extra.push(t);}}
 }
 const indexes=group==='A'?[0,1,2,3,6,7]:group==='B'?[0,1,2,3]:[2,3,6,7];
 return {version:ROUGH_INTEGRATED_VERSION,group,gap12,gap45,orders:orders.concat(indexes.filter(i=>i<extra.length).map(i=>extra[i]))};
}


 // Build an independent morning cohort from verified, pre-deadline records.
 // Caller supplies the same verified forecast accessor used in the read-only audit.
export function buildRoughMorningShadow(records,date,now,verify,forecast){
 if(!Array.isArray(records)||!/^\d{8}$/.test(date)||!Number.isFinite(now))return null;
 const counts=new Map(),rows=[];
 for(const r of records){const k=r.venue+':'+r.race;counts.set(k,(counts.get(k)||0)+1);}
 for(const r of records){
  if(counts.get(r.venue+':'+r.race)!==1||r.collectionPhase!=='morning_08'||!verify(r,date))continue;
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt);
  if(!Number.isFinite(c)||!Number.isFinite(d)||c>now||d<=now+480000)continue;
  const local=new Date(c+32400000),hour=local.getUTCHours();
  if(hour<5||hour>=9||local.toISOString().slice(0,10).replaceAll('-','')!==date)continue;
  const f=forecast(r,date,now),p=buildRoughIntegratedShadow(f?.scenarioOrders,r.rankedScores);
  if(p)rows.push({venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,...p});
 }
 rows.sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)||a.venue-b.venue||a.race-b.race);
 return {version:ROUGH_INTEGRATED_VERSION,date,savedAt:new Date(now).toISOString(),rows};
}


export const roughMorningShadowKey=date=>ROUGH_INTEGRATED_VERSION+':'+date;
export async function freezeRoughMorningShadow(kv,records,date,now,verify,forecast){
 if(!kv||!/^\d{8}$/.test(date)||date<'20270102')return {status:'invalid_input'};
 const key=roughMorningShadowKey(date);
 if(await kv.get(key))return {status:'already_saved'};
 const snapshot=buildRoughMorningShadow(records,date,now,verify,forecast);
 if(!snapshot||!snapshot.rows.length)return {status:'no_candidates'};
 if(await kv.get(key))return {status:'already_saved'};
 await kv.put(key,JSON.stringify(snapshot),{expirationTtl:31536000});
 return {status:'saved',selected:snapshot.rows.length};
}
