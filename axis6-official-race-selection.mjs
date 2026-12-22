// Official ability selection only; no ticket generation.
export const selectionVersion='axis6_official_venue_v1';
export function officialRaceSelection(venue,rows){
 if(![5,15,17,23].includes(Number(venue)))return null;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(r=>r?.boat)).size!==6||!rows.every(r=>Number.isInteger(r.boat)&&r.boat>=1&&r.boat<=6&&Number.isFinite(r.official?.ability)))return null;
 const ranked=rows.slice().sort((a,b)=>b.official.ability-a.official.ability||a.boat-b.boat);
 const oneRank=ranked.findIndex(r=>r.boat===1)+1;
 const outerCount=ranked.slice(0,2).filter(r=>r.boat>=4).length;
 return oneRank>=4&&outerCount>=1?{version:selectionVersion,oneRank,outerCount,rank:ranked.map(r=>r.boat)}:null;
}

// Join only data available before the race; missing data fails closed.
export function selectFromOfficialIndex(venue,players,index,date,availableFrom){
 if(!/^\d{8}$/.test(date)||!/^\d{8}$/.test(availableFrom)||availableFrom>date)return null;
 const rows=Object.values(players??{}).map(p=>{const r=index?.[String(p.racerId??'').trim()];return {...p,official:r&&/^\d{8}$/.test(String(r.end))&&String(r.end)<date?{ability:r.ability}:null};});
 return officialRaceSelection(venue,rows);
}

// Preserve the existing tickets and category; selection is independent.
export function filterOfficialSelections(candidates,playersFor,index,date,availableFrom){
 return candidates.flatMap(candidate=>{
  const evidence=selectFromOfficialIndex(candidate.venue,playersFor(candidate),index,date,availableFrom);
  return evidence?[{...candidate,officialSelection:evidence}]:[];
 });
}
