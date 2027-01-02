import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const s=fs.readFileSync('worker.js','utf8');
const a=s.indexOf('function axisCopyOrderText('),b=s.indexOf('\nfunction axisIndividualG2Reference(',a);
assert(a>=0&&b>a);
for(const f of ['axisMorningSortRead','axisMorningSortApply','axisMorningSortControl','axisMorningSortFolds','axisMorningUniqueAudit'])
 assert.equal(s.split('${'+f+'.toString()}').length-1,2);

class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.style={};this.dataset={};this.attrs={};this.events={};this.open=false;this._text='';}
 get textContent(){return this._text+this.children.map(e=>e.textContent).join('');}
 set textContent(v){this._text=String(v);this.replaceChildren();}
 get firstChild(){return this.children[0]||null;}
 get nextSibling(){const a=this.parentElement?.children||[];return a[a.indexOf(this)+1]||null;}
 get isConnected(){return true;}
 append(...items){for(const n of items)this.insertBefore(n,null);}
 insertBefore(n,anchor){if(n===anchor)return;const old=n.parentElement;if(old)old.children.splice(old.children.indexOf(n),1);const i=anchor===null?this.children.length:this.children.indexOf(anchor);assert(i>=0);this.children.splice(i,0,n);n.parentElement=this;}
 replaceChildren(...items){for(const c of this.children)c.parentElement=null;this.children=[];this.append(...items);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
 emit(k){for(const fn of this.events[k]||[])fn();}
 querySelectorAll(q){const arr=[];for(const child of this.children){if(q==='button'&&child.tagName==='BUTTON'||q==='details[data-axis-morning-fold]'&&child.tagName==='DETAILS'&&child.dataset.axisMorningFold)arr.push(child);arr.push(...child.querySelectorAll(q));}return arr;}
}
const storage=new Map();let clipboard='',blocked=false,writeBlocked=false;
const ctx=vm.createContext({document:{createElement:t=>new El(t)},localStorage:{getItem:k=>{if(blocked)throw Error('blocked');return storage.get(k)||null;},setItem:(k,v)=>{if(blocked||writeBlocked)throw Error('blocked');storage.set(k,v);}},navigator:{clipboard:{writeText:async v=>{clipboard=v;}}}});
vm.runInContext(s.slice(a,b),ctx);
const render=(data,prev=null)=>ctx.axisSharedG2MorningSelection(data,Array.from({length:24},(_,i)=>'場'+(i+1)),p=>{selected=[p.venue,p.race];},'/api/morning/snapshot',prev);
const getRanks=group=>group.children.filter(x=>x.tagName==='ARTICLE').map(x=>Number(x.children[0].textContent.split('位')[0]));
const allDetails=el=>el.children.flatMap(c=>[...(c.tagName==='DETAILS'?[c]:[]),...allDetails(c)]);
const groups=root=>allDetails(root).filter(x=>x.children.some(c=>c.tagName==='ARTICLE'));
const getButton=(el,label)=>el.querySelectorAll('button').find(x=>x.textContent===label);
const fold=(el,key)=>el.querySelectorAll('details[data-axis-morning-fold]').find(x=>x.dataset.axisMorningFold===key);
const date='20261230',orders=[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1],[1,2,4],[1,4,2],[4,1,2],[4,2,1]];
const row=(venue,race,deadlineAt,source='frozen')=>({venue,race,deadlineAt,source,orders:structuredClone(orders),status:'upcoming',matched:null,payout:0,score:.7,attackBoat:4});
const rows=()=>[row(1,1,'2026-12-30T18:00:00+09:00'),row(2,2,'2026-12-30T10:00:00+09:00'),row(3,3,'2026-12-30T10:00:00+09:00'),row(4,4,'invalid')];
const f=n=>rows().map(p=>({...p,orders:p.orders.slice(0,n)}));
const data={date,mixedSelection:{version:'axis6_mixed_selection_shadow_v1',policy:'axis6_fit_threshold_v4',savedAt:'2026-12-30T05:00:00+09:00',eligible:20,groups:{main:rows(),hole:rows(),rough:rows()},comparisonGroups:{hole:rows(),rough:rows()}},favorite46:{status:'saved',eligible:20,complete:true,savedAt:'2026-12-30T05:00:00+09:00',groups:{four:f(4),six:f(6)}},ichigekiDaily:{date,version:'axis6_ichigeki_daily_shadow_v1',savedAt:'2026-12-30T05:00:00+09:00',rows:rows(),report:{insufficient:0},totals:{settled:0,hit:0,excluded:0,pending:4,highPayoutHit:0}},batchBefore:{groups:{main:{rows:[{venue:1,race:1,orders:orders.slice().reverse(),savedAt:'2026-12-30T17:45:00+09:00'}]}}}};
data.mixedSelection.groups.main.push(row(5,5,'2026-12-30T16:00:00+09:00','additional'),row(6,6,'2026-12-30T09:00:00+09:00','additional'));
// Cross-method duplicate tickets and races are counted only once, with actual ticket count.
const a1={...row(1,1,'2026-12-30T10:00:00+09:00'),status:'settled',actual:[1,2,3],payout:1000,matched:true};
const a2={...a1,orders:a1.orders.slice(0,4)};
const a3={...a1,venue:2,race:2,actual:[5,6,1],payout:5000,matched:false};
const a4={...a1,venue:3,race:3,status:'excluded',matched:null};
const a5={...a1,venue:4,race:4,status:'pending',matched:null};
const v={mixedSelection:{version:'axis6_mixed_selection_shadow_v1',policy:'axis6_fit_threshold_v4',groups:{main:[a1,a3,a4,a5],hole:[a1],rough:[]}},favorite46:{status:'saved',groups:{four:[a2]}}};
const before=JSON.stringify(v),audit=ctx.axisMorningUniqueAudit(v,date);
assert.equal(audit.entries,6);assert.equal(audit.unique,4);assert.equal(audit.overlap,1);assert.equal(audit.settled,2);assert.equal(audit.hit,1);assert.equal(audit.paid,1000);assert.equal(audit.ticketEntries,34);assert.equal(audit.tickets,20);assert.equal(audit.excluded,1);assert.equal(audit.pending,1);assert.equal(JSON.stringify(v),before);
const inconsistent=structuredClone(v);inconsistent.favorite46.groups.four[0].payout=2000;
assert.equal(ctx.axisMorningUniqueAudit(inconsistent,date).conflict,1);assert.equal(ctx.axisMorningUniqueAudit(inconsistent,date).paid,0);
const pending46=structuredClone(v);pending46.favorite46.groups.four[0].status='pending';assert.equal(ctx.axisMorningUniqueAudit(pending46,date).settled,1);
const snapshot=JSON.stringify(data);let selected=null,root=render(data);
assert(root.textContent.includes('朝予想・重複除外集計'));assert(root.textContent.includes('実レース 6R'));assert.equal(groups(root).length,8);assert(groups(root).every(g=>String(getRanks(g))==='1,2,3,4'));
getButton(root,'締切順').onclick();
assert(groups(root).every(g=>String(getRanks(g))==='2,3,1,4'));assert.equal(JSON.stringify(data),snapshot);
assert.equal(storage.get('axis6_morning_display_order_v1'),'deadline');
const main=root.axisMorningGroups.get('main').group;
const card=main.children.find(c=>c.tagName==='ARTICLE');
await getButton(card,'本命 朝10点コピー').onclick();assert.equal(clipboard,'場2 2R 締切 10:00\n'+ctx.axisCopyOrderText(data.mixedSelection.groups.main[1].orders));
card.children[0].onclick();assert.deepEqual(selected,[2,2]);
const first=main.children.find(c=>c.tagName==='ARTICLE'&&c.children[0].axisMorningSortMeta.rank===0);
await getButton(first,'本命 直前10点コピー').onclick();assert.equal(clipboard,'場1 1R 締切 18:00\n'+ctx.axisCopyOrderText(data.batchBefore.groups.main.rows[0].orders));
const additional=root.axisMorningGroups.get('main').supplemental;additional.open=true;additional.emit('toggle');assert.deepEqual(getRanks(additional),[6,5]);
fold(root,'favorite46-four').open=false;fold(root,'ichigeki').open=false;root.axisMorningGroups.get('v4hole').group.open=false;
getButton(root,'上位順位順').onclick();assert.deepEqual(getRanks(main),[1,2,3,4]);assert.deepEqual(getRanks(additional),[5,6]);assert.equal(fold(root,'favorite46-four').open,false);
getButton(root,'締切順').onclick();
const next=structuredClone(data);Object.assign(next.favorite46.groups.six[0],{status:'settled',matched:true,actual:[1,2,3],payout:1000});
root=render(next,root);assert.equal(root.axisMorningGroups.get('main').group,main);assert.equal(root.axisMorningGroups.get('main').supplemental,additional);assert.equal(additional.open,true);
assert.equal(fold(root,'favorite46-four').open,false);assert.equal(fold(root,'ichigeki').open,false);assert.equal(root.axisMorningGroups.get('v4hole').group.open,false);assert.deepEqual(getRanks(main),[2,3,1,4]);
assert(fold(root,'favorite46-six').textContent.includes('1,000'));
const changed=structuredClone(next);Object.assign(changed.mixedSelection.groups.hole[0],{status:'settled',matched:false});root=render(changed,root);
assert.equal(root.axisMorningGroups.get('v4hole').group.open,false);assert.deepEqual(getRanks(root.axisMorningGroups.get('v4hole').group),[2,3,1,4]);
assert.equal(JSON.stringify(data),snapshot);
const p=data.mixedSelection.groups.main.slice(0,3).map(x=>({...x,g2Saved:true,main:x.orders,capturedAt:'2020-01-01T00:00:00Z',deadlineAt:x.venue===1?'2099-12-30T18:00:00+09:00':'2099-12-30T10:00:00+09:00',morning:{orders:x.orders}}));
root=render({date,earlyCollection:{complete:false,verified:3,expected:10},g2Categories:{main:p},g2PairMain:{rows:p}});
assert.deepEqual(allDetails(root).map(g=>g.children.filter(x=>x.axisMorningSortBlock).map(x=>x.children[0].axisMorningSortMeta.rank)).filter(x=>x.length),[[1,2,0],[1,2,0]]);
blocked=true;getButton(root,'上位順位順').onclick();root=render(data);assert(groups(root).every(g=>String(getRanks(g))==='1,2,3,4'));
// The January 1+ independent groups are rendered and sorted with their own saved ranks.
blocked=false;writeBlocked=true;storage.set('axis6_morning_display_order_v1','rank');
getButton(root,'締切順').onclick();
const independent=structuredClone(data);
const more=orders.concat([[5,1,2],[6,1,2]]);
independent.nextMorning={status:'saved',savedAt:'2026-12-30T05:00:00+09:00',trained:300,complete:true,groups:{
 agreement5:rows().map(p=>({...p,score:null,orders:more.slice(0,5)})),
 payout6:rows().map(p=>({...p,orders:more.slice(0,6)})),
 payout12:rows().map(p=>({...p,orders:more,ticketFit:.8}))
},totals:Object.fromEntries(['agreement5','payout6','payout12'].map(k=>[k,{hits:0,settled:0,excluded:0}]))};
independent.batchBefore.groups.main.deadlines={'1:1':'2026-12-30T09:00:00+09:00','2:2':'invalid'};
const independentSnapshot=JSON.stringify(independent);
root=render(independent,root);
assert.equal(groups(root).length,11);
for(const k of ['agreement5','payout6','payout12'])assert.deepEqual(getRanks(fold(root,'next-'+k)),[2,3,1,4]);
assert.deepEqual(getRanks(root.axisMorningGroups.get('main').group),[1,3,2,4]);
fold(root,'next-payout12').open=true;getButton(root,'上位順位順').onclick();
for(const k of ['agreement5','payout6','payout12'])assert.deepEqual(getRanks(fold(root,'next-'+k)),[1,2,3,4]);
assert.deepEqual(getRanks(root.axisMorningGroups.get('main').group),[1,2,3,4]);
root=render(independent,root);assert.equal(fold(root,'next-payout12').open,true);
assert.equal(JSON.stringify(independent),independentSnapshot);
writeBlocked=false;

