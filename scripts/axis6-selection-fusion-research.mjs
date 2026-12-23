import {adjacentExclusions,summarize} from './axis6-selection-comparison-helper.mjs';
export function compareSelections(rows,{threshold=0.5,tolerance=0.25}={}){
 const report={};
 for(const category of ['main','single','combined']){
  const base=rows.filter(r=>r.category===category&&r.eligible===true);
  const high=r=>Number.isFinite(r.payoutScore)&&r.payoutScore>=threshold;
  const agree=r=>Number.isInteger(r.agreement)&&r.agreement>=2;
  const adjacent=r=>Array.isArray(r.boats)&&adjacentExclusions(r.boats,tolerance).length>0;
  const venue=r=>r.venueFit===true;
  const variants={A:base,B:base.filter(high),C:base.filter(r=>high(r)&&agree(r)),D:base.filter(r=>high(r)&&agree(r)&&adjacent(r)),E:base.filter(r=>high(r)&&agree(r)&&adjacent(r)&&venue(r))};
  report[category]=Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,{selected:v.length,...summarize(v)}]));
 }
 return report;
}
