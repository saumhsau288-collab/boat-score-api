// Preview-only, single-day frozen calibration. Numerical kernel matches fit-threshold replay.
// No result of the predicted date and no final odds are inputs.
import {buildProfiles} from './axis6-ichigeki-selection.mjs';
import officialAbility from './axis6-position-model-data.mjs';
const boats=[1,2,3,4,5,6],idOK=x=>typeof x==='string'&&/^\d{4}$/.test(x);
const fields=['n','w','second','third','m','ms','stSum'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
const sumInto=(a,b)=>{for(const k of fields)a[k]+=b[k];return a;};
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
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

const B=[1,2,3,4,5,6],orders=B.flatMap(a=>B.flatMap(b=>B.filter(c=>a!==b&&a!==c&&b!==c).map(c=>[a,b,c])));
if(orders.length!==120)throw Error('invalid ticket universe');
const ticket=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>B.includes(b));
const valid=o=>Array.isArray(o)&&o.length===10&&o.every(ticket)&&new Set(o.map(String)).size===10;
const id=p=>p.venue+':'+p.race;
const num=(v,min,max)=>v!=null&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const prior=[[.55,.16,.10],[.14,.23,.17],[.13,.19,.20],[.10,.17,.20],[.055,.14,.19],[.025,.11,.14]];
const z=a=>{const m=a.reduce((s,x)=>s+x,0)/6,sd=Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/6)||1;return a.map(x=>(x-m)/sd);};
function features(r,idx){
 const stats=r.raceCard?.statsByBoat,roster=r.raceCard?.racers;
 if(!Array.isArray(stats)||stats.length!==6||new Set(stats.map(x=>x.boat)).size!==6||!B.every(b=>stats.some(x=>x.boat===b)))return null;
 const s=B.map(b=>stats.find(x=>x.boat===b)),win=s.map(x=>num(x.nationwide?.winRate,.01,10));
 if(win.some(x=>x===null))return null;
 const two=s.map(x=>num(x.nationwide?.secondPlaceRate,0,100)),three=s.map(x=>num(x.nationwide?.thirdPlaceRate,0,100)),st=s.map(x=>num(x.averageST,.01,.5));
 const rates=two.every((x,i)=>x!==null&&three[i]!==null&&x<=three[i]);
 const ids=Array.isArray(roster)&&roster.length===6&&B.every(b=>roster.some(x=>x.boat===b&&/^\d{4}$/.test(String(x.racerId))&&String(x.racerId)===String(s[b-1].racerId)))?B.map(b=>String(roster.find(x=>x.boat===b).racerId)):null;
 const q=ids&&new Set(ids).size===6?ids.map((x,i)=>pooledEstimates(idx,x,i,10)):null;
 return {win,two,three,st:st.every(x=>x!==null)?st:null,rates,q:q&&q.every(Boolean)?q:null};
}
function list(score,allow=()=>true){const o=orders.filter(allow).map(t=>({t,s:score(t)})).sort((a,b)=>b.s-a.s||String(a.t).localeCompare(String(b.t))).slice(0,10).map(x=>x.t);if(!valid(o))throw Error('invalid fit ranking');return o;}
// Outcome information is never used to construct or rank today's candidates.
const rankOf=(a,i)=>a.indexOf(i)+1;
function prediction(f){
 const {win,two,three,st,q}=f,rank=B.slice().sort((i,j)=>win[j-1]-win[i-1]||i-j);
 const w=win.map((v,i)=>Math.exp(v/2)*prior[i][0]*(st?Math.exp(8*(.17-st[i])):1));
 const b=win.map((v,i)=>Math.exp(f.rates?two[i]/20:v/2)*prior[i][1]);
 const c=win.map((v,i)=>Math.exp(f.rates?three[i]/25:v/2)*prior[i][2]);
 const e=win.map((v,i)=>Math.exp(f.rates?(three[i]-two[i])/10:v/2)*prior[i][2]);
 const sum=(a,ex)=>a.reduce((s,v,i)=>s+(ex.includes(i)?0:v),0);
 const sc=(t,x)=>{const [i,j,k]=t;return w[i-1]/sum(w,[])*b[j-1]/sum(b,[i-1])*x[k-1]/sum(x,[i-1,j-1]);};
 const role=t=>sc(t,c),exact=t=>sc(t,e),blend=t=>Math.sqrt(role(t)*exact(t));
 const adj=([i,j,k])=>{let v=1;if(st&&i>1&&st[i-2]-st[i-1]>=.02&&win[i-1]>=win[i-2])v*=1.5;if(i<6&&(j===i+1||k===i+1))v*=1.25;return v;};
 const attack=q?([i,j,k])=>Math.sqrt(role([i,j,k])*Math.max(.001,q[i-1].a)*Math.max(.001,q[j-1].b)*Math.max(.001,q[k-1].c))*(1+Math.min(1,Math.max(0,(q[i-1].m+q[i-1].ms)/Math.max(.001,q[i-1].a)))*((j===i+1||k===i+1)?.5:0))*adj([i,j,k]):null;
 const gap=win[rank[3]-1]-win[rank[4]-1],union=!!q&&(rank[0]===3||gap>=1-1e-9||([3,4].includes(rank[0])&&gap>=.5-1e-9));
 // "Hole": 1 stays on podium, outside/contested winning scenario, or outsider joins 1.
 // "Rough": 1 loses the win and is absent or at least two outer boats join.
 const outer=t=>t.filter(i=>i>=4).length;
 const h=t=>t.includes(1)&&(t[0]!==1||outer(t)>=1);
 const r=t=>t[0]!==1&&(!t.includes(1)||outer(t)>=2);
 const out={};
 const total=orders.reduce((s,t)=>s+role(t),0);
 const p1=orders.filter(t=>t[0]===1).reduce((s,t)=>s+role(t),0)/total;
 for(const [cat,fn] of [['hole',h],['rough',r]]){
  const mass=orders.filter(fn).reduce((s,t)=>s+role(t),0)/total;
  const base=cat==='hole'?role:exact;
  const methods={role:list(role),exact:list(exact),blend:list(blend),soft:list(t=>base(t)*(fn(t)?1.5:1)),strict:list(base,fn),adaptive:list(union?attack:base)};
  const score=orders.filter(fn).sort((a,b)=>base(b)-base(a)).slice(0,10).reduce((s,t)=>s+role(t),0)/total;
  const bins=[Math.min(4,Math.floor(mass*5)),Math.min(4,Math.floor(p1*5)),rank[0]<=2?'in':rank[0]<=4?'mid':'out',gap>=1?'gap':'close',union?'profile_gate':'other'];
  out[cat]={mass,score,bins,methods};
 }
 return out;
}

