// Experimental only; not wired into live predictions.
// +2 is a trial score, not a calibrated probability.
export function adjustAdjacent(scores,start,courses=[5]){
 if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||start?.verified!==true||!Array.isArray(start.rows)||start.rows.length!==6||new Set(start.rows.map(x=>x.course)).size!==6||new Set(start.rows.map(x=>x.boat)).size!==6||!start.rows.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6&&Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6))return {applied:false,scores};
 const selected=new Set();
 for(const course of [4,5,6]){
 if(!courses.includes(course))continue;
 const a=start.rows.find(x=>x.course===course-1),b=start.rows.find(x=>x.course===course);
 if([a.startTiming,b.startTiming].every(t=>Number.isFinite(t)&&t>=0&&t<=1)&&b.startTiming<a.startTiming)selected.add(b.boat);
 }
 return {applied:selected.size>0,scores:scores.map(x=>({...x,score:x.score+(selected.has(x.boat)?2:0)})),method:'experimental_outer_st_v2'};
}
