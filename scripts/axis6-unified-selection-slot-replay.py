"""Matched order correction on frozen selection rules, historical only.
No current day result or selection. Selection fitted on baseline orders only.
"""
import importlib.util,json,math,sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-unified-selection-replay.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
u,r,h,t,b,p=s.u,s.r,s.h,s.t,s.b,s.p
POLICIES={k:s.POLICIES[k] for k in ("target","balanced_hole_legacy_rough","target_hole_legacy_rough")}
CAPS=(10,15,20)
MODES=("base","adaptive1","adaptive3","category_fixed")
def adapt(picked,risks,cat,n):
    if n==0:return picked
    # Same risk ranking as previous recovery study; no outcome in choice.
    j={x["id"]:max(r.SLOTS,key=lambda j:(risks[j].score(x),-j)) for x in picked}
    change={x["id"] for x in sorted(picked,key=lambda x:(-risks[j[x["id"]]].score(x),x["id"]))[:n]}
    out=[]
    for x in picked:
        if x["id"] in change:
            q=r.modify(x,j[x["id"]])
            new=x["variants"][j[x["id"]]]
            assert len(set(new))==len(set(x["top"]))==10
            assert len(set(new)-set(x["top"]))<=1
            out.append(q)
        else:out.append(x)
    assert [x["id"] for x in out]==[x["id"] for x in picked]
    return out
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=defaultdict(list)
    for v in json.loads(Path(sys.argv[3]).read_text()):raw[v["raceId"]].append(v)
    groups={k:u.old_group(v) for k,v in raw.items()}
    early,_=r.generate(hist,"20261211",[x for x in hist if "20261211"<=x[0]<"20261216"])
    late,_=r.generate(hist,"20261216",[x for x in hist if x[0]>="20261216"]+fresh)
    assert len({(x["id"],x["cat"]) for x in early+late})==len(early+late)
    cal=defaultdict(list);days=defaultdict(list);stats=defaultdict(list);daily={}
    for x in early+late:
        x["group"]=groups.get(x["id"])
        assert tuple(x["top"])==u.valid(x["top"])
    for x in early:cal[x["cat"]].append(x)
    for x in late:days[x["date"]].append(x)
    for day,rows in sorted(days.items()):
        assert all(x["date"]<day for vs in cal.values() for x in vs)
        ranks={};risk={}
        for cat in u.CATS:
            cs=cal[cat];fit=t.Fit(cs,cat);anyfit=p.Fit(cs,"any")
            factors=s.group_factors(cs,cat,"group")
            risk[cat]={j:r.Risk(cs,j) for j in r.SLOTS}
            pool=[]
            for x in rows:
                if x["cat"]!=cat:continue
                a=fit.score(x);q=anyfit.score(x);f=factors.get(x["group"],1)
                pool.append((x,dict(target=a,balanced=math.sqrt(a*q),legacy_conditional=q*math.sqrt(f))))
            for method in ("target","balanced","legacy_conditional"):
                ranks[cat,method]=[x for x,_ in sorted(pool,key=lambda z:(-z[1][method],z[0]["id"]))]
        daily[day]={}
        for policy,methods in POLICIES.items():
            for cap in CAPS:
                used=set()
                for cat in u.CATS:
                    selected=[x for x in ranks[cat,methods[cat]] if x["id"] not in used][:cap]
                    used.update(x["id"] for x in selected)
                    for mode in MODES:
                        n=0 if mode=="base" else 1 if mode=="adaptive1" else 3 if mode=="adaptive3" else u.SLOT_LIMIT[cat]
                        # Leave main intact across all comparisons.
                        out=adapt(selected,risk[cat],cat,n if cat!="main" else 0)
                        key=(policy,cat,cap,mode)
                        stats[key].extend(out);daily[day]["/".join(map(str,key))]=r.metric(out)
        for x in rows:cal[x["cat"]].append(x)
    results={}
    for (policy,cat,cap,mode),rs in stats.items():
        base=stats[policy,cat,cap,"base"]
        assert [x["id"] for x in rs]==[x["id"] for x in base]
        a=s.get_metric(rs);a.update(changes=sum(x["slot"]>=0 for x in rs),gained=sum(x["hit"] and not x["ref"] for x in rs),lost=sum(x["ref"] and not x["hit"] for x in rs))
        key="/".join(map(str,(policy,cat,cap,mode)))
        results[key]=dict(all=a,dec26=s.get_metric([x for x in rs if x["date"]=="20261226"]))
        if cap==10 and cat!="main":print(key,a["n"],a["hit"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["targetHits"],a["gained"],a["lost"],a["changes"],flush=True)
    report=dict(scope="Exploratory Dec16–26 previously seen. Selection-only policies fixed from preceding exploration; same selected race IDs for every order correction, all races in denominator, main unchanged. Base selection score and risk calibration only prior days. Ten unique orders, at most one exchange per changed race, up to 1/3 changes per category/day or main0 hole3 rough1. No live selection, no deployment. Actual payouts only evaluation. Not a prospective result.",policies=POLICIES,results=results,daily=daily)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
