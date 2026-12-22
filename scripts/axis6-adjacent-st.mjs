import assert from 'node:assert/strict';
// Read-only retrospective audit. Morning boat-number proxy, not verified entry.
export function compareAdjacentST(index){
 const groups=new Map();
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  const o=s.result?.finishOrder;
  if(s.exclusion||s.result?.verified!==true||!Array.isArray(o)||o.length!==6||new Set(o).size!==6||!o.every(b=>Number.isInteger(b)&&b>=1&&b<=6))continue;
  const st=Array.from({length:6},(_,i)=>s.players?.[i+1]?.stats?.averageST);
  if(!st.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=.5))continue;
  for(const cut of [0,1,2])for(const skip34 of [false,true])for(const ability of ['none','national','local','motor','national_motor']){
   const removed=[];
   for(let i=1;i<6;i++)if(!(skip34&&i===3)&&Math.abs(st[i]-st[i-1])<=cut/100+1e-9){
    const inner=s.players?.[i]?.stats,outer=s.players?.[i+1]?.stats;
    const stronger=(a,b,gap)=>typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&a>0&&b>0&&a-b>=gap-1e-9;
    const national=stronger(inner?.nationwide?.winRate,outer?.nationwide?.winRate,.5);
    const local=stronger(inner?.local?.winRate,outer?.local?.winRate,.5);
    const motor=stronger(inner?.motor?.secondPlaceRate,outer?.motor?.secondPlaceRate,5);
    if(ability==='none'||ability==='national'&&national||ability==='local'&&local||ability==='motor'&&motor||ability==='national_motor'&&national&&motor)removed.push(i+1);
   }
   for(const venue of [0,v.venue]){
    const key=JSON.stringify([venue,cut,skip34,ability,removed.length]);
    if(!groups.has(key))groups.set(key,{venue,cut,skip34,ability,removed:removed.length,n:0,winnerRemoved:0,byBoat:Array(6).fill(0)});
    const g=groups.get(key);g.n++;g.winnerRemoved+=Number(removed.includes(o[0]));for(const b of removed)g.byBoat[b-1]++;
   }
  }
 }
 return [...groups.values()].map(g=>({...g,winnerRetainedPct:100*(g.n-g.winnerRemoved)/g.n}));
}
if(process.argv.includes('--self-test')){
 const players=Object.fromEntries([.15,.15,.18,.13,.13,.17].map((averageST,i)=>[i+1,{stats:{averageST}}]));
 const index={venues:{1:{venue:1,races:{1:{players,result:{verified:true,finishOrder:[2,1,3,4,5,6]}}}}}};
 const g=compareAdjacentST(index).find(x=>x.venue===0&&x.cut===0&&!x.skip34&&x.ability==='none');
 assert.equal(g.removed,2);assert.equal(g.winnerRemoved,1);assert.deepEqual(g.byBoat,[0,1,0,0,1,0]);
 console.log('AXIS_ADJACENT_ST_FIXTURE passed');
}
