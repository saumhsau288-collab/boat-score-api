const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const dates=process.argv.slice(2);
const get=async(path,date)=>{const r=await fetch(base+'/api/research/'+path+'?date='+date);if(!r.ok)throw Error(path+' '+r.status);return r.json()};
const valid=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const matrix=Array.from({length:6},()=>Array(6).fill(0));let matched=0,excluded=0,top3=0,reverse=0;const venues={};
for(const date of dates){const [m,r]=await Promise.all([get('morning-records',date),get('result-archive',date)]);const seen=new Set();for(const x of m.records||[]){const id=x.venue+':'+x.race,y=r.records?.[id],a=x.predictedOrder,b=y?.finishOrder;if(seen.has(id)||x.date!==date||y?.date!==date||y?.venue!==x.venue||y?.race!==x.race||y?.verified!==true||!valid(a)||!valid(b)||!(Date.parse(x.capturedAt)<Date.parse(x.deadlineAt))){excluded++;continue}seen.add(id);matched++;a.forEach((boat,i)=>matrix[i][b.indexOf(boat)]++);top3+=Number(a.slice(0,3).every(v=>b.slice(0,3).includes(v)));reverse+=Number(a[0]===b[1]&&a[1]===b[0]&&a[2]===b[2]);const v=venues[x.venue]??={matched:0,first:0};v.matched++;v.first+=Number(a[0]===b[0]);}}
console.log(JSON.stringify({dates,matched,excluded,matrix,top3,reverse,venues,limitations:'Morning ranking only; not yellow picks. Individual accident/refund flags unavailable.'},null,2));
