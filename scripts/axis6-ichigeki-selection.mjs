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
 const profiles={},context={global:{n:0,escape:0,attack:0},venues:{},pairs:{}},coverage={archives:0,records:0,accepted:0,excluded:0,invalid:0,missingIdentity:0,missingTraits:0,lateCapture:0},byDate={};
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
   const [first,second,third]=r.finishOrder,kind=tr.kimarite==='まくり'?'m':tr.kimarite==='まくり差し'?'ms':'other';
   const venue=context.venues[r.venue]??={n:0,escape:0,attack:0},pair=context.pairs[first+':'+kind]??={n:0,counts:{}},pk=second+':'+third;
   pair.n++;pair.counts[pk]=(pair.counts[pk]||0)+1;
   for(const z of [context.global,venue]){z.n++;z.escape+=Number(tr.kimarite==='逃げ'&&tr.rows.find(x=>x.boat===first)?.course===1);z.attack+=Number(kind!=='other');}
   coverage.accepted++;byDate[a.date]++;
  }
 }
 return {version:VERSION,date,asOf:new Date(at).toISOString(),windowDays,profiles,context,coverage,byDate};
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

// Hierarchical historical estimates. All sufficient statistics come from the accepted
// pre-date verified archive; sparse course data borrow strength from the same racer.
const fields=['n','w','second','third','m','ms','stSum'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
const sumInto=(a,b)=>{for(const k of fields)a[k]+=b[k];return a;};
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const FUSION_MODES=['pooled_makuri','pooled_attack','pooled_attack_st','pooled_attack_st_ability','unified_attack'];
function pooledIndex(profiles){
 const byId=new Map(),byCourse=boats.map(blank);
 for(const [k,p] of Object.entries(profiles)){
  const [id,c]=k.split(':'),i=Number(c)-1;if(!idOK(id)||!Number.isInteger(i)||i<0||i>5||!p?.n)continue;
  if(!byId.has(id))byId.set(id,boats.map(blank));sumInto(byId.get(id)[i],p);sumInto(byCourse[i],p);
 }
 return {byId,byCourse};
}
function pooledEstimates(index,id,i,minStarts){
 const cs=index.byId.get(id);if(!cs)return null;
 const all=cs.reduce(sumInto,blank());if(all.n<minStarts)return null;
 const c=cs[i],fallback=[[.55,.16,.10,0,0],[.14,.23,.17,.05,.01],[.13,.19,.20,.05,.03],[.10,.17,.20,.05,.03],[.055,.14,.19,.02,.03],[.025,.11,.14,.01,.02]];
 function base(j,k){const g=index.byCourse[j];return g?.n?g[k]/g.n:fallback[j][['w','second','third','m','ms'].indexOf(k)];}
 function estimate(k){
  // Leave this course out of the personal prior, avoiding double counting.
  const others=cs.filter((_,j)=>j!==i).reduce(sumInto,blank());
  const expected=cs.reduce((s,p,j)=>s+(j===i?0:p.n*base(j,k)),0),b=base(i,k);
  const ratio=clamp((others[k]+4)/(expected+4),.35,2.5),prior=clamp(b*ratio,0,1);
  return clamp((c[k]+8*prior)/(c.n+8),0,1);
 }
 const outer=cs.slice(1).reduce(sumInto,blank());
 return {a:estimate('w'),b:estimate('second'),c:estimate('third'),m:estimate('m'),ms:estimate('ms'),ownStarts:c.n,allStarts:all.n,outerAttacks:outer.m+outer.ms,makuri:outer.m,archiveST:all.stSum/all.n};
}
// Shared ranking kernel; default path preserves existing scoring and tie order.
function pooledPrediction(q,attackMode,scoreAdjustment=null){
 const out=[];
 for(let i=1;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<6;k++)if(i!==j&&i!==k&&j!==k){
  const x=q[i],m=clamp(x.m/Math.max(x.a,.001),0,.8),ms=clamp(x.ms/Math.max(x.a,.001),0,.8-m);
  const drop=j===0||k===0?.6:1,im=j===i-1?1.5:1,om=k===i+1?1.5:1,is=j===i-1||j===0?1.5:1,os=k===i+1||k===0?1.5:1;
  const modifier=(1-m-ms)+m*im*om*drop+ms*is*os;
  const order=[i+1,j+1,k+1],baseScore=x.a*q[j].b*q[k].c*modifier*(attackMode?1+2*(x.m+x.ms):1+2*x.m);
  out.push({order,score:scoreAdjustment===null?baseScore:scoreAdjustment(baseScore,order)});
 }
 return out.sort((a,b)=>b.score-a.score||a.order.join('').localeCompare(b.order.join(''))).slice(0,10).map(x=>x.order);
}


// Prior-date conditional podium estimates and the tested strict attack gate.
function unifiedAttack(q,index,context,venue){
 const g=context?.global,v=context?.venues?.[venue];if(!g?.n||!(v?.n>=100)||!(v.escape/v.n<g.escape/g.n&&v.attack/v.n>g.attack/g.n))return null;
 const eligible=q.slice(1).map((x,j)=>({boat:j+2,rate:x.m+x.ms,evidence:x.outerAttacks,advantage:q[j].archiveST-x.archiveST,ability:x.a})).filter(x=>x.evidence>0&&x.rate>=.05&&x.advantage>=.02-1e-9&&x.ability>=q[x.boat-2].a);
 if(eligible.length!==1)return null;
 const best=eligible[0],i=best.boat-1,inside=q[i-1],outside=q[i+1],insidePrior=index.byCourse[i-1],outsidePrior=index.byCourse[i+1];
 if(best.advantage<.03-1e-9||!insidePrior?.n||inside.a+inside.b+inside.c>=(insidePrior.w+insidePrior.second+insidePrior.third)/insidePrior.n)return null;
 const outerStrong=!!outside&&outsidePrior?.n>0&&outside.b+outside.c>=(outsidePrior.second+outsidePrior.third)/outsidePrior.n;
 const out=[];
 for(let a=1;a<6;a++){
  const v=q[a],attack=Math.min(v.a,v.m+v.ms),scale=v.m+v.ms>0?attack/(v.m+v.ms):0,m=v.m*scale,ms=v.ms*scale,other=Math.max(0,v.a-attack),ps=[];
  for(let b=0;b<6;b++)for(let c=0;c<6;c++)if(a!==b&&a!==c&&b!==c)ps.push({b,c,raw:q[b].b*q[c].c});
  const norm=ps.reduce((n,p)=>n+p.raw,0);if(!(norm>0))continue;
  for(const p of ps){const k=(p.b+1)+':'+(p.c+1),prior=p.raw/norm,prob=kind=>{const h=context.pairs?.[(a+1)+':'+kind];return ((h?.counts?.[k]||0)+20*prior)/((h?.n||0)+20);};let score=(1+2*(v.m+v.ms))*(m*prob('m')+ms*prob('ms')+other*prob('other'));if(outerStrong&&a===i&&(p.b===i+1||p.c===i+1))score*=1.25;out.push({order:[a+1,p.b+1,p.c+1],score});}
 }
 return {best,orders:out.sort((a,b)=>b.score-a.score||a.order.join('').localeCompare(b.order.join(''))).slice(0,10).map(x=>x.order),venuePrior:v.n,outerStrong};
}

// Morning roster assumes course=boat; current-day actual race traits are never inputs.
// No supplied profile = no candidate. Research thresholds, not validated performance.
// No race-count minimum or maximum: return every qualifying unique race.
export function selectIchigeki(state,model,at,{minStarts=10,mode='course_only'}={}){
 if(!Number.isFinite(at)||model?.version!==VERSION||model.date!==day(at)||Date.parse(model.asOf)>at||!Number.isInteger(minStarts)||minStarts<1||!model.profiles||!['course_only',...FUSION_MODES].includes(mode))throw Error('invalid model');
 const pooled=mode==='course_only'?null:pooledIndex(model.profiles);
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
  if(pooled){
   const q=boats.map(b=>pooledEstimates(pooled,String(roster.find(x=>x.boat===b).racerId),b-1,minStarts));
   if(q.some(x=>!x)){report.insufficient++;continue;}
   const st=boats.map(b=>stats.find(x=>x.boat===b)?.averageST);
   const requireST=mode.includes('_st'),useCombined=mode!=='pooled_makuri',ability=mode.endsWith('_ability');
   if(requireST&&st.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<.01||x>.5)){report.insufficient++;continue;}
   report.profileComplete++;
   const inner=q[0].a;if(inner>.5)continue;
   if(mode==='unified_attack'){const f=unifiedAttack(q,pooled,model.context,r.venue);if(!f||f.orders.length!==10)continue;const best=f.best;candidates.push({venue:r.venue,race:r.race,deadlineAt:r.deadlineAt,score:best.rate*(1-inner),innerWinRate:inner,attackRate:best.rate,attackBoat:best.boat,stAdvantage:best.advantage,venuePrior:f.venuePrior,outerStrong:f.outerStrong,starts:q.map(x=>x.ownStarts),allStarts:q.map(x=>x.allStarts),orders:f.orders});continue;}
   const attackers=q.slice(1).map((x,j)=>({boat:j+2,rate:x.m+(useCombined?x.ms:0),evidence:useCombined?x.outerAttacks:x.makuri,advantage:requireST?st[j]-st[j+1]:null,ability:x.a}));
   const eligible=attackers.filter(x=>x.evidence>0&&x.rate>=.05&&(!requireST||x.advantage>=.02-1e-9)&&(!ability||x.ability>=q[x.boat-2].a));
   if(!eligible.length)continue;
   eligible.sort((a,b)=>b.rate-a.rate||a.boat-b.boat);const best=eligible[0];
   candidates.push({venue:r.venue,race:r.race,deadlineAt:r.deadlineAt,score:best.rate*(1-inner),innerWinRate:inner,attackRate:best.rate,attackBoat:best.boat,stAdvantage:best.advantage,starts:q.map(x=>x.ownStarts),allStarts:q.map(x=>x.allStarts),orders:pooledPrediction(q,useCombined)});
   continue;
  }
  const p=boats.map(b=>model.profiles[key(String(roster.find(x=>x.boat===b).racerId),b)]);
  if(p.some(x=>!x||x.n<minStarts)){report.insufficient++;continue;}
  report.profileComplete++;
  const inner=p[0].w/p[0].n,attack=Math.max(...p.slice(1).map(x=>x.m/x.n));
  if(inner>.5||attack<.05)continue;
  candidates.push({venue:r.venue,race:r.race,deadlineAt:r.deadlineAt,score:attack*(1-inner),innerWinRate:inner,makuriRate:attack,starts:p.map(x=>x.n),orders:prediction(p)});
 }
 report.collectionComplete=Array.isArray(venues)&&venues.length>0&&new Set(venues).size===venues.length&&venues.every(v=>Number.isInteger(v)&&v>=1&&v<=24&&Array.from({length:12},(_,i)=>v+':'+(i+1)).every(k=>validSlots.has(k)));
 candidates.sort((a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race);report.eligible=candidates.length;
 return {version:VERSION,date,asOf:new Date(at).toISOString(),minStarts,mode,report,selectionPolicy:'all_eligible',rows:candidates};
}

// Research-only entry point: callers supply explicit experimental adjustments.
export function rankIchigekiResearch(q,attackMode,scoreAdjustment=null){return pooledPrediction(q,attackMode,scoreAdjustment);}
