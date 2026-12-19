// Same read path as the daily list. No live APIs, KV writes, forecasts or per-race output.
import {readArchive,id} from './axis6-mode-replay.mjs';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const date='20261219',log=(k,x)=>console.log('BATCH_'+k,JSON.stringify(x));
async function loadWorker(){
 const source=readFileSync('worker.js','utf8');
 assert.equal(createHash('sha256').update(source).digest('hex'),'ea67cbf01ddcae0506e2f96ca87a7bd2069e3381f7cf16f38ff8b9a609096983');
 const file='./.batch-read-'+randomUUID()+'.mjs';
 const names='axisUnifiedSavedBefore,axisNewResearchSaved,axisNewResearchSettlement,axisStrictFavoriteLayout,axisFavoriteLayout,axisMotorPairEvidence,axisNewResearchForecastCore,validSavedMorningRecord,axisPairBatchRead,axisG2MorningRows,axisG2MorningDisplaySelection,axisG2BeforeTenDisplay,axisPairBatchOverlay,axisNewResearchAssignments,axisFavoriteSamples';
 // Only pre-Dec 18 historical comparisons move the activation gate. Keep the Dec 13 cutoff.
 const gate="effective:'20261218',historyThrough:'20261213'";
 assert.equal(source.split(gate).length,2);
 writeFileSync(file,source.replace(gate,"effective:'20261214',historyThrough:'20261213'")+'\nexport {'+names+'};\n',{flag:'wx',mode:0o600});
 try{return await import(pathToFileURL(file));}finally{unlinkSync(file);}
}
const w=await loadWorker();
function tally(rows){
 const q={n:rows.length,saved:0,missing:0,eligible:0,hit:0,miss:0,stake:0,paid:0,pending:0,upcoming:0,excluded:0,excludedHits:0};
 for(const x of rows){
  if(!x){q.missing++;continue;}
  const valid=y=>Array.isArray(y)&&y.length===3&&new Set(y).size===3&&y.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
  assert(x.orders?.length===10&&x.orders.every(valid)&&new Set(x.orders.map(y=>y.join(''))).size===10);
  q.saved++;
  if(x.status==='excluded'){q.excluded++;q.excludedHits+=+(x.matched===true);continue;}
  if(['upcoming','pending'].includes(x.status)){q[x.status]++;continue;}
  assert(x.status==='settled'&&valid(x.actual)&&Number.isSafeInteger(x.payout)&&x.payout>0);
  const ok=x.orders.some(y=>y.join('')===x.actual.join(''));
  assert.equal(ok,x.matched);q.eligible++;q.stake+=1000;
  if(ok){q.hit++;q.paid+=x.payout;}else q.miss++;
 }
 assert.equal(q.hit+q.miss,q.eligible);
 assert.equal(q.n,q.missing+q.eligible+q.pending+q.upcoming+q.excluded);
 return q;
}
function show(group,rows){
 const paired=rows.filter(r=>r.morning?.status==='settled'&&r.before?.status==='settled');
 log('CATEGORY',{group,morning:tally(rows.map(x=>x.morning)),before:tally(rows.map(x=>x.before)),pairedMorning:tally(paired.map(x=>x.morning)),pairedBefore:tally(paired.map(x=>x.before))});
}

