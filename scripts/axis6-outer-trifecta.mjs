import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const i=source.indexOf('function rankFrozenResearchG('),j=source.indexOf('// G+ v1:',i);
const original=source.slice(i,j).trim();
const marker="comb.push({boats,key:boats.join('-'),score});";
assert.ok(i>=0&&j>i&&original.split(marker).length===2);
const valid=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
const methods={fixed4:null,staged_45_only:Infinity,staged_56_win07:.7,staged_56_win10:1};
export function selectCourse(w,method){
 const cut=methods[method];
 return cut===null||w[2]-w[3]<.3-1e-9?4:w[3]-w[4]>=cut-1e-9?6:5;
}
const multipliers=[1,1.1,1.2,1.3,1.5];
const gates=['always','win','st','both','first','second','follower','both_follower'];
export function gateAllows(gate,w,t,course){
 if(gate==='always'||gate==='first'||gate==='second')return true;
 const i=course-1,win=w[i]>=w[i-1]+.3-1e-9,st=t[i]<=t[i-1]-.01+1e-9;
 const follower=i<5&&w[i+1]>=w.slice(0,i+1).reduce((a,b)=>a+b,0)/(i+1)-1e-9&&t[i+1]<=t.slice(0,i+1).reduce((a,b)=>a+b,0)/(i+1)+1e-9;
 return gate==='win'?win:gate==='st'?st:gate==='both'?win&&st:gate==='follower'?follower:win&&st&&follower;
}
// Research-only hypothesis: identical G scores, variable multiplier for ordered
// selected attacker (first/second) plus immediate outside follower in top three.
const rank=vm.runInNewContext('('+original.replace('recentBonus=null,researchScores=null)', 'recentBonus=null,attacker=null,follower=null,multiplier=1.1,position=-1,researchScores=null)').replace(marker,"comb.push({boats,key:boats.join('-'),score:score+(attacker!==null&&follower!==null&&boats.indexOf(attacker)>=0&&boats.indexOf(attacker)<2&&(position===-1||boats.indexOf(attacker)===position)&&boats.indexOf(follower)>boats.indexOf(attacker)?Math.log(multiplier):0)});")+'\n)',{yellowScoresValid:valid},{timeout:1000});
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
export function compareOuterTrifecta(index){
 const groups=new Map(),coverage={eligible:0,excluded:0,missing:0,missingST:0};
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  const b=s.before,m=s.morning,r=s.result,rows=b?.start?.rows,c=Date.parse(b?.capturedAt),d=Date.parse(b?.deadlineAt),mc=Date.parse(m?.capturedAt);
  const same=x=>x?.date===index.date&&x.venue===s.venue&&x.race===s.race;
  if(!same(b)||!same(m)||!same(r)||!(c<d&&d-c<=900000&&mc<d&&Date.parse(m.deadlineAt)===d)||day(c)!==index.date||day(d)!==index.date||day(mc)!==index.date||b.start?.verified!==true||!six(rows?.map(x=>x.boat))||!six(rows?.map(x=>x.course))||m.ready!==true||m.officialVerified!==true||m.statsVerified!==true||!valid(m.rankedScores)||r.verified!==true||!six(r.finishOrder)){coverage.missing++;continue;}
  const sorted=rows.slice().sort((a,b)=>a.course-b.course),w=sorted.map(x=>s.players?.[x.boat]?.stats?.nationwide?.winRate);
  if(w.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<=0||x>10)){coverage.missing++;continue;}
  const t=sorted.map(x=>s.players?.[x.boat]?.stats?.averageST);
  if(t.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<=0||x>.5)){coverage.missingST++;continue;}
  const actual=r.finishOrder.slice(0,3).join('-'),out=[];
  for(const gate of gates)for(const multiplier of multipliers)for(const method of Object.keys(methods)){
   const course=selectCourse(w,method),active=course<6&&multiplier>1&&gateAllows(gate,w,t,course),p=rank(m.rankedScores,'fixed_20261204_boat1_15_adj5_v2',null,sorted[course-1].boat,sorted[course]?.boat??null,active?multiplier:1,gate==='first'?0:gate==='second'?1:-1);
   const hit=a=>a.some(t=>t.join('-')===actual);
   out.push({method,multiplier,gate,active,course,main6:+hit(p.main.slice(0,6)),main10:+hit(p.main),upset4:+hit(p.upset),combined14:+(hit(p.main)||hit(p.upset))});
  }
  coverage.eligible++;
  for(const venue of [0,v.venue])for(const x of out){
   const key=venue+':'+x.method+':'+x.multiplier+':'+x.gate;
   if(!groups.has(key))groups.set(key,{venue,method:x.method,multiplier:x.multiplier,gate:x.gate,n:0,activated:0,baselineMain10Gain:0,baselineMain10Loss:0,baseline14Gain:0,baseline14Loss:0,course4:0,course5:0,course6:0,main6:0,main10:0,upset4:0,combined14:0,main10Gain:0,main10Loss:0,combined14Gain:0,combined14Loss:0});
   const g=groups.get(key);g.n++;g.activated+=+x.active;g['course'+x.course]++;
   g.baselineMain10Gain+=+(x.main10>out[0].main10);g.baselineMain10Loss+=+(x.main10<out[0].main10);g.baseline14Gain+=+(x.combined14>out[0].combined14);g.baseline14Loss+=+(x.combined14<out[0].combined14);
   for(const k of ['main6','main10','upset4','combined14'])g[k]+=x[k];
   const base=out.find(y=>y.method==='fixed4'&&y.multiplier===x.multiplier&&y.gate===x.gate);
   for(const k of ['main10','combined14']){g[k+'Gain']+=+(x[k]>base[k]);g[k+'Loss']+=+(x[k]<base[k]);}
  }
 }
 return {coverage,rows:[...groups.values()],scope:'retrospective_same_races_G_scores_unchanged_experimental_conditional_grid_common_ST_cohort_win_gap_0.3_ST_gap_0.01_follower_inside_mean_no_live_changes'};
}
export function selfTest(){
 assert.equal(selectCourse([7,7,7,6.7,6,7],'fixed4'),4);
 assert.equal(selectCourse([7,7,7,6.7,6,7],'staged_45_only'),5);
 assert.equal(selectCourse([7,7,7,6.7,6,7],'staged_56_win07'),6);
 assert.equal(selectCourse([7,7,7,6.7,6,7],'staged_56_win10'),5);
 assert.equal(selectCourse([7,7,7,6.7,5.7,7],'staged_56_win10'),6);
 assert.equal(selectCourse([7,7,7,6.8,5,7],'staged_56_win07'),4);
 assert.equal(gateAllows('both',[7,7,6,6.3,7,7],[.15,.15,.16,.15,.14,.14],4),true);
 assert.equal(gateAllows('both',[7,7,6,6.3,7,7],[.15,.15,.16,.16,.14,.14],4),false);
 assert.equal(gateAllows('follower',[7,7,6,6.3,7,7],[.15,.15,.16,.15,.14,.14],4),true);
 const scores=Array.from({length:6},(_,i)=>({boat:i+1,score:40-i}));
 for(const multiplier of multipliers)for(const a of [4,5,6]){
  const p=rank(scores,'fixed_20261204_boat1_15_adj5_v2',null,a,a<6?a+1:null,multiplier);
  assert.equal(p.main.length,10);assert.equal(p.upset.length,4);
  assert.equal(new Set([...p.main,...p.upset].map(x=>x.join('-'))).size,14);
 }
 const date='20261204',id={date,venue:21,race:1},deadlineAt='2026-12-04T01:00:00Z';
 const s={...id,morning:{...id,deadlineAt,capturedAt:'2026-12-04T00:00:00Z',ready:true,officialVerified:true,statsVerified:true,rankedScores:scores},before:{...id,deadlineAt,capturedAt:'2026-12-04T00:50:00Z',start:{verified:true,rows:scores.map(x=>({boat:x.boat,course:x.boat}))}},result:{...id,verified:true,finishOrder:[1,4,5,2,3,6]},players:Object.fromEntries([7,7,7,6.7,6,7].map((w,i)=>[i+1,{stats:{nationwide:{winRate:w},averageST:.15}}]))};
 const index={date,venues:{21:{venue:21,races:{1:s}}}};
 const result=compareOuterTrifecta(index);assert.equal(result.coverage.eligible,1);assert.equal(result.rows.length,320);assert.equal(result.rows.filter(x=>x.venue===0&&x.multiplier===1).length,32);assert.equal(new Set(result.rows.filter(x=>x.venue===0&&x.multiplier===1).map(x=>[x.main6,x.main10,x.upset4,x.combined14].join(':'))).size,1);assert.ok(result.rows.every(x=>x.n===1));
 s.before.capturedAt=deadlineAt;assert.equal(compareOuterTrifecta(index).coverage.missing,1);
}
if(process.argv.includes('--self-test')){selfTest();console.log('AXIS_OUTER_TRIFECTA_FIXTURE passed');}
