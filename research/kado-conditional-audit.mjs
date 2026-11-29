const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const totals={};
function add(t,k,finish,kado,high){const v=t[k]??={n:0,first:0,top2:0,top3:0,both:0};const p=finish.indexOf(kado);v.n++;v.first+=+(p===0);v.top2+=+(p<2);v.top3+=+(p<3);v.both+=+(p<3&&finish.indexOf(high)<3)}
for(const date of process.argv.slice(2)){
const day={};try{
const get=async p=>{const r=await fetch(base+p+'?date='+date,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(p+' '+r.status);return r.json()};
const [m,s,f]=await Promise.all([get('/api/research/morning-records'),get('/api/research/before-observations'),get('/api/research/result-archive')]);
const starts=new Map(),seen=new Set();
for(const x of s.records||[]){const t=Date.parse(x.capturedAt),d=Date.parse(x.deadlineAt),k=x.venue+':'+x.race,rows=x.data?.rows;if(x.date!==date||x.kind!=='start'||x.data?.verified!==true||!(t<d&&d-t<=900000)||!Array.isArray(rows)||rows.length!==6||!['boat','course'].every(p=>new Set(rows.map(z=>z[p])).size===6&&rows.every(z=>Number.isInteger(z[p])&&z[p]>=1&&z[p]<=6)))continue;if(!starts.has(k)||Date.parse(starts.get(k).capturedAt)<t)starts.set(k,x)}
for(const x of m.records||[]){const k=x.venue+':'+x.race,y=f.records?.[k],s=starts.get(k),scores=x.rankedScores,finish=y?.finishOrder;if(seen.has(k)||x.date!==date||!s||y?.verified!==true||y.date!==date||y.venue!==x.venue||y.race!==x.race||y.incident===true||!(Date.parse(x.capturedAt)<Date.parse(s.deadlineAt))||!Array.isArray(scores)||scores.length!==6||new Set(scores.map(z=>z.boat)).size!==6||!scores.every(z=>Number.isInteger(z.boat)&&z.boat>=1&&z.boat<=6&&Number.isFinite(z.score))||!Array.isArray(finish)||finish.length!==6||new Set(finish).size!==6||!finish.every(z=>Number.isInteger(z)&&z>=1&&z<=6))continue;
seen.add(k);const rows=s.data.rows,kado=rows.find(z=>z.course===4),inner=rows.find(z=>z.course===3),rank=[...scores].sort((a,b)=>b.score-a.score||a.boat-b.boat),kr=rank.findIndex(z=>z.boat===kado.boat)+1,high=rank.find(z=>z.boat!==kado.boat),hc=rows.find(z=>z.boat===high.boat).course, gap=high.score-rank[kr-1].score,st=[kado.startTiming,inner.startTiming].every(z=>Number.isFinite(z)&&z>=0&&z<=1)?(kado.startTiming<inner.startTiming?'faster':kado.startTiming===inner.startTiming?'equal':'slower'):'unknown';
const band=kr<=3?'rank1-3':'rank4-6',gb=gap<=0?'nonpositive':gap<=3?'0-3':gap<=8?'3-8':'8+',incident=y.incident===false?'clean':'unknown';
const hp=finish.indexOf(high.boat)+1,kp=finish.indexOf(kado.boat)+1;
for(const t of [day,totals]){
for(const key of ['finish:high'+hp,'finish:course'+hc+'|high'+hp,'finish:course'+hc+'|high'+hp+'|'+band,'finish:course'+hc+'|high'+hp+'|gap:'+gb,'gap:course'+hc+'|'+gb+'|'+band]){
const k=incident+'|'+key;add(t,k,finish,kado.boat,high.boat);const v=t[k];v.places??=[0,0,0,0,0,0];v.places[kp-1]++;
}}
const leaders=rank.filter(z=>z.boat!==kado.boat).slice(0,2),pair=leaders.map(z=>rows.find(q=>q.boat===z.boat).course).sort((a,b)=>a-b).join('-'),allThree=[kado.boat,...leaders.map(z=>z.boat)].every(b=>finish.indexOf(b)<3);
for(const t of [day,totals]){for(const key of ['pair:'+pair,'pair:'+pair+'|'+band,'pair:'+pair+'|'+band+'|st:'+st]){const k=incident+'|'+key;add(t,k,finish,kado.boat,high.boat);t[k].allThree=(t[k].allThree||0)+Number(allThree);}}
for(const t of [day,totals])for(const key of ['all','kado:'+band,'otherTopCourse:'+hc,'otherTopCourse:'+hc+'|'+band,'gap:'+gb,'st:'+st,'otherTopCourse:'+hc+'|'+band+'|st:'+st])add(t,incident+'|'+key,finish,kado.boat,high.boat);
}
console.log('KADO_CONDITIONAL_DAY',JSON.stringify({date,day}));
}catch(e){console.log('KADO_ERROR',date,e.message)}
}
console.log('KADO_CONDITIONAL_TOTAL',JSON.stringify(totals));
