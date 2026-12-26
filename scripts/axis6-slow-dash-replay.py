import json,sys,math,itertools
from collections import defaultdict,Counter
from pathlib import Path
groups=defaultdict(list)
for r in json.load(open(sys.argv[1])):groups[r["raceId"]].append(r)
races=[sorted(rs,key=lambda r:r["boat"]) for rs in groups.values() if len(rs)==6 and all(r["averageST"] is not None and r["tilt"] is not None for r in rs)]
train=[r for r in races if r[0]["date"]<"20261216"];test=[r for r in races if r[0]["date"]>="20261216"]
def ranks(r,rs,k,reverse=False):
    return 1+sum((x[k]>r[k] if reverse else x[k]<r[k]) for x in rs)
def keys(rs,i):
    r=rs[i];g=rs[:3] if i<3 else rs[3:]
    base=(i+1,ranks(r,rs,"ability",True),sum(x["ability"]>=r["ability"] for x in rs))
    local=(i+1,ranks(r,g,"ability",True),sum(x["ability"]>=r["ability"] for x in g))
    st=ranks(r,g,"averageST")
    tilt=(r["tilt"]>0)-(r["tilt"]<0) if i>=3 else 0
    return base,local,local+(st,),local+(st,tilt)
def smooth(c,p):return [(c[j]+30*p[j])/(sum(c.values())+30) for j in range(len(p))]
tabs=[defaultdict(Counter) for _ in range(4)];patterns=defaultdict(Counter);globalc=Counter()
def context(rs):
    d=max(x["ability"] for x in rs[3:])-max(x["ability"] for x in rs[:3])
    s=min(x["averageST"] for x in rs[:3])-min(x["averageST"] for x in rs[3:])
    return (1 if d>=5 else -1 if d<=-5 else 0,1 if s>.02 else -1 if s<-.02 else 0)
for rs in train:
    actual=sorted(range(6),key=lambda i:rs[i]["finish"])
    for i,r in enumerate(rs):
        f=min(r["finish"],4)-1;globalc[f]+=1
        for t,k in zip(tabs,keys(rs,i)):t[k][f]+=1
    patterns[context(rs)][tuple(i>=3 for i in actual[:3])]+=1
orders=list(itertools.permutations(range(6),3))
stats={k:Counter() for k in ["baseline","local","localST","localSTTilt","localSTTiltMerge"]}
for rs in test:
    probs=[]
    for i in range(6):
        ks=keys(rs,i);p=smooth(globalc,[.25]*4);b=smooth(tabs[0][ks[0]],p);l=smooth(tabs[1][ks[1]],p);s=smooth(tabs[2][ks[2]],l);t=smooth(tabs[3][ks[3]],s)
        probs.append([b,l,s,t,t])
    actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
    c=patterns[context(rs)]
    for m,(name,out) in enumerate(stats.items()):
        def score(o):
            v=sum(math.log(probs[b][m][j]) for j,b in enumerate(o))
            if m==4:
                pat=tuple(b>=3 for b in o)
                v+=.5*math.log((c[pat]+5)/(sum(c.values())+40))
            return v
        ranked=sorted(orders,key=lambda o:(-score(o),o));rank=ranked.index(actual)+1
        out["hit10"]+=rank<=10;out["hit1"]+=rank==1;out["rankSum"]+=rank
report={"train":len(train),"test":len(test),"modes":stats}
Path(sys.argv[2]).write_text(json.dumps(report));print("SLOW_DASH_REPLAY",json.dumps(report))
