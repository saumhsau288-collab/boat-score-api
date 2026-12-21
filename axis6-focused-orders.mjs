// Frozen 2026-11-30 to 12-05. Counts include one pseudo-observation per cell.
// Rows are finish positions, columns are boat numbers or descending score ranks.
export const focusStart='20261221';
export const focusVersion='axis_adjacent_focus_20261221_v1';
// Hole: boat-podium3Conditional learned on 52 target races matching the 3–4 gap.
// This is a boat-number table, not a permutation of the score ranks.
const holeOrders=[[1,5,4],[1,2,5],[2,1,5],[1,4,5],[1,5,2],[1,3,2],[1,2,3],[2,1,3],[2,3,1],[3,1,2]];
const chaosCounts={"boat":[[72,65,55,43,34,15],[69,37,42,42,61,33],[49,45,48,45,43,54]],"rank":[[73,51,50,40,40,30],[52,57,47,55,39,34],[50,39,48,56,53,38]]};
const triples=[];
for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
 if(a!==b&&b!==c&&a!==c)triples.push([a,b,c]);
}

// Main exclusion is applied by the caller. On overlap, use the 3,000 yen category once.
export function focusRule(scores){
 if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x?.boat)).size!==6||
    !scores.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)&&x.score>=0))return null;
 const sorted=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const total=sorted.reduce((s,x)=>s+x.score,0);
 if(!Number.isFinite(total)||total<=0)return null;
 const by=scores.slice().sort((a,b)=>a.boat-b.boat);
 for(const [method,i,min,threshold] of [['combined',2,8,3000],['single',3,6,2000]]){
  const gap=100*Math.abs(by[i-1].score-by[i].score)/total;
  if(gap>=min&&gap<min+2)return {method,threshold,rank:sorted.map(x=>x.boat),pair:[i,i+1],gap};
 }
 return null;
}

export function focusOrders(rule){
 if(rule.method==='single')return holeOrders.map(t=>t.slice());
 if(rule.method!=='combined')throw new Error('Unknown focus category');
 const {rank}=rule,stats=chaosCounts;
 const weight=stats.boat.map((cells,i)=>cells.map((n,j)=>{
  const score=n*stats.rank[i][rank.indexOf(j+1)];
  return i<2?score:Math.sqrt(score);
 }));
 const ordered=triples.map(t=>({t,w:weight[0][t[0]-1]*weight[1][t[1]-1]*weight[2][t[2]-1]}))
  .sort((a,b)=>b.w-a.w||a.t[0]-b.t[0]||a.t[1]-b.t[1]||a.t[2]-b.t[2]).map(x=>x.t);
 const picks=ordered.slice(0,7);
 // Keep seven leaders. Add an unseen winner and two unseen runners-up.
 for(const i of [0,1,1]){
  const t=ordered.find(a=>!picks.some(b=>a[i]===b[i]));
  if(t)picks.push(t);
 }
 for(const t of ordered){
  if(picks.length===10)break;
  if(!picks.includes(t))picks.push(t);
 }
 return picks.map(t=>t.slice());
}

export function selectFocus(pool,limit=20){
 const groups={single:[],combined:[]};
 for(const p of pool)if(p.rule)groups[p.rule.method].push(p);
 for(const list of Object.values(groups)){
  list.sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)||a.venue-b.venue||a.race-b.race);
  if(list.length>limit)list.length=limit;
 }
 return groups;
}
