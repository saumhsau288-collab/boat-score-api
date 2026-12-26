import {prepareCompetitionAbilityIndex} from './axis6-competition-ability-index.mjs';
// Ingest already verified race records, preserving prior histories.
// No inference of race grade from meeting title; caller supplies verified grade.
export function mergeVerifiedCompetitionRaces(index,records,date){
 const histories={};
 const unmatched=new Set();
 for(const r of records){
  const id=String(r.racerId??'').trim();
  if(!Object.hasOwn(index.racers,id)){unmatched.add(id);continue;}
  if(r.verified!==true||r.gradeScope!=='race'||!['SG','PG1','G1','G2','G3','GENERAL'].includes(r.grade)||!r.raceId||!r.meetingId||!/^\d{8}$/.test(r.date)||r.date>=date||!/^https:\/\/(www\.)?boatrace.jp\//.test(r.sourceUrl)||!Number.isFinite(Date.parse(r.availableAt))||Date.parse(r.availableAt)>=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)))continue;
  if(!histories[id]){
   const old=index.racers[id].competitionHistory;
   histories[id]={racerId:id,rows:old&&String(old.racerId)===id&&Array.isArray(old.rows)?old.rows.slice():[],coverageComplete:false};
  }
  const rows=histories[id].rows;
  if(!rows.some(x=>x.raceId===r.raceId&&x.grade===r.grade&&x.meetingId===r.meetingId&&x.finish===r.finish))rows.push({...r,racerId:id});
 }
 return {index:prepareCompetitionAbilityIndex(index,histories,date),matchedRacers:Object.keys(histories).length,unmatchedRacers:[...unmatched]};
}
