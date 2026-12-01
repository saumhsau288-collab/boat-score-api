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
const rank=(rows,mode,k)=>{
 if(mode==='baseline')return baseline(rows,18,null);
 const ordered=rows.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat),scores=new Map(rows.map(x=>[x.boat,x.score])),high=ordered[0].score,comb=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){if(new Set([a,b,c]).size!==3)continue;
 let strength=(scores.get(a)+(a===1?18:0))*.56+scores.get(b)*.29+scores.get(c)*.15;
 if(mode==='boat')strength-=k*([0,0,0,0,0,1,2][a]);
 if(mode==='reverse'&&a===ordered[1].boat&&b===ordered[0].boat)strength+=k;
 comb.push({boats:[a,b,c],strength});}
 comb.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
 const main=comb.slice(0,10).map(x=>x.boats),used=new Set(main.map(x=>x.join('-')));
 const upset=comb.filter(x=>scores.get(x.boats[0])<high&&x.boats.slice(1).some(b=>scores.get(b)===high)&&!used.has(x.boats.join('-'))).slice(0,4).map(x=>x.boats);
 for(const x of comb){if(upset.length>=4)break;if(!used.has(x.boats.join('-'))&&!upset.some(p=>p.join('-')===x.boats.join('-'))&&x.boats.slice(1).some(b=>scores.get(b)===high))upset.push(x.boats);}
 return {main,upset,ready:main.length===10&&upset.length===4};};
const train=samples.filter(x=>x.date!=='20261201'),test=samples.filter(x=>x.date==='20261201');
const cohort=xs=>xs.filter(x=>['baseline','boat','reverse'].every(mode=>[0,1,2,4,8].every(k=>rank(x.rows,mode,k).ready)));
const tr=cohort(train),te=cohort(test);
if(!tr.length||!te.length)throw Error('no comparable samples');
function evaluate(xs,mode,k){let main=0,upset=0;for(const x of xs){const p=rank(x.rows,mode,k);main+=Number(p.main.some(v=>v.join('-')===x.actual));upset+=Number(p.upset.some(v=>v.join('-')===x.actual));}return {n:xs.length,main,upset,either:main+upset,rate:100*(main+upset)/xs.length};}
const results=['baseline','boat','reverse'].map(mode=>{const grid=(mode==='baseline'?[0]:[0,1,2,4,8]).map(k=>({k,...evaluate(tr,mode,k)})).sort((a,b)=>b.either-a.either||a.k-b.k);return {mode,training:grid,chosen:grid[0].k,holdout:evaluate(te,mode,grid[0].k)}});
console.log(JSON.stringify({results,excluded:{train:train.length-tr.length,test:test.length-te.length},limitations:'Morning scores replay with fixed bonus18 and no start data; not actual saved yellow predictions. Dec1 holdout exploratory because prior aggregate results were inspected. Individual accident/refund flags unavailable.'},null,2));
