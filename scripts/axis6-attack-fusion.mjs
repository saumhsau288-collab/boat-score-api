// Research candidate: prior-day verified makurizashi winner evidence only.
export function attackFusion(base, ranking, racers, history, date, category, allowed=()=>true){
 const valid=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 if(!['single','combined'].includes(category)||!Array.isArray(base)||base.length!==10||!base.every(valid)||new Set(base.map(String)).size!==10||!Array.isArray(ranking)||!Array.isArray(racers)||!Array.isArray(history)||typeof date!=='string')return base;
 const counts=new Map(),seen=new Set();
 for(const r of history){
 if(!r||typeof r.date!=='string'||r.date>=date||r.verified!==true||r.refundStatus!=='none'||r.raceTraits?.kimarite!=='まくり差し')continue;
 const key=[r.date,r.venue,r.race].join(':');if(seen.has(key))continue;seen.add(key);
 const id=r.racerIdentities?.find(x=>x.boat===r.finishOrder?.[0])?.racerId;
 if(id!=null)counts.set(String(id),(counts.get(String(id))||0)+1);
 }
 const candidates=racers.filter(x=>Number.isInteger(x.boat)&&x.boat>=2&&x.boat<=6&&counts.has(String(x.racerId))).sort((a,b)=>counts.get(String(b.racerId))-counts.get(String(a.racerId))||a.boat-b.boat);
 if(!candidates.length)return base;
 const axis=candidates[0].boat,used=new Set(base.map(String)),extra=[];
 for(const o of ranking){if(valid(o)&&o.slice(0,2).includes(axis)&&!used.has(String(o))&&allowed(o)){extra.push(o);used.add(String(o));if(extra.length===3)break;}}
 return extra.length===3?[...base.slice(0,7),...extra]:base;
}
