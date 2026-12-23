export function neighborPlaceRate(base,ranked,rates,actual,yen){
 if(!Array.isArray(rates)||rates.length!==6||!rates.every(x=>Number.isFinite(x)&&x>=0&&x<=100))return null;
 const key=t=>t.join('-'),hit=ts=>ts.some(t=>key(t)===key(actual));
 const out={base:hit(base),yen};
 for(const threshold of [40,50,60])for(const count of [1,2]){
 const score=t=>t.reduce((s,b,i)=>s+(b>=3?t.reduce((z,c,j)=>z+(i!==j&&Math.abs(b-c)===1&&rates[c-1]>=threshold?rates[c-1]/100:0),0):0),0);
 const a=base.map(t=>t.slice());let changed=0;
 for(const t of ranked.slice().sort((a,b)=>score(b)-score(a))){
 if(changed>=count)break;
 if(a.some(x=>key(x)===key(t)))continue;
 const i=a.findLastIndex(x=>x[0]===t[0]&&score(t)>score(x));
 if(i<0)continue;
 a[i]=t;changed++;
 }
 out[threshold+':'+count]={hit:hit(a),changed};
 }
 return out;
}
