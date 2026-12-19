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
 const names='validSavedMorningRecord,axisPairBatchRead,axisG2MorningRows,axisG2MorningDisplaySelection,axisG2BeforeTenDisplay,axisPairBatchOverlay,axisNewResearchAssignments,axisFavoriteSamples';
 writeFileSync(file,source+'\nexport {'+names+'};\n',{flag:'wx',mode:0o600});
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
 const primary=new Set((batch||[]).map(id)),all=[];
 for(const [group,list] of [['main',batch],['single',assigned?.single],['combined',assigned?.combined]]){
  if(!list)continue;
  const filtered=group==='main'?list:list.filter(r=>!primary.has(id(r)));
  show(group,filtered);all.push(...filtered);
 }
 log('COUNTS',{unique:selected.size,displayed:all.length,duplicates:all.length-new Set(all.map(id)).size});
 if(main&&trial&&all.length===selected.size&&new Set(all.map(id)).size===all.length)show('total',all);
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
 log('TEST','ok');
}else if(process.argv[2]==='--audit')await readArchive(run);
else throw Error('Use --self-test or --audit');
