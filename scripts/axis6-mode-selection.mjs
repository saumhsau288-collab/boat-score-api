// Offline race screening. These functions never see actual finishes at decision time.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const methods={upset:'mix0',chaos:'third2000'};
const bands={upset:3000,chaos:5000};
const modes=Object.keys(methods);
const count=(a,f)=>a.reduce((n,r)=>n+Number(f(r)),0);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const modeMap=f=>Object.fromEntries(modes.map(k=>[k,f(k)]));
const isUnit=x=>Number.isFinite(x)&&x>=0&&x<=1;
export const cutoff=Date.parse('2026-12-18T12:30:00+09:00');

// Mass assigned to the actual ten proposed triples, once under all outcomes,
// and once conditional on the payout band. The product is a ranking score.
// Fitting the two parts separately does not guarantee calibrated probabilities.
export function fitScores(c,{tickets,masses},tail){
  return modeMap(k=>{
    const set=tickets[methods[k]],h=bands[k];
    assert.equal(set.size,10);
    const covered=m=>count([...set],x=>Math.exp(m.get(x)));
    const cover=covered(masses[0]),within=covered(masses[h]),chance=tail[h].venue(c);
    assert.ok([cover,within,chance].every(isUnit));
    return {cover,joint:chance*within,chance};
  });
}

// Nearest rank, using all usable morning cards regardless of later settlement.
// The calibration rows contain only dates and pre-race scores.
export function calibrate(rows,tails){
  const dates=['20261214','20261215'];
  assert.ok(dates.every(d=>rows.some(r=>r.date===d))&&rows.every(r=>dates.includes(r.date)));
  return modeMap(k=>{
    const quantile=(field,q)=>{
      const sorted=rows.map(r=>r.scores[k][field]).sort((a,b)=>a-b);
      assert.ok(sorted.every(x=>isUnit(x)&&x>0));
      return sorted[Math.ceil(q*sorted.length)-1];
    };
    const prior=tails[bands[k]].prior;
    assert.ok(prior>0&&prior<1);
    return {cover:quantile('cover',.5),strict:quantile('cover',.75),joint:quantile('joint',.5),prior};
  });
}

const wideRules=['both','target'];
function qualify(s,t){
  const cover=s.cover>=t.cover,joint=s.joint>=t.joint;
  return {all:true,cover,strict:s.cover>=t.strict,joint,both:cover&&joint,target:joint&&s.chance>=t.prior};
}
// Test the original assignment and separate, mutually exclusive re-selections.
// Resolve ties with relative score against the mode's own reference median.
// Never top up the list, even when no cards qualify or a result is void.
export function assign(scores,limits,category,eligible){
  assert.ok(category===null||modes.includes(category));
  const gates=modeMap(k=>qualify(scores[k],limits[k]));
  const wide={};
  for(const rule of wideRules){
    const choices=modes.filter(k=>eligible&&gates[k][rule]);
    const lift=k=>scores[k].joint/limits[k].joint;
    wide[rule]=choices.sort((a,b)=>lift(b)-lift(a))[0]??null;
  }
  return {saved:category?gates[category]:{},wide};
}

// Hash just the inputs needed to audit the picks and their assignments.
// Only aggregate counts and digests leave the job.
export function lockDay(date,rows,print){
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  const digest=a=>hash(a.map(r=>[date,r.id,r.deadline,r.category,r.eligible,r.decision,
    ...['base',...Object.values(methods)].map(k=>[...r.tickets[k]].sort())]).sort((a,b)=>a[1].localeCompare(b[1])));
  const later=rows.filter(r=>r.deadline>=cutoff);
  print('LOCK',{date,scored:rows.length,eligible:count(rows,r=>r.eligible),
    original:count(rows,r=>!!r.category),hash:digest(rows),later:later.length,laterHash:digest(later)});
}

