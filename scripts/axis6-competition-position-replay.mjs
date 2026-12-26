// Read-only paired historical diagnostic. No changes to live forecasts or KV.
// Reconstructed prior-day official result evidence is NOT point-in-time captured evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {competitionExperience} from '../axis6-competition-experience.mjs';
const index=JSON.parse(readFileSync(process.argv[2],'utf8'));
assert.equal(index.version,'axis6_official_index_v1');
const {ACCOUNT,TOKEN,KV}=process.env;
assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
async function get(key){
 for(let n=0;n<3;n++){
  try {const r=await fetch(root+encodeURIComponent(key),{method:'GET',headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
   if(r.status===404)return null;if(!r.ok)throw Error('Archive read HTTP '+r.status);return await r.json();
  }catch(e){if(n===2)throw e;await new Promise(r=>setTimeout(r,500*(n+1)));}
 }
}
const temp=new URL('../.axis-grade-compare-'+randomUUID()+'.mjs',import.meta.url);
writeFileSync(temp,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement};',{flag:'wx'});
let w;try{w=await import(temp);}finally{unlinkSync(temp);}
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(String)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
const strengths=[1,2,4];
const totals={},days=[],strictAvailable=String(index.availableFrom),now=Date.now();
function expFor(id,date){
 const h=index.racers[id]?.competitionHistory;
 if(!h)return {strict:0,reconstructed:0,sgMeetings:0,regularity:0};
 const e=competitionExperience(h,date);
 const value=e=>e.groups?.SG?.starts?2:(e.groups?.G1?.starts||e.groups?.PG1?.starts)?1:0;
 // Reconstructed: historical event day strictly earlier, never target-day outcomes.
 // Only merged verified rows are used; acquired timestamp is NOT backdated or altered.
 const prior=h.rows.filter(r=>r.verified===true&&r.date<date);
 const sgMeetings=new Set(prior.filter(r=>r.grade==='SG').map(r=>r.meetingId)).size;
 const g1=prior.some(r=>['G1','PG1'].includes(r.grade));
 return {strict:date>=strictAvailable?value(e):0,reconstructed:sgMeetings?2:g1?1:0,sgMeetings,regularity:sgMeetings>=3?3:sgMeetings===2?2:sgMeetings===1?1:g1?1:0,prior:prior.length};
}
// Fix the original ticket count for every first-place boat (or every first/second prefix).
// All candidates within each prefix use the same prior order; experience never changes a winner quota.
function rerank(base,all,e,weight,mode){
 const key=t=>mode==='third_only'?t.slice(0,2).join('-'):String(t[0]);
 const inBase=new Set(base.map(String)),ordered=[...base,...all.filter(t=>!inBase.has(String(t)))];
 assert(valid(ordered,120));
 const groups=Map.groupBy(base,key),out=[];
 for(const [prefix,old] of groups){
  const z=ordered.filter(t=>key(t)===prefix).map((t,i)=>{
   const bonus=mode==='second_only'?e[t[1]-1]:mode==='third_only'?e[t[2]-1]:e[t[1]-1]+e[t[2]-1];
   return {t,i,s:-i+weight*bonus};
  });
  out.push(...z.sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,old.length).map(v=>v.t));
 }
 assert(valid(out,10));
 const histogram=(a,f)=>JSON.stringify([...Map.groupBy(a,f)].map(([k,v])=>[k,v.length]).sort());
 assert.equal(histogram(out,t=>t[0]),histogram(base,t=>t[0]));
 if(mode==='third_only')assert.equal(histogram(out,key),histogram(base,key));
 return out;
}
function stat(out,k,picks,actual,pay,baseHit,base){
 const hit=picks.some(t=>String(t)===String(actual));const s=out[k]??={n:0,hits:0,paid:0,changed:0,gains:0,losses:0,firstCovered:0,secondCovered:0,thirdCovered:0,firstSecondCovered:0,firstThirdCovered:0};
 s.n++;s.hits+=+hit;s.paid+=hit?pay:0;
 s.changed+=+(picks.map(String).sort().join('|')!==base.map(String).sort().join('|'));
 s.gains+=+(hit&&!baseHit);s.losses+=+(!hit&&baseHit);
 s.firstCovered+=+picks.some(t=>t[0]===actual[0]);
 s.secondCovered+=+picks.some(t=>t[1]===actual[1]);s.thirdCovered+=+picks.some(t=>t[2]===actual[2]);
 s.firstSecondCovered+=+picks.some(t=>t[0]===actual[0]&&t[1]===actual[1]);
 s.firstThirdCovered+=+picks.some(t=>t[0]===actual[0]&&t[2]===actual[2]);
}
const keys={stats: {},racers:{}};
for(let d=21;d<=25;d++){
 const date='202612'+d, day={date,groups:{}};days.push(day);
 const [state,rawMain,rawTrial,archive]=await Promise.all(['morning:','axis-pair-batch:v1:','g2-payout-trial:v1:','result-archive:v1:'].map(p=>get(p+date)));
 if(state?.date!==date||!Array.isArray(state.records)||!rawMain||!rawTrial||archive?.date!==date){day.status='missing';continue;}
 const pair=w.axisPairBatchRead(rawMain,state.records,date,now);
 const morning=w.axisG2MorningRows(state.records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
 const trial=pair&&w.axisFocusRead(rawTrial,date,morning,pair,state.records,now);
 if(!trial){day.status='invalid_saved';continue;}
 const by=new Map();for(const m of state.records){const k=m.venue+':'+m.race;by.set(k,by.has(k)?null:m);}
 for(const [category,list] of Object.entries({main:pair.rows,hole:trial.groups.single,chaos:trial.groups.combined})){
  const g=day.groups[category]={selected:list.length,settled:0,excluded:0,other:0,missingCard:0,missingScenario:0,missingIdentity:0,classAvailable:0,experienced:0,regularExperienced:0,strictExperienced:0,models:{}};
  for(const p of list){
   const m=by.get(p.venue+':'+p.race),pred=category==='main'?p:p.forecast;
   if(!m||!valid(pred?.orders,10)){g.missingCard++;continue;}
   const q=w.axisNewResearchSettlement(pred,m,archive,date,now);
   if(q.status==='excluded'){g.excluded++;continue;}if(q.status!=='settled'){g.other++;continue;}g.settled++;
   const racers=m.raceCard?.racers,stats=m.raceCard?.statsByBoat;
   if(!Array.isArray(racers)||racers.length!==6||new Set(racers.map(v=>v.boat)).size!==6||new Set(racers.map(v=>String(v.racerId))).size!==6||!racers.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6&&/^\d{4}$/.test(String(v.racerId))&&index.racers[String(v.racerId)])){g.missingIdentity++;continue;}
   for(const [name,rows] of Object.entries({stats,racers}))for(const v of (Array.isArray(rows)?rows:[]))for(const k of Object.keys(v))keys[name][k]=(keys[name][k]??0)+1;
   const classFor=v=>[v.grade,v.class,v.racerClass,v.racerGrade].find(x=>['A1','A2','B1','B2'].includes(x));
   if(racers.every(v=>classFor(v)||classFor((Array.isArray(stats)?stats.find(x=>x.boat===v.boat):null)??{})))g.classAvailable++;
   const all=m.morningNewResearch?.scenarioOrders;
   if(!valid(all,120)){g.missingScenario++;continue;}
   const e=racers.slice().sort((a,b)=>a.boat-b.boat).map(v=>expFor(String(v.racerId),date));
   g.experienced+=+e.some(v=>v.reconstructed>0);g.regularExperienced+=+e.some(v=>v.sgMeetings>=3);g.strictExperienced+=+e.some(v=>v.strict>0);
   const base=pred.orders,baseHit=base.some(t=>String(t)===String(q.actual));
   const models={A_saved:base};
   for(const mode of ['second_only','third_only','second_third'])for(const weight of strengths){
    models[mode+'_experience_'+weight]=rerank(base,all,e.map(v=>v.reconstructed),weight,mode);
    models[mode+'_frequency_'+weight]=rerank(base,all,e.map(v=>v.regularity),weight,mode);
   }
   models.strict_third=rerank(base,all,e.map(v=>v.strict),1,'third_only');
   for(const [k,picks] of Object.entries(models)){stat(g.models,k,picks,q.actual,q.payout,baseHit,base);stat(totals[category]??={},k,picks,q.actual,q.payout,baseHit,base);}
  }
 }
 day.status='compared';
}
for(const t of [...Object.values(totals),...days.flatMap(d=>Object.values(d.groups).map(g=>g.models))])for(const s of Object.values(t)){
 s.hitPct=s.n?100*s.hits/s.n:null;s.returnPct=s.n?s.paid/(s.n*10):null;
}
const report={scope:'retrospective reconstructed prior-date evidence; strict captured evidence separate; not an approved forecast',indexAvailableFrom:strictAvailable,days,totals,archivedFields:keys,notes:['A is actual saved ten. Candidate ranking fixes each winner quota (third_only also fixes each first-second quota). Prior observed SG=2, G1/PG1=1; distinct SG frequency capped at 3. Fixed weights in within-prefix rank units.','B/C not tested unless verified historical racer class and traits available; no class inference.','No tuning or live activation.']};
mkdirSync('results/competition-position-replay',{recursive:true});writeFileSync('results/competition-position-replay/comparison.json',JSON.stringify(report,null,2)+'\n');
console.log('AXIS_COMPETITION_POSITION_REPLAY '+JSON.stringify(report));
