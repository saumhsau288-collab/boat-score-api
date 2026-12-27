import fs from 'node:fs';import assert from 'node:assert/strict';import vm from 'node:vm';
const s=fs.readFileSync('worker.js','utf8'),a=s.indexOf('function axisSharedIchigekiDaily('),b=s.indexOf('\nfunction axisSharedG2MorningSelection(',a);
assert.ok(a>=0&&b>a);
function el(tag){return {tag,children:[],style:{},textContent:'',open:false,append(...items){this.children.push(...items)}}}
const render=vm.runInNewContext(s.slice(a,b)+'\naxisSharedIchigekiDaily',{document:{createElement:el},axisSharedMorningDeadline:v=>v,axisSharedMorningRaceFrame:()=>el('article'),axisSharedMorningRaceButton:()=>el('button'),axisCompactBatchTickets:()=> '10点',axisSharedMorningPayout:v=>v??'なし',axisSharedMorningVerdict:v=>v});
const date='20261229',base={date,version:'axis6_ichigeki_daily_shadow_v1',savedAt:'2026-12-28T23:30:00Z',report:{insufficient:0},totals:{settled:0,hit:0,payout:0,highPayoutHit:0,excluded:0,pending:0},rows:[]};
assert.equal(render({date},[],()=>{}),null);
assert.ok(render({date,ichigekiDaily:base},[],()=>{}).children.some(x=>x.textContent==='適合レースなし'));
const p={venue:1,race:1,attackBoat:4,deadlineAt:'2026-12-29T01:00:00Z',orders:[[4,2,3]],status:'settled',matched:true,actual:[4,2,3],payout:12000};
const tree=render({date,g2MorningView:{ichigekiDaily:{...base,rows:[p],totals:{settled:1,hit:1,payout:12000,highPayoutHit:1,excluded:0,pending:0,hitRate:100,roi:1200}}}},['桐生'],()=>{});
assert.ok(tree.children.some(x=>x.textContent.includes('万舟的中 1R')));assert.ok(tree.children.some(x=>x.tag==='article'));
assert.equal(s.split('${axisSharedIchigekiDaily.toString()}').length-1,2);
assert.ok(s.includes('d.mixedSelectionHealth],d.ichigekiDaily]'));
assert.ok(s.includes("g2MorningView.ichigekiDaily=saved?settleIchigekiSnapshot(saved,resultArchive)"));
assert.equal(s.split('await runIchigekiDaily(env,date,validSavedMorningRecord)').length-1,2);
console.log('AXIS6 daily worker UI: zero, settlement, both embeds, refresh key, scheduler and API connections PASS');
