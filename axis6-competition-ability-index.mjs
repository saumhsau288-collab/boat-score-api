import {competitionExperience} from './axis6-competition-experience.mjs';
import {competitionAbilityFeatures} from './axis6-official-race-selection.mjs';

// Pure index preparation; caller must validate provenance and persist separately.
export function prepareCompetitionAbilityIndex(index,histories,date){
 if(index?.version!=='axis6_official_index_v1'||!/^\d{8}$/.test(date)||!/^\d{8}$/.test(index.availableFrom)||index.availableFrom>date||!index.racers||Object.keys(index.racers).length!==1658)throw new Error('invalid official index');
 const racers={};
 for(const [id,racer] of Object.entries(index.racers)){
  const incoming=histories?.[id];
  const history=incoming&&String(incoming.racerId)===id?incoming:racer.competitionHistory;
  const matched=history&&String(history.racerId)===id?history:null;
  const experience=competitionExperience(matched,date);
  racers[id]={...racer,...(matched?{competitionHistory:matched}:{}),competitionAbilitySnapshot:competitionAbilityFeatures(racer.ability,experience)};
 }
 return {...index,racers,competitionAbilityAsOf:date};
}

// Separate research snapshot; never overwrite the official index.
export async function saveCompetitionAbilitySnapshot(kv,index,histories,date){
 if(!kv||typeof kv.put!=='function'||typeof kv.get!=='function')throw new Error('missing KV binding');
 const prepared=prepareCompetitionAbilityIndex(index,histories,date);
 const key='axis6-competition-ability-research:v1:'+date;
 const serialized=JSON.stringify(prepared);
 await kv.put(key,serialized);
 const restored=await kv.get(key);
 if(restored!==serialized)throw new Error('snapshot readback mismatch');
 return {key,racers:Object.keys(prepared.racers).length,verified:true};
}
