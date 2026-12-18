// Offline diagnostics for the morning mode replay. Only the caller can access KV.
// Keep the 3,000/5,000 yen targets tied to the saved selection categories.
import assert from 'node:assert/strict';

const cap = n => Math.min(1, Math.max(-1, n));
const dot = (a,b) => a.reduce((s,v,i) => s + v*b[i], 0);
const sigmoid = x => 1/(1+Math.exp(-x));
const sum = (rows, f) => rows.reduce((n,r) => n + Number(f(r)), 0);
const methods = ['base','mix0','third2000','path2000','head2'];

// Use the same morning card as the rank model. Boxes are proxies for courses.
// Do not use actual entries, the winning order, payout, odds or exhibition.
function raceFeatures(c, venue) {
  const b = c.boats, [one,two,three,four] = b;
  const order = b.slice().sort((a,d) => d.win-a.win || a.b-d.b);
  const [best,next] = order, outside = b.slice(3);
  const diff = (x,y) => cap((x.win-y.win)/2);
  const close = (x,y) => +(Math.abs(x.win-y.win)<=.6);
  const start = (inner,outer) => c.stComplete ? cap((inner.st-outer.st)/.04) : 0;
  const x = [1, one.winR, one.twoR, one.threeR, one.stR, one.motorR,
    diff(one,order.find(t => t.b!==1)), diff(best,next), diff(best,order[2]),
    +(Math.abs(best.b-next.b)===1), +(best.b>=4),
    sum(order.slice(0,3),t=>t.b>=4)/3, close(one,two), close(two,three),
    close(one,two)*close(two,three), diff(four,three), start(one,two),
    start(three,four), Math.max(...outside.map(t=>start(b[t.b-2],t))),
    Math.max(...outside.map(t=>t.motorR)), Math.max(...outside.map(t=>t.stR)),
    +!c.motorComplete,+!c.stComplete];
  if(venue) for(let v=1;v<=24;v++) x.push(+(c.venue===v));
  assert.ok(x.every(Number.isFinite));
  return x;
}

function ridge(train,venue,prior,threshold) {
  const data=train.map(r=>({x:raceFeatures(r.c,venue),y:+(r.payout>=threshold)}));
  const w=Array(data[0].x.length).fill(0);
  w[0]=Math.log(prior/(1-prior));
  for(let k=0;k<300;k++){
    const grad=w.map((a,i)=>i===0 ? 0 : -12*a);
    for(const {x,y} of data){
      const e=y-sigmoid(dot(w,x));
      for(let j=0;j<x.length;j++) grad[j]+=e*x[j];
    }
    for(let j=0;j<w.length;j++) w[j]+=.24*grad[j]/data.length;
  }
  assert.ok(w.every(Number.isFinite));
  return c=>sigmoid(dot(w,raceFeatures(c,venue)));
}

export function fitTail(train,threshold=5000,through='20261213'){
  assert.ok([3000,5000].includes(threshold));
  assert.ok(train.length>=100 && train.every(r=>r.date<=through && Number.isSafeInteger(r.payout) && r.payout>0));
  const prior=sum(train,r=>r.payout>=threshold)/train.length;
  assert.ok(prior>0 && prior<.9);
  return {prior,plain:ridge(train,false,prior,threshold),venue:ridge(train,true,prior,threshold)};
}

// One daily pool per verified union, before filtering pending or excluded races.
// K = actual number originally labelled chaos, including not yet settled picks.
// The strict variant has no quota. No replacement for an excluded/late result.
export function selectTail(pool,model){
  assert.equal(new Set(pool.map(r=>r.id)).size,pool.length);
  assert.ok(pool.every(r=>['upset','chaos'].includes(r.category)));
  const k=sum(pool,r=>r.category==='chaos');
  const flags=new Map(pool.map(r=>[r.id,{original:r.category==='chaos'}]));
  for(const name of ['plain','venue']){
    const ordered=pool.map(({id,c})=>({id,p:model[name](c)}))
      .sort((a,b)=>b.p-a.p||a.id.localeCompare(b.id));
    ordered.forEach(({id,p},i)=>{
      assert.ok(p>=0 && p<=1);
      const f=flags.get(id);
      f[name]=i<k;
      if(name==='venue') f.strict=p>=model.prior+.10;
    });
    assert.equal(sum([...flags.values()],f=>f[name]),k);
  }
  return flags;
}

