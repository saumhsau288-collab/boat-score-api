"""Pre-race risk of missing second while first/third pair is correct.
Chronological risk calibration and selective replacement; all selected races counted.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("r",Path(__file__).with_name("axis6-second-place-miss-recovery.py"))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
b=r.b;t=r.t;h=r.h
LIMITS=(10,15,20)
ALT=("replace1","replace2","replace3","pair_preserve3")
def features(row):
    x=row["x"];top=row["top"];a=[v for v,st in x];st=[st for v,st in x]
    omitted=set(range(6))-{o[1] for o in top};pairs=Counter((o[0],o[2]) for o in top)
    fast=any(any(st[j]-st[k]>=.01999999 for j in (k-1,k+1) if 0<=j<6) for k in omitted)
    high=max((a[k] for k in omitted),default=-100)
    return (len(omitted),0 in omitted,any(k>=4 for k in omitted),any(st[k]<=min(st) for k in omitted),
        fast,min(len(pairs),8),max(pairs.values()),len({o[0] for o in top}),len({o[2] for o in top}),
        high>=max(a)-5,row["context"][0],row["context"][1],row["context"][2])
def target(row):return bool(row["missing2"] and row["matching13"])
class Risk:
    def __init__(self,rows):
        self.tabs=[defaultdict(Counter) for _ in features(rows[0])];self.total=Counter()
        for row in rows:
            y=int(target(row));self.total[y]+=1
            for tab,k in zip(self.tabs,features(row)):tab[k][y]+=1
    def score(self,row):
        p=(self.total[1]+1)/(sum(self.total.values())+2)
        vals=[]
        for tab,k in zip(self.tabs,features(row)):
            c=tab[k];v=(c[1]+40*p)/(sum(c.values())+40)
            vals.append(math.log(v/p))
        # Shrunk feature ranking, not a calibrated probability.
        return p*math.exp(sum(vals)/len(vals))
class Gain:
    def __init__(self,rows):
        self.tabs=defaultdict(lambda:[0,0.]);self.global_=defaultdict(lambda:[0,0.])
        for base,alt in rows:
            m=alt["mode"];d=(int(alt["hit"])-int(base["hit"]))*min(base["pay"],8000)/1000
            self.global_[m][0]+=1;self.global_[m][1]+=d
            for j,k in enumerate(features(base)):
                c=self.tabs[m,j,k];c[0]+=1;c[1]+=d
    def score(self,base,mode):
        n,d=self.global_[mode];prior=d/(n+50)
        vals=[]
        for j,k in enumerate(features(base)):
            a,z=self.tabs[mode,j,k];vals.append((z+40*prior)/(a+40))
        return sum(vals)/len(vals)
def grouped(rows):
    by=defaultdict(dict)
    for q in rows:by[q["id"]][q["mode"]]=q
    return by
def paired(rows):
    return [(v["base"],v[m]) for v in grouped(rows).values() for m in ALT]
def metric(rows):
    a=r.metric(rows)
    if a["n"]:a.update(riskEvents=sum(target(q) for q in rows),riskRecovery=sum(q["hit"] and target(q) for q in rows),switches=sum(q["mode"]!="base" for q in rows))
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early,*_=r.gen(hist,"20261211",[z for z in hist if "20261211"<=z[0]<"20261216"])
    test,*_=r.gen(hist,"20261216",[z for z in hist if z[0]>="20261216"]+fresh)
    cal=[q for q in early if q["mode"]=="base"];pairs=paired(early);days=defaultdict(list);stats=defaultdict(list);daily={}
    for q in test:days[q["date"]].append(q)
    for date,rows in sorted(days.items()):
        assert all(q["date"]<date for q in cal)
        risk=Risk(cal);gain=Gain(pairs);fit=t.Fit(cal,"hole");by=grouped(rows)
        base=[v["base"] for v in by.values()]
        rank=sorted(base,key=lambda q:(-fit.score(q),q["id"]))
        risk_rank=sorted(base,key=lambda q:(-risk.score(q),q["id"]))
        day={}
        for k in LIMITS:
            picks=rank[:k]
            # Independent risk-only cohort: test if event is more frequent than original selected races.
            for mode in ("base","replace1","replace3"):
                stats["risk_only",mode,k].extend(by[q["id"]][mode] for q in risk_rank[:k])
            stats["matched","base",k].extend(picks)
            priority=sorted(picks,key=lambda q:(-risk.score(q),q["id"]))
            for budget in (1,3,5):
                chosen={q["id"] for q in priority[:budget]}
                for mode in ("replace1","replace3"):
                    switched=[by[q["id"]][mode] if q["id"] in chosen else q for q in picks]
                    stats["matched",f"risk{budget}_{mode}",k].extend(switched)
            switched=[]
            for q in picks:
                modes=sorted(ALT,key=lambda mode:(-gain.score(q,mode),mode))
                mode=modes[0]
                switched.append(by[q["id"]][mode] if gain.score(q,mode)>.02 else q)
            stats["matched","prior_gain_gate",k].extend(switched)
            day[str(k)]={"baseline":metric(picks),"risk_only":metric(risk_rank[:k]),"gain_gate":metric(switched)}
        daily[date]=day
        cal.extend(base);pairs.extend(paired(rows))
    report=dict(scope="Reused Dec16–26 temporal replay. Risk target is historically correct 1/3 pair and missing actual second. Fit only prior-day baseline results; features from pre-race forecast coverage, ability/mean ST. Risk-only independent cohort vs fixed original hole selector. Matched selective replacements top1/3/5 risk races daily, or prior paired capped-payout gain >.02 units; no current outcome in scoring. Ten distinct orders. No deployment.",globalRiskEvents=sum(target(q) for q in test if q["mode"]=="base"),total=len(test)//len(r.MODES),results={},daily=daily)
    for (cohort,mode,k),rs in stats.items():
        a=metric(rs);report["results"][f"{cohort}/{mode}/{k}"]={"all":a,"dec26":metric([q for q in rs if q["date"]=="20261226"])}
        if k in (10,20):print(cohort,mode,k,a["n"],a["hit"],a["riskEvents"],a["riskRecovery"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["switches"],a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
