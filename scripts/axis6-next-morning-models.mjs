// Pure experimental morning models. No KV, network, or live selection side effects.
// Inputs must be verified, frozen morning rows in the normalized audit shape.
const boats=[1,2,3,4,5,6],orders=[];
for(const a of boats)for(const b of boats)for(const c of boats)if(new Set([a,b,c]).size===3)orders.push([a,b,c]);
const key=o=>o.join('-');
const validOrder=o=>Array.isArray(o)&&o.length===3&&new Set(o).size===3&&o.every(b=>boats.includes(b));
const validOrders=(o,n)=>Array.isArray(o)&&o.length===n&&o.every(validOrder)&&new Set(o.map(key)).size===n;
const validRow=r=>r&&/^20\d{6}$/.test(r.date)&&Number.isInteger(r.venue)&&r.venue>=1&&r.venue<=24&&Number.isInteger(r.race)&&r.race>=1&&r.race<=12&&Array.isArray(r.rank)&&r.rank.length===6&&new Set(r.rank).size===6&&r.rank.every(b=>boats.includes(b))&&Array.isArray(r.scores)&&r.scores.length===6&&r.scores.every((v,i)=>Number.isFinite(v)&&v>=0&&(i===0||r.scores[i-1]>=v))&&validOrders(r.main,10)&&validOrders(r.scenario,120)&&typeof r.selected==='boolean'&&(r.avg==null||(Array.isArray(r.avg)&&r.avg.length===6&&r.avg.every(x=>Number.isFinite(x)&&x>0&&x<=.5)));
const id=r=>[r.date,r.venue,r.race].join(':');
const compare=(a,b)=>key(a).localeCompare(key(b));
const band=x=>x<3?'0-3':x<5?'3-5':x<10?'5-10':'10+';
const features=r=>[String(r.rank[0])+':'+band(r.scores[0]-r.scores[1]),String(r.rank.indexOf(1)+1)+':'+band(r.scores[0]-r.scores[1]),r.rank.slice(0,3).sort((a,b)=>a-b).join(''),String(r.venue)];
const sign=(x,t)=>x<-t?'weaker':x>t?'stronger':'similar';
const value=(r,b)=>r.scores[r.rank.indexOf(b)];
const neighbor=(r,b,dir)=>{const c=b+dir;if(!boats.includes(c))return 'edge';return sign(value(r,b)-value(r,c),5)+':'+(r.avg?sign(r.avg[c-1]-r.avg[b-1],.019999):'missing');};
const logit=p=>Math.log(p/(1-p)),sigmoid=x=>1/(1+Math.exp(-x));
function payoutModel(train,threshold){
 const high=r=>r.payout>=threshold, prior=(train.filter(high).length+1)/(train.length+2), freq=Array.from({length:4},()=>new Map());
 for(const r of train)features(r).forEach((f,i)=>{const g=freq[i].get(f)||{n:0,h:0};g.n++;g.h+=Number(high(r));freq[i].set(f,g);});
 return r=>sigmoid(logit(prior)+features(r).reduce((v,f,i)=>{const g=freq[i].get(f);if(!g||g.n<20)return v;return v+(logit((g.h+20*prior)/(g.n+20))-logit(prior))/2;},0));
}
function fit(train){
 const rank=Array.from({length:3},()=>Array(6).fill(1)),lane=Array.from({length:3},()=>Array(6).fill(1)),joint=new Map(),adj=new Map();
 for(const r of train){for(const b of boats){const i=r.rank.indexOf(b),p=r.actual.indexOf(b);for(const [m,k] of [[joint,b+':'+i],[adj,b+':'+neighbor(r,b,-1)+':'+neighbor(r,b,1)]]){const g=m.get(k)||{n:0,p:[0,0,0]};g.n++;if(p>=0)g.p[p]++;m.set(k,g);}}r.actual.forEach((b,p)=>{rank[p][r.rank.indexOf(b)]++;lane[p][b-1]++;});}
 return {rank,lane,joint,adj,n:train.length};
}
export const PAYOUT_SELECTION_START='20270103';
export const PAYOUT_SELECTION_POLICY='payout_top10_ticket_fit_v1';
export const PAYOUT_SELECTION_LIMIT=10;
function payoutPickPlan(r,f,adjacent,n){
 const pRank=(b,p)=>f.rank[p][r.rank.indexOf(b)]/(f.n+6),pLane=(b,p)=>f.lane[p][b-1]/(f.n+6);
 const pJoint=(b,p)=>{const prior=Math.sqrt(pRank(b,p)*pLane(b,p)),g=f.joint.get(b+':'+r.rank.indexOf(b));return g?(g.p[p]+30*prior)/(g.n+30):prior;};
 const pAdj=(b,p)=>{const prior=pJoint(b,p),g=f.adj.get(b+':'+neighbor(r,b,-1)+':'+neighbor(r,b,1));return g&&g.n>=20?prior*Math.sqrt((g.p[p]+30*pLane(b,p))/(g.n+30)/pLane(b,p)):prior;};
 const ranked=orders.map(o=>({o,s:o.reduce((s,b,p)=>s+Math.log(adjacent?pAdj(b,p):pLane(b,p)),0)})).sort((a,b)=>b.s-a.s||compare(a.o,b.o));
 const chosen=ranked.slice(0,n),total=ranked.reduce((v,x)=>v+Math.exp(x.s),0);
 return {orders:chosen.map(x=>x.o.slice()),ticketFit:chosen.reduce((v,x)=>v+Math.exp(x.s),0)/total};
}
function payoutPicks(r,f,adjacent,n){return payoutPickPlan(r,f,adjacent,n).orders;}
function agreement(r,train){
 if(r.selected||[3,4].includes(r.rank[0])||r.scores[0]-r.scores[1]<3||r.scores[0]-r.scores[1]>=5)return null;
 const placement=(t,o)=>Number(o.includes(t.rank[0]))+2*Number(o.includes(t.rank[1])),mask=(t,o)=>t.rank.slice(0,3).reduce((s,b,i)=>s+(o.includes(b)?1<<i:0),0);
 const leader=train.filter(t=>!t.selected&&t.rank[0]===r.rank[0]),pair=leader.filter(t=>t.rank[1]===r.rank[1]),g=t=>t.scores[0]-t.scores[1]<5?0:t.scores[0]-t.scores[1]<10?1:2,layout=t=>t.rank.slice(0,3).sort((a,b)=>a-b).join(''),gap=t=>[0,1,2].map(i=>t.scores[i]-t.scores[i+1]>=5).join(':'),lp=leader.filter(t=>layout(t)===layout(r));
 const model=(m,sizes,pair,local,w)=>{const dist=z=>{const c=sizes.map(()=>1);for(const t of z)c[m(t,t.actual)]++;return c.map(x=>x/(z.length+sizes.length));};const a=dist(leader),b=dist(pair),c=dist(local),p=a.map((v,i)=>(w*v+pair.length*b[i]+local.length*c[i])/(w+pair.length+local.length));const score=o=>{const i=r.main.findIndex(v=>key(v)===key(o));return Math.log(p[m(r,o)]/sizes[m(r,o)])+(i>=0?2-.08*i:0);};return orders.slice().sort((a,b)=>score(b)-score(a)||compare(a,b)).slice(0,6);};
 const K=new Set(model(placement,[24,36,36,24],pair,pair.filter(t=>g(t)===g(r)),20).map(key)),M=new Set(model(mask,[6,18,18,18,18,18,18,6],lp,lp.filter(t=>gap(t)===gap(r)),30).map(key));
 const picks=r.main.slice(0,6).filter(o=>K.has(key(o))&&M.has(key(o)));return picks.length===5?picks.map(o=>o.slice()):null;
}
export function researchMorningPlan(date,history,rows){
 if(!/^20\d{6}$/.test(date)||!Array.isArray(history)||!Array.isArray(rows))throw Error('invalid input');
 // Fail closed: duplicate records or malformed inputs must be resolved upstream, never score on a partial accidental subset.
 const train=history.filter(r=>r?.date<date);
 if(!train.every(r=>validRow(r)&&validOrder(r.actual)&&Number.isSafeInteger(r.payout)&&r.payout>0&&r.status==='settled')||new Set(train.map(id)).size!==train.length)throw Error('invalid verified history');
 if(!rows.every(r=>validRow(r)&&r.date===date)||new Set(rows.map(id)).size!==rows.length)throw Error('invalid current rows');
 const groups={agreement5:[],payout6:[],payout12:[]};
 if(train.length<100)return {date,status:'insufficient_history',trained:train.length,groups};
 const capped=date>=PAYOUT_SELECTION_START,p2=payoutModel(train,2000),p3=payoutModel(train,3000),full=fit(train),hi=fit(train.filter(r=>r.payout>=3000));
 for(const r of rows){const item=(picks,score)=>({venue:r.venue,race:r.race,orders:picks,score});const a=agreement(r,train);if(a)groups.agreement5.push(item(a,null));const q2=p2(r),q3=p3(r);if(q2>=.7)groups.payout6.push(item(payoutPickPlan(r,full,false,6).orders,q2));if(q3>=.5&&hi.n>0){const p=payoutPickPlan(r,hi,true,12);groups.payout12.push({...item(p.orders,q3),...(capped?{ticketFit:p.ticketFit}:{})});}}
 const rank=(a,b)=>(b.score??0)-(a.score??0)||a.venue-b.venue||a.race-b.race;for(const x of Object.values(groups))x.sort(rank);
 if(capped){groups.payout6=groups.payout6.slice(0,PAYOUT_SELECTION_LIMIT);groups.payout12=groups.payout12.sort((a,b)=>b.ticketFit-a.ticketFit||rank(a,b)).slice(0,PAYOUT_SELECTION_LIMIT);}
 return {date,status:'research_only',trained:train.length,trainedHigh:hi.n,...(capped?{payoutSelection:PAYOUT_SELECTION_POLICY}:{}),groups};
}

