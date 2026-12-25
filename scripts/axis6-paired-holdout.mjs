import {morningSignals} from './axis6-payout-scan.mjs';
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
 const b=s.before,ex=b?.exhibition,t=Date.parse(b?.capturedAt),d=Date.parse(m.deadlineAt);
 const exhibition=b?.date===m.date&&b?.venue===m.venue&&b?.race===m.race&&b?.deadlineAt===m.deadlineAt&&t>=Date.parse(m.capturedAt)&&t<d&&d-t<=900000&&ex?.verified===true&&Array.isArray(ex.rows)&&ex.rows.length===6&&[1,2,3,4,5,6].every(n=>ex.rows.some(x=>x.boat===n&&Number.isFinite(x.exhibitionTime)&&x.exhibitionTime>=5&&x.exhibitionTime<=9))?[1,2,3,4,5,6].map(n=>ex.rows.find(x=>x.boat===n).exhibitionTime):null;
 const role=m.morningNewResearch,g=m.morningG2;
 const saved=role?.date===m.date&&role.venue===m.venue&&role.race===m.race&&role.phase==='morning'&&
  role.manual===false&&role.capturedAt===m.capturedAt&&role.deadlineAt===m.deadlineAt&&valid(role.orders);
 return {...classify(a),boatScores:[1,2,3,4,5,6].map(b=>a.find(x=>x.boat===b).score),payoutSignals:morningSignals(m),preRace:{exhibition,capturedAt:m.capturedAt,deadlineAt:m.deadlineAt,
   avg:[1,2,3,4,5,6].map(n=>Number(m.raceCard?.statsByBoat?.find(b=>b.boat===n)?.averageST)||null)},day:s.date,race:s.race,venue:s.venue,actual:r.finishOrder.slice(0,3),yen:pay.yen,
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
 const rows=[],shapes=[];
 for(let i=0;i<=90;i++){
  const d=new Date(Date.UTC(2026,11,20-i)).toISOString().slice(0,10).replaceAll('-','');
  const morning=await kv.get('morning:'+d);
  if(!morning)continue;
  const state=JSON.parse(morning);
  focus?.add(state);
  const results=await kv.get('result-archive:v1:'+d);
  if(!results)continue;
  const beforeRaw=await kv.get('before-archive:v1:'+d);
  const index=buildArchiveIndex(d,state,beforeRaw?JSON.parse(beforeRaw):null,JSON.parse(results));
  for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
   const row=extract(s);if(row)rows.push(row);
   if(!row||d>='20261220')continue;
   const at=Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T09:00:00+09:00');
   const m=s.morning,r=s.result;
   if(!(Date.parse(m.capturedAt)<=at&&Date.parse(m.deadlineAt)>at+120000))continue;
   const move=String(r.raceTraits?.kimarite??'').normalize('NFKC').replace(/\s/g,'').replace('捲り','まくり');
   shapes.push({...row,move:['逃げ','差し','まくり','まくり差し','抜き','恵まれ'].includes(move)?move:'unknown'});
  }
 }
 assert(rows.length>0,'No verified races');
 auditShapes(shapes);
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

