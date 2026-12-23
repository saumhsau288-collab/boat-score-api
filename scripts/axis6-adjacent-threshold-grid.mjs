import {compareAdjacent} from './axis6-adjacent-first-comparison.mjs';
export function thresholdGrid(rows){
 const result=[];
 for(const [metric,limits] of [['ability',[0.1,0.2,0.25,0.3,0.5]],['averageST',[0.01,0.02,0.03]]]){
 const valid=rows.filter(r=>Array.isArray(r.boats)&&r.boats.length===6&&r.boats.every(b=>Number.isFinite(b[metric])));
 for(const tolerance of limits){
 const mapped=valid.map(r=>({...r,boats:r.boats.map(b=>({...b,ability:b[metric]}))}));
 result.push({metric,tolerance,available:valid.length,...compareAdjacent(mapped,tolerance)});
 }
 }
 return result;
}
