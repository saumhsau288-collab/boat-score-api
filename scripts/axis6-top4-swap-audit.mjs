import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {validTen,batchBeforeTargets,batchBeforeId,readBatchBeforeDay,batchBeforeComparison} from './axis6-batch-before-store.mjs';
import {readIchigekiSnapshot} from './axis6-ichigeki-store.mjs';
const now=Date.now(),today=new Date(now+32400000).toISOString().slice(0,10).replaceAll('-','');
const {TOKEN,ACCOUNT,KV}=process.env;
assert(TOKEN);assert.match(ACCOUNT||'',/^[a-f0-9]{32}$/i);assert.match(KV||'',/^[a-f0-9]{32}$/i);
const root='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/storage/kv/namespaces/'+KV+'/values/';
const cache=new Map();
const kv={async get(key){
 if(cache.has(key))return cache.get(key);
 for(let i=0;i<3;i++){
  const r=await fetch(root+encodeURIComponent(key),{headers:{Authorization:'Bearer '+TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(r.ok||r.status===404){const v=r.ok?await r.text():null;cache.set(key,v);return v;}
  await r.body?.cancel();
  if(i===2||r.status!==429&&r.status<500)throw Error('KV read HTTP '+r.status);
  await new Promise(resolve=>setTimeout(resolve,1000*(i+1)));
 }
}};
const get=async key=>JSON.parse(await kv.get(key)||'null');
const log=(type,data)=>console.log(type+' '+JSON.stringify(data));

import {normalizeNextMorningRows} from './axis6-next-morning-live.mjs';
import {matchOfficialCourseStats} from '../match-official-course-stats.mjs';
import officialCourseData from '../research/course-stats/2027-1.json' with {type:'json'};
const triple=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const key=t=>t.join('-');
const unique=a=>[...new Map(a.map(t=>[key(t),t])).values()];
const transforms=['12','13','23'];
const pairs={'12':[0,1],'13':[0,2],'23':[1,2]};
const candidates=[{id:'original10',family:'original',keep:10},{id:'score_ref',family:'reference',keep:8,source:4,kind:'12',gap:.10},{id:'pair',family:'pair',keep:8,source:10,kind:'13',gap:null,ratio:1.5},{id:'promoted',family:'promoted',keep:9,source:10,kind:'all',gap:null,diff:.05}];
for(const keep of [8,9])for(const source of [4,10])for(const kind of ['12','13'])for(const rate of [.04,.08])for(const gate of ['attack','defense','adjacent','avgST','exST','course'])candidates.push({id:[keep,source,kind,rate,gate].join(':'),family:'attack',keep,source,kind,rate,gate});
for(const keep of [8,9])for(const source of [4,10])for(const rate of [.04,.08])candidates.push({id:[keep,source,'23',rate,'follow'].join(':'),family:'follow',keep,source,kind:'23',rate,gate:'follow'});
assert.equal(candidates.length,108);
const dayTime=d=>Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00+09:00');
const dayString=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const validSix=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const history=new Map(),historyDiag={};
function collectHistory(archive,date){
 if(archive?.date!==date){historyDiag[date]={status:'missing',accepted:0};return;}
 const rows=[];for(const [k,r] of Object.entries(archive.records||{})){
  if(archive.exclusions?.[k]||r?.refundStatus!=='none'||r?.verified!==true||r.date!==date||k!==r.venue+':'+r.race||!Number.isInteger(r.venue)||r.venue<1||r.venue>24||!Number.isInteger(r.race)||r.race<1||r.race>12||!validSix(r.finishOrder))continue;
  try{const u=new URL(r.source);if(u.origin!=='https://www.boatrace.jp'||u.pathname!=='/owpc/pc/race/raceresult'||u.searchParams.get('hd')!==date||u.searchParams.get('jcd')!==String(r.venue).padStart(2,'0')||u.searchParams.get('rno')!==String(r.race))continue;}catch{continue;}
  const cap=Date.parse(r.capturedAt),ids=r.racerIdentities,tr=r.raceTraits;if(!Number.isFinite(cap)||cap<dayTime(date)||!Array.isArray(ids)||!validSix(ids.map(x=>x.boat))||new Set(ids.map(x=>x.racerId)).size!==6||!ids.every(x=>typeof x.racerId==='string'&&/^\d{4}$/.test(x.racerId))||tr?.verified!==true||!['逃げ','差し','まくり','まくり差し','抜き','恵まれ'].includes(tr.kimarite)||!Array.isArray(tr.rows)||!validSix(tr.rows.map(x=>x.boat))||!validSix(tr.rows.map(x=>x.course))||!tr.rows.every(x=>typeof x.st==='number'&&x.st>=0&&x.st<=.5))continue;
  rows.push({cap,attack:['まくり','まくり差し'].includes(tr.kimarite),boats:tr.rows.map(x=>({id:ids.find(v=>v.boat===x.boat).racerId,course:x.course,finish:r.finishOrder.indexOf(x.boat)+1}))});
 }
 history.set(date,rows);historyDiag[date]={status:'available',accepted:rows.length};
}
const blank=()=>({n:0,attack:0,risk:0,exposure:0,follow:0,followExposure:0});
function historyModel(date){const target=dayTime(date),profiles=new Map(),pooled=Array.from({length:7},blank);let races=0,days=0;
 for(const [d,rs] of history){if(d>=date||dayTime(d)<target-45*86400000)continue;let count=0;
  for(const r of rs){if(r.cap>=target)continue;const winner=r.boats.find(x=>x.finish===1);races++;count++;
   for(const x of r.boats){const id=x.id+':'+x.course,p=profiles.get(id)||blank();profiles.set(id,p);
    for(const q of [p,pooled[x.course]]){q.n++;if(r.attack&&x.finish===1)q.attack++;if(r.attack&&winner.course===x.course+1){q.exposure++;if(x.finish>3)q.risk++;}if(r.attack&&winner.course===x.course-1){q.followExposure++;if(x.finish<=3)q.follow++;}}
   }
  }if(count)days++;
 }return {profiles,pooled,races,days};}
function attackEvidence(r,entry,model){
 if(entry.entryReason!=='verified')return {};
 const mapping=entry.entryCourses,by={},exact={};for(const x of r.raceCard.racers){
  const c=mapping[x.boat],id=String(x.racerId),cs=Array.from({length:6},(_,j)=>model.profiles.get(id+':'+(j+1))||blank()),p=cs[c-1],g=model.pooled[c],n=cs.reduce((a,v)=>a+v.n,0);
  if(p.n>=8&&g?.n)exact[x.boat]=true;
  if(n<20||!g?.n)continue;
  const estimate=k=>{const base=g[k]/g.n;let observed=0,expected=0;for(let j=0;j<6;j++)if(j!==c-1){const gp=model.pooled[j+1];observed+=cs[j][k];if(gp.n)expected+=cs[j].n*gp[k]/gp.n;}
   const ratio=Math.max(.35,Math.min(2.5,(observed+4)/(expected+4)));return (p[k]+8*Math.min(1,base*ratio))/(p.n+8);};
  by[x.boat]={...p,course:c,allStarts:n,attack:cs.slice(1).reduce((a,v)=>a+v.attack,0),risk:cs.slice(0,5).reduce((a,v)=>a+v.risk,0),attackRate:estimate('attack'),riskRate:estimate('risk'),poolRisk:g.risk/g.n,followRate:p.followExposure?p.follow/p.followExposure:null};
 }return {entryCourses:mapping,attackByBoat:by,exactProfile:exact,historyRaces:model.races};
}
function attackOK(p,c,t,a,b,i,j){
 const q=p.attackByBoat,m=p.entryCourses;if(!q||!m)return false;
 if(c.gate==='follow'){const leader=t[0],z=q[leader],f=q[b];return i===1&&j===2&&z?.attack>0&&z.attackRate>=c.rate&&f?.followExposure>=2&&f.followRate>=.4&&m[b]===m[leader]+1;}
 const z=q[b];if(i!==0||!z||z.attack<1||z.attackRate<c.rate||m[b]<=1)return false;
 const ib=Object.keys(m).map(Number).find(k=>m[k]===m[b]-1),inner=q[ib];
 if(c.gate==='adjacent'&&m[a]!==m[b]-1)return false;
 if(c.gate==='defense'&&(!inner||inner.risk<1||inner.riskRate+1e-9<inner.poolRisk))return false;
 if(c.gate==='avgST'&&(!p.avg||p.avg[ib-1]-p.avg[b-1]+1e-9<.02))return false;
 if(c.gate==='exST'&&(!Number.isFinite(p.exST?.[ib])||!Number.isFinite(p.exST?.[b])||p.exST[ib]-p.exST[b]+1e-9<.02))return false;
 if(c.gate==='course'){const x=p.verifiedCourseByBoat?.[a]?.rates,y=p.verifiedCourseByBoat?.[b]?.rates;if(!x||!y||x[j]*y[i]+1e-12<1.5*x[i]*y[j])return false;}
 return true;
}
const courseDiag={};
function courseEvidence(r,date){
 const c=r.courseStats,fail=reason=>({courseReason:reason});
 if(c?.ready!==true)return fail('not_ready:'+String(c?.reason??'missing'));
 if(!/^\d{4}-\d{2}-\d{2}$/.test(c.periodEnd||'')||c.periodEnd.replaceAll('-','')>=date||!/^\d{4}-\d{2}-\d{2}$/.test(c.periodStart||'')||c.periodStart>c.periodEnd||!/^[a-f0-9]{64}$/i.test(c.sourceTextSha256||''))return fail('provenance_or_period');
 if(c.courseBasis!=='assumed_frame_not_verified_course'&&c.courseBasis!=='verified_exhibition_course')return fail('course_basis');
 const roster=r.raceCard?.racers,stats=r.raceCard?.statsByBoat,rows=c.rows;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x.boat)).size!==6||new Set(rows.map(x=>x.course)).size!==6||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6&&roster?.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId))&&stats?.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId))))return fail('identity_or_course');
 if(c.courseBasis==='assumed_frame_not_verified_course'&&!rows.every(x=>x.boat===x.course))return fail('frame_mismatch');
 const valid={};
 for(const x of rows){const n=x.normalFinishes,p=x.pooledRates,v=x.smoothedRates,counts=x.finishCounts;
  if(x.status!=='available'||!Number.isInteger(n)||n<10||!Number.isInteger(x.entries)||x.entries<n||x.priorStrength!==20||!Array.isArray(counts)||counts.length!==6||!counts.every(y=>Number.isInteger(y)&&y>=0)||counts.reduce((a,b)=>a+b,0)!==n||!Array.isArray(p)||!Array.isArray(v)||p.length!==3||v.length!==3||![...p,...v].every(y=>Number.isFinite(y)&&y>0&&y<=1)||!v.every((y,i)=>Math.abs(y-(counts[i]+20*p[i])/(n+20))<1e-9))continue;
  valid[x.boat]={rates:v.slice(),n,course:x.course};
 }
 return {courseReason:Object.keys(valid).length>=2?'usable':'insufficient_pairs',courseBasis:c.courseBasis,courseByBoat:valid};
}
const entryDiag={};
function exhibitionEvidence(r,date,archive,frame,w){
 const fail=reason=>({entryReason:reason});
 if(archive?.date!==date)return fail('archive_missing');
 const x=archive.records?.[r.venue+':'+r.race];if(!x)return fail('record_missing');
 const c=Date.parse(x.capturedAt),d=Date.parse(r.deadlineAt),m=Date.parse(r.capturedAt);
 if(x.date!==date||x.venue!==r.venue||x.race!==r.race||Date.parse(x.deadlineAt)!==d||![c,d,m].every(Number.isFinite)||c<=m||c>=d||d-c>900000||c>now)return fail('identity_or_timestamp');
 try{const u=new URL(x.source);if(u.origin!=='https://www.boatrace.jp'||u.pathname!=='/owpc/pc/race/beforeinfo'||u.searchParams.get('hd')!==date||Number(u.searchParams.get('jcd'))!==r.venue||Number(u.searchParams.get('rno'))!==r.race)return fail('source_mismatch');}catch{return fail('source_missing');}
 const six=(rows)=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(v=>v.boat)).size===6&&rows.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6);
 if(x.start?.verified!==true||!six(x.start.rows)||new Set(x.start.rows.map(v=>v.course)).size!==6||!x.start.rows.every(v=>Number.isInteger(v.course)&&v.course>=1&&v.course<=6))return fail('entry_unverified');
 if(x.exhibition?.verified!==true||!six(x.exhibition.rows)||!x.exhibition.rows.every(v=>r.raceCard.racers.some(y=>y.boat===v.boat&&w.last50RacerNamesMatch(y.name,v.name))))return fail('roster_unverified');
 const old=r.courseStats;
 if(frame.courseReason!=='usable'||old?.periodStart!==officialCourseData.periodStart||old?.periodEnd!==officialCourseData.periodEnd||old?.sourceTextSha256!==officialCourseData.sourceTextSha256)return fail('dataset_version_mismatch');
 const changed=x.start.rows.some(v=>v.boat!==v.course);
 const courseStats=matchOfficialCourseStats(officialCourseData,date,{verified:r.officialVerified,statsVerified:r.statsVerified,racers:r.raceCard.racers,statsByBoat:r.raceCard.statsByBoat},x.start);
 const evidence=courseEvidence({...r,courseStats},date);
 if(evidence.courseReason!=='usable'||evidence.courseBasis!=='verified_exhibition_course')return fail('rerank_unavailable');
 return {entryReason:'verified',entryChanged:changed,verifiedCourseByBoat:evidence.courseByBoat,entryCourses:Object.fromEntries(x.start.rows.map(v=>[v.boat,v.course])),exST:Object.fromEntries(x.start.rows.filter(v=>typeof v.startTiming==='number'&&v.startTiming>=0&&v.startTiming<=.5).map(v=>[v.boat,v.startTiming]))};
}
function make(p,c){
 const o=p.orders,k=o.map(key);if(c.keep===10)return k;
 if((c.gap!=null&&!p.scoreByBoat)||(c.st!==undefined&&!p.avg)||(['pair','promoted'].includes(c.family)&&!p.courseByBoat))return k;
 const extra=[],base=k.slice(0,c.keep);
 for(const t of o.slice(0,c.source)){
  for(const kind of c.kind==='all'?transforms:[c.kind]){
   const [i,j]=pairs[kind],a=t[i],b=t[j];
   if(['attack','follow'].includes(c.family)&&!attackOK(p,c,t,a,b,i,j))continue;
   if(c.gap!=null){const x=p.scoreByBoat[a],y=p.scoreByBoat[b];if(Math.abs(x-y)/Math.max(x,y,1e-9)>c.gap+1e-9)continue;}
   if(c.st!==undefined&&p.avg[a-1]-p.avg[b-1]+1e-9<c.st)continue;
   if(['pair','promoted'].includes(c.family)){const x=p.courseByBoat[a]?.rates,y=p.courseByBoat[b]?.rates;if(!x||!y)continue;if(c.family==='pair'&&x[j]*y[i]+1e-12<c.ratio*x[i]*y[j])continue;if(c.family==='promoted'&&y[i]-x[i]+1e-12<c.diff)continue;}
   const q=t.slice();[q[i],q[j]]=[q[j],q[i]];const z=key(q);
   if(!k.includes(z)&&!extra.includes(z))extra.push(z);
   if(extra.length===10-c.keep)break;
  }
  if(extra.length===10-c.keep)break;
 }
 return [...new Set([...base,...extra,...k])].slice(0,10);
}
const fixture={orders:[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]],scoreByBoat:{1:50,2:51,3:55,4:70,5:65,6:20},avg:[.13,.16,.18,.18,.17,.19]};
assert.deepEqual(make(fixture,{keep:9,source:4,kind:'12',gap:.10,st:.02}),[...fixture.orders.slice(0,9).map(key),'1-2-3']);
assert.deepEqual(make({...fixture,avg:null},{keep:9,source:4,kind:'12',gap:.10,st:.02}),fixture.orders.map(key));
for(const c of candidates)assert.equal(new Set(make(fixture,c)).size,10);
function prepare(rows){return rows.filter(p=>validTen(p.orders)&&p.status==='settled'&&triple(p.actual)&&Number.isSafeInteger(p.payout)&&p.payout>0).map(p=>{
 const k=p.orders.map(key),actual=key(p.actual),hit={},changed={},added={};
 for(const c of candidates){for(const mode of ['entry']){
  const id=c.id+':'+mode,v=make({...p,courseByBoat:p.verifiedCourseByBoat},c);assert.equal(v.length,10);hit[id]=v.includes(actual);added[id]=v.filter(x=>!k.includes(x)).length;changed[id]=added[id]>0;
 }}
 return {...p,hit,changed,added};
});}
function evaluate(rows,id){let hits=0,paid=0,gained=0,lost=0,changed=0,added=0;for(const p of rows){const h=p.hit[id],old=p.hit['original10:entry'];assert.equal(typeof h,'boolean');if(h){hits++;paid+=p.payout;}if(h&&!old)gained++;if(!h&&old)lost++;if(p.changed[id])changed++;added+=p.added[id];}return {n:rows.length,hits,paid,hitRate:rows.length?100*hits/rows.length:null,roi:rows.length?paid/(10*rows.length):null,gained,lost,changed,added};}
function evidence(z,r,date){if(!z)return {};const scoreByBoat=Object.fromEntries(z.rank.map((b,i)=>[b,z.scores[i]])),c=courseEvidence(r,date);const k=c.courseReason+'|'+(c.courseBasis||'-');courseDiag[k]=(courseDiag[k]||0)+1;return {scoreByBoat,avg:z.avg,...c};}
const file=new URL('../.axis-swap-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi,last50RacerNamesMatch};\n',{flag:'wx'});
try{
 const w=await import(file),api=w.axisNextMorningApi(),all={},schema={card:{},stats:{},statsNested:{},ranked:{},recordRelevant:{}};
 const inc=(obj,k)=>obj[k]=(obj[k]||0)+1;
 function inspect(r){for(const k of Object.keys(r.raceCard||{}))inc(schema.card,k);for(const k of Object.keys(r).filter(k=>/course|attack|defen|entry|motor/i.test(k)))inc(schema.recordRelevant,k);for(const p of r.raceCard?.statsByBoat||[]){for(const [k,v] of Object.entries(p||{})){inc(schema.stats,k);if(v&&typeof v==='object'&&!Array.isArray(v))for(const sub of Object.keys(v))inc(schema.statsNested,k+'.'+sub);}}for(const p of r.rankedScores||[])for(const k of Object.keys(p||{}))inc(schema.ranked,k);}
 const env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
 const initial=dayTime('20261218');for(let i=45;i>=1;i-=5){const dates=Array.from({length:Math.min(5,i)},(_,j)=>dayString(initial-(i-j)*86400000));const archives=await Promise.all(dates.map(d=>get('result-archive:v1:'+d)));dates.forEach((d,j)=>collectHistory(archives[j],d));cache.clear();}
 for(const date of [...Array.from({length:14},(_,i)=>'202612'+(18+i)),'20270101']){
  if(date>today)break;
  const [state,archive,pairRaw,trialRaw,before]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:','before-archive:v1:'].map(p=>get(p+date)));
  if(state?.date!==date||!Array.isArray(state.records)||archive?.date!==date){log('SWAP_STATUS',{date,status:'missing_archive'});continue;}
  const model=historyModel(date);log('ATTACK_HISTORY',{date,races:model.races,days:model.days,profiles:model.profiles.size});const records=state.records,idx=new Map();
  for(const r of records){const k=r.venue+':'+r.race;idx.set(k,idx.has(k)?null:r);}
  const groups={};
  const settle=(p,row)=>{if(!validTen(p?.orders)||!row)return {...p,status:'invalid'};const q=w.axisNewResearchSettlement({order:p.orders[0]},row,archive,date,now);return {...p,status:q.status,actual:q.actual,payout:q.payout};};
  if(date<'20261228'){
   const pair=pairRaw&&w.axisPairBatchRead(pairRaw,records,date,now);
   const morning=pair&&w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
   const trial=trialRaw&&pair&&w.axisFocusRead(trialRaw,date,morning,pair,records,now);
   for(const [cat,lst] of Object.entries({main:pair?.rows,hole:trial?.groups.single,rough:trial?.groups.combined}))if(Array.isArray(lst))groups[cat]=lst.map(p=>settle(cat==='main'?p:{...p,...p.forecast},idx.get(p.venue+':'+p.race)));
  }else{
   const m=await w.axisMixedResultView(env,date,archive,now,false,records);
   if(m)for(const cat of ['main','hole','rough'])if(Array.isArray(m.groups?.[cat]))groups[cat]=m.groups[cat];
  }
  // All-race baseline: verified stored morning main orders, with no selection filter.
  const whole=[],featuresByRace=new Map();
  for(const r of idx.values()){
   if(!r||!w.validSavedMorningRecord(r,date))continue;
   const cutoff=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00');
   const at=Math.min(cutoff,Date.parse(r.deadlineAt)-120001,now);
   const rows=normalizeNextMorningRows({records:[r]},date,new Set(),at,null,now,api,false);
   if(rows.length===1){inspect(r);const ev=evidence(rows[0],r,date),entry=exhibitionEvidence(r,date,before,ev,w);entryDiag[entry.entryReason]=(entryDiag[entry.entryReason]||0)+1;featuresByRace.set(r.venue+':'+r.race,{...ev,...entry,...attackEvidence(r,entry,model)});whole.push(settle({orders:rows[0].main,venue:r.venue,race:r.race},r));}
  }
  groups.all=whole;
  if(date>='20261229'){const x=await readIchigekiSnapshot(kv,date,now);if(x)groups.ichigeki=x.rows.map(p=>settle(p,idx.get(p.venue+':'+p.race)));}
  log('SWAP_STATUS',{date,records:records.length,groups:Object.keys(groups),allValid:whole.length});
  for(const [cat,rows] of Object.entries(groups)){(all[cat]??=[]).push(...rows.map(p=>({...p,...featuresByRace.get(p.venue+':'+p.race),auditDay:date})));}
  collectHistory(archive,date);cache.clear();
 }
 function pick(rows,gate){const old=evaluate(rows,'original10:entry');if(rows.length<12)return 'original10:entry';const best=candidates.filter(c=>['attack','follow'].includes(c.family)&&(!gate||c.gate===gate)).map(c=>({id:c.id+':entry',...evaluate(rows,c.id+':entry')})).filter(x=>x.hits>=old.hits+2&&x.paid>=old.paid&&x.changed>=5).sort((a,b)=>b.hits-a.hits||b.paid-a.paid||a.id.localeCompare(b.id))[0];return best?.id||'original10:entry';}
 for(const [cat,raw] of Object.entries(all)){
  const rows=prepare(raw).filter(p=>p.entryReason==='verified'),train=rows.filter(p=>p.auditDay<'20261224'),test1=rows.filter(p=>p.auditDay>='20261224'&&p.auditDay<'20261229'),test2=rows.filter(p=>p.auditDay>='20261229'&&p.auditDay<'20270101'),fresh=rows.filter(p=>p.auditDay==='20270101');
  const ids={base:'original10:entry',score:'score_ref:entry',pair:'pair:entry',promoted:'promoted:entry',selected:pick(train),...Object.fromEntries(['attack','defense','adjacent','avgST','exST','course','follow'].map(g=>[g,pick(train,g)])),fixedAttack:'8:10:13:0.04:attack:entry',fixedDefense:'8:10:13:0.04:defense:entry',fixedCourse:'8:10:13:0.04:course:entry'};
  const periods={};for(const [name,rs] of Object.entries({train,test1,test2,holdout:[...test1,...test2],fresh})){periods[name]={coverage:{n:rs.length,anyProfile:rs.filter(p=>Object.keys(p.attackByBoat||{}).length>0).length,allSix:rs.filter(p=>Object.keys(p.attackByBoat||{}).length===6).length,exactAny:rs.filter(p=>Object.keys(p.exactProfile||{}).length>0).length,attackEligible:rs.filter(p=>Object.values(p.attackByBoat||{}).some(v=>v.course>1&&v.attack>0&&v.attackRate>=.04)).length,exSTSix:rs.filter(p=>Object.keys(p.exST||{}).length===6).length},methods:Object.fromEntries(Object.entries(ids).map(([k,id])=>[k,evaluate(rs,id)]))};}
  log('POOLED_TOTAL',{cat,ids,periods});
 }
 log('POOLED_DIAG',{historyDiag,entryDiag});
}finally{unlinkSync(file);}
