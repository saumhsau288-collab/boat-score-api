// Research-only adapter. No worker imports, persistence or deployment.
// Supply the actual worker functions from a research harness.
export function compareAdjacentPolicies({row,phase,rule,base,ranked,exclude,rerank}){
 if(typeof exclude!=='function'||typeof rerank!=='function')throw Error('missing actual policy functions');
 const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 const list=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(valid)&&new Set(a.map(String)).size===n;
 if(!list(base,10)||!list(ranked,120))throw Error('invalid candidate orders');
 const runExclude=a=>exclude(rule,row,a,ranked);
 const runRerank=a=>rerank(row,phase,rule,a);
 const excluded=runExclude(base),reranked=runRerank(base);
 const current=runRerank(excluded),combined=runExclude(current);
 const variants={current,excludeOnly:excluded,rerankOnly:reranked,combined};
 if(!Object.values(variants).every(a=>list(a,10)))throw Error('invalid policy output');
 return {variants,changed:Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,JSON.stringify(v)!==JSON.stringify(current)]))};
}
