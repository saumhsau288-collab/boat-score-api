"""Second-place miss discovery and recovery, only prior missing-second races train replacement.
Retrospective, no current payout/result before forecast. Fixed ten unique orders.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-hypothesis-race-selection.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
h=s.h;t=s.t;b=s.b;p=s.p
MODES=("base","replace1","replace2","replace3","replace5","pair_preserve3")
def base_model(train):return h.Replay(train)
def getkeys(x,o):
    w,z,v=o; a,st=x[z];near=[j for j in (z-1,z+1) if 0<=j<6]
    return (z,1+sum(q>a for q,ts in x),1+sum(ts<st for q,ts in x),
            any(x[j][1]-st>=.01999999 for j in near),
            None if z==0 else x[z-1][1]-st>=.01999999,
            None if z==5 else x[z+1][1]-st>=.01999999,
            abs(w-z)==1,abs(v-z)==1,(w>=3,z>=3,v>=3))
def true_missing(base,y):
    return y[1] not in {o[1] for o in base}
class Recovery:
    def __init__(self,train,discovery,strict=False):
        self.old=base_model(train);self.tabs=[defaultdict(Counter) for _ in range(9)];self.total=Counter()
        self.count=Counter()
        for date,rid,x,y,pay in discovery:
            old=self.old.baseline(x,"hole")[:10]
            self.count["all"]+=1
            if not true_missing(old,y):continue
            self.count["missing2"]+=1
            if strict and 1+sum(a>x[y[1]][0] for a,st in x)<4:continue
            self.count["training_miss"]+=1
            pair={(o[0],o[2]) for o in old}
            self.count["matching13pair"]+=(y[0],y[2]) in pair
            if 2000<=pay<6000:self.count["hole_band"]+=1
            # Each possible unrepresented second (using actual 1/3 only as historical training label).
            absent=set(range(6))-{o[1] for o in old}
            for z in absent-{y[0],y[2]}:
                o=(y[0],z,y[2]);ok=int(z==y[1]);self.total[ok]+=1
                for tab,key in zip(self.tabs,getkeys(x,o)):tab[key][ok]+=1
        assert self.count["missing2"]>0
    def score(self,x,o):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        vals=[]
        for tab,key in zip(self.tabs,getkeys(x,o)):
            c=tab[key];vals.append(math.log((c[1]+30*prior)/(sum(c.values())+30)))
        return math.exp(sum(vals)/len(vals))
    def predict(self,model,x):
        base=tuple(model.baseline(x,"hole")[:10]);absent=set(range(6))-{o[1] for o in base}
        pairs={}
        for j,o in enumerate(base):pairs.setdefault((o[0],o[2]),j)
        candidates=[(w,z,v) for w,v in pairs for z in absent-{w,v}]
        ranked=sorted(candidates,key=lambda o:(-self.score(x,o)/math.sqrt(1+pairs[o[0],o[2]]),o))
        out={"base":base}
        for n in (1,2,3,5):
            k=min(n,len(ranked));out["replace"+str(n)]=tuple(list(base[:10-k])+ranked[:k])
        # Replace weakest order only if its 1/3 pair remains represented by the proposed addition or another order.
        keep=list(base)
        for o in ranked:
            if len(set(keep)-set(base))>=3:break
            if o in keep:continue
            trial=keep+[o];counts=Counter((q[0],q[2]) for q in trial)
            remove=next((q for q in reversed(keep) if q in base and counts[q[0],q[2]]>=2),None)
            if remove is not None:keep.remove(remove);keep.append(o)
        out["pair_preserve3"]=tuple(keep)
        assert all(len(set(v))==10 for v in out.values())
        return out
def gen(hist,cut,test,strict=False):
    rec=Recovery([r for r in hist if r[0]<"20261206"],[r for r in hist if "20261206"<=r[0]<cut],strict)
    model=base_model([r for r in hist if r[0]<cut]);rows=[];miss=Counter();trends=defaultdict(Counter)
    for date,rid,x,y,pay in test:
        preds=rec.predict(model,x);base=preds["base"];absent=set(range(6))-{o[1] for o in base}
        missing=true_missing(base,y);pair=(y[0],y[2]) in {(o[0],o[2]) for o in base}
        miss["all"]+=1;miss["missing2"]+=missing;miss["missing2_matching13"]+=missing and pair
        if missing:
            # Descriptive confirmation only, compare actual second with other omitted candidates in same missing cases.
            for z in absent-{y[0],y[2]}:
                ks=getkeys(x,(y[0],z,y[2]));ok=int(z==y[1])
                for lab,val in zip(("boat","rank","STrank","fast_any","fast_inner","fast_outer","adj_winner","adj_third","group_pattern"),ks):
                    trends[lab,str(val)][ok]+=1
        av=[a for a,st in x];st=[st for a,st in x];ctx=(b.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
        for mode,top in preds.items():
            rows.append(dict(date=date,id=rid,x=x,y=y,pay=pay,cat="hole",mode=mode,top=top,context=ctx,agreement={o:sum(o in v for v in preds.values()) for o in top},
                             hit=y in top,ref=y in base,missing2=missing,matching13=pair,secondCovered=y[1] in {o[1] for o in top}))
    return rows,dict(rec.count),dict(miss),{"/".join(k):dict(c) for k,c in trends.items()}
def metric(rs):
    a=h.metric(rs)
    if a["n"]:a.update(secondCoverage=sum(r["secondCovered"] for r in rs),secondMissRecovered=sum(r["hit"] and r["missing2"] for r in rs),matchedPairMisses=sum(r["missing2"] and r["matching13"] for r in rs))
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    strict=len(sys.argv)>4 and sys.argv[4]=="strict"
    early,dc,ec,_=gen(hist,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"],strict)
    test,dc2,tc,trends=gen(hist,"20261216",[r for r in hist if r[0]>="20261216"]+fresh,strict)
    cal=[r for r in early if r["mode"]=="base"];daily=defaultdict(list);stats=defaultdict(list)
    for r in test:daily[r["date"]].append(r);stats["all",r["mode"]].append(r)
    for date,rs in sorted(daily.items()):
        assert all(r["date"]<date for r in cal)
        fit=t.Fit(cal,"hole")
        base=[r for r in rs if r["mode"]=="base"];rank=sorted(base,key=lambda r:(-fit.score(r),r["id"]))
        for k in (10,15,20):
            ids={r["id"] for r in rank[:k]}
            for r in rs:
                if r["id"] in ids:stats["top"+str(k),r["mode"]].append(r)
        cal.extend(base)
    report=dict(scope="Experimental hole category baseline marginal trained prior cut. Replacement model exclusively second-place candidate misses in earlier Dec6–10 / Dec6–15 predictions using Dec1–5 baseline. Later Dec16–26 reused temporal test; fixed baseline selector calibrated prior days only. New candidate preserves first+third pair from baseline and proposes omitted second. 10 distinct orders. Outcome-conditioned miss figures only descriptive, all selected races included. No actual course/tilt/exhibition or current result/payout input; no deployment.",strictTraining=strict,discoveryCounts=dc2,testCounts=tc,testCandidateTrends=trends,results={})
    print("COUNTS",dc2,tc)
    for (cohort,mode),rs in stats.items():
        a=metric(rs);report["results"][cohort+"/"+mode]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        print(cohort,mode,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["secondCoverage"],a["secondMissRecovered"],a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
