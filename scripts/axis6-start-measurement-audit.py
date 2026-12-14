#!/usr/bin/env python3
"""Retrospective measurement audit: archived average ST versus historical actual ST."""
import argparse, collections, datetime, json, math, pathlib, runpy
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
check=L["check"]
iso=L["lib"]["iso"]
MODES=("archivedAverage","personalHistory","equalBlend")
JST=datetime.timezone(datetime.timedelta(hours=9))
def valid(v):
    return type(v) in (int,float) and math.isfinite(v) and 0<=v<=.5
def update(history,rows):
    for r in rows:
        st=r.get("actualST")
        if valid(st):
            h=history.setdefault(r["racerId"],[0,0.])
            h[0]+=1;h[1]+=st
def saved_average(r,date):
    try:
        return valid(r.get("averageST")) and iso(r["capturedAt"])<iso(r["deadlineAt"]) and iso(r["deadlineAt"]).astimezone(JST).strftime("%Y%m%d")==date
    except (ValueError,KeyError,TypeError):return False
def blank():
    return dict(n=0,absoluteErrorSum=0.,signedErrorSum=0.,squaredErrorSum=0.)
def measure(t,pred,actual):
    d=pred-actual;t["n"]+=1;t["absoluteErrorSum"]+=abs(d);t["signedErrorSum"]+=d;t["squaredErrorSum"]+=d*d
def finish(t):
    n=t["n"]
    return dict(n=n,mae=t["absoluteErrorSum"]/n if n else None,bias=t["signedErrorSum"]/n if n else None,rmse=math.sqrt(t["squaredErrorSum"]/n) if n else None)
def gap(st):
    d=min(st[:3])-min(st[3:])
    return "outer_faster_05" if d>=.05-1e-9 else "inner_faster_05" if d<=-.05+1e-9 else "within_05"
def audit(races):
    byday=collections.defaultdict(list)
    for key,g in sorted(races.items()):byday[key[0]].append((key,g))
    hist={};coverage=collections.Counter();boat={m:blank() for m in MODES};strata={};daily={};venues={}
    gap_counts={m:collections.Counter() for m in MODES}
    for date,groups in sorted(byday.items()):
        day={m:blank() for m in MODES}
        for (_,venue,_),g in groups:
            if g["source"]!="service":continue
            coverage["serviceRaces"]+=1
            rows=sorted(g["rows"],key=lambda r:r["boat"])
            check([r["boat"] for r in rows]==list(range(1,7)),"boat order")
            values={m:[] for m in MODES}
            actual=[];eligible=0
            for r in rows:
                coverage["serviceStarts"]+=1
                if not saved_average(r,date):
                    coverage["missingOrInvalidAverage"]+=1;continue
                if not valid(r.get("actualST")):
                    coverage["missingActual"]+=1;continue
                n,total=hist.get(r["racerId"],(0,0.))
                if n<5:
                    coverage["historyUnder5"]+=1;continue
                coverage["matchedStarts"]+=1;eligible+=1
                av=r["averageST"];hp=total/n;y=r["actualST"]
                preds=dict(archivedAverage=av,personalHistory=hp,equalBlend=(av+hp)/2)
                band="5_9" if n<10 else "10_19" if n<20 else "20_plus"
                st=strata.setdefault(band,{m:blank() for m in MODES})
                v=venues.setdefault(str(venue),{m:blank() for m in MODES})
                for m,pred in preds.items():
                    for t in (boat[m],day[m],st[m],v[m]):measure(t,pred,y)
                    values[m].append(pred)
                actual.append(y)
            # Evaluate gap categories only on complete matched six-boat races.
            # Restrict actual entry to identity so comparison does not assume
            # that actual-course ordering was known before the start.
            if eligible==6:
                coverage["completeMatchedRaces"]+=1
                if all(r.get("actualCourse")==r["boat"] for r in rows):
                    coverage["completeMatchedIdentityRaces"]+=1
                    observed=gap(actual)
                    for m in MODES:
                        p=gap(values[m]);gap_counts[m][observed+":"+p]+=1
        if day["archivedAverage"]["n"]:daily[date]={m:finish(t) for m,t in day.items()}
        # No outcomes from the current date can enter any measurement estimate.
        for _,g in groups:update(hist,g["rows"])
    n=coverage["matchedStarts"]
    check(n>0 and all(t["n"]==n for t in boat.values()),"matched sample")
    check(coverage["serviceStarts"]==sum(coverage[k] for k in ("missingOrInvalidAverage","missingActual","historyUnder5","matchedStarts")),"coverage denominator")
    check(coverage["serviceRaces"]==1567 and coverage["serviceStarts"]==9402,"pinned sample")
    check(all(sum(c.values())==coverage["completeMatchedIdentityRaces"] for c in gap_counts.values()),"gap sample")
    return dict(scope="retrospective_start_measurement_only",coverage=dict(coverage),metrics={m:finish(t) for m,t in boat.items()},byHistoryCount={b:{m:finish(t) for m,t in d.items()} for b,d in strata.items()},byVenue={v:{m:finish(t) for m,t in d.items()} for v,d in venues.items()},byDate=daily,gapConfusion={m:dict(c) for m,c in gap_counts.items()},promotionAllowed=False,limits="Result-linked identities and historical outcomes lack independently verified publication timestamps. Archived averageST is not exhibition ST. Matched sample only, actual ST outside source range excluded. Gap comparison is conditioned on observed identity entry, a post-race subset, not live prediction performance. No finish prediction or coefficient adoption.")
def self_test():
    check(valid(.15) and not valid(None) and not valid(float("nan")),"ST range")
    check(gap([.20]*3+[.15]*3)=="outer_faster_05","gap")
    t=blank();measure(t,.20,.10);measure(t,.10,.20)
    f=finish(t);check(abs(f["mae"]-.1)<1e-9 and abs(f["bias"])<1e-9,"metrics")
    h={};update(h,[dict(racerId="4001",actualST=.13),dict(racerId="4001",actualST=None)])
    check(h["4001"]==[1,.13],"history")
    r=dict(averageST=.14,capturedAt="2026-11-30T00:00:00Z",deadlineAt="2026-11-30T01:00:00Z")
    check(saved_average(r,"20261130") and not saved_average(r,"20261201"),"capture date")
    print("AXIS_START_MEASUREMENT_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root);out=audit(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_START_MEASUREMENT_AUDIT",json.dumps({k:out[k] for k in ("coverage","metrics","byHistoryCount","gapConfusion","promotionAllowed")},ensure_ascii=False,sort_keys=True))
