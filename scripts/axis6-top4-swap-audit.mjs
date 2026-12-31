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

import {settleIchigekiSnapshot} from './axis6-ichigeki-store.mjs';
const file=new URL('../.axis-selected-miss-'+process.pid+'.mjs',import.meta.url);
writeFileSync(file,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisNewResearchSettlement,axisMixedResultView,validSavedMorningRecord,axisNextMorningApi,last50RacerNamesMatch,axisFavorite46View,axisNextMorningView,axisBatchBeforeResultView};\n',{flag:'wx'});
const number=v=>v!=null&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const pct=(a,b)=>b?Math.round(10000*a/b)/100:null;
const setkey=t=>t.slice().sort((a,b)=>a-b).join('-');
const R=[],counts={},days={};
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
const picks=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(triple)&&new Set(a.map(key)).size===n;
const label=(cat,policy)=>policy==='axis6_fit_threshold_v4'&&['hole','rough'].includes(cat)?'v4'+cat:cat;
const summarize=(rows)=>{const valid=rows.filter(x=>x.status==='settled'),hits=valid.filter(x=>x.hit),miss=valid.filter(x=>!x.hit),paid=hits.reduce((s,x)=>s+x.payout,0),stake=valid.reduce((s,x)=>s+x.orders.length*100,0);return {selected:rows.length,n:valid.length,hit:hits.length,miss:miss.length,hitRate:pct(hits.length,valid.length),missRate:pct(miss.length,valid.length),roi:pct(paid,stake),excluded:rows.filter(x=>x.status==='excluded').length,pending:rows.filter(x=>x.status!=='settled'&&x.status!=='excluded').length,paid,stake};};
function ownFeatures(row,z,base,orders){
 const f={...base},a=z.rank,counts=Array.from({length:7},(_,i)=>orders.filter(t=>t[0]===i).length),heads=counts.filter(n=>n>0).length,podium=new Set(orders.map(setkey)).size;
 const flag=(k,v)=>{if(typeof v==='boolean')f[k]=v;};
 flag('ticket_heads_le2',heads<=2);flag('ticket_heads_ge3',heads>=3);flag('ticket_head1_absent',counts[1]===0);flag('ticket_head1_majority',counts[1]>=orders.length*.5);
 flag('ticket_head_top_score_absent',counts[a[0]]===0);flag('ticket_head_outer_majority',counts.slice(4).reduce((x,y)=>x+y,0)>=orders.length*.5);
 flag('ticket_head_single_majority',Math.max(...counts)>=orders.length*.7);flag('ticket_podium_sets_le4',podium<=4);flag('ticket_podium_sets_ge7',podium>=7);
 flag('ticket_lower_rank_absent',!orders.some(t=>t.some(b=>a.indexOf(b)>=4)));
 flag('ticket_lower_rank_head_absent',!orders.some(t=>a.indexOf(t[0])>=3));
 flag('ticket_top2_both_podium_majority',orders.filter(t=>a.slice(0,2).every(b=>t.includes(b))).length>=orders.length*.5);
 flag('ticket_boat1_absent_majority',orders.filter(t=>!t.includes(1)).length>=orders.length*.5);
 return f;
}
try{
 const w=await import(file),api=w.axisNextMorningApi(),env={AXIS_DEPLOYMENT_MODE:'preview',AXIS_MEMBER_DATA_APPROVED:'1',AXIS_NEXT_MORNING_SHADOW:'1',MORNING_KV:kv};
 for(const date of [...Array.from({length:14},(_,i)=>'202612'+(18+i)),'20270101']){
  if(date>today)break;
  const [state,archive,pr,tr,before]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:','before-archive:v1:'].map(p=>get(p+date)));
  if(state?.date!==date||!Array.isArray(state.records)){log('SELECT_DAY',{date,status:'missing_morning'});continue;}
  const idx=new Map(),records=state.records,groups=[],day={date,archive:archive?.date===date,policy:null,views:{}};
  for(const r of records){const k=r.venue+':'+r.race;idx.set(k,idx.has(k)?null:r);}
  const append=(cat,rows,policy,n,phase='morning')=>{if(Array.isArray(rows))groups.push({cat,rows,policy,n,phase});};
  if(date<'20261228'){
   const pair=pr&&w.axisPairBatchRead(pr,records,date,now),morning=pair&&w.axisG2MorningRows(records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'})),trial=tr&&pair&&w.axisFocusRead(tr,date,morning,pair,records,now);
   day.policy='legacy_pair_focus';append('main',pair?.rows,day.policy,10);append('hole',trial?.groups.single?.map(p=>({...p,...p.forecast})),day.policy,10);append('rough',trial?.groups.combined?.map(p=>({...p,...p.forecast})),day.policy,10);
  }else{
   const m=await w.axisMixedResultView(env,date,archive,now,false,records);day.policy=m?.policy??null;day.views.mixed=m?'saved':'missing';
   if(m){for(const [cat,rows] of Object.entries(m.groups||{}))append(label(cat,m.policy),rows,m.policy,10);for(const [cat,rows] of Object.entries(m.comparisonGroups||{}))append(cat,rows,m.policy,10);}
   let i=null;if(date>='20261229'){const x=await readIchigekiSnapshot(kv,date,now);i=x?settleIchigekiSnapshot(x,archive,now):null;day.views.ichigeki=i?'saved':'missing';if(i)append('ichigeki',i.rows,'ichigeki',10);}
   if(date>='20261230'){const f=await w.axisFavorite46View(env,state,date,archive,now);day.views.favorite46=f?.status??'missing';if(f?.status==='saved'){append('four',f.groups.four,'favorite46',4);append('six',f.groups.six,'favorite46',6);}}
   if(date>='20270101'){const f=await w.axisNextMorningView(env,state,date,archive,now);day.views.nextMorning=f?.status??'missing';if(f?.status==='saved')for(const [cat,n] of [['agreement5',5],['payout6',6],['payout12',12]])append(cat,f.groups[cat],'nextMorning',n);}
   if(date>='20261229'&&m){const targets=batchBeforeTargets(m,i,date),entries=await readBatchBeforeDay(kv,date,targets,now);day.views.beforeSaved=Object.keys(entries).length;for(const t of targets){const b=entries[batchBeforeId(t)];if(b)append(t.category,[{...t,orders:b.orders,model:b.model}],m.policy,10,'before');}}
  }
  const seen=new Set(),cacheFeatures=new Map(),rows=[];
  for(const g of groups)for(const p of g.rows){
   const id=p.venue+':'+p.race,r=idx.get(id),keyid=[g.phase,g.cat,id].join(':');
   if(seen.has(keyid)||!r||!w.validSavedMorningRecord(r,date)||!picks(p.orders,g.n)||p.capturedAt!==r.capturedAt||p.deadlineAt!==r.deadlineAt){counts.bad=(counts.bad||0)+1;continue;}seen.add(keyid);
   let q=w.axisNewResearchSettlement({order:p.orders[0]},r,archive,date,now);
   // Preserve stricter validated status of saved 4/6 or next-morning view.
   if(['favorite46','nextMorning'].includes(g.policy)&&p.status!=='settled')q={status:p.status,actual:null,payout:null};
   if(q.status==='settled'&&(!triple(q.actual)||!Number.isSafeInteger(q.payout)||q.payout<=0))q={status:'pending'};
   let feat=cacheFeatures.get(id);if(!feat){const at=Math.min(Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00'),Date.parse(r.deadlineAt)-120001,now),z=normalizeNextMorningRows({records:[r]},date,new Set(),at,null,now,api,false)[0];if(z){const ev=courseEvidence(r,date),entry=exhibitionEvidence(r,date,before,ev,w),pre=entry.entryReason==='verified'?before.records[id]:null;feat={z,base:features(r,z,entry,pre),entry:!!pre};cacheFeatures.set(id,feat);}}
   const hit=q.status==='settled'&&p.orders.some(t=>key(t)===key(q.actual)),f=feat?ownFeatures(r,feat.z,feat.base,p.orders):{};
   rows.push({date,venue:p.venue,race:p.race,policy:g.policy,cat:g.cat,phase:g.phase,orders:p.orders,model:p.model??null,status:q.status,hit,payout:q.payout??null,actual:q.actual??null,features:f,entry:!!feat?.entry,rankActual:q.actual&&feat? q.actual.map(b=>feat.z.rank.indexOf(b)+1):null,head:q.actual?p.orders.some(t=>t[0]===q.actual[0]):null,podium:q.actual?p.orders.some(t=>setkey(t)===setkey(q.actual)):null});
  }
  R.push(...rows);day.groups=Object.fromEntries([...new Set(rows.map(x=>x.phase+':'+x.cat))].map(k=>[k,summarize(rows.filter(x=>x.phase+':'+x.cat===k))]));days[date]=day;log('SELECT_DAY',day);cache.clear();
 }
 const current=R.filter(x=>x.date>='20261228'&&x.date<'20270101'),latestPolicy=Object.values(days).filter(x=>x.policy&&x.policy!=='legacy_pair_focus').at(-1)?.policy;
 const mainCurrent=current.filter(x=>x.phase==='morning'&&x.policy===latestPolicy),earlier=R.filter(x=>x.date<'20261228'&&x.phase==='morning');
 const groups=(rs)=>Object.fromEntries([...new Set(rs.map(x=>x.phase+':'+x.cat))].map(k=>[k,summarize(rs.filter(x=>x.phase+':'+x.cat===k))]));
 const uniqueRace=(rows)=>{const m=new Map();for(const x of rows){if(x.status!=='settled')continue;const k=[x.date,x.venue,x.race].join(':');if(!m.has(k))m.set(k,{...x,categories:[],hit:false,orders:[],head:false,podium:false});const p=m.get(k);p.categories.push(x.cat);p.hit||=x.hit;p.orders.push(...x.orders);p.head||=x.head;p.podium||=x.podium;}return [...m.values()].map(x=>({...x,features:Object.fromEntries(Object.entries(x.features).filter(([k])=>!k.startsWith('ticket_'))),orders:[...new Map(x.orders.map(t=>[key(t),t])).values()]}));};
 const allMorning=uniqueRace(current.filter(x=>x.phase==='morning')),allCombined=uniqueRace(current);
 const missDiag=rs=>{const misses=rs.filter(x=>x.status==='settled'&&!x.hit);return {n:misses.length,headMissing:misses.filter(x=>!x.head).length,podiumMissing:misses.filter(x=>!x.podium).length,podiumSame:misses.filter(x=>x.podium).length,boat1Win:misses.filter(x=>x.actual[0]===1).length,outerWin:misses.filter(x=>x.actual[0]>=4).length,lowRankPodium:misses.filter(x=>x.rankActual?.some(r=>r>=5)).length,payoutMean:mean(misses.map(x=>x.payout)),list:misses.map(x=>({date:x.date,venue:x.venue,race:x.race,cat:x.cat,categories:x.categories,actual:x.actual,payout:x.payout}))};};
 log('SELECT_TOTAL',{latestPolicy,current:groups(current),earlier:groups(earlier),samePolicy:groups(mainCurrent),morningUnique:summarize(allMorning),combinedUnique:summarize(allCombined),morningMiss:missDiag(allMorning),combinedMiss:missDiag(allCombined),bad:counts.bad??0});
 // Select candidate rules on first days only, compare latest two days separately.
 const featuresKeys=rs=>[...new Set(rs.flatMap(x=>Object.keys(x.features)))].filter(k=>!k.startsWith('venue_'));
 const stat=(rs,rule)=>{const eligible=rs.filter(x=>x.status==='settled'&&rule.every(([k,v])=>typeof x.features[k]==='boolean')),yes=eligible.filter(x=>rule.every(([k,v])=>x.features[k]===v)),no=eligible.filter(x=>!yes.includes(x)),m=yes.filter(x=>!x.hit).length,nm=no.filter(x=>!x.hit).length,paid=no.filter(x=>x.hit).reduce((s,x)=>s+x.payout,0),stake=no.reduce((s,x)=>s+x.orders.length*100,0);return {available:eligible.length,flagged:yes.length,miss:m,hit:yes.length-m,missRate:pct(m,yes.length),otherMissRate:pct(nm,no.length),base:pct(m+nm,eligible.length),recall:pct(m,m+nm),otherN:no.length,otherHitRate:pct(no.length-nm,no.length),otherRoi:pct(paid,stake),lift:yes.length&&no.length?m/yes.length-nm/no.length:null};};
 function research(name,rs,cut,min){const tr=rs.filter(x=>x.date<cut),te=rs.filter(x=>x.date>=cut),keys=featuresKeys(tr),atoms=keys.flatMap(k=>[true,false].map(v=>[[k,v]])).map(rule=>({rule,t:stat(tr,rule)})).filter(x=>x.t.flagged>=min&&x.t.otherN>=min&&x.t.miss>=Math.max(3,Math.floor(min/3))&&x.t.lift>0).sort((a,b)=>b.t.lift-a.t.lift||b.t.flagged-a.t.flagged).slice(0,16),all=[...atoms];
  for(let i=0;i<atoms.length;i++)for(let j=i+1;j<atoms.length;j++){const rule=[...atoms[i].rule,...atoms[j].rule];if(rule[0][0]===rule[1][0])continue;const t=stat(tr,rule);if(t.flagged>=min&&t.otherN>=min&&t.miss>=Math.max(3,Math.floor(min/3))&&t.lift>0)all.push({rule,t});}
  const chosen=all.sort((a,b)=>b.t.lift-a.t.lift||b.t.miss-a.t.miss).slice(0,8);
  const fixed=['top_score_not_boat1','course1_exhibition_slow_01','national_boat1_below_mean','national_outer_ge_inner','exhibition_entry_changed','boat1_avgST_slow_02','outer_avgST_fast_02','ticket_head_top_score_absent','ticket_head1_absent','ticket_head_single_majority','ticket_podium_sets_le4'].map(k=>[[k,true]]);
  const detail=({rule,t})=>({rule,train:t,test:stat(te,rule),days:Object.fromEntries([...new Set(te.map(x=>x.date))].map(d=>[d,stat(te.filter(x=>x.date===d),rule)]))});
  log('SELECT_RULES',{name,cut,train:summarize(tr),test:summarize(te),tested:all.length,chosen:chosen.map(detail),fixed:fixed.map(rule=>detail({rule,t:stat(tr,rule)}))});
 }
 research('current_all_morning_race',allMorning,'20261230',10);
 research('current_all_morning_entries',current.filter(x=>x.phase==='morning'),'20261230',12);
 for(const cat of [...new Set(mainCurrent.map(x=>x.cat))])research('same_policy_'+cat,mainCurrent.filter(x=>x.cat===cat),'20261230',5);
 for(const cat of ['main','hole','rough'])research('legacy_'+cat,earlier.filter(x=>x.cat===cat),'20261224',5);
 // category adjusted pooled only same policy, no cross-category rule masquerading as causal.
 log('SELECT_END',{n:R.length,latestPolicy,policies:[...new Set(R.map(x=>x.policy))],days:Object.keys(days)});
}finally{unlinkSync(file);}
