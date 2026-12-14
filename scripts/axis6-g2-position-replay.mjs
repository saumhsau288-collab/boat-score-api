// Offline retrospective evaluation. Accepts only an explicitly supplied research
// bundle; never calls a service, opens KV, writes predictions or deploys.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {METHODS,NINE_METHODS,loadResearchWorker,extract,extractLegacyResearch,rankMixNine} from './axis6-g2-position-mix-fixture.mjs';
const key=x=>x.join('-'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),dateOK=d=>typeof d==='string'&&/^20\d{6}$/.test(d)&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const id=x=>x.date+':'+x.venue+':'+x.race;
const orderPatterns=['123','132','213','321','231','312'];
const orderMetrics=['top3SetMatch','top3SetWrongOrder',...orderPatterns.map(k=>'orderPattern'+k),'top3Overlap0','top3Overlap1','top3Overlap2','top3Overlap3'];
const metrics=['main10','upset10','either20','top1Exact','first','second','third','firstCoverage10','secondCoverage10','thirdCoverage10',...orderMetrics];
// Classify the actual order relative to the predicted top-three positions.
// A pattern is assigned only when the same three distinct boats are present.
export function orderDiagnostics(predicted,actual){
 const valid=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 assert.ok(valid(predicted)&&valid(actual),'invalid top three');
 const overlap=actual.filter(b=>predicted.includes(b)).length;
 const pattern=overlap===3?actual.map(b=>predicted.indexOf(b)+1).join(''):null;
 return [+(overlap===3),+(overlap===3&&pattern!=='123'),...orderPatterns.map(k=>+(pattern===k)),...[0,1,2,3].map(n=>+(overlap===n))];
}
function assertOrderTotals(t){
 const h=t.hits;
 assert.equal(h.top3SetMatch,h.top3Overlap3);
 assert.equal(h.top3SetMatch,h.top1Exact+h.top3SetWrongOrder);
 assert.equal(h.orderPattern123,h.top1Exact);
 assert.equal(orderPatterns.reduce((n,k)=>n+h['orderPattern'+k],0),h.top3SetMatch);
 assert.equal([0,1,2,3].reduce((n,k)=>n+h['top3Overlap'+k],0),t.n);
}
const empty=()=>({n:0,high:0,payoutKnown:0,mainYen:0,upsetYen:0,hits:Object.fromEntries(metrics.map(k=>[k,0])),gain:0,loss:0});
function score(rank,actual){
 const main=rank.slice(0,10),upset=rank.slice(10).filter(o=>o[0]!==rank[0][0]).slice(0,10),a=key(actual),m=main.some(o=>key(o)===a),u=upset.some(o=>key(o)===a);
 assert.equal(upset.length,10);assert.equal(new Set([...main,...upset].map(key)).size,20);
 return [+m,+u,+(m||u),+(key(rank[0])===a),...actual.map((b,i)=>+(rank[0][i]===b)),...actual.map((b,i)=>+main.some(o=>o[i]===b)),...orderDiagnostics(rank[0],actual)];
}
function add(t,s,base,pay){t.n++;for(const [i,k] of metrics.entries())t.hits[k]+=s[i];t.gain+=+(s[0]>base[0]);t.loss+=+(s[0]<base[0]);if(pay!==null){t.payoutKnown++;t.high+=+(pay>=3000);t.mainYen+=s[0]*pay;t.upsetYen+=s[1]*pay;}}
// Outcome-conditioned audit only. The true finish prefix is never an input to a forecast.
export function conditionalRanks(rank,actual){
 assert.equal(rank.length,120);assert.equal(new Set(rank.map(key)).size,120);
 const a=key(actual),full=rank.findIndex(o=>key(o)===a)+1;
 const first=rank.filter(o=>o[0]===actual[0]),pair=first.filter(o=>o[1]===actual[1]);
 assert.equal(first.length,20);assert.equal(pair.length,4);
 const second=[...new Set(first.map(o=>o[1]))];
 assert.equal(second.length,5);
 const secondRank=second.indexOf(actual[1])+1,firstRank=first.findIndex(o=>key(o)===a)+1,thirdRank=pair.findIndex(o=>key(o)===a)+1;
 assert.ok(full>0&&firstRank>0&&secondRank>0&&thirdRank>0);
 return {full,firstRank,secondRank,thirdRank};
}
function addConditional(report,group,part,stratum,name,rank,actual){
 const t=(((report[group]??={})[part]??={})[stratum]??={})[name]??={n:0,fullBands:[0,0,0,0,0,0],firstPrefixRank:Array(20).fill(0),secondRank:Array(5).fill(0),thirdRank:Array(4).fill(0)};
 const r=conditionalRanks(rank,actual);t.n++;
 const band=r.full<=10?0:r.full<=20?1:r.full<=40?2:r.full<=60?3:r.full<=90?4:5;
 t.fullBands[band]++;t.firstPrefixRank[r.firstRank-1]++;t.secondRank[r.secondRank-1]++;t.thirdRank[r.thirdRank-1]++;
}
const OFFICIAL='G＋公式情報版',researchMethods=[...NINE_METHODS,OFFICIAL];
const families=[{name:'G2_pair',indices:[0,1]},{name:'G2_four',indices:[0,1,2,3]},{name:'G2_six',indices:[0,1,2,3,4,5]},{name:'G2_seven',indices:[0,1,2,3,4,5,6]},{name:'five_available',indices:[0,1,2,3,7]},{name:'six_official_separate',indices:[0,1,2,3,7,9]},{name:'legacy_G_Gplus_G2',indices:[0,7,8]},{name:'eight_without_joint_trace',indices:[0,1,2,3,4,5,7,8]},{name:'nine',indices:[0,1,2,3,4,5,6,7,8]}];
// A fixed, outcome-free sensitivity experiment. Center each position's six
// scores, then divide all three positions by one pooled within-position SD.
// Use one scale per method, not three: preserve its relative position weights.
// G+ pair correction uses the same scale as its additive terms.
const boats=[1,2,3,4,5,6],allOrders=boats.flatMap(a=>boats.filter(b=>b!==a).flatMap(b=>boats.filter(c=>c!==a&&c!==b).map(c=>[a,b,c])));
export function normalizeModel(model){
 const means=[0,1,2].map(j=>boats.reduce((v,b)=>v+model.map[b][j],0)/6);
 const map=Object.fromEntries(boats.map(b=>[b,model.map[b].map((v,j)=>v-means[j])]));
 const sd=Math.sqrt(boats.reduce((v,b)=>v+map[b].reduce((a,x)=>a+x*x,0),0)/18);
 assert.ok(Number.isFinite(sd));
 const scale=sd>1e-12?sd:1;
 for(const b of boats)map[b]=map[b].map(v=>v/scale);
 return {map,scale};
}
export function normalizedRank(models,normalized,mix){
 // Native single-method ranking stays exact, including original tie breaks.
 if(mix.every(k=>k===mix[0]))return rankMixNine(models,mix);
 const p=models['G＋']?.projection;
 return allOrders.map(o=>{
  let v=o.reduce((a,b,j)=>a+normalized[mix[j]].map[b][j],0);
  const a=o.indexOf(p?.kado),b=o.indexOf(p?.kadoFollower);
  if(a>=0&&a<2&&b>a&&mix[a]==='G＋'&&mix[b]==='G＋')v+=Math.log(p.kadoBasis==='confirmed'?1.15:1.075)/normalized['G＋'].scale;
  assert.ok(Number.isFinite(v));return {o,v};
 }).sort((a,b)=>b.v-a.v||a.o.join('').localeCompare(b.o.join(''))).map(x=>x.o);
}
function positionBucket(){return {n:0,first:[0,0,0],top2:[0,0,0],rankSum:[0,0,0],scaleSum:0,scaleMin:null,scaleMax:null};}
function addPosition(t,model,scale,actual){
 t.n++;t.scaleSum+=scale;t.scaleMin=t.scaleMin===null?scale:Math.min(t.scaleMin,scale);t.scaleMax=t.scaleMax===null?scale:Math.max(t.scaleMax,scale);
 for(let j=0;j<3;j++){
  const list=boats.slice().sort((a,b)=>model.map[b][j]-model.map[a][j]||a-b),rank=list.indexOf(actual[j])+1;
  t.first[j]+=+(rank===1);t.top2[j]+=+(rank<=2);t.rankSum[j]+=rank;
 }
}
const mixList=names=>names.flatMap(a=>names.flatMap(b=>names.map(c=>[a,b,c])));
const parity=(p,q)=>p&&q&&!p.motorPolicy&&!p.stPolicy&&['method','capturedAt','beforeCapturedAt','order','main','upset','evaluationOrder','predictedOrder'].every(k=>same(p[k],q[k]));
 // Diagnostic only: report field names, never original values; retain strict parity.
 function parityReasons(p,q){
  if(!p||!q)return [!p&&!q?'both_missing':!p?'saved_missing':'reconstructed_missing'];
  const reasons=['motorPolicy','stPolicy'].filter(k=>!!p[k]);
  for(const k of ['method','capturedAt','beforeCapturedAt','order','main','upset','evaluationOrder','predictedOrder'])if(!same(p[k],q[k]))reasons.push(k);
  return reasons;
 }
