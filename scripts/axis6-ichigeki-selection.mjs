// AXIS6 ichigeki: point-in-time official archive research only. No KV writes.
export const VERSION='axis6_ichigeki_archive_shadow_v1';
const methods=new Set(['逃げ','差し','まくり','まくり差し','抜き','恵まれ']);
const boats=[1,2,3,4,5,6];
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>boats.includes(x));
const idOK=x=>typeof x==='string'&&/^\d{4}$/.test(x);
const slotOK=r=>Number.isInteger(r?.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r?.race)&&r.race>=1&&r.race<=12;
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const dateTime=d=>typeof d==='string'&&/^\d{8}$/.test(d)?Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00+09:00'):NaN;
const key=(id,c)=>id+':'+c;
function sourceOK(r){
 try{const u=new URL(r.source);return u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===r.date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{return false;}
}
export function buildProfiles(archives,date,at,{windowDays=365}={}){
 const t=dateTime(date);if(!Number.isFinite(t)||day(t)!==date||!Number.isFinite(at)||day(at)!==date||!Number.isInteger(windowDays)||windowDays<1||windowDays>365||!Array.isArray(archives))throw Error('invalid point-in-time window');
 const profiles={},coverage={archives:0,records:0,accepted:0,excluded:0,invalid:0,missingIdentity:0,missingTraits:0,lateCapture:0},byDate={};
 const counts=new Map();for(const a of archives)counts.set(a?.date,(counts.get(a?.date)||0)+1);
 for(const a of archives){
  const dt=dateTime(a?.date);if(!Number.isFinite(dt)||day(dt)!==a.date||dt>=t||dt<t-windowDays*86400000||counts.get(a.date)!==1||!a.records||typeof a.records!=='object'||Array.isArray(a.records))continue;
  coverage.archives++;byDate[a.date]=0;
  for(const [k,r] of Object.entries(a.records)){
   coverage.records++;
   if(a.exclusions?.[k]||r?.refundStatus==='yes'){coverage.excluded++;continue;}
   if(!slotOK(r)||r.date!==a.date||k!==r.venue+':'+r.race||r.verified!==true||r.refundStatus!=='none'||!six(r.finishOrder)||!sourceOK(r)){coverage.invalid++;continue;}
   const cap=Date.parse(r.capturedAt);if(!Number.isFinite(cap)||cap<dt||cap>at){coverage.lateCapture++;continue;}
   const ids=r.racerIdentities;if(!Array.isArray(ids)||!six(ids.map(x=>x?.boat))||!ids.every(x=>idOK(x.racerId))||new Set(ids.map(x=>x.racerId)).size!==6){coverage.missingIdentity++;continue;}
   const tr=r.raceTraits,rows=tr?.rows;if(tr?.verified!==true||!methods.has(tr.kimarite)||!Array.isArray(rows)||!six(rows.map(x=>x?.boat))||!six(rows.map(x=>x?.course))||!rows.every(x=>typeof x.st==='number'&&x.st>=0&&x.st<=.5)){coverage.missingTraits++;continue;}
   for(const row of rows){
    const id=ids.find(x=>x.boat===row.boat).racerId,k=key(id,row.course),p=profiles[k]??={n:0,w:0,second:0,third:0,m:0,ms:0,stSum:0};
    const rank=r.finishOrder.indexOf(row.boat);p.n++;p.stSum+=row.st;
    if(rank===0){p.w++;p.m+=Number(tr.kimarite==='まくり');p.ms+=Number(tr.kimarite==='まくり差し');}
    if(rank===1)p.second++;if(rank===2)p.third++;
   }
   coverage.accepted++;byDate[a.date]++;
  }
 }
 return {version:VERSION,date,asOf:new Date(at).toISOString(),windowDays,profiles,coverage,byDate};
}
const pri1=[.55,.14,.13,.10,.055,.025],pri2=[.16,.23,.19,.17,.14,.11],pri3=[.10,.17,.20,.20,.19,.14];
function prediction(p){
 const q=p.map((v,i)=>({a:(v.w+8*pri1[i])/(v.n+8),b:(v.second+8*pri2[i])/(v.n+8),c:(v.third+8*pri3[i])/(v.n+8),m:v.m/(v.w+2),ms:v.ms/(v.w+2)}));
 const out=[];
 for(let i=1;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<6;k++)if(i!==j&&i!==k&&j!==k){
  const x=q[i],drop=j===0||k===0?.6:1,im=j===i-1?1.5:1,om=k===i+1?1.5:1,is=j===i-1||j===0?1.5:1,os=k===i+1||k===0?1.5:1;
  out.push({order:[i+1,j+1,k+1],score:x.a*q[j].b*q[k].c*((1-x.m-x.ms)+x.m*im*om*drop+x.ms*is*os)});
 }
 return out.sort((a,b)=>b.score-a.score||a.order.join('').localeCompare(b.order.join(''))).slice(0,10).map(x=>x.order);
}
// Morning roster assumes course=boat; current-day actual race traits are never inputs.
// No supplied profile = no candidate. Research thresholds, not validated performance.
// No race-count minimum or maximum: return every qualifying unique race.
export function selectIchigeki(state,model,at,{minStarts=10}={}){
 if(!Number.isFinite(at)||model?.version!==VERSION||model.date!==day(at)||Date.parse(model.asOf)>at||!Number.isInteger(minStarts)||minStarts<1||!model.profiles)throw Error('invalid model');
 const date=model.date,rows=state?.date===date&&Array.isArray(state.records)?state.records:[],venues=state?.venues;
 const counts=new Map();for(const r of rows)if(slotOK(r))counts.set(r.venue+':'+r.race,(counts.get(r.venue+':'+r.race)||0)+1);
 const report={records:rows.length,verified:0,profileComplete:0,insufficient:0,eligible:0,collectionComplete:false,expired:0},candidates=[],validSlots=new Set();
 for(const r of rows){
  if(!slotOK(r)||r.date!==date||counts.get(r.venue+':'+r.race)!==1||r.ready!==true||r.officialVerified!==true||r.statsVerified!==true||r.collectionPhase!=='morning_08'||!Array.isArray(venues)||!venues.includes(r.venue))continue;
  const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt);
  if(!Number.isFinite(c)||!Number.isFinite(d)||day(c)!==date||day(d)!==date||c>at||c>=d)continue;
  const roster=r.raceCard?.racers;
  if(!Array.isArray(roster)||!six(roster.map(x=>x?.boat))||!roster.every(x=>idOK(String(x.racerId??'')))||new Set(roster.map(x=>String(x.racerId))).size!==6)continue;
  const stats=r.raceCard?.statsByBoat;
  if(!Array.isArray(stats)||!six(stats.map(x=>x?.boat))||!stats.every(x=>roster.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId))))continue;
  report.verified++;validSlots.add(r.venue+':'+r.race);
  if(d<=at+120000){report.expired++;continue;}
  const p=boats.map(b=>model.profiles[key(String(roster.find(x=>x.boat===b).racerId),b)]);
  if(p.some(x=>!x||x.n<minStarts)){report.insufficient++;continue;}
  report.profileComplete++;
  const inner=p[0].w/p[0].n,attack=Math.max(...p.slice(1).map(x=>x.m/x.n));
  if(inner>.5||attack<.05)continue;
  candidates.push({venue:r.venue,race:r.race,deadlineAt:r.deadlineAt,score:attack*(1-inner),innerWinRate:inner,makuriRate:attack,starts:p.map(x=>x.n),orders:prediction(p)});
 }
 report.collectionComplete=Array.isArray(venues)&&venues.length>0&&new Set(venues).size===venues.length&&venues.every(v=>Number.isInteger(v)&&v>=1&&v<=24&&Array.from({length:12},(_,i)=>v+':'+(i+1)).every(k=>validSlots.has(k)));
 candidates.sort((a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race);report.eligible=candidates.length;
 return {version:VERSION,date,asOf:new Date(at).toISOString(),minStarts,report,selectionPolicy:'all_eligible',rows:candidates};
}
