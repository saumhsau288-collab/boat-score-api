export function outerNeighborPodium(rows){
 const out={};
 for(const r of rows){
 if(!Array.isArray(r.actual)||r.actual.length!==3||new Set(r.actual).size!==3||!r.actual.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||!Number.isFinite(r.yen))continue;
 for(const b of [4,5,6])for(const floor of [0,3000,5000,10000]){
 if(r.yen<floor)continue;
 const k=b+':'+floor,q=out[k]??={n:0,outer:0,inner:0,outerNeighbor:0,either:0,both:0,first:0,second:0,third:0,baselineInner:0,baselineOuter:0};
 q.n++;const p=r.actual.includes(b),i=r.actual.includes(b-1),o=b<6&&r.actual.includes(b+1);
 if(!p){q.baselineInner+=+i;q.baselineOuter+=+o;continue;}
 q.outer++;q.inner+=+i;q.outerNeighbor+=+o;q.either+=+(i||o);q.both+=+(i&&o);q[['first','second','third'][r.actual.indexOf(b)]]++;
 }
 }
 return out;
}
