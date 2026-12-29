import {readArchiveIndex} from './axis6-archive-index.mjs';
const methods=new Set(['逃げ','差し','まくり','まくり差し','抜き','恵まれ']);
export function normalizeResult(s){
 const r=s.result;
 if(s.exclusion||r?.verified!==true||!Array.isArray(r.finishOrder)||r.finishOrder.length!==6||new Set(r.finishOrder).size!==6||!r.finishOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6))return null;
 const t=r.raceTraits, rows=t?.rows;
 const valid=t?.verified===true&&Array.isArray(rows)&&rows.length===6&&['boat','course'].every(k=>new Set(rows.map(x=>x[k])).size===6&&rows.every(x=>Number.isInteger(x[k])&&x[k]>=1&&x[k]<=6));
 const method=t?.verified===true&&methods.has(t.kimarite)?t.kimarite:null;
 const players=r.finishOrder.map((boat,i)=>{
 const p=s.players?.[boat], x=valid?rows.find(x=>x.boat===boat):null;
 return {boat,rank:i+1,racerId:/^\d{4}$/.test(String(p?.racerId??''))?String(p.racerId):null,course:x?.course??null,st:Number.isFinite(x?.st)?x.st:null,kimarite:i===0?method:null};
 });
 return {version:1,id:[s.date,s.venue,s.race].join(':'),date:s.date,venue:s.venue,race:s.race,players,kimarite:method,refundStatus:r.refundStatus??null,quality:{identity:players.every(p=>p.racerId!==null),course:!!valid,kimarite:method!==null}};
}
export async function readResultTraits(kv,date){
 const index=await readArchiveIndex(kv,date);
 return Object.values(index.venues).flatMap(v=>Object.values(v.races).map(normalizeResult).filter(Boolean));
}
