import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const file='.axis-source-audit-'+process.pid+'.mjs';
const source=fs.readFileSync('worker.js','utf8');
fs.writeFileSync(file,source+'\nexport {fetchOfficialRacers,buildMorningRaceInputs};\n');
try{
 const {fetchOfficialRacers,buildMorningRaceInputs}=await import(pathToFileURL(process.cwd()+'/'+file).href);
 for(const [date,venue,group] of [['20261202',1,'missing'],['20261202',6,'control'],['20261202',5,'missing'],['20261203',2,'missing'],['20261203',6,'control'],['20261203',5,'missing'],['20261204',2,'missing'],['20261204',8,'control'],['20261204',5,'missing']]){
  for(const race of [6]){
   const started=Date.now();
   const o=await fetchOfficialRacers(date,venue,race,{forceRefresh:true});
   const elapsedMs=Date.now()-started;
   const b=buildMorningRaceInputs(date,venue,race,o);
   const reason=o.reason||b.reason||(!b.deadlineAt?'deadline_unverified':null);
   console.log('AXIS_SOURCE_AUDIT '+JSON.stringify({date,venue,race,group,elapsedMs,timeoutProfile:'normal',identity:o.verified===true,stats:o.statsVerified===true,boatCount:o.racers?.length??0,statsCount:o.statsByBoat?.length??0,deadlineVerified:Number.isFinite(Date.parse(b.deadlineAt)),inputsReady:b.ready===true,reason:reason&&/^[a-z0-9_]+$/.test(reason)?reason:reason?'other_failure':null,retrospective:true}));
   await new Promise(r=>setTimeout(r,750));
  }
 }
}finally{fs.rmSync(file,{force:true});}