// Additional third-place terms given a hypothetical ordered pair. Only features
// available in the morning. A small ST gap is a proxy, not evidence of a collision.
export function pathTerms(c,[a,d],b){
  const x=c.boats[a-1], y=c.boats[d-1], z=c.boats[b-1];
  const lo=Math.min(a,d),hi=Math.max(a,d);
  const close=c.stComplete ? Math.max(0,1-Math.abs(x.st-y.st)/.04) : 0;
  const pressure=c.stComplete ? sum(c.boats,t=>t.b!==a&&t.b!==d&&t.b!==b&&
    [x,y].some(u=>Math.abs(u.b-t.b)===1&&Math.abs(u.st-t.st)<=.02))/3 : 0;
  const positions=[+(b===hi+1),+(b===lo-1),+(lo<b&&b<hi),+(b===a+1),+(b===d+1)];
  return positions.flatMap(p=>[p*close,p*pressure,p*+(hi-lo===1),p*z.stR,p*z.motorR]);
}

function stage(set,actual){
  const key=actual.join('');
  if(set.has(key))return 'hit';
  const list=[...set];
  if(list.some(t=>t.startsWith(key.slice(0,2))))return 'third';
  if(list.some(t=>t[0]===key[0]))return 'second';
  return 'first';
}
// Count the first failed prefix exactly once. Reversed pair is a subset
// of second-place failures, never an additional missed race.
function missDetail(rows){
  const byBoat=()=>Array(6).fill(0);
  const head=byBoat(),second=byBoat(),third=byBoat();
  let reversedPair=0,secondAdjacent=0,actualSecondKept=0;
  for(const {tickets:{base},actual} of rows){
    const [a,b,c]=actual;
    switch(stage(base,actual)){
      case 'first':head[a-1]++;break;
      case 'second':
        second[b-1]++;
        reversedPair+=+[...base].some(t=>t.startsWith(''+b+a));
        secondAdjacent+=+(Math.abs(a-b)===1);
        actualSecondKept+=+[...base].some(t=>+t[1]===b);
        break;
      case 'third':third[c-1]++;break;
    }
  }
  return {head,second,third,reversedPair,secondAdjacent,actualSecondKept};
}
function shape([a,d,b]){
  const lo=Math.min(a,d),hi=Math.max(a,d);
  return b===hi+1?'outerNeighbor':b===lo-1?'innerNeighbor':lo<b&&b<hi?'between':'other';
}
function headChanges(rows){
  const changes={modified:0,newWinner:0,newPair:0,newHit:0,lostHit:0,net:0};
  for(const {tickets:{base,head2},actual} of rows){
    const extra=[...head2].filter(t=>!base.has(t));
    assert.ok(extra.length===0||extra.length===2);
    if(!extra.length)continue;
    changes.modified++;
    const before=stage(base,actual),after=stage(head2,actual);
    assert.ok(before==='first'||after!=='first');
    if(before==='first'&&after!=='first'){
      changes.newWinner++;
      if(after!=='second')changes.newPair++;
      if(after==='hit')changes.newHit++;
    }
    if(before==='hit'&&after!=='hit')changes.lostHit++;
  }
  changes.net=changes.newHit-changes.lostHit;
  return changes;
}
function counts(rows){
  const result={n:rows.length};
  for(const m of methods){
    const s={hit:0,first:0,second:0,third:0,gain:0,loss:0};
    for(const r of rows){
      const old=stage(r.tickets.base,r.actual),v=stage(r.tickets[m],r.actual);
      s[v]++;s.gain+=+(old!=='hit'&&v==='hit');s.loss+=+(old==='hit'&&v!=='hit');
    }
    assert.equal(s.hit+s.first+s.second+s.third,rows.length);
    assert.equal(s.hit,(result.base?.hit??s.hit)+s.gain-s.loss);
    result[m]=s;
  }
  return result;
}

const selectors=['original','plain','venue','strict'];
function breakdown(rows){
  const high=rows.filter(r=>r.payout>=5000);
  return {n:rows.length,ge3000:sum(rows,r=>r.payout>=3000),ge5000:high.length,
    hits:methods.map(m=>sum(rows,r=>r.tickets[m].has(r.actual.join('')))),
    highHits:methods.map(m=>sum(high,r=>r.tickets[m].has(r.actual.join(''))))};
}
function selectionReport(rows){
  return Object.fromEntries(selectors.map(k=>{
    const pick=rows.filter(r=>r.flags[k]),rest=rows.filter(r=>!r.flags[k]);
    const movedIn=pick.filter(r=>!r.flags.original), movedOut=rest.filter(r=>r.flags.original);
    return [k,{chaos:breakdown(pick),rest:breakdown(rest),movedIn:movedIn.length,movedOut:movedOut.length,
      newHigh:sum(movedIn,r=>r.payout>=5000),lostHigh:sum(movedOut,r=>r.payout>=5000)}];
  }));
}
export function auditDay(pool,model,print,date){
  const flags=selectTail(pool,model);
  print('QUOTAS',{date,n:pool.length,prior:model.prior,strictMin:model.prior+.10,
    picks:Object.fromEntries(selectors.map(k=>[k,sum([...flags.values()],f=>f[k])]))});
  return flags;
}

