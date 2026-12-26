import json,sys,itertools,math
from collections import Counter,defaultdict
from pathlib import Path
groups=defaultdict(list)
for r in json.load(open(sys.argv[1])):groups[r["raceId"]].append(r)
races=[sorted(rs,key=lambda r:r["boat"]) for rs in groups.values() if len(rs)==6 and all(r["averageST"] is not None and r["tilt"] is not None for r in rs)]
patterns=[''.join(p) for p in itertools.product('SD',repeat=3)]
def bucket(d,t):return 'D' if d>t else 'S' if d< -t else 'equal'
def features(rs):
    s,d=rs[:3],rs[3:]
    return (bucket(max(x['ability'] for x in d)-max(x['ability'] for x in s),5),bucket(min(x['averageST'] for x in s)-min(x['averageST'] for x in d),.02),str(sum(x['tilt']>0 for x in d)),bucket(rs[2]['averageST']-rs[3]['averageST'],.02))
def actual(rs):return ''.join('S' if r['boat']<=3 else 'D' for r in sorted(rs,key=lambda r:r['finish'])[:3])
def run(train,test):
    modes={'global':(), 'ability':(0,), 'st':(1,), 'tilt':(2,), 'boundary':(3,), 'ability_st':(0,1), 'ability_st_tilt':(0,1,2),'ability_st_boundary':(0,1,3)}
    base=Counter(actual(rs) for rs in train)
    tabs={m:defaultdict(Counter) for m in modes}
    for rs in train:
        f=features(rs)
        for m,ix in modes.items():tabs[m][tuple(f[i] for i in ix)][actual(rs)]+=1
    out={}
    for m,ix in modes.items():
        c=Counter();counts=defaultdict(Counter)
        for rs in test:
            f=features(rs);k=tuple(f[i] for i in ix);p=actual(rs);counts[str(k)][p]+=1
            t=tabs[m][k];prior={x:(base[x]+1)/(len(train)+8) for x in patterns}
            prob={x:(t[x]+30*prior[x])/(sum(t.values())+30) for x in patterns}
            order=sorted(patterns,key=lambda x:(-prob[x],x))
            c['hit1']+=p==order[0];c['hit3']+=p in order[:3];c['logloss']-=math.log(prob[p])
        out[m]={'hit1':c['hit1'],'hit3':c['hit3'],'logloss':c['logloss']/len(test),'counts':counts}
    return {'train':len(train),'test':len(test),'actual':Counter(actual(rs) for rs in test),'modes':out}
report={'early':run([r for r in races if r[0]['date']<'20261211'],[r for r in races if '20261211'<=r[0]['date']<'20261216']),'late':run([r for r in races if r[0]['date']<'20261216'],[r for r in races if r[0]['date']>='20261216'])}
Path(sys.argv[2]).write_text(json.dumps(report))
print('PATTERN_SUMMARY',json.dumps({w:{**{k:v for k,v in a.items() if k!='modes'},'modes':{m:{k:v for k,v in b.items() if k!='counts'} for m,b in a['modes'].items()}} for w,a in report.items()}))
print('PATTERN_COUNTS',json.dumps({m:report['late']['modes'][m]['counts'] for m in ('ability','st','tilt','boundary')}))
