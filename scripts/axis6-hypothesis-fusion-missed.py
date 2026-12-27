"""Fuse initial scenario hypotheses with later missed-only upset templates.
Chronological replay, fixed ten orders, compare exact same selected races.
"""
import importlib.util,json,sys
from collections import defaultdict
from pathlib import Path
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(path));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
s=module("s","axis6-hypothesis-race-selection.py");mt=module("mt","axis6-missed-template-selection.py")
t=s.t;h=s.h;b=s.b
CATS=s.CATS;LIMITS=s.LIMITS
MODES=("base","first","miss10","first7_miss3","first5_miss5","first_intersection3")
def combine(first,miss,n):
    # reserve first 10-n, then distinct late templates, then fill from first.
    a=list(first[:10-n]);a.extend(o for o in miss if o not in a);a.extend(o for o in first if o not in a)
    return tuple(a[:10])
def prepare(hist,raw,cut,test):
    first=s.generate([r for r in hist if r[0]<cut],test)
    late,n=mt.generate(hist,raw,cut,test)
    miss={r["id"]:r for r in late if r["mode"]=="template10"}
    return first,miss,n
def candidates(rows,miss,fitcal,initial=False):
    by=defaultdict(list)
    for r in rows:by[r["cat"],r["id"]].append(r)
    fit={k:t.Fit(v,k[0]) for k,v in fitcal.items() if v}
    out=[]
    for (cat,rid),rs in by.items():
        base=next(r for r in rs if r["key"]=="base_all")
        hard=[r for r in rs if r["key"].endswith("/hard_filter")]
        def score(r):
            k=(cat,r["key"]);n=len(fitcal[k]);common=fit.get((cat,"base_all"))
            if common is None:return 0.
            w=n/(n+50);return (1-w)*common.score(r)+w*fit.get(k,common).score(r)
        first=sorted(hard,key=lambda r:(-score(r),r["key"]))[0] if hard else base
        later=miss[rid];a=tuple(first["top"]);z=tuple(later["top"]);baseorders=tuple(base["top"])
        rank,top,cond=h.context(base["x"])
        if first["key"]!="base_all" and later["active"]:
            name=first["key"].split("/")[0]
            ev=h.H[name][2];agree=tuple(o for o in z if h.event(ev,o,rank,top))
        else:agree=()
        # Intersection only: if fewer than three matching late orders, use available and keep rest original.
        toadd=[o for o in agree if o not in a][:3]
        intersect=tuple(list(a[:10-len(toadd)])+toadd)
        modes={"base":baseorders,"first":a,"miss10":z if later["active"] else baseorders,
             "first7_miss3":combine(a,z,3) if later["active"] else a,
             "first5_miss5":combine(a,z,5) if later["active"] else a,
             "first_intersection3":intersect}
        # Calibration features shared across forecast family; agreement isn't result-based.
        for mode,orders in modes.items():
            assert len(set(orders))==10
            out.append(dict(base,mode=mode,top=orders,hit=base["y"] in orders,ref=base["y"] in baseorders,
                       firstHit=base["y"] in a,firstKey=first["key"],agreement={o:sum(o in v for v in modes.values()) for o in orders}))
    return out
def metric(rs):
    a=h.metric(rs)
    if a["n"]:a["firstGained"]=sum(r["hit"] and not r["firstHit"] for r in rs);a["firstLost"]=sum(r["firstHit"] and not r["hit"] for r in rs)
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=mt.m.load_raw(sys.argv[1]);raw.update(mt.m.load_raw(sys.argv[2]))
    early,em,ne=prepare(hist,raw,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"])
    late,lm,nl=prepare(hist,raw,"20261216",[r for r in hist if r[0]>="20261216"]+fresh)
    firstcal=defaultdict(list);cal=defaultdict(list);day=defaultdict(list)
    # Initial chronological calibration: first hypothesis scored solely from prior calibration days; on first day fixed lexical tie.
    for date in sorted({r["date"] for r in early}):
        rs=[r for r in early if r["date"]==date]
        for r in candidates(rs,em,firstcal):cal[r["cat"],r["mode"]].append(r)
        for r in rs:firstcal[r["cat"],r["key"]].append(r)
    for r in late:day[r["date"]].append(r)
    selected=defaultdict(list);independent=defaultdict(list);allrows=defaultdict(list)
    for date,rs in sorted(day.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        cs=candidates(rs,lm,firstcal)
        by=defaultdict(list);ranks={}
        for r in cs:by[r["cat"],r["mode"]].append(r);allrows[r["cat"],r["mode"]].append(r)
        for cat in CATS:
            for mode in MODES:
                fit=t.Fit(cal[cat,mode],cat)
                rank=sorted(by[cat,mode],key=lambda r:(-fit.score(r),r["id"]))
                ranks[cat,mode]=rank
                for k in LIMITS:independent[cat,mode,k].extend(rank[:k])
        # Same baseline race selections for all variants; prevent cross-category overlap.
        for k in LIMITS:
            used=set()
            for cat in CATS:
                picks=[r for r in ranks[cat,"base"] if r["id"] not in used][:k]
                ids={r["id"] for r in picks};used.update(ids)
                for mode in MODES:selected[cat,mode,k].extend(r for r in by[cat,mode] if r["id"] in ids)
        for r in rs:firstcal[r["cat"],r["key"]].append(r)
        for r in cs:cal[r["cat"],r["mode"]].append(r)
    report=dict(scope="Previously explored Dec16–26; two families fused with 10 unique orders. First scenario hard event chosen by prior-day fit, late templates trained exclusively on strict missed/upset races (early Dec6–10, late Dec6–15). All-payout/use-specific baseline model, candidate scoring prior days. Categorical outcome labels for training only. Matched disjoint baseline selections main>hole>rough; independent selector alternative. No actual course/tilt/exhibition fields, no deployment, no prior forecast changes.",earlyMisses=ne,lateMisses=nl,matched={},independent={},all={})
    for name,sets in (("matched",selected),("independent",independent),("all",allrows)):
        for key,rs in sets.items():
            a=metric(rs);report[name]["/".join(map(str,key))]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
            if name=="matched" and key[-1] in (10,20):
                print(name,*key,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["firstGained"],a["firstLost"])
            if name=="independent" and key[-1]==10:
                print(name,*key,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
