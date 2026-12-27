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
def feature_flags(ab,st):
    # Prespecified from existing research, not selected by realized payouts.
    return {
      'outer_top_ability':max(ab[3:])>max(ab[:3]),
      'outer_fastest_ST':min(st[3:])<min(st[:3]),
      'outer_mean_ST_adv_001':sum(st[:3])-sum(st[3:])>=.03-1e-9,
      'boat4_ST_adv_002':st[2]-st[3]>=.02-1e-9,
      'boat5_ST_adv_002':st[3]-st[4]>=.02-1e-9,
      'boat6_ST_adv_002':st[4]-st[5]>=.02-1e-9,
      'outer_top_ability_and_ST':max(ab[3:])>max(ab[:3]) and min(st[3:])<min(st[:3]),
      'ability_spread_lt10':max(ab)-min(ab)<10,
      'boat1_not_top_ability':ab[0]<max(ab),
    }
def patterns(rows):
    n=len(rows)
    def metric(fn):
        k=sum(fn(r) for r in rows);return {'n':k,'pct':pct(k,n)}
    pairs={}
    for a,b in ((4,5),(4,6),(5,6)):
        pairs[f'{a}-{b}']={'both':metric(lambda r:a in r['actual'] and b in r['actual']),
            'winner_one':metric(lambda r:a in r['actual'] and b in r['actual'] and r['actual'][0] in (a,b)),
            'positions':{f'{j+1}-{k+1}':metric(lambda r,j=j,k=k:{r['actual'][j],r['actual'][k]}=={a,b}) for j,k in ((0,1),(0,2),(1,2))}}
    return {'n':n,'pairs':pairs,'winnerAbilityRank':{str(i):metric(lambda r,i=i:r['ar'][0]==i) for i in range(1,7)},
      'topAbilitySecondOrThird':metric(lambda r:r['ar'][0]!=1 and 1 in r['ar'][1:]),
      'topAbilityFirst':metric(lambda r:r['ar'][0]==1),'topAbilityAbsent':metric(lambda r:1 not in r['ar']),
      'twoOuter':metric(lambda r:sum(b>=4 for b in r['actual'])>=2)}
def associations(rows):
    def stats(rs):
        n=len(rs);h=sum(r['band']=='8000plus' for r in rs);m=sum(r['band'] in ('4000_5999','6000_7999','8000plus') for r in rs)
        return {'n':n,'over4000':m,'over4000pct':pct(m,n),'over8000':h,'over8000pct':pct(h,n)}
    flags=list(rows[0]['flags']) if rows else []
    return {'base':stats(rows),'feature':{k:{'yes':stats([r for r in rows if r['flags'][k]]),'no':stats([r for r in rows if not r['flags'][k]])} for k in flags}}
