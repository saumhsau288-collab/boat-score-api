import assert from 'node:assert/strict';
import {researchMorningPlan,PAYOUT_SELECTION_POLICY,rankSavedPayoutRevision} from './axis6-next-morning-models.mjs';
import {buildNextMorningSnapshot,validateNextMorningSnapshot,settleNextMorningSnapshot,buildPayoutRevision,validatePayoutRevision} from './axis6-next-morning-store.mjs';
const scenario=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)scenario.push([a,b,c]);
const mk=(date,i)=>{const rank=Array.from({length:6},(_,j)=>(i+j)%6+1);return {date,venue:Math.floor(i/12)+1,race:i%12+1,rank,scores:[80,65,54,45,38,24],main:scenario.slice(0,10),scenario,selected:true,avg:[.15,.16,.17,.18,.19,.20],capturedAt:'2027-01-'+date.slice(-2)+'T05:20:00+09:00',deadlineAt:'2027-01-'+date.slice(-2)+'T10:30:00+09:00'};};
const history=Array.from({length:144},(_,i)=>({...mk('20270101',i),actual:scenario[i%12],payout:4000,status:'settled'}));
const oldRows=Array.from({length:24},(_,i)=>mk('20270102',i)),newRows=Array.from({length:24},(_,i)=>mk('20270103',i));
const old=researchMorningPlan('20270102',history,oldRows),now=researchMorningPlan('20270103',history,newRows);
assert.equal(old.groups.payout6.length,24);assert.equal(old.groups.payout12.length,24);
assert.equal(now.payoutSelection,PAYOUT_SELECTION_POLICY);assert.equal(now.groups.payout6.length,10);assert.equal(now.groups.payout12.length,10);
assert.deepEqual(now.groups.payout6,old.groups.payout6.slice(0,10));
for(const p of now.groups.payout12){const q=old.groups.payout12.find(v=>v.venue===p.venue&&v.race===p.race);assert.deepEqual(p.orders,q.orders);assert.equal(p.score,q.score);assert.ok(p.ticketFit>0&&p.ticketFit<=1);}
assert.ok(now.groups.payout12.every((p,i,a)=>!i||a[i-1].ticketFit>=p.ticketFit));
assert.deepEqual(now,researchMorningPlan('20270103',history,newRows.slice().reverse()));
const less=researchMorningPlan('20270103',history,newRows.slice(0,3));assert.equal(less.groups.payout6.length,3);assert.equal(less.groups.payout12.length,3);
function snapshot(date,rows){const at=Date.parse('2027-01-'+date.slice(-2)+'T05:40:00+09:00');return {at,s:buildNextMorningSnapshot({date,history,current:rows,selectionAt:at,savedAt:at,complete:true,expected:rows.length}).snapshot};}
const a=snapshot('20270102',oldRows),b=snapshot('20270103',newRows);
assert.ok(validateNextMorningSnapshot(a.s,'20270102',a.at,oldRows));assert.ok(validateNextMorningSnapshot(b.s,'20270103',b.at,newRows));
assert.equal(a.s.payoutSelection,undefined);
for(const mutate of [x=>delete x.payoutSelection,x=>x.groups.payout12[0].ticketFit=-1,x=>x.groups.payout12.reverse(),x=>x.groups.payout6.push({...x.groups.payout6[0],venue:24})]){const z=structuredClone(b.s);mutate(z);assert.equal(validateNextMorningSnapshot(z,'20270103',b.at,newRows),null);}
const settled=settleNextMorningSnapshot(b.s,p=>({status:'settled',actual:p.orders[0],payout:3000}));assert.equal(settled.totals.payout12.settled,10);assert.equal(settled.totals.payout12.hits,10);assert.equal(settled.totals.payout12.tickets,120);
console.log('payout top-10 selection, legacy frozen compatibility, fixed-ticket and settlement checks passed');

const ranked=rankSavedPayoutRevision('20270102',history,oldRows,a.s);
assert.ok(ranked);
const late=Date.parse('2027-01-02T10:00:00+09:00'),revision=buildPayoutRevision(a.s,ranked,late);
assert.equal(revision.groups.payout6.length,10);assert.equal(revision.groups.payout12.length,10);
assert.ok(validatePayoutRevision(revision,a.s,late));
assert.equal(a.s.groups.payout12.length,24);
const expired=buildPayoutRevision(a.s,ranked,Date.parse('2027-01-02T11:00:00+09:00'));assert.equal(expired.groups.payout12.length,0);
const forged=structuredClone(revision);forged.groups.payout12[0].orders[0]=[6,5,4];assert.equal(validatePayoutRevision(forged,a.s,late),null);
assert.equal(rankSavedPayoutRevision('20270102',history.slice(1),oldRows,a.s),null);
console.log('intraday fixed sidecar, preserved original, no expired races, no substituted tickets checks passed');