// Re-rank only the original frozen payout tickets. Never regenerate or substitute a ticket.
export function rankSavedPayoutRevision(date,history,rows,original){
 const train=history.filter(r=>r.date<date),hi=train.filter(r=>r.payout>=3000);
 if(train.length!==original.trained||hi.length!==original.trainedHigh||train.map(r=>r.date).sort().at(-1)!==original.trainingThrough)return null;
 if(!train.every(r=>validRow(r)&&validOrder(r.actual)&&Number.isSafeInteger(r.payout)&&r.payout>0&&r.status==='settled')||new Set(train.map(id)).size!==train.length)return null;
 const source=new Map(rows.map(r=>[r.venue+':'+r.race,r]));if(source.size!==rows.length||!rows.every(validRow))return null;
 const f=fit(train),h=fit(hi),p2=payoutModel(train,2000),p3=payoutModel(train,3000),out={payout6:[],payout12:[]};
 for(const k of ['payout6','payout12'])for(const p of original.groups[k]){
  const r=source.get(p.venue+':'+p.race);if(!r||r.capturedAt!==p.capturedAt||r.deadlineAt!==p.deadlineAt)return null;
  const adj=k==='payout12',q=(adj?p3:p2)(r),plan=payoutPickPlan(r,adj?h:f,adj,adj?12:6);
  if(Math.abs(q-p.score)>1e-12||JSON.stringify(plan.orders)!==JSON.stringify(p.orders))return null;
  out[k].push({...p,...(adj?{ticketFit:plan.ticketFit}:{})});
 }
 const rank=(a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race;
 out.payout6.sort(rank);out.payout12.sort((a,b)=>b.ticketFit-a.ticketFit||rank(a,b));
 return out;
}