export const FIT_POLICY='axis6_fit_threshold_v4';
export const CALIBRATION={"version":"axis6-fit-calibration-v1","date":"20261229","trainingThrough":"20261227","trainingN":1584,"asOf":"2026-12-27T15:00:00.000Z","holeThreshold":0.5564878267909452,"roughThreshold":0.01456557020001083,"pooled":0.011349306431273645,"tables":[[[1,[697,6]],[2,[387,7]],[0,[409,4]],[3,[90,0]],[4,[1,0]]],[[2,[656,10]],[1,[266,2]],[3,[596,5]],[4,[47,0]],[0,[19,0]]],[["mid",[519,9]],["in",[627,2]],["out",[438,6]]],[["close",[1344,12]],["gap",[240,5]]],[["other",[1469,14]],["profile_gate",[115,3]]]]};
const day=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replaceAll('-',''):null;
const sid=r=>r.venue+':'+r.race;
const slotOK=r=>Number.isInteger(r?.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r?.race)&&r.race>=1&&r.race<=12;
const ticketKey=ts=>ts.map(t=>t.join('-')).sort().join('|');
function calibratedEstimate(f,cal){
 const maps=cal.tables.map(t=>new Map(t));
 return f.bins.reduce((s,v,i)=>{const a=maps[i].get(v)||[0,0];return s+(a[1]+30*cal.pooled)/(a[0]+30);},0)/5;
}
// Keep the validated calibration frozen; update the prior 28-day profile at each JST midnight.
export async function loadFitIndex(kv,date){
 if(!/^\d{8}$/.test(date)||date<CALIBRATION.date)return null;
 const at=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00+09:00');if(day(at)!==date)return null;
 const profiles={},dates=Array.from({length:28},(_,i)=>day(at-(28-i)*86400000));
 let accepted=0;
 for(let i=0;i<dates.length;i+=7){
  const keys=dates.slice(i,i+7).map(d=>'result-archive:v1:'+d),values=await kv.get(keys,{type:'json'});
  if(!(values instanceof Map))return null;
  const archives=keys.flatMap(k=>{const a=values.get(k);if(!a)return [];if(a.date!==k.slice(-8))throw Error('archive date mismatch');return [a];});
  const part=buildProfiles(archives,date,at,{windowDays:90});accepted+=part.coverage.accepted;
  for(const [k,p] of Object.entries(part.profiles)){const dest=profiles[k]??=blank();sumInto(dest,p);}
 }
 if(accepted<3000)return null;
 return {index:pooledIndex(profiles),accepted};
}

