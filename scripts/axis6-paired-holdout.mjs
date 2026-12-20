// No writes. Never fit on Dec 6–19. Never choose a model using Dec 17–19.
import assert from 'node:assert/strict';
import {buildArchiveIndex} from './axis6-archive-index.mjs';
import {finishModels17} from './axis6-finish-models.mjs';

const split=d=>d<'20261206'?'fit':d<'20261217'?'screen':'check';
const print=(k,v)=>console.log('AXIS_PAIRED_'+k+' '+JSON.stringify(v));
const groups={hole:['34','56','close'],chaos:['56','12','23']};
const key=a=>a.join('-');
const valid=a=>Array.isArray(a)&&a.length===10&&new Set(a.map(key)).size===10&&
 a.every(t=>t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>0&&n<7));

export function classify(scores){
 const ranked=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const total=ranked.reduce((s,x)=>s+x.score,0);
 const tags=[];
 if(total>0&&ranked.every(x=>x.score>=0)){
  const by=scores.slice().sort((a,b)=>a.boat-b.boat);
  for(const [i,min] of [[3,6],[5,8],[1,0],[2,8]]){
   const gap=100*Math.abs(by[i-1].score-by[i].score)/total;
   if(gap>=min&&gap<min+2)tags.push(String(i)+(i+1));
  }
 }
 if(ranked[0].score-ranked[2].score<5)tags.push('close');
 return {rank:ranked.map(x=>x.boat),tags};
}

function extract(s){
 const m=s.morning,r=s.result,a=m?.rankedScores,pay=r?.payouts?.length===1?r.payouts[0]:null;
 if(s.exclusion||r?.verified!==true||r.refundStatus!=='none'||r.excluded||r.excludedBoats?.length||
    r.boats?.some(b=>/転覆|フライング|返還|^F$/.test(b.status))||
    !(Date.parse(m?.capturedAt)<Date.parse(m?.deadlineAt))||!(Date.parse(m.deadlineAt)<Date.now())||
    !Array.isArray(a)||a.length!==6||new Set(a.map(x=>x.boat)).size!==6||
    !a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||
    pay?.combination!==key(r.finishOrder.slice(0,3))||!Number.isSafeInteger(pay.yen)||pay.yen<=0)return null;
 const role=m.morningNewResearch,g=m.morningG2;
 const saved=role?.date===m.date&&role.venue===m.venue&&role.race===m.race&&role.phase==='morning'&&
  role.manual===false&&role.capturedAt===m.capturedAt&&role.deadlineAt===m.deadlineAt&&valid(role.orders);
 return {...classify(a),day:s.date,race:s.race,venue:s.venue,actual:r.finishOrder.slice(0,3),yen:pay.yen,
  role:saved?role.orders:null,g2:g?.capturedAt===m.capturedAt&&valid(g.upset)?g.upset:null};
}

function project(model,row){
 if(model.source)return row[model.source];
 return model.orders.map(o=>o.map(n=>model.mode==='boat'?n:row.rank[n-1]));
}
function fit(rows,floor){
 const train=rows.filter(r=>r.yen>=floor);
 const models=[];
 for(const mode of ['boat','rank']){
  const input=train.map(r=>({order:key(r.actual.map(b=>mode==='boat'?b:r.rank.indexOf(b)+1))}));
  for(const [name,list] of Object.entries(finishModels17(input))){
   const orders=list.slice(0,10).map(o=>o.split('-').map(Number));
   assert(valid(orders));
   models.push({mode,name:mode+'-'+name,orders});
  }
 }
 return {train:train.length,models};
}

// Count a missing position only when none of the ten tickets has that boat there.
// Neighbours are physical boat numbers, not inferred entry courses.
function evaluate(rows,model,floor){
 const missing=Array.from({length:3},()=>({rank:[0,0,0,0,0,0],boat:[0,0,0,0,0,0],inner:0,outer:0,adjacentTop2:0}));
 const x={n:0,h:0,pay:0,target:0,th:0,capped:0,max:0,order:0,one:0,more:0,miss:[0,0,0],missing};
 for(const r of rows){
  const picks=project(model,r);
  if(!picks)continue;
  x.n++;const high=r.yen>=floor;x.target+=+high;
  if(picks.some(t=>key(t)===key(r.actual))){
   x.h++;x.th+=+high;x.pay+=r.yen;x.max=Math.max(x.max,r.yen);
   if(high)x.capped+=Math.min(r.yen,10000);
   continue;
  }
  const overlap=Math.max(...picks.map(t=>t.filter(n=>r.actual.includes(n)).length));
  x[overlap===3?'order':overlap===2?'one':'more']++;
  r.actual.forEach((b,i)=>{
   if(picks.some(t=>t[i]===b))return;
   const m=missing[i];x.miss[i]++;m.rank[r.rank.indexOf(b)]++;m.boat[b-1]++;
   m.inner+=+picks.some(t=>t[i]===b-1);m.outer+=+picks.some(t=>t[i]===b+1);
   m.adjacentTop2+=+r.rank.slice(0,2).some(t=>Math.abs(t-b)===1);
  });
 }
 assert.equal(x.h+x.order+x.one+x.more,x.n);
 return x;
}
const compact=x=>[x.n,x.h,x.pay,x.target,x.th,x.max,...x.miss];
const by=(rows,k)=>Map.groupBy(rows,r=>r[k]);

