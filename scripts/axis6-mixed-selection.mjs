import m from './axis6-mixed-model-data.mjs';
import {FIT_POLICY,CALIBRATION,loadFitIndex,rankFit} from './axis6-fit-live.mjs';
const cats=['main','hole','rough'],slots=[0,1,2],boats=[0,1,2,3,4,5];
const key=JSON.stringify, sum=x=>x.reduce((a,b)=>a+b,0), pattern=o=>o.map(k=>k>=3), lex=(a,b)=>a<b?-1:a>b?1:0;
const orders=boats.flatMap(a=>boats.filter(b=>b!==a).flatMap(b=>boats.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
const get=(t,k)=>t[key(k)]||[], smooth=(c,p,n)=>( (c[1]||0)+n*p)/(sum(c)+n);
function ctx(x){const a=x.map(v=>v[0]),s=x.map(v=>v[1]),d=Math.max(...a.slice(3))-Math.max(...a.slice(0,3)),st=Math.min(...s.slice(0,3))-Math.min(...s.slice(3));return [[d>=5?1:d<=-5?-1:0,st>.02?1:st<-.02?-1:0],Math.max(...a)-Math.min(...a)<10,Math.abs(s[2]-s[3])<.01999999]}
function probs(model,x,i){const [a,s]=x[i],g=x.slice(i<3?0:3,i<3?3:6),l=[i+1,1+g.filter(v=>v[0]>a).length,g.filter(v=>v[0]>=a).length],lst=[...l,1+g.filter(v=>v[1]<s).length];let p=[.25,.25,.25,.25];for(const c of [model.globalc,get(model.tabs[0],l),get(model.tabs[1],lst)])p=p.map((v,j)=>((c[j]||0)+30*v)/(sum(c)+30));return p;}
function baseline(x,cat){const model=m.models[cat],ps=boats.map(i=>{const p=probs(model,x,i);return cat==='main'?p:p.map((v,j)=>.75*v+.25*probs(m.models.main,x,i)[j])}),pat=model.patterns[key(ctx(x)[0])]||{},n=sum(Object.values(pat));return orders.map(o=>[o,sum(o.map((k,j)=>Math.log(ps[k][j])))+.5*Math.log(((pat[key(pattern(o))]||0)+5)/(n+40))]).sort((a,b)=>b[1]-a[1]||lex(a[0].join(''),b[0].join(''))).slice(0,10).map(v=>v[0]);}
const pair=(o,j)=>o.filter((_,i)=>i!==j), omit=(top,j)=>boats.filter(k=>!top.some(o=>o[j]===k)),adj=k=>[k-1,k+1].filter(i=>i>=0&&i<6);
function recKeys(x,o,j){const k=o[j],[a,s]=x[k],q=pair(o,j);return [k,1+x.filter(v=>v[0]>a).length,1+x.filter(v=>v[1]<s).length,adj(k).some(i=>x[i][1]-s>=.01999999),k===0?null:x[k-1][1]-s>=.01999999,k===5?null:x[k+1][1]-s>=.01999999,Math.abs(q[0]-k)===1,Math.abs(q[1]-k)===1,pattern(o)];}
function recover(x,cat,top,j){const f=m.recovery[cat][j],p=((f.total[1]||0)+1)/(sum(f.total)+2),pairs=new Map;top.forEach((o,i)=>{const q=pair(o,j);if(!pairs.has(key(q)))pairs.set(key(q),[q,i])});const cs=[];for(const [q,i] of pairs.values())for(const k of omit(top,j))if(!q.includes(k)){const o=q.slice();o.splice(j,0,k);const z=recKeys(x,o,j);cs.push([o,Math.exp(sum(z.map((v,n)=>Math.log(smooth(get(f.tabs[n],v),p,30))))/9)/Math.sqrt(1+i)])}if(!cs.length)return top;cs.sort((a,b)=>b[1]-a[1]||lex(a[0].join(''),b[0].join('')));return [...top.slice(0,9),cs[0][0]];}
function risk(x,cat,top,j,context){const f=m.risk[cat][j],st=x.map(v=>v[1]),o=omit(top,j),pairs={};for(const t of top){const k=key(pair(t,j));pairs[k]=(pairs[k]||0)+1}const z=[o.length,o.includes(0),o.some(k=>k>=4),o.some(k=>st[k]<=Math.min(...st)),o.some(k=>adj(k).some(v=>st[v]-st[k]>=.01999999)),Object.keys(pairs).length,Math.max(...Object.values(pairs)),...slots.filter(k=>k!==j).map(k=>new Set(top.map(o=>o[k])).size),...context];const p=(f.total[1]+1)/(sum(f.total)+2);return p*Math.exp(sum(z.map((k,i)=>Math.log(smooth(get(f.tabs[i],k),p,40)/p)))/z.length)}
function fit(f,x,top,context,agreement){const p=(f.total[1]+.5)/(sum(f.total)+1);return sum(top.map((o,i)=>{const b=i<3?0:i<6?1:2,r=o.map(k=>1+x.filter(v=>v[0]>x[k][0]).length),k=[b,o,[b,o],r,[context[0],o],[context.slice(1),pattern(o)],[b,agreement[i]]],t=f.tabs,rank=smooth(get(t[0],k[0]),p,80),exact=smooth(get(t[1],k[1]),rank,40);return (smooth(get(t[2],k[2]),exact,40)+smooth(get(t[3],k[3]),rank,40)+smooth(get(t[4],k[4]),exact,40)+smooth(get(t[5],k[5]),rank,60)+smooth(get(t[6],k[6]),rank,60))/5}))}
function oldGroup(p){const a=p.map(v=>v.morningScore),n=sum(a);if(!a.every(v=>Number.isFinite(v)&&v>=0)||n<=0)return null;const r=boats.slice().sort((i,j)=>a[j]-a[i]||i-j),d23=100*Math.abs(a[1]-a[2])/n,d34=100*Math.abs(a[2]-a[3])/n;return d23>=8&&d23<10?r.slice(0,2).some(i=>i>=4)?'outer':'rough':d34>=6&&d34<8?'hole':'other'}
export function mixedMethods(record){const p=record.players.slice().sort((a,b)=>a.boat-b.boat);if(p.length!==6||!p.every((v,i)=>v.boat===i+1&&Number.isFinite(v.ability)&&Number.isFinite(v.averageST)&&v.averageST>0&&(v.course??v.boat)===v.boat))throw Error('invalid players');const x=p.map(v=>[v.ability,v.averageST]),context=ctx(x),group=oldGroup(p),out={};for(const cat of cats){const base=baseline(x,cat),variants=slots.map(j=>recover(x,cat,base,j)),sets=variants.map(v=>new Set(v.map(key))),agreement=base.map(o=>1+sets.filter(s=>s.has(key(o))).length),risks=slots.map(j=>risk(x,cat,base,j,context)),j=slots.slice().sort((a,b)=>risks[b]-risks[a]||a-b)[0],score=fit(m.fit[cat],x,base,context,agreement),any=fit(m.anyfit[cat],x,base,context,agreement);out[cat]={base,slot:variants[j],score,slot_index:j+1,risk:risks[j],selectionScores:{target:score,balanced:Math.sqrt(score*any),legacy_conditional:any*Math.sqrt(m.group[cat][group]??1)}};}return out}
export function rankMixed(records,cutoff,plan='candidate',limits={main:10,hole:10,rough:10},minScores=null){if(!['reference','candidate'].includes(plan)||!Number.isFinite(Date.parse(cutoff))||new Set(records.map(r=>r.id)).size!==records.length)throw Error('invalid selection');const pool={main:[],hole:[],rough:[]};for(const rec of records){if(Date.parse(rec.deadlineAt)<=Date.parse(cutoff)+480000)continue;const v=mixedMethods(rec);for(const cat of cats){const f=v[cat];pool[cat].push({raceId:rec.id,deadlineAt:rec.deadlineAt,score:f.selectionScores[plan==='candidate'&&cat==='rough'?'legacy_conditional':'target'],group:oldGroup(rec.players.slice().sort((a,b)=>a.boat-b.boat)),slot:f.slot_index,risk:f.risk,base:f.base,alt:f.slot})}}const used=new Set,out={},selected={},priority=plan==='candidate'?['main','rough','hole']:cats;for(const cat of priority){pool[cat].sort((a,b)=>b.score-a.score||lex(a.raceId,b.raceId));selected[cat]=pool[cat].filter(v=>!used.has(v.raceId)).slice(0,minScores===null?limits[cat]:Math.min(10,limits[cat],20));selected[cat].forEach(v=>used.add(v.raceId));}if(minScores!==null&&priority.every(cat=>selected[cat].length>=Math.min(10,limits[cat],20))){for(const cat of priority){if(!Number.isFinite(minScores[cat]))continue;for(const v of pool[cat]){if(selected[cat].length>=Math.min(20,limits[cat]))break;if(used.has(v.raceId)||v.score<minScores[cat])continue;selected[cat].push(v);used.add(v.raceId);}}}for(const cat of priority){const chosen=selected[cat].sort((a,b)=>b.score-a.score||lex(a.raceId,b.raceId));const change=new Set(plan==='candidate'&&cat!=='main'?chosen.slice().sort((a,b)=>b.risk-a.risk||lex(a.raceId,b.raceId)).slice(0,3).map(v=>v.raceId):[]);out[cat]=chosen.map(({base,alt,...v})=>{const o=change.has(v.raceId)?alt:base;return {...v,base:base.map(a=>a.map(k=>k+1)),orders:o.map(a=>a.map(k=>k+1)),switched:key(base)!==key(o)}})}return out}

// Independent preview research snapshot. Never writes legacy prediction keys.
import official from './axis6-position-model-data.mjs';
export const MIXED_VERSION='axis6_mixed_selection_shadow_v1';
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
const slotOK=r=>Number.isInteger(r?.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r?.race)&&r.race>=1&&r.race<=12;
const windowOK=(d,t)=>Number.isFinite(t)&&day(t)===d&&((new Date(t+32400000).getUTCHours()>=(d>='20261229'?5:8)&&new Date(t+32400000).getUTCHours()<9)||(new Date(t+32400000).getUTCHours()===9&&new Date(t+32400000).getUTCMinutes()<15));
const sid=r=>r.venue+':'+r.race;
const storageKey=d=>'axis6-mixed-selection:shadow:v1:'+d;
export function parseMixedGrades(html,date){
 const grades={},candidates={},conflicts=new Set(),map={'is-SGa':'SG','is-G1a':'PG1','is-G1b':'G1','is-G2b':'G2','is-G3b':'G3','is-ippan':'GENERAL'};
 for(const [block] of html.matchAll(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/gi)){
  const venues=[...new Set([...block.matchAll(/(?:[?&]|&amp;)jcd=(\d{1,2})\b/g)].map(m=>Number(m[1])))],dates=[...new Set([...block.matchAll(/(?:[?&]|&amp;)hd=(\d{8})\b/g)].map(m=>m[1]))];
  if(venues.length!==1||dates.length!==1||dates[0]!==date||venues[0]<1||venues[0]>24)continue;
  const tokens=[...new Set([...block.matchAll(/<td\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)].flatMap(m=>m[1].split(/\s+/)).filter(x=>Object.hasOwn(map,x)))];
  if(tokens.length!==1){conflicts.add(venues[0]);continue}
  (candidates[venues[0]]??=[]).push(map[tokens[0]]);
 }
 for(const [v,labels] of Object.entries(candidates))if(labels.length===1&&!conflicts.has(Number(v)))grades[v]=labels[0];
 return grades;
}
async function fetchGrades(date){const r=await fetch('https://www.boatrace.jp/owpc/pc/race/index?hd='+date,{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('grade HTTP '+r.status);const html=await r.text();if(html.length>2000000)throw Error('grade size');return parseMixedGrades(html,date)}
function inputFromRow(r,date,at){const c=Date.parse(r.capturedAt),d=Date.parse(r.deadlineAt),stats=r.raceCard?.statsByBoat,roster=r.raceCard?.racers;
 if(!Number.isFinite(c)||!Number.isFinite(d)||day(c)!==date||day(d)!==date||c>at||d<=at+480000||!Array.isArray(stats)||!Array.isArray(roster)||stats.length!==6||roster.length!==6||new Set(stats.map(s=>s.boat)).size!==6||new Set(stats.map(s=>String(s.racerId))).size!==6)return null;
 const players=stats.map(s=>({boat:s.boat,id:String(s.racerId),ability:official.abilities[String(s.racerId)],averageST:s.averageST,morningScore:r.rankedScores.find(x=>x.boat===s.boat)?.score})).sort((a,b)=>a.boat-b.boat);
 if(!players.every((v,i)=>v.boat===i+1&&/^\d{4}$/.test(v.id)&&roster.some(x=>x.boat===v.boat&&String(x.racerId)===v.id)&&Number.isFinite(v.ability)&&Number.isFinite(v.averageST)&&v.averageST>=.01&&v.averageST<=.5&&Number.isFinite(v.morningScore)&&v.morningScore>=0)||sum(players.map(v=>v.morningScore))<=0)return null;
 return {date,id:date+':'+String(r.venue).padStart(2,'0')+':'+r.race,deadlineAt:r.deadlineAt,morningCapturedAt:r.capturedAt,grade:'GENERAL',players};
}
export const HYBRID_POLICY='axis6_legacy_main_hole_new_rough_v1';
// Only a verified legacy snapshot from the Worker may supply the retained selection.
// Primary cohorts preserve their selection and frozen order; extra candidates are separately tagged.
export function rankHybrid(input,legacy,cutoff){
 const by=new Map(input.map(r=>[r.id,r])),used=new Set(),out={main:[],hole:[],rough:[]};
 const date=input[0]?.date??legacy?.date,at=Date.parse(cutoff);
 if(!legacy||legacy.date!==date||!Number.isFinite(at)||!Array.isArray(legacy.main)||!Array.isArray(legacy.hole))throw Error('verified legacy snapshot required');
 const id=p=>date+':'+String(p.venue).padStart(2,'0')+':'+p.race;
 for(const cat of ['main','hole']){
  const primary=legacy[cat].slice(0,20);
  const rows=primary.map((p,i)=>{
   if(!slotOK(p)||used.has(id(p))||!validOrders(p.orders)||!Number.isFinite(Date.parse(p.capturedAt))||Date.parse(p.capturedAt)>at||!Number.isFinite(Date.parse(p.deadlineAt)))throw Error('invalid legacy selection');
   used.add(id(p));
   if(Date.parse(p.deadlineAt)<=at+480000)return null;
   const r=by.get(id(p)),f=cat==='hole'&&r?mixedMethods(r).hole:null;
   return {p,f,i};
  }).filter(Boolean);
  const change=new Set(rows.filter(x=>x.f).sort((a,b)=>b.f.risk-a.f.risk||lex(id(a.p),id(b.p))).slice(0,3).map(x=>id(x.p)));
  out[cat]=rows.map(({p,f,i})=>{
   const base=f?f.base.map(o=>o.map(n=>n+1)):p.orders;
   const tickets=f&&change.has(id(p))?f.slot.map(o=>o.map(n=>n+1)):base;
   return {raceId:id(p),venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,score:1000-i,risk:f?.risk??0,orders:tickets,base,switched:key(base)!==key(tickets),source:cat==='main'?'legacy_main':f?'legacy_hole_new_orders':'legacy_hole_fallback'};
  });
 }
 const available=()=>input.filter(r=>!used.has(r.id));
 const attach=(v,source,score)=>{const r=by.get(v.raceId),[_,vno,rno]=v.raceId.split(':');used.add(v.raceId);return {...v,score,source,venue:+vno,race:+rno,capturedAt:r.morningCapturedAt}};
 out.rough=rankMixed(available(),cutoff,'candidate',{main:0,hole:0,rough:20},{}).rough.map(v=>attach(v,'new_rough',v.score));
 // Supplement after all primary categories, never displace an old primary or a rough primary.
 for(const cat of ['main','hole']){
  const missing=Math.max(0,10-out[cat].length);
  if(!missing)continue;
  const limits={main:0,hole:0,rough:0,[cat]:missing};
  const rows=rankMixed(available(),cutoff,'reference',limits,{} )[cat];
  out[cat].push(...rows.map((v,i)=>attach(v,'additional',-i)));
 }
 return out;
}
// Independent v2 policy. Identity is unique within each category; only identical complete ticket sets
// (irrespective of order) conflict across categories. Frozen v1 snapshots remain readable.
export const INDEPENDENT_HYBRID_POLICY='axis6_legacy_main_hole_new_rough_independent_v2';
export const UNIFIED_POLICY='axis6_four_category_unified_v3';
const ticketSetKey=orders=>orders.map(o=>o.join('-')).sort().join('|');
function independentHybrid(input,legacy,cutoff){
 const date=legacy.date,at=Date.parse(cutoff),by=new Map(input.map(r=>[r.id,r])),out={main:[],hole:[],rough:[]};
 const models=new Map(input.map(r=>[r.id,mixedMethods(r)])),sets=new Map(),used={main:new Set(),hole:new Set(),rough:new Set()};
 const id=p=>date+':'+String(p.venue).padStart(2,'0')+':'+p.race;
 const conflict=(rid,orders)=>sets.get(rid)?.has(ticketSetKey(orders))===true;
 const commit=(cat,p)=>{let s=sets.get(p.raceId);if(!s)sets.set(p.raceId,s=new Set());s.add(ticketSetKey(p.orders));used[cat].add(p.raceId);out[cat].push(p);};
 const good=p=>slotOK(p)&&validOrders(p.orders)&&Number.isFinite(Date.parse(p.capturedAt))&&Date.parse(p.capturedAt)<=at&&day(Date.parse(p.capturedAt))===date&&Number.isFinite(Date.parse(p.deadlineAt))&&day(Date.parse(p.deadlineAt))===date&&Date.parse(p.deadlineAt)>at+480000;
 const fromModel=(r,cat,source,score,sw=false)=>{
  const f=models.get(r.id)[cat],base=f.base.map(o=>o.map(n=>n+1)),orders=sw?f.slot.map(o=>o.map(n=>n+1)):base,[_,venue,race]=r.id.split(':');
  return {raceId:r.id,venue:+venue,race:+race,capturedAt:r.morningCapturedAt,deadlineAt:r.deadlineAt,score,risk:f.risk,base,orders,switched:key(base)!==key(orders),source};
 };
 const fromLegacy=(p,source,score)=>({raceId:id(p),venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,score,risk:0,base:p.orders,orders:p.orders,switched:false,source});
 for(const [i,p] of legacy.main.entries()){
  if(out.main.length>=20)break;
  if(!good(p)||used.main.has(id(p)))continue;
  commit('main',fromLegacy(p,'legacy_main',1000-i));
 }
 // Preserve the existing hole selection/ranking and new hole orders. Collision handling can
 // skip a candidate, never alter its order simply to manufacture a distinct ticket set.
 const holeCandidates=[];
 for(const [i,p] of legacy.hole.entries()){
  if(!good(p)||holeCandidates.some(x=>x.p.raceId===id(p)))continue;
  const r=by.get(id(p)),q=r?fromModel(r,'hole','legacy_hole_new_orders',1000-i):fromLegacy(p,'legacy_hole_fallback',1000-i);
  if(conflict(q.raceId,q.orders))continue;
  holeCandidates.push({p:q,r});
  if(holeCandidates.length>=20)break;
 }
 const change=new Set(holeCandidates.filter(x=>x.r).sort((a,b)=>b.p.risk-a.p.risk||lex(a.p.raceId,b.p.raceId)).slice(0,3).map(x=>x.p.raceId));
 for(const {p,r} of holeCandidates){
  const q=r&&change.has(p.raceId)?fromModel(r,'hole',p.source,p.score,true):p;
  commit('hole',conflict(q.raceId,q.orders)?p:q);
 }
 const ranked=(cat,conditional=false)=>input.map(r=>({r,score:models.get(r.id)[cat].selectionScores[conditional?'legacy_conditional':'target']})).sort((a,b)=>b.score-a.score||lex(a.r.id,b.r.id));
 // Preserve the tested 10-race rough shortlist (20 is a cap, not a forced expansion).
 const rough=[];
 for(const {r,score} of ranked('rough',true)){
  const p=fromModel(r,'rough','new_rough',score);
  if(!conflict(p.raceId,p.orders))rough.push({r,p});
  if(rough.length>=10)break;
 }
 const roughChange=new Set(rough.slice().sort((a,b)=>b.p.risk-a.p.risk||lex(a.p.raceId,b.p.raceId)).slice(0,3).map(x=>x.p.raceId));
 for(const {r,p} of rough){const q=roughChange.has(p.raceId)?fromModel(r,'rough',p.source,p.score,true):p;commit('rough',conflict(q.raceId,q.orders)?p:q);}
 for(const cat of ['main','hole']){
  let i=0;
  for(const {r} of ranked(cat)){
   if(out[cat].length>=10)break;
   if(used[cat].has(r.id))continue;
   const p=fromModel(r,cat,'additional',-i);
   if(conflict(p.raceId,p.orders))continue;
   commit(cat,p);i++;
  }
 }
 // References for individual races not selected in any category. Frozen before deadline, not
 // included in the category or overall hit/return totals; no later model regeneration.
 const references=input.filter(r=>!sets.has(r.id)).map(r=>{
  const [_,venue,race]=r.id.split(':');
  return {raceId:r.id,venue:+venue,race:+race,capturedAt:r.morningCapturedAt,deadlineAt:r.deadlineAt,ordersByCategory:Object.fromEntries(cats.map(cat=>[cat,models.get(r.id)[cat].base.map(o=>o.map(n=>n+1))]))};
 });
 return {groups:out,references};
}

// Single published ten-ticket set per category. Retain historical strategies as
// inputs, not parallel displayed forecasts. No outcome is ever an input.
export function unifiedHybrid(input,legacy,cutoff){
 const date=legacy.date,at=Date.parse(cutoff),models=new Map(input.map(r=>[r.id,mixedMethods(r)])),out={main:[],hole:[],rough:[]},used=new Map();
 const id=p=>date+':'+String(p.venue).padStart(2,'0')+':'+p.race;
 const good=p=>slotOK(p)&&validOrders(p.orders)&&Number.isFinite(Date.parse(p.capturedAt))&&Date.parse(p.capturedAt)<=at&&day(Date.parse(p.capturedAt))===date&&Number.isFinite(Date.parse(p.deadlineAt))&&day(Date.parse(p.deadlineAt))===date&&Date.parse(p.deadlineAt)>at+480000;
 const commit=(cat,p)=>{const sig=ticketSetKey(p.orders);if(out[cat].length>=20||out[cat].some(x=>x.raceId===p.raceId)||used.get(p.raceId)?.has(sig))return false;if(!used.has(p.raceId))used.set(p.raceId,new Set());used.get(p.raceId).add(sig);out[cat].push({...p,source:'unified_'+cat,base:p.orders,risk:0,switched:false});return true;};
 // Rank-consensus for hole: 27/63 on the frozen 20–28 Dec sample (old 26/63).
 // Wide/20-to-10 takes precedence for rough (12/32, same hits as consensus;
 // larger realized payout in that sample). Main retains the validated favorite tickets.
 const consensus=(a,b)=>{const scores=new Map();for(const list of [a,b])for(const [i,t] of list.entries()){const k=t.join('-');scores.set(k,(scores.get(k)||0)+1/(5+i));}return [...scores].sort((x,y)=>y[1]-x[1]||lex(x[0],y[0])).slice(0,10).map(([k])=>k.split('-').map(Number));};
 for(const cat of cats){
  for(const [i,p] of (legacy[cat]||[]).entries()){
   if(!good(p))continue;
   const wide=validOrders(p.wideOrders)?p.wideOrders:null;
   const orders=cat==='hole'&&wide?consensus(p.orders,wide):cat==='rough'&&wide?wide:p.orders;
   commit(cat,{raceId:id(p),venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,score:1000-i,orders});
  }
  // Protect the verified favorite cohort: do not pad it with an unvalidated model.
  // The same unselected model tickets remain available as research references.
  if(cat==='main')continue;
  // A new-model race is eligible only if all input/grade checks passed. Do not
  // create fictitious candidates when grade or ability evidence is missing.
  const ranked=input.map(r=>({r,f:models.get(r.id)[cat]})).sort((a,b)=>b.f.selectionScores[cat==='rough'?'legacy_conditional':'target']-a.f.selectionScores[cat==='rough'?'legacy_conditional':'target']||lex(a.r.id,b.r.id));
  for(const [i,{r,f}] of ranked.entries()){
   if(out[cat].length>=10)break;
   const [_,venue,race]=r.id.split(':'),orders=f.base.map(t=>t.map(b=>b+1));
   commit(cat,{raceId:r.id,venue:+venue,race:+race,capturedAt:r.morningCapturedAt,deadlineAt:r.deadlineAt,score:-i-1,orders});
  }
 }
 const references=input.filter(r=>!used.has(r.id)).map(r=>{const [_,venue,race]=r.id.split(':');return {raceId:r.id,venue:+venue,race:+race,capturedAt:r.morningCapturedAt,deadlineAt:r.deadlineAt,ordersByCategory:Object.fromEntries(cats.map(cat=>[cat,models.get(r.id)[cat].base.map(t=>t.map(b=>b+1))]))};});
 return {groups:out,references};
}

export function qualifiedIntegratedComparison(fit,legacy,at){
 const prior=unifiedHybrid([],legacy,new Date(at).toISOString()).groups;
 return Object.fromEntries(['hole','rough'].map(cat=>{const gate=new Map(fit.qualifiers[cat].map(p=>[p.raceId,p]));return [cat,prior[cat].filter(p=>gate.has(p.raceId)).map(p=>({...p,fitScore:gate.get(p.raceId).score,fitThreshold:gate.get(p.raceId).fitThreshold}))];}));
}
function validOrders(o){return Array.isArray(o)&&o.length===10&&new Set(o.map(key)).size===10&&o.every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(v=>Number.isInteger(v)&&v>=1&&v<=6))}
// Morning-only swap; preserve frozen historical snapshots and original selection.
export function applyMorningSwapTop3(orders){
 if(!validOrders(orders))return orders;
 const out=orders.slice(0,7),seen=new Set(out.map(key));
 for(const o of [...orders.slice(0,3).map(([a,b,c])=>[b,a,c]),...orders.slice(7)]){
  if(out.length===10)break;
  if(!seen.has(key(o))){out.push(o);seen.add(key(o));}
 }
 return out;
}
// V2: retain top seven, seek up to three genuinely new 1st/2nd swaps in rank order.
// Skip any existing ticket (including the original bottom three) and duplicate candidates.
export function applyMorningSwapNext(orders){
 if(!validOrders(orders))return orders;
 const out=orders.slice(0,7),seen=new Set(orders.map(key));
 for(const [a,b,c] of orders){
  if(out.length===10)break;
  const o=[b,a,c],k=key(o);
  if(!seen.has(k)){out.push(o);seen.add(k);}
 }
 // If fewer than three genuinely new candidates exist, retain original tickets.
 return [...out,...orders.slice(7)].slice(0,10);
}
function applyMorningSwapGroups(groups){
 const seen=new Map();
 for(const rows of Object.values(groups))for(const p of rows){
  if(!seen.has(p.raceId))seen.set(p.raceId,new Set());
  seen.get(p.raceId).add(ticketSetKey(p.orders));
 }
 for(const rows of Object.values(groups))for(const p of rows){
  const original=p.orders,orders=applyMorningSwapNext(original),old=ticketSetKey(original),next=ticketSetKey(orders),used=seen.get(p.raceId);
  if(key(original)===key(orders)||next!==old&&used.has(next))continue;
  used.delete(old);used.add(next);
  p.morningOriginalOrders=original;p.morningSwapVersion='axis6_morning_swap_next_v2';p.orders=orders;
 }
}
// Separate pre-deadline suppress comparison; primary ten tickets and selection remain intact.
export const SUPPRESS_VERSION='axis6_suppress_12_14_shadow_v1';
export function buildSuppressComparison(orders,cat){
 if(!validOrders(orders)||!cats.includes(cat))return null;
 const group=(a,b)=>{const [x,y]=[a,b].sort((a,b)=>a-b);return x===1?(y<=3?'A':'B'):y<=3?'C':x<=3?'D':'E';};
 const plan=(base,total)=>{const head=orders.slice(0,base),seen=new Set(head.map(key)),pool=[],out=[];
  for(const [a,b,c] of head)for(const [kind,t,g] of [['12',[b,a,c],group(a,b)],['13',[c,b,a],group(a,c)],['23',[a,c,b],group(b,c)]])if(!seen.has(key(t)))pool.push({kind,t,g});
  const match=z=>cat==='main'?z.kind==='13':cat==='hole'?z.kind==='12'&&z.g==='B':z.kind==='23'&&z.g==='D';
  for(const z of [...pool.filter(match),...pool.filter(z=>!match(z))]){if(out.length>=total-base)break;const k=key(z.t);if(!seen.has(k)){out.push(z.t);seen.add(k);}}
  return [...head,...out];
 };
 const top=orders.slice(0,8),bottom=orders.slice(8),adaptiveBase=bottom.every(t=>top.some(z=>z[0]===t[0]&&z[1]===t[1]))?8:10;
 return {fixed12:plan(8,12),fixed14:plan(10,14),adaptive14:plan(adaptiveBase,14),adaptiveBase};
}
function validSuppressComparison(p,cat){const original=p.morningOriginalOrders??p.orders,expected=buildSuppressComparison(original,cat);return !!expected&&key(p.suppressComparison)===key(expected);}


// Prospective shadow only: exact two-condition rule from the read-only rough replay.
// The frozen baseline and score evidence are sufficient to reproduce every ticket.
export const ROUGH_STRICT_VERSION='axis6_rough_strict_10_12_v1';
export function buildRoughStrictResearch(base,rank){
 if(!validOrders(base))return null;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x?.boat)).size!==6||!rank.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return {status:'missing_scores',rankedScores:null,gap12:null,gap45:null,orders10:null,orders12:null};
 const rankedScores=rank.map(x=>({boat:x.boat,score:x.score})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const gap12=rankedScores[0].score-rankedScores[1].score,gap45=rankedScores[3].score-rankedScores[4].score;
 if(gap12>5||gap45<5)return {status:'not_selected',rankedScores,gap12,gap45,orders10:null,orders12:null};
 const ability=rankedScores.map(x=>x.boat),score=new Map(rankedScores.map(x=>[x.boat,x.score]));
 const role=Array.from({length:3},(_,i)=>new Map(ability.map(b=>[b,base.reduce((s,t,j)=>s+(t[i]===b?10-j:0),0)])));
 const total=b=>role.reduce((s,m)=>s+m.get(b),0);
 const byRole=ability.slice().sort((a,b)=>total(b)-total(a)||score.get(b)-score.get(a)||a-b);
 const pool=ranked=>{
  const bs=ranked.slice(0,4),perms=bs.flatMap(a=>bs.filter(b=>b!==a).flatMap(b=>bs.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
  const merit=t=>[3,2,1].reduce((s,w,i)=>s+w*(6-ranked.indexOf(t[i])),0),position=t=>t.reduce((s,b,i)=>s+role[i].get(b),0);
  return perms.sort((a,b)=>position(b)-position(a)||merit(b)-merit(a)||lex(a.join('-'),b.join('-')));
 };
 const orders10=pool(byRole).slice(0,10),orders12=base.slice(0,8).map(t=>t.slice()),seen=new Set(orders12.map(key));
 for(const t of pool(ability)){if(orders12.length>=12)break;if(!seen.has(key(t))){orders12.push(t);seen.add(key(t));}}
 if(!validOrders(orders10)||orders12.length!==12||new Set(orders12.map(key)).size!==12)return null;
 return {status:'selected',rankedScores,gap12,gap45,orders10,orders12};
}
function validRoughStrictResearch(p){
 const r=p.roughStrictResearch,expected=buildRoughStrictResearch(p.morningOriginalOrders??p.orders,r?.rankedScores);
 return !!expected&&key(r)===key(expected);
}


// Independent hole selection research; preserve the already frozen V4 order ranking.
export const HOLE_STRICT_VERSION='axis6_hole_strict_12_14_v1';
export function buildHoleStrictResearch(base,rank){
 if(!validOrders(base))return null;
 if(!Array.isArray(rank)||rank.length!==6||new Set(rank.map(x=>x?.boat)).size!==6||!rank.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return {status:'missing_scores',rankedScores:null,gap12:null,gap45:null,mode:null,orders:null};
 const rankedScores=rank.map(x=>({boat:x.boat,score:x.score})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const gap12=rankedScores[0].score-rankedScores[1].score,gap45=rankedScores[3].score-rankedScores[4].score;
 if(gap12>10)return {status:'not_selected',rankedScores,gap12,gap45,mode:null,orders:null};
 const comparison=buildSuppressComparison(base,'hole'),mode=gap45>=5?'adaptive14':'fixed12',orders=comparison[mode],n=mode==='adaptive14'?14:12;
 if(orders.length!==n||new Set(orders.map(key)).size!==n)return null;
 return {status:'selected',rankedScores,gap12,gap45,mode,orders};
}
function validHoleStrictResearch(p){
 const r=p.holeStrictResearch,expected=buildHoleStrictResearch(p.morningOriginalOrders??p.orders,r?.rankedScores);
 return !!expected&&key(r)===key(expected);
}

function validMorningSwap(p){
 const rule=p.morningSwapVersion==='axis6_morning_swap_top3_v1'?applyMorningSwapTop3:p.morningSwapVersion==='axis6_morning_swap_next_v2'?applyMorningSwapNext:null;
 return !!rule&&validOrders(p.morningOriginalOrders)&&key(rule(p.morningOriginalOrders))===key(p.orders);
}
export function validateMixedSnapshot(s,date,now=Date.now()){
 const at=Date.parse(s?.savedAt),fit=s?.policy===FIT_POLICY,integrated=fit||s?.policy===UNIFIED_POLICY,independent=integrated||s?.policy===INDEPENDENT_HYBRID_POLICY,hybrid=independent||s?.policy===HYBRID_POLICY;
 // Explicit historical version allow-list: new models must not invalidate old frozen tickets.
 if(s?.version!==MIXED_VERSION||![m.version,'mixed_20261227_v1'].includes(s.modelVersion)||s.date!==date||date<'20261228'||!windowOK(date,at)||at>now||(!independent&&s.collectionComplete!==true)||(independent&&typeof s.collectionComplete!=='boolean')||!Number.isInteger(s.eligible)||s.eligible<(independent?0:30)||s.eligible>288||!s.groups)return null;
 if(s.policy!==undefined&&!hybrid)return null;
 const holeStrict=s.holeStrictVersion!==undefined;if(holeStrict&&(!fit||date<'20270102'||s.holeStrictVersion!==HOLE_STRICT_VERSION))return null;
 const roughStrict=s.roughStrictVersion!==undefined;if(roughStrict&&(!fit||date<'20270102'||s.roughStrictVersion!==ROUGH_STRICT_VERSION))return null;
 const suppress=s.suppressComparisonVersion!==undefined;if(suppress&&(!fit||date<'20270102'||s.suppressComparisonVersion!==SUPPRESS_VERSION))return null;
 if(independent&&(!s.collectionComplete||!fit&&s.gradeComplete!==true)&&!(new Date(at+32400000).getUTCHours()===9&&new Date(at+32400000).getUTCMinutes()>=10))return null;
 if(independent&&(!Number.isInteger(s.collected)||!Number.isInteger(s.expected)||s.expected<1||s.expected>288||s.collected<1||s.collected>s.expected||s.collectionComplete!==(s.collected===s.expected)||typeof s.gradeComplete!=='boolean'||!Number.isInteger(s.generalCount)||(!fit&&s.generalCount<s.eligible)||s.generalCount>s.collected||s.eligible>s.collected))return null;
 if(fit&&(date<CALIBRATION.date||s.fitSelection?.version!==CALIBRATION.version||s.fitSelection.date!==date||s.fitSelection.trainingN!==CALIBRATION.trainingN||s.fitSelection.trainingThrough!==CALIBRATION.trainingThrough||s.fitSelection.holeThreshold!==CALIBRATION.holeThreshold||s.fitSelection.roughThreshold!==CALIBRATION.roughThreshold||s.fitSelection.eligible!==s.eligible||!Number.isInteger(s.fitSelection.profileRaces)||s.fitSelection.profileRaces<3000||!Number.isInteger(s.fitSelection.profileComplete)||s.fitSelection.profileComplete<0||s.fitSelection.profileComplete>s.eligible||!['hole','rough'].every(k=>Number.isInteger(s.fitSelection.qualifying?.[k])&&s.fitSelection.qualifying[k]>=s.groups?.[k]?.length)))return null;
 if(hybrid&&(!s.legacySavedAt||!['main','hole'].every(k=>windowOK(date,Date.parse(s.legacySavedAt[k]))&&Date.parse(s.legacySavedAt[k])<=at)))return null;
 const seen=new Map();
 const identity=r=>{const c=Date.parse(r?.capturedAt),d=Date.parse(r?.deadlineAt);return slotOK(r)&&r.raceId===date+':'+String(r.venue).padStart(2,'0')+':'+r.race&&Number.isFinite(c)&&Number.isFinite(d)&&day(c)===date&&day(d)===date&&c<=at&&d>at+480000&&(!independent||new Date(c+32400000).getUTCHours()>=(date>='20261229'?5:8)&&new Date(c+32400000).getUTCHours()<9)};
 for(const cat of cats){
  const rows=s.groups[cat],local=new Set();if(!Array.isArray(rows)||rows.length<(hybrid?0:10)||rows.length>20)return null;let prior=null;
  for(const r of rows){
   if(suppress?!validSuppressComparison(r,cat):r.suppressComparison!==undefined)return null;
   if(roughStrict&&cat==='rough'?!validRoughStrictResearch(r):r.roughStrictResearch!==undefined)return null;
   if(holeStrict&&cat==='hole'?!validHoleStrictResearch(r):r.holeStrictResearch!==undefined)return null;
   if(fit&&cat!=='main'&&(r.fitThreshold!==s.fitSelection[cat+'Threshold']||r.score<r.fitThreshold))return null;
   if(!identity(r)||local.has(r.raceId)||!validOrders(r.orders)||!validOrders(r.base)||!Number.isFinite(r.score)||!Number.isFinite(r.risk)||typeof r.switched!=='boolean'||r.switched!==(key(r.base)!==key(r.morningOriginalOrders??r.orders))||(r.morningSwapVersion!==undefined||r.morningOriginalOrders!==undefined?(!fit||date<'20270102'||!validMorningSwap(r)):false)||(r.morningOriginalOrders??r.orders).filter(o=>!r.base.some(b=>key(b)===key(o))).length>1||(prior&&(prior.score<r.score||(prior.score===r.score&&prior.raceId>r.raceId))))return null;
   const sig=ticketSetKey(r.orders),prev=seen.get(r.raceId);
   if(prev&&(!independent||prev.has(sig)))return null;
   if(!prev)seen.set(r.raceId,new Set([sig]));else prev.add(sig);
   local.add(r.raceId);prior=r;
  }
  if(rows.filter(r=>r.switched).length>(cat==='main'?0:3))return null;
  if(integrated){if(rows.some(r=>r.source!=='unified_'+cat||r.switched))return null;}else if(hybrid){const sources=cat==='main'?['legacy_main','additional']:cat==='hole'?['legacy_hole_new_orders','legacy_hole_fallback','additional']:['new_rough'];if(rows.some(r=>!sources.includes(r.source)||r.source==='additional'&&r.switched)||rows.filter(r=>r.source==='additional').length>Math.max(0,10-rows.filter(r=>r.source!=='additional').length))return null;}
 }
 if(s.comparisonGroups!==undefined){
  if(!fit||!s.comparisonGroups||Object.keys(s.comparisonGroups).sort().join(',')!=='hole,rough')return null;
  for(const cat of ['hole','rough']){const rows=s.comparisonGroups[cat],ids=new Set();if(!Array.isArray(rows)||rows.length>20)return null;for(const p of rows){if(!identity(p)||ids.has(p.raceId)||!validOrders(p.orders)||p.source!=='unified_'+cat||!Number.isFinite(p.score)||!Number.isFinite(p.fitScore)||p.fitThreshold!==s.fitSelection[cat+'Threshold']||p.fitScore<p.fitThreshold)return null;ids.add(p.raceId);}}
 }
 if(independent){
  if(!Array.isArray(s.references)||s.references.length>s.eligible)return null;
  for(const r of s.references){if(!identity(r)||seen.has(r.raceId)||!cats.every(cat=>validOrders(r.ordersByCategory?.[cat])))return null;seen.set(r.raceId,new Set());}
  if(!cats.some(cat=>s.groups[cat].length)&&!s.references.length)return null;
 }
 return s;
}
export async function readMixedSelection(kv,date,now=Date.now()){if(date<'20261228')return null;const raw=await kv.get(storageKey(date));return raw?validateMixedSnapshot(JSON.parse(raw),date,now):null}
export async function freezeMixedFromMorningState(kv,state,date,verify,clock=Date.now,gradeLoader=fetchGrades,legacyLoader=null,options={}){
 const now=clock(),integrated=options.integrated===true&&date>='20261229',independent=integrated||options.independent===true;
 if(!kv||date<'20261228'||!windowOK(date,now))return {status:'outside_window'};
 const old=await kv.get(storageKey(date));if(old){const snap=validateMixedSnapshot(JSON.parse(old),date,now);return {status:snap?'saved_or_verified':'invalid_existing',selected:snap?Object.values(snap.groups).reduce((n,rows)=>n+rows.length,0):0}}
 const venues=state?.date===date&&Array.isArray(state.venues)?state.venues:[];
 if(!venues.length||new Set(venues).size!==venues.length||!venues.every(v=>Number.isInteger(v)&&v>=1&&v<=24)||!Array.isArray(state.records))return {status:'waiting_for_collection'};
 const scheduled=new Set(venues),counts=new Map();
 for(const r of state.records)if(slotOK(r)&&scheduled.has(r.venue))counts.set(sid(r),(counts.get(sid(r))??0)+1);
 const rows=state.records.filter(r=>slotOK(r)&&scheduled.has(r.venue)&&counts.get(sid(r))===1&&r.collectionPhase==='morning_08'&&verify(r,date)&&(!independent||(Date.parse(r.capturedAt)<=now&&new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()>=(date>='20261229'?5:8)&&new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()<9)));
 const complete=venues.every(v=>rows.filter(r=>r.venue===v).length===12),last=independent&&options.allowPartial===true&&new Date(now+32400000).getUTCHours()===9&&new Date(now+32400000).getUTCMinutes()>=10;
 if(!rows.length||!complete&&!last)return {status:'waiting_for_collection',count:rows.length};
 const legacy=legacyLoader?await legacyLoader(state,date,clock()):null;if(legacyLoader&&!legacy||independent&&!legacy)return {status:'waiting_for_legacy_selection'};
 // Keep V4 and the prior integrated orders separate; both must pass the frozen fit gate.
 // A missing profile must not publish unqualified candidates as a final fit prediction.
 if(integrated&&date>=CALIBRATION.date){
  let profile=null;try{profile=await loadFitIndex(kv,date);}catch(e){console.warn('axis6_fit_profile_unavailable',String(e?.name||'Error'));}
  const at=clock(),fit=profile&&windowOK(date,at)?rankFit(rows,legacy,date,at,profile):null;
  if(fit){
   const comparisonGroups=options.retireComparisons===true&&date>='20270101'?null:qualifiedIntegratedComparison(fit,legacy,at);
   const end=clock();
   for(const cat of cats)fit.groups[cat]=fit.groups[cat].filter(p=>Date.parse(p.deadlineAt)>end+480000);
   if(comparisonGroups)for(const cat of ['hole','rough'])comparisonGroups[cat]=comparisonGroups[cat].filter(p=>Date.parse(p.deadlineAt)>end+480000);
   const snap={version:MIXED_VERSION,modelVersion:m.version,date,savedAt:new Date(end).toISOString(),collectionComplete:complete,eligible:fit.eligible,generalCount:0,groups:fit.groups,policy:FIT_POLICY,legacySavedAt:legacy.savedAt,collected:rows.length,expected:venues.length*12,gradeComplete:false,references:fit.references,fitSelection:fit.fitSelection,...(comparisonGroups?{comparisonGroups}:{})};
   if(options.morningSwap===true&&date>='20270102')applyMorningSwapGroups(snap.groups);
   if(options.suppressComparison===true&&date>='20270102'){snap.suppressComparisonVersion=SUPPRESS_VERSION;for(const cat of cats)for(const p of snap.groups[cat])p.suppressComparison=buildSuppressComparison(p.morningOriginalOrders??p.orders,cat);}
   if(options.roughStrictResearch===true&&date>='20270102'){
    const bySlot=new Map(rows.map(r=>[sid(r),r])),entries=snap.groups.rough.map(p=>buildRoughStrictResearch(p.morningOriginalOrders??p.orders,bySlot.get(sid(p))?.rankedScores));
    if(entries.every(Boolean)){snap.roughStrictVersion=ROUGH_STRICT_VERSION;snap.groups.rough.forEach((p,i)=>{p.roughStrictResearch=entries[i];});}
   }
   if(options.holeStrictResearch===true&&date>='20270102'){
    const bySlot=new Map(rows.map(r=>[sid(r),r])),entries=snap.groups.hole.map(p=>buildHoleStrictResearch(p.morningOriginalOrders??p.orders,bySlot.get(sid(p))?.rankedScores));
    if(entries.every(Boolean)){snap.holeStrictVersion=HOLE_STRICT_VERSION;snap.groups.hole.forEach((p,i)=>{p.holeStrictResearch=entries[i];});}
   }
   if(!validateMixedSnapshot(snap,date,end))return {status:'fit_deadline_or_validation_failed'};
   if(await kv.get(storageKey(date)))return {status:'already_saved'};
   const writeAt=clock();if(!windowOK(date,writeAt)||[...Object.values(snap.groups).flat(),...Object.values(comparisonGroups||{}).flat()].some(p=>Date.parse(p.deadlineAt)<=writeAt+480000))return {status:'fit_deadline_or_validation_failed'};
   await kv.put(storageKey(date),JSON.stringify(snap),{expirationTtl:31536000});
   return {status:'saved_or_verified',policy:FIT_POLICY,eligible:fit.eligible,selected:Object.values(snap.groups).reduce((n,v)=>n+v.length,0),collectionComplete:complete,gradeComplete:false,categoryCounts:Object.fromEntries(cats.map(cat=>[cat,snap.groups[cat].length])),fitSelection:snap.fitSelection};
  }
  return {status:'waiting_for_fit_profile'};
 }
 let grades;try{grades=await gradeLoader(date);}catch(e){if(!last)return {status:'waiting_for_grade_verification'};grades={};}
 grades=grades||{};
 const gradeComplete=venues.every(v=>typeof grades[v]==='string');
 if(!gradeComplete&&!last)return {status:'waiting_for_grade_verification'};
 const at=clock();if(!windowOK(date,at))return {status:'outside_window'};
 const general=rows.filter(r=>grades[r.venue]==='GENERAL');
 const input=general.map(r=>inputFromRow(r,date,at)).filter(Boolean);
 if(!independent&&input.length<30)return {status:'insufficient_eligible',eligible:input.length};
 const by=new Map(input.map(r=>[r.id,r]));
 const independentResult=integrated?unifiedHybrid(input,legacy,new Date(at).toISOString()):independent?independentHybrid(input,legacy,new Date(at).toISOString()):null;
 const groups=independentResult?independentResult.groups:legacy?rankHybrid(input,legacy,new Date(at).toISOString()):rankMixed(input,new Date(at).toISOString(),'candidate',{main:20,hole:20,rough:20},{});
 if(!legacy)for(const cat of cats){if(groups[cat].length<10||groups[cat].length>20)return {status:'insufficient_eligible'};groups[cat]=groups[cat].map(v=>{const r=by.get(v.raceId),[_,venue,race]=v.raceId.split(':');return {...v,venue:+venue,race:+race,capturedAt:r.morningCapturedAt}})}
 const end=clock();
 if(independent){
  // A slow grade/model pass must not discard every other valid race just because
  // one early race has moved into the safety buffer.
  for(const cat of cats)groups[cat]=groups[cat].filter(p=>Date.parse(p.deadlineAt)>end+480000);
  independentResult.references=independentResult.references.filter(p=>Date.parse(p.deadlineAt)>end+480000);
 }
 const snap={version:MIXED_VERSION,modelVersion:m.version,date,savedAt:new Date(end).toISOString(),collectionComplete:independent?complete:true,eligible:input.length,generalCount:general.length,groups,...(legacy?{policy:integrated?UNIFIED_POLICY:independent?INDEPENDENT_HYBRID_POLICY:HYBRID_POLICY,legacySavedAt:legacy.savedAt}:{}),...(independent?{collected:rows.length,expected:venues.length*12,gradeComplete,references:independentResult.references}:{})};
 if(!validateMixedSnapshot(snap,date,end)||Object.values(groups).some(rows=>rows.some(r=>Date.parse(r.deadlineAt)<=end+480000)))return {status:'deadline_or_validation_failed'};
 if(await kv.get(storageKey(date)))return {status:'already_saved'};
 await kv.put(storageKey(date),JSON.stringify(snap),{expirationTtl:31536000});return {status:'saved_or_verified',eligible:input.length,selected:Object.values(groups).reduce((n,rows)=>n+rows.length,0),...(independent?{collectionComplete:complete,gradeComplete,categoryCounts:Object.fromEntries(cats.map(cat=>[cat,groups[cat].length]))}:{})};
}
