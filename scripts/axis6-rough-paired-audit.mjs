// Read-only matched-cohort audit for frozen AXIS6 rough strict views.
// Usage: node scripts/axis6-rough-paired-audit.mjs verified-mixed-view.json [...]
// No network, no KV writes. Only use authenticated exported axisMixedResultView objects.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const modes=['baseline10','reverse10','base8reverse4'];
const fail=m=>{throw Error(m)};
const validTicket=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
const ticket=t=>t.join('-');
const validOrders=(ts,n)=>Array.isArray(ts)&&ts.length===n&&ts.every(validTicket)&&new Set(ts.map(ticket)).size===n;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const time=t=>typeof t==='string'&&Number.isFinite(Date.parse(t));
const empty=()=>Object.fromEntries(modes.map(k=>[k,{races:0,hits:0,points:0,paidYen:0}]));
const newDelta=()=>({gained:0,lost:0,both:0,neither:0,gainedPaidYen:0,lostPaidYen:0});
const summary=()=>({methods:empty(),pairs:{reverse10:newDelta(),base8reverse4:newDelta()},selected:0,settled:0,pending:0,excluded:0});
function add(s,row,base){
 s.selected++;
 if(row.status!=='settled'){s[row.status]++;return;}
 s.settled++;
 const all={baseline10:base.orders,reverse10:row.orders10,base8reverse4:row.orders12},actual=ticket(row.actual);
 const hits=Object.fromEntries(modes.map(k=>[k,all[k].some(t=>ticket(t)===actual)]));
 for(const k of modes){const v=s.methods[k];v.races++;v.points+=all[k].length;if(hits[k]){v.hits++;v.paidYen+=row.payout;}}
 for(const k of modes.slice(1)){const p=s.pairs[k],a=hits.baseline10,b=hits[k];if(a&&b)p.both++;else if(!a&&!b)p.neither++;else if(b){p.gained++;p.gainedPaidYen+=row.payout;}else{p.lost++;p.lostPaidYen+=row.payout;}}
}
function finish(s){for(const v of Object.values(s.methods)){v.hitRate=v.races?100*v.hits/v.races:null;v.stakeYen=100*v.points;v.returnRate=v.stakeYen?100*v.paidYen/v.stakeYen:null;}return s;}
export function audit(views){
 if(!Array.isArray(views)||!views.length)fail('no views');
 const total=summary(),days={},details=[],dateSet=new Set();
 for(const v of views){
  const date=v?.date,s=v?.roughStrictView;
  if(!/^\d{8}$/.test(date)||dateSet.has(date)||!time(v.savedAt)||s?.version!=='axis6_rough_strict_10_12_v1'||s.status!=='saved'||!Array.isArray(s.rows)||!Array.isArray(v.groups?.rough))fail('missing or duplicate verified saved view');
  dateSet.add(date);const d=days[date]=summary(),map=new Map();
  for(const p of v.groups.rough){
   if(typeof p.raceId!=='string'||!p.raceId.startsWith(date+':')||map.has(p.raceId)||!validOrders(p.orders,10))fail('invalid or duplicate baseline');
   map.set(p.raceId,p);
  }
  if(!Number.isInteger(s.counts?.missing)||s.counts.missing<0||!Number.isInteger(s.counts?.notSelected)||s.counts.notSelected<0||s.counts.source!==map.size||s.rows.length+s.counts.missing+s.counts.notSelected!==map.size)fail('source count mismatch');
  const seen=new Set();
  for(const r of s.rows){
   const p=map.get(r.raceId);
   if(!p||seen.has(r.raceId)||p.venue!==r.venue||p.race!==r.race||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt||!time(r.capturedAt)||!time(r.deadlineAt)||Date.parse(r.capturedAt)>=Date.parse(r.deadlineAt)||!validOrders(r.orders10,10)||!validOrders(r.orders12,12)||!Number.isFinite(r.gap12)||r.gap12<0||r.gap12>5||!Number.isFinite(r.gap45)||r.gap45<5)fail('invalid matched race');
   seen.add(r.raceId);
   if(!['settled','pending','excluded'].includes(r.status))fail('unexpected status');
   if(r.status==='settled'&&(!validTicket(r.actual)||!Number.isSafeInteger(r.payout)||r.payout<=0||p.status!=='settled'||!same(p.actual,r.actual)||p.payout!==r.payout))fail('settlement mismatch');
   if(r.status==='excluded'&&p.status!=='excluded')fail('exclusion mismatch');
   add(d,r,p);add(total,r,p);
   if(r.status==='settled'){const actual=ticket(r.actual);details.push({date,raceId:r.raceId,actual,payout:r.payout,baseline10:p.orders.some(t=>ticket(t)===actual),reverse10:r.orders10.some(t=>ticket(t)===actual),base8reverse4:r.orders12.some(t=>ticket(t)===actual)});}
  }
  finish(d);
 }
 return {scope:'frozen matched cohort; authenticated export required; no independent proof of export origin',total:finish(total),days,details};
}
function selfTest(){
 const t=s=>s.split(' ').map(x=>x.split('-').map(Number));
 const base=t('1-2-3 1-2-4 1-3-2 1-3-4 1-4-2 1-4-3 2-1-3 2-1-4 2-3-1 2-3-4');
 const reverse=t('4-1-2 1-2-4 1-3-2 1-3-4 1-4-2 1-4-3 2-1-3 2-1-4 2-3-1 2-3-4');
 const twelve=[...base.slice(0,8),...t('4-1-2 4-2-1 3-1-2 3-2-1')];
 const date='20270102',at='2027-01-01T22:00:00Z',deadlineAt='2027-01-02T05:00:00Z';
 const rows=['1-2-3','4-1-2','2-3-4','6-5-4'].map((a,i)=>({raceId:date+':01:'+(i+1),venue:1,race:i+1,capturedAt:at,deadlineAt,gap12:3,gap45:8,orders10:reverse,orders12:twelve,status:'settled',actual:t(a)[0],payout:1000*(i+1)}));
 const v={date,savedAt:at,roughStrictView:{version:'axis6_rough_strict_10_12_v1',status:'saved',counts:{source:4,missing:0,notSelected:0},rows},groups:{rough:rows.map(r=>({...r,orders:base}))}};
 const a=audit([v]).total;
 assert.equal(a.methods.baseline10.hits,2);assert.equal(a.methods.reverse10.hits,2);assert.equal(a.methods.base8reverse4.hits,2);
 assert.equal(a.methods.base8reverse4.stakeYen,4800);assert.equal(a.methods.base8reverse4.paidYen,3000);assert.equal(a.methods.base8reverse4.returnRate,62.5);
 assert.deepEqual(a.pairs.reverse10,{gained:1,lost:1,both:1,neither:1,gainedPaidYen:2000,lostPaidYen:1000});
 assert.deepEqual(a.pairs.base8reverse4,{gained:1,lost:1,both:1,neither:1,gainedPaidYen:2000,lostPaidYen:3000});
 const pending=structuredClone(v);pending.roughStrictView.rows[0].status='pending';assert.equal(audit([pending]).total.methods.baseline10.races,3);
 const bad=structuredClone(v);bad.roughStrictView.rows[0].payout=999;assert.throws(()=>audit([bad]),/settlement mismatch/);
 assert.throws(()=>audit([v,v]),/duplicate/);
 console.log('paired rough audit self-test PASS (fixtures only, not measured performance)');
}
const args=process.argv.slice(2);
if(args[0]==='--self-test')selfTest();
else if(args.length){const views=args.flatMap(f=>{const x=JSON.parse(readFileSync(f,'utf8'));return Array.isArray(x)?x:[x];});console.log(JSON.stringify(audit(views),null,2));}
