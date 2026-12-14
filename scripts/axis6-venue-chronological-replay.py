#!/usr/bin/env python3
"""Venue-only chronological research; no production or KV writes."""
import argparse, collections, json, math, pathlib, runpy
R=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-chronological-replay-90d.py")))
L=R["L"];check=R["check"];clamp=R["clamp"];ORDERS=R["ORDERS"];WEIGHTS=R["WEIGHTS"]
MODES=("national","venue","venue_person")
CUT="20261207"
MIN_TRAIN=30
PRIOR=60
def blank():return dict(n=0,rank=[0,0,0])
def update(h,venue,rows):
    for r in rows:
        b=r["boat"]
        for k in (("national",b),("venue",venue,b),("person",r["racerId"],b)):
            q=h.setdefault(k,blank());q["n"]+=1
            if r["finish"]<=3:q["rank"][r["finish"]-1]+=1
def forecast(inputs,h,v,mode):
    check(mode in MODES and len(inputs)==6 and {x["boat"] for x in inputs}==set(range(1,7)),"inputs")
    check(all(set(x)=={"boat","racerId","score"} and type(x["score"]) in (float,int) and math.isfinite(x["score"]) for x in inputs),"pre-race fields only")
    table={}
    for x in inputs:
        b=x["boat"];g=h.get(("national",b),blank());loc=h.get(("venue",v,b),blank());person=h.get(("person",x["racerId"],b),blank())
        z=[]
        for pos in range(3):
            q=(g["rank"][pos]+1)/(g["n"]+6)
            p=(loc["rank"][pos]+PRIOR*q)/(loc["n"]+PRIOR)
            pp=(person["rank"][pos]+20*q)/(person["n"]+20)
            national=clamp(5*math.log(q*6),-8,8)
            venue=clamp(5*math.log(p/q),-4,4) if mode!="national" and loc["n"]>=MIN_TRAIN else 0
            individual=clamp(5*math.log(pp/q),-4,4) if mode=="venue_person" and person["n"]>=5 else 0
            z.append(x["score"]*WEIGHTS[pos]+national+venue+individual)
        table[b]=z
    return sorted(ORDERS,key=lambda o:(-sum(table[b][i] for i,b in enumerate(o)),o))[:10]
def bucket():return {"n":0,"hits":dict.fromkeys(MODES,0),"gain":dict.fromkeys(MODES[1:],0),"loss":dict.fromkeys(MODES[1:],0)}
def add(t,hits):
    t["n"]+=1
    for m,h in hits.items():t["hits"][m]+=int(h)
    for m in MODES[1:]:
        t["gain"][m]+=int(hits[m] and not hits["national"])
        t["loss"][m]+=int(hits["national"] and not hits[m])
def replay(races):
    days=collections.defaultdict(list);hist={};periods={k:bucket() for k in ("selection","evaluation")}
    venues={str(v):{k:bucket() for k in periods} for v in range(1,25)}
    rows=[];skipped=0
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    selected=None
    for date,groups in sorted(days.items()):
        part="selection" if date<CUT else "evaluation"
        if part=="evaluation" and selected is None:
            # Select only on the earlier seven days. Prefer baseline on ties,
            # and require >=30 paired evaluation races before even reporting a venue candidate.
            selected={}
            for v,q in venues.items():
                a=q["selection"]
                selected[v]=max(MODES,key=lambda m:(a["hits"][m],-MODES.index(m))) if a["n"]>=30 else "national"
        for (_,v,_),g in groups:
            if g["source"]!="service":continue
            rr=g["rows"]
            if not R["eligible"](rr,date) or not hist:skipped+=1;continue
            inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rr]
            actual=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            preds={m:forecast(inp,hist,v,m) for m in MODES}
            hits={m:actual in p for m,p in preds.items()}
            add(periods[part],hits);add(venues[str(v)][part],hits)
            if part=="evaluation":rows.append((str(v),hits))
        # All outcomes for a date are withheld until all forecasts on that date finish.
        for (_,v,_),g in groups:update(hist,v,g["rows"])
    check(selected is not None,"evaluation period missing")
    evaluation={"n":0,"nationalHits":0,"selectedHits":0,"gain":0,"loss":0}
    for v,h in rows:
        a,b=h["national"],h[selected[v]]
        evaluation["n"]+=1;evaluation["nationalHits"]+=int(a);evaluation["selectedHits"]+=int(b)
        evaluation["gain"]+=int(b and not a);evaluation["loss"]+=int(a and not b)
    for t in [*periods.values(),*(q for v in venues.values() for q in v.values())]:
        for m in MODES[1:]:check(t["hits"][m]-t["hits"]["national"]==t["gain"][m]-t["loss"][m],"paired delta")
    check(evaluation["n"]==periods["evaluation"]["n"] and evaluation["selectedHits"]-evaluation["nationalHits"]==evaluation["gain"]-evaluation["loss"],"evaluation denominator")
    for v,q in venues.items():
        q["selectedFromEarlier"]=selected[v]
        q["evaluationSupport"]=q["evaluation"]["n"]>=30
        q["selectedEvaluationHits"]=q["evaluation"]["hits"][selected[v]]
    return dict(scope="retrospective_venue_frame_not_frozen_G2",cut=CUT,periods=periods,venues=venues,selectedEvaluation=evaluation,skipped=skipped,promotionAllowed=False,limits="Fixed hypotheses. Prior calendar days only; 11/30-12/06 selects venue variant, 12/07-12/13 evaluates it. Earlier outcomes may update descriptive prior counts. Result-linked racer IDs and publication time provenance incomplete. Boat number only, never observed current-race course. No payout or G2 comparison; not prospective.")
def self_test():
    model=R["MODEL"]
    def rows(day):
        return [dict(boat=b,racerId=str(4000+b),score=60-b,finish=b,model=model,capturedAt=day+"T00:00:00Z",deadlineAt=day+"T01:00:00Z") for b in range(1,7)]
    h={};inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rows("2026-12-07")]
    check(forecast(inp,h,1,"national")==forecast(inp,h,1,"venue"),"missing venue neutral")
    try:forecast(rows("2026-12-07"),h,1,"venue")
    except ValueError:pass
    else:raise AssertionError("postrace fields accepted")
    data={("20261129",1,1):dict(source="official_k",rows=rows("2026-11-29")),("20261206",1,1):dict(source="service",rows=rows("2026-12-06")),("20261207",1,1):dict(source="service",rows=rows("2026-12-07"))}
    out=replay(data);check(out["selectedEvaluation"]["n"]==1 and out["venues"]["1"]["selectedFromEarlier"]=="national" and not out["venues"]["1"]["evaluationSupport"],"small sample fallback")
    check(len(out["venues"])==24,"all venues")
    print("AXIS_VENUE_REPLAY_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required");races,_=L["load"](a.root);out=replay(races)
        check(sum(t["n"] for t in out["periods"].values())==1567,"pinned cohort")
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_VENUE_REPLAY_RESULT",json.dumps({k:out[k] for k in ("periods","selectedEvaluation","skipped","promotionAllowed")},ensure_ascii=False))
        for v,q in out["venues"].items():print("AXIS_VENUE_REPLAY_ROW",json.dumps({"venue":v,**q},ensure_ascii=False))
