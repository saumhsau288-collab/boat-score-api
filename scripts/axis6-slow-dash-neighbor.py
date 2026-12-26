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
def context(rs):
    d=max(x["ability"] for x in rs[3:])-max(x["ability"] for x in rs[:3])
    s=min(x["averageST"] for x in rs[:3])-min(x["averageST"] for x in rs[3:])
    return (1 if d>=5 else -1 if d<=-5 else 0,1 if s>.02 else -1 if s<-.02 else 0)
def gap(x,y,t):
    d=round(x-y,4)
    return -1 if d < -t else 1 if d > t else 0
def extra(rs,i):
    v=rs[i]["averageST"]
    inner=gap(v,rs[i-1]["averageST"],.02) if i not in (0,3) else 9
    outer=gap(v,rs[i+1]["averageST"],.02) if i not in (2,5) else 9
    return inner,outer
def boundary(rs):
    return (gap(rs[3]["averageST"],rs[2]["averageST"],.02),gap(rs[3]["ability"],rs[2]["ability"],5))
def run(train,test):
    tabs=[defaultdict(Counter) for _ in range(5)];patterns=defaultdict(Counter);boundaryPatterns=defaultdict(Counter);globalc=Counter()
    for rs in train:
        actual=sorted(range(6),key=lambda i:rs[i]["finish"]);pat=tuple(i>=3 for i in actual[:3])
        for i,r in enumerate(rs):
            ks=keys(rs,i);f=min(r["finish"],4)-1;globalc[f]+=1
            for t,k in zip(tabs,ks+(ks[3]+extra(rs,i),)):t[k][f]+=1
        patterns[context(rs)][pat]+=1;boundaryPatterns[context(rs)+boundary(rs)][pat]+=1
    orders=list(itertools.permutations(range(6),3))
    names=["baseline","within","boundary","both","slow_only","dash_only"];stats={k:Counter() for k in names}
    for rs in test:
        probs=[]
        for i in range(6):
            ks=keys(rs,i);p=smooth(globalc,[.25]*4);l=smooth(tabs[1][ks[1]],p);s=smooth(tabs[2][ks[2]],l);t=smooth(tabs[3][ks[3]],s);u=smooth(tabs[4][ks[3]+extra(rs,i)],t)
            probs.append((t,u))
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        c=patterns[context(rs)];d=boundaryPatterns[context(rs)+boundary(rs)]
        hits={}
        for name,out in stats.items():
            def score(o):
                v=sum(math.log(probs[b][int(name in ("within","both") or name=="slow_only" and b<3 or name=="dash_only" and b>=3)][j]) for j,b in enumerate(o))
                pat=tuple(b>=3 for b in o);p=(c[pat]+5)/(sum(c.values())+40)
                if name in ("boundary","both"):p=(d[pat]+30*p)/(sum(d.values())+30)
                return v+.5*math.log(p)
            ranked=sorted(orders,key=lambda o:(-score(o),o));rank=ranked.index(actual)+1
            hits[name]=rank<=10;out["hit10"]+=rank<=10;out["hit1"]+=rank==1;out["rankSum"]+=rank
        for name,out in stats.items():
            out["gain"]+=hits[name] and not hits["baseline"];out["loss"]+=hits["baseline"] and not hits[name]
    return {"train":len(train),"test":len(test),"modes":stats}
report={"early":run([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"]),"late":run(train,test)}
assert report["late"]["modes"]["baseline"]["hit10"]==403
Path(sys.argv[2]).write_text(json.dumps(report));print("SLOW_DASH_NEIGHBOR",json.dumps(report))
