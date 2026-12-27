"""Recover missing candidates using only strict missed-race-derived adjustment factors.
Test on all later races, not just misses. Experimental display-only fields separately.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("m",Path(__file__).with_name("axis6-missed-nonability-hypotheses.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
b=m.b
FEATURES=("avg_faster_inner_002","avg_faster_outer_002","avg_faster_any_adj_002","avg_faster_both_002","ex_faster_inner_003","ex_fastest_or_tied","tilt_positive","tilt_positive_ex_adv")
MODES={
 "base":((),(),0),
 "avg_outer_23":(("avg_faster_outer_002",),(1,2),1),
 "avg_inner_23":(("avg_faster_inner_002",),(1,2),1),
 "avg_either_2":(("avg_faster_any_adj_002",),(1,),1),
 "avg_either_3":(("avg_faster_any_adj_002",),(2,),1),
 "avg_either_23":(("avg_faster_any_adj_002",),(1,2),1),
 "avg_either_23_half":(("avg_faster_any_adj_002",),(1,2),.5),
 "avg_either_1":(("avg_faster_any_adj_002",),(0,),1),
 "avg_both_23":(("avg_faster_both_002",),(1,2),1),
 "ex_fastest_23":(("ex_fastest_or_tied",),(1,2),1),
 "ex_inner_23":(("ex_faster_inner_003",),(1,2),1),
 "avg_ex_23":(("avg_faster_any_adj_002","ex_fastest_or_tied"),(1,2),1),
 "tilt_23":(("tilt_positive",),(1,2),1),
 "tilt_ex_23":(("tilt_positive_ex_adv",),(1,2),1),
}
def ratios(rows,raw):
    tab={}
    for f in FEATURES:
        yes=Counter();allc=Counter()
        for r in rows:
            v=r["feat"][f]
            if v is None:continue
            k=min(raw[r["rid"]][r["boat"]]["finish"],4)-1
            allc[k]+=1
            if v:yes[k]+=1
        p=b.smooth(allc,[.25]*4,30);q=b.smooth(yes,p,30)
        tab[f]=dict(n=sum(yes.values()),eligible=sum(allc.values()),ratios=[q[j]/p[j] for j in range(3)])
    return tab
def baseline(model,x):
    ps=[model.probs(x,k,"group") for k in range(6)]
    pats=model.patterns[b.context(x)]
    return {o:sum(math.log(ps[k][j]) for j,k in enumerate(o))+.5*math.log((pats[tuple(k>=3 for k in o)]+5)/(sum(pats.values())+40)) for o in b.ORDERS}
def metric(rows):
    if not rows:return dict(n=0)
    n=len(rows);hit=sum(r["hit"] for r in rows);ret=[r["pay"] for r in rows if r["hit"]]
    return dict(n=n,hit=hit,hitRate=100*hit/n,high6000Hits=sum(r["hit"] and r["pay"]>=6000 for r in rows),
         returnIndex=100*sum(ret)/(1000*n),returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*n),
         gained=sum(r["hit"] and not r["ref"] for r in rows),lost=sum(r["ref"] and not r["hit"] for r in rows))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=m.load_raw(sys.argv[1]);raw.update(m.load_raw(sys.argv[2]))
    _,_,discover=m.mine([r for r in hist if r[0]<"20261206"],[r for r in hist if "20261206"<=r[0]<"20261216"],raw)
    factors=ratios(discover,raw)
    missids={r["rid"] for r in discover}
    boat_template=Counter();rank_template=Counter()
    for d,rid,x,y,pay in hist:
        if rid not in missids:continue
        rank=sorted(range(6),key=lambda k:(-x[k][0],k))
        boat_template[y]+=1;rank_template[tuple(rank.index(k) for k in y)]+=1
    train=[r for r in hist if r[0]<"20261216"];test=[r for r in hist if r[0]>="20261216"]+fresh
    model=b.Model(train);stats=defaultdict(list)
    for d,rid,x,y,pay in test:
        base=baseline(model,x);ranked=sorted(base,key=lambda o:(-base[o],o));ref=y in ranked[:10]
        assert ranked[:10]==model.predict(x,"group")
        top={k for k in range(6) if x[k][0]==max(a for a,st in x)}
        strict=not ref and y not in m.ability_orders(model,x) and (m.band_rank(x,y[0])>=4 or not bool(top&set(y)))
        features=[m.candidate(x,raw.get(rid,{}),k) for k in range(6)]
        excomplete=all(m.est(raw.get(rid,{}).get(k,{}).get("exhibitionST")) for k in range(6))
        tiltcomplete=all(m.finite(raw.get(rid,{}).get(k,{}).get("tilt")) for k in range(6))
        cohorts=["all"]+(["strict_miss"] if strict else [])+(["high6000"] if pay>=6000 else [])+(["ex_complete"] if excomplete else [])+(["tilt_complete"] if tiltcomplete else [])+(["ex_tilt_complete"] if excomplete and tiltcomplete else [])
        predictions={}
        for mode,(fs,slots,w) in MODES.items():
            if any(f.startswith("ex_") for f in fs) and not excomplete:continue
            if any(f.startswith("tilt") for f in fs) and not tiltcomplete:continue
            if mode=="tilt_ex_23" and not excomplete:continue
            def score(o):
                log=0.
                for j in slots:
                    k=o[j]
                    if k not in top:
                        log+=sum(math.log(factors[f]["ratios"][j]) for f in fs if features[k][f] is True and factors[f]["n"]>=25)/max(1,len(fs))
                return base[o]+w*log
            ordered=sorted(base,key=lambda o:(-score(o),o))
            predictions[mode]=ordered[:10]
            if mode=="avg_either_23":
                picks=ranked[:5];predictions["base5_avg5"]=(picks+[o for o in ordered if o not in picks])[:10]
        # Standalone missed-race scenario: rank by exact prior upset templates, not ability score.
        abilityrank=sorted(range(6),key=lambda k:(-x[k][0],k))
        def upset(o):return m.band_rank(x,o[0])>=4 or not bool(top&set(o))
        allowed=[o for o in b.ORDERS if upset(o) and any(k not in top and features[k]["avg_faster_any_adj_002"] for k in o[1:])]
        if len(allowed)>=10:
            template=sorted(allowed,key=lambda o:(-(boat_template[o]+1)*(rank_template[tuple(abilityrank.index(k) for k in o)]+1),o))
            for count in (2,3,5,10):
                reserved=template[:count]
                predictions["miss_template_"+str(count)]=(reserved+[o for o in ranked if o not in reserved])[:10]
        else:
            for count in (2,3,5,10):predictions["miss_template_"+str(count)]=ranked[:10]
        for mode,orders in predictions.items():
            assert len(set(orders))==10
            for c in cohorts:
                if mode.startswith("ex_") or mode=="avg_ex_23":
                    if c!="ex_complete":continue
                if mode=="tilt_23" and c!="tilt_complete":continue
                if mode=="tilt_ex_23" and c!="ex_tilt_complete":continue
                stats[c,mode].append(dict(hit=y in orders,ref=ref,pay=pay,date=d))
    report=dict(scope="Train correction exclusively on strict missed/upset Dec6–15 (ability model trained Dec1–5); baseline trained Dec1–15; evaluate on all Dec16–26 races, previously explored. Apply log-ratio correction from missed cohort to non-max ability boats only. Fixed ten orders; no current outcome in score. Strict miss and high payout slices post-race only. Exhibition/tilt complete-case experiments only, pre-deadline capture unverified; unavailable Dec26. Separate missed-race template candidates: rank previous strict missed actual boat/rank orders with add-one smoothing, constrain predicted upset and non-max neighbor ST advantage in 2/3, reserve 2/3/5/10 slots. Not live integration.",factors=factors,results={})
    for (c,mode),rs in stats.items():
        a=metric(rs);report["results"][c+"/"+mode]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        if c in ("all","strict_miss","ex_complete","tilt_complete","ex_tilt_complete") and (c in ("all","strict_miss") or mode=="base" or mode.startswith(("ex_","tilt","avg_ex"))):
            print(c,mode,a["n"],a["hit"],round(a["hitRate"],1),a["high6000Hits"],round(a["returnIndex"],1),a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
