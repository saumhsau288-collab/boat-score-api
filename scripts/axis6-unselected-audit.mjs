// Read-only paired historical diagnostic. No changes to live forecasts or KV.
// Reconstructed prior-day official result evidence is NOT point-in-time captured evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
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
writeFileSync(temp,readFileSync(new URL('../worker.js',import.meta.url),'utf8')+'\nexport {axisNewResearchSaved,axisNewResearchSettlement,axisPolicyForDate,axisPolicyMain,axisPolicyFocus,axisFusionWide,axisPairBatchRead,axisFocusRead,axisG2MorningRows,axisMixedResultView};',{flag:'wx'});
let w;try{w=await import(temp);}finally{unlinkSync(temp);}
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a.map(String)).size===n&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));


import {readIchigekiSnapshot} from './axis6-ichigeki-store.mjs';
const kv={get:async key=>{const v=await get(key);return v===null?null:JSON.stringify(v);}};
const records=[],days=[],now=Date.now();
for(let d=21;d<=30;d++){
 const date='202612'+d,day={date,counts:{}};days.push(day);
 const count=k=>day.counts[k]=(day.counts[k]||0)+1;
 const [state,archive,pairRaw,trialRaw]=await Promise.all(['morning:','result-archive:v1:','axis-pair-batch:v1:','g2-payout-trial:v1:'].map(p=>get(p+date)));
 if(state?.date!==date||!Array.isArray(state.records)||archive?.date!==date){count('missing');continue;}
 let lists;
 if(date<'20261228'){
 const pair=pairRaw&&w.axisPairBatchRead(pairRaw,state.records,date,now);
 const morning=pair&&w.axisG2MorningRows(state.records,date,null,now).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
 const saved=trialRaw&&pair&&w.axisFocusRead(trialRaw,date,morning,pair,state.records,now);
 lists=[pair?.rows,saved?.groups?.single,saved?.groups?.combined];
 }else{
 const mixed=await w.axisMixedResultView({AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:kv},date,archive,now,false,state.records);
 if(!mixed?.collectionComplete){count('mixedIncomplete');continue;}
 lists=[mixed.groups?.main,mixed.groups?.hole,mixed.groups?.rough,...Object.values(mixed.comparisonGroups||{})];
 if(date>='20261229'){const i=await readIchigekiSnapshot(kv,date,now);lists.push(i?.rows);}
 }
 if(!lists.every(Array.isArray)){count('selectionUnverified');continue;}
 const selected=new Set(lists.flat().map(p=>p.venue+':'+p.race));
 const at=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T09:00:00+09:00');
 const by=new Map();for(const r of state.records){const k=r.venue+':'+r.race;by.set(k,by.has(k)?null:r);}
 for(const r of by.values()){
  count('uniqueKeys');
  if(!r){count('duplicate');continue;}
  if(!(Date.parse(r.capturedAt)<=at&&Date.parse(r.deadlineAt)>at+120000)){count('time');continue;}
  const f=w.axisNewResearchSaved(r.morningNewResearch,r,date,'morning',null,null,at);
  if(!f||!valid(f.favorite?.orders,10)){count('noSavedForecast');continue;}
  const q=w.axisNewResearchSettlement({order:f.favorite.orders[0]},r,archive,date,now);
  if(q.status!=='settled'||!valid([q.actual],1)){count('result:'+q.status);continue;}
  const racers=r.raceCard?.racers,scores=r.rankedScores;
  if(!Array.isArray(racers)||racers.length!==6||new Set(racers.map(v=>v.boat)).size!==6||new Set(racers.map(v=>String(v.racerId))).size!==6||!racers.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6&&/^\d{4}$/.test(String(v.racerId)))){count('identity');continue;}
  if(!Array.isArray(scores)||scores.length!==6||scores.map(x=>x.boat).sort().join('')!=='123456'||!scores.every(x=>Number.isFinite(x.score)&&x.score>=0)){count('scores');continue;}
  const rank=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat),byBoat=scores.slice().sort((a,b)=>a.boat-b.boat),total=scores.reduce((a,b)=>a+b.score,0);
  if(total<=0){count('scores');continue;}
  const rule=(method,i,threshold)=>({method,threshold,rank,pair:[i,i+1],gap:100*Math.abs(byBoat[i-1].score-byBoat[i].score)/total});
  const policy=w.axisPolicyForDate(date);
  const main=w.axisPolicyMain({orders:f.favorite.orders},r,policy).orders;
  const hole=w.axisPolicyFocus(rule('single',3,2000),r,policy);
  const chaos=w.axisPolicyFocus(rule('combined',2,3000),r,policy);
  if(![main,hole,chaos].every(x=>valid(x,10))){count('invalidOrders');continue;}
  count('exported');const wide=!!w.axisFusionWide(r,f);if(wide)count('wideValidated');
  records.push({date,venue:r.venue,race:r.race,identities:racers.slice().sort((a,b)=>a.boat-b.boat).map(v=>String(v.racerId)),actual:q.actual,payout:q.payout,main,hole,chaos,wide,policy,selected:selected.has(r.venue+':'+r.race),rank,scores:scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.score)});
 }
}
const report={version:'axis6_independent_category_export_v1',days,records};
mkdirSync('results/unselected',{recursive:true});
writeFileSync('results/unselected/inputs.json',JSON.stringify(report)+'\n');
console.log('INDEPENDENT_EXPORT '+JSON.stringify({days,records:records.length}));

