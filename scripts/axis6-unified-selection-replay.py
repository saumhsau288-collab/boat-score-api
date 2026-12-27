"""Selection-only ablation of the integrated base orders. No live input or deployment.
All 120-derived base order sets fixed; only the race ranking/eligibility changes.
Calibration is chronological, Dec16–26 already explored. All selected races counted.
"""
import importlib.util,json,math,sys
from collections import defaultdict,Counter
from pathlib import Path
spec=importlib.util.spec_from_file_location("u",Path(__file__).with_name("axis6-unified-research-method.py"))
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
r,h,t,b,p=u.r,u.h,u.t,u.b,u.p
MODES=("target","any","balanced","legacy_conditional","target_legacy","legacy_gate","scenario_soft","risk_low")
LIMITS=(10,15,20)
POLICIES={m:{"main":"target","hole":m,"rough":m} for m in MODES}
POLICIES.update({"balanced_hole_legacy_rough":{"main":"target","hole":"balanced","rough":"legacy_conditional"},"target_hole_legacy_rough":{"main":"target","hole":"target","rough":"legacy_conditional"},"balanced_hole_any_rough":{"main":"target","hole":"balanced","rough":"any"}})

def target(cat,pay):return h.payout_target(cat,pay)
def shape(row):
    _,_,conditions=h.context(row["x"])
    return tuple(name for name,(cat,trig,_) in h.H.items() if cat==row["cat"] and conditions[trig])
def group_factors(cal,cat,key):
    hits=[v for v in cal if v["hit"] and v[key] is not None]
    prior=(sum(target(cat,v["pay"]) for v in hits)+1)/(len(hits)+2)
    by=defaultdict(list)
    for v in hits:by[v[key]].append(v)
    return {k:((sum(target(cat,v["pay"]) for v in vs)+25*prior)/(len(vs)+25))/prior for k,vs in by.items()}
def get_metric(rs):
    if not rs:return {"n":0,"hitRate":None,"returnIndex":None,"returnIndexExLargest":None}
    a=h.metric(rs);n=len(rs);ret=[x["pay"] for x in rs if x["hit"]];dates={x["date"] for x in rs}
    a.update(targetEvents=sum(target(x["cat"],x["pay"]) for x in rs),high4000Hits=sum(x["hit"] and x["pay"]>=4000 for x in rs),
      high8000Hits=sum(x["hit"] and x["pay"]>=8000 for x in rs),largestReturn=max(ret,default=0),
      positiveDays=sum(h.metric([x for x in rs if x["date"]==d])["returnIndex"]>100 for d in dates),
      days=len(dates),minLeaveOneDayOut=min((h.metric([x for x in rs if x["date"]!=d]).get("returnIndex",0) for d in dates),default=None),
      oldCovered=sum(x["group"] is not None for x in rs))
    return a

def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);score=defaultdict(list)
    for v in json.loads(Path(sys.argv[3]).read_text()):score[v["raceId"]].append(v)
    groups={rid:u.old_group(v) for rid,v in score.items()}
    early,_=r.generate(hist,"20261211",[x for x in hist if "20261211"<=x[0]<"20261216"])
    late,_=r.generate(hist,"20261216",[x for x in hist if x[0]>="20261216"]+fresh)
    assert len({(x["id"],x["cat"]) for x in early+late})==len(early+late)
    for x in early+late:
        x["group"]=groups.get(x["id"]);x["shape"]=shape(x)
        assert tuple(x["top"])==u.valid(x["top"])
    cal=defaultdict(list);days=defaultdict(list)
    for x in early:cal[x["cat"]].append(x)
    for x in late:days[x["date"]].append(x)
    stats=defaultdict(list);daily={}
    for day,rows in sorted(days.items()):
        assert all(x["date"]<day for vs in cal.values() for x in vs)
        ranked={}
        for cat in u.CATS:
            cs=cal[cat];fit=t.Fit(cs,cat);anyfit=p.Fit(cs,"any")
            legacy=group_factors(cs,cat,"group");hypo=group_factors(cs,cat,"shape")
            risks={j:r.Risk(cs,j) for j in r.SLOTS}
            pool=[x for x in rows if x["cat"]==cat]
            scored=[]
            for x in pool:
                a=fit.score(x);q=anyfit.score(x)
                f=legacy.get(x["group"],1);sf=hypo.get(x["shape"],1)
                risk=max(z.score(x) for z in risks.values())
                scores={"target":a,"any":q,"balanced":math.sqrt(a*q),
                    "legacy_conditional":q*math.sqrt(f),"target_legacy":a*math.sqrt(f),
                    "legacy_gate":a,"scenario_soft":a*math.sqrt(sf),"risk_low":a*(1-min(1,risk))}
                scored.append((x,scores))
            for mode in MODES:
                # Main selection is held exactly constant across hole/rough policies.
                use="target" if cat=="main" else mode
                s=[(x,v) for x,v in scored if use!="legacy_gate" or x["group"] in (("hole",) if cat=="hole" else ("rough","outer"))]
                ranked[cat,mode]=[x for x,v in sorted(s,key=lambda z:(-z[1][use],z[0]["id"]))]
        daily[day]={}
        for mode,policy in POLICIES.items():
            for limit in LIMITS:
                used=set();daily[day][f"{mode}/{limit}"]={}
                for cat in u.CATS:
                    picked=[x for x in ranked[cat,policy[cat]] if x["id"] not in used][:limit]
                    used.update(x["id"] for x in picked)
                    stats[cat,mode,limit].extend(picked)
                    daily[day][f"{mode}/{limit}"][cat]=get_metric(picked)
        for x in rows:cal[x["cat"]].append(x)
    results={}
    for (cat,mode,limit),rs in stats.items():
        a=get_metric(rs);base=stats[cat,"target",limit];overlap=len({x["id"] for x in rs}&{x["id"] for x in base})
        results[f"{cat}/{mode}/{limit}"]={"all":a,"dec26":get_metric([x for x in rs if x["date"]=="20261226"]),"sameAsTarget":overlap}
        if limit==10 and (cat!="main" or mode=="target"):
            print(cat,mode,limit,a["n"],a.get("hit"),round(a.get("returnIndex") or 0,1),round(a.get("returnIndexExLargest") or 0,1),a.get("targetHits"),a.get("positiveDays"),overlap,flush=True)
    report=dict(scope="Exploratory previously viewed Dec16–26. Fixed integrated baseline orders for every race and category; no order correction or current result use for selection. Train through Dec15; early calibration Dec11–15 using prior Dec1–10 models, then prior-day updates. Historic verified result cohort only. Old group missing is neutral for soft modifiers, strict gate excludes. Target hole 2000–5999 rough >=6000; any score not a probability; 10/15/20 maximum, no backfill. Main unchanged, disjoint priority main>hole>rough. Actual payout for evaluation only. No live selection/app changes.",policies=POLICIES,dates=sorted(days),calibrationRaces=len(early)//3,testRaces=len(late)//3,results=results,daily=daily)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
