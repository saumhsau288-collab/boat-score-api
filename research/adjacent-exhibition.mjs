// Offline research only. No network or prediction changes.
// Input: records with date, venue, race, capturedAt, deadlineAt,
// rows [{boat,course,startTiming,turnTime,straightTime,lapTime}],
// finishOrder [boat,...] (all six), verifiedResult, incident.
export function aggregate(records) {
 const groups={}, seen=new Set(); let accepted=0, rejected=0;
 const metrics=['startTiming','turnTime','straightTime','lapTime'];
 for(const r of records){
 const key=[r.date,r.venue,r.race].join(':');
 const rows=r.rows, order=r.finishOrder;
 const t=Date.parse(r.capturedAt), d=Date.parse(r.deadlineAt);
 if(seen.has(key)||r.verifiedResult!==true||r.incident!==false||!Number.isFinite(t)||!Number.isFinite(d)||t>=d||d-t>900000||!Array.isArray(rows)||rows.length!==6||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)||new Set(rows.map(x=>x.boat)).size!==6||new Set(rows.map(x=>x.course)).size!==6){rejected++;continue;}
 seen.add(key);accepted++;
 const sorted=[...rows].sort((a,b)=>a.course-b.course);
 for(let i=0;i<5;i++){
 const a=sorted[i],b=sorted[i+1],c=sorted[i+2];
 const rank=order.indexOf(b.boat)+1;
 const flags=metrics.map(m=>!Number.isFinite(a[m])||!Number.isFinite(b[m])||a[m]<0||b[m]<0|| (m!=='startTiming'&&(a[m]===0||b[m]===0))?'missing':b[m]<a[m]?'better':b[m]===a[m]?'equal':'worse');
 const joint=flags.slice(0,3).includes('missing')?'missing':flags[0]!=='worse'&&flags[1]==='better'&&flags[2]==='better'?'yes':'no';
 for(const label of ['baseline',...metrics.map((m,j)=>m+':'+flags[j]),'triple:'+joint]){
 const k=(i+1)+'-'+(i+2)+'/'+label;
 const g=groups[k]??={n:0,first:0,top2:0,top3:0,innerOut:0,nextN:0,nextTop3:0};
 g.n++;g.first+=Number(rank===1);g.top2+=Number(rank<=2);g.top3+=Number(rank<=3);g.innerOut+=Number(order.indexOf(a.boat)>=3);
 if(c){g.nextN++;g.nextTop3+=Number(order.indexOf(c.boat)<3);}
 }
 }
 }
 return {accepted,rejected,groups};
}
