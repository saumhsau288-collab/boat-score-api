import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from './yellow-multiday-audit.mjs';
import {audit as kado} from './observed-kado-audit.mjs';
import {audit as st} from './st-paired-audit.mjs';
const date='20261130',capturedAt='2026-11-30T03:50:00Z',deadlineAt='2026-11-30T04:00:00Z';
const boats=[1,2,3,4,5,6];
test('weighted daily rates and duplicate rejection',()=>{
 const day=(date,n,h)=>({date,status:'ok',modes:[0,1].map(mode=>({mode,matched:n,mainHits:h,upsetHits:0,eitherHits:h,unmatched:0,invalid:0,invalidPicks:0}))});
 const a=day(date,2,1),b=day('20261201',8,2);
 assert.equal(summarize([a,b])[0].mainRate,30);
 assert.throws(()=>summarize([a,a]));
 assert.equal(summarize([])[0].mainRate,null);
});
test('verified corner and outer neighbor',()=>{
 const x={date,venue:1,race:1,kind:'start',capturedAt,deadlineAt,data:{verified:true,rows:boats.map(boat=>({boat,course:boat,startStyle:boat<4?'S':'D',startStyleVerified:true}))}};
 const r={date,venue:1,race:1,verified:true,finishOrder:[4,1,5,2,3,6]};
 const a=kado(date,[x,x],{'1:1':r});
 assert.equal(a.groups[0].outerGivenKadoTop2,100);assert.equal(a.excluded.duplicate,1);
 x.data.rows[3].startStyleVerified=false;
 assert.equal(kado(date,[x],{'1:1':r}).excluded.unverifiedStyle,1);
});
test('paired ST substitution changes winner rank',()=>{
 const r={date,venue:1,race:1,capturedAt,deadlineAt,verified:true,resultVerified:true,finishOrder:boats,rows:boats.map(boat=>({boat,baseScore:0,exhibitionST:boat===1?.3:.1,averageST:boat===1?.05:.1}))};
 const a=st([r,r]);assert.equal(a.matched,1);assert.equal(a.excluded,1);assert.equal(a.rawWinnerTop1,0);assert.equal(a.adjustedWinnerTop1,1);
});
