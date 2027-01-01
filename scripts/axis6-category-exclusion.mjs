// Morning category exclusion audit. Does not remove tickets until replay of actual saved selection validates the gate.
// Frozen card-only model (no class/grade because the verified morning snapshot does not reliably retain it).
import model from './axis6-category-exclusion-model.mjs';
export const CATEGORY_EXCLUSION_VERSION=model.version;
export const EXCLUSION_SHADOW_POLICY_VERSION='axis6_exclusion_shadow_70_v3';
const LOWER_TARGET_SHADOW=Object.freeze({main:Object.freeze({threshold:.35378432042374564,metric:'one_absent'}),hole:Object.freeze({threshold:.48922696489617595,metric:'trio_omit'}),rough:Object.freeze({threshold:.3952005440075675,metric:'trio_omit',oneAbsentMax:.09750866179437818})});
const categories=['main','hole','rough'], B=[1,2,3,4,5,6];
const fields=['nationalWin','nationalTwo','nationalThree','localWin','localTwo','localThree','motorTwo','motorThree','ST'];
const validNum=(x,lo,hi)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi?x:null;
const key=t=>t.slice().sort((a,b)=>a-b).join(',');
const id=r=>r.venue+':'+r.race;
const validOrders=(o,n=10)=>Array.isArray(o)&&o.length===n&&new Set(o.map(t=>String(t))).size===n&&o.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(v=>B.includes(v)));
export function categoryExclusionProbabilities(venue,race,raw){
 if(!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12||!raw||!fields.every(k=>Array.isArray(raw[k])&&raw[k].length===6&&raw[k].every(v=>v===null||typeof v==='number'&&Number.isFinite(v))))return null;
 // Stat source must contain all national win rates and average ST; missing secondary fields are imputed exactly as in training.
 if(raw.nationalWin.some(x=>x===null||x<=0)||raw.ST.some(x=>x===null||x<=0))return null;
 const f={race};for(let i=1;i<=24;i++)f['venue'+i]=Number(i===venue);
 for(const k of fields){
  const v=raw[k];v.forEach((x,i)=>f[k+'_'+(i+1)]=x);
  const vals=v.filter(x=>x!==null),inner=v.slice(0,3).filter(x=>x!==null),outer=v.slice(3).filter(x=>x!==null);
  f[k+'Missing']=6-vals.length;f[k+'Range']=vals.length?Math.max(...vals)-Math.min(...vals):null;
  f[k+'OuterGap']=inner.length&&outer.length?Math.max(...outer)-Math.max(...inner):null;
 }
 const x=model.features.map((k,i)=>((f[k]??model.median[i])-model.mean[i])/model.scale[i]);
 if(x.some(v=>!Number.isFinite(v)))return null;
 const logits=model.coef.map((w,j)=>w.reduce((s,v,i)=>s+v*x[i],model.intercept[j])),max=Math.max(...logits),ex=logits.map(v=>Math.exp(v-max)),total=ex.reduce((a,b)=>a+b,0);
 return ex.map(v=>v/total);
}
export function categoryExclusionDecision(category,venue,race,raw,orders){
 if(!categories.includes(category)||!validOrders(orders))return null;
 const p=categoryExclusionProbabilities(venue,race,raw);if(!p)return null;
 const present=new Set(orders.map(key)),sumIf=fn=>p.reduce((s,v,i)=>s+(fn(model.trios[i])?v:0),0);
 const score=category==='main'?sumIf(t=>!t.includes(1)):sumIf(t=>!present.has(key(t)));
 const winGap=raw.nationalWin[0]-Math.max(...raw.nationalWin.slice(1));
 const threshold=model.thresholds[category],wouldExclude=score>threshold&&(category!=='hole'||winGap<=model.holeWinGap);
 const candidate=LOWER_TARGET_SHADOW[category],oneAbsent=candidate?.oneAbsentMax!==undefined?sumIf(t=>!t.includes(1)):null;
 return {category,score,threshold,winGap,wouldExclude,...(candidate?{candidate70:{metric:candidate.metric,threshold:candidate.threshold,flag:score>=candidate.threshold&&(oneAbsent===null||oneAbsent<=candidate.oneAbsentMax),...(oneAbsent!==null?{oneAbsent,oneAbsentMax:candidate.oneAbsentMax}:{}),status:'retrospective_only'}}:{})};
}
function rawFromRecord(r){
 const stats=r?.raceCard?.statsByBoat,roster=r?.raceCard?.racers;
 if(!Array.isArray(stats)||!Array.isArray(roster)||stats.length!==6||roster.length!==6||stats.some(v=>!v||typeof v!=='object')||roster.some(v=>!v||typeof v!=='object')||new Set(stats.map(v=>v.boat)).size!==6||new Set(roster.map(v=>v.boat)).size!==6||new Set(roster.map(v=>String(v.racerId))).size!==6)return null;
 const s=B.map(b=>stats.find(v=>v.boat===b));if(s.some((v,i)=>!v||!/^\d{4}$/.test(String(v.racerId))||!roster.some(z=>z.boat===i+1&&String(z.racerId)===String(v.racerId))))return null;
 const get=(obj,k,lo=0,hi=100)=>s.map(v=>validNum(obj?v[obj]?.[k]:v[k],lo,hi));
 return {nationalWin:get('nationwide','winRate',0,10),nationalTwo:get('nationwide','secondPlaceRate'),nationalThree:get('nationwide','thirdPlaceRate'),localWin:get('local','winRate',0,10),localTwo:get('local','secondPlaceRate'),localThree:get('local','thirdPlaceRate'),motorTwo:get('motor','secondPlaceRate'),motorThree:get('motor','thirdPlaceRate'),ST:get(null,'averageST',.01,.5)};
}
export function buildCategoryExclusionAudit(groups,rows){
 const source=new Map(),counts=new Map(),decisions={};
 for(const r of Array.isArray(rows)?rows:[]){if(!r||typeof r!=='object')continue;const k=id(r);counts.set(k,(counts.get(k)||0)+1);source.set(k,r);}
 for(const cat of categories){
  decisions[cat]=(groups[cat]||[]).map(r=>{
   const k=id(r),v=counts.get(k)===1?source.get(k):null,raw=v&&rawFromRecord(v);
   // Ticket identity and timing are frozen by caller; no result or external state accessed.
   const result=raw&&v.capturedAt===r.capturedAt&&v.deadlineAt===r.deadlineAt?categoryExclusionDecision(cat,r.venue,r.race,raw,r.orders):null;
   return {raceId:r.raceId,status:result?(result.wouldExclude?'would_exclude':'retain'):'unavailable',...(result?{score:result.score,threshold:result.threshold,winGap:result.winGap,...(result.candidate70?{candidate70:result.candidate70}:{})}:{})};
  });
 }
 return {version:CATEGORY_EXCLUSION_VERSION,policyVersion:EXCLUSION_SHADOW_POLICY_VERSION,mode:'shadow',groups:decisions,counts:Object.fromEntries(categories.map(k=>[k,{evaluated:decisions[k].filter(v=>v.status!=='unavailable').length,wouldExclude:decisions[k].filter(v=>v.status==='would_exclude').length,unavailable:decisions[k].filter(v=>v.status==='unavailable').length}]))};
}

