import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const s=fs.readFileSync('worker.js','utf8');
const start=s.indexOf('function axisMemberPage('),end=s.indexOf('function axisMemberEntryDetails(',start),member=s.slice(start,end);
assert.ok(member.includes('${axisSharedG2MorningSelection.toString()}'));
const branch=member.indexOf("if(date>='20261228'&&d.mixedSelection?.version==='axis6_mixed_selection_shadow_v1')");
assert.ok(branch>=0&&branch<member.indexOf("if(date>='20261218'){note.textContent=date>='20261228'"));
assert.ok(member.slice(branch,branch+450).includes("axisSharedG2MorningSelection(d,names,openMorningRace,'/api/member/morning',previousMorningRoot)"));
assert.ok(s.includes("if(g2MorningView&&(!compactMemberRead||env.AXIS_MEMBER_DATA_APPROVED==='1'||(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'))&&date>='20261228')try{g2MorningView.mixedSelection"));
const payout=s.indexOf('status.g2PayoutTrial=pairMain?'),freeze=s.indexOf('status.mixedSelection=await axisFreezeHybridOnMorningSaved'),before=s.indexOf('status.beforeArchive=await runScheduledBeforeArchive',freeze);
assert.ok(freeze<before,'hybrid freeze must precede slow before/result requests');
assert.ok(s.includes('const hybrid=await axisFreezeHybridOnMorningSaved(env,state);\n  await axisFreezePositionOnMorningSaved(env,state);'),'persisted morning must trigger hybrid before research');
assert.ok(s.includes('await axisFreezeHybridOnMorningSaved(env,state);\n      await axisFreezePositionOnMorningSaved(env,state);'),'unchanged complete morning must retry hybrid');
const a=s.indexOf('function axisSharedG2MorningSelection('),b=s.indexOf('\nfunction ',a+30),audit=s.slice(s.indexOf('function axisMorningUniqueAudit('),a);
function el(tag){return {tag,tagName:tag.toUpperCase(),children:[],style:{},dataset:{},attrs:{},textContent:'',open:false,listeners:new Map(),get parentElement(){return this.parent||null;},get firstChild(){return this.children[0]||null;},get nextSibling(){const a=this.parent?.children||[];return a[a.indexOf(this)+1]||null;},setAttribute(k,v){this.attrs[k]=v;},querySelectorAll(q){return this.children.flatMap(c=>[...(q==='button'&&c.tag==='button'||q==='details[data-axis-morning-fold]'&&c.tag==='details'&&c.dataset.axisMorningFold?[c]:[]),...c.querySelectorAll(q)]);},addEventListener(type,handler){const handlers=this.listeners.get(type)||[];handlers.push(handler);this.listeners.set(type,handlers);},dispatchEvent(event){for(const handler of this.listeners.get(event.type)||[])handler.call(this,event);},insertBefore(item,anchor){if(item.parent){const i=item.parent.children.indexOf(item);if(i>=0)item.parent.children.splice(i,1);}item.parent=this;const i=anchor===null?this.children.length:this.children.indexOf(anchor);assert.ok(i>=0);this.children.splice(i,0,item);},append(...items){for(const item of items)this.insertBefore(item,null);}};}
const context={document:{createElement:el},axisSharedIchigekiTrial:(date,names,onSelect,endpoint)=>{assert.equal(date,'20261228');assert.equal(endpoint,'/api/member/morning');const node=el('section');node.textContent='一撃予想';return node;},axisSharedMorningDeadline:v=>v,axisSharedMorningRaceFrame:()=>el('article'),axisSharedMorningRaceButton:()=>el('button'),axisCopyControls:(host,groups)=>{assert.ok(groups[0][0].includes('朝10点'));assert.ok(Array.isArray(groups[0][1]));const button=el('button');button.textContent='朝10点コピー';host.append(button);},axisCompactBatchTickets:()=> '10点',axisSharedMorningPayout:v=>v??'なし',axisSharedMorningVerdict:v=>v,axisSharedG2PayoutTrialSection:()=>{throw Error('retired morning DOM must not be constructed when active selection exists')}};
const sortHelpers=s.slice(s.indexOf('function axisMorningSortRead('),s.indexOf('function axisSharedMorningRaceButton('));
const render=vm.runInNewContext(sortHelpers+audit+s.slice(a,b)+'\naxisSharedG2MorningSelection',context);
const p=(race,source,matched)=>({venue:1,race,source,orders:[[1,2,3]],deadlineAt:'2026-12-28T01:00:00Z',status:'settled',matched,payout:1000});
const d={date:'20261228',mixedSelection:{version:'axis6_mixed_selection_shadow_v1',policy:'axis6_legacy_main_hole_new_rough_v1',savedAt:'2026-12-28T00:00:00Z',eligible:40,groups:{main:[p(1,'legacy_main',true),p(2,'additional',false)],hole:[p(3,'legacy_hole_new_orders',true)],rough:[p(4,'new_rough',false)]}}};
const selected=[];const tree=render(d,['桐生'],(race,button)=>selected.push({race,button}),'/api/member/morning');const flat=node=>[node,...node.children.flatMap(flat)];const all=flat(tree);
assert.ok(all.some(x=>x.textContent.includes('本命維持・穴荒れ融合')));
assert.ok(all.some(x=>x.textContent.includes('本命 1R ／ 1/1 的中')),'supplement must be excluded from primary stats');
assert.ok(all.some(x=>x.textContent.includes('追加候補（別集計） 1R')));
assert.ok(all.some(x=>x.textContent.includes('旧本命・固定10点')));
const copyCount=node=>flat(node).filter(x=>x.textContent==='朝10点コピー').length;
const supplement=all.find(x=>x.tag==='details'&&x.children[0]?.textContent.includes('追加候補（別集計） 1R'));
assert.ok(supplement,'supplement disclosure must exist');
assert.equal(supplement.open,false);
assert.equal(supplement.children.length,1,'closed supplement must not construct race cards');
assert.equal(copyCount(tree),3,'only primary races are rendered initially');
supplement.dispatchEvent({type:'toggle'});
assert.equal(supplement.children.length,1,'closed toggle must not render');
supplement.open=true;supplement.dispatchEvent({type:'toggle'});
assert.equal(supplement.children.length,2,'first opening creates exactly one supplemental card');
assert.equal(copyCount(supplement),1,'supplement copy control must be created on demand');
assert.equal(copyCount(tree),4);
const extraCard=supplement.children[1];
assert.ok(flat(extraCard).some(x=>x.textContent.includes('追加候補 ／ 締切')&&x.textContent.includes('予想10点：10点')&&x.textContent.includes('払戻：1000')));
const extraButton=flat(extraCard).find(x=>x.tag==='button'&&typeof x.onclick==='function');
assert.ok(extraButton,'supplement must remain selectable');extraButton.onclick();
assert.equal(selected.length,1);assert.equal(selected[0].race,d.mixedSelection.groups.main[1]);assert.equal(selected[0].button,extraButton);
supplement.open=false;supplement.dispatchEvent({type:'toggle'});
supplement.open=true;supplement.dispatchEvent({type:'toggle'});
assert.equal(supplement.children.length,2,'reopening must not duplicate race cards');
assert.equal(supplement.children[1],extraCard,'reopening reuses existing DOM');
assert.equal(copyCount(tree),4);
assert.ok(!all.some(x=>x.textContent.includes('その他の予想方式')),'retired sections are removed from current UI');
assert.ok(tree.children.some(x=>x.textContent==='一撃予想'),'ichigeki must remain visible beside the active selection');
// A refresh creates only changed categories, retaining controls and disclosure state.
const mainGroup=tree.axisMorningGroups.get('main').group,holeGroup=tree.axisMorningGroups.get('hole').group,roughGroup=tree.axisMorningGroups.get('rough').group;
mainGroup.open=false;
const next=structuredClone(d);next.mixedSelection.groups.hole[0].payout=2500;next.mixedSelection.groups.hole[0].actual=[1,2,3];
const newSelections=[];const updated=render(next,['桐生'],(race,button)=>newSelections.push({race,button}),'/api/member/morning',tree);
assert.equal(updated.axisMorningGroups.get('main').group,mainGroup,'unchanged main DOM reused');
assert.equal(updated.axisMorningGroups.get('rough').group,roughGroup,'unchanged rough DOM reused');
assert.notEqual(updated.axisMorningGroups.get('hole').group,holeGroup,'changed payout category recreated');
assert.equal(mainGroup.open,false);assert.equal(supplement.open,true);
assert.ok(flat(updated.axisMorningGroups.get('hole').group).some(x=>x.textContent.includes('公式着順：1-2-3')&&x.textContent.includes('払戻：2500')));
extraButton.onclick();assert.equal(newSelections.length,1,'reused button dispatches through newest handler');
assert.equal(newSelections[0].race.race,2);
const next2=structuredClone(next);next2.mixedSelection.groups.main[1].payout=3200;
const updated2=render(next2,['桐生'],()=>{},'/api/member/morning',updated);
const changedMain=updated2.axisMorningGroups.get('main');
assert.notEqual(changedMain.group,mainGroup);
assert.equal(changedMain.group.open,false);assert.equal(changedMain.supplemental.open,true);
assert.equal(changedMain.supplemental.children.length,2);
assert.ok(flat(changedMain.supplemental).some(x=>x.textContent.includes('払戻：3200')));
assert.equal(updated2.axisMorningGroups.get('hole').group,updated.axisMorningGroups.get('hole').group);
const switched=structuredClone(next2);switched.mixedSelection.policy='axis6_four_category_unified_v3';
const switchedTree=render(switched,['桐生'],()=>{},'/api/member/morning',updated2);
assert.notEqual(switchedTree.axisMorningGroups.get('hole').group,updated2.axisMorningGroups.get('hole').group,'policy change invalidates group reuse');
assert.ok(s.includes("d.ichigekiDaily,d.earlyCollection,d.batchBefore,d.recovery]"),'recovery update must invalidate mixed view key');
assert.ok(s.includes("links.dataset.savedDate===requestedDate?links.querySelector('[data-axis-morning-sort-root]'):null"),'admin refresh must pass prior root only for same date');
console.log('AXIS6_MORNING_GROUP_REUSE passed: unchanged DOM reused; changed result refreshed; disclosure and selection retained; policy boundary; recovery key');
console.log('AXIS6_HYBRID_MEMBER_ROUTE passed: approved compact route, embedded member rendering, separate supplement stats, first-open lazy rendering, stable reopen, and early scheduler order');

 // Clock-controlled Worker orchestration: actual write gates, exact persisted cohort, mocked independent storage/model boundaries.
