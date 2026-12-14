// Isolated G/G+ budget parity candidate. No live worker edits or storage writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const source=fs.readFileSync('worker.js','utf8');
const begin=source.indexOf('function rankFrozenResearchG('),end=source.indexOf('function validResearchGPlus(',begin);
assert.ok(begin>=0&&end>begin);
const section=source.slice(begin,end),needle='.slice(0,4);';
assert.equal(section.split(needle).length,3,'two exact G/G+ upset limits required');
// Preserve old model coefficients, sorting, and eligibility; expand only the existing upset pool.
const shadowSource=source.slice(0,begin)+section.replaceAll(needle,'.slice(0,10);')+source.slice(end);
async function load(code,label){
 const file='./.axis-g-budget-'+label+'-'+process.pid+'.mjs';
 fs.writeFileSync(file,code+'\nexport {rankFrozenResearchG,rankResearchGPlus};\n',{flag:'wx'});
 try{return await import(pathToFileURL(process.cwd()+'/'+file).href);}finally{fs.unlinkSync(file);}
}
const old=await load(source,'old'),candidate=await load(shadowSource,'new');
const triple=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
function compare(a,b){
 assert.ok(a&&b);assert.equal(a.main.length,10);assert.equal(a.upset.length,4);
 assert.equal(b.main.length,10);assert.equal(b.upset.length,10);
 assert.deepEqual(a.main,b.main);assert.deepEqual(a.upset,b.upset.slice(0,4));
 assert.ok([...b.main,...b.upset].every(triple));
 assert.equal(new Set([...b.main,...b.upset].map(t=>t.join('-'))).size,20);
 return {...b,researchVersion:'g_budget_10_10_shadow_v1',originalVersion:b.version,sourceBudget:[10,4],candidateBudget:[10,10],promotionAllowed:false};
}
const g=rows=>compare(old.rankFrozenResearchG(rows,'fixed_20261204_boat1_15_adj5_v2'),candidate.rankFrozenResearchG(rows,'fixed_20261204_boat1_15_adj5_v2'));
const plus=(row,evidence)=>compare(old.rankResearchGPlus(row,evidence),candidate.rankResearchGPlus(row,evidence));
let tests=0;
for(let k=0;k<120;k++){
 const rows=Array.from({length:6},(_,i)=>({boat:i+1,score:20+((k*17+i*23+i*k*3)%91)}));
 g(rows);plus({rankedScores:rows,raceCard:{statsByBoat:[]}},null);tests+=2;
}
console.log('AXIS_G_BUDGET_FIXTURE '+JSON.stringify({tests,mainPreserved:true,oldUpsetPrefixPreserved:true,unique20:true,promotionAllowed:false}));
if(process.argv[2]&&process.argv[3]){
 const rows=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const summary={};const detail=[];
 for(const r of rows){
  const a=old.rankFrozenResearchG(r.scores,'fixed_20261204_boat1_15_adj5_v2'),b=g(r.scores),actual=r.actual.join('-');
  const hit=ts=>ts.some(t=>t.join('-')===actual);
  const period=r.date<'20261207'?'early':'late',q=summary[period]??={n:0,main10:0,oldUpset4:0,newUpset10:0,oldEither14:0,newEither20:0,addedHits:0};
  q.n++;q.main10+=+hit(a.main);q.oldUpset4+=+hit(a.upset);q.newUpset10+=+hit(b.upset);q.oldEither14+=+hit([...a.main,...a.upset]);q.newEither20+=+hit([...b.main,...b.upset]);q.addedHits+=+hit(b.upset.slice(4));
  detail.push({date:r.date,venue:r.venue,race:r.race,main:b.main,upset:b.upset,actual:r.actual});
 }
 for(const q of Object.values(summary))assert.equal(q.newEither20-q.oldEither14,q.addedHits);
 assert.equal(summary.early.n,796);assert.equal(summary.late.n,771);
 const result={summary,detail,limits:'Retrospective G only using saved scores, not frozen original G tickets. Fixed G training overlap unknown. Extra hits reflect larger budget, not better ranking. G+ requires saved official predeadline evidence, only synthetic budget parity tested. No ROI, no deployment.',promotionAllowed:false};
 fs.writeFileSync(process.argv[3],JSON.stringify(result),{flag:'wx'});
 console.log('AXIS_G_BUDGET_REPLAY '+JSON.stringify({summary,limits:result.limits}));
}