// Aggregate diagnostics only. A display record is scored independently of any
// hindsight comparison. Never emit race keys, orders, names or row contents.
const oldCut=Date.parse('2026-12-19T07:01:08.254Z');
const status=(t,y)=>{
 if(!t)return null;
 assert(t.length===10&&new Set(t.map(x=>x.join(''))).size===10&&t.every(x=>x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6)));
 return t.reduce((n,x)=>Math.max(n,x[0]!==y[0]?0:x[1]!==y[1]?1:x[2]!==y[2]?2:3),0);
};
function measure(label,rows,keys=['am','pm','fav','favBefore']){
 const out={label,n:rows.length,high2:0,high3:0,one:0,methods:{}};
 for(const r of rows){
  out.high2+=+(r.pay>=2000);out.high3+=+(r.pay>=3000);out.one+=+(r.y[0]===1);
  for(const k of keys){
   const t=r[k],s=status(t,r.y);
   const a=out.methods[k]??={n:0,d:[0,0,0,0],paid:0,high2hit:0,high3hit:0,pairMissSameThree:0,missOne:0};
   if(s===null)continue;
   a.n++;a.d[s]++;
   if(s===3){a.paid+=r.pay;a.high2hit+=+(r.pay>=2000);a.high3hit+=+(r.pay>=3000);}
   else{a.pairMissSameThree+=+t.some(x=>x.every(b=>r.y.includes(b)));a.missOne+=+(r.y[0]===1);}
  }
 }
 const transitions=(a,b)=>{
  const m=Array.from({length:4},()=>[0,0,0,0]);
  for(const r of rows)if(r[a]&&r[b])m[status(r[a],r.y)][status(r[b],r.y)]++;
  return m;
 };
 if(keys.includes('pm'))out.moves=transitions('am','pm');
 if(keys.includes('batch'))out.batchMoves=transitions('batch','revised');
 log('RATES',out);
}
const scopeKeys=['batch','revised','am','pm','fav','favBefore','referenceMain','referenceUpset'];
function reportBatch(rows,labels){
 const picked=rows.filter(x=>x.group);
 const initial=picked.filter(x=>x.observed<=oldCut);
 for(const [k,arr] of [['selected',picked],['initial',initial],['initialMiss',initial.filter(x=>status(x.batch,x.y)<3)],['nonMain',picked.filter(x=>x.group!=='main')]]){
  measure(k,arr,scopeKeys);
 }
 for(const label of labels){
  measure('initial_'+label,initial.filter(x=>x.group===label),scopeKeys);
  measure('now_'+label,picked.filter(x=>x.group===label),scopeKeys);
 }
 for(const group of ['selected','outside']){
  const a=rows.filter(x=>!!x.group===(group==='selected'));
  measure(group+'_normal',a);
  measure(group+'_paired',a.filter(x=>x.am&&x.pm));
 }
 const flag=initial.length===5&&initial.filter(x=>status(x.batch,x.y)===3).length===1&&
  initial.reduce((s,x)=>s+(status(x.batch,x.y)===3?x.pay:0),0)===1150;
 log('INITIAL_CHECK',{flag});
}
function sameDay(date,rows){
 measure(date,rows);measure(date+'_paired',rows.filter(r=>r.am&&r.pm));
 for(const [k,test] of [['under2',r=>r.pay<2000],['mid',r=>r.pay>=2000&&r.pay<3000],['over3',r=>r.pay>=3000],['boat1',r=>r.y[0]===1],['other',r=>r.y[0]!==1]]){
  measure(date+'_'+k,rows.filter(test),['am','pm']);
 }
}
function screen(row){
 const main=w.axisStrictFavoriteLayout(w.axisFavoriteLayout(row));
 return main?'main':w.axisMotorPairEvidence(row)?.method||null;
}

