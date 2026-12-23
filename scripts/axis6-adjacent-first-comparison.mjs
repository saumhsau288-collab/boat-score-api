export function compareAdjacent(rows, tolerance=0.25) {
 const out={base:{n:0,h:0,high:0,highHits:0},filtered:{n:0,h:0,high:0,highHits:0},insufficient:0};
 for(const r of rows){
 if(r.tag!=='23'||r.verified!==true||r.refundStatus!=='none'||r.excluded||!Number.isFinite(r.payout))continue;
 const boats=[...r.boats].sort((a,b)=>a.course-b.course);
 const excluded=new Set();
 for(let i=1;i<boats.length;i++){const a=boats[i-1],b=boats[i];if(b.course===a.course+1&&Number.isFinite(a.ability)&&Number.isFinite(b.ability)&&Math.abs(a.ability-b.ability)<=tolerance)excluded.add(b.course);}
 const pool=[...new Set(r.rankedOrders??[])];
 const base=pool.slice(0,10),filtered=pool.filter(t=>!excluded.has(Number(t.split('-')[0]))).slice(0,10);
 if(base.length!==10||filtered.length!==10){out.insufficient++;continue;}
 for(const [key,orders] of Object.entries({base,filtered})){const q=out[key];q.n++;const hit=orders.includes(r.result);if(hit)q.h++;if(r.payout>=3000){q.high++;if(hit)q.highHits++;}}
 }
 return out;
}
