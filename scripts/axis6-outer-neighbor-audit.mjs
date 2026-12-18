import {worker,card,day,id,settle,fit,distribution,rerank,selections,readArchive} from './axis6-mode-replay.mjs';
import {anchorTrial,tallyAnchor} from './axis6-outer-neighbor-anchor.mjs';
const w=await worker(),key=o=>o.join('');
await readArchive(async(read,now)=>{
 const train=[],rows=[],coverage={};
 let models;
 for(let t=Date.UTC(2026,10,30);t<=Date.UTC(2026,11,22);t+=86400000){
  const date=new Date(t).toISOString().slice(0,10).replaceAll('-','');
  if(date>day(now))break;
  const cache=new Map(),get=k=>{if(!cache.has(k))cache.set(k,read(k));return cache.get(k)};
  const m=await get('morning:'+date),records=m?.date===date&&Array.isArray(m.records)?m.records:[];
  const counts=new Map();for(const r of records)if(r)counts.set(id(r),(counts.get(id(r))||0)+1);
  const valid=records.filter(r=>r&&counts.get(id(r))===1&&w.validSavedMorningRecord(r,date)&&r.collectionPhase==='morning_08'&&Date.parse(r.capturedAt)<=now&&new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()===8);
  if(date<='20261213'){
   const archive=await get('result-archive:v1:'+date);
   for(const r of valid){const c=card(r),q=settle(w,r,archive,now);if(c&&q.status==='settled')train.push({date,c,actual:q.actual,payout:q.payout});}
   continue;
  }
  if(date<'20261216')continue;
  models??={upset:fit(train,0),chaos:fit(train,2000)};
  const cov=coverage[date]={input:valid.length,prepared:0,settled:0,missingRank:0};
  const {labels,eligible}=await selections(w,records,date,get,cov),prepared=[];
  for(const r of valid){
   const categorySet=labels.get(id(r));if(categorySet?.size!==1||!eligible.has(id(r)))continue;
   const category=[...categorySet][0],model=models[category],c=card(r);if(!model||!c)continue;
   const rank=r.rankedScores?.map(x=>x.boat);
   if(rank?.length!==6||new Set(rank).size!==6||!rank.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){cov.missingRank++;continue;}
   const {p,scores}=w.replay(r);if(!p||scores?.length!==120)continue;
   if(date>='20261218'){const s=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning');if(!s||JSON.stringify(s.orders)!==JSON.stringify(p.orders))continue;}
   const rr=rerank(c,scores,model),mass=distribution(c,model);
   const ordered=scores.map((x,i)=>({...x,i,value:.45*x.score+.55*mass.get(key(x.order))})).sort((a,b)=>b.value-a.value||a.i-b.i);
   const trial=anchorTrial({scores:ordered,rank,baseline:category==='upset'?rr.primary:rr.third,category});
   prepared.push({r,trial,rank});cov.prepared++;
  }
  const archive=await get('result-archive:v1:'+date);
  for(const {r,trial,rank} of prepared){const q=settle(w,r,archive,now);if(q.status==='settled'){cov.settled++;rows.push({...q,trial,rank,date,venue:r.venue});}}
 }
 console.log('OUTER_COVERAGE '+JSON.stringify({train:train.length,coverage,entry:'boat-number proxy',baseline:'upset mix0; chaos third2000'}));
 function returns(rs){
 const out={};
 for(const r of rs){
  if(!Number.isFinite(r.payout)||r.payout<0)throw Error('Invalid payout');
  const actual=key(r.actual);
  for(const [name,tickets] of Object.entries(r.trial.variants)){
   if(!tickets)continue;
   const k=r.trial.category+':'+name;
   const a=out[k]??={n:0,stake:0,baseHits:0,hits:0,baseReturn:0,returned:0};
   a.n++;a.stake+=1000;
   if(r.trial.base.has(actual)){a.baseHits++;a.baseReturn+=r.payout;}
   if(tickets.has(actual)){a.hits++;a.returned+=r.payout;}
  }
 }
 for(const a of Object.values(out)){
  a.baseROI=100*a.baseReturn/a.stake;a.roi=100*a.returned/a.stake;
  a.baseNet=a.baseReturn-a.stake;a.net=a.returned-a.stake;
  a.averageHit=a.hits?a.returned/a.hits:null;
 }
 return out;
 }
 console.log('OUTER_ROI '+JSON.stringify(returns(rows)));
 for(const venue of new Set(rows.map(r=>r.venue)))console.log('OUTER_ROI_VENUE '+JSON.stringify({venue,table:returns(rows.filter(r=>r.venue===venue))}));
 for(const date of new Set(rows.map(r=>r.date)))console.log('OUTER_ROI_DAY '+JSON.stringify({date,table:returns(rows.filter(r=>r.date===date))}));
 for(const category of ['upset','chaos']){
 const rs=rows.filter(r=>r.trial.category===category);
 for(const band of [0,2000,3000,5000]){
 const a=rs.filter(r=>r.payout>=band),matrix=Array.from({length:6},()=>[0,0,0]),patterns={};
 for(const r of a){
 const ranks=r.actual.map(b=>r.rank.indexOf(b)+1);
 if(ranks.some(x=>x<1))throw Error('missing rank');
 ranks.forEach((x,i)=>matrix[x-1][i]++);
 const k=ranks.join('-');patterns[k]=(patterns[k]||0)+1;
 }
 console.log('OUTER_RANK_FINISH '+JSON.stringify({category,band,n:a.length,matrix,patterns:Object.entries(patterns).sort((a,b)=>b[1]-a[1])}));
 }
 }
 for(const category of ['upset','chaos'])for(const count of [1,2,3,4]){
 const rs=rows.filter(r=>r.trial.category===category);
 let hits=0,returned=0,stake=0;
 for(const r of rs){
 const [a,b]=r.rank;
 const tickets=[];
 for(const [x,y] of [[a,b],[b,a]]){
 const others=r.rank.slice(2).sort((u,v)=>{
 const score=z=> (z===x+1?3:0)+(z===y+1?3:0)+(Math.abs(z-x)===1?1:0)+(Math.abs(z-y)===1?1:0);
 return score(v)-score(u)||r.rank.indexOf(u)-r.rank.indexOf(v);
 });
 for(const z of others.slice(0,count))tickets.push(key([x,y,z]));
 }
 stake+=tickets.length*100;
 if(tickets.includes(key(r.actual))){hits++;returned+=r.payout;}
 }
 console.log('TOP2_POSITION '+JSON.stringify({category,thirdCandidates:count,n:rs.length,hits,stake,returned,roi:stake?100*returned/stake:null}));
 }
 for(const category of ['upset','chaos'])for(const alternate of [false,true]){
 const rs=rows.filter(r=>r.trial.category===category);
 const heads=category==='upset'?[1,2,4,3,5,6]:[1,alternate?4:3,alternate?3:4,2,5,6];
 const seconds=category==='upset'?[2,3,4,1,6,5]:[2,5,3,4,1,6];
 let hits=0,returned=0,baseHits=0,baseReturn=0;
 for(const r of rs){
 const candidates=[];
 for(const x of r.rank)for(const y of r.rank)if(x!==y){
 const hi=heads.indexOf(r.rank.indexOf(x)+1),si=seconds.indexOf(r.rank.indexOf(y)+1);
 const others=r.rank.filter(z=>z!==x&&z!==y).sort((u,v)=>{
 const score=z=>3*(+(z===x+1)+ +(z===y+1))+(+(Math.abs(z-x)===1)+ +(Math.abs(z-y)===1));
 return score(v)-score(u)||r.rank.indexOf(u)-r.rank.indexOf(v);
 });
 others.forEach((z,ti)=>candidates.push({k:key([x,y,z]),tier:hi<2&&si<2?0:1,score:hi+si+ti,ti,hi,si}));
 }
 candidates.sort((a,b)=>a.tier-b.tier||a.score-b.score||a.ti-b.ti||a.hi-b.hi||a.si-b.si);
 const picks=new Set(candidates.slice(0,10).map(x=>x.k));
 if(picks.size!==10)throw Error('invalid ten picks');
 const actual=key(r.actual);
 if(picks.has(actual)){hits++;returned+=r.payout;}
 if(r.trial.base.has(actual)){baseHits++;baseReturn+=r.payout;}
 }
 console.log('FINISH_TOP2_TEN '+JSON.stringify({category,alternate,n:rs.length,hits,returned,stake:rs.length*1000,baseHits,baseReturn,scope:'retrospective same-sample rank selection; boat-number position proxy'}));
 }
 console.log('OUTER_TOTAL '+JSON.stringify(tallyAnchor(rows)));
 for(const date of new Set(rows.map(r=>r.date)))console.log('OUTER_DAY '+JSON.stringify({date,table:tallyAnchor(rows.filter(r=>r.date===date))}));
 for(const venue of new Set(rows.map(r=>r.venue)))console.log('OUTER_VENUE '+JSON.stringify({venue,table:tallyAnchor(rows.filter(r=>r.venue===venue))}));
 for(const category of ['upset','chaos'])for(const i of [0,1]){
  const a=rows.filter(r=>r.trial.category===category&&r.rank[i]<6);
  console.log('OUTER_RATE '+JSON.stringify({category,rank:i+1,n:a.length,first:a.filter(r=>r.actual[0]===r.rank[i]+1).length,top2:a.filter(r=>r.actual.slice(0,2).includes(r.rank[i]+1)).length,top3:a.filter(r=>r.actual.includes(r.rank[i]+1)).length}));
 }
});