// Fixed exploratory substitutions. Retain the other top tickets; do not expand beyond ten.
// These functions accept no results, payouts or recorded final starts.
function alternatives(orders,upset,risk){
 if(!orders)return null;
 const one=orders.filter(t=>t[0]===1);
 const flips=one.map(([,b,c])=>[b,1,c]);
 const tails=one.map(([,b,c])=>[b,c,1]);
 const ref=Array.isArray(upset)&&upset.length===10?upset.filter(t=>t[0]!==1):[];
 function use(source,n){
  const seen=new Set(orders.map(t=>t.join(''))),out=orders.slice();
  let i=9;
  for(const t of source){
   if(n<=0)break;
   const key=t.join('');if(seen.has(key))continue;
   while(i>=0&&out[i][0]!==1)i--;
   if(i<0)break;
   out[i--]=t;seen.add(key);n--;
  }
  return out;
 }
 const mix=flips.flatMap((t,i)=>[t,tails[i]]);
 return {original:orders,flip1:use(flips,1),flip2:use(flips,2),rotate2:use(tails,2),
  split2:use(mix,2),riskFlip:risk?use(flips,2):orders,riskSplit:risk?use(mix,2):orders,
  compare2:use(ref,2),riskCompare:risk?use(ref,2):orders};
}
function compare(label,rs,phase){
 const stat={};
 const coverage={n:0,oneWon:0,onlyOne:0,onlyOneLost:0,withRef:0};
 for(const r of rs){
  const variants=r.test[phase];if(!variants)continue;
  const base=status(variants.original,r.y)===3;
  coverage.n++;coverage.oneWon+=+(r.y[0]===1);coverage.withRef+=+(r.referenceUpset?.length===10);
  if(variants.original.every(t=>t[0]===1)){coverage.onlyOne++;coverage.onlyOneLost+=+(r.y[0]!==1);}
  for(const [k,tickets] of Object.entries(variants)){
   const a=stat[k]??={hits:0,plus:0,minus:0,change:0,paid:0,otherHead:0,high:0};
   const hit=status(tickets,r.y)===3;
   a.hits+=+hit;a.plus+=+(hit&&!base);a.minus+=+(!hit&&base);
   a.change+=+!tickets.every((t,i)=>t.join('')===variants.original[i].join(''));
   if(hit){a.paid+=r.pay;a.otherHead+=+(r.y[0]!==1);a.high+=+(r.pay>=3000);}
  }
 }
 if(!coverage.n)return;
 for(const v of Object.values(stat))assert.equal(v.hits,stat.original.hits+v.plus-v.minus);
 log('SWAP',{label,phase,coverage,stat});
}
function weakInside(row){
 const xs=row.raceCard?.statsByBoat;
 if(xs?.length!==6)return false;
 const a=xs.find(x=>x.boat===1);
 const win=x=>Number(x.nationwide?.winRate),st=x=>Number(x.averageST);
 return xs.every(x=>win(x)>0&&win(x)<=10&&st(x)>0&&st(x)<=.5)&&xs.filter(x=>win(x)>win(a)).length>=3&&xs.filter(x=>st(x)<st(a)).length>=3;
}
const nextCut=Date.parse('2026-12-19T07:04:18.808Z');
async function research(read,now,m,archive,groups,cache){
 const prev=[],bothDays=[],pre=[];
 for(const d of ['20261214','20261215','20261216','20261217','20261218','20261219']){
  const today=d===date,actual=d>='20261218';
  const state=today?m:await read('morning:'+d);
  const results=today?archive:await read('result-archive:v1:'+d);
  assert(state?.date===d&&results?.date===d);
  const count=new Map(),coverage={date:d,input:state.records.length,invalid:0,missingAM:0,noBefore:0,excluded:0,settled:0,pending:0,upcoming:0},items=[];
  for(const r of state.records)if(r)count.set(id(r),(count.get(id(r))||0)+1);
  for(const r of state.records){
   if(!r||count.get(id(r))!==1||!w.validSavedMorningRecord(r,d)||r.collectionPhase!=='morning_08'||new Date(Date.parse(r.capturedAt)+32400000).getUTCHours()!==8||Date.parse(r.capturedAt)>now){coverage.invalid++;continue;}
   const group=today?groups.get(id(r)):null;
   const order=actual?w.axisNewResearchSaved(r.morningNewResearch,r,d,'morning',null,null,now):
     Date.parse(r.deadlineAt)<=now?w.axisNewResearchForecastCore(r,d,null,null,false,null,true):null;
   const sc=screen(r);
   items.push({r,group,order,sc});
  }
  // Read only frozen snapshots, keyed by the already validated day/venue/race.
  if(actual){
   let i=0;
   async function collect(){
    while(i<items.length){
     const q=items[i++],r=q.r;
     if(Date.parse(r.deadlineAt)>now)continue;
     const k='g2-before-frozen:v1:'+d+':'+id(r);
     const snapshot=cache.has(k)?cache.get(k):await read(k);
     q.before=w.axisUnifiedSavedBefore(snapshot,r,d,now);
    }
   }
   await Promise.all(Array.from({length:4},collect));
  }
  const settled=[];
  for(const {r,group,order,sc,before} of items){
   const weak=weakInside(r);
   const test={am:alternatives(order?.orders,r.morningG2?.upset,weak),pm:alternatives(before?.orders,r.morningG2?.upset,weak),
    batch:alternatives(group?.morning?.orders,r.morningG2?.upset,weak)};
   const q=w.axisNewResearchSettlement({order:[1,2,3]},r,results,d,now);
   const f=results.records?.[id(r)];
   const accident=f?.excluded===true||f?.excludedBoats?.length||f?.boats?.some(b=>/転覆|フライング|返還|^F$/.test(String(b.status)));
   if(q.status==='settled'&&accident){coverage.excluded++;continue;}
   coverage[q.status]++;if(q.status!=='settled')continue;
   if(!order)coverage.missingAM++;
   if(!before&&actual)coverage.noBefore++;
   const row={test,y:q.actual,pay:q.payout,observed:Date.parse(f.capturedAt),group:group?.label,screen:sc,
    am:order?.orders,pm:before?.orders,fav:order?.favorite?.orders,favBefore:before?.favorite?.orders,
    batch:group?.morning?.orders,revised:group?.before?.orders,referenceMain:r.morningG2?.main,referenceUpset:r.morningG2?.upset};
   if(group?.morning){assert.equal(group.morning.status,'settled');assert.equal(status(row.batch,row.y)===3,group.morning.matched);}
   settled.push(row);
  }
  log('COVERAGE',coverage);
  if(actual){sameDay(d,settled);bothDays.push(...settled);}
  if(today){
   const fixed=settled.filter(x=>x.observed<=nextCut);
   const initial=fixed.filter(x=>x.group&&x.observed<=oldCut);
   compare('five',initial,'batch');compare('four',initial.filter(x=>status(x.batch,x.y)!==3),'batch');
   compare('today',fixed,'am');compare('today',fixed,'pm');
   compare('todayOutside',fixed.filter(x=>!x.group),'am');
   measure('todayFixed',fixed);measure('pairedFixed',fixed.filter(x=>x.am&&x.pm));
   reportBatch(settled,['main','single','combined']);
   log('SCREEN_MATCH',{available:items.length,selected:groups.size,same:items.filter(x=>(x.group?.label||null)===x.sc).length});
  }else{
   const measured=settled.filter(r=>r.am);
   prev.push(...measured);
   if(!actual)pre.push(...measured);
  }
 }
 compare('past14_18',prev,'am');compare('pastMotor',prev.filter(r=>['single','combined'].includes(r.screen)),'am');
 const saved=bothDays.filter(x=>x.observed<=nextCut);
 compare('saved',saved,'am');compare('saved',saved,'pm');
 compare('savedPaired',saved.filter(x=>x.am&&x.pm),'am');
 sameDay('twoDays',bothDays);
 measure('allPaired',bothDays.filter(x=>x.am&&x.pm));
 measure('morningHistory',pre,['am','fav']);
 for(const label of ['main','single','combined','outside','motorBoth','all']){
  const a=prev.filter(r=>label==='all'||(label==='motorBoth'?['single','combined'].includes(r.screen):label==='outside'?!r.screen:r.screen===label));
  measure('historical_'+label,a,['am','fav']);
 }
}

