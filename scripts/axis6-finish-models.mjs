// The 17 frozen model definitions. Inputs are already restricted to the training payout band.
export function finishModels17(train){
  const counts=new Map(),pos=Array.from({length:3},()=>new Map()),pairs=Array.from({length:2},()=>new Map());
  for(const x of train){
   const a=x.order.split('-');counts.set(x.order,(counts.get(x.order)||0)+1);
   a.forEach((v,i)=>pos[i].set(v,(pos[i].get(v)||0)+1));
   for(let i=0;i<2;i++){const k=a.slice(i,i+2).join('-');pairs[i].set(k,(pairs[i].get(k)||0)+1);}
  }
  const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c].join('-'));
  const marginal=o=>o.split('-').reduce((n,v,i)=>n*((pos[i].get(v)||0)+1),1);
  const pair=o=>{const a=o.split('-');return ((pairs[0].get(a.slice(0,2).join('-'))||0)+1)*((pairs[1].get(a.slice(1).join('-'))||0)+1);};
  const freq=o=>counts.get(o)||0;
  const sort=(a,fn)=>a.slice().sort((x,y)=>fn(y)-fn(x)||x.localeCompare(y));
  const wide=sort(orders,o=>marginal(o)*Math.sqrt(pair(o))).slice(0,20);
  const models={frequency:sort(orders,freq),position:sort(orders,marginal),adjacentFinish:sort(orders,pair),combined:sort(orders,o=>marginal(o)*Math.sqrt(pair(o))),wide20to10:sort(wide,o=>(freq(o)+1)*Math.sqrt(marginal(o)))};
  // Separate unordered podium selection from conditional finishing order.
  const setKey=o=>o.split('-').sort().join('-');
  const sets=new Map();
  for(const x of train){const k=setKey(x.order);sets.set(k,(sets.get(k)||0)+1);}
  const setRank=sort([...sets.keys()],k=>sets.get(k));
  const conditional=o=>(freq(o)+1)*Math.sqrt(marginal(o));
  for(const n of [3,4,5]){
   const allowed=new Set(setRank.slice(0,n));
   const pool=orders.filter(o=>allowed.has(setKey(o)));
   if(pool.length>=10){
    models['podium'+n+'Conditional']=sort(pool,conditional);
    models['podium'+n+'Position']=sort(pool,marginal);
   }
  }
  for(const w of [0.5,1,2]){
   models['firstCoverage'+w]=sort(orders,o=>{
    const a=o.split('-');return (freq(o)+1)*Math.pow((pos[0].get(a[0])||0)+1,w)*Math.sqrt((sets.get(setKey(o))||0)+1);
   });
   models['secondCoverage'+w]=sort(orders,o=>{
    const a=o.split('-');return (freq(o)+1)*Math.pow((pos[1].get(a[1])||0)+1,w)*Math.sqrt((sets.get(setKey(o))||0)+1);
   });
  }
  return models;
}
