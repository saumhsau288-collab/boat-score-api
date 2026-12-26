"""Retrospective selection of races by pre-result model concentration; fixed 10 orders."""
import sys,json,math,importlib.util,statistics
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-four-boat.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
R=range(6)
def rows(train,test):
    predict=base.fit(train);out=[]
    for v in test:
        p,q=predict(v)
        upper={o:math.prod(q[i][j] for j,i in enumerate(o)) for o in base.TRIPLES}
        weight={o:upper[o]*sum(math.prod(q[i][j+3] for j,i in enumerate(rest)) for rest in base.REST[o]) for o in base.TRIPLES}
        total=sum(weight.values());ranked=sorted(base.TRIPLES,key=lambda o:-weight[o]);rank10=ranked[:10]
        a=sorted([x['ability'] for x in v],reverse=True)
        winner=Counter();podium=Counter();bottom=Counter()
        for o,w in weight.items():
            winner[o[0]]+=w
            for i in o:podium[i]+=w
            for rest in base.REST[o]:
                bottom[tuple(sorted(rest[1:]))]+=upper[o]*math.prod(q[i][j+3] for j,i in enumerate(rest))
        wp=sorted(winner.values(),reverse=True)
        old=sorted(base.TRIPLES,key=lambda o:-math.prod(p[i][j] for j,i in enumerate(o)))[:10]
        feats={'mass10':sum(weight[o] for o in rank10)/total,'winner':wp[0]/total,'winner_gap':(wp[0]-wp[1])/total,
               'bottom2':max(bottom.values())/total,'four_coverage':max(sum(w for o,w in weight.items() if not set(pair).intersection(o))/total for pair in base.PAIRS),
               'ability_spread':a[0]-a[-1],'ability_leader_gap':a[0]-a[1],'ability_3_4_gap':a[2]-a[3],
               'st_spread':max(x['averageST'] for x in v)-min(x['averageST'] for x in v),
               'agree10':len(set(old)&set(rank10))/10,
               'mass10_winner':sum(weight[o] for o in rank10)/total*wp[0]/total}
        actual=tuple(next(i for i in R if v[i]['finish']==j) for j in (1,2,3))
        out.append({'date':v[0]['date'],'id':v[0]['raceId'],'f':feats,'hit':actual in rank10})
    return out
def group(rs):
    by=defaultdict(list)
    for r in rs:by[r['date']].append(r)
    return by
def tally(rs,days):
    n=len(rs);h=sum(r['hit'] for r in rs);counts=Counter(r['date'] for r in rs)
    return {'n':n,'hit':h,'pct':100*h/n if n else None,'avg':n/len(days),'min':min((counts[d] for d in days),default=0),'max':max(counts.values(),default=0),'days':len(days)}
def daily(rs,key,k):
    by=group(rs)
    return [r for v in by.values() for r in sorted(v,key=lambda r:(-r['f'][key],r['id']))[:k]]
def threshold(rs,key,cut,min_n=0):
    out=[]
    for v in group(rs).values():
        ordered=sorted(v,key=lambda r:(-r['f'][key],r['id']))
        n=max(min_n,sum(r['f'][key]>=cut for r in v))
        out.extend(ordered[:n])
    return out
def main():
    rs=base.races(sys.argv[1]);data={}
    for name,start,end in [('early','20261211','20261216'),('late','20261216','99999999')]:
        tr=[v for v in rs if v[0]['date']<start];te=[v for v in rs if start<=v[0]['date']<end]
        data[name]=rows(tr,te)
    early,late=data['early'],data['late']
    assert (len(early),sum(r['hit'] for r in early),len(late),sum(r['hit'] for r in late))==(424,190,976,501)
    features=list(early[0]['f']);report={'baseline':{k:tally(v,group(v)) for k,v in data.items()},'daily':{},'threshold':{}}
    for key in features:
        report['daily'][key]={str(n):{k:tally(daily(v,key,n),group(v)) for k,v in data.items()} for n in (10,20,30,40)}
    # Select feature by early top-20 performance only, and freeze for late evaluation.
    chosen=max(features,key=lambda key:report['daily'][key]['20']['early']['hit'])
    report['selected_feature']=chosen
    # Cutoffs defined entirely by early feature values; compare with and without 10/day floor.
    for key in ('mass10',chosen):
        vals=sorted(r['f'][key] for r in early)
        report['threshold'][key]={}
        for quantile in (.6,.7,.8,.9):
            cut=vals[math.ceil(quantile*len(vals))-1]
            report['threshold'][key][str(quantile)]={'cut':cut,**{str(floor):{k:tally(threshold(v,key,cut,floor),group(v)) for k,v in data.items()} for floor in (0,10)}}
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
    print(json.dumps(report))
if __name__=='__main__':main()
