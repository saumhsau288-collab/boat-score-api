import assert from 'node:assert/strict';
// Retrospective research only. Train strictly on dates before target.
export function venueProfiles(indices,target){
 const groups=new Map();
 for(const idx of indices){
  if(!/^\d{8}$/.test(idx.date)||idx.date>=target)continue;
  for(const v of Object.values(idx.venues))for(const s of Object.values(v.races)){
   if(s.exclusion||s.result?.refundStatus!=='none'||Object.keys(s.players).length!==6)continue;
   for(const p of Object.values(s.players)){
    const f=s.result.finishOrder.indexOf(p.boat);
    if(f<0)continue;
    for(const key of [p.racerId+':'+p.boat,p.racerId+':'+p.boat+':'+v.venue]){
     const g=groups.get(key)||{n:0,fin:[0,0,0]};g.n++;if(f<3)g.fin[f]++;groups.set(key,g);
    }
   }
  }
 }
 return groups;
}
export function outerVenueOrders(orders,players,venue,profiles){
 if(!Array.isArray(orders)||orders.length<20||orders.slice(0,20).some(t=>!Array.isArray(t)||t.length!==3))return null;
 const map=new Map(players.map(p=>[p.boat,p]));
 const modes=['baseline','outer2','outer3','outer4','outer56','venue','combined'];
 return Object.fromEntries(modes.map(mode=>[mode,orders.slice(0,20).map((t,i)=>{
  let score=-i/20;
  t.forEach((b,j)=>{
   const p=map.get(b);if(!p||b===1)return;
   const o=p.official;
   const eligible=mode==='outer2'||mode==='combined'||mode==='outer3'&&b>=3||mode==='outer4'&&b>=4||mode==='outer56'&&b>=5;
   const rate=o?.[['first','second','third'][j]];
   if(eligible&&Number.isFinite(rate))score+=.25*rate/100;
   if(mode==='venue'||mode==='combined'){
    const all=profiles.get(p.racerId+':'+b),local=profiles.get(p.racerId+':'+b+':'+venue);
    if(local?.n>=3&&all?.n>local.n){
     const other=(all.fin[j]-local.fin[j])/(all.n-local.n);
     score+=.5*(local.fin[j]/local.n-other)*local.n/(local.n+15);
    }
   }
  });
  return {t,i,score};
 }).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,10).map(x=>x.t)]));
}
if(process.argv.includes('--self-test')){
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const players=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4001+i),official:{first:20,second:20,third:20}}));
 const result=outerVenueOrders(orders,players,1,new Map());
 assert.deepEqual(result.baseline,orders.slice(0,10));assert.deepEqual(result.venue,result.baseline);
 assert.equal(venueProfiles([{date:'20261222',venues:{}}],'20261222').size,0);
 console.log('AXIS_OUTER_VENUE_FIXTURE passed');
}
