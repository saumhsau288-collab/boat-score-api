import {orders} from './axis6-walkforward-core.mjs';
const fields=['score','course','st','motor'];
const complete=(r,fs)=>Array.isArray(r.boats)&&r.boats.length===6&&r.boats.every(b=>fs.every(f=>f==='course'?Array.isArray(b.course)&&b.course.length===3&&b.course.every(Number.isFinite):Number.isFinite(b[f])));
function features(r,o,fs,venue){
 const by=new Map(r.boats.map(b=>[b.boat,b]));
 return o.flatMap((n,j)=>{const b=by.get(n);return [1,...[1,2,3,4,5,6].map(k=>+(k===n)),...(venue?[...(Array.from({length:24},(_,i)=>i+1).map(k=>+(Number(r.venue)===k&&n===1)))]:[]),...fs.map(f=>f==='score'?b.score/100:f==='course'?b.course[j]/100:f==='st'?(0.2-b.st)*10:b.motor/100)];});
}
function fitModel(train,fs,venue){
 const data=train.filter(r=>complete(r,fs));
 if(!data.length)return ()=>null;
 const samples=data.map(r=>({x:orders.map(o=>features(r,o,fs,venue)),y:orders.findIndex(o=>o.join('-')===r.actual.join('-'))})).filter(s=>s.y>=0);
 const w=Array(samples[0].x[0].length).fill(0);
 const logits=x=>x.map(v=>v.reduce((s,z,i)=>s+z*w[i],0));
 for(let epoch=0;epoch<30;epoch++){
 const g=w.map(()=>0);
 for(const {x,y} of samples){const l=logits(x),m=Math.max(...l),e=l.map(v=>Math.exp(v-m)),sum=e.reduce((a,b)=>a+b,0);for(let i=0;i<w.length;i++){g[i]+=x[y][i];for(let k=0;k<x.length;k++)g[i]-=e[k]/sum*x[k][i];}}
 for(let i=0;i<w.length;i++)w[i]+=.1*(g[i]/samples.length-.02*w[i]);
 }
 return r=>{if(!complete(r,fs))return null;const l=logits(orders.map(o=>features(r,o,fs,venue)));return orders.map((o,i)=>({o,s:l[i],i})).sort((a,b)=>b.s-a.s||a.i-b.i).map(x=>x.o);};
}
export const models={
 M1_score:t=>fitModel(t,['score'],false),
 M2_venue:t=>fitModel(t,['score'],true),
 M4_course:t=>fitModel(t,['score','course'],true),
 M6_st:t=>fitModel(t,['score','course','st'],true),
 M7_motor:t=>fitModel(t,fields,true),
};
