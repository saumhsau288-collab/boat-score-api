// Frozen category rules from read-only audit 52992806541 (20261224–31).
// Do not use results, post-cutoff data or the comparison groups of fit_v4.
import {validTen} from './axis6-batch-before-store.mjs';
export const SWAP_VERSION='axis6_validated_swap_before_trial_v1';
const fit='axis6_fit_threshold_v4';
export function swapCategory(t){
 if(t?.selectionPolicy===fit)return t.category==='v4hole'?'hole':t.category==='v4rough'?'rough':null;
 return ['axis6_legacy_main_hole_new_rough_independent_v2','axis6_four_category_unified_v3'].includes(t?.selectionPolicy)&&['hole','rough'].includes(t.category)?t.category:null;
}
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x.boat)).size===6&&a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6);
export function verifiedSwapRates(c,row,date,basis){
 if(c?.ready!==true||c.courseBasis!==basis||!/^\d{4}-\d{2}-\d{2}$/.test(c.periodEnd||'')||c.periodEnd.replaceAll('-','')>=date||!/^\d{4}-\d{2}-\d{2}$/.test(c.periodStart||'')||c.periodStart>c.periodEnd||! /^[a-f0-9]{64}$/i.test(c.sourceTextSha256||''))return null;
 const roster=row.raceCard?.racers,stats=row.raceCard?.statsByBoat;
 if(!six(roster)||!six(stats)||!six(c.rows)||new Set(c.rows.map(x=>x.course)).size!==6||!c.rows.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6&&roster.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId))&&stats.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId))))return null;
 if(basis==='assumed_frame_not_verified_course'&&!c.rows.every(x=>x.boat===x.course))return null;
 const out={};
 for(const x of c.rows){const n=x.normalFinishes,p=x.pooledRates,v=x.smoothedRates,counts=x.finishCounts;
  if(x.status!=='available'||!Number.isInteger(n)||n<10||!Number.isInteger(x.entries)||x.entries<n||x.priorStrength!==20||!Array.isArray(counts)||counts.length!==6||!counts.every(y=>Number.isInteger(y)&&y>=0)||counts.reduce((a,b)=>a+b,0)!==n||!Array.isArray(p)||!Array.isArray(v)||p.length!==3||v.length!==3||![...p,...v].every(y=>Number.isFinite(y)&&y>0&&y<=1)||!v.every((y,i)=>Math.abs(y-(counts[i]+20*p[i])/(n+20))<1e-9))continue;
  out[x.boat]=v.slice();
 }
 return Object.keys(out).length>=2?out:null;
}
// Each rule preserves exactly the same ordering, gates and fill behavior as the audit.
export function validatedSwap(t,scoreByBoat,courseByBoat){
 const cat=swapCategory(t);
 if(!cat||!validTen(t.orders)||!courseByBoat)return null;
 if(cat==='rough'&&![1,2,3,4,5,6].every(b=>Number.isFinite(scoreByBoat?.[b])&&scoreByBoat[b]>=0))return null;
 const keep=cat==='hole'?9:8,source=cat==='hole'?10:4,pairs=cat==='hole'?[[0,1],[0,2],[1,2]]:[[0,1]],old=t.orders.map(String),extra=[];
 for(const ticket of t.orders.slice(0,source)){
  for(const [i,j] of pairs){
   const a=ticket[i],b=ticket[j];
   if(cat==='rough'){const x=scoreByBoat[a],y=scoreByBoat[b];if(Math.abs(x-y)/Math.max(x,y,1e-9)>.10+1e-9)continue;}
   else {const x=courseByBoat[a],y=courseByBoat[b];if(!x||!y||y[i]-x[i]+1e-12<.05)continue;}
   const q=ticket.slice();[q[i],q[j]]=[q[j],q[i]];
   if(!old.includes(String(q))&&!extra.some(x=>String(x)===String(q)))extra.push(q);
   if(extra.length===10-keep)break;
  }
  if(extra.length===10-keep)break;
 }
 const orders=[...new Map([...t.orders.slice(0,keep),...extra,...t.orders].map(x=>[String(x),x])).values()].slice(0,10).map(x=>x.slice());
 return validTen(orders)?{orders,model:SWAP_VERSION+':'+cat+':'+(extra.length?'changed':'unchanged')}:null;
}