function tally(rows,k){
  const used=rows.filter(r=>r.status==='settled');
  const match=(r,m)=>r.tickets[m].has(r.actual.join(''));
  const current=r=>match(r,'base'),method=r=>match(r,methods[k]);
  const high=used.filter(r=>r.payout>=bands[k]);
  const excluded=count(rows,r=>r.status==='excluded');
  const n=used.length,base=count(used,current),hits=count(used,method);
  const added=count(used,r=>!current(r)&&method(r)),lost=count(used,r=>current(r)&&!method(r));
  assert.equal(base+added-lost,hits);
  return {picked:rows.length,n,excluded,waiting:rows.length-n-excluded,base,hits,added,lost,
    other:count(used,r=>match(r,methods[k==='upset'?'chaos':'upset'])),
    high:high.length,baseHigh:count(high,current),hitHigh:count(high,method)};
}
export function reportFit(rows,print){
  const dates=[...new Set(rows.map(r=>r.date))].sort();
  const periods=[['dec16_17',rows.filter(r=>r.date<='20261217')],
    ...dates.map(date=>[date,rows.filter(r=>r.date===date)])];
  if(dates.includes('20261218'))periods.push(['dec18_later',rows.filter(r=>r.date==='20261218'&&r.deadline>=cutoff)]);
  for(const [period,group] of periods){
    for(const k of modes){
      const saved=group.filter(r=>r.category===k);
      const pool=group.filter(r=>r.eligible);
      const filters={},wide={};
      for(const rule of ['all','cover','strict','joint','both','target']){
        const picked=saved.filter(r=>r.decision.saved[rule]);
        filters[rule]=tally(picked,k);
      }
      for(const rule of wideRules){
        const picked=pool.filter(r=>r.decision.wide[rule]===k);
        const kept=picked.filter(r=>r.category===k);
        wide[rule]={...tally(picked,k),kept:tally(kept,k),outside:tally(picked.filter(r=>!r.category),k)};
      }
      print('SCREEN',{period,mode:k,filters,pool:tally(pool,k),wide});
      if(period==='dec16_17'){
        const summary=a=>{
          const v=tally(a,k);
          return [v.n,v.hits,v.high,v.hitHigh];
        };
        const byVenue=Array.from({length:24},(_,i)=>{
          const original=saved.filter(r=>r.venue===i+1),local=pool.filter(r=>r.venue===i+1);
          return [i+1,summary(original),summary(original.filter(r=>r.decision.saved.both)),
            ...wideRules.map(rule=>summary(local.filter(r=>r.decision.wide[rule]===k)))];
        });
        print('SCREEN_VENUE',{period,mode:k,groups:['original','savedBoth',...wideRules],byVenue});
      }
    }
    for(const rule of wideRules){
      assert.ok(group.every(r=>!r.decision.wide[rule]||r.eligible));
    }
  }
}


// Chosen after observing Dec 16-17 in run 50213893303. This period is
// exploratory. Do not search for cutoffs or change tickets here.
export function summarizePair(rows,print){
  const inScope=rows.filter(r=>r.category);
  const keep=r=>r.decision.saved[r.category==='upset'?'target':'cover'];
  const fields=['picked','n','excluded','waiting','base','hits','added','lost','other','high','baseHigh','hitHigh'];
  function combined(group){
    const parts=modes.map(k=>tally(group.filter(r=>r.category===k),k));
    return Object.fromEntries(fields.map(f=>[f,count(parts,r=>r[f])]));
  }
  function split(group){
    const result={all:combined(group),kept:combined(group.filter(keep)),dropped:combined(group.filter(r=>!keep(r)))};
    for(const f of fields)assert.equal(result.all[f],result.kept[f]+result.dropped[f]);
    return result;
  }
  function positions(group){
    const counts={first:0,second:0,third:0,hit:0};
    for(const r of group){
      if(r.status!=='settled')continue;
      const outcome=r.actual.join(''),t=r.tickets[methods[r.category]];
      if(t.has(outcome))counts.hit++;
      else if([...t].some(k=>k.startsWith(outcome.slice(0,2))))counts.third++;
      else if([...t].some(k=>k.startsWith(outcome[0])))counts.second++;
      else counts.first++;
    }
    assert.equal(counts.hit,combined(group).hits);
    return counts;
  }
  const earlier=inScope.filter(r=>r.date<='20261217');
  const periods=[['dec16_17',earlier]];
  for(const date of new Set(inScope.map(r=>r.date)))periods.push([date,inScope.filter(r=>r.date===date)]);
  periods.push(['dec18_later',inScope.filter(r=>r.date==='20261218'&&r.deadline>=cutoff)]);
  for(const [period,group] of periods){
    print('PAIR',{period,...split(group),byMode:modeMap(k=>{
      const a=group.filter(r=>r.category===k);
      return {kept:positions(a.filter(keep)),dropped:positions(a.filter(r=>!keep(r)))};
    })});
  }
  // Removing each observed venue in turn measures concentration only. The
  // trained model, fixed thresholds and all classifications remain unchanged.
  for(const mode of [...modes,'combined']){
    const group=earlier.filter(r=>mode==='combined'||r.category===mode);
    const venues=[...new Set(group.map(r=>r.venue))].sort((a,b)=>a-b);
    const sample=t=>[t.n,t.hits,t.high,t.hitHigh];
    const byVenue=venues.map(venue=>{
      const local=split(group.filter(r=>r.venue===venue));
      const rest=split(group.filter(r=>r.venue!==venue));
      return [venue,sample(local.all),sample(local.kept),sample(rest.all),sample(rest.kept)];
    });
    print('PAIR_VENUES',{mode,byVenue});
  }
}

