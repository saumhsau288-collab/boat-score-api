// Fixed all_train coefficients: 541 complete pre-20261211 races, run 52658907686.
// No live retraining, odds or race results are used for selection.
export const FAVORITE46_VERSION='axis6_favorite_4_6_frozen_v1';
export const FAVORITE46_START='20261231';
export const FAVORITE46_THRESHOLDS=Object.freeze({four:.608,six:.43});
const W=[1.7354910397406187,0.2747528067532168,-0.03993659952254747,-0.41529838944972336,-0.5056120187723522,-1.0493968387492407,0.20498013452352648,0.17783786196239704,0.10560270181396142,0.1262175775974306,0.12492839967452529,0.11535061783074416,0.5495760838255467,0.3983312362425318,0.22197879533540993,-0.1583023761693682,-0.39411653348394543,-0.6174672057502201,0.2268784378540845,0.09864266517793364,-0.04260391372282662,0.20482704435132099,0.06646527365780337,0.05977683003134009,0.20470223048410904,0.16137934098535447,0.06842385164380999,0.05885015912261906,-0.047601758188638675,-0.4457538240473137,0.13882189477726842,0.1196858919990781,-0.06034493490540352,0.211230288074506,0.011769042759770917,0.031566643960099075];
const FIELDS=['national','local','top2','top3','motor','averageST'];
const orders=[];
for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let c=0;c<6;c++)if(a!==b&&a!==c&&b!==c)orders.push([a,b,c]);
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
export function favorite46Forecast(rows){
 if(!six(rows?.map(r=>r.boat)))return null;
 const sorted=rows.slice().sort((a,b)=>a.boat-b.boat);
 if(!sorted.every(b=>FIELDS.every((k,i)=>typeof b[k]==='number'&&Number.isFinite(b[k])&&(i===2||i===3?b[k]>=0:b[k]>0))))return null;
 const matrix=sorted.map(b=>FIELDS.map((k,i)=>i===5?-b[k]:b[k]));
 const mu=FIELDS.map((_,i)=>matrix.reduce((s,b)=>s+b[i],0)/6);
 const sd=FIELDS.map((_,i)=>Math.sqrt(matrix.reduce((s,b)=>s+(b[i]-mu[i])**2,0)/6));
 const features=matrix.map((b,j)=>[...Array.from({length:6},(_,i)=>+(i===j)),...b.map((v,i)=>Math.max(-3,Math.min(3,(v-mu[i])/(sd[i]>1e-9?sd[i]:1))))]);
 const ranked=orders.map((o,j)=>({j,order:o.map(v=>v+1),logit:o.reduce((s,b,k)=>s+features[b].reduce((q,v,i)=>q+v*W[k*12+i],0),0)})).sort((a,b)=>b.logit-a.logit||a.j-b.j);
 const denom=ranked.reduce((s,r)=>s+Math.exp(r.logit-ranked[0].logit),0);
 const top=ranked.slice(0,10).map(r=>Math.exp(r.logit-ranked[0].logit)/denom);
 const sum=n=>top.slice(0,n).reduce((s,p)=>s+p,0);
 return {orders:ranked.slice(0,10).map(r=>r.order),fit4:sum(4)/sum(10),mass6:sum(6)};
}
export function favorite46FromRecord(r){
 const roster=r?.raceCard?.racers,stats=r?.raceCard?.statsByBoat;
 if(!six(roster?.map(v=>v.boat))||!six(stats?.map(v=>v.boat))||!roster.every(v=>/^\d{4}$/.test(String(v.racerId))))return null;
 return favorite46Forecast(stats.map(t=>({boat:t.boat,national:t.nationwide?.winRate,local:t.local?.winRate,top2:t.nationwide?.secondPlaceRate,top3:t.nationwide?.thirdPlaceRate,motor:t.motor?.secondPlaceRate,averageST:t.averageST})));
}
export function favorite46Select(records,date,now,verified){
 const counts=new Map();for(const r of records){const k=r.venue+':'+r.race;counts.set(k,(counts.get(k)||0)+1);}
 const candidates=[];
 for(const r of records){
  if(counts.get(r.venue+':'+r.race)!==1||!verified(r,date,now)||!(Date.parse(r.capturedAt)<=now&&now<Date.parse(r.deadlineAt)))continue;
  const p=favorite46FromRecord(r);if(!p)continue;
  candidates.push({venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,...p});
 }
 const group=(n,key,min)=>candidates.filter(p=>p[key]>=min).sort((a,b)=>b[key]-a[key]||a.venue-b.venue||a.race-b.race).slice(0,20).map(({orders,fit4,mass6,...p})=>({...p,score:key==='fit4'?fit4:mass6,orders:orders.slice(0,n)}));
 return {eligible:candidates.length,groups:{four:group(4,'fit4',FAVORITE46_THRESHOLDS.four),six:group(6,'mass6',FAVORITE46_THRESHOLDS.six)}};
}

