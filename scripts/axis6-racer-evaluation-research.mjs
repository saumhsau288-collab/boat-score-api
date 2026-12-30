// Research only; never import into worker.js without chronological validation.
// Inputs: official period counts and nonoverlapping verified historical snapshot.
import fs from 'node:fs';
export function build(official, recent, asOf = '20261230') {
 const assert = (x,m) => {if(!x) throw new Error(m)};
 const rate=(x,n)=>n?x/n:null, round=x=>x===null?null:Math.round(x*1e6)/1e6;
 const count=x=>Number.isInteger(x)&&x>=0;
 assert(/^\d{8}$/.test(asOf)&&official.schema===1&&recent.schema==='axis6_racer_profile_snapshot_v2','schema/date');
 // Official file availability verified by repository workflow by 2026-12-22.
 assert(asOf>'20261222'&&official.periodEnd.replaceAll('-','')<recent.observedStart&&recent.observedEnd<asOf,'availability or overlapping periods');
 const map=new Map(), officialIds=Object.keys(official.racers);
 assert(officialIds.length===official.racerCount,'official count');
 const blank=()=>({n:0,first:0,second:0,third:0});
 const base=Array.from({length:6},blank), rb=Array.from({length:6},blank);
 const add=(dst,n,a,b,c)=>{assert([n,a,b,c].every(count)&&a+b+c<=n,'bad counts');dst.n+=n;dst.first+=a;dst.second+=b;dst.third+=c;};
 for(const [id,cs] of Object.entries(official.racers)){
   assert(/^\d{4}$/.test(id)&&cs.length===6&&new Set(cs.map(c=>c.course)).size===6,'official id/course');
   const p={racerId:id,official:{},recent:null};map.set(id,p);
   for(const c of cs){
     assert(c.course>=1&&c.course<=6&&c.finishCounts.length===6&&c.finishCounts.every(count)&&c.finishCounts.reduce((a,b)=>a+b,0)===c.normalFinishes,'official finishes');
     if(c.status!=='available'||c.normalFinishes===0)continue;
     assert(c.normalFinishes<=c.entries,'official entries');
     const [a,b,d]=c.finishCounts; p.official[c.course]={n:c.normalFinishes,first:a,second:b,third:d};
     add(base[c.course-1],c.normalFinishes,a,b,d);
   }
 }
 const field=(keys,row)=>Object.fromEntries(keys.map((k,i)=>[k,row[i]]));
 let recentRuns=0, recentWins=0, recentMethods=0;
 for(const row of recent.rows){
   const r=field(recent.fields,row),id=r.racerId;
   assert(/^\d{4}$/.test(id)&&(!map.has(id)||map.get(id).recent===null),'recent duplicate');
   const p=map.get(id)||{racerId:id,official:{},recent:null};map.set(id,p);
   const cs={};let local=0;
   for(const [key,raw] of Object.entries(r.byCourse)){
     const c=field(recent.courseFields,raw),i=+key;
     assert(i>=1&&i<=6&&c.wins+c.second+c.third===c.top3&&c.methods.length===6&&c.methods.every(count)&&c.methods.reduce((a,b)=>a+b,0)===c.methodKnown&&c.methodKnown<=c.wins,'recent course/method counts');
     add(rb[i-1],c.runs,c.wins,c.second,c.third);local+=c.runs;
     cs[i]={n:c.runs,first:c.wins,second:c.second,third:c.third,stN:c.actualSTKnown,stSum:c.actualSTSum,stSq:c.actualSTSquaredSum,methodKnown:c.methodKnown,methods:c.methods};
   }
   assert(local===r.runs,'recent course total');recentRuns+=r.runs;recentWins+=r.wins;recentMethods+=r.winMethodKnown;
   p.recent={n:r.runs,stN:r.actualSTKnown,stSum:r.actualSTSum,stSq:r.actualSTSquaredSum,relativeSTKnown:r.relativeSTKnown,relativeSTSum:r.relativeSTSum,byVenue:r.byVenue,entryMatrix:r.entryMatrix,outerActualKnown:r.outerActualKnown,outerInward:r.outerInward,methods:r.methods,knownWinningMethods:r.winMethodKnown,byCourse:cs};
 }
 assert(recentRuns===recent.coverage.boats&&recentWins===recent.coverage.wins&&recentMethods===recent.coverage.knownMethod,'recent aggregate');
 // Shrink sparse rates toward empirical course mean. Recent and official rates are kept separate.
 const shrink=(a,n,prior,k)=>n?round((a+k*prior)/(n+k)):null;
 const profiles=[];let overlap=0,officialOnly=0,recentOnly=0,courseAvailable=0,course20=0,recent10=0,attackCoverage=0;
 for(const p of [...map.values()].sort((a,b)=>a.racerId.localeCompare(b.racerId))){
   const hasO=official.racers[p.racerId]!==undefined,hasR=p.recent!==null;
   if(hasO&&hasR)overlap++;else if(hasO)officialOnly++;else recentOnly++;
   const courses={};let overallN=0,overallTop=0;
   for(let i=1;i<=6;i++){
     const o=p.official[i],r=p.recent?.byCourse[i],b=base[i-1],n=o?.n??0,rn=r?.n??0;
     if(n)courseAvailable++;if(n>=20)course20++;if(rn>=10)recent10++;
     const prior=b.n?(b.first+b.second+b.third)/b.n:0.5;
     const top=o?o.first+o.second+o.third:0;
     overallN+=n;overallTop+=top;
     const top3=shrink(top,n,prior,20);
     const methodComplete=!!r&&r.first===r.methodKnown;
     if(rn&&methodComplete)attackCoverage++;
     const methods=methodComplete?Object.fromEntries(recent.methodOrder.map((m,j)=>[m,round(rate(r.methods[j],rn))])):null;
     courses[i]={officialStarts:n,officialFinishRates123:o?[o.first,o.second,o.third].map(x=>round(rate(x,n))):null,
       officialSmoothedRates123:o?['first','second','third'].map(k=>shrink(o[k],n,b[k]/b.n,20)):null,
       courseTop3Smoothed:top3,courseTop3Points:top3===null?null:round(100*top3),courseBaselineTop3:round(prior),courseTop3Lift:top3===null?null:round(top3-prior),
       recentStarts:rn,recentFinishRates123:r?[r.first,r.second,r.third].map(x=>round(rate(x,rn))):null,
       recentSTMean:r?.stN?round(r.stSum/r.stN):null,recentSTStd:r?.stN>=2?round(Math.sqrt(Math.max(0,r.stSq/r.stN-(r.stSum/r.stN)**2))):null,
       winningMethodPerStart:methods,winningMethodCounts:r?.methods??null,knownWinningMethods:r?.methodKnown??null,
       attackChoiceRate:null,attackSuccessRate:null,defenseRate:null,resistanceCount:null,squeezeCount:null};
   }
   profiles.push({racerId:p.racerId,sources:{official:hasO,recent:hasR},overallOfficialNormalStarts:overallN,
     overallOfficialTop3Points:overallN?round(100*overallTop/overallN):null,
     recentStarts:p.recent?.n??0,recentSTMean:p.recent?.stN?round(p.recent.stSum/p.recent.stN):null,
     recentRelativeSTMean:p.recent?.relativeSTKnown?round(p.recent.relativeSTSum/p.recent.relativeSTKnown):null,
     recentOuterInwardRate:p.recent?.outerActualKnown?round(p.recent.outerInward/p.recent.outerActualKnown):null,
     recentVenueCounts:p.recent?.byVenue??null,recentEntryMatrix:p.recent?.entryMatrix??null,courses});
 }
 return {schema:'axis6_racer_evaluation_research_v1',asOf,sourcePeriods:{official:{start:official.periodStart,end:official.periodEnd,availabilityGuard:'20261222',source:official.source,sha256:official.sourceTextSha256},recent:{start:recent.observedStart,end:recent.observedEnd,source:recent.source}},promotionAllowed:false,
 summary:{players:profiles.length,officialPlayers:officialIds.length,recentPlayers:recent.rows.length,overlap,officialOnly,recentOnly,officialNormalStarts:base.reduce((a,b)=>a+b.n,0),recentRuns,recentWins,courseAvailable,course20,recent10,attackCoverage},courseBaselines:base,profiles,
 externalSources:{teiai:{status:'not_fetched',url:'https://boatrace-db.jp/about/data/'},catenaccio:{status:'permission_required'},biyori:{status:'permission_required'}},
 notes:['0-100 score is normal-finish top3 probability x100, not a calibrated prediction or rank','20 pseudo-starts provisional; compare on held-out races','Winning-method per start is not attack attempt choice or success. Missing attack fields null.','No addition of overlapping historical windows; recent and official estimates separate.','No live or production writes.']};
}
export function compact(result, methodOrder){
 return {schema:result.schema,asOf:result.asOf,sourcePeriods:result.sourcePeriods,promotionAllowed:false,summary:result.summary,courseBaselines:result.courseBaselines,externalSources:result.externalSources,notes:result.notes,unavailableFields:['attackChoiceRate','attackSuccessRate','defenseRate','resistanceCount','squeezeCount'],fields:['racerId','overallOfficialNormalStarts','overallOfficialTop3Points','recentStarts','recentSTMean','recentRelativeSTMean','recentOuterInwardRate','course1to6'],courseFields:['officialStarts','officialSmoothedRates123','courseTop3Points','recentStarts','recentFinishRates123','recentSTMean','winningMethodPerStart_ordered','winningMethodCounts_ordered'],methodOrder,rows:result.profiles.map(p=>[p.racerId,p.overallOfficialNormalStarts,p.overallOfficialTop3Points,p.recentStarts,p.recentSTMean,p.recentRelativeSTMean,p.recentOuterInwardRate,Object.values(p.courses).map(c=>[c.officialStarts,c.officialSmoothedRates123,c.courseTop3Points,c.recentStarts,c.recentFinishRates123,c.recentSTMean,c.winningMethodPerStart?methodOrder.map(m=>c.winningMethodPerStart[m]):null,c.winningMethodCounts])])};
}
if(process.argv[1] && import.meta.url.endsWith('/'+process.argv[1].split('/').pop())){
 const [a,b,out,asOf,format]=process.argv.slice(2);
 if(!a||!b||!out)throw Error('Usage: node script official.json recent.json output.json [YYYYMMDD]');
 const recent=JSON.parse(fs.readFileSync(b,'utf8'));const result=build(JSON.parse(fs.readFileSync(a,'utf8')),recent,asOf);
 fs.writeFileSync(out,(format==='--compact'?JSON.stringify(compact(result,recent.methodOrder)):JSON.stringify(result,null,2))+'\n');console.log(JSON.stringify(result.summary));
}