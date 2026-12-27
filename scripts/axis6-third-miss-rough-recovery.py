"""Rough 3rd-slot omission recovery and prior-day risk selection, fixed first/second pairs.
Only prior omitted-third outcomes train recovery. Evaluate all selected outcomes.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(path));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
s=module("s","axis6-hypothesis-race-selection.py");t=s.t;h=s.h;b=s.b
MODES=("base","replace1","replace2","replace3","replace5","pair_preserve3")
def keys(x,o):
    w,v,z=o;a,st=x[z];near=[k for k in (z-1,z+1) if 0<=k<6]
    return (z,1+sum(q>a for q,ts in x),1+sum(ts<st for q,ts in x),any(x[k][1]-st>=.01999999 for k in near),
            None if z==0 else x[z-1][1]-st>=.01999999,None if z==5 else x[z+1][1]-st>=.01999999,
            abs(w-z)==1,abs(v-z)==1,(w>=3,v>=3,z>=3))
class Recovery:
    def __init__(self,seed,discovery):
        old=h.Replay(seed);self.tabs=[defaultdict(Counter) for _ in range(9)];self.total=Counter();self.count=Counter()
        for date,rid,x,y,pay in discovery:
            base=old.baseline(x,"rough")[:10];self.count["all"]+=1
            absent=set(range(6))-{o[2] for o in base}
            if y[2] not in absent:continue
            self.count["miss3"]+=1
            self.count["matched12"]+=(y[0],y[1]) in {(o[0],o[1]) for o in base}
            self.count["high6000"]+=pay>=6000
            for z in absent-{y[0],y[1]}:
                ok=int(z==y[2]);self.total[ok]+=1
                for tab,k in zip(self.tabs,keys(x,(y[0],y[1],z))):tab[k][ok]+=1
    def score(self,x,o):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        return math.exp(sum(math.log((tab[k][1]+30*prior)/(sum(tab[k].values())+30)) for tab,k in zip(self.tabs,keys(x,o)))/len(self.tabs))
    def predict(self,model,x):
        base=tuple(model.baseline(x,"rough")[:10])
        absent=set(range(6))-{o[2] for o in base};pairs={}
        for j,o in enumerate(base):pairs.setdefault((o[0],o[1]),j)
        cands=[(w,v,z) for w,v in pairs for z in absent-{w,v}]
        rank=sorted(cands,key=lambda o:(-self.score(x,o)/math.sqrt(1+pairs[o[:2]]),o))
        out={"base":base}
        for n in (1,2,3,5):
            k=min(n,len(rank));out["replace"+str(n)]=tuple(list(base[:10-k])+rank[:k])
        keep=list(base)
        for o in rank:
            if len(set(keep)-set(base))>=3:break
            c=Counter(q[:2] for q in keep+[o])
            rem=next((q for q in reversed(keep) if q in base and c[q[:2]]>=2),None)
            if rem is not None:keep.remove(rem);keep.append(o)
        out["pair_preserve3"]=tuple(keep)
        assert all(len(set(v))==10 for v in out.values())
        return out
def feat(row):
    x=row["x"];top=row["top"];a=[v for v,st in x];st=[st for v,st in x]
    absent=set(range(6))-{o[2] for o in top};pairs=Counter(o[:2] for o in top)
    return (len(absent),0 in absent,any(k>=4 for k in absent),any(st[k]<=min(st) for k in absent),
        any(any(st[j]-st[k]>=.01999999 for j in (k-1,k+1) if 0<=j<6) for k in absent),
        len(pairs),max(pairs.values()),len({o[0] for o in top}),len({o[1] for o in top}),
        row["context"][0],row["context"][1],row["context"][2])
class Risk:
    def __init__(self,rs):
        self.tabs=[defaultdict(Counter) for _ in feat(rs[0])];self.total=Counter()
        for r in rs:
            y=int(r["miss3"] and r["pair12"]);self.total[y]+=1
            for tab,k in zip(self.tabs,feat(r)):tab[k][y]+=1
    def score(self,r):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        return prior*math.exp(sum(math.log((tab[k][1]+40*prior)/(sum(tab[k].values())+40)/prior) for tab,k in zip(self.tabs,feat(r)))/len(self.tabs))
def generate(hist,cut,test):
    rec=Recovery([r for r in hist if r[0]<"20261206"],[r for r in hist if "20261206"<=r[0]<cut]);model=h.Replay([r for r in hist if r[0]<cut])
    rows=[];counts=Counter();trends=defaultdict(Counter)
    for date,rid,x,y,pay in test:
        modes=rec.predict(model,x);base=modes["base"]
        absent=set(range(6))-{o[2] for o in base};miss=y[2] in absent;pair=y[:2] in {o[:2] for o in base}
        counts["all"]+=1;counts["miss3"]+=miss;counts["matched12_miss3"]+=miss and pair
        if miss:
            for z in absent-{y[0],y[1]}:
                for label,k in zip(("boat","rank","STrank","fast_any","fast_inner","fast_outer","adj_first","adj_second","group"),keys(x,(y[0],y[1],z))):
                    trends[label,str(k)][int(z==y[2])]+=1
        a=[v for v,t in x];st=[t for v,t in x];ctx=(b.context(x),max(a)-min(a)<10,abs(st[2]-st[3])<.01999999)
        for mode,orders in modes.items():
            rows.append(dict(date=date,id=rid,x=x,y=y,pay=pay,cat="rough",mode=mode,top=orders,context=ctx,
                agreement={o:sum(o in v for v in modes.values()) for o in orders},hit=y in orders,ref=y in base,
                miss3=miss,pair12=pair,thirdCovered=y[2] in {o[2] for o in orders}))
    return rows,dict(rec.count),dict(counts),{"/".join(k):dict(c) for k,c in trends.items()}
def metric(rs):
    a=h.metric(rs)
    if a["n"]:a.update(riskEvents=sum(r["miss3"] and r["pair12"] for r in rs),riskRecovery=sum(r["hit"] and r["miss3"] for r in rs),
        thirdCoverage=sum(r["thirdCovered"] for r in rs),switches=sum(r["mode"]!="base" for r in rs))
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early,*_=generate(hist,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"])
    late,train,counts,trends=generate(hist,"20261216",[r for r in hist if r[0]>="20261216"]+fresh)
    cal=[r for r in early if r["mode"]=="base"];day=defaultdict(list);stats=defaultdict(list)
    for r in late:day[r["date"]].append(r);stats["all",r["mode"],0].append(r)
    for date,rs in sorted(day.items()):
        assert all(r["date"]<date for r in cal)
        base=[r for r in rs if r["mode"]=="base"];by={(r["id"],r["mode"]):r for r in rs}
        risk=Risk(cal);fit=t.Fit(cal,"rough")
        rank=sorted(base,key=lambda r:(-fit.score(r),r["id"]));riskrank=sorted(base,key=lambda r:(-risk.score(r),r["id"]))
        for k in (10,15,20):
            for m in MODES:
                for cohort,sel in (("matched",rank[:k]),("risk_only",riskrank[:k])):
                    stats[cohort,m,k].extend(by[r["id"],m] for r in sel)
            picks=rank[:k];priority=sorted(picks,key=lambda r:(-risk.score(r),r["id"]))
            for n in (1,3):
                ids={r["id"] for r in priority[:n]}
                stats["matched",f"risk{n}_replace1",k].extend(by[r["id"],"replace1"] if r["id"] in ids else r for r in picks)
        cal.extend(base)
    report=dict(scope="Previously explored Dec16–26, rough baseline >=4000. Recovery trained only prior missed-third races Dec6–10 or Dec6–15 with older Dec1–5 forecast. Candidate replacements preserve actual predicted 1/2 pair, target omitted third. Current actual pair not used. Prior-day risk calibration; selection target >=6000 for baseline. Fixed 10 distinct orders. Outcome-conditioned trends descriptive, no deployment.",train=train,test=counts,trends=trends,results={})
    print("COUNTS",train,counts)
    for key,rs in stats.items():
        a=metric(rs);report["results"]["/".join(map(str,key))]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        if key[-1] in (0,10,20):
            print(*key,a["n"],a["hit"],a["targetHits"],a["riskEvents"],a["riskRecovery"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
