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
# Compare fixed models on identical races; no exhibition/actual ST/tilt inputs.
MODES=("baseline","dash_all","dash_second","dash_third","dash_23","dash_23_locked")
MASKS={"dash_all":(0,1,2),"dash_second":(1,),"dash_third":(2,),"dash_23":(1,2),"dash_23_locked":(1,2)}
ORDERS=list(itertools.permutations(range(6),3))
def feature(rs,i,m):
    if m.startswith("dash") and i>=3:
        return extra(rs,i)
    if m=="boundary" and i in (2,3):
        return (boundary(rs)[0],)
    if m=="combined":
        return extra(rs,i)+(boundary(rs)[0] if i in (2,3) else 9,)
    return None

def replay(train,test):
    tabs=[defaultdict(Counter) for _ in range(3)]
    corrections={"dash_all":defaultdict(Counter)}
    globalc=Counter(); patterns=defaultdict(Counter)
    for rs in train:
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        patterns[context(rs)][tuple(i>=3 for i in actual)]+=1
        for i,r in enumerate(rs):
            f=min(r["finish"],4)-1;globalc[f]+=1
            ks=keys(rs,i)
            for t,k in zip(tabs,ks): t[k][f]+=1
            for m,t in corrections.items():
                x=feature(rs,i,m)
                if x is not None:t[ks[2]+x][f]+=1
    rows=[]
    p=smooth(globalc,[.25]*4)
    for rs in test:
        c=patterns[context(rs)]
        patlog={pat:.5*math.log((c[pat]+5)/(sum(c.values())+40)) for pat in itertools.product((False,True),repeat=3)}
        probs={m:[] for m in MODES}
        for i,r in enumerate(rs):
            ks=keys(rs,i);l=smooth(tabs[1][ks[1]],p);b=smooth(tabs[2][ks[2]],l)
            probs["baseline"].append(b)
            t=corrections["dash_all"];x=feature(rs,i,"dash_all");d=smooth(t[ks[2]+x],b) if x is not None else b
            for m in MODES[1:]:probs[m].append([d[j] if j in MASKS[m] else b[j] for j in range(4)])
        actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
        row={"date":rs[0]["date"],"id":rs[0]["raceId"],"type":classify(rs),"modes":{}}
        for m in MODES:
            logs=[[math.log(x) for x in v] for v in probs[m]]
            scores={o:sum(logs[b][j] for j,b in enumerate(o))+patlog[tuple(b>=3 for b in o)] for o in ORDERS}
            ranked=sorted(ORDERS,key=lambda o:(-scores[o],o))
            if m=="baseline": baseline_ranked=ranked[:]
            if m=="dash_23_locked":
                # Preserve the first-place boat in every ranked slot, reordering only its 2/3 combinations.
                pools={i:iter([o for o in ranked if o[0]==i]) for i in range(6)}
                ranked=[next(pools[o[0]]) for o in baseline_ranked]
                assert len(set(ranked))==120 and [o[0] for o in ranked]==[o[0] for o in baseline_ranked]
            top=ranked[:10]
            d={"hit":actual in top,"rank":ranked.index(actual)+1,"first":int(ranked[0][0]==actual[0]),"second":int(ranked[0][1]==actual[1]),"third":int(ranked[0][2]==actual[2])}
            if m=="baseline":
                w=[math.exp(scores[o]-scores[ranked[0]]) for o in ranked];row["confidence"]=sum(w[:10])/sum(w)
            row["modes"][m]=d
        rows.append(row)
    return rows
def summary(rows):
    n=len(rows)
    return {"n":n,"modes":{m:{"hits":sum(r["modes"][m]["hit"] for r in rows),"rate":round(sum(r["modes"][m]["hit"] for r in rows)/n,4) if n else None,"gain":sum(r["modes"][m]["hit"] and not r["modes"]["baseline"]["hit"] for r in rows),"loss":sum(not r["modes"][m]["hit"] and r["modes"]["baseline"]["hit"] for r in rows),"positions":[sum(r["modes"][m][k] for r in rows) for k in ("first","second","third")]} for m in MODES}}
early=replay([r for r in races if r[0]["date"]<"20261211"],[r for r in races if "20261211"<=r[0]["date"]<"20261216"])
late=replay(train,test)
assert early and late
def report(rows):
    types=sorted({r["type"] for r in rows})
    daily={str(n):summary([r for day in sorted({x["date"] for x in rows}) for r in sorted((x for x in rows if x["date"]==day and x["type"] in ("A_strong","F_mixed")),key=lambda x:(-x["confidence"],x["id"]))[:n]]) for n in (10,15,20,30)}
    return {"all":summary(rows),"by_type":{k:summary([r for r in rows if r["type"]==k]) for k in types},"fixed_daily_AF":daily}
out={"early":report(early),"late":report(late),"schema_fields":sorted(set().union(*(r.keys() for rs in races for r in rs))),"eligible_races":len(races),"source_races":len(groups)}
# Baseline is fixed; choose a type-specific alternative on early observations only.
choices={}
for k,s in out["early"]["by_type"].items():
    best=max(MODES,key=lambda m:s["modes"][m]["hits"])
    choices[k]=best if s["n"]>=30 and s["modes"][best]["hits"]-s["modes"]["baseline"]["hits"]>=2 else "baseline"
out["early_choices"]=choices
out["status_all"]=dict(Counter(str(tuple(sorted({str(r.get("resultStatus")) for r in rs}))) for rs in groups.values()))
out["status_eligible"]=dict(Counter(str(tuple(sorted({str(r.get("resultStatus")) for r in rs}))) for rs in races))
out["available_at_kinds"]=dict(Counter(str(r.get("availableAt"))[:40] for rs in races for r in rs).most_common(12))
out["late_adaptive"]={"n":len(late),"hits":sum(r["modes"][choices.get(r["type"],"baseline")]["hit"] for r in late)}
Path(sys.argv[2]).write_text(json.dumps(out,indent=2))
print("POSITION_REPORT",json.dumps(out,separators=(",",":")))
