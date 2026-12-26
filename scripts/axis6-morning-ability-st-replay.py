import json,sys,math,itertools
from collections import defaultdict,Counter
from pathlib import Path
groups=defaultdict(list)
for r in json.load(open(sys.argv[1])):groups[r["raceId"]].append(r)
races=[sorted(rs,key=lambda r:r["boat"]) for rs in groups.values() if len(rs)==6 and {r["boat"] for r in rs}==set(range(1,7)) and {r["finish"] for r in rs}==set(range(1,7)) and all(isinstance(r["averageST"],(float,int)) and math.isfinite(r["averageST"]) and isinstance(r["ability"],(float,int)) and math.isfinite(r["ability"]) for r in rs)]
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
# Threshold and strength sweep; keep the baseline and selection cohort fixed.
THRESHOLDS=tuple((st,a) for st in (.01,.02,.03) for a in (3,5,10))
STRENGTHS=(.25,.5,1.)
MASKS={"all":(0,1,2),"second":(1,),"third":(2,),"23":(1,2),"locked":(1,2)}
MODES=["baseline"]+[(t,w,m) for t in THRESHOLDS for w in STRENGTHS for m in MASKS]
def name(m):
    return m if isinstance(m,str) else "%.2f-A%d/%.2f/%s"%(m[0][0],m[0][1],m[1],m[2])
ORDERS=list(itertools.permutations(range(6),3))
PATS=[tuple(b>=3 for b in o) for o in ORDERS]
def feature(rs,i,t):
    if i<3:return None
    v=rs[i]["averageST"]
    st,a=t
    def side(j):
        if not 0<=j<6:return 9
        if abs(rs[i]["ability"]-rs[j]["ability"])>a:return 8
        return gap(v,rs[j]["averageST"],st)
    x=(side(i-1),side(i+1))
    return x if any(z in (-1,0,1) for z in x) else None
def replay(train,test):
    tabs=[defaultdict(Counter) for _ in range(3)]
    corrections={t:defaultdict(Counter) for t in THRESHOLDS}
    globalc=Counter(); patterns=defaultdict(Counter)
    for rs in train:
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        patterns[context(rs)][tuple(i>=3 for i in actual)]+=1
        for i,r in enumerate(rs):
            f=min(r["finish"],4)-1;globalc[f]+=1;ks=keys(rs,i)
            for tab,k in zip(tabs,ks):tab[k][f]+=1
            for t,tab in corrections.items():
                x=feature(rs,i,t)
                if x is not None:tab[ks[2]+x][f]+=1
    p=smooth(globalc,[.25]*4); rows=[]
    for rs in test:
        c=patterns[context(rs)]
        patlog={pat:.5*math.log((c[pat]+5)/(sum(c.values())+40)) for pat in itertools.product((False,True),repeat=3)}
        base=[];delta={t:[] for t in THRESHOLDS}
        for i,r in enumerate(rs):
            ks=keys(rs,i);b=smooth(tabs[2][ks[2]],smooth(tabs[1][ks[1]],p))
            logs=[math.log(x) for x in b];base.append(logs)
            for t,tab in corrections.items():
                x=feature(rs,i,t);d=smooth(tab[ks[2]+x],b) if x is not None else b
                delta[t].append([math.log(y)-z for y,z in zip(d,logs)])
        scores=[sum(base[b][j] for j,b in enumerate(o))+patlog[pat] for o,pat in zip(ORDERS,PATS)]
        baseline=sorted(range(120),key=lambda k:(-scores[k],ORDERS[k]))
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        ai=ORDERS.index(actual)
        weights=[math.exp(v-scores[baseline[0]]) for v in scores]
        row={"date":rs[0]["date"],"id":rs[0]["raceId"],"type":classify(rs),"confidence":sum(weights[k] for k in baseline[:10])/sum(weights),"hits":{"baseline":ai in baseline[:10]}}
        for t in THRESHOLDS:
            for m,mask in MASKS.items():
                ds=[sum(delta[t][o[j]][j] for j in mask) for o in ORDERS]
                for w in STRENGTHS:
                    ranked=sorted(range(120),key=lambda k:(-(scores[k]+w*ds[k]),ORDERS[k]))
                    if m=="locked":
                        pools={i:iter([k for k in ranked if ORDERS[k][0]==i]) for i in range(6)}
                        ranked=[next(pools[ORDERS[k][0]]) for k in baseline]
                        assert len(set(ranked))==120 and all(ORDERS[x][0]==ORDERS[y][0] for x,y in zip(ranked,baseline))
                    row["hits"][name((t,w,m))]=ai in ranked[:10]
        rows.append(row)
    return rows
def summary(rows):
    n=len(rows)
    return {"n":n,"hits":{name(m):sum(r["hits"][name(m)] for r in rows) for m in MODES}}
def pick(s,minimum=30):
    base=s["hits"]["baseline"];best=max(s["hits"],key=s["hits"].get)
    return best if s["n"]>=minimum and s["hits"][best]>=base+2 else "baseline"
def cohort(rows,n):
    return [r for day in sorted({r["date"] for r in rows}) for r in sorted((r for r in rows if r["date"]==day and r["type"] in ("A_strong","F_mixed")),key=lambda r:(-r["confidence"],r["id"]))[:n]]
early=replay([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"])
late=replay(train,test)
assert early and late
# Full grid archived; compact log provides early-selected models and independent chronological comparison.
def paired(e,l):
    a,b=summary(e),summary(l);m=pick(a)
    top=max(b["hits"],key=b["hits"].get)
    return {"early_n":a["n"],"late_n":b["n"],"early_base":a["hits"]["baseline"],"late_base":b["hits"]["baseline"],"chosen":m,"early_hits":a["hits"][m],"late_hits":b["hits"][m],"late_gain":sum(r["hits"][m] and not r["hits"]["baseline"] for r in l),"late_loss":sum(r["hits"]["baseline"] and not r["hits"][m] for r in l),"late_exploratory_best":top,"late_exploratory_hits":b["hits"][top],"early_grid":a["hits"],"late_grid":b["hits"]}
types=sorted({r["type"] for r in early+late})
out={"all":paired(early,late),"type":{k:paired([r for r in early if r["type"]==k],[r for r in late if r["type"]==k]) for k in types},"daily_AF":{str(n):paired(cohort(early,n),cohort(late,n)) for n in (10,15,20,30)}}
out["adaptive_late"]={"n":len(late),"hits":sum(r["hits"][out["type"][r["type"]]["chosen"]] for r in late)}
Path(sys.argv[2]).write_text(json.dumps(out,indent=2))
def compact(a):
    return {k:v for k,v in a.items() if not k.endswith("_grid")}
print("SWEEP_REPORT",json.dumps({"all":compact(out["all"]),"type":{k:compact(v) for k,v in out["type"].items()},"daily_AF":{k:compact(v) for k,v in out["daily_AF"].items()},"adaptive_late":out["adaptive_late"],"threshold_comparison":{str(t):{m:[out["all"]["early_grid"][name((t,1.,m))],out["all"]["late_grid"][name((t,1.,m))]] for m in MASKS} for t in THRESHOLDS}},separators=(",",":")))