// Exercise the actual preview auto-refresh function, not just the sort helper.
// A change restricted to the independent snapshot must repaint; an identical poll must not.
const ps=s.indexOf('let adminMorningPollBusy=false,adminMorningPollKey=null,adminMorningPollController=null;'),pe=s.indexOf('\nsetInterval(refreshAdminMorningToday',ps);
assert(ps>=0&&pe>ps);
const today=new Date(Date.now()+32400000).toISOString().slice(0,10).replaceAll('-','');
const links={dataset:{},querySelector:()=>null,replaceChildren(){renders++;}},section={hidden:false},status={textContent:''};
let renders=0,reply={date:today,g2MorningView:{mixedSelection:{groups:{}},nextMorning:{status:'not_saved'}}};
const poll=vm.createContext({document:{hidden:false,getElementById:k=>({morningRankingSection:section,morningLinks:links,morningRankingStatus:status}[k])},location:{hostname:'boat-score-2-preview.saumh-sau-288.workers.dev'},dateCode:()=>today,morningSavedController:null,morningDeadlineController:null,morningViewGeneration:1,AbortSignal,AbortController,console,fetch:async()=>({ok:true,json:async()=>structuredClone(reply)}),axisSharedG2MorningSelection:()=>({}),names:[]});
vm.runInContext(s.slice(ps,pe),poll);
await poll.refreshAdminMorningToday();assert.equal(renders,1);
await poll.refreshAdminMorningToday();assert.equal(renders,1);
reply.g2MorningView.nextMorning={status:'saved',groups:{payout6:[]}};
await poll.refreshAdminMorningToday();assert.equal(renders,2);
reply.g2MorningView.nextMorning.payoutRevisionAt='2027-01-02T01:00:00Z';
await poll.refreshAdminMorningToday();assert.equal(renders,3);
reply.g2MorningView.earlyCollection={verified:12};
await poll.refreshAdminMorningToday();assert.equal(renders,4);
reply.g2MorningView.roughIntegratedView={status:'saved',rows:[]};
await poll.refreshAdminMorningToday();assert.equal(renders,5);
delete reply.g2MorningView.mixedSelection;
await poll.refreshAdminMorningToday();assert.equal(renders,6);
poll.morningDeadlineController=new AbortController();reply.g2MorningView.earlyCollection={verified:13};await poll.refreshAdminMorningToday();assert.equal(renders,6);poll.morningDeadlineController=null;await poll.refreshAdminMorningToday();assert.equal(renders,7);
poll.morningSavedController=new AbortController();reply.g2MorningView.earlyCollection={verified:14};await poll.refreshAdminMorningToday();assert.equal(renders,7);poll.morningSavedController=null;await poll.refreshAdminMorningToday();assert.equal(renders,8);
console.log('AXIS6 independent 3 groups and admin refresh: changed deadline, invalid end last, original ranks, folds, write-only storage failure and independent revision repaint PASS');
console.log('AXIS6 morning sort PASS: 8 active groups, ties, invalid deadline, original rank/selection, morning + before clipboard callbacks, lazy cards, folds, refresh reuse/redraw, provisional rows, unchanged data, storage failure, unique race/ticket totals, conflicting outcomes, pending settlement');