// Shadow-only; official ability snapshot is the same source used in the historical replay.
// No surrogate scores or missing inputs are accepted.
export function commonExclusionAudit(row, candidateSets){
 const stats=row?.raceCard?.statsByBoat,roster=row?.raceCard?.racers;
 if(!Array.isArray(stats)||stats.length!==6||!Array.isArray(roster)||roster.length!==6||
    new Set(stats.map(x=>x?.boat)).size!==6||new Set(roster.map(x=>x?.boat)).size!==6||
    !Array.isArray(candidateSets)||candidateSets.length!==3||!candidateSets.every(valid))return {status:'unknown',boats:[]};
 const players=B.map(b=>{const s=stats.find(x=>x?.boat===b),r=roster.find(x=>x?.boat===b),id=String(s?.racerId??'');
  if(!/^\d{4}$/.test(id)||String(r?.racerId)!==id||!Object.hasOwn(officialAbility.abilities,id))return null;
  const a=officialAbility.abilities[id],st=num(s.averageST,.01,.5);return Number.isFinite(a)&&st!==null?{b,id,a,st}:null;
 });
 if(players.some(x=>!x)||new Set(players.map(x=>x.id)).size!==6)return {status:'unknown',boats:[]};
 const one=players[0],heads=new Set(candidateSets.flat().map(o=>o[0]));
 const omitted=(gap,stGap)=>players.slice(1).filter(p=>p.a-one.a>=gap-1e-9&&one.st-p.st>=stGap-1e-9&&!heads.has(p.b)).map(p=>p.b);
 const rank=players.slice().sort((a,b)=>b.a-a.a||a.b-b.b);
 const inner=players.slice(0,3),outer=players.slice(3);
 const flags=[rank.slice(3).some(p=>p.b===1),Math.max(...outer.map(p=>p.a))-Math.max(...inner.map(p=>p.a))>=5,Math.min(...inner.map(p=>p.st))-Math.min(...outer.map(p=>p.st))>=.02-1e-9];
 const risk=flags.filter(Boolean).length,base=omitted(5,.02),aBoats=omitted(5,0),bBoats=omitted(3,.02);
 const A=aBoats.length>=2||(risk>=2&&base.includes(4)),Bmatch=bBoats.length>=2||risk===3;
 return {status:A&&Bmatch?'candidate':'pass',boats:[...new Set([...aBoats,...bBoats])].sort((a,b)=>a-b),heads:[...heads].sort((a,b)=>a-b),A,B:Bmatch,risk,flags,base:base.length>=2,baseBoats:base};
}

