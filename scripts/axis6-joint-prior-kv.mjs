import {axisJointAttackHistory} from './axis6-joint-attack-history.mjs';
// Caller supplies the existing MORNING_KV binding. No writes or current-day reads.
export async function axisJointPriorFromKV(kv,date,start='20261115'){
 const parse=d=>{if(!/^\d{8}$/.test(d))throw Error('invalid date');const t=new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00Z');if(!Number.isFinite(+t)||t.toISOString().slice(0,10).replace(/-/g,'')!==d)throw Error('invalid date');return t;};
 const end=parse(date),first=parse(start);
 if(!kv||typeof kv.get!=='function'||first>=end)return null;
 const days=[];
 for(let t=new Date(first);t<end;t.setUTCDate(t.getUTCDate()+1)){
  const day=t.toISOString().slice(0,10).replace(/-/g,'');
  const [m,a]=await Promise.all([kv.get('morning:'+day),kv.get('result-archive:v1:'+day)]);
  const state=typeof m==='string'?JSON.parse(m):m,archive=typeof a==='string'?JSON.parse(a):a;
  if(state&&state.date!==day)throw Error('morning date mismatch '+day);
  if(archive?.date&&archive.date!==day)throw Error('archive date mismatch '+day);
  days.push({date:day,state,archive});
 }
 const prior=axisJointAttackHistory(days,date);
 return prior?{version:'axis6_joint_prior_v1',date,start,prior,coverage:days.filter(x=>Array.isArray(x.state?.records)&&x.archive).length}:null;
}
