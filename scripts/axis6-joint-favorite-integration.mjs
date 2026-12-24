// AXIS6 joint favorite candidate. Pure pre-race helper; not activated.
export function axisJointFavoriteCandidate(row, layout, primary, prior, date, threshold=3) {
  if (!layout || !prior || typeof prior !== 'object' || Array.isArray(prior) || !Object.values(prior).some(x=>Object.values(x?.courses||{}).some(t=>Number.isInteger(t.n)&&t.n>0))) return null;
  const base=row.morningNewResearch?.favorite?.orders, rank=row.morningNewResearch?.scenarioOrders;
  const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
  if(!Array.isArray(base)||base.length!==10||!base.every(valid)||new Set(base.map(String)).size!==10||!Array.isArray(rank)||rank.length!==120||!rank.every(valid)||new Set(rank.map(String)).size!==120)return null;
  const sc=b=>row.rankedScores?.find(x=>x.boat===b)?.score, st=b=>Number(row.raceCard?.statsByBoat?.find(x=>x.boat===b)?.averageST);
  const boats=[1,2,3,4,5,6];
  if(!boats.every(b=>Number.isFinite(sc(b))&&st(b)>0&&st(b)<=.5))return null;
  const sorted=boats.slice().sort((a,b)=>sc(b)-sc(a));
  const ex=boats.slice(1).filter(b=>Math.abs(Math.round(st(b)*100)-Math.round(st(b-1)*100))<=2&&Math.abs(sc(b)-sc(b-1))<=5);
  const cs=row.courseStats, rows=cs?.rows;
  const courseOK=cs?.ready===true&&typeof cs.periodEnd==='string'&&cs.periodEnd.replace(/-/g,'')<date&&Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&boats.every(b=>rows.some(x=>x.boat===b))&&rows.every(x=>x.status==='available'&&Array.isArray(x.rates)&&x.rates.length===3&&x.rates.every(v=>Number.isFinite(v)&&v>=0&&v<=100));
  const attack=b=>{const racer=row.raceCard?.racers?.find(x=>x.boat===b);const t=prior[String(racer?.racerId)]?.courses?.[b];return t?(Number.isInteger(t.n)&&t.n>0&&Number.isInteger(t.makuri)&&t.makuri>=0&&Number.isInteger(t.makurizashi)&&t.makurizashi>=0&&t.makuri+t.makurizashi<=t.n?(t.makuri+t.makurizashi)/(10+t.n):NaN):0;};
  if(!boats.every(b=>Number.isFinite(attack(b))))return null;
  const pool=rank.slice(0,20);
  const score=o=>pool.indexOf(o)/20+.15*Number(ex.includes(o[0]))-.15*attack(o[0])-(courseOK?.25*o.reduce((v,b,j)=>v+rows.find(x=>x.boat===b).rates[j]/100,0)/3:0);
  const quality=2*Number(!!primary)+(sc(sorted[1])-sc(sorted[2]))/10-.5*Number(ex.includes(sorted[0]))-.5*Math.max(...sorted.slice(2).map(attack))+(courseOK?rows.find(x=>x.boat===sorted[0]).rates[0]/100:0);
  if(!Number.isFinite(quality)||quality<threshold)return null;
  const orders=pool.slice().sort((a,b)=>score(a)-score(b)).slice(0,10);
  return {version:'axis6_joint_favorite_trial_v1',quality,order:orders[0],orders};
}
// Caller must supply a frozen prior-day attack snapshot and validated morning records.
// No quota. Do not mutate existing saved records.
export function axisJointFavoriteSelect(records,date,at,prior,layoutOf,primaryOf,threshold=3){
  if(!prior||!Number.isFinite(at)||!Array.isArray(records))return [];
  const id=r=>r.venue+':'+r.race, counts=new Map();
  for(const r of records)if(r)counts.set(id(r),(counts.get(id(r))||0)+1);
  return records.filter(r=>r&&r.date===date&&counts.get(id(r))===1&&r.collectionPhase==='morning_08'&&Date.parse(r.capturedAt)<=at&&Date.parse(r.deadlineAt)>at+120000).flatMap(r=>{
    const layout=layoutOf(r), p=axisJointFavoriteCandidate(r,layout,primaryOf(layout),prior,date,threshold);
    return p?[{date,venue:r.venue,race:r.race,capturedAt:r.capturedAt,deadlineAt:r.deadlineAt,...p}]:[];
  }).sort((a,b)=>b.quality-a.quality||id(a).localeCompare(id(b)));
}

