import {attachCompetitionExperience} from './axis6-competition-experience.mjs';
// Official ability selection only; no ticket generation.
export const selectionVersion='axis6_official_venue_v1';
export function officialRaceSelection(venue,rows,scope='venue'){
 if(!['venue','national'].includes(scope)||!Number.isInteger(Number(venue))||Number(venue)<1||Number(venue)>24||scope==='venue'&&![5,15,17,23].includes(Number(venue)))return null;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(r=>r?.boat)).size!==6||!rows.every(r=>Number.isInteger(r.boat)&&r.boat>=1&&r.boat<=6&&Number.isFinite(r.official?.ability)))return null;
 const ranked=rows.slice().sort((a,b)=>b.official.ability-a.official.ability||a.boat-b.boat);
 const oneRank=ranked.findIndex(r=>r.boat===1)+1;
 const outerCount=ranked.slice(0,2).filter(r=>r.boat>=4).length;
 return oneRank>=4&&outerCount>=1?{version:scope==='national'?'axis6_official_national_v1':selectionVersion,oneRank,outerCount,rank:ranked.map(r=>r.boat)}:null;
}

// Join only data available before the race; missing data fails closed.
export function selectFromOfficialIndex(venue,players,index,date,availableFrom,scope='venue'){
 if(!/^\d{8}$/.test(date)||!/^\d{8}$/.test(availableFrom)||availableFrom>date)return null;
 const rows=Object.values(players??{}).map(p=>{const r=index?.[String(p.racerId??'').trim()];return {...p,official:r&&/^\d{8}$/.test(String(r.end))&&String(r.end)<date?{ability:r.ability}:null};});
 const decision=officialRaceSelection(venue,rows,scope);
 if(!decision)return null;
 const enriched=attachCompetitionExperience(rows,index,date);
 return {...decision,racerEvidence:enriched.map(r=>({boat:r.boat,racerId:String(r.racerId),ability:r.official?.ability??null,competitionExperience:r.competitionExperience,abilityFeatures:competitionAbilityFeatures(r.official?.ability,r.competitionExperience)}))};
}

// Preserve the existing tickets and category; selection is independent.
export function filterOfficialSelections(candidates,playersFor,index,date,availableFrom){
 return candidates.flatMap(candidate=>{
  const evidence=selectFromOfficialIndex(candidate.venue,playersFor(candidate),index,date,availableFrom);
  return evidence?[{...candidate,officialSelection:evidence}]:[];
 });
}

// Independent comparison cohorts; preserve all existing forecasts and memberships.
export function officialComparisonGroups(groups,playersFor,index,date,availableFrom){
 const out={legacy:{single:[],combined:[]},national:{single:[],combined:[]},venue:{single:[],combined:[]}};
 for(const method of ['single','combined'])for(const p of groups[method]??[]){
  out.legacy[method].push(p);
  for(const scope of ['national','venue']){
   const evidence=selectFromOfficialIndex(p.venue,playersFor(p),index,date,availableFrom,scope);
   if(evidence)out[scope][method].push({...p,officialSelection:evidence});
  }
 }
 return out;
}

// Independent ability features; no unvalidated bonus or change to selection.
export function competitionAbilityFeatures(baseAbility, experience){
 const e=experience, groups=e?.groups;
 const valid=groups&&['complete','partial'].includes(e.status)&&e.starts>0;
 const high=valid?['SG','PG1','G1'].map(g=>groups[g]):[];
 const sum=(rows,key)=>rows.reduce((n,g)=>n+g[key],0);
 const normal=valid?sum(high,'normalFinishes'):0;
 return {version:'competition_ability_features_v1',baseAbility:Number.isFinite(baseAbility)?baseAbility:null,
  status:valid?e.status:'unknown',asOf:e?.asOf??null,windowDays:e?.windowDays??365,
  classification:e?.classification??'unknown',starts:valid?e.starts:null,
  highGradeStarts:valid?sum(high,'starts'):null,
  highGradeShare:valid?sum(high,'starts')/e.starts:null,
  highGradeNormalFinishes:valid?normal:null,
  highGradeFirstRate:normal?sum(high,'first')/normal:null,
  highGradeTop2Rate:normal?sum(high,'top2')/normal:null,
  highGradeTop3Rate:normal?sum(high,'top3')/normal:null,
  gradeStats:valid?groups:null,abilityAdjustment:null};
}
