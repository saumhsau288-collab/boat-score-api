import assert from 'node:assert/strict';
// Venue profiles use verified historical outcomes, never assumed geography.
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
const blank=venue=>({venue,n:0,exhibitionN:0,methodN:0,boatFirst:Array(6).fill(0),boatTop3:Array(6).fill(0),courseFirst:Array(6).fill(0),courseTop3:Array(6).fill(0),outerSlots:0,methods:{escape:0,sashi:0,makuri:0,makurizashi:0,other:0},resultKeys:{}});
export function venueProfiles(indices){
 const rows=Array.from({length:25},(_,i)=>blank(i)),seen=new Set();
 for(const index of indices)for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  const r=s.result,o=r?.finishOrder,b=s.before,identity=x=>x?.date===index.date&&x.venue===s.venue&&x.race===s.race;
  if(s.exclusion||!identity(r)||r.verified!==true||!six(o)||!Number.isInteger(s.venue)||s.venue<1||s.venue>24)continue;
  const id=[index.date,s.venue,s.race].join(':');if(seen.has(id))throw Error('Duplicate race '+id);seen.add(id);
  const c=Date.parse(b?.capturedAt),d=Date.parse(b?.deadlineAt),entry=b?.start?.rows;
  const verified=identity(b)&&c<d&&d-c<=900000&&day(c)===index.date&&day(d)===index.date&&b.start?.verified===true&&six(entry?.map(x=>x.boat))&&six(entry?.map(x=>x.course));
  // Count method only when a recognized explicit value exists; never infer from winner.
  const raw=r.kimarite??r.winningTechnique??r.winningMethod??r.decision;
  const methods={'逃げ':'escape','差し':'sashi','まくり':'makuri','捲り':'makuri','まくり差し':'makurizashi','捲り差し':'makurizashi','抜き':'other','恵まれ':'other'};
  const method=typeof raw==='string'?methods[raw.trim()]??null:null;
  for(const g of [rows[0],rows[s.venue]]){
   g.n++;g.boatFirst[o[0]-1]++;for(const boat of o.slice(0,3))g.boatTop3[boat-1]++;
   for(const key of Object.keys(r))g.resultKeys[key]=(g.resultKeys[key]||0)+1;
   if(method){g.methodN++;g.methods[method]++;}
   if(verified){g.exhibitionN++;const map=new Map(entry.map(x=>[x.boat,x.course]));g.courseFirst[map.get(o[0])-1]++;for(const boat of o.slice(0,3))g.courseTop3[map.get(boat)-1]++;g.outerSlots+=o.slice(1,3).filter(boat=>map.get(boat)>=5).length;}
  }
 }
 const base=rows[0],rate=(n,d)=>d?n/d:null;
 for(const g of rows){
  g.insideRate=rate(g.courseFirst[0],g.exhibitionN);
  g.midWinRate=rate(g.courseFirst[2]+g.courseFirst[3],g.exhibitionN);
  g.outerPlaceRate=rate(g.outerSlots,2*g.exhibitionN);
  g.makuriRate=rate(g.methods.makuri,g.methodN);
  g.sashiRate=rate(g.methods.sashi,g.methodN);
  g.features=[];g.status=g.exhibitionN>=30?'exploratory':'insufficient';
  if(g.status==='exploratory'&&g.venue!==0){
   const shrink=(x,n,b)=> (x*n+b*30)/(n+30);
   if(shrink(g.insideRate,g.exhibitionN,base.insideRate)>=base.insideRate+.05)g.features.push('inside');
   if(shrink(g.midWinRate,g.exhibitionN,base.midWinRate)>=base.midWinRate+.04)g.features.push('mid_win_proxy');
   if(shrink(g.outerPlaceRate,g.exhibitionN,base.outerPlaceRate)>=base.outerPlaceRate+.04)g.features.push('outer_place');
   if(g.methodN>=30&&base.methodN>=30){
    if(shrink(g.makuriRate,g.methodN,base.makuriRate)>=base.makuriRate+.04)g.features.push('makuri');
    if(shrink(g.sashiRate,g.methodN,base.sashiRate)>=base.sashiRate+.04)g.features.push('sashi');
   }
   if(!g.features.length)g.features.push('standard');
  }
 }
 return {rows,scope:'exhibition_course_proxy_not_actual_entry; explicit_method_only; descriptive_profiles_not_prediction_validation'};
}
export function selfTest(){
 const date='20261204',id={date,venue:21,race:1},s={...id,result:{...id,verified:true,finishOrder:[4,5,1,2,3,6],kimarite:'まくり'},before:{...id,capturedAt:'2026-12-04T00:50:00Z',deadlineAt:'2026-12-04T01:00:00Z',start:{verified:true,rows:[1,2,3,4,5,6].map(boat=>({boat,course:boat}))}}};
 const index={date,venues:{21:{venue:21,races:{1:s}}}},a=venueProfiles([index]);
 assert.equal(a.rows.length,25);assert.equal(a.rows[21].courseFirst[3],1);assert.equal(a.rows[21].methods.makuri,1);assert.equal(a.rows[21].outerSlots,1);assert.equal(a.rows[21].status,'insufficient');assert.throws(()=>venueProfiles([index,index]));
 s.result.kimarite=null;assert.equal(venueProfiles([index]).rows[21].methodN,0);
}
if(process.argv.includes('--self-test')){selfTest();console.log('AXIS_VENUE_PROFILE_FIXTURE passed');}
