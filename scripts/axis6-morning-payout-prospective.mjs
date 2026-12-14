import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadResearchWorker} from './axis6-g2-position-mix-fixture.mjs';
const {ACCOUNT,TOKEN,KV}=process.env;
if(process.argv[2]!=='selftest'){assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);assert.ok(TOKEN);}
const m=await loadResearchWorker(fs.readFileSync('worker.js','utf8')+'\nexport {validSavedMorningRecord};\n');
const key=o=>o.join('-'),id=p=>p.venue+':'+p.race;
async function read(k){
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/'+encodeURIComponent(k),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(r.status===404)return null;if(!r.ok)throw Error('archive read HTTP '+r.status);return r.json();
}
const bands=['lt1000','1000to1999','2000to2999','3000to4999','5000to9999','ge10000'];
const empty=()=>({n:0,high2:0,high3:0,bands:Object.fromEntries(bands.map(k=>[k,0]))});
const plus=(t,o)=>{t.n++;t.high2+=+(o>=2000);t.high3+=+(o>=3000);t.bands[bands[o<1000?0:o<2000?1:o<3000?2:o<5000?3:o<10000?4:5]]++;};
const patterns=(p,scores,venue)=>{
  const [a,b,c]=p,outer=p.slice(0,3).filter(x=>x>=4).length,one=p.indexOf(1)+1;
  const zone=one===1?'first':one<=3?'second_third':'fourth_sixth';
  const base=zone+'|outer'+outer,byBoat=new Map(scores.map(q=>[q.boat,q.score]));
  const gap=(i,j)=>byBoat.get(p[i])-byBoat.get(p[j]);
  const band=x=>x<5?'lt5':x<10?'5to10':'ge10';
  const adj=Math.abs(b-a)===1?(b<a?'inside_adjacent':'outside_adjacent'):'separate';
  const leadGap=band(gap(0,1)),cutGap=band(gap(2,3));
  const oneGap=band(byBoat.get(a)-byBoat.get(1));
  const shape=(a<=3?'inner':'outer')+'|'+adj;
  return {'type_lead_gap':base+'|'+leadGap,'type_cut_gap':base+'|'+cutGap,'type_neighbor':base+'|'+shape,'type_venue':base+'|venue'+venue,'lead_gap':leadGap,'cut_gap':cutGap,'one_gap':oneGap,'venue':String(venue),'type_one_gap':base+'|'+oneGap,'type_leader':base+'|lead'+a,'nine_type':base,'leader':String(a),'boat1_rank':String(one),'outer_count':String(outer),'top3_set':key(p.slice(0,3).sort((a,b)=>a-b)),'rank12':a+'-'+b,'leader_neighbor':(a<=3?'inner':'outer')+'|'+(Math.abs(b-a)===1?(b<a?'inside_adjacent':'outside_adjacent'):'separate')};
};
const quotas={low:20,high2:30,high3:30},groups=Object.keys(quotas);
const families=['nine_type','leader','boat1_rank','outer_count','leader_neighbor','type_lead_gap','type_cut_gap','type_neighbor','type_one_gap','type_leader','venue','type_venue'];
const date='20261215',trainDates=['20261210','20261211','20261212'];
const jst=(d,t)=>Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T'+t+'+09:00');
const keyDate=p=>p.venue+':'+p.race;
const fixed='axis_morning_payout_80_v1';
function eligible(rows,d,at){
 const counts=new Map();for(const p of rows)counts.set(id(p),(counts.get(id(p))||0)+1);
 return rows.filter(r=>{const c=Date.parse(r.capturedAt);return counts.get(id(r))===1&&r.collectionPhase==='morning_08'&&m.validSavedMorningRecord(r,d)&&new Date(c+32400000).getUTCHours()===8&&c<=at&&Date.parse(r.deadlineAt)>at;});
}
function outcome(r,results,d,now){
 const k=id(r),f=results?.date===d?results.records?.[k]:null,ex=results?.date===d?results.exclusions?.[k]:null;
 if(Date.parse(r.deadlineAt)>now)return {status:'pending'};
 if(ex||f?.refundStatus==='yes')return {status:'excluded'};
 if(f?.verified!==true||f.refundStatus!=='none'||f.date!==d||f.venue!==r.venue||f.race!==r.race||!Array.isArray(f.finishOrder)||f.finishOrder.length!==6||new Set(f.finishOrder).size!==6||!f.finishOrder.every(x=>Number.isInteger(x)&&x>=1&&x<=6))return {status:'pending'};
 const a=key(f.finishOrder.slice(0,3)),pay=f.payouts?.length===1?f.payouts[0]:null;
 return pay?.combination===a&&Number.isSafeInteger(pay.yen)&&pay.yen>0?{status:'settled',yen:pay.yen}:{status:'pending'};
}
function fit(data){
 const all=empty(),by={};for(const p of data){plus(all,p.yen);for(const f of families)plus((by[f]??={})[p.features[f]]??=empty(),p.yen);}
 assert.ok(all.n>=100,'insufficient training');
 const count=(t,k)=>k==='low'?t.n-t.high2:t[k];
 return {n:all.n,score:(p,k)=>families.reduce((n,f)=>{const t=by[f]?.[p.features[f]]??empty();return n+(count(t,k)+20*count(all,k)/all.n)/(t.n+20);},0)/families.length};
}
function select(pool,score){
 const used=new Set(),out=Object.fromEntries(groups.map(k=>[k,[]]));
 const ranks=Object.fromEntries(groups.map(k=>[k,pool.slice().sort((a,b)=>score(b,k)-score(a,k)||a.venue-b.venue||a.race-b.race)]));
 for(let i=0;i<30;i++)for(const k of ['high3','low','high2'])if(i<quotas[k]){
  const p=ranks[k].find(x=>!used.has(id(x)));if(!p)continue;used.add(id(p));out[k].push({venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,type:p.features.nine_type,score:score(p,k)});
 }
 assert.equal(used.size,Math.min(pool.length,80));return out;
}
const mode=process.argv[2],file=process.argv[3]||'axis-morning-80r.json';
if(mode==='selftest'){
 const pool=Array.from({length:90},(_,i)=>({venue:1+Math.floor(i/12),race:1+i%12,features:{nine_type:'synthetic'}}));
 const q=select(pool,()=>.5);
 assert.deepEqual(Object.fromEntries(groups.map(k=>[k,q[k].length])),quotas);
 assert.equal(new Set(groups.flatMap(k=>q[k].map(id))).size,80);
 console.log('AXIS_80R_SELFTEST passed');
}else if(mode==='capture'){
 const now=Date.now();assert.ok(now>=jst(date,'09:15:00')&&now<jst(date,'09:30:00'),'capture window is 09:15–09:29 JST on 2026-12-15');
 const training=[];
 for(const d of trainDates){
  const [morning,res]=await Promise.all([read('morning:'+d),read('result-archive:v1:'+d)]);
  for(const p of eligible(morning?.date===d?morning.records??[]:[],d,jst(d,'09:15:00'))){const o=outcome(p,res,d,now);if(o.status==='settled')training.push({features:patterns(p.predictedOrder,p.rankedScores,p.venue),yen:o.yen});}
 }
 const model=fit(training),morning=await read('morning:'+date),at=Date.now();
 assert.ok(at<jst(date,'09:30:00'),'capture window expired');
 const pool=eligible(morning?.date===date?morning.records??[]:[],date,at).map(p=>({venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,features:patterns(p.predictedOrder,p.rankedScores,p.venue)}));
 assert.ok(pool.length>0,'morning archive unavailable');
 const chosen=select(pool,model.score),saved=Date.now();assert.ok(saved<jst(date,'09:30:00')&&groups.flatMap(k=>chosen[k]).every(p=>Date.parse(p.deadlineAt)>saved));
 const snapshot={version:fixed,date,savedAt:new Date(saved).toISOString(),trainingDates:trainDates,trainingN:model.n,eligible:pool.length,quotas,groups:chosen};
 fs.writeFileSync(file,JSON.stringify(snapshot,null,2),{flag:'wx',mode:0o600});
 console.log('AXIS_80R_CAPTURE '+JSON.stringify({date,savedAt:snapshot.savedAt,eligible:pool.length,trainingN:model.n,selected:Object.fromEntries(groups.map(k=>[k,chosen[k].length]))}));
}else if(mode==='settle'){
 const q=JSON.parse(fs.readFileSync(file,'utf8')),at=Date.parse(q.savedAt);
 assert.ok(q.version===fixed&&q.date===date&&at>=jst(date,'09:15:00')&&at<jst(date,'09:30:00')&&JSON.stringify(q.quotas)===JSON.stringify(quotas));
 const all=groups.flatMap(k=>q.groups[k]);assert.equal(new Set(all.map(id)).size,all.length);assert.equal(all.length,Math.min(q.eligible,80));
 for(const k of groups)assert.ok(q.groups[k].length<=quotas[k]&&q.groups[k].every(p=>Number.isInteger(p.venue)&&p.venue>=1&&p.venue<=24&&Number.isInteger(p.race)&&p.race>=1&&p.race<=12&&Date.parse(p.capturedAt)<=at&&Date.parse(p.deadlineAt)>at));
 const results=await read('result-archive:v1:'+date),out={};
 for(const k of groups){const t=empty();let pending=0,excluded=0;for(const p of q.groups[k]){const o=outcome(p,results,date,Date.now());if(o.status==='settled')plus(t,o.yen);else if(o.status==='excluded')excluded++;else pending++;}out[k]={selected:q.groups[k].length,pending,excluded,...t};}
 console.log('AXIS_80R_SETTLEMENT '+JSON.stringify({date,savedAt:q.savedAt,groups:out}));
 fs.writeFileSync('axis-morning-80r-settlement.json',JSON.stringify({date,savedAt:q.savedAt,groups:out},null,2),{flag:'wx'});
}else throw Error('mode must be selftest, capture or settle');
