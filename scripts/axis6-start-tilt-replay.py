import json,sys,math,itertools
from collections import defaultdict,Counter
from pathlib import Path
rows=json.load(open(sys.argv[1])); groups=defaultdict(list)
for r in rows:groups[r["raceId"]].append(r)
orders=list(itertools.permutations(range(6),3))
def smooth(c,p):return [(c[j+1]+30*p[j])/(sum(c.values())+30) for j in range(4)]
def diff(x,y,t):
    d=round(x-y,4)
    return "fast" if d < -t else "slow" if d > t else "equal"
def features(rs,t):
    out=[]
    for i,r in enumerate(rs):
        b=r["boat"];lo=1+sum(x["ability"]>r["ability"] for x in rs);hi=sum(x["ability"]>=r["ability"] for x in rs)
        base=(b,lo,hi);v=r["averageST"]
        inner=diff(v,rs[i-1]["averageST"],t) if i else "none"
        outer=diff(v,rs[i+1]["averageST"],t) if i<5 else "none"
        tilt=("positive" if r["tilt"]>0 else "zero" if r["tilt"]==0 else "negative") if b>=4 else "slow"
        out.append([base,base+(inner,),base+(outer,),base+(inner,outer),base+(tilt,),base+(inner,outer,tilt)])
    return out
report={}
for t in [.01,.02,.03,.05]:
    races=[sorted(rs,key=lambda r:r["boat"]) for rs in groups.values() if len(rs)==6 and all(r["averageST"] is not None and r["tilt"] is not None for r in rs)]
    train=[rs for rs in races if rs[0]["date"]<"20261216"];test=[rs for rs in races if rs[0]["date"]>="20261216"]
    tabs=[defaultdict(Counter) for _ in range(6)];globalc=Counter()
    for rs in train:
        for r,ks in zip(rs,features(rs,t)):
            f=min(r["finish"],4);globalc[f]+=1
            for tab,k in zip(tabs,ks):tab[k][f]+=1
    stats=[Counter() for _ in tabs]
    for rs in test:
        probs=[]
        for ks in features(rs,t):
            p=smooth(tabs[0][ks[0]],smooth(globalc,[.25]*4))
            probs.append([p]+[smooth(tabs[i][ks[i]],p) for i in range(1,6)])
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        for i,c in enumerate(stats):
            ranked=sorted(orders,key=lambda o:(-sum(math.log(probs[b][i][j]) for j,b in enumerate(o)),o))
            rank=ranked.index(actual)+1;c["hit10"]+=rank<=10;c["hit1"]+=rank==1;c["rankSum"]+=rank
            for j in range(3):c["place"+str(j+1)]+=ranked[0][j]==actual[j]
    report[str(t)]={"train":len(train),"test":len(test),"modes":{k:dict(c) for k,c in zip(["ability","innerST","outerST","bothST","dashTilt","bothSTTilt"],stats)}}
Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
print("START_TILT_REPLAY",json.dumps(report))