for(const selected of [true,false])for(const method of ['main','hole','chaos'])for(const n of [6,8,10]){const rows=records.filter(r=>r.selected===selected);const hits=rows.filter(r=>r[method].slice(0,n).some(o=>String(o)===String(r.actual)));const paid=hits.reduce((a,r)=>a+Number(r.payout),0);console.log('UNSELECTED_METRIC '+JSON.stringify({selected,method,n,races:rows.length,hits:hits.length,hitRate:rows.length?100*hits.length/rows.length:null,roi:rows.length?paid/(n*rows.length):null}));}

for(const n of [6,10])for(const split of ['train','test'])for(const [name,fn] of Object.entries({gap12:r=>r.scores[0]-r.scores[1],gap34:r=>r.scores[2]-r.scores[3],gap45:r=>r.scores[3]-r.scores[4]}))for(const cut of [0,3,5,10,15]){const rows=records.filter(r=>!r.selected&&(split==='train'?r.date<'20261224':r.date>='20261224'&&r.date<='20261225')&&fn(r)>=cut);const hits=rows.filter(r=>r.main.slice(0,n).some(o=>String(o)===String(r.actual)));console.log('UNSELECTED_GAP '+JSON.stringify({n,split,name,cut,races:rows.length,hits:hits.length,hitRate:rows.length?100*hits.length/rows.length:null,roi:rows.length?hits.reduce((a,r)=>a+Number(r.payout),0)/(n*rows.length):null}));}

// Fixed descriptive cohorts; no outcome-based selection.
for(const split of ['train','test'])for(const gap of [0,5,10])for(const lead of [0,3,5])for(const layout of ['all','oneTop','oneFirst','innerThree','other']){const rows=records.filter(r=>!r.selected&&(split==='train'?r.date<'20261224':r.date>='20261224'&&r.date<='20261225')&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=lead&&(layout==='all'||layout==='oneTop'&&r.rank.slice(0,3).includes(1)||layout==='oneFirst'&&r.rank[0]===1||layout==='innerThree'&&r.rank.slice(0,3).every(b=>b<=3)||layout==='other'&&!r.rank.slice(0,3).includes(1)));const top3=rows.filter(r=>r.actual.every(b=>r.rank.slice(0,3).includes(b))).length;for(const n of [6,10]){const hits=rows.filter(r=>r.main.slice(0,n).some(o=>String(o)===String(r.actual)));console.log('UNSELECTED_COMBO '+JSON.stringify({split,gap,lead,layout,n,races:rows.length,top3,hits:hits.length,hitRate:rows.length?100*hits.length/rows.length:null,roi:rows.length?hits.reduce((a,r)=>a+Number(r.payout),0)/(n*rows.length):null}));}}

