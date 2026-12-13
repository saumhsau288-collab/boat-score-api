// Research-only. No network, credentials, KV writes, or prediction changes.
// Input: an authorized export of the existing morning:YYYYMMDD archive.
import fs from 'node:fs';
function motorCoverage(state,date){
 const count={total:0,verifiedBase:0,invalidBase:0,duplicate:0,cardMissing:0,identityMismatch:0,motorNumberSix:0,motor2PositiveSix:0,motor3PositiveSix:0,motorBothPositiveSix:0,zeroRateBoats:0,missingRateBoats:0,invalidRateBoats:0,orderConflictBoats:0};
 const rows=Array.isArray(state?.records)&&state.date===date?state.records:[];
 const jst=t=>Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,''):'';
 const six=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x?.boat)).size===6&&a.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6);
 const ids=a=>six(a)&&new Set(a.map(x=>String(x.racerId))).size===6&&a.every(x=>/^\d{4}$/.test(String(x.racerId)));
 const metric=(v,max)=>{if(v==null||typeof v==='string'&&v.trim()==='')return {status:'missing',value:null};if(!['number','string'].includes(typeof v))return {status:'invalid',value:null};const n=Number(v);return !Number.isFinite(n)||n<0||n>max?{status:'invalid',value:null}:n===0?{status:'zero',value:null}:{status:'valid',value:n};};
 const index=new Map();
 for(const x of rows){count.total++;const k=x?.venue+':'+x?.race;if(index.has(k)){count.duplicate++;index.set(k,null);}else index.set(k,x);}
 const byVenue={};
 for(const x of index.values()){
  const c=Date.parse(x?.capturedAt||''),d=Date.parse(x?.deadlineAt||'');
  const scores=x?.rankedScores;
  if(!x||x.date!==date||x.ready!==true||x.officialVerified!==true||x.statsVerified!==true||!Number.isInteger(x.venue)||x.venue<1||x.venue>24||!Number.isInteger(x.race)||x.race<1||x.race>12||jst(c)!==date||jst(d)!==date||c>=d||!six(scores)||!scores.every(y=>Number.isFinite(y.score))||scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(y=>y.boat).join('-')!==x.predictedOrder?.join('-')){count.invalidBase++;continue;}
  count.verifiedBase++;const v=byVenue[x.venue]??={verifiedBase:0,complete:0};v.verifiedBase++;
  const stats=x.raceCard?.statsByBoat,racers=x.raceCard?.racers;
  if(!Array.isArray(stats)||!Array.isArray(racers)){count.cardMissing++;continue;}
  if(!ids(stats)||!ids(racers)||!stats.every(s=>racers.some(r=>r.boat===s.boat&&String(r.racerId)===String(s.racerId)))){count.identityMismatch++;continue;}
  let numbers=0,second=0,third=0;
  for(const s of stats){
   const n=metric(s.motor?.number,999),a=metric(s.motor?.secondPlaceRate,100),b=metric(s.motor?.thirdPlaceRate,100);
   numbers+=+(n.status==='valid'&&Number.isInteger(n.value));
   count.zeroRateBoats+=+(a.status==='zero'||b.status==='zero');
   count.missingRateBoats+=+(a.status==='missing'||b.status==='missing');
   count.invalidRateBoats+=+(a.status==='invalid'||b.status==='invalid');
   const conflict=a.status==='valid'&&b.status==='valid'&&a.value>b.value;
   count.orderConflictBoats+=+conflict;
   second+=+(a.status==='valid'&&!conflict);third+=+(b.status==='valid'&&!conflict);
  }
  count.motorNumberSix+=+(numbers===6);count.motor2PositiveSix+=+(second===6);count.motor3PositiveSix+=+(third===6);
  const complete=numbers===6&&second===6&&third===6;count.motorBothPositiveSix+=+complete;v.complete+=+complete;
 }
 return {date,count,byVenue,scope:'authorized frozen raw morning export only; zero and missing excluded; no grade inference; aggregate only'};
}
function selfTest(){
 const date='20261203';const stats=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4100+i),motor:{number:i+1,secondPlaceRate:30,thirdPlaceRate:45}}));
 const row={date,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-02T23:01:00Z',deadlineAt:'2026-12-03T02:00:00Z',rankedScores:stats.map(x=>({boat:x.boat,score:7-x.boat})),predictedOrder:[1,2,3,4,5,6],raceCard:{statsByBoat:stats,racers:stats.map(x=>({boat:x.boat,racerId:x.racerId}))}};
 const run=x=>motorCoverage({date,records:x},date).count;const clone=()=>JSON.parse(JSON.stringify(row));
 let tests=0;const eq=(a,b)=>{tests++;if(a!==b)throw Error('fixture failure '+a+' != '+b);};
 eq(run([row]).motorBothPositiveSix,1);let x=clone();x.raceCard.statsByBoat[0].motor.secondPlaceRate=0;eq(run([x]).zeroRateBoats,1);eq(run([x]).motorBothPositiveSix,0);x=clone();delete x.raceCard.statsByBoat[0].motor;eq(run([x]).missingRateBoats,1);x=clone();x.raceCard.statsByBoat[0].motor.thirdPlaceRate=20;eq(run([x]).orderConflictBoats,1);x=clone();x.raceCard.statsByBoat[0].racerId='9999';eq(run([x]).identityMismatch,1);x=clone();x.capturedAt=x.deadlineAt;eq(run([x]).invalidBase,1);eq(run([row,row]).duplicate,1);eq(run([row,row]).motorBothPositiveSix,0);x=clone();x.raceCard.statsByBoat[0].motor.secondPlaceRate=101;eq(run([x]).invalidRateBoats,1);return tests;
}
if(process.argv.includes('--self-test'))console.log('AXIS_MOTOR_FIXTURES '+selfTest()+' passed');
else {
 const [file,date]=process.argv.slice(2);
 if(!file||!/^20\d{6}$/.test(date||''))throw Error('Usage: node motor-archive-coverage.mjs export.json YYYYMMDD');
 const state=JSON.parse(fs.readFileSync(file,'utf8'));
 if(state.date!==date||!Array.isArray(state.records))throw Error('Raw morning archive shape mismatch');
 console.log(JSON.stringify(motorCoverage(state,date),null,2));
}
