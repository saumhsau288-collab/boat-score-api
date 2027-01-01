import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const source=fs.readFileSync('worker.js','utf8'),file='./.axis-inverse-test-'+process.pid+'.mjs',old='./.axis-inverse-baseline-'+process.pid+'.mjs';
const exports='\nexport {collectFrozenMorningRecent,buildAxisG2Morning,axisG2TenTrial,axisG2TenTrialValid,axisSharedG2MorningSelection,axisG2Projection,axisG2MorningRows,freezeAxisG2MorningSelection,axisG2ReadMorningSelection,axisG2MorningDisplaySelection,saveAxisG2BeforeSnapshot,axisG2FrozenBefore,axisG2InverseMass,axisG2InverseSelectionRows,axisSharedG2InverseSection,axisSharedG2Cards,axisSharedG2Data,buildAxisG2Trace,axisG2TraceEvidence,axisG2TraceTotals,axisG2TraceAddTotals,axisG2TraceComparison,axisMemberG2FrozenVenueDay,axisRenderSharedVenueRates,AXIS_G2_TRACE_COEF,AXIS_G2_INVERSE_MORNING,AXIS_G2_INVERSE_BEFORE};\n';
fs.writeFileSync(file,source+exports);
const m=await import(pathToFileURL(path.resolve(file)).href);fs.unlinkSync(file);
const day='20261212',capture='2026-12-11T23:30:00.000Z',deadline='2026-12-12T01:00:00.000Z',freeze=Date.parse('2026-12-12T00:05:00.000Z'),beforeAt='2026-12-12T00:50:00.000Z',save=Date.parse('2026-12-12T00:51:00.000Z');
const boats=[1,2,3,4,5,6],scores=boats.map(boat=>({boat,score:62-boat*6})),stats=boats.map(boat=>({boat,nationwide:{winRate:7.8-boat*.6,secondPlaceRate:40,thirdPlaceRate:60},local:{winRate:7.6-boat*.5},motor:{secondPlaceRate:29+boat*4},averageST:.12+boat*.01})),racers=boats.map(boat=>({boat,name:'試験選手'+boat}));
const row={date:day,venue:1,race:1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:capture,deadlineAt:deadline,rankedScores:scores,predictedOrder:boats,raceCard:{statsByBoat:stats,racers}};
const p=m.axisG2Projection(row,day,null);assert.ok(p?.inverseSelectionMetrics);row.morningG2=p;
const core=x=>{const {inverseSelectionMetrics,...rest}=x;return rest;};
const fixtureSource=source.replace("date>='20261212'&&!interactive&&!manual&&!weatherTrial&&!integratedTrial&&!motorOmitted&&!stOmittedBoats.length?axisG2InverseMass(boats,courses,exTimes,before,main,upset):null","false?axisG2InverseMass(boats,courses,exTimes,before,main,upset):null");
assert.notEqual(fixtureSource,source);
fs.writeFileSync(old,fixtureSource+exports);const base=await import(pathToFileURL(path.resolve(old)).href);fs.unlinkSync(old);
assert.deepEqual(core(p),base.axisG2Projection(row,day,null));
const check=x=>{assert.ok(x&&x.main>=0&&x.upset>=0&&x.main+x.upset<=1+1e-12);assert.ok(x.boatOne>=0&&x.boatOne<=1);};
check(p.inverseSelectionMetrics);
const manualBoats=scores.map(x=>{const a=stats.find(z=>z.boat===x.boat);return {...x,national:a.nationwide.winRate,local:a.local.winRate,motor:a.motor.secondPlaceRate,avg:a.averageST};});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,'probability mismatch');
function independently(a,beta,main,upset){
 const logits=a.map(x=>({boat:x.boat,z:beta.map(b=>b.reduce((s,v,i)=>s+v*x.v[i],0))}));
 const sums=[0,0,0];const M=new Set(main.map(x=>x.join('-'))),U=new Set(upset.map(x=>x.join('-')));
 for(const x of logits)for(const y of logits)for(const z of logits){if(new Set([x.boat,y.boat,z.boat]).size!==3)continue;const p=Math.exp(x.z[0])/logits.reduce((n,t)=>n+Math.exp(t.z[0]),0)*Math.exp(y.z[1])/logits.filter(t=>t.boat!==x.boat).reduce((n,t)=>n+Math.exp(t.z[1]),0)*Math.exp(z.z[2])/logits.filter(t=>t.boat!==x.boat&&t.boat!==y.boat).reduce((n,t)=>n+Math.exp(t.z[2]),0),k=[x.boat,y.boat,z.boat].join('-');sums[0]+=M.has(k)?p:0;sums[1]+=U.has(k)?p:0;sums[2]+=p;}
 near(sums[2],1);return sums;
}
const mean=k=>manualBoats.reduce((n,x)=>n+x[k],0)/6;
const av=manualBoats.map(x=>({boat:x.boat,v:[2,3,4,5,6].map(c=>+(x.boat===c)).concat([x.national-mean('national'),(x.score-mean('score'))/10,(mean('avg')-x.avg)/.03,(x.motor-mean('motor'))/10,x.local-x.national])}));
const q=independently(av,m.AXIS_G2_INVERSE_MORNING,p.main,p.upset);near(q[0],p.inverseSelectionMetrics.main);near(q[1],p.inverseSelectionMetrics.upset);
const bad=structuredClone(row);bad.raceCard.statsByBoat[0].motor.secondPlaceRate=0;
const missing=m.axisG2Projection(bad,day,null);assert.ok(missing?.motorPolicy);assert.equal(missing.inverseSelectionMetrics,undefined);
const data=new Map([['morning:'+day,JSON.stringify({date:day,records:[row]})]]),writes=[];
const kv={get:async k=>data.get(k)??null,put:async(k,v)=>{writes.push(k);data.set(k,v);}};
assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:kv},day,()=>freeze),'saved');
const k='g2-morning-selection:v1:'+day,snapshot=JSON.parse(data.get(k));assert.equal(writes.length,1);assert.equal(snapshot.inverseSelection.savedAt,snapshot.savedAt);
const rows=m.axisG2MorningRows([row],day,null,freeze).map(x=>({...x,g2Saved:true}));
assert.ok(m.axisG2ReadMorningSelection(snapshot,day,rows,freeze));
assert.ok(m.axisG2ReadMorningSelection(snapshot.inverseSelection,day,m.axisG2InverseSelectionRows(rows),freeze));
assert.equal(m.axisG2ReadMorningSelection(snapshot.inverseSelection,day,rows,freeze),null);
assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:kv},day,()=>freeze),'exists');assert.equal(writes.length,1);
// Check the active mobile render path with the actual shared functions and a small DOM mock.
const formerDocument=globalThis.document;
const clickCalls=[];
class Element {
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.attrs={};this.textContent='';this.onclick=null;this.parentElement=null;}
 get firstChild(){return this.children[0]||null;}
 get nextSibling(){const a=this.parentElement?.children||[];return a[a.indexOf(this)+1]||null;}
 setAttribute(k,v){this.attrs[k]=v;}
 querySelectorAll(q){return this.children.flatMap(c=>c instanceof Element?[...(q==='button'&&c.tagName==='BUTTON'||q==='details[data-axis-morning-fold]'&&c.tagName==='DETAILS'&&c.dataset.axisMorningFold?[c]:[]),...c.querySelectorAll(q)]:[]);}
 insertBefore(node,anchor){if(node instanceof Element){const p=node.parentElement;if(p){const j=p.children.indexOf(node);if(j>=0)p.children.splice(j,1);}node.parentElement=this;}const i=anchor===null?this.children.length:this.children.indexOf(anchor);assert.ok(i>=0);this.children.splice(i,0,node);}
 append(...nodes){for(const node of nodes)this.insertBefore(node,null);}
 appendChild(node){this.append(node);return node;}
}
globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#document-fragment')};
try{
 const fixed=m.axisG2ReadMorningSelection(snapshot.inverseSelection,day,m.axisG2InverseSelectionRows(rows),freeze);
 const p={...fixed.categories.main[0],status:'upcoming',g2Saved:true};
 const second={...p,venue:2,race:3,main:p.upset,upset:p.main},third={...p,venue:1,race:4,main:p.main.slice().reverse(),upset:p.upset.slice().reverse()};
 const rendered=m.axisSharedG2InverseSection({g2InverseSelection:{eligible:3,categories:{main:[p,second,third],upset:[],chaos:[]}}},['桐生','戸田'],x=>clickCalls.push(x));
 assert.ok(rendered);
 const all=node=>[node,...node.children.flatMap(x=>x instanceof Element?all(x):[])];
 const nodes=all(rendered);
 assert.ok(nodes.some(x=>x.textContent.includes('逆算選定')));
 assert.ok(nodes.some(x=>x.textContent.includes('逆算重み')));
 const button=nodes.find(x=>typeof x.onclick==='function'&&x.textContent.includes('桐生 1R'));assert.ok(button);button.onclick();assert.equal(clickCalls[0].race,1);
 // Exercise actual rendered race cards and click handlers, not just the copy helper.
 const formerNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator'),copied=[];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async value=>copied.push(value)}}});
 try{
  for(const [race,label] of [[p,'桐生 1R'],[second,'戸田 3R'],[third,'桐生 4R']]){
   const card=nodes.find(x=>x.tagName==='ARTICLE'&&x.children.some(c=>c.textContent.includes(label)));
   assert.ok(card,'missing '+label);
   const buttons=all(card).filter(x=>x.textContent==='本命コピー'||x.textContent==='穴コピー');
   assert.equal(buttons.length,2);
   const prior=copied.length;await buttons[0].onclick();await buttons[1].onclick();
   assert.deepEqual(copied.slice(prior),[race.main,race.upset].map(items=>label+' 締切 '+new Date(race.deadlineAt).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'})+'\n'+items.map(t=>t.join('-')).join('\n')),label+' must copy only its own separate lists');
  }
  const individual=new Element('div');m.axisSharedG2Cards(individual,{g2Comparison:p,g2BeforeReference:{...second,frozenBefore:true}});
  for(const [method,race] of [['g2Comparison',p],['g2BeforeReference',second]]){
   const card=all(individual).find(x=>x.dataset.axisG2Method===method);assert.ok(card);
   const buttons=all(card).filter(x=>x.textContent==='本命コピー'||x.textContent==='穴コピー');
   assert.equal(buttons.length,2);const prior=copied.length;await buttons[0].onclick();await buttons[1].onclick();
   assert.deepEqual(copied.slice(prior),[race.main.map(t=>t.join('-')).join('\n'),race.upset.map(t=>t.join('-')).join('\n')]);
  }
 }finally{if(formerNavigator)Object.defineProperty(globalThis,'navigator',formerNavigator);else delete globalThis.navigator;}
 assert.equal(m.axisSharedG2InverseSection({},[],()=>{}),null);
 const cards=new Element('div');m.axisSharedG2Cards(cards,{g2Comparison:{...p,inverseSelectionMetrics:p.inverseSelectionMetrics}});
 assert.ok(all(cards).some(x=>x.textContent.includes('逆算適合度')));
 assert.ok(source.includes('const inverse=axisSharedG2InverseSection(d,names,p=>'));
 assert.equal(source.split('${axisSharedG2InverseSection.toString()}').length,3);
}finally{globalThis.document=formerDocument;}
// TRACE uses only six verified rows captured during the original morning window.
const traceRow=structuredClone(row);traceRow.morningRecent={version:1,status:'verified',capturedAt:'2026-12-11T23:29:00.000Z',rows:boats.map(boat=>({boat,name:'試験選手'+boat,runs:50,counts:[boat*2,10,8,8,8,16-boat*2]}))};
const trace=m.buildAxisG2Trace(traceRow,day);assert.ok(trace?.traceTrial);assert.ok(trace.traceInverseMetrics);assert.deepEqual(m.axisG2Projection(traceRow,day,null),p);traceRow.morningG2Trace=trace;
const feature=m.axisG2TraceEvidence(traceRow,day);assert.ok(feature);const ta=av.map(x=>({...x,v:x.v.slice()}));
const adjusted=m.AXIS_G2_INVERSE_MORNING.map((b,j)=>[...b,m.AXIS_G2_TRACE_COEF.inverseMorning[j]]);
// Independent three-stage normalized weights with rank-specific TRACE offset.
const tl=ta.map(x=>({boat:x.boat,z:adjusted.map((b,j)=>b.slice(0,-1).reduce((s,v,i)=>s+v*x.v[i],0)+b.at(-1)*feature.features.get(x.boat)[j])}));
const tw=independently(tl.map(x=>({boat:x.boat,v:x.z})),[[1,0,0],[0,1,0],[0,0,1]],trace.main,trace.upset);
near(tw[0],trace.traceInverseMetrics.main);near(tw[1],trace.traceInverseMetrics.upset);
for(const bad of [x=>x.morningRecent.rows.pop(),x=>x.morningRecent.rows[0].name='別人',x=>x.morningRecent.capturedAt='2026-12-12T00:00:00.000Z',x=>x.morningRecent.rows[0].counts[0]++,x=>x.raceCard.statsByBoat[0].motor.secondPlaceRate=0]){
 const x=structuredClone(traceRow);bad(x);assert.equal(m.buildAxisG2Trace(x,day),null);
}
assert.equal(m.buildAxisG2Trace(row,day),null);
// Separate TRACE selection: same original freeze, different prediction and settlement.
const traceStore=new Map([['morning:'+day,JSON.stringify({date:day,records:[traceRow]})]]),traceWrites=[];
const traceFreezeKV={get:async k=>traceStore.get(k)??null,put:async(k,v)=>{traceWrites.push(k);traceStore.set(k,v);}};
assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:traceFreezeKV},day,()=>freeze),'saved');
const traceSelection=JSON.parse(traceStore.get(k));
assert.deepEqual(traceSelection.categories,snapshot.categories);assert.deepEqual(traceSelection.inverseSelection,snapshot.inverseSelection);
assert.equal(traceSelection.traceSelection.savedAt,snapshot.savedAt);assert.equal(traceSelection.traceSelection.eligible,1);
const traceChosen=traceSelection.traceSelection.categories.main[0];
assert.deepEqual(traceChosen.main,trace.main);assert.deepEqual(traceChosen.selectionMetrics,trace.traceInverseMetrics);assert.equal(traceChosen.traceCapturedAt,trace.traceCapturedAt);
assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:traceFreezeKV},day,()=>freeze),'exists');assert.equal(traceWrites.length,1);
// A full 65-race fixture verifies the 60-race cap and no overlap between three categories.
const large=Array.from({length:65},(_,i)=>({...traceRow,venue:1+Math.floor(i/12),race:1+i%12}));
const largeKV=new Map([['morning:'+day,JSON.stringify({date:day,records:large})]]);
assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:{get:async k=>largeKV.get(k)??null,put:async(k,v)=>largeKV.set(k,v)}},day,()=>freeze),'saved');
const largeTrace=JSON.parse(largeKV.get(k)).traceSelection;
assert.equal(largeTrace.eligible,65);
const selected=Object.values(largeTrace.categories).flat();assert.equal(selected.length,60);assert.equal(new Set(selected.map(x=>x.venue+':'+x.race)).size,60);assert.ok(Object.values(largeTrace.categories).every(x=>x.length===20));
globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#document-fragment')};
try{
 const node=m.axisSharedG2InverseSection({g2TraceSelection:{eligible:1,categories:{main:[{...traceChosen,g2Saved:true,status:'upcoming'}],upset:[],chaos:[]}}},['桐生'],x=>clickCalls.push(x),true);
 const all=n=>[n,...n.children.flatMap(x=>x instanceof Element?all(x):[])];
 assert.ok(all(node).some(x=>x.textContent.includes('G2＋TRACE 逆算選定')));
 assert.ok(all(node).some(x=>x.textContent.includes('払戻金')&&x.textContent.includes('本命')&&x.textContent.includes('穴')));
 all(node).find(x=>typeof x.onclick==='function'&&x.textContent.includes('桐生 1R')).onclick();assert.equal(clickCalls.at(-1).race,1);
}finally{globalThis.document=formerDocument;}
const realNow=Date.now;
try{
 Date.now=()=>save;
 const view=await m.axisG2MorningDisplaySelection(kv,day,rows,{},[]);assert.ok(view.g2InverseSelection);assert.equal(view.g2SelectionSavedAt,snapshot.savedAt);
 const before={date:day,venue:1,race:1,capturedAt:beforeAt,deadlineAt:deadline,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 const revised=m.axisG2Projection(row,day,before);assert.ok(revised?.inverseSelectionMetrics);check(revised.inverseSelectionMetrics);assert.deepEqual(core(revised),base.axisG2Projection(row,day,before));
 const exMean=before.exhibition.rows.reduce((n,x)=>n+x.exhibitionTime,0)/6;
 const bv=manualBoats.map(x=>({boat:x.boat,v:[2,3,4,5,6].map(c=>+(x.boat===c)).concat([x.national-mean('national'),(mean('avg')-x.avg)/.03,(exMean-before.exhibition.rows.find(y=>y.boat===x.boat).exhibitionTime)/.1,x.boat>=4?.8:0,x.boat>=4?.6:0])}));
 const a=independently(bv,m.AXIS_G2_INVERSE_BEFORE,revised.main,revised.upset);near(a[0],revised.inverseSelectionMetrics.main);near(a[1],revised.inverseSelectionMetrics.upset);
 assert.equal(m.axisG2Projection(row,day,{...before,weather:null})?.inverseSelectionMetrics,undefined);
 assert.equal(await m.saveAxisG2BeforeSnapshot(kv,day,row,before,()=>save),'saved');
 const key='g2-before-frozen:v1:'+day+':1:1',snap=JSON.parse(data.get(key));
 const frozen=m.axisG2FrozenBefore(snap,row,day,rows[0],save);assert.deepEqual(frozen.inverseSelectionMetrics,revised.inverseSelectionMetrics);
 assert.equal(await m.saveAxisG2BeforeSnapshot(kv,day,row,before,()=>save),'exists');
 assert.equal(writes.length,2);
 const traceRows=m.axisG2MorningRows([traceRow],day,null,freeze).map(x=>({...x,g2Saved:true}));
 const traceView=await m.axisG2MorningDisplaySelection(traceFreezeKV,day,traceRows,{},[]);
 assert.ok(traceView.g2TraceSelection);assert.deepEqual(traceView.g2TraceSelection.categories.main[0].main,trace.main);
 assert.equal((await m.axisG2MorningDisplaySelection(traceFreezeKV,day,rows,{},[])).g2TraceSelection,undefined);
 const corrupted=structuredClone(traceSelection);corrupted.traceSelection.categories.main[0].traceCapturedAt=capture;traceStore.set(k,JSON.stringify(corrupted));
 const rejected=await m.axisG2MorningDisplaySelection(traceFreezeKV,day,traceRows,{},[]);assert.equal(rejected.g2TraceSelection,undefined);assert.ok(rejected.g2InverseSelection);
 const traceData=new Map(),traceKV={get:async k=>traceData.get(k)??null,put:async(k,v)=>traceData.set(k,v)};
 assert.equal(await m.saveAxisG2BeforeSnapshot(traceKV,day,traceRow,before,()=>save),'saved');
 const traceSnap=JSON.parse(traceData.get(key));assert.ok(traceSnap.tracePrediction?.traceTrial);assert.deepEqual(traceSnap.prediction,snap.prediction);
 const shared=m.axisSharedG2Data({date:day,records:[traceRow]},day,1,1,null,{date:day,records:{'1:1':before}},null,traceSnap);
 assert.ok(shared.g2Trace?.traceTrial);assert.ok(shared.g2BeforeTrace?.frozenBefore);assert.ok(shared.g2BeforeTrace?.traceInverseMetrics);assert.deepEqual(shared.g2Comparison.order,p.order);assert.deepEqual(shared.g2BeforeReference.order,revised.order);
 assert.equal(m.axisSharedG2Data({date:day,records:[row]},day,1,1,null,{date:day,records:{'1:1':before}},null,traceSnap).g2Trace,null);
 const untrusted=structuredClone(traceSnap);untrusted.tracePrediction.traceCapturedAt=beforeAt;assert.equal(m.axisSharedG2Data({date:day,records:[traceRow]},day,1,1,null,{date:day,records:{'1:1':before}},null,untrusted).g2BeforeTrace,null);
 // Settled identical-cohort comparison: real saved rows and real result overlay, no fabricated hits.
 Date.now=()=>Date.parse(deadline)+60000;
 const result={date:day,venue:1,race:1,verified:true,refundStatus:'none',finishOrder:boats.slice(),payouts:[{combination:'1-2-3',yen:1500}]};
 const archive={date:day,records:{'1:1':result}};
 const settled=m.axisG2MorningRows([traceRow],day,archive)[0];
 assert.ok(settled.hit&&settled.traceComparison.hit);
 const paired=m.axisG2FrozenBefore(traceSnap,traceRow,day,settled);
 const totals=m.axisG2TraceComparison(traceSnap,traceRow,day,settled,paired);
 assert.equal(totals.eligible,1);assert.equal(totals.matched,1);assert.equal(totals.payoutMatched,1);assert.equal(totals.transitionMatched,1);
 assert.equal(Object.values(totals.transition).flatMap(Object.values).reduce((a,b)=>a+b,0),1);
 const verify=(z,p)=>{const actual=boats.slice(0,3);assert.equal(z.exact,Number(p.order.join('-')===actual.join('-')));for(const [j,k] of [[0,'first'],[1,'second'],[2,'third']])assert.equal(z[k],Number(p.order[j]===actual[j]));for(const [name,k] of [['main','mainHits'],['upset','upsetHits']])assert.equal(z[k],Number(p[name].some(x=>x.join('-')===actual.join('-'))));assert.equal(z.eitherHits,z.mainHits+z.upsetHits);assert.equal(z.mainReturn,1500*z.mainHits);assert.equal(z.upsetReturn,1500*z.upsetHits);};
 for(const [k,p] of [['morning',traceRow.morningG2],['before',traceSnap.prediction],['morningTrace',traceRow.morningG2Trace],['beforeTrace',traceSnap.tracePrediction]])verify(totals[k],p);
 const none=m.axisG2TraceComparison(traceSnap,row,day,m.axisG2MorningRows([row],day,archive)[0],paired);
 assert.equal(none.matched,0);assert.equal(none.missingMorningTrace,1);
 assert.equal(m.axisG2TraceComparison(null,traceRow,day,settled,null).missingBefore,1);
 const invalid=m.axisG2TraceComparison(untrusted,traceRow,day,settled,paired);assert.equal(invalid.matched,0);assert.equal(invalid.missingBeforeTrace,1);
 const extra=m.axisG2TraceTotals();m.axisG2TraceAddTotals(extra,totals);m.axisG2TraceAddTotals(extra,invalid);assert.equal(extra.eligible,2);assert.equal(extra.matched,1);assert.equal(extra.missingBeforeTrace,1);
 const second={...row,race:2},third={...traceRow,race:3};
 const result3={...result,race:3,refundStatus:'yes'};
 const settledArchive={date:day,records:{'1:1':result,'1:2':{...result,race:2},'1:3':result3}};
 const store=new Map([[key,JSON.stringify(traceSnap)]]);
 const env={AXIS_MEMBER_DATA_APPROVED:'1',MORNING_KV:{get:async(keys,type)=>{assert.ok(Array.isArray(keys)&&type==='text');return new Map(keys.map(k=>[k,store.get(k)??null]));},put:async()=>{throw Error('read-only aggregate wrote KV');}}};
 const aggregated=await m.axisMemberG2FrozenVenueDay(day,env,async()=>({morning:{records:[traceRow,second,third]},archive:settledArchive}));
 assert.equal(aggregated.trace.nation.eligible,2);assert.equal(aggregated.trace.nation.matched,1);assert.equal(aggregated.trace.nation.missingMorningTrace,1);
 assert.deepEqual(aggregated.trace.nation,aggregated.trace.venues['1']);
 assert.equal(aggregated.nation.eligible,2);assert.equal(aggregated.nation.matched,1);
 globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#document-fragment')};
 try{
  const host=new Element('div');host.replaceChildren=function(){this.children=[];};
  m.axisRenderSharedVenueRates(host,{status:'ok',g2TraceRates:{selectedDay:aggregated.trace,nation:extra,venues:{1:extra}}},'1');
  const all=n=>[n,...n.children.flatMap(x=>x instanceof Element?all(x):[])];
  assert.ok(all(host).some(x=>x.textContent.includes('TRACE 4方式')));
  assert.ok(all(host).some(x=>x.textContent==='G2改＋TRACE'));
  assert.ok(all(host).some(x=>x.textContent.includes('照合 1／1R')));
  assert.ok(all(host).some(x=>x.textContent.includes('全国20R固定区分とは別')));
 }finally{globalThis.document=formerDocument;}
}finally{Date.now=realNow;}
console.log('AXIS_INVERSE_INTEGRATION passed: independent mass calculation, unchanged baseline, omission, 09:00 freeze/read/display, deadline snapshot, no duplicate writes; mock KV only');

 // Separate three-way selection: real runtime, synthetic inputs and mock KV only.
 {
 const oldNow=Date.now;Date.now=()=>save;try{
 const sample=structuredClone(row),built=m.buildAxisG2Morning(sample,day),t=built.tenTrial;
 assert.ok(t);assert.deepEqual(built.main,p.main);assert.deepEqual(built.upset,p.upset);
 assert.equal(new Set([...built.main,...built.upset,...t.chaos].map(x=>x.join('-'))).size,30);
 assert.ok(m.axisG2TenTrialValid(t,built,'morning',capture));near(t.mass[0],q[0]);near(t.mass[1],q[1]);
 assert.equal(m.axisG2TenTrialValid({...t,chaos:built.main},built,'morning',capture),false);
 assert.equal(m.axisG2TenTrialValid({...t,capturedAt:deadline},built,'morning',capture),false);
 assert.equal(m.axisG2TenTrial(sample,'20261211',null,built),null);
 assert.equal(m.axisG2TenTrial(sample,day,null,{...built,motorPolicy:'omitted'}),null);
 sample.morningG2=built;
 const morning=m.axisG2MorningRows([sample],day,null,freeze)[0];assert.deepEqual(morning.tenTrial,t);
 const duplicate=m.axisG2MorningRows([sample,sample],day,null,freeze);assert.equal(duplicate.length,0);
 const store=new Map([['morning:'+day,JSON.stringify({date:day,records:[sample]})]]),mock={get:async k=>store.get(k)??null,put:async(k,v)=>store.set(k,v)};
 const view=await m.axisG2MorningDisplaySelection(mock,day,[morning],{},[]);assert.equal(view.g2TenTrialRows.length,1);
 const info={date:day,venue:1,race:1,capturedAt:beforeAt,deadlineAt:deadline,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 assert.equal(await m.saveAxisG2BeforeSnapshot(mock,day,sample,info,()=>save),'saved');
 const snapshot=JSON.parse(store.get('g2-before-frozen:v1:'+day+':1:1')),revised=m.axisG2FrozenBefore(snapshot,sample,day,morning,save);assert.ok(revised.tenTrial);assert.equal(revised.tenTrial.phase,'before');
 assert.equal(m.axisG2TenTrial(sample,day,{...info,capturedAt:deadline},snapshot.prediction),null);
 globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#document-fragment')};
 try{
 const all=node=>[node,...node.children.flatMap(x=>x instanceof Element?all(x):[])];
 const cards=new Element('div');m.axisSharedG2Cards(cards,{g2Comparison:morning,g2BeforeReference:revised});assert.ok(all(cards).some(x=>x.textContent.includes('荒れ専用 10点')));
 const rendered=m.axisSharedG2MorningSelection(view,['桐生'],()=>{});assert.ok(all(rendered).some(x=>x.textContent.includes('3方式・各10点')));
 }finally{globalThis.document=formerDocument;}
 const withTrace=structuredClone(sample);withTrace.morningRecent=structuredClone(traceRow.morningRecent);
 const traced=m.buildAxisG2Trace(withTrace,day);assert.ok(traced?.tenTrial);assert.equal(traced.tenTrial.version,'g2_ten_trace_sensitivity_v1');assert.equal(traced.tenTrial.traceCapturedAt,withTrace.morningRecent.capturedAt);
 assert.equal(new Set([...traced.main,...traced.upset,...traced.tenTrial.chaos].map(a=>a.join('-'))).size,30);
 assert.ok(m.axisG2TenTrialValid(traced.tenTrial,traced,'morning',capture));near(traced.tenTrial.mass[0],traced.traceInverseMetrics.main);near(traced.tenTrial.mass[1],traced.traceInverseMetrics.upset);
 assert.equal(m.axisG2TenTrialValid({...traced.tenTrial,traceCapturedAt:deadline},traced,'morning',capture),false);
 assert.equal(m.axisG2TenTrialValid(traced.tenTrial,built,'morning',capture),false);
 assert.equal(m.axisG2TenTrial(sample,day,null,traced),null);
 assert.deepEqual(m.buildAxisG2Morning(withTrace,day),built);
 withTrace.morningG2Trace=traced;
 const traceMorning=m.axisG2MorningRows([withTrace],day,null,freeze)[0];assert.deepEqual(traceMorning.traceComparison.tenTrial,traced.tenTrial);
 const traceStore2=new Map(),traceMock={get:async k=>traceStore2.get(k)??null,put:async(k,v)=>traceStore2.set(k,v)};
 const traceView2=await m.axisG2MorningDisplaySelection(traceMock,day,[traceMorning],{},[]);assert.equal(traceView2.g2TenTraceTrialRows.length,1);
 assert.equal(await m.saveAxisG2BeforeSnapshot(traceMock,day,withTrace,info,()=>save),'saved');
 const frozenTrace=JSON.parse(traceStore2.get('g2-before-frozen:v1:'+day+':1:1'));assert.ok(frozenTrace.tracePrediction.tenTrial);
 const traceRevised=m.axisSharedG2Data({date:day,records:[withTrace]},day,1,1,null,{date:day,records:{'1:1':info}},null,frozenTrace).g2BeforeTrace;
 assert.ok(traceRevised?.tenTrial);assert.equal(traceRevised.tenTrial.phase,'before');near(traceRevised.tenTrial.mass[0],traceRevised.traceInverseMetrics.main);near(traceRevised.tenTrial.mass[1],traceRevised.traceInverseMetrics.upset);
 globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#document-fragment')};
 try{const all=node=>[node,...node.children.flatMap(x=>x instanceof Element?all(x):[])];const rendered=m.axisSharedG2MorningSelection(traceView2,['桐生'],()=>{});assert.ok(all(rendered).some(x=>x.textContent.includes('TRACE＋3方式')));const cards=new Element('div');m.axisSharedG2Cards(cards,{g2Trace:traceMorning.traceComparison,g2BeforeTrace:traceRevised});assert.ok(all(cards).some(x=>x.textContent.includes('TRACE感度試験')));}finally{globalThis.document=formerDocument;}
 console.log('AXIS_TEN_TRACE_OFFLINE_OK distinct TRACE sensitivity, mass parity, provenance, persistence, DOM and baseline invariance');
 console.log('AXIS_TEN_OFFLINE_OK mock morning and before persistence, baseline unchanged, no duplicates, invalid input rejection and DOM');
 }finally{Date.now=oldNow;}
 }

 // Unconfigured TRACE source must not delay or block the normal morning projection.
 {
 const priorNow=Date.now,priorFetch=globalThis.fetch;let requests=0;
 try{
 Date.now=()=>Date.parse(capture);globalThis.fetch=async()=>{requests++;throw Error('unexpected upstream request');};
 for(const env of [{},{TRACE_SOURCE_AUTHORIZED:'0'}]){
  const evidence=await m.collectFrozenMorningRecent(day,1,1,{racers},env);
  assert.equal(evidence.status,'source_not_authorized');assert.equal(evidence.reason,'permission_not_configured');assert.equal(requests,0);
  const sample={...row,morningRecent:evidence};
  const normal=m.buildAxisG2Morning(sample,day);assert.ok(normal.tenTrial);assert.deepEqual(normal.main,p.main);assert.deepEqual(normal.upset,p.upset);assert.equal(m.buildAxisG2Trace(sample,day),null);
 }
 Date.now=()=>freeze;
 assert.equal((await m.collectFrozenMorningRecent(day,1,1,{racers},{TRACE_SOURCE_AUTHORIZED:'1'})).status,'outside_window_or_unverified');assert.equal(requests,0);
 console.log('AXIS_TRACE_SOURCE_GATE_OK no request without permission, normal G2 preserved, outside-window request rejected');
 }finally{Date.now=priorNow;globalThis.fetch=priorFetch;}
 }


 // Dec 14 unified selection: full freeze, delayed arrivals, immutable G2/G2改, result overlay.
 {
 const date='20261214',capturedAt='2026-12-13T23:30:00.000Z',deadlineAt='2026-12-14T01:00:00.000Z',at=Date.parse('2026-12-14T00:05:00.000Z'),beforeCapturedAt='2026-12-14T00:50:00.000Z',beforeSaved=Date.parse('2026-12-14T00:51:00.000Z');
 const previousNow=Date.now;Date.now=()=>at;
 try{
 const make=i=>{const x={...structuredClone(row),date,venue:1+Math.floor(i/12),race:1+i%12,capturedAt,deadlineAt};x.morningG2=m.buildAxisG2Morning(x,date);return x;};
 const records=Array.from({length:65},(_,i)=>make(i)),key='g2-morning-selection:v1:'+date,db=new Map([['morning:'+date,JSON.stringify({date,records})]]),writes=[];
 const mock={get:async k=>db.get(k)??null,put:async(k,v)=>{writes.push(k);db.set(k,v);}};
 assert.ok(records.every(x=>x.morningG2?.tenTrial?.unifiedOrders));
 assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:mock},date,()=>at),'saved');
 const saved=db.get(key),snapshot=JSON.parse(saved),u=snapshot.unifiedSelection;
 assert.equal(u.eligible,65);assert.equal(u.eligibleIds.length,65);
 for(const a of ['baseline','unified']){assert.ok(Object.values(u[a]).every(x=>x.length===20));assert.equal(new Set(Object.values(u[a]).flat().map(x=>x.venue+':'+x.race)).size,60);}
 assert.equal(await m.freezeAxisG2MorningSelection({MORNING_KV:mock},date,()=>at),'exists');assert.deepEqual(writes,[key]);
 const read=async rr=>m.axisG2MorningDisplaySelection(mock,date,m.axisG2MorningRows(rr,date,null,Date.now()),{},[]);
 assert.equal((await read(records)).g2UnifiedSelection.eligible,65);
 const delayed=[...records,make(65)];
 assert.equal((await read(delayed)).g2UnifiedSelection.eligible,65);
 assert.equal((await read(delayed)).g2UnifiedCoverage.morningSaved,66);
 assert.equal(db.get(key),saved);
 assert.equal((await read(records.slice(1))).g2UnifiedCoverage.status,'invalid');
 const old=structuredClone(snapshot);delete old.unifiedSelection.eligibleIds;db.set(key,JSON.stringify(old));
 assert.equal((await read(delayed)).g2UnifiedSelection.verification,'selected_rows_only');
 db.set(key,saved);
 const r=records[0],before={date,venue:r.venue,race:r.race,capturedAt:beforeCapturedAt,deadlineAt,weather:{verified:true,windSpeed:4,waveHeight:3},start:{verified:true,rows:boats.map(boat=>({boat,course:boat,startTiming:.1+boat*.01}))},exhibition:{verified:true,rows:boats.map(boat=>({boat,name:'試験選手'+boat,exhibitionTime:6.6+boat*.03}))}};
 Date.now=()=>beforeSaved;
 assert.equal(await m.saveAxisG2BeforeSnapshot(mock,date,r,before,()=>beforeSaved),'saved');
 const bkey='g2-before-frozen:v1:'+date+':1:1',raw=db.get(bkey),b=JSON.parse(raw);
 assert.ok(b.prediction.tenTrial.unifiedOrders);
 assert.equal(await m.saveAxisG2BeforeSnapshot(mock,date,r,before,()=>beforeSaved),'exists');assert.equal(db.get(bkey),raw);
 Date.now=()=>Date.parse('2026-12-14T12:00:00.000Z');
 const result={date,venue:1,race:1,verified:true,refundStatus:'none',finishOrder:boats,payouts:[{combination:'1-2-3',yen:3500}]},archive={date,records:{'1:1':result}};
 const morning=m.axisG2MorningRows(delayed,date,archive,Date.now()),view=await m.axisG2MorningDisplaySelection(mock,date,morning,{},[]);
 assert.equal(view.g2UnifiedSelection.eligible,65);
 const settled=Object.values(view.g2UnifiedSelection.unified).flat().find(x=>x.venue===1&&x.race===1);assert.equal(settled.actual,'1-2-3');assert.equal(settled.payout,3500);
 assert.ok(m.axisG2FrozenBefore(b,r,date,morning[0],Date.now()).tenTrial.unifiedOrders);
 assert.deepEqual(writes,[key,bkey]);
 console.log('AXIS_UNIFIED_SAVE_REGRESSION passed: 65-race frozen pool, delayed arrivals, no overwrite, before and after-result readback; mock KV only');
 }finally{Date.now=previousNow;}
 }