// Independent prospective study; existing 4/6 selection and orders remain unchanged.
export const FAVORITE46_RESEARCH_VERSION='axis6_favorite_4_6_role_shadow_v1';
export function buildFavorite46Research(plan,records){
 const groups={four02:[],four01:[],sixRank1:[]},counts={four:0,six:0,missingFour:0,missingSix:0};
 const index=new Map();for(const r of records){const k=r.venue+':'+r.race;index.set(k,index.has(k)?null:r);}
 for(const cat of ['four','six']){
  const n=cat==='four'?4:6;const list=plan?.groups?.[cat];if(!Array.isArray(list))return null;
  counts[cat]=list.length;
  for(const p of list){
   const r=index.get(p.venue+':'+p.race),rank=r?.rankedScores,stats=r?.raceCard?.statsByBoat,full=r&&favorite46FromRecord(r);
   if(!r||r.capturedAt!==p.capturedAt||r.deadlineAt!==p.deadlineAt||!full||JSON.stringify(full.orders.slice(0,n))!==JSON.stringify(p.orders))return null;
   const validRank=Array.isArray(rank)&&six(rank.map(x=>x?.boat))&&rank.every(x=>Number.isFinite(x.score));
   if(!validRank||!Array.isArray(stats)||!six(stats.map(x=>x?.boat))){counts[cat==='four'?'missingFour':'missingSix']++;continue;}
   const oneRank=rank.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).findIndex(x=>x.boat===1)+1;
   const item={venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,score:p.score};
   if(cat==='six'){if(oneRank===1)groups.sixRank1.push({...item,oneRank,orders:p.orders.map(t=>t.slice())});continue;}
   if(!stats.every(x=>Number.isFinite(x.averageST)&&x.averageST>0)){counts.missingFour++;continue;}
   const gap=stats.find(x=>x.boat===1).averageST-Math.min(...stats.filter(x=>x.boat!==1).map(x=>x.averageST));
   if(gap>.02)continue;
   const st=stats.slice().sort((a,b)=>a.averageST-b.averageST||a.boat-b.boat).map(x=>x.boat),base=p.orders,heads=new Set(base.map(t=>t[0])),seen=new Set(base.map(t=>t.join('-')));
   const pool=[...full.orders.slice(4),...base.map(([a,b,c])=>[b,a,c]),...base.map(([a,b,c])=>[c,b,a])].filter(t=>!heads.has(t[0])).sort((a,b)=>st.indexOf(a[0])-st.indexOf(b[0]));
   const next=pool.find(t=>!seen.has(t.join('-'))),orders=next?[...base.slice(0,3),next].map(t=>t.slice()):base.map(t=>t.slice());
   const entry={...item,oneSTGap:gap,orders};
   groups.four02.push(entry);if(gap<=.01)groups.four01.push({...entry,orders:orders.map(t=>t.slice())});
  }
 }
 return {version:FAVORITE46_RESEARCH_VERSION,counts,groups};
}
