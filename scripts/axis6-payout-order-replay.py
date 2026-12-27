import json,sys,math,itertools
from collections import defaultdict,Counter
from pathlib import Path
groups=defaultdict(list)
for r in json.load(open(sys.argv[1])):groups[r["raceId"]].append(r)
races=[sorted(rs,key=lambda r:r["boat"]) for rs in groups.values() if len(rs)==6 and all(r["averageST"] is not None for r in rs)]
train=[r for r in races if r[0]["date"]<"20261216"];test=[r for r in races if r[0]["date"]>="20261216"]
def ranks(r,rs,k,reverse=False):
    return 1+sum((x[k]>r[k] if reverse else x[k]<r[k]) for x in rs)
def keys(rs,i):
    r=rs[i];g=rs[:3] if i<3 else rs[3:]
    base=(i+1,ranks(r,rs,"ability",True),sum(x["ability"]>=r["ability"] for x in rs))
    local=(i+1,ranks(r,g,"ability",True),sum(x["ability"]>=r["ability"] for x in g))
    st=ranks(r,g,"averageST")
    tilt=0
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
    tabs=[defaultdict(Counter) for _ in range(6)];globalc=Counter();patterns=defaultdict(Counter)
    def features(rs,i):
        b,l,st,_=keys(rs,i)
        return b,b+(ranks(rs[i],rs,"averageST"),),l,st,st+extra(rs,i),st+boundary(rs)
    for rs in train:
        pat=tuple(i>=3 for i in sorted(range(6),key=lambda i:rs[i]["finish"])[:3])
        patterns[context(rs)][pat]+=1
        for i,r in enumerate(rs):
            f=min(r["finish"],4)-1;globalc[f]+=1
            for t,k in zip(tabs,features(rs,i)):t[k][f]+=1
    orders=list(itertools.permutations(range(6),3))
    modes=[("A",0,0),("B",1,0),("C",2,0),("C_ST",3,0),("D",4,0),("E",5,0),("F",3,.5),("F_D",4,.5),("F_E",5,.5)]
    stats=defaultdict(Counter)
    for rs in test:
        probs=[]
        for i in range(6):
            ks=features(rs,i);p=smooth(globalc,[.25]*4);b=smooth(tabs[0][ks[0]],p);l=smooth(tabs[2][ks[2]],p);st=smooth(tabs[3][ks[3]],l)
            probs.append([b,smooth(tabs[1][ks[1]],b),l,st,smooth(tabs[4][ks[4]],st),smooth(tabs[5][ks[5]],st)])
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        c=patterns[context(rs)];pay=rs[0]["payout"]
        band="under2000" if pay<2000 else "2000-3999" if pay<4000 else "4000-5999" if pay<6000 else "6000-7999" if pay<8000 else "8000plus"
        for name,m,w in modes:
            def score(o):
                pat=tuple(b>=3 for b in o)
                return sum(math.log(probs[b][m][j]) for j,b in enumerate(o))+w*math.log((c[pat]+5)/(sum(c.values())+40))
            ranked=sorted(orders,key=lambda o:(-score(o),o));rank=ranked.index(actual)+1
            for k in (name,name+":"+band):
                out=stats[k];out["n"]+=1;out["hit10"]+=rank<=10;out["hit1"]+=rank==1;out["rankSum"]+=rank;out["stake"]+=1000;out["returned"]+=pay if rank<=10 else 0
    return {"train":len(train),"test":len(test),"modes":dict(stats)}
report={"early":run([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"]),"late":run(train,test)}
Path(sys.argv[2]).write_text(json.dumps(report));print("PAYOUT_ORDER_REPLAY",json.dumps(report))
