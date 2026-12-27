"""Historical payout-stratified descriptive audit. No live forecasts or writes.
Payout is a realized outcome, never an input to forecasts. Boat numbers are not actual courses.
Ability input is the archived research index; historical acquisition timing is not guaranteed.
"""
import json,sys,math,importlib.util
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-four-boat.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
BANDS=((0,2000),(2000,4000),(4000,6000),(6000,8000),(8000,float('inf')))
LABELS=('under2000','2000_3999','4000_5999','6000_7999','8000plus')
def band(p):
    return next(s for s,(lo,hi) in zip(LABELS,BANDS) if lo<=p<hi)
def pct(n,d):return round(100*n/d,1) if d else None
def ranks(values):
    # Competition ranks: equal values share rank; no arbitrary tie-breaking.
    return [1+sum(y>x for y in values) for x in values]
def tally(rows):
    n=len(rows)
    def freq(fn):
        c=Counter(fn(r) for r in rows)
        return {str(k):{'n':v,'pct':pct(v,n)} for k,v in sorted(c.items())}
    def test(fn):
        h=sum(fn(r) for r in rows);return {'n':h,'pct':pct(h,n)}
    def pos(key):
        return [{str(i):{'n':sum(r[key][j]==i for r in rows),'pct':pct(sum(r[key][j]==i for r in rows),n)} for i in range(1,7)} for j in range(3)]
    def avg(k):return round(sum(r[k] for r in rows)/n,3) if n else None
    return dict(n=n,boat=pos('actual'),abilityRank=pos('ar'),stRank=pos('sr'),
      outerPodium=freq(lambda r:sum(x>=4 for x in r['actual'])),
      firstNotBoat1=test(lambda r:r['actual'][0]!=1),
      topAbilityMissesFirst=test(lambda r:r['ar'][0]!=1),
      topAbilityOutsidePodium=test(lambda r:1 not in r['ar']),
      outerWinner=test(lambda r:r['actual'][0]>=4),
      outerNeighborPodium=test(lambda r:any(i in r['actual'] and i+1 in r['actual'] for i in (4,5))),
      abilitySpread=avg('spread'),outerMinusInnerAbility=avg('abilitySide'),
      outerMinusInnerST=avg('stSide'),boat4Minus3ST=avg('st43'),
      abilityTies=test(lambda r:r['tie']),
      modelHits={k:test(lambda r,k=k:r['hits'][k]) for k in ('six','main','hole','chaos')})
def main(joined,export):
    raw=base.races(joined); train=[v for v in raw if v[0]['date']<'20261216'];assert train
    pred=base.fit(train)
    data=json.load(open(export));assert data['version']=='axis6_independent_category_export_v1'
    idx={}
    for r in data['records']:
        k=(r['date'],r['venue'],r['race']);assert k not in idx;idx[k]=r
    cov=Counter();rows=[];seen=set()
    for v in raw:
        d,venue,race=v[0]['raceId'].split(':');k=(d,int(venue),int(race))
        if not '20261221'<=d<='20261225':continue
        cov['archive']+=1
        if k in seen:raise ValueError('duplicate joined race')
        seen.add(k);r=idx.get(k)
        if r is None:cov['missingExport']+=1;continue
        if r['identities']!=[str(x['id']) for x in v]:cov['identityMismatch']+=1;continue
        a=tuple(x['boat'] for x in sorted(v,key=lambda x:x['finish'])[:3])
        if a!=tuple(r['actual']):cov['resultMismatch']+=1;continue
        p=r['payout']
        if not isinstance(p,int) or p<=0:cov['invalidPayout']+=1;continue
        ab=[x['ability'] for x in v];st=[x['averageST'] for x in v]
        ar=ranks(ab);sr=ranks([-x for x in st])
        _,q=pred(v)
        order=sorted(base.TRIPLES,key=lambda o:-math.prod(q[i][j] for j,i in enumerate(o))*sum(math.prod(q[i][j+3] for j,i in enumerate(rest)) for rest in base.REST[o]))
        six=[tuple(i+1 for i in o) for o in order[:10]]
        opts={'six':six,**{x:list(map(tuple,r[x])) for x in ('main','hole','chaos')}}
        assert all(len(x)==len(set(x))==10 for x in opts.values())
        rows.append(dict(date=d,band=band(p),actual=a,ar=tuple(ar[i-1] for i in a),sr=tuple(sr[i-1] for i in a),
          spread=max(ab)-min(ab),abilitySide=(sum(ab[3:])-sum(ab[:3]))/3,stSide=(sum(st[3:])-sum(st[:3]))/3,st43=st[3]-st[2],tie=len(set(ab))<6,
          hits={x:a in o for x,o in opts.items()}))
        cov['paired']+=1
    assert rows,'No verified paired data'
    splits={'all':rows,'early':[r for r in rows if r['date']<'20261224'],'late':[r for r in rows if r['date']>='20261224']}
    out={'coverage':dict(cov),'train':len(train),'period':'20261221-20261225','byDate':dict(Counter(r['date'] for r in rows)),
         'note':'Historical paired subset; payout is outcome, not prediction feature. Boat number not actual course. Ability ranks share ties. Internal split, not prospective.',
         'splits':{s:{b:tally([r for r in rs if r['band']==b]) for b in LABELS} for s,rs in splits.items()}}
    return out
if __name__=='__main__':
    out=main(sys.argv[1],sys.argv[2]);Path(sys.argv[3]).write_text(json.dumps(out,indent=2))
    print('PAYOUT_COVERAGE '+json.dumps({k:out[k] for k in ('coverage','train','period','byDate')}))
    for split,groups in out['splits'].items():
        for b,r in groups.items():
            print('PAYOUT_BAND '+json.dumps({'split':split,'band':b,'n':r['n'],**{k:r[k] for k in ('firstNotBoat1','topAbilityMissesFirst','topAbilityOutsidePodium','outerWinner','outerPodium','outerNeighborPodium','abilitySpread','outerMinusInnerAbility','outerMinusInnerST','boat4Minus3ST','modelHits')}}))
