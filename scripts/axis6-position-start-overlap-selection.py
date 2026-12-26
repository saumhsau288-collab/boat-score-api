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
        f=lists[0]; others=lists[1:]
        r['features']={'mass':mass,'exact':sum(len(set(f)&set(g)) for g in others),'podium':sum(len(set(map(frozenset,f))&set(map(frozenset,g))) for g in others)}
        for j in range(3):
            r['features']['pos'+str(j)]=sum(sum(min(Counter(o[j] for o in f)[b],Counter(o[j] for o in g)[b]) for b in range(1,7)) for g in others)
        ab=sorted((x['ability'] for x in v),reverse=True)
        gaps=[ab[i]-ab[i+1] for i in range(5)]
        side=sum(x['ability'] for x in v[:3])-sum(x['ability'] for x in v[3:])
        r['type']='mixed' if ab[0]-ab[-1]<10 else ('top'+str(gaps.index(max(gaps))+1) if gaps.index(max(gaps))<3 and max(gaps)>=4 else ('inner' if side>=6 else 'outer' if side<=-6 else 'other'))
        r['features']['ability']=max(x['ability'] for x in v)-min(x['ability'] for x in v)
        st=[x['averageST'] for x in v]
        av=[x['ability'] for x in v]
        adj=sum(st[i]-st[i+1]>=.02 for i in range(5))
        align=sum((av[i]-av[j])*(st[j]-st[i])>0 for i in range(6) for j in range(i+1,6))/15
        for name,value in {'adj_safe':1-adj/5,'align':align,'slow_st':sum(st[3:])/3-sum(st[:3])/3,'slow_ability':(sum(av[:3])-sum(av[3:]))/3,'corner_st':st[2]-st[3],'corner_ability':av[3]-av[2]}.items():
            scale=.02 if name.endswith('_st') else 10 if name.endswith('_ability') else 1
            z=max(-1,min(1,value/scale))
            for sign in (1,-1):
                r['features']['st_'+name+('_plus' if sign==1 else '_minus')]=mass*(1+.15*sign*z)
        slow=max(-1,min(1,(sum(st[3:])-sum(st[:3]))/3/.02))
        corner=max(-1,min(1,(av[3]-av[2])/10))
        for pct in (5,10,15,20,25):
            r['features']['slow_width_'+str(pct)]=mass*(1+pct/100*slow)
        for name,z in [('adj',(slow+1-adj/5)/2),('corner',(slow+corner)/2),('both',(slow+corner+1-adj/5)/3)]:
            r['features']['slow_fusion_'+name]=mass*(1+.15*z)
        r['features']['combined']=mass*(1+r['features']['exact']/30)
        r['features']['combined_pos']=mass*(1+sum(r['features']['pos'+str(j)] for j in range(3))/90)
        for ws in [(2,1,1),(1,2,1),(1,1,2),(1,2,2),(0,2,1),(0,1,2),(0,1,1)]:
            r['features']['weighted_'+''.join(map(str,ws))]=mass*(1+sum(ws[j]*r['features']['pos'+str(j)] for j in range(3))/(30*sum(ws)))
    for d,rows in days.items():
        rows.sort(key=lambda r:(-r['mass'],r['key']))
        floor=max(10,sum(r['mass']>=0.7184663031762197 for r in rows))
        for i,r in enumerate(rows):r['top20']=i<20;r['floor10']=i<floor
    return days,coverage,len(train)

