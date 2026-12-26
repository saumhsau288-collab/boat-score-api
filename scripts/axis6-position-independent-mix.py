"""Paired retrospective diagnostic; category selection intentionally bypassed."""
import sys,json,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-four-boat.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
def key(date,venue,race):return date,int(venue),int(race)
def compare(joined,export):
    assert export['version']=='axis6_independent_category_export_v1'
    rs=base.races(joined);train=[v for v in rs if v[0]['date']<'20261216']
    predict=base.fit(train);days=defaultdict(list)
    for v in rs:
        d,venue,race=v[0]['raceId'].split(':')
        if not '20261221'<=d<='20261225':continue
        _,q=predict(v)
        weight={o:math.prod(q[i][j] for j,i in enumerate(o))*sum(math.prod(q[i][j+3] for j,i in enumerate(r)) for r in base.REST[o]) for o in base.TRIPLES}
        ranked=sorted(base.TRIPLES,key=lambda o:-weight[o])
        days[d].append((sum(weight[o] for o in ranked[:10])/sum(weight.values()),key(d,venue,race),v,[tuple(i+1 for i in o) for o in ranked]))
    saved={}
    for row in export['records']:
        k=key(row['date'],row['venue'],row['race']);assert k not in saved;saved[k]=row
    cohorts={'all':[], 'daily20':[], 'floor10':[]}
    for day,rows in days.items():
        rows.sort(key=lambda r:(-r[0],r[1]))
        cohorts['all']+=rows;cohorts['daily20']+=rows[:20];cohorts['floor10']+=rows[:max(10,sum(r[0]>=0.7184663031762197 for r in rows))]
    report={}
    for label,rows in cohorts.items():
        stats=defaultdict(Counter);coverage=Counter();perday=defaultdict(Counter)
        for mass,k,v,ranks in rows:
            coverage['archive']+=1
            row=saved.get(k)
            if not row:coverage['no_saved']+=1;continue
            actual=tuple(x['boat'] for x in sorted(v,key=lambda x:x['finish'])[:3])
            if [str(x['id']) for x in v]!=row['identities']:coverage['identity_mismatch']+=1;continue
            if actual!=tuple(row['actual']):coverage['result_mismatch']+=1;continue
            coverage['paired']+=1;coverage['wide_validated']+=row['wide'];perday[k[0]]['paired']+=1
            lists=[list(map(tuple,row[x])) for x in ('main','hole','chaos')]
            assert all(len(x)==len(set(x))==10 for x in lists)
            options={k:(x,0) for k,x in zip(('main10','hole10','chaos10'),lists)}
            options['six_place10']=(ranks[:10],0)
            for quota in [(8,1,1),(7,2,1),(6,2,2),(5,3,2),(4,3,3),(0,5,5)]:
                picks=[]
                for group,n in zip(lists,quota):
                    available=[o for o in group if o not in picks]
                    picks+=available[:n]
                fallback=10-len(picks);picks += [o for o in ranks if o not in picks][:fallback]
                options['+'.join(map(str,quota))]=(picks,fallback)
            for name,(picks,fallback) in options.items():
                assert len(picks)==len(set(picks))==10
                z=stats[name];z['n']+=1;hit=actual in picks;z['hit']+=hit;z['fallback_tickets']+=fallback
                perday[k[0]][name]+=hit
                pay=row.get('payout')
                if isinstance(pay,(int,float)) and math.isfinite(pay) and pay>0:z['payout_n']+=1;z['paid']+=pay if hit else 0
        for z in stats.values():
            z['pct']=round(100*z['hit']/z['n'],2);z['return_pct']=round(z['paid']/(10*z['payout_n']),2) if z['payout_n'] else None
        report[label]={'coverage':coverage,'stats':stats,'perday':perday}
    return {'train':len(train),'dates':['20261221','20261225'],'note':'Forced nonreserve category generation on all matched races; retrospective, archive feature timing not independently verified. No live changes.','exportDays':export['days'],'cohorts':report}
if __name__=='__main__':
    result=compare(sys.argv[1],json.load(open(sys.argv[2])))
    Path(sys.argv[3]).write_text(json.dumps(result,indent=2)+'\n')
    print('INDEPENDENT_MIX '+json.dumps(result))
