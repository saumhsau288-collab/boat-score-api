// Merge independently collected partial competition histories without changing ability.
export function mergeCompetitionIndexes(base, sources){
 if(base?.version!=='axis6_official_index_v1'||!base.racers)throw Error('bad base ability index');
 const racers=structuredClone(base.racers);
 let availableFrom=base.availableFrom;
 for(const src of sources){
  if(src?.version!==base.version||Object.keys(src.racers??{}).length!==Object.keys(racers).length)throw Error('source roster mismatch');
  if(!/^\d{8}$/.test(src.availableFrom))throw Error('missing effective date');
  if(src.availableFrom>availableFrom)availableFrom=src.availableFrom;
  for(const [id,r] of Object.entries(src.racers)){
   const dest=racers[id];
   if(!dest||dest.ability!==r.ability||dest.end!==r.end)throw Error('ability mismatch '+id);
   const h=r.competitionHistory;
   if(!h)continue;
   if(String(h.racerId)!==id||!Array.isArray(h.rows))throw Error('history identity mismatch '+id);
   const prior=dest.competitionHistory;
   const rows=new Map((prior?.rows??[]).map(v=>[v.raceId,v]));
   for(const v of h.rows){
    if(typeof v.raceId!=='string'||!v.raceId)throw Error('missing race identity');
    const old=rows.get(v.raceId);
    if(old){
     for(const k of ['date','meetingId','grade','finish','resultStatus'])if(old[k]!==v[k])throw Error('conflicting race history '+id+' '+v.raceId);
     // Keep earliest verified availability, and prefer explicit race-grade evidence if equally available.
     if(Date.parse(v.availableAt)<Date.parse(old.availableAt)||(v.availableAt===old.availableAt&&v.gradeScope==='race'))rows.set(v.raceId,v);
    }else rows.set(v.raceId,v);
   }
   const all=[...rows.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.raceId.localeCompare(b.raceId));
   dest.competitionHistory={racerId:id,coverageComplete:false,coverageStart:all[0]?.date??null,coverageThrough:all.at(-1)?.date??null,rows:all};
  }
 }
 return {...base,availableFrom,racers,competitionHistoryScope:'merged observed meeting/race-grade evidence; partial history'};
}
