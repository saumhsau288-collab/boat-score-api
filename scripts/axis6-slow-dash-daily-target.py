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
def subtypes(rs):
    k=classify(rs)
    if k not in ("A_strong","F_mixed"):return []
    v=sorted(rs,key=lambda r:-r["ability"])
    leaders=[r["boat"] for r in v if r["ability"]==v[0]["ability"]]
    lead=str(leaders[0]) if len(leaders)==1 else "tie"
    pos="tie" if v[2]["ability"]==v[3]["ability"] else str(sum(r["boat"]<=3 for r in v[:3]))
    c=context(rs)
    tilt="positive" if rs[3]["tilt"]>0 else "nonpositive"
    adjacent="tie" if v[1]["ability"]==v[2]["ability"] else str(abs(v[0]["boat"]-v[1]["boat"])==1)
    return [k,k+":leader:"+lead,k+":top3slow:"+pos,k+":ST:"+str(c[1]),k+":cornerTilt:"+tilt,k+":top2Adjacent:"+adjacent,k+":cornerAbility:"+str(boundary(rs)[1])]
def run(train,test):
    records=[]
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
        kk=subtypes(rs);probs=[];bp=[]
        for k in kk:ns[k]+=1
        for i in range(6):
            ks=keys(rs,i);p=smooth(globalc,[.25]*4);l=smooth(tabs[1][ks[1]],p);s=smooth(tabs[2][ks[2]],l);t=smooth(tabs[3][ks[3]],s)
            probs.append({"local":l,"st":s,"tilt":t});bp.append(smooth(tabs[0][ks[0]],p))
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        c=patterns[context(rs)];hits={};br=sorted(orders,key=lambda o:(-sum(math.log(bp[b][j]) for j,b in enumerate(o)),o)).index(actual)+1;
        for k in kk:base[k]["hit10"]+=br<=10;base[k]["hit1"]+=br==1
        for m,w in modes:
            name=str(m)+":"+str(w);out=stats[name]
            def score(o):
                pat=tuple(b>=3 for b in o)
                return sum(math.log(probs[b][m][j]) for j,b in enumerate(o))+w*math.log((c[pat]+5)/(sum(c.values())+40))
            ranked=sorted(orders,key=lambda o:(-score(o),o));rank=ranked.index(actual)+1
            if name=="tilt:0.5":
                weights=[math.exp(score(o)-score(ranked[0])) for o in ranked];confidence=sum(weights[:10])/sum(weights)
            
            for k in kk:cells[k][name]["hit10"]+=rank<=10;cells[k][name]["hit1"]+=rank==1
            hits[name]=rank<=10;out["hit10"]+=rank<=10;out["hit1"]+=rank==1;out["rankSum"]+=rank
        records.append({"date":rs[0]["date"],"keys":kk,"hit":hits["tilt:0.5"],"confidence":confidence,"id":rs[0]["raceId"]})
        for name,out in stats.items():
            out["gain"]+=hits[name] and not hits["tilt:0.5"];out["loss"]+=hits["tilt:0.5"] and not hits[name]
    return {"train":len(train),"test":len(test),"modes":stats,"types":cells,"counts":ns,"six_boat":base,"records":records}
early=run([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"])
late=run(train,test)
assert late["modes"]["tilt:0.5"]["hit10"]==403
candidates=["A_strong:ST:0","F_mixed:ST:-1","F_mixed:cornerAbility:1","F_mixed:leader:1","F_mixed:top3slow:1"]
def evaluate(a,keys,minimum=1):
    rs=[r for r in a["records"] if sum(k in r["keys"] for k in keys)>=minimum]
    days=Counter(r["date"] for r in rs);n=len(rs);h=sum(r["hit"] for r in rs)
    return {"n":n,"hits":h,"rate":h/n if n else None,"daily":days,"days":len(set(r["date"] for r in a["records"]))}
eligible=[k for k in early["types"] if ":" in k and early["counts"][k]>=20 and early["types"][k]["tilt:0.5"]["hit10"]/early["counts"][k]>=.5]
def tier(r,explore):
    n=sum(k in r["keys"] for k in candidates)
    e=sum(k in r["keys"] for k in eligible)
    if explore and n>=2:return 0
    if e>=2:return 1
    if e:return 2
    if explore and n:return 3
    if r["keys"]:return 4
    return 5
def daily(a,target,explore,allow_all):
    out=[]
    for day in sorted({r["date"] for r in a["records"]}):
        rs=[r for r in a["records"] if r["date"]==day and (allow_all or r["keys"])]
        rs.sort(key=lambda r:(tier(r,explore),-r["confidence"],r["id"]))
        chosen=rs[:target]
        out.append({"date":day,"n":len(chosen),"hits":sum(r["hit"] for r in chosen),"tiers":dict(Counter(tier(r,explore) for r in chosen))})
    n=sum(x["n"] for x in out);h=sum(x["hits"] for x in out)
    return {"n":n,"hits":h,"rate":h/n if n else None,"days_met":sum(x["n"]>=target for x in out),"daily":out}
report={w:{str(t):{m:daily(a,t,e,b) for m,e,b in [("exploratory_AF",True,False),("early_AF",False,False),("early_all",False,True)]} for t in (10,15,20,30)} for w,a in (("early",early),("late",late))}
Path(sys.argv[2]).write_text(json.dumps(report));print("DAILY_TARGET",json.dumps({w:{t:{m:{k:v for k,v in z.items() if k!="daily"} for m,z in ms.items()} for t,ms in ts.items()} for w,ts in report.items()}))
