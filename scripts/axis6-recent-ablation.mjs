import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const start=src.indexOf('function rankTrifectaCandidates(');
assert.ok(start>=0);
const tail=src.slice(start);
const end=tail.search(/\n(?:export )?(?:async )?function /g);
assert.ok(end>0);
const rank=vm.runInNewContext('('+tail.slice(0,end).trim()+')',{yellowScoresValid:rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))});
const rules=p=>[0,18].filter(b=>{try{const x=rank(p.rankedScores,b);return x.ready&&JSON.stringify(x.main)===JSON.stringify(p.main)&&JSON.stringify(x.upset)===JSON.stringify(p.upset)&&(p.firstPlaceBonus===undefined||p.firstPlaceBonus===b);}catch{return false;}});
export async function compareRecentAblation(index,kv){
 const totals={},coverage={eligible:0,noFinal:0,invalidPair:0,excluded:0,missing:0};
 for(const v of Object.values(index.venues)){
 const slots=Object.values(v.races);
 for(let i=0;i<slots.length;i+=4)await Promise.all(slots.slice(i,i+4).map(async s=>{
 if(s.exclusion){coverage.excluded++;return;}
 const m=s.morning,b=s.before,r=s.result,order=r?.finishOrder;
 const same=x=>x?.date===index.date&&x.venue===s.venue&&x.race===s.race;
 const t=Date.parse(b?.capturedAt),d=Date.parse(b?.deadlineAt),a=Date.parse(m?.capturedAt);
 if(!same(m)||!same(b)||!same(r)||m.ready!==true||m.officialVerified!==true||m.statsVerified!==true||r.verified!==true||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(x=>Number.isInteger(x)&&x>=1&&x<=6)||!(a<t&&t<d&&d-t<=900000)){coverage.missing++;return;}
 const f=JSON.parse(await kv.get('four-final:v1:'+index.date+':'+s.venue+':'+s.race)||'null');
 if(!f){coverage.noFinal++;return;}
 if(!same(f)||f.morningCapturedAt!==m.capturedAt||f.deadlineAt!==b.deadlineAt||!(Date.parse(f.savedAt)>=t&&Date.parse(f.savedAt)<d)){coverage.invalidPair++;return;}
 const actual=order.slice(0,3).join('-');
 const pairs=[['average',b.researchPrediction,f.average],['local',b.localResearchPrediction,f.local]];
 const valid=p=>p&&p.morningCapturedAt===m.capturedAt&&p.capturedAt===b.capturedAt&&Array.isArray(p.main)&&Array.isArray(p.upset);
 if(!pairs.every(([k,x,y])=>valid(x)&&valid(y)&&x.makulaboApplied!==true&&y.makulaboApplied===true&&rules(x).some(z=>rules(y).includes(z))&&x.main.length===y.main.length&&x.upset.length===y.upset.length)){coverage.invalidPair++;return;}
 coverage.eligible++;
 for(const [mode,x,y] of pairs){
 const g=totals[mode]??={mode,n:0,main6Without:0,main6With:0,mainWithout:0,mainWith:0,eitherWithout:0,eitherWith:0,gain:0,loss:0,mainPoints:x.main.length,upsetPoints:x.upset.length};
 assert.equal(g.mainPoints,x.main.length);assert.equal(g.upsetPoints,x.upset.length);
 const hit=p=>+p.some(z=>z.join('-')===actual),h1=hit([...x.main,...x.upset]),h2=hit([...y.main,...y.upset]);
 g.n++;g.main6Without+=hit(x.main.slice(0,6));g.main6With+=hit(y.main.slice(0,6));g.mainWithout+=hit(x.main);g.mainWith+=hit(y.main);g.eitherWithout+=h1;g.eitherWith+=h2;g.gain+=+(h2>h1);g.loss+=+(h1>h2);
 }
 }));
 }
 return {coverage,rows:Object.values(totals),scope:'saved_same_race_same_before_snapshot_common_compatible_rule_not_live_release'};
}
