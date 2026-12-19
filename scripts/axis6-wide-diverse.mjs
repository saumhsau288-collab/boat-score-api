// Extracted from wideDiverse_1_2_3 audit. Requires historical pair counts.
export function wideDiverse(ranking, stats, trainPair) {
  const key=t=>t.join('');
  if (!Array.isArray(ranking)||ranking.length!==120||new Set(ranking.map(key)).size!==120||!ranking.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))) return null;
  if (!Array.isArray(stats)||stats.length!==6||new Set(stats.map(x=>x.boat)).size!==6||!stats.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number(x.nationwide?.winRate)>0&&Number(x.nationwide?.winRate)<=10)||!trainPair||!Object.keys(trainPair).length) return null;
  const br=new Map(ranking.map((t,i)=>[key(t),i]));
  const wr=new Map(stats.slice().sort((a,b)=>b.nationwide.winRate-a.nationwide.winRate||a.boat-b.boat).map((x,i)=>[x.boat,i]));
  const score=t=>{const g=trainPair[t[0]+'-'+t[1]];return br.get(key(t))-3*Math.log(((g?.third?.[t[2]]||0)+2)/((g?.n||0)+8)/.25);};
  const sorted=ranking.slice(0,20).sort((a,b)=>score(a)-score(b)||br.get(key(a))-br.get(key(b)));
  const picks=[],keys=new Set(),counts=new Map();
  const put=t=>{if(!t||keys.has(key(t))||picks.length>=10)return;keys.add(key(t));picks.push(t);const k=t.slice(0,2).join('-');counts.set(k,(counts.get(k)||0)+1);};
  for(const h of [...new Set(sorted.map(t=>t[0]))].filter(b=>wr.get(b)<2))put(sorted.find(t=>t[0]===h));
  for(const t of sorted)if((counts.get(t.slice(0,2).join('-'))||0)<3)put(t);
  for(const t of sorted)put(t);
  return picks.length===10?picks:null;
}