# Fixed forecast variants, constructed only from pre-race ranks and model scores.
def forecast_variants(ordered,ar,order_mass):
    def take(predicate):
        return [o for o in ordered if predicate(o)][:10]
    def mix(a,b,n=5):
        out=a[:n]
        out.extend([o for o in b if o not in out][:10-len(out)])
        assert len(out)==len(set(out))==10
        return out
    outer=lambda o:o[0]>=4
    two=lambda o:sum(i>=4 for i in o)>=2
    retain=lambda o:ar[o[0]-1]!=1 and any(ar[i-1]==1 for i in o[1:])
    # Competition-rank ties are preserved. All tied-top races cannot meet retain.
    variants={'outer_win':take(outer),'two_outer':take(two),'outer_keep_top':take(lambda o:outer(o) and retain(o)),
        'mixed_outer':mix(ordered,take(lambda o:outer(o) or two(o)))}
    pairs=((4,5),(4,6),(5,6))
    # Each pair is an inclusion condition (the third outer boat remains possible).
    lists={p:take(lambda o,p=p:set(p).issubset(o)) for p in pairs}
    for p,v in lists.items():variants['pair'+''.join(map(str,p))]=v
    # Pair ranking uses only model mass over the pair's best ten orders.
    ranked=sorted(pairs,key=lambda p:(-sum(order_mass[o] for o in lists[p]),p))
    variants['pair_best_mass']=lists[ranked[0]]
    # Compare allocation across all three pairs: 4/3/3 versus no forced pair.
    picks=[]
    for p,n in zip(ranked,(4,3,3)):
        picks.extend([o for o in lists[p] if o not in picks][:n])
    picks.extend([o for o in variants['two_outer'] if o not in picks][:10-len(picks)])
    variants['pair_433']=picks
    variants['exactly_two_outer']=take(lambda o:sum(i>=4 for i in o)==2)
    # Only the winner is filtered; ranks use competition ties, never boat-number tie breaks.
    for n in (1,2):
        variants[f'no_top{n}_win']=take(lambda o,n=n:ar[o[0]-1]>n)
        variants[f'outer_no_top{n}_win']=take(lambda o,n=n:sum(i>=4 for i in o)==2 and ar[o[0]-1]>n)
    # Exactly two outer boats and one inner boat: three mutually exclusive position layouts.
    layouts=[take(lambda o,j=j:sum(i>=4 for i in o)==2 and o[j]<=3) for j in range(3)]
    for i,v in enumerate(layouts):variants['inner_at'+str(i+1)]=v
    for quota in ((4,3,3),(2,4,4),(6,2,2),(3,2,5),(2,2,6)):
        variants['layout_'+''.join(map(str,quota))]=[o for v,n in zip(layouts,quota) for o in v[:n]]
    # Position-adaptive 4/3/3 based only on forecast mass.
    order_idx=sorted(range(3),key=lambda j:(-sum(order_mass[o] for o in layouts[j]),j))
    variants['layout_adaptive433']=[o for j,n in zip(order_idx,(4,3,3)) for o in layouts[j][:n]]
    # Same total point budget, one inner boat restricted to the highest ability among inner boats (ties retained).
    inner_top=min(ar[:3])
    variants['inner_top_ability']=take(lambda o:sum(i>=4 for i in o)==2 and any(i<=3 and ar[i-1]==inner_top for i in o))
    return {k:v for k,v in variants.items() if len(v)==10 and len(set(v))==10}
def replay_stats(rows):
    n=len(rows)
    methods=('six','main','hole','chaos','outer_win','two_outer','outer_keep_top','mixed_outer','pair45','pair46','pair56','pair_best_mass','pair_433','exactly_two_outer','inner_at1','inner_at2','inner_at3','layout_433','layout_244','layout_622','layout_325','layout_226','layout_adaptive433','inner_top_ability')
    result={}
    for m in methods:
        rs=[r for r in rows if m in r['hits']]
        hits=[r for r in rs if r['hits'][m]]
        hi=[r for r in hits if r['band'] in ('2000_3999','4000_5999','6000_7999','8000plus')]
        high4=[r for r in hits if r['band'] in ('4000_5999','6000_7999','8000plus')]
        high8=[r for r in hits if r['band']=='8000plus']
        result[m]={'eligible':len(rs),'hit':len(hits),'hit_pct':pct(len(hits),len(rs)),
                   'hit2000':len(hi),'hit4000':len(high4),'hit8000':len(high8),
                   'hit4000_pct':pct(len(high4),len(rs))}
    return {'n':n,'actual4000':sum(r['band'] in ('4000_5999','6000_7999','8000plus') for r in rows),'actualLayouts':{str(j+1):sum(sum(i>=4 for i in r['actual'])==2 and r['actual'][j]<=3 for r in rows) for j in range(3)},'methods':result}
