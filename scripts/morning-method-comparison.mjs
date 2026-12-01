import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const start=source.indexOf('function rankServerYellowTrifectaCandidates('),end=source.indexOf('\nfunction rankTrifectaCandidates(',start);
if(start<0||end<0)throw Error('ranking source missing');
const baseline=vm.runInNewContext(source.slice(start,end)+'\nrankServerYellowTrifectaCandidates');
const base='https://boat-score-2-preview.saumh-sau-288.workers.dev';
const get=async(p,d)=>{const r=await fetch(base+'/api/research/'+p+'?date='+d);if(!r.ok)throw Error(p+' '+r.status);return r.json()};
const valid=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const samples=[];
for(const date of ['20261129','20261130','20261201']){
 const [m,r]=await Promise.all([get('morning-records',date),get('result-archive',date)]);
 const seen=new Set();
 for(const x of m.records||[]){const id=x.venue+':'+x.race,y=r.records?.[id],rows=x.rankedScores;
 if(seen.has(id)||x.date!==date||y?.date!==date||y?.venue!==x.venue||y?.race!==x.race||y?.verified!==true||!valid(y.finishOrder)||!Array.isArray(rows)||!valid(rows.map(z=>z.boat))||!rows.every(z=>Number.isFinite(z.score))||!(Date.parse(x.capturedAt)<Date.parse(x.deadlineAt)))continue;
 seen.add(id);samples.push({date,rows,actual:y.finishOrder.slice(0,3).join('-')});}}
// Use the exact production candidate selection, changing only combination strength.
const original=source.slice(start,end);
const marker='-boatPenalty*(a===6?2:a===5?1:0)';
if(!original.includes(marker))throw Error('strength marker missing');
const experimental=vm.runInNewContext(original.replace('boatPenalty=0){','boatPenalty=0,one=0,adj=0){').replace(marker,marker+'+one*(a===1?1:b===1?.6:c===1?.3:0)+adj*((b>1&&scores.get(b)-scores.get(b-1)>5?1:0)+(c>1&&scores.get(c)-scores.get(c-1)>5?1:0))')+'\nrankServerYellowTrifectaCandidates');
const rank=(rows,mode,k)=>mode==='baseline'?baseline(rows,18,null,0):mode==='B'?baseline(rows,18,null,8):experimental(rows,18,null,8,mode==='one'||mode==='combined'?k:0,mode==='adjacent'||mode==='combined'?k:0);
const rank4=vm.runInNewContext(original.replace('boatPenalty=0){','boatPenalty=0,gap=3,boost=0){').replace(marker,marker+'+(c===rows.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat)[3].boat&&rows.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat)[2].score-scores.get(c)<=gap?boost:0)')+'\nrankServerYellowTrifectaCandidates');
const train=samples.filter(x=>x.date!=='20261201'),test=samples.filter(x=>x.date==='20261201');
const cohort=xs=>xs.filter(x=>['baseline','B','one','adjacent','combined'].every(mode=>[0,1,2,4,8].every(k=>rank(x.rows,mode,k).ready)));
const tr=cohort(train),te=cohort(test);
if(!tr.length||!te.length)throw Error('no comparable samples');
function evaluate(xs,mode,k){let main=0,upset=0;for(const x of xs){const p=rank(x.rows,mode,k);main+=Number(p.main.some(v=>v.join('-')===x.actual));upset+=Number(p.upset.some(v=>v.join('-')===x.actual));}return {n:xs.length,main,upset,either:main+upset,rate:100*(main+upset)/xs.length};}
const results=['baseline','B','one','adjacent','combined'].map(mode=>{const grid=(['baseline','B'].includes(mode)?[0]:[0,1,2,4,8]).map(k=>({k,...evaluate(tr,mode,k)})).sort((a,b)=>b.either-a.either||a.k-b.k);return {mode,training:grid,chosen:grid[0].k,holdout:evaluate(te,mode,grid[0].k)}});
console.log(JSON.stringify({results,excluded:{train:train.length-tr.length,test:test.length-te.length},limitations:'Morning scores replay with fixed bonus18 and no start data; not actual saved yellow predictions. Dec1 holdout exploratory because prior aggregate results were inspected. Individual accident/refund flags unavailable.'},null,2));

const grid4=[1,3,5].flatMap(gap=>[0,1,2,4,8].map(boost=>({gap,boost})));
const ready4=x=>grid4.every(p=>rank4(x.rows,18,null,8,p.gap,p.boost).ready)&&baseline(x.rows,18,null,8).ready;
const t4=train.filter(ready4),h4=test.filter(ready4);
function eval4(xs,gap,boost){let main=0,upset=0;for(const x of xs){const p=rank4(x.rows,18,null,8,gap,boost);main+=Number(p.main.some(v=>v.join('-')===x.actual));upset+=Number(p.upset.some(v=>v.join('-')===x.actual));}return {n:xs.length,main,upset,either:main+upset,rate:xs.length?100*(main+upset)/xs.length:null};}
if(!t4.length||!h4.length)throw Error('no rank4 cohort');
const ranked4=grid4.map(p=>({...p,...eval4(t4,p.gap,p.boost)})).sort((a,b)=>b.either-a.either||a.boost-b.boost||a.gap-b.gap);
const best4=ranked4[0];
console.log('RANK4_COMPARISON '+JSON.stringify({training:ranked4,baseline:eval4(h4,3,0),chosen:{gap:best4.gap,boost:best4.boost,...eval4(h4,best4.gap,best4.boost)},excluded:{train:train.length-t4.length,test:test.length-h4.length},limitations:'Exploratory morning replay; no start data; same previously inspected dates; not saved yellow predictions.'}));
