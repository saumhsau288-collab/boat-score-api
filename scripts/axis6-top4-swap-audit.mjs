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

import {generateTwelveIndependentMethods} from '../generate-twelve-independent-methods.mjs';
const file=new URL('../.axis-miss-audit-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi,last50RacerNamesMatch,rankFrozenResearchG,rankResearchGPlus,rankServerYellowTrifectaCandidates,rankTrifectaCandidates,axisG2Projection,axisG2TenTrial,axisNewResearchForecastCore,axisBandRule,axisPolicyFocus,axisFusionWide,frozenMorningRecent,axisPairBatchForecast};\n',{flag:'wx'});
const safe=fn=>{try{return fn()}catch{return null}};
const number=v=>v!=null&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const pct=(a,b)=>b?Math.round(10000*a/b)/100:null;
const setkey=t=>t.slice().sort((a,b)=>a-b).join('-');
const R=[],errors={},days={},methodFamily={};
function add(out,id,t,family,n=null){
 if(!Array.isArray(t)||!t.length||n!==null&&t.length!==n||!t.every(triple)||new Set(t.map(key)).size!==t.length)return;
 out[id]=t.map(key);methodFamily[id]=family;
}
function features(row,z,entry,pre){
 const f={},a=z.rank,s=z.scores,by=Object.fromEntries(a.map((b,i)=>[b,s[i]])),stats=row.raceCard.statsByBoat,st=z.avg;
 const flag=(id,x)=>{if(typeof x==='boolean')f[id]=x;};
 flag('score_top_gap_le5',s[0]-s[1]<=5);flag('score_top_gap_le10',s[0]-s[1]<=10);flag('score_top_gap_ge15',s[0]-s[1]>=15);
 flag('score_rank3_4_gap_le5',s[2]-s[3]<=5);flag('score_top3_spread_le10',s[0]-s[2]<=10);flag('score_top4_spread_le15',s[0]-s[3]<=15);
 flag('top_score_not_boat1',a[0]!==1);flag('top_score_outer456',a[0]>=4);flag('boat1_score_rank4_6',a.indexOf(1)>=3);flag('boat1_score_rank1',a[0]===1);
 flag('boat1_within5_top',s[0]-by[1]<=5);flag('outer456_in_top2',a.slice(0,2).some(b=>b>=4));flag('two_outer_in_top3',a.slice(0,3).filter(b=>b>=4).length>=2);
 flag('adjacent_score_gap_le5',[2,3,4,5,6].some(b=>Math.abs(by[b]-by[b-1])<=5));
 flag('outer_score_ge_inner_mean',Math.max(by[4],by[5],by[6])>=mean([by[1],by[2],by[3]]));
 flag('race_1_4',row.race<=4);flag('race_9_12',row.race>=9);flag('race_5_8',row.race>=5&&row.race<=8);
 for(let v=1;v<=24;v++)flag('venue_'+v,row.venue===v);
 if(st){
  flag('boat1_avgST_slow_02',st[0]-Math.min(...st.slice(1))>=.02-1e-9);flag('outer_avgST_fast_02',Math.min(...st.slice(0,3))-Math.min(...st.slice(3))>=.02-1e-9);
  flag('adjacent_close_score_ST',[2,3,4,5,6].some(b=>Math.abs(by[b]-by[b-1])<=5&&Math.abs(st[b-1]-st[b-2])<=.02+1e-9));
  flag('avgST_spread_le03',Math.max(...st)-Math.min(...st)<=.03+1e-9);
 }
 const m=stats.slice().sort((a,b)=>a.boat-b.boat),ns=m.map(x=>number(x.nationwide?.winRate)),ls=m.map(x=>number(x.local?.winRate)),mot=m.map(x=>number(x.motor?.secondPlaceRate));
 if(ns.every(x=>x!==null&&x>0)){
  flag('national_top_gap_le05',ns.slice().sort((a,b)=>b-a)[0]-ns.slice().sort((a,b)=>b-a)[1]<=.5+1e-9);
  flag('national_boat1_below_mean',ns[0]<mean(ns));flag('national_outer_ge_inner',Math.max(...ns.slice(3))>=Math.max(...ns.slice(0,3)));
 }
 if(ls.every(x=>x!==null&&x>0)&&ns.every(x=>x!==null&&x>0))flag('local_national_top_different',ls.indexOf(Math.max(...ls))!==ns.indexOf(Math.max(...ns)));
 if(mot.every(x=>x!==null&&x>0)){flag('motor_top_outside_score_top3',!a.slice(0,3).includes(mot.indexOf(Math.max(...mot))+1));flag('motor_top_outer',mot.indexOf(Math.max(...mot))>=3);flag('motor_boat1_below_mean',mot[0]<mean(mot));}
 if(entry.entryReason==='verified'){
  flag('exhibition_entry_changed',entry.entryChanged);const c1=+Object.keys(entry.entryCourses).find(b=>entry.entryCourses[b]===1);
  flag('course1_not_score_top3',!a.slice(0,3).includes(c1));flag('course1_not_boat1',c1!==1);
  const ex=pre.exhibition.rows.slice().sort((x,y)=>x.exhibitionTime-y.exhibitionTime||x.boat-y.boat),e=Object.fromEntries(ex.map(x=>[x.boat,x.exhibitionTime]));
  flag('exhibition_top_outer',entry.entryCourses[ex[0].boat]>=4);flag('exhibition_top_outside_score_top3',!a.slice(0,3).includes(ex[0].boat));flag('course1_exhibition_slow_01',e[c1]-ex[0].exhibitionTime>=.1-1e-9);flag('exhibition_spread_le015',ex[5].exhibitionTime-ex[0].exhibitionTime<=.15+1e-9);
  const es=entry.exST;if(Object.keys(es).length===6){flag('course1_exST_slow_05',es[c1]-Math.min(...Object.values(es))>=.05-1e-9);flag('outer_exST_fast_03',Math.min(...Object.keys(es).filter(b=>entry.entryCourses[b]<=3).map(b=>es[b]))-Math.min(...Object.keys(es).filter(b=>entry.entryCourses[b]>=4).map(b=>es[b]))>=.03-1e-9);}
  if(pre.weather?.verified===true&&Number.isFinite(pre.weather.windSpeed)&&Number.isFinite(pre.weather.waveHeight)){flag('wind_ge5',pre.weather.windSpeed>=5);flag('wave_ge5',pre.weather.waveHeight>=5);}
 }
 return f;
}
try{
 const w=await import(file),api=w.axisNextMorningApi(),env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:kv};
 const initial=dayTime('20261218');for(let i=45;i>=1;i-=5){const dates=Array.from({length:Math.min(5,i)},(_,j)=>dayString(initial-(i-j)*86400000));const arcs=await Promise.all(dates.map(d=>get('result-archive:v1:'+d)));dates.forEach((d,j)=>collectHistory(arcs[j],d));cache.clear();}
 for(const date of [...Array.from({length:14},(_,i)=>'202612'+(18+i)),'20270101']){
  if(date>today)break;
  const [state,archive,pr,tr,before]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:','before-archive:v1:'].map(p=>get(p+date)));
  if(state?.date!==date||!Array.isArray(state.records)||archive?.date!==date){log('MISS_DAY',{date,status:'missing_archive'});continue;}
  const model=historyModel(date),idx=new Map(),selected=new Map(),records=state.records;
  for(const r of records){const k=r.venue+':'+r.race;idx.set(k,idx.has(k)?null:r);}
  const addSelected=(cat,rows)=>{for(const p of rows||[]){const k=p.venue+':'+p.race;if(!selected.has(k))selected.set(k,{});add(selected.get(k),'saved_'+cat,p.orders||p.forecast?.orders,'selected',10);}};
  if(date<'20261228'){
   const pair=pr&&w.axisPairBatchRead(pr,records,date,now),morning=pair&&w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'})),trial=tr&&pair&&w.axisFocusRead(tr,date,morning,pair,records,now);
   addSelected('main',pair?.rows);addSelected('hole',trial?.groups.single);addSelected('rough',trial?.groups.combined);
  }else{const m=await w.axisMixedResultView(env,date,archive,now,false,records);for(const [cat,rows] of Object.entries(m?.groups||{}))addSelected('mixed_'+cat,rows);for(const [cat,rows] of Object.entries(m?.comparisonGroups||{}))addSelected('comparison_'+cat,rows);}
  if(date>='20261229'){const x=await readIchigekiSnapshot(kv,date,now);addSelected('ichigeki',x?.rows);}
  const d={date,records:records.length,valid:0,settled:0,excluded:0,pending:0,verifiedEntry:0};
  for(const row of idx.values()){
   if(!row||!w.validSavedMorningRecord(row,date))continue;
   const at=Math.min(Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00'),Date.parse(row.deadlineAt)-120001,now);
   const z=normalizeNextMorningRows({records:[row]},date,new Set(),at,null,now,api,false)[0];if(!z)continue;d.valid++;
   const result=w.axisNewResearchSettlement({order:z.main[0]},row,archive,date,now);
   if(result?.status==='excluded'){d.excluded++;continue;}
   if(result?.status!=='settled'||!triple(result.actual)||!Number.isSafeInteger(result.payout)||result.payout<=0){d.pending++;continue;}
   const k=row.venue+':'+row.race,actual=key(result.actual),f=api.saved(row.morningNewResearch,row,date,'morning',null,null,at),ev={scoreByBoat:Object.fromEntries(z.rank.map((b,i)=>[b,z.scores[i]])),avg:z.avg,...courseEvidence(row,date)},entry=exhibitionEvidence(row,date,before,ev,w),pre=entry.entryReason==='verified'?before.records[k]:null;
   const mt={},bt={},sw={},one={};
   add(mt,'current_main',z.main,'core',10);add(mt,'role_main',f?.orders,'role',10);add(mt,'role_favorite',f?.favorite?.orders,'role',10);
   for(const [id,a] of [['role_4_13',3],['role_10_19',9],['role_11_20',10]])add(mt,id,z.scenario.slice(a,a+10),'role_rank',10);
   for(const [id,v] of [['g1','fixed_20261202_gap5_10_4_v1'],['g2boost','fixed_20261204_boat1_15_adj5_v2']]){const p=safe(()=>w.rankFrozenResearchG(row.rankedScores,v));add(mt,id+'_main',p?.main,'G',10);add(mt,id+'_11_20',p?.rank11to20,'G',10);add(mt,id+'_upset4',p?.upset,'G',4);}
   for(const bonus of [0,8,15,18]){const p=safe(()=>w.rankServerYellowTrifectaCandidates(row.rankedScores,bonus,null));add(mt,'yellow'+bonus+'_main',p?.main,'yellow',10);add(mt,'yellow'+bonus+'_rank11_20',p?.rank11to20,'yellow',10);add(mt,'yellow'+bonus+'_upset4',p?.upset,'yellow',4);}
   for(const bonus of [0,18]){const p=safe(()=>w.rankTrifectaCandidates(row.rankedScores,bonus));add(mt,'legacy'+bonus+'_main6',p?.main,'legacy6',6);add(mt,'legacy'+bonus+'_upset6',p?.upset,'legacy6',6);}
   const wide=safe(()=>w.axisFusionWide(row,f));add(mt,'wide_diverse',wide,'wide',10);
   const rule=safe(()=>w.axisBandRule(row));if(rule){for(const policy of ['axis6_rerank_v6','axis6_combined_st_v5'])add(mt,'focus_'+policy,safe(()=>w.axisPolicyFocus(rule,row,policy)),'focus',10);}
   const pair=safe(()=>w.axisPairBatchForecast(row,date,null,at,false));add(mt,'pair_main',pair?.orders,'pair',10);
   function g2(id,b,wth=false,int=false,trace=false,out=mt){const p=safe(()=>w.axisG2Projection(row,date,b,null,true,wth,int,false,trace,null,true));add(out,id+'_main',p?.main,'G2',10);add(out,id+'_upset',p?.upset,'G2',10);const t=safe(()=>w.axisG2TenTrial(row,date,b,p));add(out,id+'_chaos',t?.chaos,'G2',10);for(const cat of ['main','upset','chaos'])add(out,id+'_unified_'+cat,t?.unifiedOrders?.[cat],'G2_inverse',10);}
   g2('g2_morning',null);g2('g2_trace',null,false,false,true);
   const recent=safe(()=>w.frozenMorningRecent(row));
   function independent(b,out,tag){const rs=row.raceCard.statsByBoat.map(x=>{const rc=recent?.rows?.find(v=>v.boat===x.boat);return {boat:x.boat,nationalRate:number(x.nationwide?.winRate),localRate:number(x.local?.winRate),motor2Rate:number(x.motor?.secondPlaceRate),averageST:number(x.averageST),course:b?entry.entryCourses[x.boat]:null,exhibitionTime:b?.exhibition.rows.find(v=>v.boat===x.boat)?.exhibitionTime??null,last50CoursePodiumRate:rc?.runs?100*rc.counts.slice(0,3).reduce((a,b)=>a+b,0)/rc.runs:null};});const methods=safe(()=>generateTwelveIndependentMethods({racers:rs}))?.methods||{};for(const [id,p] of Object.entries(methods))if(p.status==='predicted')add(out,tag+id,[p.trifecta],'independent1',1);}
   independent(null,one,'morning_');
   if(pre){d.verifiedEntry++;g2('g2_before',pre,false,false,false,bt);g2('g2_weather',pre,true,false,false,bt);g2('g2_integrated',pre,false,true,false,bt);g2('g2_before_trace',pre,false,false,true,bt);g2('g2_joint',pre,false,true,true,bt);
    const p=safe(()=>w.axisNewResearchForecastCore(row,date,pre,null,false,null,true));add(bt,'role_before',p?.orders,'role_before',10);add(bt,'favorite_before',p?.favorite?.orders,'role_before',10);for(const [id,a] of [['role_before_4_13',3],['role_before_10_19',9]])add(bt,id,p?.scenarioOrders?.slice(a,a+10),'role_before_rank',10);
    const gp=safe(()=>w.rankResearchGPlus(row,{before:pre,recent},null));add(bt,'gplus_main',gp?.main,'Gplus',10);add(bt,'gplus_rank11_20',gp?.rank11to20,'Gplus',10);add(bt,'gplus_upset4',gp?.upset,'Gplus',4);
    independent(pre,one,'before_');
    const p0={orders:z.main,...ev,...entry,...attackEvidence(row,entry,model),courseByBoat:entry.verifiedCourseByBoat};
    for(const c of candidates){const a=make(p0,c).map(k=>k.split('-').map(Number));add(sw,'swap_'+c.id,a,'swap_'+c.family,10);}
    for(const keep of [4,6,7,8,9])for(const kind of ['12','13','23','all']){const a=make(p0,{keep,source:4,kind}).map(k=>k.split('-').map(Number));add(sw,'swap_simple_'+keep+'_'+kind,a,'swap_plain',10);}
   }
   const saved=selected.get(k)||{},post=archive.records?.[k]?.raceTraits,features0=features(row,z,entry,pre);
   const actualRank=result.actual.map(b=>z.rank.indexOf(b)+1),course=post?.verified===true&&Array.isArray(post.rows)&&validSix(post.rows.map(x=>x.boat))&&validSix(post.rows.map(x=>x.course))?post.rows.find(x=>x.boat===result.actual[0])?.course:null;
   const all={...mt,...bt,...sw,...one,...saved};
   // Agreement signals use only ticket lists that existed before the deadline;
   // near-identical lists and hundreds of swap variants do not get extra votes.
   function agreement(o,tag){
    const lists=[...new Map(Object.values(o).filter(t=>t.length===10).map(t=>[t.slice().sort().join('|'),t])).values()];if(lists.length<5)return;
    const unique=new Set(lists.flat()),headVotes=Array(7).fill(0),vote=new Map();for(const list of lists){for(const k of list){headVotes[+k[0]]++;vote.set(k,(vote.get(k)||0)+1);}}
    const n=lists.length,headTop=Math.max(...headVotes)/(10*n),voteTop=Math.max(...vote.values())/n;
    features0[tag+'_union_ge45']=unique.size>=45;features0[tag+'_union_ge50']=unique.size>=50;features0[tag+'_head_top_share_lt40']=headTop<.4;features0[tag+'_head_top_share_lt50']=headTop<.5;features0[tag+'_max_ticket_vote_lt30']=voteTop<.3;features0[tag+'_max_ticket_vote_lt50']=voteTop<.5;features0[tag+'_boat1_head_share_lt30']=headVotes[1]/(10*n)<.3;features0[tag+'_outer_head_share_ge25']=(headVotes[4]+headVotes[5]+headVotes[6])/(10*n)>=.25;
   }
   agreement(mt,'morning_agree');if(pre)agreement({...mt,...bt},'before_agree');

   const summarize=(o)=>{const values=Object.values(o),union=new Set(values.flat()),hits=values.filter(x=>x.includes(actual)).length;return {methods:values.length,uniqueLists:new Set(values.map(x=>x.slice().sort().join('|'))).size,union:union.size,hit:hits>0,hits,head:[...union].some(x=>x.split('-')[0]===String(result.actual[0])),podium:[...union].some(x=>setkey(x.split('-').map(Number))===setkey(result.actual))};};
   const morning=summarize(mt),beforeAll=summarize({...mt,...bt}),portfolio=summarize(all),ten=summarize(Object.fromEntries(Object.entries(all).filter(([id,t])=>t.length===10)));
   const votes=Object.fromEntries(Object.entries(all).map(([id,orders])=>[id,{hit:orders.includes(actual),n:orders.length}]));
   // Predictions above only receive frozen pre-race inputs; outcome used only below.
   R.push({date,venue:row.venue,race:row.race,entry:!!pre,features:features0,actualRank,actual:result.actual,payout:result.payout,kimarite:post?.verified===true?post.kimarite:null,course,morning,beforeAll,portfolio,ten,votes,selected:Object.keys(saved).length>0,scenarioRank:z.scenario.findIndex(t=>key(t)===actual)+1});d.settled++;
  }
  days[date]=d;log('MISS_DAY',d);collectHistory(archive,date);cache.clear();
 }
 const train=R.filter(x=>x.date<'20261224'),test=R.filter(x=>x.date>='20261224'&&x.date<'20270101'),fresh=R.filter(x=>x.date==='20270101');
 function totals(rs,mode){const missed=rs.filter(x=>!x[mode].hit),hit=rs.filter(x=>x[mode].hit),dist=(x,f)=>Object.fromEntries([...new Set(x.map(f))].map(k=>[k,x.filter(v=>f(v)===k).length]));
  const diag=x=>({n:x.length,avgMethods:mean(x.map(v=>v[mode].methods)),avgUniqueLists:mean(x.map(v=>v[mode].uniqueLists)),avgUnion:mean(x.map(v=>v[mode].union)),boat1Win:pct(x.filter(v=>v.actual[0]===1).length,x.length),outerWin:pct(x.filter(v=>v.actual[0]>=4).length,x.length),actualRank4_6Win:pct(x.filter(v=>v.actualRank[0]>=4).length,x.length),actualLowPodium:pct(x.filter(v=>v.actualRank.some(a=>a>=5)).length,x.length),avgPayout:mean(x.map(v=>v.payout)),payoutBand:dist(x,v=>v.payout<2000?'under2000':v.payout<6000?'2000_5999':v.payout<10000?'6000_9999':'10000plus'),courseWin:dist(x,v=>v.course??'missing'),kimarite:dist(x,v=>v.kimarite??'missing'),rankBand:dist(x,v=>v.scenarioRank<=10?'1_10':v.scenarioRank<=20?'11_20':v.scenarioRank<=40?'21_40':v.scenarioRank<=80?'41_80':'81_120')});
  return {n:rs.length,miss:missed.length,missRate:pct(missed.length,rs.length),hit:diag(hit),missed:diag(missed),missHead:missed.filter(v=>!v[mode].head).length,missPodium:missed.filter(v=>!v[mode].podium).length,missSamePodium:missed.filter(v=>v[mode].podium).length,missSelected:missed.filter(v=>v.selected).length};
 }
 function stats(rs,mode,k){const present=rs.filter(x=>typeof x.features[k]==='boolean'),yes=present.filter(x=>x.features[k]),no=present.filter(x=>!x.features[k]),ym=yes.filter(x=>!x[mode].hit).length,nm=no.filter(x=>!x[mode].hit).length;return {yes:yes.length,no:no.length,yesMiss:ym,noMiss:nm,yesRate:pct(ym,yes.length),noRate:pct(nm,no.length),lift:yes.length&&no.length?(ym/yes.length)/(nm/no.length||1e-9):null,diff:yes.length&&no.length?100*(ym/yes.length-nm/no.length):null,recall:pct(ym,ym+nm),coverage:present.length};}
 function study(tr,te,mode){
  const keys=[...new Set(tr.flatMap(x=>Object.keys(x.features)))];
  const candidates=keys.map(k=>({key:k,train:stats(tr,mode,k),test:stats(te,mode,k)})).filter(x=>x.train.yes>=20&&x.train.no>=20&&x.train.yesMiss>=8&&x.train.diff>0).sort((a,b)=>b.train.diff-a.train.diff);
  const top=candidates.slice(0,12),composite=top.slice(0,4).map(x=>x.key);
  const apply=(rs,n)=>{const available=rs.filter(x=>composite.every(k=>typeof x.features[k]==='boolean')),yes=available.filter(x=>composite.filter(k=>x.features[k]).length>=n);return {n:available.length,flagged:yes.length,miss:yes.filter(x=>!x[mode].hit).length,missRate:pct(yes.filter(x=>!x[mode].hit).length,yes.length),recall:pct(yes.filter(x=>!x[mode].hit).length,available.filter(x=>!x[mode].hit).length)};};
  return {top,composite,thresholds:[1,2,3].map(n=>({n,train:apply(tr,n),test:apply(te,n)}))};
 }
 for(const mode of ['morning','beforeAll','ten','portfolio']){
  const tr=mode==='morning'?train:train.filter(x=>x.entry),te=mode==='morning'?test:test.filter(x=>x.entry);
  log('MISS_TOTAL',{mode,train:totals(tr,mode),test:totals(te,mode),fresh:totals(fresh.filter(x=>mode==='morning'||x.entry),mode)});
  log('MISS_LAWS',{mode,...study(tr,te,mode)});
 }
 // Discover on early days only, then measure both later windows independently.
 const tr=train.filter(x=>x.entry),te=test.filter(x=>x.entry),a1=te.filter(x=>x.date<'20261228'),a2=te.filter(x=>x.date>='20261228'),mode='portfolio';
 const pool=[...new Set(tr.flatMap(x=>Object.keys(x.features)))].filter(k=>!k.startsWith('venue_')&&!k.startsWith('race_'));
 const metrics=(rs,rule)=>{const vals=rs.filter(x=>rule.every(([k,v])=>typeof x.features[k]==='boolean')),yes=vals.filter(x=>rule.every(([k,v])=>x.features[k]===v)),miss=vals.filter(x=>!x[mode].hit).length,m=yes.filter(x=>!x[mode].hit).length;return {available:vals.length,n:yes.length,miss:m,rate:pct(m,yes.length),base:pct(miss,vals.length),recall:pct(m,miss),nonFlagRate:pct(miss-m,vals.length-yes.length)};};
 const atoms=pool.flatMap(k=>[true,false].map(v=>[[k,v]])).map(rule=>({rule,train:metrics(tr,rule)})).filter(x=>x.train.n>=25&&x.train.miss>=8&&x.train.rate>x.train.base).sort((a,b)=>b.train.rate-a.train.rate||b.train.n-a.train.n).slice(0,20);
 const combos=[...atoms];for(let i=0;i<atoms.length;i++)for(let j=i+1;j<atoms.length;j++){const r=[...atoms[i].rule,...atoms[j].rule];if(r[0][0]===r[1][0])continue;const t=metrics(tr,r);if(t.n>=25&&t.miss>=8&&t.rate>t.base)combos.push({rule:r,train:t});}
 const selectedRules=combos.sort((a,b)=>b.train.rate-a.train.rate||b.train.miss-a.train.miss).slice(0,12);
 // Fixed interpretable alternatives; do not pick them on the test period.
 const fixed=[[['top_score_not_boat1',true]],[['top_score_not_boat1',true],['course1_exhibition_slow_01',true]],[['national_boat1_below_mean',true],['course1_exhibition_slow_01',true]],[['national_outer_ge_inner',true],['course1_exhibition_slow_01',true]],[['top_score_not_boat1',true],['national_outer_ge_inner',true]],[['top_score_not_boat1',true],['exhibition_entry_changed',true]],[['top_score_not_boat1',true],['outer_avgST_fast_02',true]],[['course1_exhibition_slow_01',true],['before_agree_boat1_head_share_lt30',true]]].map(rule=>({rule,train:metrics(tr,rule)}));
 const detail=x=>({...x,test:metrics(te,x.rule),early:metrics(a1,x.rule),late:metrics(a2,x.rule)});
 log('MISS_RULE_SEARCH',{atoms:atoms.map(detail),chosen:selectedRules.map(detail),fixed:fixed.map(detail),rules:combos.length,train:tr.length,test:te.length});
 const methods={};for(const x of test)for(const [id,v] of Object.entries(x.votes)){const m=methods[id]??={family:methodFamily[id],n:0,hit:0,paid:0,stake:0};m.n++;m.hit+=+v.hit;m.paid+=v.hit?x.payout:0;m.stake+=v.n*100;}
 log('MISS_METHODS',{count:Object.keys(methods).length,methods:Object.entries(methods).filter(([id,m])=>!id.startsWith('swap_')).map(([id,m])=>({id,...m,rate:pct(m.hit,m.n),roi:pct(m.paid,m.stake)})),swapCount:Object.keys(methods).filter(x=>x.startsWith('swap_')).length});
 log('MISS_END',{rows:R.length,days:Object.keys(days),entry:test.filter(x=>x.entry).length});
}finally{unlinkSync(file);}
