// Research-only rank statistics v2. Does not alter worker, KV, or predictions.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const POLICY='axis6_rank_normal_only_v2';
const orderOK=x=>Array.isArray(x)&&x.length===6&&new Set(x).size===6&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
const identity=(r,date,v,n)=>r?.date===date&&r.venue===v&&r.race===n;
const nonfinish=/^(?:F|L|転|落|失|欠|不|妨|フライング|出遅れ|転覆|落水|失格|欠場|不完走|妨害失格)$/;
const norm=x=>String(x??'').normalize('NFKC').trim();
const blank=()=>Array.from({length:6},()=>Array(6).fill(0));
function classification(date,v,n,archive){
 const id=v+':'+n;
 if(archive?.date!==date)return 'archive_missing';
 const ex=archive.exclusions?.[id],r=archive.records?.[id];
 if(ex){
  if(!identity(ex,date,v,n))return 'exclusion_identity_unknown';
  if(Array.isArray(ex.boats)&&ex.boats.some(b=>nonfinish.test(norm(b.status))))return 'official_nonfinish';
  if(ex.refundStatus==='yes')return 'refund_yes';
  return 'explicit_exclusion';
 }
 if(!r)return 'result_missing';
 if(!identity(r,date,v,n))return 'result_identity_unknown';
 if(r.refundStatus==='yes')return 'refund_yes';
 if(Array.isArray(r.excludedBoats)&&r.excludedBoats.length)return 'explicit_exclusion';
 if(Array.isArray(r.raceTraits?.rows)&&r.raceTraits.rows.some(x=>nonfinish.test(norm(x.resultStatus))||nonfinish.test(norm(x.status))))return 'official_nonfinish';
 if(r.verified!==true||!orderOK(r.finishOrder))return 'result_unverified_or_incomplete';
 if(r.refundStatus!=='none')return 'refund_unknown';
 return 'normal';
}
export function summarizeRankAuditV2(date,morning,archive){
 const rows=Array.isArray(morning?.records)&&morning.date===date?morning.records:[];
 const out={date,version:2,policy:POLICY,sourceState:morning?.date===date&&Array.isArray(morning.records)&&archive?.date===date?'available':'missing',total:rows.length,matched:0,excluded:0,unconfirmed:0,invalid:0,firstRankWins:0,rankByFinish:blank(),reasons:{},records:[]};
 const counts=new Map();
 for(const r of rows){const id=r?.venue+':'+r?.race;counts.set(id,(counts.get(id)||0)+1);}
 function skip(reason,group){out[group]++;out.reasons[reason]=(out.reasons[reason]||0)+1;}
 for(const row of rows){
  const v=row?.venue,n=row?.race,id=v+':'+n;
  if(row?.date!==date||!Number.isInteger(v)||v<1||v>24||!Number.isInteger(n)||n<1||n>12||counts.get(id)!==1){skip('invalid_or_duplicate_race','invalid');continue;}
  const c=Date.parse(row.capturedAt),d=Date.parse(row.deadlineAt);
  if(!Number.isFinite(c)||!Number.isFinite(d)||c>=d||new Date(d+32400000).toISOString().slice(0,10).replaceAll('-','')!==date){skip('invalid_capture','invalid');continue;}
  const s=row.rankedScores;
  if(row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||!Array.isArray(s)||!orderOK(s.map(x=>x?.boat))||!s.every(x=>Number.isFinite(x.score))){skip('invalid_scores','invalid');continue;}
  const kind=classification(date,v,n,archive);
  if(kind!=='normal'){
   skip(kind,['official_nonfinish','refund_yes','explicit_exclusion'].includes(kind)?'excluded':'unconfirmed');continue;
  }
  const order=archive.records[id].finishOrder.slice(),ranked=s.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
  out.matched++;out.firstRankWins+=+(ranked[0]===order[0]);
  ranked.forEach((b,i)=>out.rankByFinish[i][order.indexOf(b)]++);
  out.records.push({venue:v,race:n,ranked,finishOrder:order,model:row.method??null,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,settlement:'normal',refundStatus:'none'});
 }
 assert.equal(out.total,out.matched+out.excluded+out.unconfirmed+out.invalid);
 out.firstRankWinRate=out.matched?out.firstRankWins/out.matched:null;
 return out;
}
export function aggregateV2(audits){
 const out={version:2,policy:POLICY,availableDays:0,skippedDays:[],matched:0,excluded:0,unconfirmed:0,invalid:0,firstRankWins:0,rankByFinish:blank()};
 const seen=new Set();
 for(const {date,audit:a} of audits){
  if(!a||a.date!==date||a.version!==2||a.policy!==POLICY||a.sourceState!=='available'||seen.has(date)||!Array.isArray(a.records)||a.records.length!==a.matched||!a.records.every(r=>r.settlement==='normal'&&r.refundStatus==='none'&&orderOK(r.ranked)&&orderOK(r.finishOrder))){out.skippedDays.push(date);continue;}
  // Reject duplicate race identities, and rebuild statistics from records rather than trusting matrices.
  if(new Set(a.records.map(r=>r.venue+':'+r.race)).size!==a.records.length){out.skippedDays.push(date);continue;}
  seen.add(date);out.availableDays++;
  for(const key of ['excluded','unconfirmed','invalid']){assert.ok(Number.isSafeInteger(a[key])&&a[key]>=0);out[key]+=a[key];}
  for(const r of a.records){out.matched++;out.firstRankWins+=+(r.ranked[0]===r.finishOrder[0]);r.ranked.forEach((b,i)=>out.rankByFinish[i][r.finishOrder.indexOf(b)]++);}
 }
 out.firstRankWinRate=out.matched?out.firstRankWins/out.matched:null;return out;
}
function selfTest(){
 const date='20261213',order=[1,2,3,4,5,6];
 const row=race=>({date,venue:1,race,capturedAt:'2026-12-12T23:00:00Z',deadlineAt:'2026-12-13T01:00:00Z',ready:true,officialVerified:true,statsVerified:true,rankedScores:order.map(boat=>({boat,score:60-boat}))});
 const rec=(race,refundStatus,extra={})=>({date,venue:1,race,verified:true,finishOrder:order,refundStatus,...extra});
 const morning={date,records:Array.from({length:12},(_,i)=>row(i+1))};
 const archive={date,records:{'1:1':rec(1,'none'),'1:2':rec(2,'yes'),'1:3':rec(3,'unknown'),'1:4':rec(4,'none'),'1:5':rec(5,'none'),'1:6':rec(6,'none',{finishOrder:[1,2,3,4,5]}),'1:7':rec(7,'none',{date:'20261212'}),'1:8':rec(8,'none'),'1:10':rec(10,'none'),'1:11':rec(11,'none'),'1:12':rec(12,'none',{finishOrder:[2,1,3,4,5,6]})},exclusions:{'1:4':{date,venue:1,race:4,boats:[{boat:6,status:'Ｆ'}]},'1:5':{date,venue:1,race:5,boats:[{boat:6,status:'転覆'}]},'1:8':{date:'20261212',venue:1,race:8},'1:10':{date,venue:1,race:10,refundStatus:'yes'}}};
 morning.records[10].capturedAt=morning.records[10].deadlineAt;
 const before=JSON.stringify({morning,archive}),a=summarizeRankAuditV2(date,morning,archive);
 assert.equal(JSON.stringify({morning,archive}),before);
 assert.deepEqual([a.total,a.matched,a.excluded,a.unconfirmed,a.invalid,a.firstRankWins],[12,2,4,5,1,1]);
 assert.equal(a.reasons.official_nonfinish,2);assert.equal(a.reasons.refund_yes,2);
 assert.equal(a.reasons.refund_unknown,1);assert.equal(a.reasons.exclusion_identity_unknown,1);
 for(const status of ['F','L','転','落','失','欠','不','妨','フライング','出遅れ','転覆','落水','失格','欠場','不完走','妨害失格']){
  const q=summarizeRankAuditV2(date,{date,records:[row(1)]},{date,records:{'1:1':rec(1,'none')},exclusions:{'1:1':{date,venue:1,race:1,boats:[{boat:6,status}]}}});
  assert.equal(q.matched,0);assert.equal(q.excluded,1);assert.equal(q.reasons.official_nonfinish,1);
 }
 const d=summarizeRankAuditV2(date,{date,records:[row(1),row(1)]},archive);assert.equal(d.invalid,2);assert.equal(d.matched,0);
 const missing=summarizeRankAuditV2(date,{date,records:[row(1)]},null);assert.equal(missing.unconfirmed,1);
 const agg=aggregateV2([{date,audit:{...a,version:1}},{date,audit:a},{date,audit:a}]);
 assert.equal(agg.availableDays,1);assert.equal(agg.skippedDays.length,2);assert.equal(agg.matched,2);assert.equal(agg.firstRankWinRate,.5);
 console.log('AXIS_RANK_V2_FIXTURE passed '+JSON.stringify({total:a.total,normal:a.matched,excluded:a.excluded,unconfirmed:a.unconfirmed,invalid:a.invalid,firstRankWins:a.firstRankWins,legacySkipped:true,duplicateRejected:true,sourceUnchanged:true}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)selfTest();
