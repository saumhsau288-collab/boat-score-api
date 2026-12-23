export function neighborReplay(base,ranked,actual,yen){
 const key=t=>t.join('-'),hit=ts=>ts.some(t=>key(t)===key(actual));
 const score=t=>t[0]>=3?Number(Math.abs(t[0]-t[1])===1)+Number(Math.abs(t[0]-t[2])===1):0;
 const out={base:hit(base),yen};
 for(const n of [1,2,3]){
 const a=base.map(t=>t.slice()),heads=new Set(base.map(t=>t[0]));
 const candidates=ranked.filter(t=>heads.has(t[0])&&score(t)>0).sort((a,b)=>score(b)-score(a));
 let changed=0;
 for(const t of candidates){
 if(changed>=n)break;
 if(a.some(x=>key(x)===key(t)))continue;
 const i=a.findLastIndex(x=>x[0]===t[0]&&score(x)<score(t));
 if(i<0)continue;
 a[i]=t;changed++;
 }
 out[n]={hit:hit(a),changed};
 }
 return out;
}
