#!/usr/bin/env python3
"""Exploratory score-layout stratification of the already examined 14-day cohort.
No deployment, live storage, odds, or postrace course as forecast input.
"""
import argparse, collections, json, math, pathlib, runpy
V=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-venue-chronological-replay.py")))
R=V["R"];L=V["L"];check=V["check"];MODES=V["MODES"];CUT=V["CUT"]
GROUPS=tuple(f"{p}:{g}" for p in ("boat1","inner23","outer456") for g in ("close","clear"))
def layout(inputs):
    check(len(inputs)==6 and {x["boat"] for x in inputs}==set(range(1,7)) and all(set(x)=={"boat","racerId","score"} and type(x["score"]) in (float,int) and math.isfinite(x["score"]) for x in inputs),"invalid pre-race layout")
    order=sorted(inputs,key=lambda x:(-x["score"],x["boat"]))
    gap=order[0]["score"]-order[1]["score"]
    # Tied leader is its own abstention, not a boat-number tie-break feature.
    if gap==0:return "tie"
    b=order[0]["boat"];p="boat1" if b==1 else "inner23" if b<=3 else "outer456"
    return p+":"+("close" if gap<=5 else "clear")
def bucket():
    return V["bucket"]()
def blank_groups():
    return {g:bucket() for g in (*GROUPS,"tie")}
def choose(t):
    # Prespecified research-only fallback. Not tuned to the second period.
    if t["n"]<50:return "national"
    best=max(MODES,key=lambda m:(t["hits"][m],-MODES.index(m)))
    return best if t["hits"][best]-t["hits"]["national"]>=3 else "national"
def replay(races):
    days=collections.defaultdict(list)
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    periods={p:blank_groups() for p in ("earlier","later")}
    venues={str(v):{p:blank_groups() for p in periods} for v in range(1,25)}
    day_effects={};hist={};selection=None;later_rows=[];skipped=0
    for date,groups in sorted(days.items()):
        phase="earlier" if date<CUT else "later"
        if phase=="later" and selection is None:
            selection={g:choose(t) if g!="tie" else "national" for g,t in periods["earlier"].items()}
        for (_,v,_),g in groups:
            if g["source"]!="service":continue
            rr=g["rows"]
            if not R["eligible"](rr,date) or not hist:skipped+=1;continue
            inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rr]
            label=layout(inp)
            actual=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            hits={m:actual in V["forecast"](inp,hist,v,m) for m in MODES}
            V["add"](periods[phase][label],hits)
            V["add"](venues[str(v)][phase][label],hits)
            V["add"](day_effects.setdefault(date,blank_groups())[label],hits)
            if phase=="later":later_rows.append((label,hits))
        # Never update history from a race on the same date as any forecast.
        for (_,v,_),g in groups:V["update"](hist,v,g["rows"])
    check(selection is not None,"later period missing")
    selected={"n":0,"nationalHits":0,"selectedHits":0,"gain":0,"loss":0}
    for label,h in later_rows:
        a,b=h["national"],h[selection[label]]
        selected["n"]+=1;selected["nationalHits"]+=int(a);selected["selectedHits"]+=int(b)
        selected["gain"]+=int(b and not a);selected["loss"]+=int(a and not b)
    for phase,groups in periods.items():
        for label,t in groups.items():
            for m in MODES:
                check(sum(v[phase][label]["hits"][m] for v in venues.values())==t["hits"][m],"venue hits")
                check(0<=t["hits"][m]<=t["n"],"hit bounds")
            check(sum(v[phase][label]["n"] for v in venues.values())==t["n"],"venue denominator")
            for m in MODES[1:]:
                check(t["hits"][m]-t["hits"]["national"]==t["gain"][m]-t["loss"][m],"paired contrast")
    check(selected["n"]==sum(t["n"] for t in periods["later"].values()) and selected["selectedHits"]-selected["nationalHits"]==selected["gain"]-selected["loss"],"selected totals")
    return dict(scope="exploratory_reused_dates_not_independent_G2",periods=periods,byVenue=venues,byDate=day_effects,selectedFromEarlier=selection,selectedLater=selected,skipped=skipped,promotionAllowed=False,limits="Both periods already examined in other research. No independent validation or live G2 predictions. Score-leader location and <=5-point gap strata are exploratory. No payout analysis; result-linked IDs and publication timing incomplete. Future dated untouched cohort required.")
def self_test():
    inp=[dict(boat=b,racerId=str(4000+b),score=70-b) for b in range(1,7)]
    check(layout(inp)=="boat1:close","inner clear label")
    check(layout([dict(r,score=90 if r["boat"]==6 else r["score"]) for r in inp])=="outer456:clear","outer label")
    check(layout([dict(r,score=69 if r["boat"]==2 else r["score"]) for r in inp])=="tie","tie")
    check(choose(dict(n=49,hits=dict(national=0,venue=40,venue_person=30)))=="national","sample gate")
    check(choose(dict(n=100,hits=dict(national=50,venue=52,venue_person=51)))=="national","gain gate")
    check(choose(dict(n=100,hits=dict(national=50,venue=53,venue_person=53)))=="venue","stable tie")
    def rows(day):
        return [dict(r,finish=r["boat"],model=R["MODEL"],capturedAt=day+"T00:00:00Z",deadlineAt=day+"T01:00:00Z") for r in inp]
    sample={("20261129",1,1):dict(source="official_k",rows=rows("2026-11-29")),("20261206",1,1):dict(source="service",rows=rows("2026-12-06")),("20261207",1,1):dict(source="service",rows=rows("2026-12-07"))}
    out=replay(sample);check(out["selectedLater"]["n"]==1 and out["selectedFromEarlier"]["boat1:close"]=="national","chronological fallback")
    print("AXIS_VENUE_LAYOUT_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root);out=replay(races)
        # Verify previous replay totals on the exact same population before stratifying.
        expected={"earlier":(796,340,341,340),"later":(771,340,343,331)}
        for phase,t in out["periods"].items():
            actual=(sum(q["n"] for q in t.values()),*(sum(q["hits"][m] for q in t.values()) for m in MODES))
            check(actual==expected[phase],"baseline parity")
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_VENUE_LAYOUT_RESULT",json.dumps({k:out[k] for k in ("periods","selectedFromEarlier","selectedLater","skipped","promotionAllowed")},ensure_ascii=False))
