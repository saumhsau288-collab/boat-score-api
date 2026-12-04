import assert from 'node:assert/strict';
// Exhibition course is an observation, not actual race entry.
export function summarizeExhibition(index){
 const groups=new Map(),styles=new Map(),kados=new Map(),ability=new Map();const coverage={eligible:0,missingBefore:0,invalidBefore:0,unresolved:0,excluded:0,changedFormation:0,verifiedKado:0,kadoFollower:0,kadoTop2FollowerTop3:0,missingST:0,flyingOrLate:0};
 const six=(a,key)=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x?.[key])).size===6&&a.every(x=>Number.isInteger(x?.[key])&&x[key]>=1&&x[key]<=6);
 const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  const order=s.result?.finishOrder;
  if(s.result?.verified!==true||!six(order?.map?.(boat=>({boat})),'boat')){coverage.unresolved++;continue;}
  const b=s.before;
  if(!b){coverage.missingBefore++;continue;}
  const c=Date.parse(b.capturedAt),d=Date.parse(b.deadlineAt),rows=b.start?.rows;
  if(b.date!==index.date||b.venue!==s.venue||b.race!==s.race||!(c<d)||d-c>900000||day(c)!==index.date||day(d)!==index.date||b.start?.verified!==true||!six(rows,'boat')||!six(rows,'course')){coverage.invalidBefore++;continue;}
  coverage.eligible++;coverage.changedFormation+=+rows.some(x=>x.boat!==x.course);
  const sorted=rows.slice().sort((a,b)=>a.course-b.course);
  const firstD=sorted.findIndex(x=>x.startStyle==='D');
  const kado=sorted.every(x=>x.startStyleVerified===true&&['S','D'].includes(x.startStyle))&&firstD>0&&sorted.slice(firstD).every(x=>x.startStyle==='D')?sorted[firstD]:null;
  if(kado){coverage.verifiedKado++;const follower=sorted[firstD+1];if(follower){coverage.kadoFollower++;coverage.kadoTop2FollowerTop3+=+(order.indexOf(kado.boat)<2&&order.indexOf(follower.boat)<3&&order.indexOf(kado.boat)<order.indexOf(follower.boat));}}
  const verifiedCount=sorted.filter(x=>x.startStyleVerified===true&&['S','D'].includes(x.startStyle)).length;
  const styleStatus=verifiedCount===0?'missing':verifiedCount<6?'partial':kado?'complete_kado':'complete_no_confirmed_kado';
  for(const venue of [0,v.venue]){
   if(!styles.has(venue))styles.set(venue,{venue,n:0,missing:0,partial:0,complete_kado:0,complete_no_confirmed_kado:0,verifiedBoats:0});
   const g=styles.get(venue);g.n++;g[styleStatus]++;g.verifiedBoats+=verifiedCount;
   // Never substitute a provisional fourth course when complete S/D evidence exists.
   const chosen=kado??(verifiedCount<6?sorted[3]:null);
   if(!chosen)continue;
   const follower=sorted.find(x=>x.course===chosen.course+1);
   const type=kado?'verified_exhibition_kado':'provisional_course4';
   const key=JSON.stringify([venue,type,chosen.course]);
   if(!kados.has(key))kados.set(key,{venue,type,course:chosen.course,n:0,first:0,top2:0,top3:0,followerN:0,followerTop3:0,top2WithFollower:0});
   const a=kados.get(key),rank=order.indexOf(chosen.boat);
   const inner=sorted[chosen.course-2];
   const num=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max?x:null;
   const ks=s.players?.[chosen.boat]?.stats,is=s.players?.[inner?.boat]?.stats;
   const w=num(ks?.nationwide?.winRate,10),iw=num(is?.nationwide?.winRate,10),t=num(ks?.averageST,.5),it=num(is?.averageST,.5);
   const band=(x,cut)=>x>=cut-1e-9?'advantage':x<=-cut+1e-9?'disadvantage':'near_equal';
   const winBand=w===null||iw===null?'missing':band(w-iw,.5);
   const stBand=t===null||it===null?'missing':band(it-t,.02);
   const ak=JSON.stringify([venue,type,chosen.course,winBand,stBand]);
   if(!ability.has(ak))ability.set(ak,{venue,type,course:chosen.course,winBand,stBand,n:0,first:0,top2:0,top3:0,innerFirst:0,followerN:0,top2WithFollower:0});
   const ag=ability.get(ak);ag.n++;ag.first+=+(rank===0);ag.top2+=+(rank<2);ag.top3+=+(rank<3);ag.innerFirst+=+(order[0]===inner?.boat);
   if(follower){ag.followerN++;const fr=order.indexOf(follower.boat);ag.top2WithFollower+=+(rank<2&&fr<3&&rank<fr);}
   a.n++;a.first+=+(rank===0);a.top2+=+(rank<2);a.top3+=+(rank<3);
   if(follower){const fr=order.indexOf(follower.boat);a.followerN++;a.followerTop3+=+(fr<3);a.top2WithFollower+=+(rank<2&&fr<3&&rank<fr);}
  }
  for(const x of rows){
   const raw=x.startTiming,avg=s.players?.[x.boat]?.stats?.averageST;
   const st=typeof raw==='number'&&Number.isFinite(raw)&&raw>=0&&raw<=1?raw:null;
   const a=typeof avg==='number'&&Number.isFinite(avg)&&avg>0&&avg<=.5?avg:null;
   const special=typeof raw==='string'&&/^[FL]/.test(raw);
   if(special)coverage.flyingOrLate++;
   const gap=st===null||a===null?null:st-a;
   if(gap===null)coverage.missingST++;
   const band=gap===null?'unavailable':gap<-.02-1e-9?'faster':gap>.02+1e-9?'slower':'near_average';
   const rank=order.indexOf(x.boat)+1;
   for(const venue of [0,v.venue]){
    const key=JSON.stringify([venue,x.course,band]);
    if(!groups.has(key))groups.set(key,{venue,exhibitionCourse:x.course,band,n:0,first:0,top3:0});
    const g=groups.get(key);g.n++;g.first+=+(rank===1);g.top3+=+(rank<=3);
   }
  }
 }
 return {coverage,rows:[...groups.values()],styleRows:[...styles.values()],kadoRows:[...kados.values()],abilityRows:[...ability.values()],scope:'verified_predeadline_exhibition_only_not_actual_race_entry; F/L_not_numeric'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',id={date,venue:21,race:1};
 const rows=[2,1,3,4,5,6].map((boat,i)=>({boat,course:i+1,startTiming:boat===2?'F.01':.15,startStyle:i<3?'S':'D',startStyleVerified:true}));
 const s={...id,before:{...id,capturedAt:'2026-12-04T00:50:00Z',deadlineAt:'2026-12-04T01:00:00Z',start:{verified:true,rows}},result:{verified:true,finishOrder:[4,5,1,2,3,6]},players:Object.fromEntries(rows.map(x=>[x.boat,{stats:{averageST:x.boat===4?.14:.16,nationwide:{winRate:x.boat===4?6.5:5.5}}}]))};
 const a=summarizeExhibition({date,venues:{21:{venue:21,races:{1:s}}}});
 assert.equal(a.coverage.changedFormation,1);assert.equal(a.coverage.kadoTop2FollowerTop3,1);assert.equal(a.coverage.flyingOrLate,1);assert.equal(a.rows.filter(x=>x.venue===0).reduce((n,x)=>n+x.n,0),6);assert.equal(a.styleRows.find(x=>x.venue===0).complete_kado,1);assert.equal(a.kadoRows.find(x=>x.venue===0).type,'verified_exhibition_kado');
 const missing={...s,before:{...s.before,start:{verified:true,rows:rows.map(x=>({...x,startStyle:null,startStyleVerified:false}))}}};
 const z=summarizeExhibition({date,venues:{21:{venue:21,races:{1:missing}}}});
 assert.equal(z.styleRows.find(x=>x.venue===0).missing,1);assert.equal(z.kadoRows.find(x=>x.venue===0).type,'provisional_course4');assert.equal(z.kadoRows.find(x=>x.venue===0).top2WithFollower,1);assert.equal(z.coverage.verifiedKado,0);
 assert.equal(a.abilityRows.find(x=>x.venue===0).winBand,'advantage');assert.equal(a.abilityRows.find(x=>x.venue===0).stBand,'advantage');assert.equal(a.abilityRows.find(x=>x.venue===0).top2WithFollower,1);
 console.log('AXIS_EXHIBITION_FIXTURE passed');
}