// Independent comparison patterns. Existing frozen v1 selection remains unchanged.
// Thresholds are research hypotheses, not measured hit probabilities.
export function axisJointFavoritePatternSelect(records,date,at,prior,layoutOf,primaryOf){
 const patterns=[{id:'strict',threshold:3},{id:'balanced',threshold:2.5},{id:'expanded',threshold:2}];
 const groups=patterns.map(p=>({...p,rows:axisJointFavoriteSelect(records,date,at,prior,layoutOf,primaryOf,p.threshold)}));
 const eligible=axisJointFavoriteSelect(records,date,at,prior,layoutOf,primaryOf,-Infinity);
 const index=new Map(records.filter(Boolean).map(r=>[r.venue+':'+r.race,r]));
 const evidence=p=>{
  const r=index.get(p.venue+':'+p.race);
  const ranked=r.rankedScores.slice().sort((a,b)=>b.score-a.score);
  const [a,b,c]=ranked;
  const st=boat=>Number(r.raceCard.statsByBoat.find(x=>x.boat===boat)?.averageST);
  const cs=r.courseStats, rates=cs?.rows?.find(x=>x.boat===a.boat)?.rates;
  return {
   ability:a.score-b.score>=5&&b.score-c.score>=5,
   start:st(a.boat)+.02<=Math.min(...[1,2,3,4,5,6].filter(x=>x!==a.boat).map(st)),
   course:cs?.ready===true&&typeof cs.periodEnd==='string'&&cs.periodEnd.replace(/-/g,'')<date&&Array.isArray(rates)&&rates.length===3&&rates.every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&rates[0]>=50
  };
 };
 for(const id of ['ability','start','course'])groups.push({id,threshold:null,rows:eligible.filter(p=>evidence(p)[id])});
 const merged=new Map();
 for(const g of groups)for(const r of g.rows){
  const id=r.date+':'+r.venue+':'+r.race;
  if(!merged.has(id))merged.set(id,{...r,patterns:[]});
  merged.get(id).patterns.push(g.id);
 }
 return {version:'axis6_joint_favorite_patterns_trial_v1',groups,rows:[...merged.values()].sort((a,b)=>b.quality-a.quality||String(a.venue).localeCompare(String(b.venue))||a.race-b.race)};
}

// Shared production candidate selector: same predicate as the historical fusion A audit.
export function axisJointFavoriteFusionA(records,date,at,prior,layoutOf,primaryOf){
 if(!Array.isArray(records))return [];
 const selection=axisJointFavoritePatternSelect(records,date,at,prior,layoutOf,primaryOf);
 return selection.rows.filter(axisJointFavoriteFusionAMatch);
}
function axisJointFavoriteFusionAMatch(r){
 const has=id=>r.patterns.includes(id);
 return has('strict')||(has('balanced')&&has('start'))||(has('expanded')&&has('ability'));
}

// Offline audit only: caller supplies verified official settlements keyed by date:venue:race.
// Never use settlement data to select or rank tickets.
export function axisJointFavoritePatternAudit(selection,settlements){
 const groups=selection.groups.map(g=>({id:g.id,rows:g.rows}));
 groups.push({id:'union',rows:selection.rows});
 // Exploratory unions: nested thresholds are not independent evidence.
 const has=(r,id)=>r.patterns.includes(id);
 const extra=r=>has(r,'balanced')&&has(r,'start')||has(r,'expanded')&&has(r,'ability');
 groups.push({id:'fusion_strict_plus_two',rows:selection.rows.filter(axisJointFavoriteFusionAMatch)});
 groups.push({id:'fusion_strict_plus_three',rows:selection.rows.filter(r=>has(r,'strict')||extra(r)||has(r,'expanded')&&has(r,'start'))});
 groups.push({id:'fusion_increment_only',rows:selection.rows.filter(r=>!has(r,'strict')&&(extra(r)||has(r,'expanded')&&has(r,'start')))});
 groups.push({id:'independent_two',rows:selection.rows.filter(r=>Number(has(r,'expanded'))+Number(has(r,'ability'))+Number(has(r,'start'))+Number(has(r,'course'))>=2)});

 for(let n=2;n<=selection.groups.length;n++)groups.push({id:'agreement_'+n,rows:selection.rows.filter(r=>r.patterns.length>=n)});
 for(let i=0;i<selection.groups.length;i++)for(let j=i+1;j<selection.groups.length;j++){
  const a=selection.groups[i].id,b=selection.groups[j].id;
  groups.push({id:a+'+'+b,rows:selection.rows.filter(r=>r.patterns.includes(a)&&r.patterns.includes(b))});
 }
 return groups.map(g=>{
  let settled=0,hit=0,excluded=0,pending=0,payout=0;
  for(const r of g.rows){
   const f=settlements?.[r.date+':'+r.venue+':'+r.race];
   if(f?.excluded===true||f?.refundStatus==='yes'||f?.excludedBoats?.length||f?.boats?.some(b=>/転覆|フライング|返還|^F$/.test(String(b?.status)))){excluded++;continue;}
   const o=f?.finishOrder?.slice(0,3),p=f?.payouts?.length===1?f.payouts[0]:null;
   if(f?.verified!==true||f.refundStatus!=='none'||!Array.isArray(o)||o.length!==3||new Set(o).size!==3||!o.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||p?.combination!==o.join('-')||!Number.isSafeInteger(p.yen)||p.yen<=0){pending++;continue;}
   settled++;
   if(r.orders.some(t=>t.join('-')===o.join('-'))){hit++;payout+=p.yen;}
  }
  return {id:g.id,selected:g.rows.length,settled,hit,excluded,pending,payout,stake:1000*settled,hitRate:settled?100*hit/settled:null,returnRate:settled?payout/(10*settled):null};
 });
}