for(const gap of [5,10])for(const split of ['train','test']){const rows=records.filter(r=>!r.selected&&(split==='train'?r.date<'20261224':r.date>='20261224'&&r.date<='20261225')&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));const matrix=Array.from({length:6},()=>[0,0,0]);const missed=Array.from({length:6},()=>[0,0,0]);const patterns={};const one=[0,0,0,0];for(const r of rows){const hit=r.main.slice(0,gap===5?10:6).some(o=>String(o)===String(r.actual));const ranks=r.actual.map(b=>r.rank.indexOf(b)+1);ranks.forEach((v,i)=>{matrix[v-1][i]++;if(!hit)missed[v-1][i]++;});const k=ranks.join('-');patterns[k]=(patterns[k]||0)+1;const pos=r.actual.indexOf(1);one[pos<0?3:pos]++;}console.log('UNSELECTED_RANK_PROFILE '+JSON.stringify({gap,split,races:rows.length,matrix,missed,one,patterns:Object.entries(patterns).sort((a,b)=>b[1]-a[1]).slice(0,15)}));}

// Fit positional rank and lane frequencies on earlier dates only; evaluate frozen model on later dates.
for(const gap of [5,10]){const cohort=records.filter(r=>!r.selected&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));const train=cohort.filter(r=>r.date<'20261224'),test=cohort.filter(r=>r.date>='20261224'&&r.date<='20261225');const rank=Array.from({length:3},()=>Array(6).fill(2)),lane=Array.from({length:3},()=>Array(6).fill(2));for(const r of train)r.actual.forEach((b,i)=>{rank[i][r.rank.indexOf(b)]++;lane[i][b-1]++;});const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);for(const mode of ['rank','lane','blend','baseline'])for(const n of [4,6,8,10,12,15,18]){if(mode==='baseline'&&n>10)continue;let hits=0,paid=0;for(const r of test){const score=o=>o.reduce((v,b,i)=>v+(mode==='lane'?0:Math.log(rank[i][r.rank.indexOf(b)]))+(mode==='rank'?0:Math.log(lane[i][b-1])),0);const picks=mode==='baseline'?r.main.slice(0,n):orders.slice().sort((a,b)=>score(b)-score(a)||String(a).localeCompare(String(b))).slice(0,n);if(picks.some(o=>String(o)===String(r.actual))){hits++;paid+=Number(r.payout);}}console.log('UNSELECTED_POSITION_MODEL '+JSON.stringify({gap,mode,n,train:train.length,races:test.length,hits,hitRate:test.length?100*hits/test.length:null,roi:test.length?paid/(n*test.length):null}));}}

// Paired overlap diagnostic, frozen earlier-date frequencies.
for(const gap of [5,10]){const cohort=records.filter(r=>!r.selected&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));const train=cohort.filter(r=>r.date<'20261224'),test=cohort.filter(r=>r.date>='20261224'&&r.date<='20261225');const rank=Array.from({length:3},()=>Array(6).fill(2)),lane=Array.from({length:3},()=>Array(6).fill(2));for(const r of train)r.actual.forEach((b,i)=>{rank[i][r.rank.indexOf(b)]++;lane[i][b-1]++;});const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);for(const n of [4,6,8,10]){const counts={both:0,currentOnly:0,newOnly:0,neither:0},patterns={},payouts={both:0,currentOnly:0,newOnly:0,neither:0};let overlap=0,union=0;for(const r of test){const score=o=>o.reduce((v,b,i)=>v+Math.log(rank[i][r.rank.indexOf(b)])+Math.log(lane[i][b-1]),0);const a=r.main.slice(0,n),b=orders.slice().sort((a,b)=>score(b)-score(a)||String(a).localeCompare(String(b))).slice(0,n);const aa=a.some(o=>String(o)===String(r.actual)),bb=b.some(o=>String(o)===String(r.actual));const k=aa?(bb?'both':'currentOnly'):(bb?'newOnly':'neither');counts[k]++;payouts[k]+=Number(r.payout);const u=new Set([...a,...b].map(String));union+=u.size;overlap+=2*n-u.size;if(k==='newOnly'){const p=r.actual.map(b=>r.rank.indexOf(b)+1).join('-');patterns[p]=(patterns[p]||0)+1;}}console.log('UNSELECTED_OVERLAP '+JSON.stringify({gap,n,races:test.length,counts,payouts,overlap,union,patterns,unionHitRate:100*(counts.both+counts.currentOnly+counts.newOnly)/test.length,unionRoi:(payouts.both+payouts.currentOnly+payouts.newOnly)/union}));}}

