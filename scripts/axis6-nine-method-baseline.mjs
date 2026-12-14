// Baseline nine-method common-cohort audit, only approved aggregate data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export const METHODS=['g2Comparison','g2BeforeReference','g2WeatherTrial','g2IntegratedTrial','g2Trace','g2BeforeTrace','morning','plus','g2IntegratedTrace'];
const validInt=x=>Number.isSafeInteger(x)&&x>=0;
function validate(groups){
 assert.ok(groups&&typeof groups==='object'&&!Array.isArray(groups),'cohort absent');
 for(const [mask,q] of Object.entries(groups)){
  const m=Number(mask);assert.ok(Number.isInteger(m)&&m>=1&&m<=511&&String(m)===mask&&validInt(q.n));
  const keys=METHODS.filter((_,i)=>m&(1<<i));
  assert.deepEqual(Object.keys(q.hits).sort(),keys.slice().sort());
  for(const k of keys){const h=q.hits[k];assert.ok(['main','upset','either'].every(x=>validInt(h[x])&&h[x]<=q.n));assert.equal(h.either,h.main+h.upset);}
 }
}
export function compare(groups){
 validate(groups);
 const subset=mask=>{
  const keys=METHODS.filter((_,i)=>mask&(1<<i));
  const out={mask,n:0,methods:Object.fromEntries(keys.map(k=>[k,{main:0,upset:0,either:0}]))};
  for(const [m,q] of Object.entries(groups)){
   if((Number(m)&mask)!==mask)continue;out.n+=q.n;
   for(const k of keys)for(const f of ['main','upset','either'])out.methods[k][f]+=q.hits[k][f];
  }
  return out;
 };
 const common=subset(511),coverage=METHODS.map((key,i)=>({key,...subset(1<<i)})),pairs=[];
 for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)pairs.push(subset((1<<i)|(1<<j)));
 const total=Object.values(groups).reduce((s,q)=>s+q.n,0);
 assert.ok(common.n<=total&&coverage.every(q=>q.n<=total));
 return {total,common,coverage,pairs,allMainCountsComparable:true,upsetCountsComparableOnlyWithinEqualBudget:true};
}
function selfTest(){
 const h={main:1,upset:0,either:1};
 const groups={'511':{n:1,hits:Object.fromEntries(METHODS.map(k=>[k,h]))},'3':{n:2,hits:{g2Comparison:{main:0,upset:1,either:1},g2BeforeReference:{main:1,upset:0,either:1}}}};
 const q=compare(groups);assert.equal(q.total,3);assert.equal(q.common.n,1);assert.equal(q.coverage[0].n,3);assert.equal(q.coverage[8].n,1);assert.equal(q.pairs.length,36);
 assert.equal(q.pairs[0].n,3);assert.equal(q.pairs[0].methods.g2Comparison.main,1);
 assert.throws(()=>compare({'1':{n:1,hits:{g2Comparison:{main:1,upset:1,either:1}}}}));
 console.log('AXIS_NINE_BASELINE_FIXTURE passed');
}
async function run(out){
 const {CF_ACCESS_CLIENT_ID:id,CF_ACCESS_CLIENT_SECRET:secret}=process.env;
 assert.ok(id&&secret,'Approved preview service credentials unavailable');
 const date='20261214',url='https://boat-score-2-preview.saumh-sau-288.workers.dev/api/member/venue-rates?date='+date;
 const r=await fetch(url,{method:'GET',headers:{'CF-Access-Client-Id':id,'CF-Access-Client-Secret':secret,'Cache-Control':'no-cache'},redirect:'manual',signal:AbortSignal.timeout(90000)});
 console.log('AXIS_NINE_BASELINE_HTTP '+r.status);
 if(!r.ok)throw Error('Approved aggregate HTTP '+r.status);
 const d=await r.json();assert.equal(d.date,date);assert.equal(d.status,'ok');
 assert.ok(d.g2VenueCohorts&&d.g2VenueCohorts.days>0,'No comparable saved cohorts returned');
 const nation=compare(d.g2VenueCohorts.nation),venues={};
 for(const [v,g] of Object.entries(d.g2VenueCohorts.venues||{})){assert.ok(/^(?:[1-9]|1[0-9]|2[0-4])$/.test(v));venues[v]=compare(g);}
 assert.equal(Object.values(venues).reduce((s,x)=>s+x.total,0),nation.total);
 assert.equal(Object.values(venues).reduce((s,x)=>s+x.common.n,0),nation.common.n);
 const result={date,window:'previous 3 calendar days (12/11–13), as returned by approved aggregate',days:d.g2VenueCohorts.days,nation,venues,promotionAllowed:false,limits:'Saved comparison only. G/G+ use 10+4, G2 family 10+10; compare main10 across all, either only within equal sizes. No per-race orders, individual position accuracy or payout in this aggregate. Missing methods are not misses. No retrospective fit or independent evaluation yet.'};
 fs.writeFileSync(out,JSON.stringify(result,null,2),{flag:'wx'});
 console.log('AXIS_NINE_BASELINE '+JSON.stringify({date,days:result.days,nation,limits:result.limits}));
 for(const [venue,q] of Object.entries(venues))console.log('AXIS_NINE_VENUE '+JSON.stringify({venue,total:q.total,common:q.common,coverage:q.coverage.map(x=>({key:x.key,n:x.n}))}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[2]==='--self-test')selfTest();else await run(process.argv[2]);
}
