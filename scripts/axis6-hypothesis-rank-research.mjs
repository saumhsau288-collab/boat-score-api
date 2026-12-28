// Exploratory ranking variants; never use settlement data as features.
export function hypothesisRanks(row,phase,category){
 const rank=phase?.scenarioOrders;
 const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 if(!Array.isArray(rank)||rank.length!==120||!rank.every(valid)||new Set(rank.map(String)).size!==120)throw Error('invalid rank');
 const scores=row.rankedScores,stats=row.raceCard?.statsByBoat;
 const six=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x.boat)).size===6&&a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6);
 if(!six(scores)||!six(stats)||!scores.every(x=>Number.isFinite(x.score))||!stats.every(x=>Number(x.averageST)>0&&Number(x.averageST)<=.5))return null;
 const sc=b=>scores.find(x=>x.boat===b).score,st=b=>Number(stats.find(x=>x.boat===b).averageST);
 const equal=b=>b>1&&Math.abs(sc(b)-sc(b-1))<=5&&Math.abs(Math.round(st(b)*100)-Math.round(st(b-1)*100))<=2;
 const attack=b=>b>1&&Math.round(st(b-1)*100)-Math.round(st(b)*100)>=2&&sc(b)>=sc(b-1);
 const adjacent=o=>equal(o[0])?-1:0;
 const linked=o=>attack(o[0])&&o.slice(1).some(b=>Math.abs(b-o[0])===1)?1:0;
 const variants={adjacent,linked,combined:o=>adjacent(o)+linked(o)};
 const result={scenario:rank.slice(0,10)};
 for(const [k,f] of Object.entries(variants)){
  result[k]=rank.map((o,i)=>({o,i,s:i-12*f(o)})).sort((a,b)=>a.s-b.s||a.i-b.i).slice(0,10).map(x=>x.o);
  result[k+'Only']=rank.map((o,i)=>({o,i,s:f(o)})).sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,10).map(x=>x.o);
 }
 return result;
}
