import assert from 'node:assert/strict';
import {validatedSwap,swapCategory,verifiedSwapRates,SWAP_VERSION} from './axis6-validated-swap.mjs';
import {validTen,batchBeforeTargets,saveBatchBefore} from './axis6-batch-before-store.mjs';
import {axisValidatedSwapBefore} from '../worker.js';
const orders=[[2,1,3],[2,1,4],[4,5,1],[3,1,4],[3,1,2],[4,2,5],[4,1,5],[4,1,2],[4,1,6],[2,3,1]];
const scores={1:50,2:51,3:55,4:70,5:65,6:20},rates={1:[.3,.25,.2],2:[.1,.2,.3],3:[.1,.15,.2],4:[.15,.2,.2],5:[.1,.2,.2],6:[.05,.1,.15]};
const fit='axis6_fit_threshold_v4',legacy='axis6_four_category_unified_v3';
const t={category:'v4hole',selectionPolicy:fit,orders};
assert.equal(swapCategory(t),'hole');
assert.equal(swapCategory({...t,category:'hole'}),null);
assert.equal(swapCategory({...t,category:'rough'}),null);
assert.equal(swapCategory({...t,category:'main'}),null);
assert.equal(swapCategory({...t,category:'hole',selectionPolicy:legacy}),'hole');
assert.equal(swapCategory({...t,category:'ichigeki',selectionPolicy:legacy}),null);
assert.deepEqual(validatedSwap(t,scores,rates).orders,[...orders.slice(0,9),[1,2,3]]);
assert.deepEqual(validatedSwap({...t,category:'v4rough'},scores,rates).orders,[...orders.slice(0,8),[1,2,3],[1,2,4]]);
assert.equal(validatedSwap(t,scores,null),null);
assert.equal(validatedSwap({...t,category:'v4rough'},null,rates),null);
const flat=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,[.2,.2,.2]]));
assert.deepEqual(validatedSwap(t,scores,flat).orders,orders);
assert.ok(validatedSwap(t,scores,flat).model.endsWith(':unchanged'));
assert.ok(validatedSwap(t,scores,rates).model.startsWith(SWAP_VERSION));
assert.equal(validatedSwap({...t,orders:orders.slice(0,9)},scores,rates),null);
assert.equal(axisValidatedSwapBefore({},t,{},{}),null);
assert.equal(axisValidatedSwapBefore({AXIS_DEPLOYMENT_MODE:'production',AXIS_VALIDATED_SWAP_BEFORE:'1'},t,{},{}),null);
assert.equal(axisValidatedSwapBefore({AXIS_DEPLOYMENT_MODE:'preview',AXIS_VALIDATED_SWAP_BEFORE:'0'},t,{},{}),null);
const roster=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4000+i)}));
const row={raceCard:{racers:roster,statsByBoat:roster}};
const c={ready:true,courseBasis:'verified_exhibition_course',periodStart:'2026-05-01',periodEnd:'2026-10-31',sourceTextSha256:'a'.repeat(64),rows:roster.map(r=>({...r,course:r.boat,status:'available',normalFinishes:10,entries:10,priorStrength:20,finishCounts:[2,2,2,2,1,1],pooledRates:[.2,.2,.2],smoothedRates:[.2,.2,.2]}))};
assert.deepEqual(verifiedSwapRates(c,row,'20270101',c.courseBasis),flat);
assert.equal(verifiedSwapRates(c,row,'20261031',c.courseBasis),null);
assert.equal(verifiedSwapRates({...c,rows:c.rows.map(x=>({...x,racerId:'9999'}))},row,'20270101',c.courseBasis),null);
assert.equal(verifiedSwapRates({...c,rows:c.rows.map(x=>({...x,course:1}))},row,'20270101',c.courseBasis),null);
const target={venue:1,race:1,deadlineAt:'2027-01-01T03:00:00Z',orders};
const targets=batchBeforeTargets({date:'20270101',savedAt:'2027-01-01T00:00:00Z',policy:fit,groups:{main:[target],hole:[target],rough:[target]},comparisonGroups:{hole:[target],rough:[target]}},null,'20270101');
assert.equal(targets.length,5);assert.deepEqual(targets.map(swapCategory),[null,null,null,'hole','rough']);
// Replay independent reference implementation for 500 deterministic synthetic inputs.
let seed=1234567;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const universe=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)universe.push([a,b,c]);
function reference(p,kind,s,c){
 const k=p.map(x=>x.join('-')),keep=kind==='hole'?9:8,extra=[];
 for(const x of p.slice(0,kind==='hole'?10:4)){
  for(const [i,j] of kind==='hole'?[[0,1],[0,2],[1,2]]:[[0,1]]){
   const a=x[i],b=x[j];
   if(kind==='hole'){if(!c[a]||!c[b]||c[b][i]-c[a][i]+1e-12<.05)continue;}
   else if(Math.abs(s[a]-s[b])/Math.max(s[a],s[b],1e-9)>.10+1e-9)continue;
   const q=x.slice();[q[i],q[j]]=[q[j],q[i]];const z=q.join('-');
   if(!k.includes(z)&&!extra.includes(z))extra.push(z);
   if(extra.length===10-keep)break;
  }
  if(extra.length===10-keep)break;
 }
 return [...new Set([...k.slice(0,keep),...extra,...k])].slice(0,10);
}
for(let n=0;n<500;n++){
 const u=universe.slice();for(let i=u.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[u[i],u[j]]=[u[j],u[i]];}
 const p=u.slice(0,10),s=Object.fromEntries(roster.map(x=>[x.boat,Math.floor(random()*100)])),c=Object.fromEntries(roster.map(x=>[x.boat,[random(),random(),random()]]));
 const frozen=JSON.stringify(p);
 for(const cat of ['hole','rough']){const a=validatedSwap({orders:p,category:'v4'+cat,selectionPolicy:fit},s,c);assert.ok(validTen(a.orders));assert.deepEqual(a.orders.map(x=>x.join('-')),reference(p,cat,s,c));assert.deepEqual(a.orders.slice(0,cat==='hole'?9:8),p.slice(0,cat==='hole'?9:8));}
 assert.equal(JSON.stringify(p),frozen);
}
console.log('validated swap: 1000 parity cases, category mapping, missing evidence, immutable source, ten unique tickets passed');