def replay(rows):
    # Same selected cohorts across methods, fixed prior to reading actuals.
    # Ranking is scenario mass, not a calibrated payout probability.
    groups={'all':rows,'outer_gate':[r for r in rows if r['flags']['outer_top_ability_and_ST']]}
    for n in (5,10):
        rs=groups['outer_gate'];by=defaultdict(list)
        for r in rs:by[r['date']].append(r)
        groups[f'outer_gate_top{n}']=[r for day in sorted(by) for r in sorted(by[day],key=lambda r:(-r['outerMass'],r['key']))[:n]]
    return {k:replay_stats(v) for k,v in groups.items()}
def selection_replay(rows):
    # Lock ticket generator to exactly_two_outer (10 unique orders).
    # Rank before outcomes; keep dates and point budget identical.
    out={}
    for cohort,rs in (('all',rows),('gate',[r for r in rows if r['flags']['outer_top_ability_and_ST']])):
        by=defaultdict(list)
        for r in rs:by[r['date']].append(r)
        for score in ('outerMass','scenarioMass','ticketMass','conditionalMass','jointMass','ticketST','ticketAbility'):
            for limit in (5,10):
                chosen=[r for d in sorted(by) for r in sorted(by[d],key=lambda r:(-r['selection'][score],r['key']))[:limit]]
                hit=[r for r in chosen if r['hits']['exactly_two_outer']]
                high=lambda r:r['band'] in ('4000_5999','6000_7999','8000plus')
                out[f'{cohort}:{score}:top{limit}']={'n':len(chosen),'hit':len(hit),
                    'actual4000':sum(high(r) for r in chosen),
                    'hit2000':sum(r['band']!='under2000' for r in hit),
                    'hit4000':sum(high(r) for r in hit),
                    'hit8000':sum(r['band']=='8000plus' for r in hit)}
    return out
def winner_exclusion(rows):
    # Same daily selection independent of the candidate winner rule.
    groups={'all':rows,'gate':[r for r in rows if r['flags']['outer_top_ability_and_ST']]}
    by=defaultdict(list)
    for r in groups['gate']:by[r['date']].append(r)
    for n in (5,10):
        groups[f'gate_top{n}']=[r for day in sorted(by) for r in sorted(by[day],key=lambda r:(-r['outerMass'],r['key']))[:n]]
    result={}
    methods=('six','no_top1_win','no_top2_win','exactly_two_outer','outer_no_top1_win','outer_no_top2_win')
    for name,rs in groups.items():
        # Shared eligibility ensures exact 10 unique orders for all variants.
        common=[r for r in rs if all(m in r['hits'] for m in methods)]
        out={}
        for m in methods:
            hit=[r for r in common if r['hits'][m]]
            out[m]=dict(hit=len(hit),hit2000=sum(r['payout']>=2000 for r in hit),
                hit4000=sum(r['payout']>=4000 for r in hit),hit8000=sum(r['payout']>=8000 for r in hit),
                return_pct=pct(sum(r['payout'] for r in hit),1000*len(common)))
        result[name]=dict(n=len(common),excluded=len(rs)-len(common),actual_top1_win=sum(r['ar'][0]==1 for r in common),
            actual_top2_win=sum(r['ar'][0]<=2 for r in common),methods=out)
    return result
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
        weights={o:math.prod(q[i][j] for j,i in enumerate(o))*sum(math.prod(q[i][j+3] for j,i in enumerate(rest)) for rest in base.REST[o]) for o in base.TRIPLES}
        order=sorted(base.TRIPLES,key=lambda o:-weights[o])
        ranked=[tuple(i+1 for i in o) for o in order]
        six=ranked[:10]
        mass=sum(weights[o] for o in order if o[0]>=3 and sum(i>=3 for i in o)>=2)/sum(weights.values())
        opts={'six':six,**{x:list(map(tuple,r[x])) for x in ('main','hole','chaos')},**forecast_variants(ranked,ar,{tuple(i+1 for i in o):weights[o] for o in order})}
        assert all(len(x)==len(set(x))==10 for x in opts.values())
        total=sum(weights.values())
        scenario=sum(weights[o] for o in order if sum(i>=3 for i in o)==2)/total
        ticket=sum(weights[tuple(i-1 for i in o)] for o in opts['exactly_two_outer'])/total
        selection=dict(outerMass=mass,scenarioMass=scenario,ticketMass=ticket,
          conditionalMass=ticket/scenario if scenario else 0,
          jointMass=ticket*mass,
          ticketST=ticket*(1+max(0,min(st[:3])-min(st[3:]))/.02),
          ticketAbility=ticket*(1+max(0,max(ab[3:])-max(ab[:3]))/10))
        rows.append(dict(date=d,key=k,outerMass=mass,selection=selection,payout=p,band=band(p),actual=a,ar=tuple(ar[i-1] for i in a),sr=tuple(sr[i-1] for i in a),
          flags=feature_flags(ab,st),spread=max(ab)-min(ab),abilitySide=(sum(ab[3:])-sum(ab[:3]))/3,stSide=(sum(st[3:])-sum(st[:3]))/3,st43=st[3]-st[2],tie=len(set(ab))<6,
          hits={x:a in o for x,o in opts.items()}))
        cov['paired']+=1
    assert rows,'No verified paired data'
    splits={'all':rows,'early':[r for r in rows if r['date']<'20261224'],'late':[r for r in rows if r['date']>='20261224']}
    out={'coverage':dict(cov),'train':len(train),'period':'20261221-20261225','byDate':dict(Counter(r['date'] for r in rows)),
         'note':'Historical paired subset; payout is outcome, not prediction feature. Boat number not actual course. Ability ranks share ties. Internal split, not prospective.',
         'splits':{s:{b:tally([r for r in rs if r['band']==b]) for b in LABELS} for s,rs in splits.items()},
         'patterns':{s:{b:patterns([r for r in rs if r['band']==b]) for b in LABELS} for s,rs in splits.items()},
         'associations':{s:associations(rs) for s,rs in splits.items()},'replay':{s:replay(rs) for s,rs in splits.items()},'selection':{s:selection_replay(rs) for s,rs in splits.items()},'winnerExclusion':{s:winner_exclusion(rs) for s,rs in splits.items()}}
    return out