for(const gap of [5,10]){const cohort=records.filter(r=>!r.selected&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));const train=cohort.filter(r=>r.date<'20261224'),test=cohort.filter(r=>r.date>='20261224'&&r.date<='20261225');const rank=Array.from({length:3},()=>Array(6).fill(2)),lane=Array.from({length:3},()=>Array(6).fill(2));for(const r of train)r.actual.forEach((b,i)=>{rank[i][r.rank.indexOf(b)]++;lane[i][b-1]++;});const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);for(const n of [6,8,10])for(const swap of [0,1,2,3])for(const mode of ['blend','lower23']){let hits=0,paid=0,gained=0,lost=0;for(const r of test){const score=o=>o.reduce((v,b,i)=>v+Math.log(rank[i][r.rank.indexOf(b)])+Math.log(lane[i][b-1]),0);const base=r.main.slice(0,n),keep=base.slice(0,n-swap);const candidates=orders.filter(o=>!base.some(b=>String(b)===String(o))&&(mode==='blend'||(r.rank.indexOf(o[0])<3&&o.slice(1).some(b=>r.rank.indexOf(b)>=3)))).sort((a,b)=>score(b)-score(a)||String(a).localeCompare(String(b)));const picks=[...keep,...candidates.slice(0,swap)];assert(valid(picks,n));const old=base.some(o=>String(o)===String(r.actual)),hit=picks.some(o=>String(o)===String(r.actual));if(hit){hits++;paid+=Number(r.payout);}if(hit&&!old)gained++;if(old&&!hit)lost++;}console.log('UNSELECTED_SWAP '+JSON.stringify({gap,n,swap,mode,races:test.length,hits,gained,lost,hitRate:100*hits/test.length,roi:paid/(n*test.length)}));}}

for(const date of ['all','20261226','20261227','20261228','20261229','20261230'])for(const gap of [5,10])for(const n of [4,6,8,10]){const rows=records.filter(r=>r.date>='20261226'&&(date==='all'||r.date===date)&&!r.selected&&r.scores[2]-r.scores[3]>=gap&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));const hits=rows.filter(r=>r.main.slice(0,n).some(o=>String(o)===String(r.actual)));console.log('UNSELECTED_HOLDOUT '+JSON.stringify({date,gap,n,races:rows.length,hits:hits.length,hitRate:rows.length?100*hits.length/rows.length:null,roi:rows.length?hits.reduce((a,r)=>a+Number(r.payout),0)/(n*rows.length):null}));}

// Descriptive failure diagnosis by pre-race layout and venue; not a validated selector.
for(const period of ['early','late']){const rows=records.filter(r=>!r.selected&&(period==='early'?r.date<='20261225':r.date>='20261226')&&r.scores[2]-r.scores[3]>=10&&r.scores[0]-r.scores[1]>=3&&r.rank.slice(0,3).includes(1));for(const [feature,fn] of Object.entries({venue:r=>String(r.venue),oneRank:r=>String(r.rank.indexOf(1)+1),topThree:r=>r.rank.slice(0,3).sort((a,b)=>a-b).join('-'),lead:r=>r.scores[0]-r.scores[1]>=10?'10+':'3-10',outerTop:r=>String(r.rank.slice(0,3).filter(b=>b>=4).length)})){const groups={};for(const r of rows){const k=fn(r);(groups[k]??=[]).push(r);}for(const [key,g] of Object.entries(groups)){const hits=g.filter(r=>r.main.some(o=>String(o)===String(r.actual)));console.log('UNSELECTED_DIAG '+JSON.stringify({period,feature,key,races:g.length,hits:hits.length,oneWins:g.filter(r=>r.actual[0]===1).length,topThreeWins:g.filter(r=>r.rank.slice(0,3).includes(r.actual[0])).length,roi:hits.reduce((a,r)=>a+Number(r.payout),0)/(10*g.length)}));}}}

// All 20 unordered top-three layouts, without score gap restrictions.
for(const period of ['early','late'])for(const scope of ['all','unselected','selected']){const rows=records.filter(r=>(period==='early'?r.date<='20261225':r.date>='20261226')&&(scope==='all'||r.selected===(scope==='selected')));for(let a=1;a<=4;a++)for(let b=a+1;b<=5;b++)for(let c=b+1;c<=6;c++){const layout=[a,b,c].join('-'),g=rows.filter(r=>r.rank.slice(0,3).sort((a,b)=>a-b).join('-')===layout);const metrics={};for(const n of [4,6,8,10]){const h=g.filter(r=>r.main.slice(0,n).some(o=>String(o)===String(r.actual)));metrics[n]={hits:h.length,hitRate:g.length?100*h.length/g.length:null,roi:g.length?h.reduce((a,r)=>a+Number(r.payout),0)/(n*g.length):null};}console.log('UNSELECTED_LAYOUT20 '+JSON.stringify({period,scope,layout,races:g.length,metrics,oneWins:g.filter(r=>r.actual[0]===1).length,topThreeWins:g.filter(r=>r.rank.slice(0,3).includes(r.actual[0])).length}));}}

