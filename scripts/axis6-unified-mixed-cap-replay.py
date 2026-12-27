"""Historical mixed category caps and overlap priority; no live selection/deployment.
Frozen base order and calibration definitions from prior research. Same cohort.
"""
import importlib.util,json,math,sys,itertools
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("m",Path(__file__).with_name("axis6-unified-selection-slot-replay.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
s,u,r,h,t,b,p=m.s,m.u,m.r,m.h,m.t,m.b,m.p
POLICIES={k:s.POLICIES[k] for k in ("balanced_hole_legacy_rough","target_hole_legacy_rough")}
PRIORITIES={"hole_first":("main","hole","rough"),"rough_first":("main","rough","hole")}
CAPS=list(itertools.product((10,15,20),repeat=3))
MODES=("base","hole_recovery","hole_rough_recovery")

def metrics(rs):
    a=s.get_metric(rs)
    if rs:a.update(changes=sum(x["slot"]>=0 for x in rs),gained=sum(x["hit"] and not x["ref"] for x in rs),lost=sum(x["ref"] and not x["hit"] for x in rs))
    return a

def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=defaultdict(list)
    for v in json.loads(Path(sys.argv[3]).read_text()):raw[v["raceId"]].append(v)
    groups={k:u.old_group(v) for k,v in raw.items()}
    early,_=r.generate(hist,"20261211",[x for x in hist if "20261211"<=x[0]<"20261216"])
    late,_=r.generate(hist,"20261216",[x for x in hist if x[0]>="20261216"]+fresh)
    assert len({(x["id"],x["cat"]) for x in early+late})==len(early+late)
    cal=defaultdict(list);days=defaultdict(list);stats=defaultdict(list);bands=defaultdict(list)
    for x in early+late:
        x["group"]=groups.get(x["id"])
        assert tuple(x["top"])==u.valid(x["top"])
    for x in early:cal[x["cat"]].append(x)
    for x in late:days[x["date"]].append(x)
    for day,rows in sorted(days.items()):
        assert all(x["date"]<day for vs in cal.values() for x in vs)
        ranks={};risk={};alt={}
        for cat in u.CATS:
            cs=cal[cat];fit=t.Fit(cs,cat);anyfit=p.Fit(cs,"any")
            factors=s.group_factors(cs,cat,"group");risks={j:r.Risk(cs,j) for j in r.SLOTS}
            pool=[]
            for x in rows:
                if x["cat"]!=cat:continue
                a=fit.score(x);q=anyfit.score(x);f=factors.get(x["group"],1)
                pool.append((x,dict(target=a,balanced=math.sqrt(a*q),legacy_conditional=q*math.sqrt(f))))
                j=max(r.SLOTS,key=lambda j:(risks[j].score(x),-j))
                risk[cat,x["id"]]=risks[j].score(x)
                alt[cat,x["id"]]=r.modify(x,j)
                assert len(set(x["variants"][j]))==10 and len(set(x["variants"][j])-set(x["top"]))<=1
            for method in ("target","balanced","legacy_conditional"):
                ranks[cat,method]=[x for x,_ in sorted(pool,key=lambda z:(-z[1][method],z[0]["id"]))]
        # Store no day-of labels in any ranking or overlap resolution.
        for policy,methods in POLICIES.items():
            for priority,cats in PRIORITIES.items():
                for caps in CAPS:
                    limits=dict(zip(u.CATS,caps));key=(policy,priority,"-".join(map(str,caps)))
                    used=set();selected={}
                    for cat in cats:
                        picked=[x for x in ranks[cat,methods[cat]] if x["id"] not in used][:limits[cat]]
                        selected[cat]=picked;used.update(x["id"] for x in picked)
                    assert len(used)==sum(map(len,selected.values()))
                    for cat,picked in selected.items():
                        for mode in MODES:
                            n=0
                            if mode!="base" and cat=="hole":n=3 if policy=="target_hole_legacy_rough" else 1
                            if mode=="hole_rough_recovery" and cat=="rough":n=3
                            change={x["id"] for x in sorted(picked,key=lambda x:(-risk[cat,x["id"]],x["id"]))[:n]}
                            out=[alt[cat,x["id"]] if x["id"] in change else x for x in picked]
                            assert [x["id"] for x in picked]==[x["id"] for x in out]
                            stats[key+(mode,cat)].extend(out)
                            for lo,hi in ((0,10),(10,15),(15,20)):
                                bands[key+(mode,cat,f'{lo+1}-{hi}')].extend(out[lo:hi])
        for x in rows:cal[x["cat"]].append(x)
    results={}
    for (policy,priority,caps,mode,cat),rs in stats.items():
        baseline=stats[policy,priority,caps,"base",cat]
        assert [x["id"] for x in rs]==[x["id"] for x in baseline]
        key="/".join((policy,priority,caps,mode))
        results.setdefault(key,{})[cat]={"all":metrics(rs),"dec26":metrics([x for x in rs if x["date"]=="20261226"])}
    for key,v in results.items():
        for window in ("all","dec26"):
            a=[v[c][window] for c in u.CATS]
            n=sum(x["n"] for x in a)
            # Aggregate actual payout, using the fixed ten-point denominator for all.
            rs=[x for cat in u.CATS for x in stats[tuple(key.split("/"))+(cat,)] if window=="all" or x["date"]=="20261226"]
            assert len(rs)==n==len({x["id"] for x in rs})
            v.setdefault("total",{})[window]=metrics(rs)
    band_results={}
    for (policy,priority,caps,mode,cat,band),rs in bands.items():
        key='/'.join((policy,priority,caps,mode))
        band_results.setdefault(key,{}).setdefault(cat,{})[band]=metrics(rs) if rs else {'n':0}
    report=dict(rank_bands=band_results,scope="Exploratory reused Dec16–26. Fixed historical selected order models and prior-day target/any/historical-group calibration. Main always first; hole-before-rough versus reverse. Independently vary category cap 10,15,20. No forced fill beyond eligible data. Fixed10 unique orders; correction variants on exactly the same selected race IDs. Main never corrected. Hole adaptive3 on target and adaptive1 on balanced, optional rough adaptive3. All selected normal races counted, actual payout only evaluation, no live forecasts or app changes. Multiple comparisons; no independent validation.",policies=POLICIES,priorities=PRIORITIES,caps=CAPS,results=results)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
    for key,v in results.items():
        if key.split("/")[2] not in ("10-10-10","10-15-10","10-20-10","15-20-10","20-20-10"):continue
        if not key.endswith("/hole_recovery"):continue
        print(key,[(c,v[c]["all"]["n"],v[c]["all"]["hit"],round(v[c]["all"]["returnIndex"],1),round(v[c]["all"]["returnIndexExLargest"],1)) for c in ("main","hole","rough","total")],flush=True)
if __name__=="__main__":main()
