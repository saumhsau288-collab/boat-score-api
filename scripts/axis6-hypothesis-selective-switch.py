"""Selective scenario switch only when previous paired data support improvement.
Fixed baseline race selection, disjoint main>hole>rough. No latest results.
"""
import importlib.util,json,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-hypothesis-race-selection.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
h=s.h;t=s.t;b=s.b
LIMITS=(10,15,20);CATS=s.CATS
MODES=("baseline","hard_all","switch_global","switch_context")
CAP=8000;MIN=20;LOCAL_MIN=8
def delta(r):
    if r["cat"]=="main":return int(r["hit"])-int(r["ref"])
    return (int(r["hit"])-int(r["ref"]))*min(CAP,r["pay"])/1000 if h.payout_target(r["cat"],r["pay"]) else 0.
def push(tab,r):
    # Prior data only, observed paired outcome on exactly the same race.
    for key in ((r["cat"],r["key"]), (r["cat"],r["key"],r["context"])):
        c=tab[key];c[0]+=1;c[1]+=delta(r)
def pick(candidates,tab,contextual):
    eligible=[]
    for r in candidates:
        n,z=tab[r["cat"],r["key"]]
        if n<MIN:continue
        g=z/(n+30)
        if contextual:
            ln,lz=tab[r["cat"],r["key"],r["context"]]
            if ln<LOCAL_MIN:continue
            g=(lz+20*g)/(ln+20)
        threshold=.02 if r["cat"]=="main" else .05
        if g>threshold:eligible.append((g,r))
    return sorted(eligible,key=lambda x:(-x[0],x[1]["key"]))[0][1] if eligible else None
def metric(rs):
    a=s.summarize(rs)
    a["switched"]=sum(r["key"]!="base_all" for r in rs)
    a["variantUses"]=dict(Counter(r["key"] for r in rs))
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early=s.generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"])
    later=s.generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);days=defaultdict(list);tables={k:defaultdict(lambda:[0,0.]) for k in LIMITS}
    for r in early:
        cal[r["cat"],r["key"]].append(r)
        if r["key"]!="base_all" and not r["key"].endswith("/baseline"):
            for tab in tables.values():push(tab,r)
    for r in later:days[r["date"]].append(r)
    selected=defaultdict(list);daily={}
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        ranks={};by=defaultdict(list);scores={}
        for cat in CATS:
            common=t.Fit(cal[cat,"base_all"],cat)
            rank=[]
            for r in rs:
                if r["cat"]!=cat:continue
                key=r["key"]
                if key=="base_all":rank.append(dict(r,score=common.score(r)))
                elif not key.endswith("/baseline"):by[cat,r["id"]].append(r)
            ranks[cat]=sorted(rank,key=lambda r:(-r["score"],r["id"]))
            # Same prior-fit ranking as prior fixed hard policy.
            for key in {r["key"] for (c,rid),rows in by.items() if c==cat for r in rows if r["key"].endswith("/hard_filter")}:
                n=len(cal[cat,key]);fit=t.Fit(cal[cat,key],cat) if n else common
                scores[cat,key]=(common,fit,n/(n+50))
        daily[date]={}
        for k in LIMITS:
            used=set();updates=[]
            for cat in CATS:
                picks=[r for r in ranks[cat] if r["id"] not in used][:k]
                used.update(r["id"] for r in picks)
                forecasts=defaultdict(list)
                for r in picks:
                    cand=by[cat,r["id"]];hard=[q for q in cand if q["key"].endswith("/hard_filter")]
                    def sc(q):
                        common,fit,w=scores[cat,q["key"]]
                        return (1-w)*common.score(q)+w*fit.score(q)
                    forecasts["baseline"].append(r)
                    forecasts["hard_all"].append(sorted(hard,key=lambda q:(-sc(q),q["key"]))[0] if hard else r)
                    forecasts["switch_global"].append(pick(cand,tables[k],False) or r)
                    forecasts["switch_context"].append(pick(cand,tables[k],True) or r)
                    updates.extend(cand)
                for m,rows in forecasts.items():
                    selected[cat,m,k].extend(rows)
                    daily[date][f"{cat}/{m}/{k}"]=metric(rows)
            # Only prior selected cohort updates; no same-date peeking.
            for r in updates:push(tables[k],r)
        for r in rs:cal[r["cat"],r["key"]].append(r)
    report={"scope":"Reused Dec16–26. Prior-only paired deltas initialized from Dec11–15 forecast replay, then updated only on previous selected races. Same baseline selected races across modes. Main objective hit delta; hole/rough capped (8000 yen) target payout delta, threshold .05 units/1000; shrinkage 30, context shrinkage 20, global n>=20, local n>=8. Fixed thresholds, not tuned during test. No live deployment or alteration. Multiple models exploratory, not independent.","daily":daily,"results":{}}
    for (cat,m,k),rs in selected.items():
        a=metric(rs);report["results"][f"{cat}/{m}/{k}"]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        print(cat,m,k,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),"switch",a["switched"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