export function diagnostics(name,rows,print){
  const union=rows.filter(r=>r.category);
  assert.ok(union.every(r=>r.flags && r.flags.original===(r.category==='chaos')));
  for(const [cohort,group] of Object.entries({all:rows,union,upset:union.filter(r=>!r.flags.original),chaos:union.filter(r=>r.flags.original)})){
    for(const h of [0,2000,3000,5000]){
      const sub=group.filter(r=>r.payout>=h);
      const metrics=counts(sub),change=headChanges(sub);
      assert.equal(metrics.head2.hit-metrics.base.hit,change.net);
      print('STAGES',{name,cohort,h,...metrics,misses:missDetail(sub),change});
    }
  }
  for(const [scope,group] of [['all',rows],['union',union]]){
    const misses=group.filter(r=>stage(r.tickets.base,r.actual)==='third');
    const byPosition=Object.fromEntries(['outerNeighbor','innerNeighbor','between','other'].map(k=>
      [k,breakdown(misses.filter(r=>shape(r.actual)===k))]));
    print('PATHS',{name,scope,methods,misses:misses.length,byPosition});
  }
  print('TAIL',{name,methods,union:breakdown(union),comparison:selectionReport(union)});
  for(const date of new Set(union.map(r=>r.date))){
    print('TAIL_DAY',{date,methods,comparison:selectionReport(union.filter(r=>r.date===date))});
  }
  const venues=[];
  for(let v=1;v<=24;v++){
    const local=rows.filter(r=>r.venue===v),chosen=local.filter(r=>r.category);
    const s=counts(local);
    venues.push({v,n:local.length,base:s.base.hit,thirdMiss:s.base.third,thirdGain:s.third2000.gain,thirdLoss:s.third2000.loss,
      pathGain:s.path2000.gain,pathLoss:s.path2000.loss,union:chosen.length,
      tail:selectors.map(k=>{const a=chosen.filter(r=>r.flags[k]);return [a.length,sum(a,r=>r.payout>=5000)];})});
  }
  print('DETAIL',{name,selectors,venues});
}

export function diagnosticTests(c){
  const actual=[1,3,2];
  for(const [key,value] of [['432','first'],['123','second'],['134','third'],['132','hit']])
    assert.equal(stage(new Set([key]),actual),value);
  const gap=missDetail([{actual,tickets:{base:new Set(['124','314'])}}]);
  assert.equal(gap.reversedPair,1);assert.equal(gap.second[2],1);
  assert.deepEqual([[1,3,4],[4,2,1],[1,3,2],[2,3,6]].map(shape),['outerNeighbor','innerNeighbor','between','other']);
  const train=Array.from({length:100},(_,i)=>({c,date:'20261213',payout:i%3===0?5000:1000}));
  assert.throws(()=>fitTail([...train,{...train[0],date:'20261214'}]));
  const trained=fitTail(train);
  assert.ok(Math.abs(trained.venue(c)-.34)<1e-8);
  const pool=[{id:'1:1',category:'chaos',c},{id:'2:4',category:'upset',c:{...c,venue:2}}];
  const model={prior:.3,plain:()=>.3,venue:r=>r.venue===2 ? .6 : .1};
  const out=selectTail(pool,model);
  assert.deepEqual(out.get('2:4'),{original:false,plain:false,venue:true,strict:true});
  assert.deepEqual(out,selectTail(pool.slice().reverse().map(r=>({...r,actual,payout:99999,excluded:true})),model));
  assert.throws(()=>selectTail([...pool,pool[0]],model));
  assert.equal(selectTail(pool,trained).get('2:4').strict,false);
  const rows=pool.map(({id,category},i)=>({date:'20261217',venue:i+1,category,flags:out.get(id),actual,payout:i?5000:1000,
    tickets:Object.fromEntries(methods.map(m=>[m,new Set([(['base','head2'].includes(m))===!!i?'134':'132'])]))}));
  const table=selectionReport(rows);
  assert.equal(table.venue.newHigh,1);assert.equal(table.venue.lostHigh,0);
  assert.equal(table.original.chaos.ge5000,0);assert.equal(table.venue.chaos.ge5000,1);
  assert.deepEqual(counts(rows).third2000,{hit:1,first:0,second:0,third:1,gain:1,loss:1});
  const swapped={tickets:{base:new Set(['132','124','153']),head2:new Set(['132','314','326'])}};
  assert.deepEqual(headChanges([{...swapped,actual:[3,1,4]},{...swapped,actual:[1,2,4]}]),
    {modified:2,newWinner:1,newPair:1,newHit:1,lostHit:1,net:0});
  diagnostics('fixture',rows,()=>{});
  diagnostics('empty',[],()=>{});
}
