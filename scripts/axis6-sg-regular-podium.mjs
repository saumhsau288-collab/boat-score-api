import fs from 'node:fs';
import assert from 'node:assert/strict';
import {mergeCompetitionIndexes} from './axis6-merge-competition-indexes.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const [basePath,decPath,dir,out]=process.argv.slice(2);
const names=['classic','allstar','grandchampion','ocean','memorial','derby'];
const base=read(basePath),dec=read(decPath);
const reports=names.map(n=>read(dir+'/sg-history-'+n+'/event-report.json'));
assert(reports.every(r=>names.includes(r.event)&&r.totals.joined>0));
const merged=mergeCompetitionIndexes(base,[dec,...names.map(n=>read(dir+'/sg-history-'+n+'/axis6-official-index.json'))]);
const histories=Object.entries(merged.racers).map(([id,r])=>({id,ability:r.ability,rows:r.competitionHistory?.rows??[]}));
const byRace=new Map(), roster={}, gradeStats={}, details=[];
const sgCount=(r,date)=>new Set(r.rows.filter(v=>v.grade==='SG'&&v.verified&&v.date<date).map(v=>v.meetingId)).size;
const group=(r,date)=>{
 const n=sgCount(r,date);
 return n>=3?'SG_3plus':n===2?'SG_2':n===1?'SG_1':r.rows.some(v=>v.date<date&&['PG1','G1'].includes(v.grade))?'G1_observed':r.rows.some(v=>v.date<date&&['G2','G3'].includes(v.grade))?'G2_G3_observed':r.rows.some(v=>v.date<date)?'other_observed':'unknown';
};
for(const r of histories){
 assert.equal(r.ability,base.racers[r.id].ability);
 const g=group(r,merged.availableFrom),v=roster[g]??={racers:0,abilitySum:0};
 v.racers++;v.abilitySum+=r.ability;
 for(const row of r.rows){assert(row.verified===true);const a=byRace.get(row.raceId)??[];a.push({r,row});byRace.set(row.raceId,a);}
 details.push({racerId:r.id,ability:r.ability,sgMeetings:sgCount(r,merged.availableFrom),observedGroup:g});
}
for(const v of Object.values(roster))v.meanAbility=v.abilitySum/v.racers;
let cleanGeneralRaces=0;
function add(key,r,row){
 const v=gradeStats[key]??={starts:0,first:0,second:0,third:0,racers:new Set()};
 v.starts++;v.racers.add(r.id);v.first+=+(row.finish===1);v.second+=+(row.finish===2);v.third+=+(row.finish===3);
}
for(const rows of byRace.values()){
 if(rows.length!==6||new Set(rows.map(v=>v.r.id)).size!==6||new Set(rows.map(v=>v.row.finish)).size!==6||!rows.every(({row})=>row.grade==='GENERAL'&&row.date>='20261201'&&row.date<='20261225'&&Number.isInteger(row.finish)&&row.finish>=1&&row.finish<=6&&row.resultStatus===String(row.finish).padStart(2,'0')))continue;
 cleanGeneralRaces++;
 for(const {r,row} of rows){
  const g=group(r,row.date),band=String(Math.floor(r.ability/10)*10);
  add(g,r,row);add(g+'|ability_'+band,r,row);
 }
}
for(const v of Object.values(gradeStats)){
 v.racers=v.racers.size;v.nonFirst=v.starts-v.first;
 v.firstRate=v.first/v.starts;v.top3Rate=(v.first+v.second+v.third)/v.starts;
 v.secondThirdGivenNotFirst=v.nonFirst?(v.second+v.third)/v.nonFirst:null;
 v.secondGivenNotFirst=v.nonFirst?v.second/v.nonFirst:null;v.thirdGivenNotFirst=v.nonFirst?v.third/v.nonFirst:null;
}
const report={asOf:merged.availableFrom,coverage:'six selected single-grade SG meetings plus December combined SG event; not entire annual coverage; zero observed is not zero actual',chronology:'reconstructed past-day evidence, not originally captured as of race date',eventReports:reports.map(r=>({event:r.event,complete:r.complete,totals:r.totals,racers:r.racers})),roster,cleanGeneralRaces,gradeStats};
fs.mkdirSync(out,{recursive:true});
for(const [n,v] of Object.entries({'axis6-official-index.json':merged,'regularity-ability.json':details,'sg-regular-podium-report.json':report}))fs.writeFileSync(out+'/'+n,JSON.stringify(v)+'\n');
console.log('AXIS_SG_REGULAR_PODIUM '+JSON.stringify(report));
