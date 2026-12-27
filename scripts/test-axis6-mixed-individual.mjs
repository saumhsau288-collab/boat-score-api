import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
// Isolated route + panel fixture only; no live KV, results or forecasts are mutated.
const source=fs.readFileSync(process.argv[2]||'worker.js','utf8');
const date='20261228',venue=21,race=3,capturedAt='2026-12-27T23:30:00Z',deadlineAt='2026-12-28T02:00:00Z';
const orders=Array.from({length:5},(_,i)=>[1,i+2,i===4?2:i+3]).flatMap(o=>[o,[o[1],o[0],o[2]]]);
const row={venue,race,date,capturedAt,deadlineAt},selected={...row,orders,status:'settled',actual:orders[0],payout:3100,matched:true,switched:true};
const saved={version:'axis6_mixed_selection_shadow_v1',savedAt:'2026-12-28T00:00:00Z',groups:{main:[],rough:[selected],hole:[]}};
let snapshot=saved,legacyFail=false,allowed=true;
const ctx={Date,JSON,Object,console:{warn(){}},validSavedMorningRecord:()=>true,
 axisMixedResultView:async()=>allowed?snapshot:null,axisG2MorningRows:()=>{if(legacyFail)throw Error('old read failed');return []},
 axisPairBatchRead:()=>null,axisG2MorningDisplaySelection:async()=>({}),axisJointFavoriteResultView:async()=>null,axisPositionSelectionResultView:async()=>null};
const start=source.indexOf('async function axisIndividualBatchRead('),end=source.indexOf('function axisNewResearchAssignments(',start);
assert(start>=0&&end>start);
const read=vm.runInNewContext(source.slice(start,end)+'\naxisIndividualBatchRead',ctx);
const env={MORNING_KV:{get:async()=>null}},state={date,records:[row]},archive={date};
let out=await read(env,date,venue,race,state,archive);
assert.equal(out.mixedSelection.category,'rough');assert.deepEqual(out.mixedSelection.morning.orders,orders);assert.equal(out.mixedSelection.morning.matched,true);
legacyFail=true;out=await read(env,date,venue,race,state,archive);assert.equal(out.mixedSelection.morning.payout,3100);legacyFail=false;
assert.equal(await read(env,date,venue,race,{date,records:[{...row,capturedAt:'2026-12-27T23:35:00Z'}]},archive),null);
assert.equal(await read(env,date,venue,race+1,state,archive),null);
allowed=false;assert.equal(await read(env,date,venue,race,state,archive),null);allowed=true;
snapshot={...saved,groups:{main:[],hole:[],rough:[{...selected,status:'excluded',matched:null,exclusionReason:'返還'}]}};
out=await read(env,date,venue,race,state,archive);assert.equal(out.mixedSelection.morning.status,'excluded');assert.equal(out.mixedSelection.morning.matched,null);
const uiStart=source.indexOf(' const mixedList=Array.isArray(batch?.mixedSelections)'),uiEnd=source.indexOf(' const position=batch?.positionSelection;',uiStart);
assert(uiStart>=0&&uiEnd>uiStart);
const make=tag=>({tag,style:{},textContent:'',children:[],append(...v){this.children.push(...v)}});
const host=make('host'),data={date,venue,race},batch=out,copy=[];
const ui=vm.runInNewContext('(function(){'+source.slice(uiStart,uiEnd)+'\nreturn primaryMixed;})',{batch,data,host,document:{createElement:make},sameRace:b=>b.date===date&&b.venue===venue&&b.race===race,validList:v=>v.length===10,axisSharedMorningDeadline:v=>v,axisSharedMorningPayout:v=>v??'未確認',axisCopyControls:(_,v)=>copy.push(v)})();
assert.equal(host.children.length,1);assert.match(ui.children[0].children[0].textContent,/荒れ/);assert.match(ui.children[0].children[1].textContent,/集計対象外：返還/);assert.deepEqual(copy[0][0][1],orders);
assert(source.includes('const primary=primaryMixed||primaryPosition||'));
console.log('AXIS6_MIXED_INDIVIDUAL passed: exact batch orders, old-read fallback, identity rejection, preview gate, excluded settlement, primary render and copy');

snapshot={...saved,groups:{main:[selected],hole:[{...selected,orders:orders.map(o=>o.map(n=>7-n))}],rough:[]}};
out=await read(env,date,venue,race,state,archive);
assert.equal(out.mixedSelections.length,2);assert.equal(out.mixedSelections[0].category,'main');assert.equal(out.mixedSelections[1].category,'hole');
const multiHost=make('host'),multi=vm.runInNewContext('(function(){'+source.slice(uiStart,uiEnd)+'\nreturn primaryMixed;})',{batch:out,data,host:multiHost,document:{createElement:make},sameRace:()=>true,validList:v=>v.length===10,axisSharedMorningDeadline:v=>v,axisSharedMorningPayout:v=>v??'未確認',axisCopyControls:()=>{}})();
assert.equal(multiHost.children.length,1);assert.equal(multi.children.length,2);
ctx.axisNewResearchSettlement=()=>({status:'upcoming',actual:null,payout:null});
snapshot={...saved,groups:{main:[],hole:[],rough:[]},references:[{...row,ordersByCategory:{main:orders,hole:orders.map(o=>o.map(n=>7-n)),rough:orders}}]};
out=await read(env,date,venue,race,state,archive);
assert.equal(out.mixedSelections.length,2);assert.ok(out.mixedSelections.every(p=>p.reference===true&&p.morning.source==='individual_reference'));
console.log('AXIS6_MULTI_CATEGORY_INDIVIDUAL passed: both selected categories visible, unselected frozen references labeled');