async function run(read,now){
 const keys=['morning:','axis-pair-batch:v1:','g2-payout-trial:v1:','g2-morning-selection:v1:','result-archive:v1:'].map(x=>x+date);
 const cache=new Map();
 for(const k of keys)cache.set(k,await read(k));
 const [m,p,t,,archive]=keys.map(k=>cache.get(k));
 assert(m?.date===date&&Array.isArray(m.records)&&archive?.date===date);
 const records=m.records,verified=records.filter(r=>r?.collectionPhase!=='outside_morning_window'&&w.validSavedMorningRecord(r,date));
 const main=w.axisPairBatchRead(p,records,date,now);
 const g=w.axisG2MorningRows(verified,date,archive,now);
 const get=async key=>{
  if(!cache.has(key)){
   assert(/^g2-before-frozen:v1:20261219:([1-9]|1[0-9]|2[0-4]):([1-9]|1[0-2])$/.test(key));
   cache.set(key,await read(key));
  }
  const v=cache.get(key);return v==null?null:JSON.stringify(v);
 };
 const kv={get:async key=>{
  if(!Array.isArray(key))return get(key);
  const result=new Map();for(const k of key)result.set(k,await get(k));return result;
 }};
 const view=await w.axisG2MorningDisplaySelection(kv,date,g,{main:[],upset:[],chaos:[]},[],main,records);
 const trial=view.g2PayoutTrial;
 log('SAVED',{date,asOf:new Date(now).toISOString(),records:records.length,verified:verified.length,main:!!main,strict:main?.selection==='strict15_25_v1',mainAt:main?.savedAt,mainStored:p?.rows?.length,trialStatus:view.g2PayoutTrialStatus,trialAt:trial?.savedAt,motor:trial?.version==='axis_motor_pair_26_45_v1',singleStored:t?.groups?.single?.length,combinedStored:t?.groups?.combined?.length});
 if(!main&&!trial)return;
 const selected=new Set([...(main?.rows||[]),...(trial?.groups?.single||[]),...(trial?.groups?.combined||[])].map(id));
 const before=await w.axisG2BeforeTenDisplay(kv,date,verified,g.filter(x=>selected.has(id(x))),now);
 log('BEFORE',{status:before.g2BeforeTenCoverage.status,count:before.g2NewResearchBeforeRows?.length});
 Object.assign(view,before);
 const assigned=w.axisNewResearchAssignments(date,records,archive,view,now);
 const batch=w.axisPairBatchOverlay(main,records,archive,before.g2PairBatchBeforeRows,now,before.g2NewResearchBeforeRows||[]);
 const primary=new Set((batch||[]).map(id)),all=[],groupRows=new Map();
 for(const [group,list] of [['main',batch],['single',assigned?.single],['combined',assigned?.combined]]){
  if(!list)continue;
  const filtered=group==='main'?list:list.filter(r=>!primary.has(id(r)));
  show(group,filtered);all.push(...filtered);
  for(const q of filtered){assert(!groupRows.has(id(q)));groupRows.set(id(q),{...q,label:group});}
 }
 log('COUNTS',{unique:selected.size,displayed:all.length,duplicates:all.length-new Set(all.map(id)).size});
 if(main&&trial&&all.length===selected.size&&new Set(all.map(id)).size===all.length)show('total',all);
 assert(main&&trial&&groupRows.size===selected.size);
 await research(read,now,m,archive,groupRows,cache);
 const samples=w.axisFavoriteSamples(main,records,date,archive,now);
 if(samples.status==='verified')log('EXTRA',tally(samples.rows.map(x=>({...x,actual:x.actual?.split('-').map(Number)}))));
}
if(process.argv[2]==='--self-test'){
 const orders=[[1,2,3],[1,2,4],[1,2,5],[1,2,6],[1,3,2],[1,3,4],[1,3,5],[1,3,6],[1,4,2],[1,4,3]];
 const x={orders,actual:[1,3,6],payout:1600,matched:true,status:'settled'};
 const v=tally([x,{...x,actual:[4,5,1],matched:false},{...x,status:'excluded'},null,{orders,status:'pending'},{orders,status:'upcoming'}]);
 assert.deepEqual([v.hit,v.miss,v.stake,v.paid,v.pending,v.excluded,v.upcoming,v.missing],[1,1,2000,1600,1,1,1,1]);
 assert.throws(()=>tally([{...x,orders:Array(10).fill([1,2,3])}]));
 assert.throws(()=>tally([{...x,matched:false}]));
 assert.deepEqual([[6,1,2],[1,5,6],[1,4,6],[1,2,3]].map(y=>status(orders,y)),[0,1,2,3]);
 assert.equal(status(null,[1,2,3]),null);
 assert.throws(()=>status(orders.slice(1),[1,2,3]));
 assert.equal(typeof w.axisNewResearchSaved,'function');
 assert.equal(typeof w.axisUnifiedSavedBefore,'function');
 const z=alternatives(orders,[],true);
 assert.deepEqual(z.flip2.slice(-2),[[2,1,4],[2,1,3]]);
 assert.deepEqual(z.split2.slice(-2),[[2,3,1],[2,1,3]]);
 assert.deepEqual(alternatives(orders,[],false).riskSplit,orders);
 for(const t of Object.values(z))status(t,[1,2,3]);
 log('TEST','ok');
}else if(process.argv[2]==='--audit')await readArchive(run);
else throw Error('Use --self-test or --audit');
