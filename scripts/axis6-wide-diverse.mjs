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

const frozenModel = {"version":"axis6-wide-diverse-pair-v1","trainingDate":"20261218","n":145,"pairs":{"4-5":{"n":6,"third":{"1":2,"2":3,"3":1}},"2-3":{"n":3,"third":{"1":1,"6":2}},"2-1":{"n":12,"third":{"3":4,"4":4,"5":3,"6":1}},"1-4":{"n":15,"third":{"2":5,"3":3,"5":5,"6":2}},"1-6":{"n":7,"third":{"2":5,"3":1,"4":1}},"3-1":{"n":10,"third":{"2":4,"4":2,"5":2,"6":2}},"1-2":{"n":26,"third":{"3":10,"4":8,"5":4,"6":4}},"1-3":{"n":22,"third":{"2":11,"4":2,"5":5,"6":4}},"2-5":{"n":2,"third":{"6":2}},"1-5":{"n":10,"third":{"2":3,"3":3,"4":2,"6":2}},"2-6":{"n":3,"third":{"1":1,"4":2}},"5-1":{"n":4,"third":{"2":2,"3":1,"6":1}},"4-1":{"n":3,"third":{"2":2,"3":1}},"5-3":{"n":2,"third":{"1":1,"2":1}},"6-3":{"n":1,"third":{"1":1}},"3-2":{"n":3,"third":{"1":1,"4":2}},"4-3":{"n":3,"third":{"2":1,"5":2}},"4-2":{"n":4,"third":{"5":3,"6":1}},"3-4":{"n":3,"third":{"1":3}},"5-4":{"n":1,"third":{"3":1}},"4-6":{"n":1,"third":{"1":1}},"3-6":{"n":1,"third":{"5":1}},"2-4":{"n":1,"third":{"1":1}},"6-1":{"n":1,"third":{"2":1}},"3-5":{"n":1,"third":{"2":1}}}};
export function wideDiverseFrozen(ranking, stats, raceDate) {
  if (!/^\d{8}$/.test(String(raceDate)) || String(raceDate)<=frozenModel.trainingDate) return null;
  return wideDiverse(ranking, stats, frozenModel.pairs);
}