const cut=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i);return s.slice(i,j)};
const date='20261228',early=Date.parse('2026-12-27T23:40:00Z'),late=Date.parse('2026-12-28T00:15:00Z');
const records=[1,2,3].flatMap(venue=>Array.from({length:12},(_,i)=>({date,venue,race:i+1,ready:true,officialVerified:true,statsVerified:true,collectionPhase:'morning_08',capturedAt:'2026-12-27T23:30:00Z',deadlineAt:'2026-12-28T02:00:00Z',rankedScores:[1,2,3,4,5,6].map(boat=>({boat,score:7-boat})),predictedOrder:[1,2,3,4,5,6]})));
const state={date,status:'completed',venues:[1,2,3],records},env={AXIS_DEPLOYMENT_MODE:'preview',MORNING_KV:{}};
const calls=[];let existing=null,mixedStatus='waiting_for_grade_verification';
const ops=vm.runInNewContext(cut('function axisG2MorningFreezeWindow(','// TRACE is a separate saved cohort')+cut('function axisMorningCaptureWindow(','function savedMorningHit(')+cut('async function axisFreezeHybridOnMorningSaved(','async function persistMorningState(')+'\n({run:axisFreezeHybridOnMorningSaved,allowed:axisLegacyFreezeWriteAllowed,window:axisG2MorningFreezeWindow})',{
 console:{log(){},warn(){}},
 ...vm.runInNewContext(s.slice(s.indexOf('function axisMorningPruneEnabled('),s.indexOf('function axisNextMorningApi('))+'\n({axisMorningPruneEnabled,axisMorningPruneViewEnabled,axisNextMorningEnabled})',{NEXT_MORNING_START:'20270101'}),
 readMixedSelection:async()=>existing,
 freezeAxisPairBatch:async(e,d,c,st)=>{assert.equal(st,state);assert.equal(c(),early);calls.push('pair');return {date:d}},
 freezeAxisG2PayoutTrial:async()=>{throw Error('legacy payout must not block new policy')},
 freezeMixedFromMorningState:async(k,st,d,v,c,g,loader,opts)=>{assert.ok(v(st.records[0],d));assert.equal(opts.independent,true);calls.push('mixed');if(mixedStatus==='saved_or_verified')existing={date:d};return {status:mixedStatus}}
});
assert.equal(ops.window('20261227',Date.parse('2026-12-26T23:40:00Z')),false);
assert.equal(ops.window('20261227',Date.parse('2026-12-27T00:00:00Z')),true);
assert.equal(ops.allowed(env,state,date,early),true);
assert.equal(ops.allowed({},state,date,early),false);
assert.equal(ops.allowed(env,state,date,late),false);
for(const incomplete of [{...state,status:'partial'},{...state,records:records.slice(1)},{...state,records:[...records,records[0]]},{...state,records:[{...records[0],collectionPhase:'outside_morning_window'},...records.slice(1)]},{...state,records:[{...records[0],capturedAt:'2026-12-27T23:50:00Z'},...records.slice(1)]}]){
 assert.equal(ops.allowed(env,incomplete,date,early),false);
 assert.equal((await ops.run(env,incomplete,()=>early)).status,'waiting_for_complete_collection');
}
assert.equal((await ops.run({...env,AXIS_PUBLIC_HOST_ONLY:'1'},state,()=>early)).status,'waiting_for_complete_collection');
assert.equal(calls.length,0);
assert.equal((await ops.run(env,state,()=>early)).status,'waiting_for_grade_verification');assert.deepEqual(calls,['pair','mixed']);
calls.length=0;mixedStatus='saved_or_verified';
assert.equal((await ops.run(env,state,()=>early)).status,'saved_or_verified');assert.deepEqual(calls,['pair','mixed']);
calls.length=0;
assert.equal((await ops.run(env,state,()=>early)).status,'saved_or_verified');assert.equal(calls.length,0);
console.log('AXIS6_HYBRID_EARLY_FREEZE passed: 08:40 complete cohort writes in dependency order, incomplete/future/duplicate/public rejected, retry and no overwrite, historical window unchanged');

assert.ok(ops.allowed(env,{...state,status:'partial',records:records.slice(1)},date,Date.parse('2026-12-28T00:10:00Z')));
assert.ok(!ops.allowed(env,{...state,status:'partial',records:[...records,records[0]]},date,Date.parse('2026-12-28T00:10:00Z')));
assert.ok(s.includes('setInterval(refreshMemberMorningToday,120000)'));
assert.ok(s.includes('setInterval(refreshAdminMorningToday,120000)'));
assert.ok(s.includes('if(memberMorningRenderedDate===date&&memberMorningRenderedKey===renderKey&&host.children.length)'));
console.log('AXIS6_AUTO_REFRESH_AND_PARTIAL passed: timer wiring, unchanged view guard and final verified partial cohort');
