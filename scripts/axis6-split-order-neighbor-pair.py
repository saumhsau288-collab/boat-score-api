"""Explicit independent S/D relative full-order models; integrate group interleaving and adjacent ST.
Retrospective research only. Boat=course, 4 corner; no tilt or actual course in features.
"""
import importlib.util,itertools,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("i",Path(__file__).with_name("axis6-independent-high-payout-strategies.py"))
i=importlib.util.module_from_spec(spec);spec.loader.exec_module(i)
p=i.p;base=p.base;joint=p.joint
PERMS=[tuple(itertools.permutations(range(3))),tuple(itertools.permutations(range(3,6)))]
MODES=("baseline","split","split_inside","split_boundary","split_both","fusion_both")
def binval(v,t):
    return 1 if v>=t-1e-8 else -1 if v<=-t+1e-8 else 0
def load(path):
    races,_=base.load(path)
    full=defaultdict(dict)
    for r in json.loads(Path(path).read_text()):full[r["raceId"]][r["boat"]-1]=r["finish"]
    return [(d,rid,x,y,pay,tuple(sorted(range(6),key=lambda b:full[rid][b]))) for d,rid,x,y,pay in races]
def key(x,b):
    g=x[:3] if b<3 else x[3:]
    a,s=x[b]
    return (b,1+sum(v>a for v,t in g)),(b,1+sum(v>a for v,t in g),1+sum(t<s for v,t in g))
def pk(x,b):
    a,s=x[b];c,t=x[b+1]
    k=(b,binval(a-c,5))
    return k,k+(binval(t-s,.02),)
class Split:
    def __init__(self,train):
        high=[r for r in train if r[4]>=4000]
        self.prior=base.Model([r[:5] for r in train])
        self.joint=joint.Joint([r[:5] for r in high],self.prior)
        self.rel=[defaultdict(Counter) for _ in range(2)]
        self.allrel=[defaultdict(Counter) for _ in range(2)]
        self.pair=[defaultdict(Counter) for _ in range(2)]
        for r in train:
            _,_,x,y,pay,fin=r
            for g in (0,1):
                rel=[b for b in fin if b//3==g]
                for rank,b in enumerate(rel):
                    for tab,k in zip(self.allrel,key(x,b)):tab[k][rank]+=1
                    if pay>=4000:
                        for tab,k in zip(self.rel,key(x,b)):tab[k][rank]+=1
            if pay>=4000:
                for b in range(5):
                    winner=int(fin.index(b)<fin.index(b+1))
                    for tab,k in zip(self.pair,pk(x,b)):tab[k][winner]+=1
    def pair_ratio(self,x,b,inner_first):
        k,q=pk(x,b);y=int(inner_first)
        prior=base.smooth(self.pair[0][k],[.5,.5],40)
        post=base.smooth(self.pair[1][q],prior,40)
        return post[y]/prior[y]
    def predict(self,x):
        m=self.joint
        whole=m.predict(x)["marginal"]
        ps=[]
        for b in range(6):
            k,q=key(x,b)
            prior=base.smooth(self.allrel[1][q],base.smooth(self.allrel[0][k],[1/3]*3))
            ps.append(base.smooth(self.rel[1][q],base.smooth(self.rel[0][k],prior)))
        groupdist={}
        for inside in (False,True):
            for g,perms in enumerate(PERMS):
                d={}
                for o in perms:
                    v=math.prod(ps[b][j] for j,b in enumerate(o))
                    if inside:
                        v*=math.prod(self.pair_ratio(x,b,o.index(b)<o.index(b+1)) for b in range(g*3,g*3+2))
                    d[o]=v
                z=sum(d.values());groupdist[inside,g]={o:v/z for o,v in d.items()}
        pat=m.pattern_context[base.context(x)]
        prior={q:(m.pattern_all[q]+5)/(sum(m.pattern_all.values())+40) for q in joint.PATTERNS}
        pats={q:(pat[q]+30*prior[q])/(sum(pat.values())+30) for q in joint.PATTERNS}
        out={"baseline":whole}
        scores={}
        for mode,inside,boundary in (("split",False,False),("split_inside",True,False),("split_boundary",False,True),("split_both",True,True)):
            d={}
            for o in base.ORDERS:
                v=pats[joint.pattern(o)]
                for g in (0,1):
                    prefix=tuple(b for b in o if b//3==g)
                    v*=sum(w for full,w in groupdist[inside,g].items() if full[:len(prefix)]==prefix)
                if boundary and (2 in o or 3 in o):
                    b=o.index(2) if 2 in o else 3;c=o.index(3) if 3 in o else 3
                    v*=self.pair_ratio(x,2,b<c)
                d[o]=v
            scores[mode]=d
            out[mode]=tuple(sorted(d,key=lambda o:(-d[o],o))[:10])
        # Keep five baseline candidates then five distinct split+ST candidates.
        rank=sorted(scores["split_both"],key=lambda o:(-scores["split_both"][o],o))
        out["fusion_both"]=tuple(list(whole[:5])+[o for o in rank if o not in whole[:5]][:5])
        assert all(len(set(v))==10 for v in out.values())
        return out
def main():
    hist=load(sys.argv[1]);fresh=load(sys.argv[2])
    train=[r for r in hist if r[0]<"20261216"]
    test=[r for r in hist if r[0]>="20261216"]+fresh
    early=[r for r in hist if "20261211"<=r[0]<"20261216"]
    earlyfit=[r for r in p.generate([r[:5] for r in hist if r[0]<"20261211"],[r[:5] for r in early]) if r["mode"]=="4000_marginal"]
    # Fixed original selection, not re-ranked based on test order results.
    daily=defaultdict(list)
    for r in p.generate([r[:5] for r in train],[r[:5] for r in test]):
        if r["mode"]=="4000_marginal":daily[r["date"]].append(r)
    selected={}
    for date,rs in sorted(daily.items()):
        fit=p.Fit(earlyfit,"any")
        rank=sorted(rs,key=lambda r:(-fit.score(r),r["id"]))
        selected[date]={k:{r["id"] for r in rank[:k]} for k in (10,15,20)}
        earlyfit.extend(rs)
    model=Split(train);stats=defaultdict(list)
    for date,rid,x,y,pay,fin in test:
        pred=model.predict(x);ref=y in pred["baseline"]
        cohorts=["all"]+[f"top{k}" for k in (10,15,20) if rid in selected[date][k]]
        for cohort in cohorts:
            for m,orders in pred.items():
                stats[cohort,m].append(dict(date=date,pay=pay,hit=y in orders,ref=ref))
    report={"scope":"Reused Dec16–26 retrospective verified results. Independent predicted S/D relative full order distributions from prior results, group interleaving trained using only prior high payout labels; adjacent ST pair conditional adjustment, 4 corner assumption. No tilt, actual course or actual finish in prediction. Fixed baseline selector, ten distinct orders. No deployment.","results":{}}
    for (c,m),rs in stats.items():
        def metric(rows):
            return dict(i.metric(rows),gained=sum(r["hit"] and not r["ref"] for r in rows),lost=sum(r["ref"] and not r["hit"] for r in rows))
        report["results"][f"{c}/{m}"]={"all":metric(rs),"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        a=report["results"][f"{c}/{m}"]["all"]
        print(c,m,a["n"],a["hit"],a["high4000Hit"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