// Retrospective finishes, not inferred manoeuvres. F overlaps A-E, G is abstention.
function finishClass({actual:[w,b,c],rank}){
 return w===1?(rank.indexOf(b)<3&&rank.indexOf(c)<3?'A':'B'):
  w===2?'C':w<=4?'D':'E';
}
function morningCell(rank){
 const i=rank.indexOf(1);
 return (i===0?'lead':i<3?'placed':'low')+(rank.slice(0,2).some(b=>b>=4)?'Outer':'Inner');
}
function auditShapes(data){
 const count=(rows,f)=>rows.reduce((a,r)=>a+Number(f(r)),0);
 const freq=(rows,f)=>{const v={};for(const r of rows){const k=f(r);v[k]=(v[k]||0)+1;}return v;};
 const labels=[...'ABCDE'];
 const tickets=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)
  if(new Set([a,b,c]).size===3)tickets.push([a,b,c]);
 const asRanks=(rank,t)=>key(t.map(b=>rank.indexOf(b)+1));
 function train(rows){
  return {n:rows.length,shape:freq(rows,finishClass),boat:freq(rows,r=>key(r.actual)),
   rank:freq(rows,r=>asRanks(r.rank,r.actual))};
 }
 const technique=r=>{
  const [w]=r.actual;
  if(r.move==='unknown')return '?';
  if(w===1&&r.move==='逃げ')return finishClass(r);
  if([2,3].includes(w)&&r.move==='差し')return 'C';
  if([3,4].includes(w)&&r.move==='まくり')return 'D';
  if(w>=4&&r.move==='まくり差し')return 'E';
  return 'other';
 };
 const ref=data.filter(r=>r.day<'20261206');
 print('SHAPES_INPUT',{n:data.length,days:freq(data,r=>r.day),moves:freq(data,r=>r.move),train:ref.length});
 if(!ref.length)return;
 const base=train(ref);
 const cells=new Map([...new Set(ref.map(r=>morningCell(r.rank)))].map(k=>[k,train(ref.filter(r=>morningCell(r.rank)===k))]));
 // Fixed prior of 60 races. No results, payouts or before-info in prediction.
 function predict(rank){
  const cell=morningCell(rank),local=cells.get(cell)||train([]);
  const prob=(field,k)=>((local[field][k]||0)+60*(base[field][k]||0)/base.n)/(local.n+60);
  const p=labels.map(k=>prob('shape',k));
  const top=Math.max(...p);
  const best=labels[p.indexOf(top)];
  const pick=fn=>tickets.map(t=>[key(t),fn(t)]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(x=>x[0]);
  const blend=t=>prob('boat',key(t))+prob('rank',asRanks(rank,t));
  const plain=pick(t=>(base.boat[key(t)]||0)+(base.rank[asRanks(rank,t)]||0));
  const conditional=pick(blend);
  const routed=pick(t=>blend(t)*p[labels.indexOf(finishClass({actual:t,rank}))]);
  return {cell,p,best,group:top>=0.45?best:'G',plain,conditional,routed};
 }
 const known=ref.filter(r=>technique(r)!=='?');
 const common=rs=>Object.entries(freq(rs,technique)).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
 const defaultMove=common(known);
 const moveByCell=new Map([...cells.keys()].map(k=>{
  const subset=known.filter(r=>morningCell(r.rank)===k);
  return [k,subset.length>=30?common(subset):defaultMove];
 }));
 print('SHAPES_TECH_TRAIN',{n:known.length,classes:freq(known,technique),defaultMove});
 const majority=labels.slice().sort((a,b)=>(base.shape[b]||0)-(base.shape[a]||0))[0];
 for(const [from,to] of [['20261206','20261216'],['20261216','20261220']]){
  const rows=data.filter(r=>r.day>=from&&r.day<to).map(r=>({...r,...predict(r.rank),truth:finishClass(r)}));
  const checked=rows.filter(r=>technique(r)!=='?');
  const forecast=r=>moveByCell.get(r.cell)??defaultMove;
  print('SHAPES_TECH',{from,n:checked.length,actual:freq(checked,technique),predicted:freq(checked,forecast),
   correct:count(checked,r=>forecast(r)===technique(r)),baseline:count(checked,r=>defaultMove===technique(r)),
   confusion:freq(checked,r=>forecast(r)+'>'+technique(r))});
  function summarize(rs){
   const tally=k=>{
    const hits=rs.filter(r=>r[k].includes(key(r.actual)));
    return [hits.length,hits.reduce((n,r)=>n+r.yen,0),hits.reduce((n,r)=>Math.max(n,r.yen),0),count(hits,r=>r.yen>=2000),count(hits,r=>r.yen>=3000)];
   };
   return {n:rs.length,actual:freq(rs,r=>r.truth),pred:freq(rs,r=>r.best),correct:count(rs,r=>r.best===r.truth),
    majority,baseline:count(rs,r=>r.truth===majority),F:count(rs,r=>!r.actual.includes(r.rank[0])),
    high2:count(rs,r=>r.yen>=2000),high3:count(rs,r=>r.yen>=3000),
    plain:tally('plain'),conditional:tally('conditional'),routed:tally('routed')};
  }
  print('SHAPES_TOTAL',{from,...summarize(rows)});
  for(const k of new Set(rows.map(r=>r.cell))){
   const rs=rows.filter(r=>r.cell===k);
   print('SHAPES_CELL',{from,k,group:rs[0].group,...summarize(rs)});
  }
  for(const k of new Set(rows.map(r=>r.group)))print('SHAPES_GROUP',{from,k,...summarize(rows.filter(r=>r.group===k))});
 }
}

if(process.argv.includes('--self-test')){
 const rank=[1,2,3,4,5,6];
 const fixtures=[[1,3,2],[1,4,3],[2,1,4],[4,1,2],[6,3,5]].map(actual=>({rank,actual,yen:3000}));
 assert.equal(fixtures.map(finishClass).join(''),'ABCDE');
 assert.equal(morningCell(rank),'leadInner');
 auditShapes(['20261205','20261206','20261216'].flatMap(day=>fixtures.map(r=>({...r,day,move:'unknown'}))));
}

// Isolated prospective window. Never append outcomes to the discovery sample.
export async function readForward(kv,focus,now=Date.now()){
 const rows=[],days=[],missing=[];
 const start=Date.UTC(2026,11,21),end=Date.UTC(2027,0,1);
 for(let t=start;t<end&&t+86400000<=now+9*3600000;t+=86400000){
  const d=new Date(t).toISOString().slice(0,10).replaceAll('-','');
  const morning=await kv.get('morning:'+d),archive=await kv.get('result-archive:v1:'+d);
  if(!morning||!archive){missing.push(d);continue;}
  const state=JSON.parse(morning);
  assert.equal(state.date,d);
  focus.add(state);
  days.push(d);
  const beforeRaw=await kv.get('before-archive:v1:'+d);
  const index=buildArchiveIndex(d,state,beforeRaw?JSON.parse(beforeRaw):null,JSON.parse(archive));
  for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
   const row=extract(s);
   if(row){assert.equal(row.day,d);rows.push(row);}
  }
 }
 print('FORWARD_COVERAGE',{days,missing,verified:rows.length});
 return rows;
}
