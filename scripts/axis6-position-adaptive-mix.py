"""Read-only, chronological comparison of ten unique orders, 3 and 4 generators.
Earlier whole-period results are known; holdout is internal, not prospective.
"""
import sys,json,math,importlib.util,itertools
from pathlib import Path
from collections import Counter,defaultdict
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-four-boat.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
def key(d,v,r):return d,int(v),int(r)
def mix(lists,quota):
    out=[]
    for orders,n in zip(lists,quota):
        out.extend([o for o in orders if o not in out][:n])
    out.extend([o for o in lists[0] if o not in out][:10-len(out)])
    assert len(out)==len(set(out))==10
    return out
def rankmix(lists,weights):
    score=Counter()
    for orders,w in zip(lists,weights):
        for i,o in enumerate(orders[:10]):score[o]+=w/(5+i)
    return sorted(score,key=lambda o:(-score[o],o))[:10]
# Predeclared small families: order fusion, main, hole, chaos.
Q3=[(0,10,0,0),(0,8,1,1),(0,7,2,1),(0,6,2,2),(0,5,3,2),(0,4,3,3),(0,0,5,5),(0,0,10,0),(0,0,0,10)]
Q4=[(10,0,0,0),(9,1,0,0),(8,1,1,0),(8,0,1,1),(7,1,1,1),(6,2,1,1),(5,3,1,1),(5,2,2,1),(4,2,2,2),(2,4,2,2)]
W=[(1,1,1,1),(4,2,1,1),(4,1,1,1),(6,2,1,1),(2,4,1,1),(4,3,2,1)]
def label(prefix,weights):return prefix+':'+','.join(map(str,weights))
F3=[label('quota',x) for x in Q3];F4=[label('quota',x) for x in Q4]+[label('rank',x) for x in W]
def inputs(joined,export):
    assert export['version']=='axis6_independent_category_export_v1'
    raw=base.races(joined);train=[v for v in raw if v[0]['date']<'20261216'];predict=base.fit(train)
    saved={}
    for row in export['records']:
        k=key(row['date'],row['venue'],row['race']);assert k not in saved;saved[k]=row
    days=defaultdict(list); coverage=Counter()
    for v in raw:
        date,venue,race=v[0]['raceId'].split(':')
        if not '20261221'<=date<='20261225':continue
        k=key(date,venue,race);_,q=predict(v)
        weights={o:math.prod(q[i][j] for j,i in enumerate(o))*sum(math.prod(q[i][j+3] for j,i in enumerate(r)) for r in base.REST[o]) for o in base.TRIPLES}
        ordered=sorted(base.TRIPLES,key=lambda o:-weights[o])
        ranks=[tuple(i+1 for i in o) for o in ordered]
        mass=sum(weights[o] for o in ordered[:10])/sum(weights.values())
        actual=tuple(x['boat'] for x in sorted(v,key=lambda x:x['finish'])[:3])
        row=saved.get(k);r={'key':k,'mass':mass,'joined':False};days[date].append(r);coverage['archive']+=1
        if not row:coverage['missing']+=1;continue
        if row['identities']!=[str(x['id']) for x in v]:coverage['identity']+=1;continue
        if actual!=tuple(row['actual']):coverage['result']+=1;continue
        lists=[ranks[:10]]+[list(map(tuple,row[x])) for x in ('main','hole','chaos')]
        assert all(len(x)==len(set(x))==10 for x in lists)
        options={label('quota',q):mix(lists,q) for q in Q3+Q4}
        options.update({label('rank',w):rankmix(lists,w) for w in W})
        assert all(len(p)==len(set(p))==10 for p in options.values())
        # Features determined without official result; concentration and cross-method agreement.
        agree=len(set(lists[0])&set(lists[1]))
        r.update(joined=True,agree=agree,bin=(int(mass>=.65),int(agree>=5)),payout=row['payout'],
                 hits={name:actual in p for name,p in options.items()})
        coverage['paired']+=1
    for d,rows in days.items():
        rows.sort(key=lambda r:(-r['mass'],r['key']))
        floor=max(10,sum(r['mass']>=0.7184663031762197 for r in rows))
        for i,r in enumerate(rows):r['top20']=i<20;r['floor10']=i<floor
    return days,coverage,len(train)
def choose(rows,family):
    # Shrink small subgroup estimates toward pooled accuracy, 40 pseudo-races.
    global_rate={m:sum(r['hits'][m] for r in rows)/len(rows) for m in family}
    global_best=max(family,key=lambda m:global_rate[m])
    groups={}
    for b in itertools.product(range(2),repeat=2):
        rs=[r for r in rows if r['bin']==b]
        m=max(family,key=lambda m:(sum(r['hits'][m] for r in rs)+40*global_rate[m])/(len(rs)+40))
        groups[b]=(m,len(rs))
    return global_best,groups
def tally(rs,choice):
    hits=0;paid=0;pn=0;by=Counter()
    for r in rs:
        m=choice(r);by[m]+=1;hit=r['hits'][m];hits+=hit
        p=r['payout']
        if isinstance(p,(int,float)) and math.isfinite(p) and p>0:pn+=1;paid+=p if hit else 0
    return {'n':len(rs),'hit':hits,'pct':round(100*hits/len(rs),2) if rs else None,'return_pct':round(paid/(10*pn),2) if pn else None,'allocations':by}
def compare(joined,export):
    days,cov,nt=inputs(joined,export)
    train=[r for d,rs in days.items() if d<'20261224' for r in rs if r['joined']]
    test=[r for d,rs in days.items() if d>='20261224' for r in rs if r['joined']]
    assert train and test
    a,g3=choose(train,F3);b,g4=choose(train,F4)
    fixed={
        'main10':label('quota',Q3[0]),'main8_hole1_chaos1':label('quota',Q3[1]),
        'six_place10':label('quota',Q4[0]),'four_7_1_1_1':label('quota',(7,1,1,1)),
        'four_rank_4_2_1_1':label('rank',(4,2,1,1)),
        'trained_fixed3':a,'trained_fixed4':b
    }
    choices={k:(lambda r,m=m:m) for k,m in fixed.items()}
    choices.update(adaptive3=lambda r:g3[r['bin']][0],adaptive4=lambda r:g4[r['bin']][0])
    result={}
    for split,rs in [('calibration',train),('holdout',test)]:
        result[split]={}
        for k,subset in [('all',rs),('daily20',[r for r in rs if r['top20']]),('floor10',[r for r in rs if r['floor10']])]:
            result[split][k]={name:tally(subset,choice) for name,choice in choices.items()}
    return {'featureTrain':nt,'calibrationDates':['20261221','20261223'],'holdoutDates':['20261224','20261225'],
            'note':'Archived predictor timestamps not independently verified; same period previously examined, internal holdout only; forced category generators, no live changes.',
            'coverage':cov,'chosen':fixed,'adaptive3':{str(k):v for k,v in g3.items()},'adaptive4':{str(k):v for k,v in g4.items()},'results':result}
if __name__=='__main__':
    report=compare(sys.argv[1],json.load(open(sys.argv[2])))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2)+'\n')
    print('ADAPTIVE_MIX '+json.dumps(report))
