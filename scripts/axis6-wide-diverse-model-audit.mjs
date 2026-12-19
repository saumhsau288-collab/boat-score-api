import assert from 'node:assert/strict';
import {readArchive,id} from './axis6-mode-replay.mjs';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const B=[1,2,3,4,5,6];
const num=(x,min,max)=>x!=null&&String(x).trim()!==''&&typeof x!=='boolean'&&Number.isFinite(+x)&&+x>=min&&+x<=max?+x:null;
function predict(stats){
 if(!Array.isArray(stats)||stats.length!==6||new Set(stats.map(x=>x.boat)).size!==6||!stats.every(x=>B.includes(x.boat)))return null;
 const a=stats.map(x=>({b:x.boat,w:num(x.nationwide?.winRate,.01,10),p:num(x.nationwide?.secondPlaceRate,0,100),q:num(x.nationwide?.thirdPlaceRate,0,100)}));
 if(a.some(x=>x.w===null||x.p===null||x.q===null||x.p>x.q))return null;
 const rank=(x,k)=>a.reduce((s,y)=>s+Math.sign(x[k]-y[k]),0)/5;
 const rows=[];
 for(const x of a)for(const y of a)for(const z of a)if(new Set([x.b,y.b,z.b]).size===3)rows.push({t:[x.b,y.b,z.b],s:rank(x,'w')+rank(y,'p')+rank(z,'q')});
 rows.sort((x,y)=>y.s-x.s||x.t.join('').localeCompare(y.t.join('')));
 const heads=a.slice().sort((x,y)=>y.w-x.w||x.b-y.b);
 return {independent:rows.slice(0,10).map(x=>x.t),fixedHead:rows.filter(x=>x.t[0]===heads[0].b).slice(0,10).map(x=>x.t)};
}
const valid=t=>Array.isArray(t)&&t.length===10&&new Set(t.map(x=>x.join(''))).size===10&&t.every(x=>x.length===3&&new Set(x).size===3&&x.every(b=>B.includes(b)));
function add(o,k,t,y,pay){assert(valid(t));const s=t.reduce((n,x)=>Math.max(n,x[0]!==y[0]?0:x[1]!==y[1]?1:x[2]!==y[2]?2:3),0);const q=o[k]??={n:0,d:[0,0,0,0],paid:0};q.n++;q.d[s]++;if(s===3)q.paid+=pay;}
async function run(read,now){
 const f='./.axis-place-'+randomUUID()+'.mjs';
 const src=readFileSync('worker.js','utf8'), seam='const candidates=[];\n for(const a of values)for(const b of values)for(const c of values)'; assert.equal(src.split(seam).length,2); let patched=src.replace(seam, 'if(__mode){for(const x of values){const i=stats.findIndex(t=>t.boat===x.boat);for(const [j,k] of ["win","racer2","racer3"].entries()){const v=rank(k,i);if(v!==null)x.z[j]+=__mode[j]*v;}}}\n '+seam);
 const scoreSeam='score=a.z[0]+b.z[1]+c.z[2];';const seamAt=patched.indexOf(seam);assert(seamAt>=0);const scoreAt=patched.indexOf(scoreSeam,seamAt);assert(scoreAt>=0);patched=patched.slice(0,scoreAt)+patched.slice(scoreAt).replace(scoreSeam,'score=a.z[0]+b.z[1]+c.z[2]+(__mode?.[3]||0)*((__mode?.[4]===1?Number(c.boat===a.boat+1):__mode?.[4]===2?Number(c.boat===b.boat+1):__mode?.[4]===3?Number(c.boat>Math.min(a.boat,b.boat)&&c.boat<Math.max(a.boat,b.boat)):__mode?.[4]===4?Number(c.boat>Math.max(a.boat,b.boat)):__mode?.[4]===5?Number(c.boat===a.boat-1):Number(c.boat===b.boat-1)));');
 writeFileSync(f,patched+'\nlet __mode=0; export function hybrid(row,mode){__mode=mode;try{return axisNewResearchForecastCore(row,row.date,null,null,false,null,false);}finally{__mode=0;}}\n'+'\nexport {validSavedMorningRecord,axisNewResearchSaved,axisNewResearchSettlement};\n',{flag:'wx',mode:0o600});
 let w;try{w=await import(pathToFileURL(f));}finally{unlinkSync(f);}
 const wideAudit={}; const total={},positionAudit={},trainPair={},trainVenuePair={},venueAudit={},dailyVenue={},rankAudit=Array.from({length:3},()=>Array(6).fill(0)); const cut=Date.parse('2026-12-19T09:39:37.3357644Z');
 for(const d of ['20261218','20261219']){
 const m=await read('morning:'+d),a=await read('result-archive:v1:'+d);assert(m?.date===d&&a?.date===d);
 const day={},coverage={missing:0,excluded:0,unsettled:0,invalid:0};const seen=new Set();
 for(const r of m.records){
 if(!r||!w.validSavedMorningRecord(r,d)||r.collectionPhase!=='morning_08'||new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()!==8){coverage.invalid++;continue;}
 const k=id(r);assert(!seen.has(k));seen.add(k);
 const q=w.axisNewResearchSettlement({order:[1,2,3]},r,a,d,now),v=a.records?.[k];
 if(q.status==='excluded'||v?.excluded===true||v?.excludedBoats?.length||v?.boats?.some(b=>/転覆|フライング|返還|^F$/.test(String(b.status)))){coverage.excluded++;continue;}
 if(q.status!=='settled'||Date.parse(v?.capturedAt)>cut){coverage.unsettled++;continue;}
 const base=w.axisNewResearchSaved(r.morningNewResearch,r,d,'morning',null,null,now),p=predict(r.raceCard?.statsByBoat);
 if(!base||!p){coverage.missing++;continue;}
 const h0=w.hybrid(r,0); if(!h0||JSON.stringify(h0.orders)!==JSON.stringify(base.orders)){coverage.missing++;continue;}
 const variants={base:base.orders}; const ranking=h0.scenarioOrders; assert(Array.isArray(ranking)&&ranking.length===120);
 const heads=[...new Set(p.independent.map(t=>t[0]))]; const winHeads=r.raceCard.statsByBoat.slice().sort((a,b)=>b.nationwide.winRate-a.nationwide.winRate||a.boat-b.boat).map(x=>x.boat);
 for(const n of [1,2,3,4]){const chosen=winHeads.slice(0,n);variants['winTop'+n]=ranking.filter(t=>chosen.includes(t[0])).slice(0,10);}
 variants.independentHeads=ranking.filter(t=>heads.includes(t[0])).slice(0,10);
 const pool=ranking.filter(t=>heads.includes(t[0]));
 for(const minimum of [1,2]){if(heads.length*minimum>10)continue;const chosen=[];for(const head of heads)chosen.push(...pool.filter(t=>t[0]===head).slice(0,minimum));const keys=new Set(chosen.map(t=>t.join('')));for(const t of pool){if(chosen.length===10)break;if(!keys.has(t.join(''))){chosen.push(t);keys.add(t.join(''));}}assert(valid(chosen)&&heads.every(h=>chosen.some(t=>t[0]===h)));variants['preserveHeads'+minimum]=chosen;}
 variants.independentOriginal=p.independent;
 const stats=r.raceCard.statsByBoat;
 const reverse=[];
 const sorted=(key,used)=>stats.filter(x=>!used.includes(x.boat)).sort((a,b)=>b.nationwide[key]-a.nationwide[key]||a.boat-b.boat);
 for(const z of sorted('thirdPlaceRate',[]))for(const y of sorted('secondPlaceRate',[z.boat]))for(const x of sorted('winRate',[z.boat,y.boat]))reverse.push([x.boat,y.boat,z.boat]);
 variants.reverseStrict=reverse.slice(0,10);
 const keys=['winRate','secondPlaceRate','thirdPlaceRate'];
 const ranks=keys.map(k=>new Map(sorted(k,[]).map((x,i)=>[x.boat,i])));
 for(let i=0;i<3;i++)rankAudit[i][ranks[i].get(q.actual[i])]++;
 const baseRank=new Map(ranking.map((t,i)=>[t.join(''),i]));
 for(const weights of [[1,1,1],[2,1,1],[1,2,1],[1,1,2],[3,2,1]]){
 for(const mix of [0,.5,1,2,4]){
 const score=t=>t.reduce((s,b,i)=>s+weights[i]*ranks[i].get(b),0)+mix*baseRank.get(t.join(''))/20;
 variants['joint_'+weights.join('')+'_mix'+mix]=reverse.slice().sort((a,b)=>score(a)-score(b)||baseRank.get(a.join(''))-baseRank.get(b.join(''))).slice(0,10);
 }}

 for(const [nz,ny,nx] of [[2,2,3],[2,3,2],[3,2,2],[3,3,2],[4,2,2]]){
 const picks=[];
 for(const z of sorted('thirdPlaceRate',[]).slice(0,nz))for(const y of sorted('secondPlaceRate',[z.boat]).slice(0,ny))for(const x of sorted('winRate',[z.boat,y.boat]).slice(0,nx))picks.push([x.boat,y.boat,z.boat]);
 const keys=new Set(picks.map(t=>t.join('')));
 variants['reverse_'+nz+ny+nx]=picks.concat(reverse.filter(t=>!keys.has(t.join('')))).slice(0,10);
 }
 for(const strength of [.4,.5,.6,.7,.8,1,1.2])for(const second of [0,.15,.3]){const h=w.hybrid(r,[0,second,0,strength,4]);assert(h&&h.scenarioOrders?.length===120);const pool=h.scenarioOrders.filter(t=>heads.includes(t[0]));const chosen=heads.map(head=>pool.find(t=>t[0]===head));const keys=new Set(chosen.map(t=>t.join('')));for(const t of pool){if(chosen.length===10)break;if(!keys.has(t.join(''))){chosen.push(t);keys.add(t.join(''));}}assert(valid(chosen)&&heads.every(h=>chosen.some(t=>t[0]===h)));variants['outer'+strength+'_second'+second]=chosen;}

 for(const type of [1,2,3,4,5,6])for(const strength of [.15,.3,.6]){const h=w.hybrid(r,[0,0,0,strength,type]);assert(h&&h.scenarioOrders?.length===120);const pool=h.scenarioOrders.filter(t=>heads.includes(t[0]));const chosen=heads.map(head=>pool.find(t=>t[0]===head));const keys=new Set(chosen.map(t=>t.join('')));for(const t of pool){if(chosen.length===10)break;if(!keys.has(t.join(''))){chosen.push(t);keys.add(t.join(''));}}assert(valid(chosen));variants['position'+type+'_boost'+strength]=chosen;}

 for(const second of [0,.25,.5])for(const third of [0,.25,.5]){const h=w.hybrid(r,[0,second,third]);assert(h&&h.scenarioOrders?.length===120);const pool=h.scenarioOrders.filter(t=>heads.includes(t[0]));for(const spread of [false,true]){const chosen=heads.map(head=>pool.find(t=>t[0]===head));const keys=new Set(chosen.map(t=>t.join('')));const pairs=new Set(chosen.map(t=>t.slice(0,2).join('')));while(chosen.length<10){const remaining=pool.filter(t=>!keys.has(t.join('')));const t=spread?(remaining.find(t=>!pairs.has(t.slice(0,2).join('')))||remaining[0]):remaining[0];chosen.push(t);keys.add(t.join(''));pairs.add(t.slice(0,2).join(''));}assert(valid(chosen)&&heads.every(h=>chosen.some(t=>t[0]===h)));variants['keep_p'+second+'_q'+third+'_spread'+Number(spread)]=chosen;}}

 const [aa,bb,cc]=q.actual;
 const pair=aa+'-'+bb; const pa=positionAudit[pair]??={n:0,third:{}};pa.n++;pa.third[cc]=(pa.third[cc]||0)+1;
 const venue=String(r.venueCode??r.jcd??r.venue??k.split(':')[0]);
 const vt=venueAudit[venue]??={};
 if(d==='20261218'){for(const [store,key] of [[trainPair,pair],[trainVenuePair,venue+'|'+pair]]){const a=store[key]??={n:0,third:{}};a.n++;a.third[cc]=(a.third[cc]||0)+1;}}
 if(d==='20261219'){
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 for(const shrink of [4,8,16])for(const strength of [1,3,6,10])for(const local of [false,true]){
 const score=t=>{const key=t[0]+'-'+t[1],g=trainPair[key],v=local?trainVenuePair[venue+'|'+key]:null;const p=((g?.third[t[2]]||0)+shrink/4)/((g?.n||0)+shrink);const q=((v?.third[t[2]]||0)+shrink*p)/((v?.n||0)+shrink);return br.get(t.join(''))-strength*Math.log(q/.25);};
 variants['conditional_'+shrink+'_'+strength+'_'+Number(local)]=ranking.slice().sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,10);
 }}
 if(d==='20261219'){
 const counts=new Map();for(const t of base.orders){const k=t.slice(0,2).join('-');counts.set(k,(counts.get(k)||0)+1);}
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const rates=new Map(r.raceCard.statsByBoat.map(x=>[x.boat,Number(x.nationwide.thirdPlaceRate)]));
 for(const strength of [0,1,3,6,10])for(const rate of [0,0.05,0.15,0.3]){
 const picks=[];
 for(const [key,n] of counts){
 const g=trainPair[key];
 const score=t=>br.get(t.join(''))-strength*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25)-rate*rates.get(t[2]);
 picks.push(...ranking.filter(t=>t.slice(0,2).join('-')===key).sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,n));
 }
 assert(valid(picks));for(const [key,n] of counts)assert.equal(picks.filter(t=>t.slice(0,2).join('-')===key).length,n);
 if(strength===0&&rate===0)assert.deepEqual(picks.map(t=>t.join('')).sort(),base.orders.map(t=>t.join('')).sort());
 variants['fixedPairThird_'+strength+'_'+rate]=picks;
 }
 }
 if(d==='20261219'){
 const counts=new Map();for(const t of base.orders)counts.set(t[0],(counts.get(t[0])||0)+1);
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const rates=new Map(r.raceCard.statsByBoat.map(x=>[x.boat,Number(x.nationwide.secondPlaceRate)]));
 for(const second of [0,.05,.15,.3])for(const pairWeight of [0,1,3,6])for(const third of [0,3]){
 const picks=[];
 for(const [head,n] of counts){
 const headN=Object.entries(trainPair).filter(([k])=>k.startsWith(head+'-')).reduce((s,[k,v])=>s+v.n,0);
 const score=t=>{const g=trainPair[t[0]+'-'+t[1]];return br.get(t.join(''))-second*rates.get(t[1])-pairWeight*Math.log(((g?.n||0)+2)/(headN+10)/.2)-third*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 picks.push(...ranking.filter(t=>t[0]===head).sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,n));
 }
 assert(valid(picks));for(const [head,n] of counts)assert.equal(picks.filter(t=>t[0]===head).length,n);
 if(!second&&!pairWeight&&!third)assert.deepEqual(picks.map(t=>t.join('')).sort(),base.orders.map(t=>t.join('')).sort());
 variants['fixedHeadSecond_'+second+'_'+pairWeight+'_'+third]=picks;
 }
 }
 if(d==='20261219'){
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const wins=new Map(r.raceCard.statsByBoat.map(x=>[x.boat,Number(x.nationwide.winRate)]));
 for(const win of [0,1,2,4,8])for(const pairWeight of [0,3,6])for(const third of [0,3]){
 const score=t=>{const g=trainPair[t[0]+'-'+t[1]];const headN=Object.entries(trainPair).filter(([k])=>k.startsWith(t[0]+'-')).reduce((s,[k,v])=>s+v.n,0);return br.get(t.join(''))-win*wins.get(t[0])-pairWeight*Math.log(((g?.n||0)+2)/(headN+10)/.2)-third*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 const picks=ranking.slice().sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,10);
 assert(valid(picks));if(!win&&!pairWeight&&!third)assert.deepEqual(picks,base.orders);
 variants['freeHeadWin_'+win+'_'+pairWeight+'_'+third]=picks;
 }
 }
 if(d==='20261219'){
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const wins=new Map(r.raceCard.statsByBoat.map(x=>[x.boat,Number(x.nationwide.winRate)]));
 for(const size of [18,19,20]){
 const pool=ranking.slice(0,size);
 const key='widePool_'+size;const m=wideAudit[key]??={n:0,hits:0,baseHits:0};m.n++;m.hits+=Number(pool.some(t=>t.join('')===q.actual.join('')));m.baseHits+=Number(base.orders.some(t=>t.join('')===q.actual.join('')));
 for(const win of [0,1,2,4])for(const pairWeight of [0,3,6])for(const third of [0,3,6]){
 const score=t=>{const g=trainPair[t[0]+'-'+t[1]];const headN=Object.entries(trainPair).filter(([k])=>k.startsWith(t[0]+'-')).reduce((s,[k,v])=>s+v.n,0);return br.get(t.join(''))-win*wins.get(t[0])-pairWeight*Math.log(((g?.n||0)+2)/(headN+10)/.2)-third*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 const picks=pool.slice().sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,10);assert(valid(picks));
 variants['wideReduce_'+size+'_'+win+'_'+pairWeight+'_'+third]=picks;
 }
 }
 }
 if(d==='20261219'){
 const pool=ranking.slice(0,20), chosen=variants.wideReduce_20_0_0_3;
 const key=t=>t.join('');const actual=key(q.actual);
 if(pool.some(t=>key(t)===actual)&&!chosen.some(t=>key(t)===actual)){
 const stats=r.raceCard.statsByBoat;
 const ranks= ['winRate','secondPlaceRate','thirdPlaceRate'].map((k,i)=>stats.slice().sort((a,b)=>b.nationwide[k]-a.nationwide[k]||a.boat-b.boat).findIndex(x=>x.boat===q.actual[i])+1);
 const g=trainPair[q.actual.slice(0,2).join('-')];
 console.log('WIDE_MISS',JSON.stringify({date:d,venue,race:id(r),actual:q.actual,baseRank:ranking.findIndex(t=>key(t)===actual)+1,ranks,trainPair:g??null,chosen,removed:pool.filter(t=>!chosen.some(x=>key(x)===key(t))),payout:q.payout}));
 }
 }
 if(d==='20261219'){
 const pool=ranking.slice(0,20),br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const stats=r.raceCard.statsByBoat;
 const wr=new Map(stats.slice().sort((a,b)=>b.nationwide.winRate-a.nationwide.winRate||a.boat-b.boat).map((x,i)=>[x.boat,i]));
 const score=t=>{const g=trainPair[t[0]+'-'+t[1]];return br.get(t.join(''))-3*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 const sorted=pool.slice().sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join('')));
 for(const headLimit of [1,2,3])for(const maxRank of [1,2,3])for(const pairCap of [2,3,4]){
 const picks=[],keys=new Set(),counts=new Map();
 const addPick=t=>{if(!t||keys.has(t.join(''))||picks.length>=10)return;keys.add(t.join(''));picks.push(t);const k=t.slice(0,2).join('-');counts.set(k,(counts.get(k)||0)+1);};
 const heads=[...new Set(sorted.map(t=>t[0]))].filter(b=>wr.get(b)<maxRank);
 for(const h of heads)for(const t of sorted.filter(t=>t[0]===h).slice(0,headLimit))addPick(t);
 for(const t of sorted)if((counts.get(t.slice(0,2).join('-'))||0)<pairCap)addPick(t);
 for(const t of sorted)addPick(t);
 assert(valid(picks));variants['wideDiverse_'+headLimit+'_'+maxRank+'_'+pairCap]=picks;
 }
 }
 if(d==='20261219'){
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 const rates=new Map(stats.map(x=>[x.boat,x.nationwide]));
 for(const mix of [0,.25,.5,1,2])for(const conditional of [0,1,3,6]){
 const score=t=>{const a=rates.get(t[0]),b=rates.get(t[1]),c=rates.get(t[2]),g=trainPair[t[0]+'-'+t[1]];
 return br.get(t.join(''))-mix*(a.winRate*10+b.secondPlaceRate+c.thirdPlaceRate)/3-conditional*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 for(const size of [20,120]){
 const picks=ranking.slice(0,size).sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join(''))).slice(0,10);
 variants['rateCompare_'+size+'_'+mix+'_'+conditional]=picks;
 }
 }
 }
 if(d==='20261219'){
 const chosen=variants.wideDiverse_1_2_3, actual=q.actual, pool=ranking.slice(0,20);
 if(chosen.some(t=>t[0]===actual[0])&&!chosen.some(t=>t[0]===actual[0]&&t[1]===actual[1])){
 console.log('SECOND_MISS',JSON.stringify({venue,race:k,actual,secondRank:ranks[1].get(actual[1])+1,headRank:ranks[0].get(actual[0])+1,pairInPool:pool.some(t=>t[0]===actual[0]&&t[1]===actual[1]),actualInPool:pool.some(t=>t.join('')===actual.join('')),chosen,pool}));
 }
 const br=new Map(ranking.map((t,i)=>[t.join(''),i]));
 for(const second of [0,.05,.15,.3])for(const pairWeight of [0,2,4,6])for(const spread of [2,3,4]){
 const score=t=>{const g=trainPair[t[0]+'-'+t[1]],hn=Object.entries(trainPair).filter(([k])=>k.startsWith(t[0]+'-')).reduce((s,[k,v])=>s+v.n,0);return br.get(t.join(''))-second*Number(stats.find(x=>x.boat===t[1]).nationwide.secondPlaceRate)-pairWeight*Math.log(((g?.n||0)+2)/(hn+10)/.2)-3*Math.log(((g?.third[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
 const sorted=pool.slice().sort((a,b)=>score(a)-score(b)||br.get(a.join(''))-br.get(b.join('')));
 const picks=[],keys=new Set(),counts=new Map();const put=t=>{if(!t||picks.length>=10||keys.has(t.join('')))return;keys.add(t.join(''));picks.push(t);const k=t.slice(0,2).join('-');counts.set(k,(counts.get(k)||0)+1);};
 for(const h of [...new Set(sorted.map(t=>t[0]))].filter(b=>ranks[0].get(b)<2))put(sorted.find(t=>t[0]===h));
 for(const t of sorted)if((counts.get(t.slice(0,2).join('-'))||0)<spread)put(t);
 for(const t of sorted)put(t);
 assert(valid(picks));variants['secondDiverse_'+second+'_'+pairWeight+'_'+spread]=picks;
 }
 }
 const dv=(dailyVenue[d]??={})[venue]??={};
 for(const strength of [.25,.5,1,2])for(const type of [1,2,3,4,5,6]){
 const h=w.hybrid(r,[0,0,0,strength,type]);assert(h?.scenarioOrders?.length===120);
 variants['basePosition'+type+'_'+strength]=h.scenarioOrders.slice(0,10);
 }
 for(const [name,t] of Object.entries(variants))if(name==='base'||name.startsWith('basePosition')){add(vt,name,t,q.actual,q.payout);add(dv,name,t,q.actual,q.payout);}
 const actualHead=q.actual[0]; console.log('HEAD_COVERAGE',JSON.stringify({d,base:[...new Set(base.orders.map(t=>t[0]))].length,independent:heads.length,actualInIndependent:heads.includes(actualHead)}));
 for(const [k,t] of Object.entries(variants)){add(day,k,t,q.actual,q.payout);add(total,k,t,q.actual,q.payout);}
 }
 console.log('PLACE_DAY',JSON.stringify({d,coverage,day}));
 }
 const model={version:'axis6-wide-diverse-pair-v1',trainingDate:'20261218',n:Object.values(trainPair).reduce((sum,x)=>sum+x.n,0),pairs:trainPair};
 assert(model.n>0);for(const [key,g] of Object.entries(model.pairs)){assert.equal(Object.values(g.third).reduce((a,b)=>a+b,0),g.n);assert(key.split('-').length===2);}
 const modelPath=process.env.AXIS6_PAIR_MODEL_OUT||'axis6-wide-diverse-pair-model.json';
 writeFileSync(modelPath,JSON.stringify(model,null,2)+'\n',{flag:'wx'});
 console.log('PAIR_MODEL_SAVED',JSON.stringify({path:modelPath,n:model.n,trainingDate:model.trainingDate}));
 const train=dailyVenue['20261218'],test=dailyVenue['20261219'];const report={};for(const min of [5,8,10])for(const gain of [1,2,3]){const out={n:0,hits:0,paid:0,baseHits:0,basePaid:0,selected:{}};for(const [venue,v] of Object.entries(test)){const a=train[venue];let key='base';if(a?.base.n>=min){const best=Object.keys(a).sort((x,y)=>a[y].d[3]-a[x].d[3]||x.localeCompare(y))[0];if(a[best].d[3]-a.base.d[3]>=gain)key=best;}const q=v[key];out.n+=q.n;out.hits+=q.d[3];out.paid+=q.paid;out.baseHits+=v.base.d[3];out.basePaid+=v.base.paid;out.selected[venue]=key;}report[min+'_'+gain]=out;}console.log('HOLDOUT',JSON.stringify(report));console.log('POSITION_AUDIT',JSON.stringify(positionAudit));console.log('VENUE_AUDIT',JSON.stringify(venueAudit));console.log('RANK_AUDIT',JSON.stringify(rankAudit)); console.log('WIDE_AUDIT',JSON.stringify(wideAudit)); console.log('PLACE_TOTAL',JSON.stringify(total));
}
if(process.argv[2]==='--self-test'){const p=predict(B.map(b=>({boat:b,nationwide:{winRate:8-b/2,secondPlaceRate:60-b,thirdPlaceRate:80-b}})));assert(valid(p.independent)&&valid(p.fixedHead));assert(p.fixedHead.every(t=>t[0]===1));console.log('PLACE_TEST ok');}
else if(process.argv[2]==='--audit')await readArchive(run);
else throw Error('Use --self-test or --audit');