def compare(joined,export):
    days,cov,nt=inputs(joined,export)
    train=[r for d,rs in days.items() if d<'20261224' for r in rs if r['joined']]
    test=[r for d,rs in days.items() if d>='20261224' for r in rs if r['joined']]
    def tally(rs):
        n=len(rs); h=sum(r['hits']['quota:10,0,0,0'] for r in rs)
        return dict(n=n,hit=h,pct=round(100*h/n,2) if n else None)
    def select(rs,k,n=None,cut=None):
        by=defaultdict(list)
        for r in rs:by[r['key'][0]].append(r)
        out=[]
        for v in by.values():
            v.sort(key=lambda r:(-r['features'][k],r['key']))
            out+=v[:n if n is not None else max(10,sum(r['features'][k]>=cut for r in v))]
        return out
    report={}
    for limit in (8,10,12,15):
        for r in train+test:
            f=r['features'];f['adaptive_'+str(limit)]=f['weighted_211'] if f['ability']>=limit else f['weighted_012']
    for k in train[0]['features']:
        vals=sorted(r['features'][k] for r in train)
        cut=vals[math.ceil(.8*len(vals))-1]
        report[k]={}
        for n in (10,20,30,40,None):
            report[k][str(n)]={a:tally(select(rs,k,n,cut)) for a,rs in [('train',train),('test',test)]}
        report[k]['cut']=cut
    families=['mass','combined_pos','weighted_211','weighted_121','weighted_112','weighted_012','weighted_011']
    types=sorted(set(r['type'] for r in train+test))
    bytype={}
    for t in types:
        tr=[r for r in train if r['type']==t];te=[r for r in test if r['type']==t]
        bytype[t]={'train_n':len(tr),'test_n':len(te),'scores':{}}
        for k in families:
            bytype[t]['scores'][k]={a:tally(sorted(rs,key=lambda r:(-r['features'][k],r['key']))[:math.ceil(len(rs)*.3)]) for a,rs in [('train',tr),('test',te)]}
    policy={}
    for t in types:
        tr=[r for r in train if r['type']==t]
        policy[t]=max(families,key=lambda k:bytype[t]['scores'][k]['train']['hit']) if len(tr)>=30 else 'mass'
    for r in train+test:
        peers=[x['features'][policy[r['type']]] for x in train if x['type']==r['type']]
        r['features']['type_policy']=sum(x<=r['features'][policy[r['type']]] for x in peers)/max(1,len(peers))
    for k in ['type_policy']:
        cut=sorted(r['features'][k] for r in train)[math.ceil(.8*len(train))-1]
        report[k]={str(n):{a:tally(select(rs,k,n,cut)) for a,rs in [('train',train),('test',test)]} for n in (10,20,30,40,None)}
        report[k]['cut']=cut
    for strength in (10,30,60):
        k='calibrated_'+str(strength)
        for r in train+test:
            pool=[x for x in train if x is not r]
            peers=[x for x in pool if x['type']==r['type']]
            feature=policy[r['type']]
            nearest=sorted(peers,key=lambda x:abs(x['features'][feature]-r['features'][feature]))[:20]
            global_rate=sum(x['hits']['quota:10,0,0,0'] for x in pool)/len(pool)
            r['features'][k]=(sum(x['hits']['quota:10,0,0,0'] for x in nearest)+strength*global_rate)/(len(nearest)+strength)
        cut=sorted(r['features'][k] for r in train)[math.ceil(.8*len(train))-1]
        report[k]={str(n):{a:tally(select(rs,k,n,cut)) for a,rs in [('train',train),('test',test)]} for n in (10,20,30,40,None)}
        report[k]['cut']=cut
    overlap={}
    for n in (10,20,30,40,None):
        overlap[str(n)]={}
        for period,rs in [('train',train),('test',test)]:
            aa=select(rs,'slow_width_20',n,report['slow_width_20']['cut'])
            bb=select(rs,'slow_fusion_corner',n,report['slow_fusion_corner']['cut'])
            ak={r['key'] for r in aa};bk={r['key'] for r in bb}
            groups={'both':ak&bk,'st_only':ak-bk,'corner_only':bk-ak,'union':ak|bk}
            overlap[str(n)][period]={g:tally([r for r in rs if r['key'] in keys]) for g,keys in groups.items()}
    chosen=max(report,key=lambda k:report[k]['20']['train']['hit'])
    return dict(coverage=cov,chosen=chosen,report=report,overlap=overlap,bytype=bytype,policy=policy,note='Paired eligible cohort only; internal historical split; no live changes.')
if __name__=='__main__':
    result=compare(sys.argv[1],json.load(open(sys.argv[2])))
    Path(sys.argv[3]).write_text(json.dumps(result,indent=2))
    print('AGREEMENT_SELECTION '+json.dumps(result))
