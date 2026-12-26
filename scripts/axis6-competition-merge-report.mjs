import fs from 'node:fs';
import assert from 'node:assert/strict';
import {mergeCompetitionIndexes} from './axis6-merge-competition-indexes.mjs';
const [basePath,mainPath,sgPath,outDir] = process.argv.slice(2);
assert.ok(outDir, 'usage: node script base main sg outDir');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const base=read(basePath), main=read(mainPath), sg=read(sgPath);
const merged=mergeCompetitionIndexes(base,[main,sg]);
const groups={}, rows=[], gradeCounts={}; let starts=0;
for(const [id,r] of Object.entries(merged.racers)){
 assert.equal(r.ability,base.racers[id].ability);
 assert.equal(r.end,base.racers[id].end);
 const h=r.competitionHistory?.rows??[];
 assert.equal(new Set(h.map(v=>v.raceId)).size,h.length);
 const counts={};
 for(const v of h){
  assert.equal(v.verified,true);
  assert.ok(Date.parse(v.availableAt)<Date.parse(merged.availableFrom.replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3')+'T00:00:00+09:00'));
  counts[v.grade]=(counts[v.grade]??0)+1;
  gradeCounts[v.grade]=(gradeCounts[v.grade]??0)+1; starts++;
 }
 const high=(counts.SG??0)+(counts.PG1??0)+(counts.G1??0);
 const group=counts.SG?'SG_observed':counts.PG1?'PG1_observed':counts.G1?'G1_observed':counts.G2||counts.G3?'G2_G3_observed':h.length?'general_observed_only_partial':'unknown';
 const g=groups[group]??={racers:0,abilitySum:0,starts:0,highGradeStarts:0};
 g.racers++;g.abilitySum+=r.ability;g.starts+=h.length;g.highGradeStarts+=high;
 rows.push({racerId:id,ability:r.ability,group,observedStarts:h.length,highGradeStarts:high,gradeCounts:counts,coverageComplete:false});
}
for(const g of Object.values(groups))g.meanAbility=g.abilitySum/g.racers;
const count=x=>Object.values(x.racers).reduce((s,r)=>s+(r.competitionHistory?.rows?.length??0),0);
const report={asOf:merged.availableFrom,roster:Object.keys(merged.racers).length,starts,sourceStarts:{main:count(main),sg:count(sg)},duplicateStartsRemoved:count(main)+count(sg)-starts,gradeCounts,groups,scope:'partial observed history, not lifetime classification; no ability score change'};
fs.mkdirSync(outDir,{recursive:true});
for(const [file,data] of Object.entries({'axis6-official-index.json':merged,'racer-ability-comparison.json':rows,'ability-comparison.json':report}))fs.writeFileSync(outDir+'/'+file,JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