// Optional archive pair. Never substitute a post-deadline replay for a saved G+.
// Conservative common-evidence cohort: no manual revision, same before evidence,
// six complete recent histories; reject anything not explicitly matched.
function legacyArchive(m,row,before,pair,asOf){
 if(!pair)return {reason:'legacy_pair_missing'};
 if(id(pair)!==id(row)||pair.manual!=null||!Array.isArray(pair.snapshots)||pair.snapshots.length!==2)return {reason:'legacy_pair_identity_or_manual'};
 const [l,r]=pair.snapshots,mt=Date.parse(row.capturedAt),end=Date.parse(row.deadlineAt),saved=Date.parse(l?.savedAt);
 if(![mt,end,saved].every(Number.isFinite)||!(mt<=saved&&saved<end&&saved<=asOf)||![l,r].every((p,i)=>p&&id(p)===id(row)&&p.mode===i&&p.manualRevision==null&&p.morningCapturedAt===row.capturedAt&&p.deadlineAt===row.deadlineAt&&p.savedAt===l.savedAt))return {reason:'legacy_pair_timing'};
 const g=l.researchG,p=r.researchGPlus;
 const version=row.date>='20261204'?'fixed_20261204_boat1_15_adj5_v2':'fixed_20261202_gap5_10_4_v1';
 if(g?.version!==version||g.source!=='morning_saved'||g.trainingN!==965)return {reason:'legacy_g_missing'};
 const gm=extractLegacyResearch(m,row,null,version)['G'];
 if(!gm||!['version','predictedOrder','main','upset','rank11to20','rank4Gap','rank4Boost','trainingN','source'].every(k=>same(g[k],gm.projection[k])))return {reason:'legacy_g_parity_failed'};
 const valid={G:gm},e=pair.evidence,b=e?.before,rec=e?.recent;
 const bt=Date.parse(b?.capturedAt),rt=Date.parse(rec?.capturedAt);
 if(!before||!b||b.capturedAt!==before.capturedAt||b.deadlineAt!==row.deadlineAt||![bt,rt].every(Number.isFinite)||!(mt<=bt&&bt<=saved&&end-bt<=900000&&rt<=saved&&end-rt<=86400000)||!['exhibition','start','weather'].every(k=>same(b[k],before[k]))||!rec||rec.deadlineAt!==row.deadlineAt||!Array.isArray(rec.rows)||rec.rows.length!==6)return {valid,reason:'legacy_plus_evidence_mismatch'};
 if(p?.version!=='research_g_plus_v1'||p.manual!==false||p.recentCount!==6||p.exhibitionComplete!==true||p.stComplete!==true||p.course!==true)return {valid,reason:'legacy_plus_missing_or_incomplete'};
 const plus=extractLegacyResearch(m,row,e,version)['G＋'];
 // Ignore only the added research fields; compare all original projection fields.
 const {researchTerms,researchFullOrders,...native}=plus?.projection??{};
 if(!plus||!Object.keys(native).every(k=>same(p[k],native[k])))return {valid,reason:'legacy_plus_parity_failed'};
 valid['G＋']=plus;
 return {valid,reason:'legacy_pair_matched'};
}
// Diagnostic counts only. Conditions can overlap; never relax eligibility.
function evidenceFlags(entry){
 const {row:r,before:b,snapshot:s,legacyPair:p}=entry;
 const e=p?.evidence,eb=e?.before,rec=e?.recent,rs=r?.morningRecent;
 const mt=Date.parse(r?.capturedAt),end=Date.parse(r?.deadlineAt),saved=Date.parse(p?.snapshots?.[0]?.savedAt),bt=Date.parse(eb?.capturedAt),rt=Date.parse(rec?.capturedAt);
 const jst8=t=>Number.isFinite(Date.parse(t))&&new Date(Date.parse(t)+32400000).getUTCHours()===8;
 return {
  traceDateEligible:r?.date>='20261212',recentPresent:!!rs,recentVerified:rs?.status==='verified',recentSixRows:Array.isArray(rs?.rows)&&rs.rows.length===6,recentMorning8:jst8(rs?.capturedAt),rowMorning8:jst8(r?.capturedAt),morningTraceSaved:!!r?.morningG2Trace,beforeTraceSaved:!!s?.tracePrediction,integratedTraceSaved:!!s?.integratedTracePrediction,beforeSnapshotSameCapture:!!b&&!!s&&b.capturedAt===s.beforeCapturedAt,
  legacyPairPresent:!!p,legacyEvidencePresent:!!e,legacyBeforePresent:!!eb,legacyRecentPresent:!!rec,legacyRecentSixRows:Array.isArray(rec?.rows)&&rec.rows.length===6,legacyBeforeCaptureMatch:!!b&&!!eb&&b.capturedAt===eb.capturedAt,legacyBeforeDeadlineMatch:!!eb&&eb.deadlineAt===r?.deadlineAt,legacyBeforeTiming:[mt,end,saved,bt].every(Number.isFinite)&&mt<=bt&&bt<=saved&&end-bt<=900000,legacyRecentTiming:[rt,saved,end].every(Number.isFinite)&&rt<=saved&&end-rt<=86400000,legacyRecentDeadlineMatch:!!rec&&rec.deadlineAt===r?.deadlineAt,legacyExhibitionMatch:!!b&&!!eb&&same(b.exhibition,eb.exhibition),legacyStartMatch:!!b&&!!eb&&same(b.start,eb.start),legacyWeatherMatch:!!b&&!!eb&&same(b.weather,eb.weather),legacyPlusSaved:!!p?.snapshots?.[1]?.researchGPlus,legacyOfficialPlusSaved:!!p?.snapshots?.[1]?.researchGOfficial
 };
}
function countEvidence(bucket,flags){bucket.n=(bucket.n||0)+1;for(const [k,v] of Object.entries(flags))bucket[k]=(bucket[k]||0)+Number(v);}
// Official-only saved variant: distinct from the original TRACE-dependent G+.
 // Use its own archived predeadline evidence; do not pretend this equals G2's
 // separately captured evidence. Full exhibition, ST and course are required.
