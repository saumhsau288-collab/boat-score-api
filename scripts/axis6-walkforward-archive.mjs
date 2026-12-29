import {readArchiveIndex} from './axis6-archive-index.mjs';
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
export async function collect(kv,dates){
 const rows=[],coverage=[];
 for(const date of [...new Set(dates)].sort()){
 const index=await readArchiveIndex(kv,date),c={date,slots:0,excluded:0,resultMissing:0,morningMissing:0,beforeMissing:0,morning:0,before:0};coverage.push(c);
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
 c.slots++;const r=s.result,m=s.morning,b=s.before;
 if(s.exclusion||r?.refundStatus&&r.refundStatus!=='none'){c.excluded++;continue;}
 const actual=r?.finishOrder?.slice(0,3),pay=r?.payouts?.length===1?r.payouts[0]:null;
 if(r?.verified!==true||r.refundStatus!=='none'||pay?.combination!==actual?.join('-')||!Number.isSafeInteger(pay?.yen)||pay.yen<=0){c.resultMissing++;continue;}
 const a=Date.parse(m?.capturedAt),d=Date.parse(m?.deadlineAt);
 if(Object.keys(s.players).length!==6||!(a<d)||new Date(a+32400000).getUTCHours()!==8){c.morningMissing++;continue;}
 const cs=m.courseStats;
 const courseOK=cs?.ready===true&&typeof cs.periodEnd==='string'&&cs.periodEnd.replace(/-/g,'')<date&&cs.rows?.length===6&&new Set(cs.rows.map(x=>x.boat)).size===6;
 const boats=[1,2,3,4,5,6].map(boat=>{
 const p=s.players[boat],t=p.stats,cr=courseOK?cs.rows.find(x=>x.boat===boat):null;
 return {boat,racerId:p.racerId,score:num(p.score,0,10000),st:num(t.averageST,.001,.5),motor:num(t.motor?.secondPlaceRate??t.motorSecondPlaceRate,0,100),course:cr?.status==='available'&&cr.rates?.length===3&&cr.rates.every(x=>num(x,0,100)!==null)?cr.rates:null};
 });
 const base={date,venue:s.venue,race:s.race,actual,payout:pay.yen,boats};
 rows.push({...base,phase:'morning',baseline:m.morningNewResearch?.scenarioOrders??null});c.morning++;
 const t=Date.parse(b?.capturedAt);
 if(!(a<t&&t<d&&d-t<=900000&&Date.parse(b.deadlineAt)===d)){c.beforeMissing++;continue;}
 // Only explicitly mapped pre-race fields may enter the model. No raw result or snapshot spread.
 rows.push({...base,phase:'before',baseline:null});c.before++;
 }}
 return {rows,coverage};
}