export function rankFit(rows,legacy,date,at,profile,cal=CALIBRATION){
 if(date<cal.date||day(at)!==date||!profile?.index||profile.accepted<3000||cal.trainingN<1000||!Number.isFinite(cal.holeThreshold)||!Number.isFinite(cal.roughThreshold)||!Array.isArray(cal.tables)||cal.tables.length!==5)return null;
 const groups={main:[],hole:[],rough:[]},seen=new Map(),main=new Set((legacy.main||[]).map(sid));
 const good=p=>slotOK(p)&&day(Date.parse(p.capturedAt))===date&&Date.parse(p.capturedAt)<=at&&day(Date.parse(p.deadlineAt))===date&&Date.parse(p.deadlineAt)>at+480000;
 const pack=(r,orders,score,cat,threshold)=>({raceId:date+':'+String(r.venue).padStart(2,'0')+':'+r.race,venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,score,risk:0,base:orders,orders,switched:false,source:'unified_'+cat,...(cat==='main'?{}:{fitThreshold:threshold})});
 const commit=(cat,p)=>{const sig=ticketKey(p.orders),s=seen.get(p.raceId)||new Set();if(groups[cat].length>=20||groups[cat].some(x=>x.raceId===p.raceId)||s.has(sig))return false;s.add(sig);seen.set(p.raceId,s);groups[cat].push(p);return true;};
 for(const [i,r] of (legacy.main||[]).entries())if(good(r)&&valid(r.orders))commit('main',pack(r,r.orders,1000-i,'main'));
 if(!groups.main.length)return null;
 const counts=new Map();for(const r of rows)counts.set(sid(r),(counts.get(sid(r))||0)+1);
 const candidates={hole:[],rough:[]};let eligible=0,profileComplete=0;
 // Audit all unique pre-race records, including unselected and main races. No selection mutations.
 const legacyMain=new Map((legacy.main||[]).filter(r=>good(r)&&valid(r.orders)).map(r=>[sid(r),r.orders]));
 const audit=[];
 for(const r of rows){
  if(!good(r)||counts.get(sid(r))!==1||r.collectionPhase!=='morning_08')continue;
  const f=features(r,profile.index),p=f?prediction(f):null;
  const verdict=commonExclusionAudit(r,[legacyMain.get(sid(r))||r.morningG2?.main,p?.hole.methods.exact,p?.rough.methods.adaptive]);
  audit.push({raceId:date+':'+String(r.venue).padStart(2,'0')+':'+r.race,...verdict});
 }
 const commonExclusion={version:'axis6_common_exclusion_shadow_v2',mode:'shadow',scoreSource:officialAbility.version,rule:'A_and_B',candidateSource:'legacy_or_morning_main_fit_exact_fit_adaptive',evaluated:audit.length,flagged:audit.filter(r=>r.status==='candidate').length,unknown:audit.filter(r=>r.status==='unknown').length,rows:audit};
 for(const r of rows){
  if(!good(r)||main.has(sid(r))||counts.get(sid(r))!==1||r.collectionPhase!=='morning_08'||!valid(r.morningG2?.main))continue;
  const f=features(r,profile.index);if(!f)continue;
  eligible++;profileComplete+=+!!f.q;const p=prediction(f),h=p.hole.score,a=calibratedEstimate(p.rough,cal);
  if(h>=cal.holeThreshold)candidates.hole.push(pack(r,p.hole.methods.exact,h,'hole',cal.holeThreshold));
  if(a>=cal.roughThreshold)candidates.rough.push(pack(r,p.rough.methods.adaptive,a,'rough',cal.roughThreshold));
 }
 for(const cat of ['hole','rough']){
  candidates[cat].sort((a,b)=>b.score-a.score||(a.raceId<b.raceId?-1:a.raceId>b.raceId?1:0));
  for(const p of candidates[cat])commit(cat,p);
 }
 return {groups,qualifiers:Object.fromEntries(['hole','rough'].map(cat=>[cat,candidates[cat].map(p=>({raceId:p.raceId,score:p.score,fitThreshold:p.fitThreshold}))])),references:[],eligible,fitSelection:{version:cal.version,date,trainingThrough:cal.trainingThrough,trainingN:cal.trainingN,profileRaces:profile.accepted,profileComplete,eligible,commonExclusion,holeThreshold:cal.holeThreshold,roughThreshold:cal.roughThreshold,qualifying:{hole:candidates.hole.length,rough:candidates.rough.length}}};
}
