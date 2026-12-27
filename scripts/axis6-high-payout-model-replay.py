"""Research only: conditional payout models fixed before each chronological test.
No result, actual course, tilt, exhibition or payout is passed to the scoring function.
"""
import json, math, itertools, sys
from collections import Counter, defaultdict
from pathlib import Path

ORDERS = list(itertools.permutations(range(6), 3))
THRESHOLDS = (2000, 4000, 6000, 8000)
BANDS = ("under2000", "2000-3999", "4000-5999", "6000-7999", "8000plus")

def load(path):
    gs = defaultdict(list)
    for r in json.loads(Path(path).read_text()):
        gs[r["raceId"]].append(r)
    valid, exclusions = [], Counter()
    for rows in gs.values():
        rows.sort(key=lambda r: r["boat"])
        if len(rows)!=6 or [r["boat"] for r in rows]!=list(range(1,7)):
            exclusions["incomplete"]+=1; continue
        if not all(r["verified"] is True and str(r["resultStatus"])==f'{r["finish"]:02d}' for r in rows) or sorted(r["finish"] for r in rows)!=list(range(1,7)):
            exclusions["nonstandard"]+=1; continue
        if any(r["averageST"] is None or r["ability"] is None for r in rows):
            exclusions["missing morning fields"]+=1; continue
        if len({r["payout"] for r in rows})!=1 or not isinstance(rows[0]["payout"],int) or rows[0]["payout"]<=0:
            exclusions["invalid payout"]+=1; continue
        # Strict feature/label boundary: pass only these fields into model.predict().
        x = tuple((float(r["ability"]),float(r["averageST"])) for r in rows)
        y = tuple(next(i for i,r in enumerate(rows) if r["finish"]==j) for j in (1,2,3))
        valid.append((rows[0]["date"],rows[0]["raceId"],x,y,rows[0]["payout"]))
    return valid,dict(exclusions)

def keys(x,i):
    a,s=x[i]; g=x[:3] if i<3 else x[3:]
    b=(i+1,1+sum(v>a for v,t in x),sum(v>=a for v,t in x))
    l=(i+1,1+sum(v>a for v,t in g),sum(v>=a for v,t in g))
    return b,b+(1+sum(t<s for v,t in x),),l,l+(1+sum(t<s for v,t in g),)

def context(x):
    d=max(a for a,s in x[3:])-max(a for a,s in x[:3])
    s=min(s for a,s in x[:3])-min(s for a,s in x[3:])
    return (1 if d>=5 else -1 if d<=-5 else 0,1 if s>.02 else -1 if s<-.02 else 0)

def smooth(c,p,k=30):
    return [(c[j]+k*p[j])/(sum(c.values())+k) for j in range(len(p))]

class Model:
    def __init__(self, samples):
        self.n=len(samples); self.globalc=Counter()
        self.tabs=[defaultdict(Counter) for _ in range(4)]
        self.patterns=defaultdict(Counter)
        for _,_,x,y,_ in samples:
            self.patterns[context(x)][tuple(i>=3 for i in y)]+=1
            for i in range(6):
                f=y.index(i) if i in y else 3
                self.globalc[f]+=1
                for tab,k in zip(self.tabs,keys(x,i)): tab[k][f]+=1
    def probs(self,x,i,mode):
        b,bst,l,lst=keys(x,i)
        p=smooth(self.globalc,[.25]*4)
        if mode=="whole":
            return smooth(self.tabs[1][bst],smooth(self.tabs[0][b],p))
        return smooth(self.tabs[3][lst],smooth(self.tabs[2][l],p))
    def predict(self,x,mode,prior=None):
        # Sparse high-payout samples borrow 25% of unconditional estimate.
        ps=[self.probs(x,i,mode) for i in range(6)]
        c=self.patterns[context(x)]
        if prior:
            ps=[[.75*v+.25*w for v,w in zip(p,prior.probs(x,i,mode))] for i,p in enumerate(ps)]
        logp=[[math.log(p) for p in row] for row in ps]
        def score(o):
            pat=tuple(i>=3 for i in o)
            pp=(c[pat]+5)/(sum(c.values())+40)
            return sum(logp[i][j] for j,i in enumerate(o)) + (.5*math.log(pp) if mode=="group" else 0)
        return sorted(ORDERS,key=lambda o:(-score(o),o))[:10]

def update(c,hit,pay):
    c.update(n=1,hit10=int(hit),payoutSum=pay if hit else 0,
             high2000Hit=int(hit and pay>=2000),high8000Hit=int(hit and pay>=8000))

def summary(c):
    return dict(c,hitRate=100*c["hit10"]/c["n"],returnIndex=100*c["payoutSum"]/(1000*c["n"]))

def run(train,test):
    baseline=Model(train)
    models={"all_group":(baseline,"group",None),"all_whole":(baseline,"whole",None)}
    for t in THRESHOLDS:
        m=Model([r for r in train if r[4]>=t])
        for mode in ("group","whole"):
            models[f"high{t}_{mode}"]=(m,mode,baseline)
    stats={m:defaultdict(Counter) for m in models}
    for date,rid,x,y,pay in test:
        band=BANDS[sum(pay>=t for t in THRESHOLDS)]
        for name,(model,mode,prior) in models.items():
            hit=y in model.predict(x,mode,prior)
            update(stats[name]["all"],hit,pay)
            update(stats[name][band],hit,pay)
    return {"train":len(train),"test":len(test),"trainingCounts":{k:v[0].n for k,v in models.items()},
            "models":{m:{b:summary(c) for b,c in ss.items()} for m,ss in stats.items()}}

def main():
    races,excluded=load(sys.argv[1])
    early=run([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=run([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    candidates=[m for m in early["models"] if m.startswith("high")]
    selected={k:max(candidates,key=lambda m:early["models"][m]["all"][k]) for k in ("high2000Hit","high8000Hit")}
    report=dict(scope="Exploratory reused chronological split; historical availability of ability and average ST unverified. No race selection. Payout is a training label and evaluation field only. Fixed 10 distinct orders per race; return index is a flat 100 yen per order retrospective statistic.",valid=len(races),excluded=excluded,earlySelected=selected,early=early,late=late)
    Path(sys.argv[2]).write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print("HIGH_PAYOUT_REPLAY",json.dumps(report,ensure_ascii=False))
if __name__=="__main__":
    main()