// Compare reconstructed category methods on identical unselected races by layout.
for(const period of ['early','late']){const rows=records.filter(r=>!r.selected&&(period==='early'?r.date<='20261225':r.date>='20261226'));for(let a=1;a<=4;a++)for(let b=a+1;b<=5;b++)for(let c=b+1;c<=6;c++){const layout=[a,b,c].join('-'),g=rows.filter(r=>r.rank.slice(0,3).sort((a,b)=>a-b).join('-')===layout);for(const method of ['main','hole','chaos']){const metrics={};for(const n of [4,6,8,10]){const h=g.filter(r=>r[method].slice(0,n).some(o=>String(o)===String(r.actual)));metrics[n]={hits:h.length,hitRate:g.length?100*h.length/g.length:null,roi:g.length?h.reduce((a,r)=>a+Number(r.payout),0)/(n*g.length):null};}console.log('UNSELECTED_LAYOUT_METHOD '+JSON.stringify({period,layout,method,races:g.length,metrics}));}}}

// Morning lane proxy: boat number, not verified actual entry course.
for(const period of ['early','late'])for(const scope of ['all','unselected'])for(let boat=1;boat<=6;boat++){const g=records.filter(r=>(period==='early'?r.date<='20261225':r.date>='20261226')&&(scope==='all'||!r.selected)&&r.rank[0]===boat);const positions=[0,0,0,0],rankMatrix=Array.from({length:3},()=>Array(6).fill(0)),laneMatrix=Array.from({length:3},()=>Array(6).fill(0)),patterns={};for(const r of g){const p=r.actual.indexOf(boat);positions[p<0?3:p]++;r.actual.forEach((b,i)=>{rankMatrix[i][r.rank.indexOf(b)]++;laneMatrix[i][b-1]++;});const k=r.actual.map(b=>r.rank.indexOf(b)+1).join('-');patterns[k]=(patterns[k]||0)+1;}console.log('AXIS_TOP_BOAT_PROFILE '+JSON.stringify({period,scope,boat,races:g.length,positions,rankMatrix,laneMatrix,patterns:Object.entries(patterns).sort((a,b)=>b[1]-a[1]).slice(0,10)}));}

// Six leader-specific models: fit Dec21–25 only, freeze for Dec26–30.
const sixOrders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)sixOrders.push([a,b,c]);
for(let boat=1;boat<=6;boat++){const train=records.filter(r=>r.date<='20261225'&&r.rank[0]===boat),test=records.filter(r=>r.date>='20261226'&&r.rank[0]===boat);const rank=Array.from({length:3},()=>Array(6).fill(2)),lane=Array.from({length:3},()=>Array(6).fill(2)),joint={};for(const r of train){r.actual.forEach((b,i)=>{rank[i][r.rank.indexOf(b)]++;lane[i][b-1]++;});const k=r.actual.map(b=>r.rank.indexOf(b)+1).join('-');joint[k]=(joint[k]||0)+1;}for(const scope of ['all','unselected']){const g=test.filter(r=>scope==='all'||!r.selected);for(const method of ['main','rank','lane','blend','joint'])for(const n of [4,6,8,10,12,15,18]){if(method==='main'&&n>10)continue;let hits=0,paid=0;for(const r of g){const score=o=>{const rs=o.reduce((v,b,i)=>v+Math.log(rank[i][r.rank.indexOf(b)]),0),ls=o.reduce((v,b,i)=>v+Math.log(lane[i][b-1]),0);return method==='rank'?rs:method==='lane'?ls:method==='joint'?Math.log(1+(joint[o.map(b=>r.rank.indexOf(b)+1).join('-')]||0))+0.25*(rs+ls):rs+ls;};const picks=(method==='main'?r.main:sixOrders.slice().sort((a,b)=>score(b)-score(a)||String(a).localeCompare(String(b)))).slice(0,n);if(picks.some(o=>String(o)===String(r.actual))){hits++;paid+=Number(r.payout);}}console.log('AXIS_SIX_MODEL '+JSON.stringify({boat,scope,method,n,train:train.length,races:g.length,hits,paid,hitRate:g.length?100*hits/g.length:null,roi:g.length?paid/(n*g.length):null}));}}}

