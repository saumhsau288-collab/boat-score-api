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
