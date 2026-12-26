// Verified race results with race-grade or single-grade meeting evidence. Class is independent of ability points.
export function competitionExperience(history,date){
 const unknown=reason=>({version:'competition_experience_v1',status:'unknown',reason,classification:'unknown'});
 const day=s=>/^\d{8}$/.test(String(s))?Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6)):NaN;
 const end=day(date);
 if(!Number.isFinite(end)||!history||!Array.isArray(history.rows))return unknown('missing_history');
 const start=end-365*86400000;
 const grades=['SG','PG1','G1','G2','G3','GENERAL'];
 const groups=Object.fromEntries(grades.map(g=>[g,{starts:0,normalFinishes:0,first:0,top2:0,top3:0,meetings:0}]));
 const seen=new Map(),meetings=new Map();let rejected=0,meetingGradeRows=0,raceGradeRows=0;
 for(const r of history.rows){
  const at=day(r.date);
  if(!Number.isFinite(at)||at<start||at>=end)continue;
  if(r.verified!==true||!(r.gradeScope==='race'||(r.gradeScope==='meeting'&&r.singleGradeMeeting===true&&/^https:\/\/www1\.mbrace\.or\.jp\/od2\/K\//.test(r.archiveUrl||'')))||!grades.includes(r.grade)||!r.meetingId||!r.raceId||!r.sourceUrl||!/^https:\/\/(www\.)?boatrace.jp\//.test(r.sourceUrl)||!Number.isFinite(Date.parse(r.availableAt))||Date.parse(r.availableAt)>=end){rejected++;continue;}
  const key=String(r.raceId),value=JSON.stringify([r.grade,r.meetingId,r.finish]);
  if(seen.has(key)){if(seen.get(key)!==value)return unknown('conflicting_race_records');continue;}
  seen.set(key,value);
  if(r.gradeScope==='meeting')meetingGradeRows++;else raceGradeRows++;
  const g=groups[r.grade];g.starts++;
  const mk=r.grade+':'+r.meetingId;
  if(!meetings.has(mk)){meetings.set(mk,true);g.meetings++;}
  if(Number.isInteger(r.finish)&&r.finish>=1&&r.finish<=6){
   g.normalFinishes++;g.first+=Number(r.finish===1);g.top2+=Number(r.finish<=2);g.top3+=Number(r.finish<=3);
  }
 }
 const total=seen.size;
 if(!total)return unknown('no_verified_prior_races');
 for(const g of Object.values(groups)){
  g.startShare=g.starts/total;
  g.firstRate=g.normalFinishes?g.first/g.normalFinishes:null;
  g.top2Rate=g.normalFinishes?g.top2/g.normalFinishes:null;
  g.top3Rate=g.normalFinishes?g.top3/g.normalFinishes:null;
 }
 const full=history.coverageComplete===true&&day(history.coverageStart)<=start&&day(history.coverageThrough)>=end-86400000&&rejected===0;
 const high=groups.SG.starts+groups.PG1.starts+groups.G1.starts;
 // Only observed experience labels: no arbitrary "regular" threshold or score bonus.
 const classification=groups.SG.starts?'sg_observed':high?'g1_observed':full&&groups.GENERAL.starts===total?'general_only_in_window':full?'mixed':'unknown';
 return {version:'competition_experience_v1',status:full?'complete':'partial',classification,windowDays:365,asOf:date,starts:total,rejected,gradeEvidence:{meetingGradeRows,raceGradeRows},groups};
}
export function attachCompetitionExperience(players,index,date){
 return players.map(p=>{
  const racerId=String(p.racerId??'').trim(),h=index?.[racerId]?.competitionHistory;
  return {...p,competitionExperience:competitionExperience(h&&String(h.racerId)===racerId?h:null,date)};
 });
}