// Additional methods have not met the exclusion acceptance gate. All statuses here
// are diagnostic; callers must never use them to alter membership or orders.
export const ADDITIONAL_EXCLUSION_POLICIES=Object.freeze({
 four:Object.freeze({points:4,threshold:.46564394029797845,reason:'retrospective_70_pass_pending_live'}),
 six:Object.freeze({points:6,reason:'insufficient_calibration'}),
 comparisonHole:Object.freeze({points:10,reason:'not_validated_for_method'}),
 comparisonRough:Object.freeze({points:10,reason:'not_validated_for_method'}),
 agreement5:Object.freeze({points:5,reason:'not_validated_for_method'}),
 payout6:Object.freeze({points:6,reason:'not_validated_for_method'}),
 payout12:Object.freeze({points:12,reason:'not_validated_for_method'}),
 ichigeki:Object.freeze({points:10,reason:'not_validated_for_method'})
});
export function buildAdditionalExclusionAudit(groups,rows){
 const source=new Map(),counts=new Map(),decisions={};
 for(const r of Array.isArray(rows)?rows:[]){if(!r||typeof r!=='object')continue;const k=id(r);counts.set(k,(counts.get(k)||0)+1);source.set(k,r);}
 for(const [cat,group] of Object.entries(groups||{})){
  const policy=ADDITIONAL_EXCLUSION_POLICIES[cat];if(!policy||!Array.isArray(group))continue;
  decisions[cat]=group.map(r=>{
   const k=id(r),v=counts.get(k)===1?source.get(k):null,raw=v&&rawFromRecord(v);
   // Ichigeki selects directly from the same verified state but its saved rows
   // do not carry capturedAt. Require the matching unique source and deadline.
   const sameCapture=v&&(v.capturedAt===r.capturedAt||(cat==='ichigeki'&&r.capturedAt===undefined&&Number.isFinite(Date.parse(v.capturedAt))));
   const p=raw&&sameCapture&&v.deadlineAt===r.deadlineAt&&validOrders(r.orders,policy.points)?categoryExclusionProbabilities(r.venue,r.race,raw):null;
   const base={venue:r.venue,race:r.race,raceId:r.raceId??k,points:policy.points,reason:policy.reason};
   if(!p)return {...base,status:'unavailable'};
   const present=new Set(r.orders.map(key)),score=p.reduce((sum,v,i)=>sum+(!present.has(key(model.trios[i]))?v:0),0);
   // The four-point threshold passed retrospective 70/90 criteria only; not an exclusion decision.
   return {...base,status:'unvalidated',score,...(policy.threshold!==undefined?{candidateThreshold:policy.threshold,candidateFlag:score>=policy.threshold}:{})};
  });
 }
 return {version:CATEGORY_EXCLUSION_VERSION,policyVersion:EXCLUSION_SHADOW_POLICY_VERSION,mode:'shadow_only_unvalidated',groups:decisions,counts:Object.fromEntries(Object.entries(decisions).map(([k,v])=>[k,{evaluated:v.filter(x=>x.status==='unvalidated').length,unavailable:v.filter(x=>x.status==='unavailable').length,candidateFlags:v.filter(x=>x.candidateFlag===true).length}]))};
}