export function screeningTests(){
  const dist=new Map(Array.from({length:120},(_,i)=>[String(i),Math.log(1/120)]));
  const ten=new Set([...dist.keys()].slice(0,10));
  const tails={3000:{venue:()=>.4,prior:.4},5000:{venue:()=>.3,prior:.3}};
  const pred={tickets:{mix0:ten,third2000:ten},masses:{0:dist,3000:dist,5000:dist}};
  const scores=fitScores({},pred,tails);
  assert.ok(Math.abs(scores.upset.cover-1/12)<1e-9&&Math.abs(scores.chaos.joint-.3/12)<1e-9);
  const ref=['20261214','20261215'].map(date=>({date,scores}));
  const limits=calibrate(ref,tails);
  assert.throws(()=>calibrate([...ref,{date:'20261216',scores}],tails));
  const a=assign(scores,limits,'upset',true);
  assert.equal(a.wide.both,'upset');assert.ok(a.saved.strict&&a.saved.target);
  const alternative={...scores,chaos:{...scores.chaos,joint:.1}};
  assert.equal(assign(alternative,limits,null,true).wide.target,'chaos');
  assert.deepEqual(assign(alternative,limits,null,false).wide,{both:null,target:null});
  const weak=modeMap(()=>({cover:0,joint:0,chance:1}));
  assert.deepEqual(assign(weak,limits,'chaos',true).wide,{both:null,target:null});
  assert.deepEqual(assign({...scores,payout:8000,actual:[1,2,3]},limits,'upset',true),a);
  const tickets={base:new Set(['321']),mix0:new Set(['123']),third2000:new Set(['213'])};
  const rows=['settled','excluded','pending','settled'].map((status,i)=>({
    date:'20261217',id:'1:'+i,deadline:cutoff-1,category:'upset',decision:a,eligible:true,tickets,
    status,actual:i?[3,2,1]:[1,2,3],payout:i?1000:3000}));
  assert.deepEqual(tally(rows,'upset'),{picked:4,n:2,excluded:1,waiting:1,base:1,hits:1,added:1,lost:1,
    other:0,high:1,baseHigh:0,hitHigh:1});
  const log=[];
  const save=(_,s)=>log.push(s);
  lockDay('20261217',rows,save);
  lockDay('20261217',rows.slice().reverse().map(r=>({...r,status:'pending',actual:null,payout:0})),save);
  assert.deepEqual(log[0],log[1]);
  assert.throws(()=>lockDay('20261217',rows.concat(rows[0]),save));
  const test=rows.map((r,i)=>({...r,venue:i+1,decision:assign(i?weak:scores,limits,'upset',true)}));
  summarizePair(test,(name,s)=>{
    if(name==='PAIR'&&s.period==='dec16_17'){
      assert.equal(s.kept.hits,1);assert.equal(s.kept.hitHigh,1);
      assert.equal(s.dropped.hits,0);assert.equal(s.dropped.picked,3);
    }
  });
  reportFit(rows,(name,s)=>{if(name==='SCREEN')assert.equal(s.wide.target.picked,s.mode==='upset'?4:0);});
}
