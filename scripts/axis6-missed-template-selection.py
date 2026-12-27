"""Select races AFTER missed-only upset-template forecasts, prior-only calibration.
High payout is a training/evaluation label only. Every selected race stays in denominator.
"""
import importlib.util,json,math,sys
from pathlib import Path
from collections import Counter,defaultdict
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(path))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
mr=module("mr","axis6-missed-neighbor-recovery.py");m=mr.m;b=mr.b
t=module("t","axis6-three-category-selection.py");p=t.p
MODES=("high_base","ordinary_base","template2","template5","template10")
def fit_templates(hist,raw,cut):
    seed=[r for r in hist if r[0]<"20261206"]
    source=[r for r in hist if "20261206"<=r[0]<cut]
    _,_,discover=m.mine(seed,source,raw)
    ids={r["rid"] for r in discover}
    bt=Counter();rt=Counter()
    for d,rid,x,y,pay in source:
        if rid in ids:
            rank=sorted(range(6),key=lambda k:(-x[k][0],k))
            bt[y]+=1;rt[tuple(rank.index(k) for k in y)]+=1
    train=[r for r in hist if r[0]<cut]
    return b.Model(train),b.Model([r for r in train if r[4]>=4000]),bt,rt,len(ids)
def order_features(x):
    av=[a for a,s in x];st=[s for a,s in x]
    rank=sorted(range(6),key=lambda k:(-av[k],k))
    top={k for k in rank if av[k]==av[rank[0]]}
    # Only morning ability/mean ST, no historical actual course or exhibition fields.
    fav={k for k in range(6) if k not in top and any(st[j]-st[k]>=.01999999 for j in (k-1,k+1) if 0<=j<6)}
    ctx=(b.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
    extra=(ctx[0],ctx[1],ctx[2],0 in rank[3:],sum(k>=3 for k in rank[:2]),min(len(fav),3),0 in top)
    return rank,top,fav,ctx,extra
def generate(hist,raw,cut,test):
    ordinary,high,bt,rt,n=fit_templates(hist,raw,cut)
    out=[]
    for date,rid,x,y,pay in test:
        rank,top,fav,ctx,extra=order_features(x)
        base=tuple(ordinary.predict(x,"group"));highbase=tuple(high.predict(x,"group",ordinary))
        allowed=[o for o in b.ORDERS if (m.band_rank(x,o[0])>=4 or not bool(top&set(o))) and any(k in fav for k in o[1:])]
        if len(allowed)>=10:
            template=sorted(allowed,key=lambda o:(-(bt[o]+1)*(rt[tuple(rank.index(k) for k in o)]+1),o))
        else:template=list(base)
        variants={"ordinary_base":base,"high_base":highbase}
        for k in (2,5,10):
            a=template[:k];variants[f"template{k}"]=tuple((a+[o for o in base if o not in a])[:10])
        strict=y not in base and y not in m.ability_orders(ordinary,x) and (m.band_rank(x,y[0])>=4 or not bool(top&set(y)))
        for mode,orders in variants.items():
            assert len(set(orders))==10
            out.append(dict(date=date,id=rid,mode=mode,x=x,y=y,pay=pay,top=orders,hit=y in orders,context=ctx,extra=extra,
                         strict=strict,active=len(allowed)>=10,agreement={o:sum(o in v for v in variants.values()) for o in orders},
                         ref=y in highbase))
    return out,n
class UpsetFit:
    def __init__(self,rows):
        self.total=Counter();self.tabs=[defaultdict(Counter) for _ in rows[0]["extra"]]
        for r in rows:
            h=int(r["strict"] and r["pay"]>=6000);self.total[h]+=1
            for t,k in zip(self.tabs,r["extra"]):t[k][h]+=1
    def multiplier(self,r):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        factors=[]
        for t,k in zip(self.tabs,r["extra"]):
            c=t[k];f=(c[1]+50*prior)/(sum(c.values())+50)/prior
            factors.append(math.log(f))
        return math.exp(sum(factors)/len(factors))
def metric(rs):
    n=len(rs)
    if not n:return dict(n=0)
    hit=sum(r["hit"] for r in rs);ret=[r["pay"] for r in rs if r["hit"]]
    return dict(n=n,hit=hit,hitRate=100*hit/n,high6000Events=sum(r["pay"]>=6000 for r in rs),high6000Hits=sum(r["hit"] and r["pay"]>=6000 for r in rs),
        strictEvents=sum(r["strict"] for r in rs),strictHits=sum(r["hit"] and r["strict"] for r in rs),
        returnIndex=100*sum(ret)/(1000*n),returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*n),
        gained=sum(r["hit"] and not r["ref"] for r in rs),lost=sum(r["ref"] and not r["hit"] for r in rs))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=m.load_raw(sys.argv[1]);raw.update(m.load_raw(sys.argv[2]))
    oldraw=defaultdict(list)
    for r in json.loads(Path(sys.argv[4]).read_text()):oldraw[r["raceId"]].append(r)
    oldtags={rid:t.i.old.group(rs)[1] for rid,rs in oldraw.items() if len(rs)==6 and all("morningScore" in r for r in rs)}
    early,n1=generate(hist,raw,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"])
    later,n2=generate(hist,raw,"20261216",[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);day=defaultdict(list);selected=defaultdict(list);coverage={}
    for r in early:cal[r["mode"]].append(r)
    for r in later:day[r["date"]].append(r)
    for date,rows in sorted(day.items()):
        assert all(r["date"]<date for rs in cal.values() for r in rs)
        up=UpsetFit(cal["ordinary_base"]);ranks={}
        for mode in MODES:
            fit=t.Fit(cal[mode],"rough");anyfit=p.Fit(cal[mode],"any")
            sub=[r for r in rows if r["mode"]==mode and (not mode.startswith("template") or r["active"])]
            for r in sub:
                r["high"]=fit.score(r);r["blend"]=r["high"]*math.sqrt(up.multiplier(r));r["any"]=anyfit.score(r)
            for score in ("high","blend","any"):
                ranks[mode,score]=sorted(sub,key=lambda r:(-r[score],r["id"]))
        for (mode,score),rs in ranks.items():
            for k in (10,15,20):
                selected[mode,score,k].extend(rs[:k])
        # Preserve exact high-baseline selection and compare template10 orders.
        mp={r["id"]:r for r in rows if r["mode"]=="template10"}
        for k in (10,15,20):
            selected["template10","matched_high",k].extend(mp[r["id"]] for r in ranks["high_base","high"][:k])
        # Exact saved score eligibility from earlier studies, no future payout/finish input.
        for name,tag in (("old_rough_gate","rough"),("old_hole_gate","hole"),("old_outer_gate","rough_outer")):
            for mode in ("template10","template5","high_base"):
                gate=[r for r in ranks[mode,"high"] if tag in oldtags.get(r["id"],[])]
                for k in (10,15,20):selected[mode,name,k].extend(gate[:k])
        coverage[date]=len(ranks["template10","high"])
        for r in rows:cal[r["mode"]].append(r)
    report=dict(scope="Previously explored Dec16–26. Templates train ONLY on strict misses Dec6–10 for early predictions and Dec6–15 for test. Calibration Dec11–15 then prior days; no current payout/outcome in scores. All selected races included, no actual-payout filtering, no deployment. 10 unique orders; template candidates with >=10 allowed orders; matched comparison uses exact high-baseline selection and fallback when necessary. Upset fit estimates historic joint strict miss and >=6000, not current outcome. Legacy gate uses saved morning score, old eligibility exact tags only, not old entire production system. No actual course, tilt, exhibition ST.",earlyMisses=n1,testMisses=n2,coverage=coverage,results={})
    for (mode,score,k),rs in selected.items():
        a=metric(rs)
        report["results"][f"{mode}/{score}/{k}"]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        if k==10 or (mode=="template10" and score in ("high","blend","matched_high")):
            print(mode,score,k,a["n"],a["hit"],a["high6000Events"],a["high6000Hits"],a["strictHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
