#!/usr/bin/env python3
"""Retrospective race mechanics: observed entry and actual ST, not forecast features."""
import argparse, collections, json, math, pathlib, runpy
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
check=L["check"]
METHODS=L["METHODS"]
CUT="20261114"
def valid_st(x):
    return type(x) in (int,float) and math.isfinite(x) and 0<=x<=.5
def bucket(delta):
    if delta>=.05-1e-9:return "outer_faster_05"
    if delta<=-.05+1e-9:return "inner_faster_05"
    return "within_05"
def rblank():
    return dict(races=0,outerCourseWins=0,outerCourseTop3=0,outerBoatWins=0,methods=dict.fromkeys(METHODS,0),unknownMethod=0)
def radd(t,rows,winner):
    t["races"]+=1
    t["outerCourseWins"]+=int(winner["actualCourse"]>=4)
    t["outerBoatWins"]+=int(winner["boat"]>=4)
    t["outerCourseTop3"]+=sum(r["actualCourse"]>=4 and r["finish"]<=3 for r in rows)
    method=winner.get("kimarite")
    if method in METHODS:t["methods"][method]+=1
    else:t["unknownMethod"]+=1
def bblank():
    return dict(starts=0,wins=0,top3=0,methods=dict.fromkeys(METHODS,0),unknownWinningMethod=0)
def badd(t,r):
    t["starts"]+=1
    t["top3"]+=int(r["finish"]<=3)
    if r["finish"]==1:
        t["wins"]+=1
        if r.get("kimarite") in METHODS:t["methods"][r["kimarite"]]+=1
        else:t["unknownWinningMethod"]+=1
def analyze(races):
    out={}
    for period in ("earlier60","later16"):
        out[period]=dict(coverage=collections.Counter(),entry={},entryStart={},adjacent={},venueEntryStart={},venueAdjacent={})
    for (date,venue,race),g in sorted(races.items()):
        if g["source"]!="official_k":continue
        period="earlier60" if date<CUT else "later16"
        p=out[period];cov=p["coverage"]
        if g["fixed"] is not False:
            cov["fixedExcluded"]+=1;continue
        rows=sorted(g["rows"],key=lambda r:r["actualCourse"])
        check(len(rows)==6 and [r["actualCourse"] for r in rows]==list(range(1,7)),"course permutation")
        check(sorted(r["boat"] for r in rows)==list(range(1,7)) and sorted(r["finish"] for r in rows)==list(range(1,7)),"boat/finish permutation")
        winner=next(r for r in rows if r["finish"]==1)
        entry="changed" if any(r["boat"]!=r["actualCourse"] for r in rows) else "identity"
        cov["races"]+=1
        radd(p["entry"].setdefault(entry,rblank()),rows,winner)
        if not all(valid_st(r.get("actualST")) for r in rows):
            cov["missingSixST"]+=1
            continue
        cov["sixST"]+=1
        start=bucket(min(r["actualST"] for r in rows[:3])-min(r["actualST"] for r in rows[3:]))
        key=entry+":"+start
        radd(p["entryStart"].setdefault(key,rblank()),rows,winner)
        radd(p["venueEntryStart"].setdefault(str(venue)+":"+key,rblank()),rows,winner)
        for i in range(1,6):
            r=rows[i]
            st=bucket(rows[i-1]["actualST"]-r["actualST"])
            key=str(r["actualCourse"])+":"+entry+":"+st
            badd(p["adjacent"].setdefault(key,bblank()),r)
            badd(p["venueAdjacent"].setdefault(str(venue)+":"+key,bblank()),r)
    for period,p in out.items():
        cov=p["coverage"]
        check(cov["sixST"]+cov["missingSixST"]==cov["races"],"ST denominator")
        for dim,total in (("entry",cov["races"]),("entryStart",cov["sixST"]),("venueEntryStart",cov["sixST"])):
            check(sum(t["races"] for t in p[dim].values())==total,"race denominator")
            for t in p[dim].values():
                check(sum(t["methods"].values())+t["unknownMethod"]==t["races"],"method denominator")
        for dim in ("adjacent","venueAdjacent"):
            check(sum(t["starts"] for t in p[dim].values())==5*cov["sixST"],"adjacent denominator")
            for t in p[dim].values():
                check(sum(t["methods"].values())+t["unknownWinningMethod"]==t["wins"]<=t["top3"]<=t["starts"],"adjacent counts")
    return dict(scope="postrace_entry_actual_start_method_descriptive_only",periods=out,promotionAllowed=False,limits="Actual course and actual ST are post-race observations, not exhibition ST or pre-race features. Normal official K results, nonfixed only. Observational associations, not causation or predictive performance. No odds, weather, wave or payout data. Technique counts are winning incidence, not attempted success. Venue subgroups may be sparse.")
def self_test():
    rows=[dict(boat=i,actualCourse=i,finish=i,racerId=str(4000+i),actualST=.2 if i<=3 else .1,kimarite="逃げ" if i==1 else None) for i in range(1,7)]
    missing=[dict(r) for r in rows];missing[0]["actualST"]=None
    changed=[dict(r) for r in rows];changed[2]["boat"],changed[3]["boat"]=4,3
    data={("20261113",1,1):dict(source="official_k",fixed=False,rows=rows),("20261114",1,1):dict(source="official_k",fixed=False,rows=changed),("20261114",1,2):dict(source="official_k",fixed=False,rows=missing),("20261114",1,3):dict(source="official_k",fixed=True,rows=rows)}
    o=analyze(data)["periods"]
    check(o["earlier60"]["entryStart"]["identity:outer_faster_05"]["races"]==1,"start direction")
    check(o["later16"]["coverage"]["missingSixST"]==1,"missing ST")
    check(o["later16"]["entryStart"]["changed:outer_faster_05"]["races"]==1,"entry change")
    check(o["later16"]["adjacent"]["4:changed:outer_faster_05"]["starts"]==1,"adjacent")
    check(bucket(.049)=="within_05" and bucket(-.05)=="inner_faster_05","threshold")
    print("AXIS_ENTRY_START_METHOD_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root);out=analyze(races)
        check(out["periods"]["earlier60"]["coverage"]["races"]==8348 and out["periods"]["later16"]["coverage"]["races"]==2174,"pinned cohort")
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_ENTRY_START_METHOD_AUDIT",json.dumps({p:{k:v for k,v in d.items() if k in ("coverage","entry","entryStart")} for p,d in out["periods"].items()},ensure_ascii=False,sort_keys=True))
