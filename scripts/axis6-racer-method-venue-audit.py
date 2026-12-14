#!/usr/bin/env python3
"""Descriptive technique frequencies conditional on actual course and venue.
Never interpret wins by a technique as its attempted-success probability.
"""
import argparse, collections, json, pathlib, runpy
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
check=L["check"]
METHODS=L["METHODS"]
CUT="20261114"

def blank():
    return dict(starts=0,wins=0,top3=0,methodKnown=0,methods=dict.fromkeys(METHODS,0))
def add(t,r):
    t["starts"]+=1
    t["wins"]+=int(r["finish"]==1)
    t["top3"]+=int(r["finish"]<=3)
    if r["finish"]==1 and r.get("kimarite") in METHODS:
        t["methodKnown"]+=1
        t["methods"][r["kimarite"]]+=1

def summarize(races):
    parts={name:{dim:{} for dim in ("course","venueCourse","racerCourse","racerVenueCourse")} for name in ("earlier60","later16")}
    coverage={name:collections.Counter() for name in parts}
    for (date,venue,race),g in sorted(races.items()):
        if g["source"]!="official_k":continue
        period="earlier60" if date<CUT else "later16"
        if g["fixed"] is not False:
            coverage[period]["fixedExcluded"]+=1
            continue
        coverage[period]["races"]+=1
        for r in g["rows"]:
            c=r["actualCourse"];person=r["racerId"]
            check(type(c) is int and 1<=c<=6,"course")
            for dim,key in (("course",str(c)),("venueCourse",f"{venue}:{c}"),("racerCourse",f"{person}:{c}"),("racerVenueCourse",f"{person}:{venue}:{c}")):
                add(parts[period][dim].setdefault(key,blank()),r)
    for period,dims in parts.items():
        n=coverage[period]["races"]
        for dim,groups in dims.items():
            check(sum(t["starts"] for t in groups.values())==6*n,"start total")
            check(sum(t["wins"] for t in groups.values())==n,"winner total")
            check(sum(t["top3"] for t in groups.values())==3*n,"top3 total")
            for t in groups.values():
                check(sum(t["methods"].values())==t["methodKnown"]<=t["wins"]<=t["top3"]<=t["starts"],"method total")
    # Descriptive repeatability only; no model fitting or forecasting.
    support={}
    for dim in parts["earlier60"]:
        a,b=parts["earlier60"][dim],parts["later16"][dim]
        common=set(a)&set(b)
        support[dim]=dict(earlierGroups=len(a),laterGroups=len(b),sharedGroups=len(common),
                          earlier20Later5=sum(a[k]["starts"]>=20 and b[k]["starts"]>=5 for k in common),
                          bothWinMethod5=sum(a[k]["methodKnown"]>=5 and b[k]["methodKnown"]>=5 for k in common))
    return dict(scope="postrace_descriptive_method_frequency_only",coverage={k:dict(v) for k,v in coverage.items()},support=support,parts=parts,promotionAllowed=False,
                limits="Normal six-boat official K results only; fixed-entry and unknown status excluded. Actual course is a post-race label, not a forecast input. Method counts are winning incidence per start, not attempted technique success. Course and venue composition differ by period; no causal or prediction claim.")

def self_test():
    rows=[dict(boat=i,actualCourse=i,racerId=str(4000+i),finish=i,kimarite="逃げ" if i==1 else None) for i in range(1,7)]
    r={("20261113",1,1):dict(source="official_k",fixed=False,rows=rows),("20261114",1,1):dict(source="official_k",fixed=False,rows=rows),("20261114",1,2):dict(source="official_k",fixed=True,rows=rows),("20261213",1,1):dict(source="service",fixed=None,rows=rows)}
    out=summarize(r)
    check(out["coverage"]["later16"]=={"races":1,"fixedExcluded":1},"exclusion")
    check(out["parts"]["earlier60"]["racerCourse"]["4001:1"]["methods"]["逃げ"]==1,"winner technique")
    check(out["parts"]["later16"]["course"]["2"]["starts"]==1 and out["parts"]["later16"]["course"]["2"]["wins"]==0,"nonwinner denominator")
    print("AXIS_RACER_METHOD_VENUE_SELF_TEST passed")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root)
        out=summarize(races)
        check(out["coverage"]=={"earlier60":{"races":8348,"fixedExcluded":140},"later16":{"races":2174,"fixedExcluded":28}},"pinned cohort mismatch")
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
        print("AXIS_RACER_METHOD_VENUE_AUDIT",json.dumps({k:out[k] for k in ("coverage","support","promotionAllowed")},ensure_ascii=False,sort_keys=True))