function officialArchive(m,row,pair,legacy){
 if(!legacy.valid?.G)return {reason:'official_base_not_matched'};
 const p=pair.snapshots[1]?.researchGOfficial,b=pair.evidence?.before;
 const mt=Date.parse(row.capturedAt),bt=Date.parse(b?.capturedAt),end=Date.parse(row.deadlineAt),saved=Date.parse(pair.snapshots[0].savedAt);
 if(!p||p.comparisonVersion!=='official_only_gplus_v1'||p.externalRecentUsed!==false||p.recentCount!==0)return {reason:'official_saved_missing'};
 if(!b||b.deadlineAt!==row.deadlineAt||![mt,bt,end,saved].every(Number.isFinite)||!(mt<=bt&&bt<=saved&&saved<end&&end-bt<=900000))return {reason:'official_before_timing'};
 if(p.manual!==false||p.exhibitionComplete!==true||p.stComplete!==true||p.course!==true)return {reason:'official_incomplete'};
 const q=extractLegacyResearch(m,row,{before:b,recent:null})['G＋'];
 const {researchTerms,researchFullOrders,...native}=q?.projection??{};
 if(!q||!Object.keys(native).every(k=>same(native[k],p[k])))return {reason:'official_parity_failed'};
 return {reason:'official_matched',model:q};
}
function rankResearch(models,norm,mix,normalized){
 // Alias only inside this additional cohort. Never substitute for original G+.
 if(!mix.includes(OFFICIAL))return normalized?normalizedRank(models,norm,mix):rankMixNine(models,mix);
 const names=mix.map(k=>k===OFFICIAL?'G＋':k),v={...models,'G＋':models[OFFICIAL]},n={...norm,'G＋':norm[OFFICIAL]};
 return normalized?normalizedRank(v,n,names):rankMixNine(v,names);
}
// Separate missing-input policy research. Never admit these records to the complete-data cohort.
function omissionReplay(m,row,before,snapshot,morning,asOf,actual,pay,coverage,policy,part){
 const b=coverage.byPolicy[policy]??={n:0,methods:{}};b.n++;
 const calls=[()=>m.axisG2Projection(row,row.date,null,null,true),()=>m.axisG2Projection(row,row.date,before,null,true),()=>m.axisG2Projection(row,row.date,before,null,true,true),()=>m.axisG2Projection(row,row.date,before,null,true,false,true)];
 const saved=[row.morningG2,null,null,null];
 if(before&&snapshot&&before.capturedAt===snapshot.beforeCapturedAt){
  const args=[snapshot,row,row.date,morning,asOf];
  saved[1]=m.axisG2FrozenBefore(...args);saved[2]=m.axisG2FrozenBefore(...args,true);saved[3]=m.axisG2FrozenBefore(...args,false,true);
 }
 const models={};
 for(let i=0;i<4;i++){
  const p=saved[i],q=i===0||before?calls[i]():null,name=METHODS[i];
  const stats=b.methods[name]??={matched:0,savedMissing:0,reconstructedMissing:0,mismatch:0};
  if(!p){stats.savedMissing++;continue;}if(!q){stats.reconstructedMissing++;continue;}
  const fields=['method','capturedAt','beforeCapturedAt','order','main','upset','evaluationOrder','predictedOrder','motorPolicy','motorOmittedBoats','stPolicy','stOmittedBoats'];
  if(!(q.motorPolicy||q.stPolicy)||!fields.every(k=>same(p[k],q[k]))){stats.mismatch++;continue;}
  const z=q.researchPositionScores;
  assert.ok(Array.isArray(z)&&z.length===6&&new Set(z.map(x=>x.boat)).size===6&&z.every(x=>boats.includes(x.boat)&&x.z.length===3&&x.z.every(Number.isFinite)));
  models[name]={map:Object.fromEntries(z.map(x=>[x.boat,x.z])),projection:q};
  assert.deepEqual(rankMixNine(models,[name,name,name]),q.scenarioOrders);
  stats.matched++;
 }
 if(METHODS.slice(0,4).every(k=>models[k])){
  const base=score(rankMixNine(models,Array(3).fill(METHODS[0])),actual);
  const cohort=coverage.commonFour[part][policy]??=Object.fromEntries(METHODS.slice(0,4).map(k=>[k,empty()]));
  for(const name of METHODS.slice(0,4)){const t=cohort[name];add(t,score(rankMixNine(models,Array(3).fill(name)),actual),base,pay);assertOrderTotals(t);}
  // All 64 ordered mixtures, in this isolated omitted-input population only.
  // Store aggregate counts, never race identities or scores.
  const names=METHODS.slice(0,4),mixes=mixList(names),norm=Object.fromEntries(names.map(k=>[k,normalizeModel(models[k])]));
  for(const name of names){
   const rank=rankMixNine(models,Array(3).fill(name));
   for(const stratum of ['all',policy,...(pay===null?[]:[pay>=3000?'payout_ge3000':'payout_lt3000'])])addConditional(coverage.conditionalAudit,'omitted_four',part,stratum,name,rank,actual);
  }
  for(const mode of ['raw','pooled_sd']){
   const bucket=coverage.mixAudit[mode][part];
   for(const stratum of ['all',policy]){
    const table=bucket[stratum]??=Object.fromEntries(mixes.map(x=>[key(x),empty()]));
    for(const mix of mixes){
     const ranked=mode==='raw'?rankMixNine(models,mix):normalizedRank(models,norm,mix);
     const t=table[key(mix)];add(t,score(ranked,actual),base,pay);
    }
   }
  }
 }
}
function traceStatus(row){
 const s=row?.morningRecent?.status;
 return ['verified','source_not_authorized','skipped_time_budget','outside_window_or_unverified','unverified','unavailable','oversize'].includes(s)||typeof s==='string'&&/^http_[1-5][0-9]{2}$/.test(s)?s:row?.morningRecent?'other':'missing';
}
function prepare(m,entry,asOf){
 const {row,before,snapshot,result,exclusion}=entry;
 if(!row||!dateOK(row.date)||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12)return {reason:'identity'};
 if(exclusion!==null)return {reason:exclusion===undefined?'exclusion_unknown':'excluded'};
 if(!result||id(result)!==id(row)||result.refundStatus!=='none'||result.verified!==true)return {reason:'result_unverified'};
 if(!Number.isFinite(Date.parse(row.deadlineAt))||Date.parse(row.deadlineAt)>asOf)return {reason:'not_closed'};
 const rid=row.venue+':'+row.race,archive={date:row.date,records:{[rid]:result},exclusions:{}};
 const morning=m.axisG2MorningRows([row],row.date,archive,asOf)[0];
 if(!morning?.hit||!morning.actual)return {reason:'morning_or_result_invalid'};
 const models=extract(m,row,before??null);
 const valid={};
 if(parity(row.morningG2,models[METHODS[0]]?.projection))valid[METHODS[0]]=models[METHODS[0]];
 if(morning.traceComparison&&parity(row.morningG2Trace,models[METHODS[4]]?.projection))valid[METHODS[4]]=models[METHODS[4]];
 if(before&&snapshot&&before.capturedAt===snapshot.beforeCapturedAt){
  const d=row.date,args=[snapshot,row,d,morning,asOf];
  const t=snapshot.tracePrediction;
  const saved=[m.axisG2FrozenBefore(...args),m.axisG2FrozenBefore(...args,true),m.axisG2FrozenBefore(...args,false,true),t&&m.axisG2TracePredictionValid(t,row,d,before)?m.axisG2FrozenBefore({...snapshot,prediction:t},row,d,morning,asOf,false,false,true):null,m.axisG2FrozenIntegratedTrace(...args)];
  for(const [i,q] of saved.entries()){const name=METHODS[[1,2,3,5,6][i]];if(parity(q,models[name]?.projection))valid[name]=models[name];}
 }
 if(!valid[METHODS[0]]){
  const p=models[METHODS[0]]?.projection,probe=p??m.axisG2Projection(row,row.date,null,null,true);
  const reasons=parityReasons(row.morningG2,p);
  if(!p)reasons.push(!probe?'projection_null':probe.motorPolicy&&probe.stPolicy?'projection_both_omitted':probe.motorPolicy?'projection_motor_omitted':probe.stPolicy?'projection_st_omitted':'projection_other');
  return {reason:'baseline_parity_failed',parityReasons:reasons};
 }
 const legacy=legacyArchive(m,row,before,entry.legacyPair,asOf);
 Object.assign(valid,legacy.valid??{});
 const official=officialArchive(m,row,entry.legacyPair,legacy);if(official.model)valid[OFFICIAL]=official.model;
 return {valid,legacyReason:legacy.reason,officialReason:official.reason,actual:result.finishOrder.slice(0,3),pay:Number.isSafeInteger(morning.payout)&&morning.payout>0?morning.payout:null};
}
export async function evaluate(bundle,source){
 assert.equal(bundle.schema,'axis6_position_research_v1');assert.ok(dateOK(bundle.cut)&&dateOK(bundle.start)&&dateOK(bundle.end)&&bundle.start<bundle.cut&&bundle.cut<=bundle.end);
 assert.equal(bundle.workerSha256,crypto.createHash('sha256').update(source).digest('hex'),'source version mismatch');
 const asOf=Date.parse(bundle.asOf);assert.ok(Number.isFinite(asOf)&&asOf<=Date.now());
 assert.ok(Array.isArray(bundle.records)&&bundle.records.length<=30000);
 const m=await loadResearchWorker(source+'\nexport {axisG2MorningRows,axisG2FrozenBefore,axisG2TracePredictionValid,axisG2FrozenIntegratedTrace,validSavedMorningRecord};\n');
 const used=new Set(),coverage={input:bundle.records.length,accepted:0,byReason:{},legacyByReason:{},evidence:{all:{},accepted:{},byDate:{},legacyMismatch:{}},officialByReason:{},traceStatus:{},baselineParityFields:{all:{},byDate:{}},morningInvalidFields:{all:{},byDate:{}},savedOnlyExcluded:{all:empty(),byDate:{},byPolicy:{}},conditionalAudit:{},omissionReplay:{byPolicy:{},conditionalAudit:{},commonFour:{train:{},test:{}},mixAudit:{raw:{train:{},test:{}},pooled_sd:{train:{},test:{}}}},methods:Object.fromEntries(researchMethods.map(k=>[k,0]))};
 const normalizedFamilies=families.filter(f=>['five_available','six_official_separate','eight_without_joint_trace','nine'].includes(f.name)).map(f=>({...f,name:f.name+'_pooled_sd',normalized:true}));
 const groups=[...families,...normalizedFamilies].map(f=>{const names=f.indices.map(i=>researchMethods[i]);const mixes=mixList(names);return {...f,names,mixes,records:[],position:{train:Object.fromEntries(names.map(k=>[k,positionBucket()])),test:Object.fromEntries(names.map(k=>[k,positionBucket()]))},train:Object.fromEntries(mixes.map(x=>[key(x),empty()])),test:Object.fromEntries(mixes.map(x=>[key(x),empty()]))};});
 for(const entry of bundle.records){
  const row=entry?.row;assert.ok(row&&dateOK(row.date)&&row.date>=bundle.start&&row.date<=bundle.end,'outside fixed date range');assert.ok(!used.has(id(row)),'duplicate race');used.add(id(row));
  const status=traceStatus(row),day=coverage.traceStatus[row.date]??={};day[status]=(day[status]||0)+1;
  const flags=evidenceFlags(entry);countEvidence(coverage.evidence.all,flags);countEvidence(coverage.evidence.byDate[row.date]??={},flags);
  const q=prepare(m,entry,asOf);if(q.reason){
   if(q.reason==='morning_or_result_invalid'){
    const p=row.morningG2,perm=(x,n)=>Array.isArray(x)&&x.length===n&&new Set(x).size===n&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
    const fields=[];
    if(row.collectionPhase!=='morning_08')fields.push('collection_phase');
    if(!m.validSavedMorningRecord(row,row.date))fields.push('base_record_invalid');
    if(!p)fields.push('missing_prediction');
    else {
     if(p.method!=='axis_g2_morning_m5_projection_v1')fields.push('method');
     if(p.capturedAt!==row.capturedAt)fields.push('capture');
     if(!perm(p.order,3)||!perm(p.predictedOrder,6)||!perm(p.evaluationOrder,6))fields.push('order');
     if(p.extensionVersion!=='g2_order_20_v1')fields.push('version');
     if(!Array.isArray(p.main)||!Array.isArray(p.upset)||p.main.length!==10||p.upset.length!==10||![...p.main,...p.upset].every(x=>perm(x,3))||new Set([...p.main,...p.upset].map(key)).size!==20)fields.push('tickets');
    }
    if(!perm(entry.result?.finishOrder,6))fields.push('result_order');
    for(const bucket of [coverage.morningInvalidFields.all,coverage.morningInvalidFields.byDate[row.date]??={}]){
     bucket.n=(bucket.n||0)+1;for(const k of fields.length?fields:['other_validator'])bucket[k]=(bucket[k]||0)+1;
    }
   }
   // Original archived predictions only, segregated from every model-replay group.
   if(q.reason==='baseline_parity_failed'){
    const rid=row.venue+':'+row.race;
    const frozen=m.axisG2MorningRows([row],row.date,{date:row.date,records:{[rid]:entry.result},exclusions:{}},asOf)[0];
    if(frozen?.hit&&frozen.actual&&frozen.main?.length===10&&frozen.upset?.length===10){
     const actual=entry.result.finishOrder.slice(0,3),h=[+frozen.hit.main,+frozen.hit.upset,+(frozen.hit.main||frozen.hit.upset),+(key(frozen.order)===key(actual)),...actual.map((v,j)=>+(frozen.order[j]===v)),...actual.map((v,j)=>+frozen.main.some(o=>o[j]===v)),...orderDiagnostics(frozen.order,actual)];
     const pay=Number.isSafeInteger(frozen.payout)&&frozen.payout>0?frozen.payout:null;
     const p=row.morningG2,policy=p.motorPolicy&&p.stPolicy?'both_flags':p.motorPolicy?'motor_flag':p.stPolicy?'st_flag':'no_flags';
     const t=coverage.savedOnlyExcluded;
     omissionReplay(m,row,entry.before,entry.snapshot,frozen,asOf,actual,pay,coverage.omissionReplay,policy,row.date<bundle.cut?'train':'test');
     for(const bucket of [t.all,t.byDate[row.date]??=empty(),t.byPolicy[policy]??=empty()]){add(bucket,h,h,pay);assertOrderTotals(bucket);}
    }
   }
   coverage.byReason[q.reason]=(coverage.byReason[q.reason]||0)+1;
   if(q.reason==='baseline_parity_failed'){
    const fields=q.parityReasons?.length?q.parityReasons:['unknown'];
    for(const bucket of [coverage.baselineParityFields.all,coverage.baselineParityFields.byDate[row.date]??={}]){
     bucket.n=(bucket.n||0)+1;for(const k of fields)bucket[k]=(bucket[k]||0)+1;
    }
   }
   continue;
  }
  countEvidence(coverage.evidence.accepted,flags);if(q.legacyReason==='legacy_plus_evidence_mismatch')countEvidence(coverage.evidence.legacyMismatch,flags);
  coverage.officialByReason[q.officialReason]=(coverage.officialByReason[q.officialReason]||0)+1;
  coverage.accepted++;coverage.legacyByReason[q.legacyReason]=(coverage.legacyByReason[q.legacyReason]||0)+1;for(const name of Object.keys(q.valid))coverage.methods[name]++;
  const norm=Object.fromEntries(Object.entries(q.valid).map(([k,v])=>[k,normalizeModel(v)]));
  for(const g of groups)if(g.names.every(n=>q.valid[n])){
   const part=row.date<bundle.cut?'train':'test';const b=score(rankMixNine(q.valid,Array(3).fill(METHODS[0])),q.actual);
   for(const name of g.names)addPosition(g.position[part][name],q.valid[name],norm[name].scale,q.actual);
   if(['G2_four','five_available','six_official_separate','nine'].includes(g.name)){
    for(const name of g.names){
     const rank=rankResearch(q.valid,norm,Array(3).fill(name),false);
     for(const stratum of ['all',...(q.pay===null?[]:[q.pay>=3000?'payout_ge3000':'payout_lt3000'])])addConditional(coverage.conditionalAudit,g.name,part,stratum,name,rank,q.actual);
    }
   }
   const rows={};for(const mix of g.mixes){const k=key(mix),rank=rankResearch(q.valid,norm,mix,g.normalized),s=score(rank,q.actual);add(g[part][k],s,b,q.pay);rows[k]=s;}
   if(part==='test')g.records.push({venue:row.venue,pay:q.pay,b,rows});
  }
 }
 const report=groups.map(g=>{
  const baseline=key(Array(3).fill(METHODS[0])),n=g.train[baseline].n;
  // Fix national baseline for small samples, and prefer it on a tie.
  const chosen=n<40?baseline:g.mixes.map(key).reduce((best,k)=>g.train[k].hits.main10>g.train[best].hits.main10?k:best,baseline);
  const byVenue={},high={base:empty(),selected:empty()},low={base:empty(),selected:empty()};
  for(const r of g.records){const q=byVenue[r.venue]??={base:empty(),selected:empty()};add(q.base,r.b,r.b,r.pay);add(q.selected,r.rows[chosen],r.b,r.pay);
   if(r.pay!==null){const t=r.pay>=3000?high:low;add(t.base,r.b,r.b,r.pay);add(t.selected,r.rows[chosen],r.b,r.pay);}}
  for(const part of ['train','test'])for(const t of Object.values(g[part])){
   assert.equal(t.hits.main10-g[part][baseline].hits.main10,t.gain-t.loss);assertOrderTotals(t);
  }
  for(const cohort of [high,low,...Object.values(byVenue)])for(const t of Object.values(cohort))assertOrderTotals(t);
  const selectedPositionFromEarlier=[0,1,2].map(j=>n<40?METHODS[0]:g.names.reduce((best,k)=>g.position.train[k].first[j]>g.position.train[best].first[j]?k:best,METHODS[0]));
  return {name:g.name,names:g.names,mixes:g.mixes.length,scaleMode:g.normalized?'pooled_within_position_sd':'raw',selectedFromEarlier:chosen,selectedPositionFromEarlier,position:g.position,train:g.train,test:g.test,byVenue,high,low};
 });
 // Selection is made on the earlier period only; all available native methods
 // are compared on the same later cohort. No promotion from these small strata.
 const mixAudit=coverage.omissionReplay.mixAudit;
 const names=METHODS.slice(0,4),mixes=mixList(names),baseKey=key(Array(3).fill(names[0]));
 for(const mode of ['raw','pooled_sd']){
  const reportByStratum={};
  for(const stratum of new Set([...Object.keys(mixAudit[mode].train),...Object.keys(mixAudit[mode].test)])){
   const train=mixAudit[mode].train[stratum]??Object.fromEntries(mixes.map(x=>[key(x),empty()]));
   const test=mixAudit[mode].test[stratum]??Object.fromEntries(mixes.map(x=>[key(x),empty()]));
   for(const table of [train,test]){
    assert.equal(Object.keys(table).length,64);
    for(const t of Object.values(table)){assertOrderTotals(t);assert.equal(t.n,table[baseKey].n);assert.equal(t.hits.main10-table[baseKey].hits.main10,t.gain-t.loss);}
   }
   const selected=mixes.map(key).reduce((best,k)=>train[k].hits.main10>train[best].hits.main10?k:best,baseKey);
   const n=train[baseKey].n;
   reportByStratum[stratum]={combinations:64,trainN:n,testN:test[baseKey].n,belowSelectionMinimum:n<40,exploratoryEarlierBest:selected,earlier:{baseline:train[baseKey],selected:train[selected]},later:{baseline:test[baseKey],selected:test[selected]},promotionAllowed:false};
  }
  // Keep the detailed 64-combination aggregate tables in the local report,
  // but the CI logger emits only the bounded summaries.
  mixAudit[mode].summary=reportByStratum;
 }
 return {scope:'retrospective_score_reconstruction_with_saved_ticket_parity',coverage,cut:bundle.cut,report,promotionAllowed:false,limits:'No historical raw score persistence: matching saved tickets and timestamps is necessary, not proof of original numerical score identity. Source approval/provenance must be independently checked. Reused dates are not fresh validation. Legacy G/G+ require a matching predeadline archive pair with common evidence; separate official-only G+ uses its own archived predeadline evidence, not necessarily the same capture as G2, and is never counted as the original G+; original upset4 parity checked separately, research upset10 uses the first-ranked order leader for all methods. Raw and pooled-SD sensitivity experiments are separate; normalization is not probability calibration. Independent position rank diagnostics omit pair interactions and distinct-boat constraints. Position and mix selection use earlier dates only. No forecast advice.'};
}
async function selfTest(){
 const perm=allOrders.slice();
 assert.deepEqual(conditionalRanks(perm,[1,2,3]),{full:1,firstRank:1,secondRank:1,thirdRank:1});
 const last=conditionalRanks(perm,[6,5,4]);assert.deepEqual(last,{full:120,firstRank:20,secondRank:5,thirdRank:4});
 const diagnosticReport={};addConditional(diagnosticReport,'fixture','test','all','G2',perm,[6,5,4]);assert.equal(diagnosticReport.fixture.test.all.G2.thirdRank[3],1);

 assert.deepEqual(parityReasons(null,{}),['saved_missing']);
 assert.deepEqual(parityReasons({},null),['reconstructed_missing']);
 assert.deepEqual(parityReasons({motorPolicy:true,order:[1,2,3]},{order:[1,3,2]}),['motorPolicy','order']);
 assert.deepEqual(parityReasons({order:[1,2,3]},{order:[1,2,3]}),[]);
 const source=fs.readFileSync('worker.js','utf8'),sha=crypto.createHash('sha256').update(source).digest('hex');
 const b={schema:'axis6_position_research_v1',workerSha256:sha,start:'20261212',cut:'20261213',end:'20261214',asOf:'2026-12-14T00:00:00Z',records:[]};
 const q=await evaluate(b,source);assert.equal(q.report.length,13);assert.ok(q.report.every(x=>x.test[key(Array(3).fill(METHODS[0]))].n===0));assert.deepEqual(q.report.map(x=>x.mixes),[8,64,216,343,125,216,27,512,729,125,216,512,729]);
 await assert.rejects(()=>evaluate({...b,workerSha256:'bad'},source));
 const a=[1,2,3,4,5,6],r=a.flatMap(x=>a.filter(y=>y!==x).flatMap(y=>a.filter(z=>z!==x&&z!==y).map(z=>[x,y,z])));
 assert.deepEqual(score(r,[1,2,3]).slice(0,7),[1,0,1,1,1,1,1]);assert.equal(score(r,[2,1,3])[1],1);
 // Exhaustive synthetic classification: 120 valid triples, six permutations
 // of the selected set; overlap distribution is 6,54,54,6 for 0..3.
 const diagnostic=empty();for(const actual of r){const v=score(r,actual);add(diagnostic,v,v,null);}
 assertOrderTotals(diagnostic);assert.equal(diagnostic.hits.top3SetMatch,6);assert.equal(diagnostic.hits.top3SetWrongOrder,5);
 assert.deepEqual([0,1,2,3].map(k=>diagnostic.hits['top3Overlap'+k]),[6,54,54,6]);
 for(const k of orderPatterns)assert.equal(diagnostic.hits['orderPattern'+k],1);
 assert.throws(()=>orderDiagnostics([1,1,3],[1,2,3]));
 const e={row:{date:'20261212',venue:1,race:1},exclusion:{reason:'refund'}};const x=await evaluate({...b,records:[e]},source);assert.equal(x.coverage.byReason.excluded,1);
 await assert.rejects(()=>evaluate({...b,records:[e,e]},source));
 // Test the non-empty successful path, using synthetic records only.
 const date='20261215',capturedAt='2026-12-14T23:30:00Z',deadlineAt='2026-12-15T01:00:00Z',beforeAt='2026-12-15T00:50:00Z',savedAt='2026-12-15T00:51:00Z',asOf='2026-12-15T02:00:00Z';
 const row={date,venue:11,race:1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt,deadlineAt,rankedScores:a.map(boat=>({boat,score:62-boat*6})),predictedOrder:a,raceCard:{statsByBoat:a.map(boat=>({boat,nationwide:{winRate:7.8-boat*.6,secondPlaceRate:40,thirdPlaceRate:60},local:{winRate:7.6-boat*.5},motor:{secondPlaceRate:29+boat*4},averageST:.12+boat*.01})),racers:a.map(boat=>({boat,name:'試験選手'+boat}))},morningRecent:{version:1,status:'verified',capturedAt:'2026-12-14T23:29:00Z',rows:a.map(boat=>({boat,name:'試験選手'+boat,runs:50,counts:[boat*2,10,8,8,8,16-boat*2]}))}};
 const before={date,venue:11,race:1,capturedAt:beforeAt,deadlineAt,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:a.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:a.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 const originalNow=Date.now;Date.now=()=>Date.parse(asOf);
 try{
  const worker=await loadResearchWorker(source);
  const models=extract(worker,row,before);assert.equal(Object.keys(models).length,7);
  const saved=i=>{const {researchPositionScores,scenarioOrders,referenceRecalculation,...p}=models[METHODS[i]].projection;return p;};
  row.morningG2=saved(0);row.morningG2Trace=saved(4);
  const snapshot={version:1,date,venue:11,race:1,deadlineAt,morningCapturedAt:capturedAt,beforeCapturedAt:beforeAt,savedAt,prediction:saved(1),weatherTrialPrediction:saved(2),integratedTrialPrediction:saved(3),tracePrediction:saved(5),integratedTracePrediction:saved(6)};
  const actual=row.morningG2.order;
  const result={date,venue:11,race:1,verified:true,refundStatus:'none',finishOrder:[...actual,...a.filter(b=>!actual.includes(b))],payouts:[{combination:key(actual),yen:3500}]};
  const good={row,before,snapshot,result,exclusion:null};
  const bundle={...b,start:'20261214',cut:date,end:date,asOf,records:[good]};
  const positive=await evaluate(bundle,source);assert.equal(positive.coverage.accepted,1);assert.ok(METHODS.every(k=>positive.coverage.methods[k]===1));assert.equal(positive.coverage.methods.G,0);assert.equal(positive.coverage.legacyByReason.legacy_pair_missing,1);
  const base=key(Array(3).fill(METHODS[0]));for(const g of positive.report.slice(0,4)){assert.equal(g.test[base].n,1);assert.equal(g.test[base].hits.main10,1);assert.equal(g.test[base].hits.top3SetMatch,1);assert.equal(g.test[base].hits.orderPattern123,1);assert.equal(g.test[base].mainYen,3500);assert.equal(g.high.selected.n,1);}
  // Synthetic archived pair using the exact saved native projections.
  const evidence={before,recent:{...row.morningRecent,deadlineAt}};
  const legacy=extractLegacyResearch(worker,row,evidence);
  const native=name=>{const {researchTerms,researchFullOrders,...p}=legacy[name].projection;return p;};
  const common={date,venue:11,race:1,deadlineAt,morningCapturedAt:capturedAt,savedAt,manualRevision:null};
  const legacyPair={date,venue:11,race:1,manual:null,evidence,snapshots:[{...common,mode:0,researchG:native('G')},{...common,mode:1,researchGPlus:native('G＋')}]};
  const allGood={...good,legacyPair};
  const full=await evaluate({...bundle,records:[allGood]},source);
  const combined={...models,...legacy},norm=Object.fromEntries(Object.entries(combined).map(([k,v])=>[k,normalizeModel(v)]));
  for(const name of NINE_METHODS)assert.deepEqual(normalizedRank(combined,norm,[name,name,name]),rankMixNine(combined,[name,name,name]));
  // Positive affine changes to a single model's additive scores leave its
  // standardized scores unchanged, apart from floating point rounding.
  const raw=combined.G.map,scaled={map:Object.fromEntries(boats.map(b=>[b,raw[b].map((x,j)=>7*x+10*(j+1))]))};
  const check=normalizeModel(scaled);
  for(const b of boats)for(let j=0;j<3;j++)assert.ok(Math.abs(check.map[b][j]-norm.G.map[b][j])<1e-12);
  const nr=normalizedRank(combined,norm,['G','G2','G＋']);
  assert.equal(nr.length,120);assert.equal(new Set(nr.map(key)).size,120);
  const rawNine=full.report.find(g=>g.name==='nine'),scaledNine=full.report.find(g=>g.name==='nine_pooled_sd');
  assert.deepEqual(rawNine.position,scaledNine.position);
  for(const name of NINE_METHODS){assert.equal(rawNine.position.test[name].n,1);assert.deepEqual(rawNine.test[key([name,name,name])],scaledNine.test[key([name,name,name])]);}
  assert.deepEqual(scaledNine.selectedPositionFromEarlier,['G2','G2','G2']);
  assert.equal(full.coverage.legacyByReason.legacy_pair_matched,1);
  assert.ok(NINE_METHODS.every(k=>full.coverage.methods[k]===1));assert.equal(full.coverage.methods[OFFICIAL],0);
  const withOfficial=structuredClone(allGood),officialModel=extractLegacyResearch(worker,row,{before,recent:null})['G＋'];
  const {researchTerms:ot,researchFullOrders:of,...op}=officialModel.projection;
  withOfficial.legacyPair.snapshots[1].researchGOfficial={...op,comparisonVersion:'official_only_gplus_v1',externalRecentUsed:false};
  const officialResult=await evaluate({...bundle,records:[withOfficial]},source);assert.equal(officialResult.coverage.methods[OFFICIAL],1);assert.equal(officialResult.coverage.officialByReason.official_matched,1);assert.equal(officialResult.report.find(g=>g.name==='six_official_separate').test[base].n,1);
  assert.equal(full.coverage.evidence.accepted.morningTraceSaved,1);assert.equal(full.coverage.evidence.accepted.legacyRecentSixRows,1);
  assert.equal(full.report.find(g=>g.name==='five_available').test[base].n,1);assert.equal(full.report.find(g=>g.name==='five_available').mixes,125);
  assert.equal(full.report.at(-1).test[base].n,1);assert.equal(full.report.at(-1).mixes,729);
  const badPair=structuredClone(allGood);badPair.legacyPair.snapshots.forEach(p=>p.savedAt=deadlineAt);
  const bad=await evaluate({...bundle,records:[badPair]},source);assert.equal(bad.coverage.legacyByReason.legacy_pair_timing,1);assert.equal(bad.report.at(-1).test[base].n,0);
  const wrongPlus=structuredClone(allGood);[wrongPlus.legacyPair.snapshots[1].researchGPlus.main[1],wrongPlus.legacyPair.snapshots[1].researchGPlus.main[2]]=[wrongPlus.legacyPair.snapshots[1].researchGPlus.main[2],wrongPlus.legacyPair.snapshots[1].researchGPlus.main[1]];
  const rejected=await evaluate({...bundle,records:[wrongPlus]},source);assert.equal(rejected.coverage.legacyByReason.legacy_plus_parity_failed,1);assert.equal(rejected.coverage.methods.G,1);assert.equal(rejected.coverage.methods['G＋'],0);
  const wrong=structuredClone(good);[wrong.row.morningG2.main[1],wrong.row.morningG2.main[2]]=[wrong.row.morningG2.main[2],wrong.row.morningG2.main[1]];
  const mismatch=await evaluate({...bundle,records:[wrong]},source);assert.equal(mismatch.coverage.byReason.baseline_parity_failed,1);assert.equal(mismatch.coverage.savedOnlyExcluded.all.n,1);assert.equal(mismatch.coverage.savedOnlyExcluded.all.hits.main10,1);assert.equal(mismatch.coverage.accepted,0);
  const missingMotor=structuredClone(good);missingMotor.row.raceCard.statsByBoat[0].motor.secondPlaceRate=0;
  const mp=worker.axisG2Projection(missingMotor.row,date,null,null,true);
  assert.ok(mp?.motorPolicy);
  const {researchPositionScores:mr,scenarioOrders:ms,...mpSaved}=mp;missingMotor.row.morningG2=mpSaved;
  const mm=await evaluate({...bundle,records:[missingMotor]},source);
  assert.equal(mm.coverage.accepted,0);assert.equal(mm.coverage.savedOnlyExcluded.all.n,1);
  assert.equal(mm.coverage.omissionReplay.byPolicy.motor_flag.methods.G2.matched,1);
  const fourOmitted=structuredClone(missingMotor);
  for(const [i,k] of ['prediction','weatherTrialPrediction','integratedTrialPrediction'].entries()){
   const q=worker.axisG2Projection(fourOmitted.row,date,fourOmitted.before,null,true,i===1,i===2);
   assert.ok(q?.motorPolicy);
   const {researchPositionScores:z,scenarioOrders:orders,referenceRecalculation:rr,...saved}=q;
   fourOmitted.snapshot[k]=saved;
  }
  const om=await evaluate({...bundle,records:[fourOmitted]},source);
  for(const mode of ['raw','pooled_sd']){
   const a=om.coverage.omissionReplay.mixAudit[mode];
   assert.equal(Object.keys(a.test.all).length,64);
   assert.equal(a.summary.all.testN,1);assert.equal(a.summary.all.trainN,0);
   assert.equal(a.summary.all.belowSelectionMinimum,true);
   assert.equal(a.summary.all.exploratoryEarlierBest,'G2-G2-G2');
  }
  const late=structuredClone(good);late.snapshot.savedAt=deadlineAt;
  const lateResult=await evaluate({...bundle,records:[late]},source);assert.equal(lateResult.coverage.methods[METHODS[1]],0);assert.ok(lateResult.report.every(g=>g.test[base].n===0));
  const unknown=structuredClone(good);unknown.result.refundStatus='unknown';
  const unknownResult=await evaluate({...bundle,records:[unknown]},source);assert.equal(unknownResult.coverage.byReason.result_unverified,1);
 }finally{Date.now=originalNow;}
 console.log('AXIS_G2_POSITION_REPLAY_FIXTURE passed (synthetic positive, parity mismatch, late save, unknown refund; no actual race evidence)');
}
if(process.argv[2]==='--self-test')await selfTest();
else if(process.argv[2]&&process.argv[3]){const out=await evaluate(JSON.parse(fs.readFileSync(process.argv[2],'utf8')),fs.readFileSync('worker.js','utf8'));fs.writeFileSync(process.argv[3],JSON.stringify(out,null,2),{flag:'wx'});}
else throw Error('Use --self-test or approved local bundle.json output.json');
