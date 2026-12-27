"""Prediction first: generate every race's ten orders, then rank race/forecast fit.
Research only. Usage: python3 scripts/axis6-prediction-first-race-selection.py input.json output.json
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("fusion",Path(__file__).with_name("axis6-high-payout-order-fusion.py"))
fusion=importlib.util.module_from_spec(spec);spec.loader.exec_module(fusion)
joint=fusion.joint;base=joint.base
MODES=("4000_marginal","4000_sequential","6000_sequential_pattern","adaptive_st")
LIMITS=(10,15,20)

def generate(train,test):
    prior=base.Model(train)
    a=joint.Joint([r for r in train if r[4]>=4000],prior)
    b=joint.Joint([r for r in train if r[4]>=6000],prior)
    out=[]
    for date,rid,x,y,pay in test:
        p=a.predict(x);q=b.predict(x)
        av=[v for v,s in x];st=[s for v,s in x]
        close=abs(min(st[:3])-min(st[3:]))<=.02000001
        modes={"4000_marginal":p["marginal"],"4000_sequential":p["sequential"],
               "6000_sequential_pattern":q["sequential_pattern"],
               "adaptive_st":p["sequential"] if close else fusion.quota(p["marginal"],q["sequential_pattern"],5)}
        feat=(base.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
        for m,top in modes.items():
            assert len(set(top))==10
            out.append(dict(date=date,id=rid,x=x,context=feat,mode=m,top=top,
                            y=y,pay=pay,hit=y in top,agreement={o:sum(o in t for t in modes.values()) for o in top}))
    return out

def feature_keys(row,i,o):
    x=row["x"];av=[a for a,s in x]
    ranks=tuple(1+sum(a>av[k] for a in av) for k in o)
    rankbin=0 if i<3 else 1 if i<6 else 2
    ctx=row["context"];agree=row["agreement"][o]
    return (rankbin,o,(rankbin,o),ranks,(ctx[0],o),(ctx[1:],joint.pattern(o)),(rankbin,agree))

class Fit:
    def __init__(self,rows,target):
        self.tabs=[defaultdict(Counter) for _ in range(7)];self.total=Counter()
        for r in rows:
            for i,o in enumerate(r["top"]):
                hit=int(o==r["y"] and (r["pay"]>=4000 if target=="high" else True))
                self.total[hit]+=1
                for t,k in zip(self.tabs,feature_keys(r,i,o)):t[k][hit]+=1
    def score(self,r):
        # Each mutually exclusive projected order gets a smoothed historical match rate.
        # The sum is a ranking score, not guaranteed calibrated probability.
        p=(self.total[1]+.5)/(sum(self.total.values())+1)
        def smooth(c,prior,n):return (c[1]+n*prior)/(sum(c.values())+n)
        scores=[]
        for i,o in enumerate(r["top"]):
            k=feature_keys(r,i,o);t=self.tabs
            rank=smooth(t[0][k[0]],p,80)
            exact=smooth(t[1][k[1]],rank,40)
            joint_rank=smooth(t[2][k[2]],exact,40)
            ability=smooth(t[3][k[3]],rank,40)
            context=smooth(t[4][k[4]],exact,40)
            composition=smooth(t[5][k[5]],rank,60)
            agreement=smooth(t[6][k[6]],rank,60)
            scores.append((joint_rank+ability+context+composition+agreement)/5)
        return sum(scores)

def metric(rs):
    n=len(rs);hit=sum(r["hit"] for r in rs);hi=sum(r["hit"] and r["pay"]>=4000 for r in rs)
    return dict(n=n,hit=hit,hitRate=100*hit/n,high4000=sum(r["pay"]>=4000 for r in rs),
                high4000Hit=hi,high4000HitRate=100*hi/n,
                high8000Hit=sum(r["hit"] and r["pay"]>=8000 for r in rs),
                returnIndex=100*sum(r["pay"] for r in rs if r["hit"])/(1000*n))

def select(rows,method,k):
    days=defaultdict(list)
    for r in rows:days[r["date"]].append(r)
    # Fixed model, or choose one forecast per race by highest prior-calibration score.
    picks=[]
    for rs in days.values():
        by_id=defaultdict(list)
        for r in rs:by_id[r["id"]].append(r)
        unique=[max(v,key=lambda r:r[method]) for v in by_id.values()]
        picks.extend(sorted(unique,key=lambda r:(-r[method],r["id"]))[:k])
    assert len({r["id"] for r in picks})==len(picks)
    returns=[r["pay"] for r in picks if r["hit"]]
    daily={d:metric([r for r in picks if r["date"]==d]) for d in days}
    return dict(metric(picks),days=len(days),modeUses=dict(Counter(r["mode"] for r in picks)),
                largestReturn=max(returns,default=0),returnIndexExLargest=100*(sum(returns)-max(returns,default=0))/(1000*len(picks)),
                positiveDays=sum(v["returnIndex"]>100 for v in daily.values()),byDate=daily)

def main():
    races,excluded=base.load(sys.argv[1])
    early=generate([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=generate([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    fits={m:{t:Fit([r for r in early if r["mode"]==m],t) for t in ("high","any")} for m in MODES}
    for r in late:
        r["high"]=fits[r["mode"]]["high"].score(r);r["any"]=fits[r["mode"]]["any"].score(r)
        r["balanced"]=math.sqrt(r["high"]*r["any"])
    result={}
    for m in MODES+("adaptive_best_forecast",):
        rows=[r for r in late if r["mode"]==m] if m in MODES else late
        result[m]={"all":metric(rows) if m in MODES else None,
                   "selected":{k:{s:select(rows,s,k) for s in ("high","any","balanced")} for k in LIMITS}}
    report=dict(scope="Prediction-first. All eligible races get ten orders from each model before any race is selected. Candidate order match rates learned only from Dec 11–15 predictions produced by Dec 1–10 training. Dec 16–25 replay models train through Dec 15. No test actual payout/results in fit or selection. Reused exploratory dates, feature time availability unverified, no deployment; eligible sample not entire national card. Scores are uncalibrated ranking estimates.",valid=len(races),excluded=excluded,early=len(early)//len(MODES),late=len(late)//len(MODES),results=result)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__": main()
