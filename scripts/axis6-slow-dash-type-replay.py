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
def classify(rs,t=10):
    v=sorted((r["ability"] for r in rs),reverse=True)
    g=[x-y for x,y in zip(v,v[1:])]
    cuts=[i+1 for i,x in enumerate(g) if x>=t]
    if sum(g)<t:k="F_mixed"
    elif len(cuts)==1 and sum(x for x in g if x<t)<t:k="ABCDE"[cuts[0]-1]+"_strong"
    elif min(g)>=t/2 and max(g)<=2*min(g):k="G_stair"
    elif len(cuts)>1:k="H_complex"
    else:k="U_unclear"
    return k
def run(train,test):
    tabs=[defaultdict(Counter) for _ in range(4)];patterns=defaultdict(Counter);globalc=Counter()
    for rs in train:
        actual=sorted(range(6),key=lambda i:rs[i]["finish"]);pat=tuple(i>=3 for i in actual[:3])
        for i,r in enumerate(rs):
            f=min(r["finish"],4)-1;globalc[f]+=1
            for t,k in zip(tabs,keys(rs,i)):t[k][f]+=1
        patterns[context(rs)][pat]+=1
    orders=list(itertools.permutations(range(6),3))
    modes=[(m,w) for m in ("local","st","tilt") for w in (0,.25,.5,.75,1,1.5,2)]
    stats={str(m)+":"+str(w):Counter() for m,w in modes}; cells=defaultdict(lambda:defaultdict(Counter)); ns=Counter(); base=defaultdict(Counter)
    for rs in test:
        k=classify(rs);ns[k]+=1;probs=[];bp=[]
        for i in range(6):
            ks=keys(rs,i);p=smooth(globalc,[.25]*4);l=smooth(tabs[1][ks[1]],p);s=smooth(tabs[2][ks[2]],l);t=smooth(tabs[3][ks[3]],s)
            probs.append({"local":l,"st":s,"tilt":t});bp.append(smooth(tabs[0][ks[0]],p))
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        c=patterns[context(rs)];hits={};br=sorted(orders,key=lambda o:(-sum(math.log(bp[b][j]) for j,b in enumerate(o)),o)).index(actual)+1;base[k]["hit10"]+=br<=10;base[k]["hit1"]+=br==1
        for m,w in modes:
            name=str(m)+":"+str(w);out=stats[name]
            def score(o):
                pat=tuple(b>=3 for b in o)
                return sum(math.log(probs[b][m][j]) for j,b in enumerate(o))+w*math.log((c[pat]+5)/(sum(c.values())+40))
            ranked=sorted(orders,key=lambda o:(-score(o),o));rank=ranked.index(actual)+1
            cells[k][name]["hit10"]+=rank<=10;cells[k][name]["hit1"]+=rank==1;hits[name]=rank<=10;out["hit10"]+=rank<=10;out["hit1"]+=rank==1;out["rankSum"]+=rank
        for name,out in stats.items():
            out["gain"]+=hits[name] and not hits["tilt:0.5"];out["loss"]+=hits["tilt:0.5"] and not hits[name]
    return {"train":len(train),"test":len(test),"modes":stats,"types":cells,"counts":ns,"six_boat":base}
early=run([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"])
late=run(train,test)
assert late["modes"]["tilt:0.5"]["hit10"]==403
selected={k:max(v,key=lambda m:(v[m]["hit10"],m=="tilt:0.5",m)) for k,v in early["types"].items() if early["counts"][k]>=30}
report={"early":early,"late":late,"selected_on_early":selected,"adaptive_hits":sum(v[selected.get(k,"tilt:0.5")]["hit10"] for k,v in late["types"].items())}
Path(sys.argv[2]).write_text(json.dumps(report))
print("TYPE_FUSION",json.dumps({w:{k:{"n":a["counts"][k],"six":a["six_boat"][k],"local":v["local:0"],"st":v["st:0.5"],"tilt":v["tilt:0.5"],"selected":selected.get(k,"tilt:0.5"),"selected_hits":v[selected.get(k,"tilt:0.5")]["hit10"]} for k,v in a["types"].items()} for w,a in (("early",early),("late",late))}))
print("ADAPTIVE_HITS",report["adaptive_hits"])