// Conditional leader profiles with shrinkage; rerank existing tickets and test limited replacement.
for(let boat=1;boat<=6;boat++){const train=records.filter(r=>r.date<='20261225'&&r.rank[0]===boat),test=records.filter(r=>r.date>='20261226'&&r.rank[0]===boat);const features=r=>{const p=b=>r.scores[r.rank.indexOf(b)];return [r.scores[0]-r.scores[1]>=5?'gapHigh':'gapLow',r.scores[0]>=60?'scoreHigh':'scoreLow',r.rank.slice(0,3).sort((a,b)=>a-b).join('-'),boat>1&&p(boat)-p(boat-1)>=5?'innerWeak':'innerOther',boat<6&&p(boat)-p(boat+1)>=5?'outerWeak':'outerOther'];};const counts=(g)=>{const a=Array.from({length:3},()=>Array(6).fill(0));for(const r of g)r.actual.forEach((b,i)=>a[i][b-1]++);return a;};const base=counts(train);for(const scope of ['all','unselected'])for(const method of ['rerank','swap1','swap2'])for(const n of [4,6,8,10]){const g=test.filter(r=>scope==='all'||!r.selected);let hits=0,paid=0;for(const r of g){const f=features(r),groups=f.map((v,i)=>train.filter(t=>features(t)[i]===v)),mat=groups.map(counts);const score=o=>o.reduce((s,b,i)=>{const prior=(base[i][b-1]+2)/(train.length+12);return s+Math.log(prior)+mat.reduce((v,m,j)=>v+Math.log((m[i][b-1]+20*prior)/(groups[j].length+20)/prior)/5,0);},0);const ranked=r.main.slice().sort((a,b)=>score(b)-score(a));let picks=ranked.slice(0,n);if(method!=='rerank'){const k=method==='swap1'?1:2;const outside=sixOrders.filter(o=>!picks.some(p=>String(p)===String(o))).sort((a,b)=>score(b)-score(a));picks=picks.slice(0,n-k).concat(outside.slice(0,k));}if(picks.some(o=>String(o)===String(r.actual))){hits++;paid+=Number(r.payout);}}console.log('AXIS_SIX_CONDITIONAL '+JSON.stringify({boat,scope,method,n,races:g.length,hits,paid,roi:g.length?paid/(n*g.length):null}));}}

// Ordered top-two boat profiles, with hierarchical smoothing to leader-only distribution.
for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)if(a!==b){const train=records.filter(r=>r.date<='20261225'&&r.rank[0]===a),pair=train.filter(r=>r.rank[1]===b),test=records.filter(r=>r.date>='20261226'&&r.rank[0]===a&&r.rank[1]===b);const key=(r,o)=>o.map(v=>r.rank.indexOf(v)+1).join('-');const freq=g=>{const m={};for(const r of g){const k=key(r,r.actual);m[k]=(m[k]||0)+1;}return m;};const base=freq(train),local=freq(pair);for(const scope of ['all','unselected']){const g=test.filter(r=>scope==='all'||!r.selected);for(const n of [4,6,8,10,12,15,18])for(const method of ['main','pair','hybrid']){if(method==='main'&&n>10)continue;let hits=0,paid=0;for(const r of g){const score=o=>{const k=key(r,o),p=((local[k]||0)+30*((base[k]||0)+1)/(train.length+120))/(pair.length+30);const i=r.main.findIndex(v=>String(v)===String(o));return Math.log(p)+(method==='hybrid'&&i>=0?1.5-0.05*i:0);};const picks=(method==='main'?r.main:sixOrders.slice().sort((x,y)=>score(y)-score(x)||String(x).localeCompare(String(y)))).slice(0,n);if(picks.some(o=>String(o)===String(r.actual))){hits++;paid+=Number(r.payout);}}console.log('AXIS_TOP_PAIR '+JSON.stringify({a,b,scope,n,method,train:pair.length,races:g.length,hits,paid,roi:g.length?paid/(n*g.length):null}));}}}
