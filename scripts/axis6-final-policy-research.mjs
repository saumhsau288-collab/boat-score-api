// Research only; not connected to production or saved forecasts.
export function compareFinalPolicy({row,phase,rule,current,exclude}){
 const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 const list=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(valid)&&new Set(a.map(String)).size===n;
 const rank=phase?.scenarioOrders;
 if(!list(current,10)||!list(rank,120))throw Error('invalid research input');
 let integrated=current;
 if(rule?.method==='combined'){
  if(typeof exclude!=='function')throw Error('actual exclusion function required');
  integrated=exclude(rule,row,current,rank);
 }else if(rule?.method==='single'){
  const seen=new Set(current.map(String));
  const candidate=rank.find(o=>!seen.has(String(o))&&[4,6].includes(o[2])&&current.some(b=>b[0]===o[0]&&b[1]===o[1]));
  if(candidate)integrated=[...current.slice(0,9),candidate];
 }
 if(!list(integrated,10))throw Error('invalid integrated output');
 return {current,integrated,changed:JSON.stringify(current)!==JSON.stringify(integrated)};
}
