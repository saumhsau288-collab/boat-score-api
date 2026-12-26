"""Read-only retrospective paired comparison with explicit identity and result checks."""
import json,sys,itertools,math,importlib.util
from pathlib import Path
from collections import Counter,defaultdict

spec=importlib.util.spec_from_file_location('position_model',Path(__file__).with_name('axis6-position-four-boat.py'))
model=importlib.util.module_from_spec(spec);spec.loader.exec_module(model)
CATEGORIES=('main','hole','chaos')
def valid_orders(rows):
    return isinstance(rows,list) and len(rows)==10 and all(isinstance(o,list) and len(o)==3 and all(type(i) is int and 1<=i<=6 for i in o) and len(set(o))==3 for o in rows) and len({tuple(o) for o in rows})==10

def compare(joined,saved):
    assert saved.get('version')=='axis6_saved_position_export_v1'
    raw=model.races(joined);by=defaultdict(list)
    for v in raw:by[v[0]['date'],v[0]['raceId']].append(v)
    train=[v for v in raw if v[0]['date']<'20261216']
    assert train
    predict=model.fit(train)
    stats={k:Counter() for k in CATEGORIES};records=[];seen=set()
    for row in saved['records']:
        category=row['category'];assert category in stats
        z=stats[category];z['selected']+=1
        date=row['date'];key=(date,category,row['venue'],row['race'])
        assert key not in seen, 'Duplicate saved selection'
        seen.add(key)
        if row['status']!='settled':
            z['status:'+str(row['status'])]+=1;continue
        z['settled']+=1
        assert valid_orders(row.get('saved')), 'Invalid saved ten'
        actual=tuple(row['actual'])
        assert len(actual)==3 and len(set(actual))==3 and all(type(i) is int and 1<=i<=6 for i in actual)
        base_hit=actual in [tuple(o) for o in row['saved']]
        z['saved_hits_all_settled']+=base_hit
        if not '20261221'<=date<='20261225':
            z['outside_test']+=1;continue
        if row.get('identityStatus')!='valid':
            z['missing_identity']+=1;continue
        # Archive race IDs use unpadded race numbers, padded venue numbers.
        candidates=[]
        for (d,rid),values in by.items():
            parts=rid.split(':')
            if d==date and len(parts)==3 and int(parts[1])==int(row['venue']) and int(parts[2])==int(row['race']):
                candidates.extend(values)
        if len(candidates)!=1:
            z['missing_or_duplicate_join']+=1;continue
        v=candidates[0]
        if [str(x['id']) for x in v]!=row['identities']:
            z['identity_mismatch']+=1;continue
        expected=tuple(x['boat'] for x in sorted(v,key=lambda x:x['finish'])[:3])
        if actual!=expected:
            z['result_mismatch']+=1;continue
        p,q=predict(v)
        def score(o):
            upper=math.prod(q[i][j] for j,i in enumerate(o))
            lower=sum(math.prod(q[i][j+3] for j,i in enumerate(r)) for r in model.REST[o])
            return upper*lower
        ranked=sorted(model.TRIPLES,key=lambda o:-score(o))
        picks=[tuple(i+1 for i in o) for o in ranked[:10]]
        assert len(set(picks))==10
        hit=actual in picks
        z['paired']+=1;z['saved_hits']+=base_hit;z['fusion_hits']+=hit
        z['gain']+=hit and not base_hit;z['loss']+=base_hit and not hit
        payout=row.get('payout')
        if type(payout) in (int,float) and math.isfinite(payout) and payout>0:
            z['payout_n']+=1;z['saved_payout_hits']+=base_hit;z['fusion_payout_hits']+=hit
            z['saved_paid']+=payout if base_hit else 0;z['fusion_paid']+=payout if hit else 0
        records.append({'date':date,'venue':row['venue'],'race':row['race'],'category':category,'savedHit':base_hit,'fusionHit':hit,'fusion':[list(o) for o in picks]})
    for z in stats.values():
        assert z['saved_hits']+z['gain']-z['loss']==z['fusion_hits']
        n=z['paired'];pn=z['payout_n']
        z['saved_hit_pct']=100*z['saved_hits']/n if n else None
        z['fusion_hit_pct']=100*z['fusion_hits']/n if n else None
        z['saved_return_pct']=z['saved_paid']/(pn*10) if pn else None
        z['fusion_return_pct']=z['fusion_paid']/(pn*10) if pn else None
    return {'train':len(train),'trainBefore':'20261216','testDates':['20261221','20261225'],'scope':'retrospective; archived predictor timestamps not independently verified as pre-race','days':saved['days'],'stats':stats,'records':records}
if __name__=='__main__':
    report=compare(sys.argv[1],json.load(open(sys.argv[2])))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2)+'\n')
    print('POSITION_SAVED_COMPARISON '+json.dumps({k:v for k,v in report.items() if k!='records'}))