export function report(rows){
 print('DATES',Object.fromEntries(Array.from(by(rows,'day'),([k,v])=>[k,v.length])));
 for(const [type,tags] of Object.entries(groups)){
  const floor=type==='hole'?2000:3000;
  for(const tag of ['all',...tags]){
   const matching=rows.filter(r=>tag==='all'||r.tags.includes(tag));
   const period=k=>matching.filter(r=>split(r.day)===k);
   const screen=period('screen'),check=period('check'),{train,models}=fit(period('fit'),floor);
   const id=type+'-'+tag;
   if(train<20||screen.length<30){print('SKIP',{id,train,screen:screen.length,check:check.length});continue;}
   // Identical tickets under two labels get one vote. Select by target-only
   // capped return, then target hits and missing positions, on screen days only.
   const unique=new Map();
   for(const m of models){
    const signature=m.mode+':'+m.orders.map(key).sort().join(',');
    if(!unique.has(signature))unique.set(signature,m);
   }
   const penalty=x=>x.miss[0]+(type==='chaos'?x.miss[1]:0);
   const results=[...unique.values()].map(m=>({m,x:evaluate(screen,m,floor)}))
    .sort((a,b)=>b.x.capped-a.x.capped||b.x.th-a.x.th||penalty(a.x)-penalty(b.x)||a.m.name.localeCompare(b.m.name));
   const {m,x}=results[0],y=evaluate(check,m,floor);
   const paired=check.filter(r=>r.role&&r.g2);
   print('WINNER',{id,train,models:models.length,distinct:unique.size,model:m.name,orders:m.orders.map(key),
    screen:compact(x),check:y,paired:[m,{source:'role'},{source:'g2'}].map(z=>compact(evaluate(paired,z,floor))),
    days:Object.fromEntries(Array.from(by(check,'day'),([d,v])=>[d,compact(evaluate(v,m,floor))]))});
   print('GRID',{id,methods:models.map(z=>[z.name,compact(evaluate(screen,z,floor)),compact(evaluate(check,z,floor))])});
   const venues={};
   for(const [v,sub] of by(check,'venue')){
    const dev=screen.filter(r=>r.venue===v);
    const local=dev.length>=30?results.map(z=>({m:z.m,x:evaluate(dev,z.m,floor)})).sort((a,b)=>b.x.capped-a.x.capped)[0].m:null;
    venues[v]=[dev.length,compact(evaluate(sub,m,floor)),local?.name,local&&compact(evaluate(sub,local,floor))];
   }
   print('VENUES',{id,venues});
  }
 }
}

export {fit,evaluate,project};
export async function runPairedAudit(kv,focus=null){
 const rows=[];
 for(let i=0;i<=90;i++){
  const d=new Date(Date.UTC(2026,11,20-i)).toISOString().slice(0,10).replaceAll('-','');
  const morning=await kv.get('morning:'+d);
  if(!morning)continue;
  const state=JSON.parse(morning);
  focus?.add(state);
  const results=await kv.get('result-archive:v1:'+d);
  if(!results)continue;
  const index=buildArchiveIndex(d,state,null,JSON.parse(results));
  for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
   const row=extract(s);if(row)rows.push(row);
  }
 }
 assert(rows.length>0,'No verified races');
 report(rows.filter(r=>r.day<'20261220'));
 return rows;
}
if(process.argv.includes('--self-test')){
 const a=[30,30,15,9,12,4].map((score,i)=>({score,boat:i+1}));
 assert.deepEqual(classify(a).tags,['34','56','12']);
 assert.equal(split('20261205'),'fit');assert.equal(split('20261206'),'screen');assert.equal(split('20261217'),'check');
 const rows=[[1,2,3],[3,4,1],[2,3,6],[5,6,3],[4,5,6]].map(actual=>({actual,rank:[6,5,4,3,2,1],yen:4000}));
 const {models}=fit(rows,3000);assert.equal(models.length,34);
 for(const m of models)assert(valid(project(m,rows[0])));
 assert.equal(evaluate(rows,{source:'role'},2000).n,0);
 console.log('paired model tests passed');
}