if __name__=='__main__':
    out=main(sys.argv[1],sys.argv[2]);Path(sys.argv[3]).write_text(json.dumps(out,indent=2))
    print('PAYOUT_COVERAGE '+json.dumps({k:out[k] for k in ('coverage','train','period','byDate')}))
    for split,groups in out['splits'].items():
        for b,r in groups.items():
            print('PAYOUT_BAND '+json.dumps({'split':split,'band':b,'n':r['n'],**{k:r[k] for k in ('firstNotBoat1','topAbilityMissesFirst','topAbilityOutsidePodium','outerWinner','outerPodium','outerNeighborPodium','abilitySpread','outerMinusInnerAbility','outerMinusInnerST','boat4Minus3ST','modelHits')}}))
    for split,groups in out['patterns'].items():
        for b,r in groups.items():
            print('PAYOUT_PATTERN '+json.dumps({'split':split,'band':b,'n':r['n'],'pairs':{k:v['both'] for k,v in r['pairs'].items()},'topAbilitySecondOrThird':r['topAbilitySecondOrThird'],'topAbilityFirst':r['topAbilityFirst'],'topAbilityAbsent':r['topAbilityAbsent'],'winnerAbilityRank':r['winnerAbilityRank']}))
    for split,r in out['associations'].items():
        print('PAYOUT_ASSOC '+json.dumps({'split':split,**r}))
    for split,groups in out['replay'].items():
        for group,r in groups.items():
            print('PAYOUT_REPLAY '+json.dumps({'split':split,'group':group,**r}))
    for split,rows in out['selection'].items():
        print('PAYOUT_SELECT '+json.dumps({'split':split,'rows':rows}))
    for split,rows in out['winnerExclusion'].items():
        print('PAYOUT_EXCLUDE '+json.dumps({'split':split,'rows':rows}))
