import assert from 'node:assert/strict';
// Research-only sensitivity: fixed coefficients, no fitting to outcomes.
export function compareOfficialOrders(orders,players){
 if(!Array.isArray(orders)||orders.length<20||new Set(orders.map(String)).size!==orders.length)return null;
 if(orders.some(t=>!Array.isArray(t)||t.length!==3||new Set(t).size!==3||t.some(b=>!Number.isInteger(b)||b<1||b>6)))return null;
 const map=new Map(players.map(p=>[p.boat,p.official]));
 if(map.size!==6||[...map.values()].some(p=>!p))return null;
 const pool=orders.slice(0,20);
 const rank=(t,i,mode)=>{
  const a=t.map(b=>map.get(b));
  const ability=a.reduce((s,p,j)=>s+([1,.5,.25][j])*(Number.isFinite(p.ability)?(p.ability-50)/20:0),0);
  const course=a.reduce((s,p,j)=>s+([1,.8,.6][j])*(Number.isFinite(p[['first','second','third'][j]])?p[['first','second','third'][j]]/100:0),0);
  const st=a.reduce((s,p,j)=>s+([1,.5,.25][j])*(Number.isFinite(p.courseST)&&p.courseST>0?(.17-p.courseST)*10:0),0);
  return -i/20+(mode==='ability'||mode==='combined'?ability*.2:0)+(mode==='course'||mode==='combined'?course*.5:0)+(mode==='combined'?st*.2:0);
 };
 const all=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)all.push([a,b,c]);
 const prior=new Map(orders.map((t,i)=>[String(t),i]));
 const fusion=all.map(t=>({t,s:rank(t,Math.min(prior.get(String(t))??20,20),'combined')})).sort((a,b)=>b.s-a.s||String(a.t).localeCompare(String(b.t))).slice(0,20).slice(0,10).map(x=>x.t);
 return {fusion,baseline:pool.slice(0,10),...Object.fromEntries(['ability','course','combined'].map(mode=>[mode,pool.map((t,i)=>({t,i,s:rank(t,i,mode)})).sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,10).map(x=>x.t)]))};
}
if(process.argv.includes('--self-test')){
 const orders=[];for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
 const players=Array.from({length:6},(_,i)=>({boat:i+1,official:{ability:50+i,first:30,second:20,third:15,courseST:.15}}));
 const out=compareOfficialOrders(orders,players);
 for(const [mode,picks] of Object.entries(out)){assert.equal(picks.length,10);assert.equal(new Set(picks.map(String)).size,10);assert(picks.every(t=>mode==='fusion'?orders.some(o=>String(o)===String(t)):orders.slice(0,20).includes(t)));}
 assert.equal(compareOfficialOrders(orders,players.slice(1)),null);
 console.log('AXIS_OFFICIAL_ORDER_FIXTURE passed');
}
