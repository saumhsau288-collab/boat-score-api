// Read-only retrospective comparison of independent single-order methods.
// Input: JSON array of {row,before,result}; before may be null.
// node scripts/research-independent-venue.mjs pairs.json
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {generateTwelveIndependentMethods,METHOD_IDS,METHOD_VERSION} from '../generate-twelve-independent-methods.mjs';
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x.boat)).size===6&&a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6);
const num=(x,min,max)=>x!=null&&typeof x!=='boolean'&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>=min&&Number(x)<=max?Number(x):NaN;
const validOrder=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
const norm=x=>String(x||'').replace(/\s/g,'');
function project(row,before){
 const end=Date.parse(row?.deadlineAt),at=Date.parse(row?.capturedAt);
 if(!row||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||row.collectionPhase!=='morning_08'||!/^20\d{6}$/.test(row.date)||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||!Number.isFinite(at)||!Number.isFinite(end)||at>=end)return null;
 const local=new Date(at+32400000);
 if(local.getUTCHours()!==8||local.toISOString().slice(0,10).replaceAll('-','')!==row.date)return null;
 const stats=row.raceCard?.statsByBoat,people=row.raceCard?.racers;
 if(!six(stats)||!six(people)||!people.every(p=>/^\d{4}$/.test(String(p.racerId))&&norm(p.name))||new Set(people.map(p=>String(p.racerId))).size!==6||!stats.every(t=>people.some(p=>p.boat===t.boat&&String(p.racerId)===String(t.racerId))))return null;
 const bt=Date.parse(before?.capturedAt),verified=before?.date===row.date&&before.venue===row.venue&&before.race===row.race&&before.deadlineAt===row.deadlineAt&&bt>=at&&bt<end&&end-bt<=900000;
 const st=verified&&before.start?.verified===true&&six(before.start.rows)&&new Set(before.start.rows.map(x=>x.course)).size===6&&before.start.rows.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6)?before.start.rows:[];
 const ex=verified&&before.exhibition?.verified===true&&six(before.exhibition.rows)&&before.exhibition.rows.every(x=>people.some(p=>p.boat===x.boat&&norm(p.name)===norm(x.name)))?before.exhibition.rows:[];
 const racers=stats.map(t=>({boat:t.boat,course:st.find(x=>x.boat===t.boat)?.course,nationalRate:num(t.nationwide?.winRate,.01,10),localRate:num(t.local?.winRate,0,10),averageST:num(t.averageST,.001,.5),motor2Rate:num(t.motor?.secondPlaceRate,.01,100),exhibitionTime:num(ex.find(x=>x.boat===t.boat)?.exhibitionTime,5,9),last50CoursePodiumRate:NaN}));
 return generateTwelveIndependentMethods({racers}).methods;
}
function settlement(row,r){
 if(!row||!r||r.verified!==true||r.refundStatus!=='none'||r.date!==row.date||r.venue!==row.venue||r.race!==row.race||!(Date.parse(row.deadlineAt)<Date.now())||!Array.isArray(r.finishOrder)||r.finishOrder.length!==6||new Set(r.finishOrder).size!==6||!r.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return null;
 const actual=r.finishOrder.slice(0,3).join('-'),p=r.payouts?.filter(x=>x.combination===actual&&Number.isSafeInteger(x.yen)&&x.yen>0)||[];
 return {actual,payout:p.length===1?p[0].yen:null};
}
function compare(pairs){
 assert.ok(Array.isArray(pairs));
 const id=x=>[x?.row?.date,x?.row?.venue,x?.row?.race].join(':');
 const counts=new Map();for(const x of pairs)counts.set(id(x),(counts.get(id(x))||0)+1);
 const methods=METHOD_IDS;
 const fresh=()=>({n:0,hits:0,payoutMatched:0,returnYen:0});
 const venues={},nation={},skipped={duplicates:0,invalid:0};
 for(const x of pairs){
  if(counts.get(id(x))!==1){skipped.duplicates++;continue;}
  const {row,before,result}=x;const actual=settlement(row,result),p=project(row,before);
  if(!actual||!p){skipped.invalid++;continue;}
  // Independent methods are reconstructed, NOT frozen forecasts. Do not mix them
  // with saved 10/20-point production rates or call them pre-deadline predictions.
  const orders=Object.fromEntries(METHOD_IDS.filter(k=>p[k]?.status==='predicted'&&validOrder(p[k].trifecta)).map(k=>[k,p[k].trifecta]));
  const mask=methods.slice(0,METHOD_IDS.length).reduce((m,k,i)=>m+(orders[k]?2**i:0),0);
  if(!mask)continue;
  for(const group of [nation,venues[row.venue]??={}]){
   const q=group[mask]??={n:0,methods:{}};q.n++;
   for(const [k,order] of Object.entries(orders)){const t=q.methods[k]??=fresh(),hit=order.join('-')===actual.actual;t.n++;t.hits+=+hit;if(actual.payout!==null){t.payoutMatched++;if(hit)t.returnYen+=actual.payout;}}
  }
 }
 return {version:METHOD_VERSION,mode:'reconstructed_single_order_only',input:pairs.length,skipped,nation,venues,notes:['Each availability mask represents exactly the same races for its methods.','No frozen independent prediction archive; no automatic blue-frame adoption.','Course-specific recent-50 feature unavailable; favorite-6 abstains.']};
}
function selfTest(){
 const boats=[1,2,3,4,5,6],date='20261212',row={date,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:'2026-12-11T23:30:00Z',deadlineAt:'2026-12-12T01:00:00Z',raceCard:{racers:boats.map(boat=>({boat,racerId:String(4000+boat),name:'試験'+boat})),statsByBoat:boats.map(boat=>({boat,racerId:String(4000+boat),nationwide:{winRate:8-boat*.5},local:{winRate:7-boat*.4},averageST:.12+boat*.01,motor:{secondPlaceRate:30+boat}}))}};
 const before={date,venue:1,race:1,deadlineAt:row.deadlineAt,capturedAt:'2026-12-12T00:50:00Z',start:{verified:true,rows:boats.map(boat=>({boat,course:boat}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験'+boat,exhibitionTime:6.6+boat*.01}))}};
 const result={date,venue:1,race:1,verified:true,refundStatus:'none',finishOrder:boats,payouts:[{combination:'1-2-3',yen:1500}]};
 const a=project(row,before);assert.equal(a['favorite-1'].trifecta.join('-'),'1-2-3');assert.equal(a['favorite-6'].status,'abstain');assert.equal(project(row,{...before,capturedAt:row.deadlineAt})['favorite-3'].status,'abstain');
 const x={row,before,result},q=compare([x]);assert.equal(Object.values(q.venues[1])[0].methods['favorite-1'].hits,1);assert.equal(compare([x,x]).skipped.duplicates,2);assert.equal(compare([{...x,result:{...result,refundStatus:'yes'}}]).skipped.invalid,1);
 assert.equal(project({...row,raceCard:{...row.raceCard,racers:row.raceCard.racers.slice(0,5)}},before),null);
 console.log('PASS: independent single-order synthetic checks');
}
selfTest();
if(process.argv[2]&&process.argv[2]!=='--self-test')console.log(JSON.stringify(compare(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2));
