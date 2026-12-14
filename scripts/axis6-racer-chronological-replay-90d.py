#!/usr/bin/env python3
"""Offline chronological candidate comparison; no production prediction changes."""
import argparse, collections, datetime, itertools, json, math, pathlib, runpy
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
check=L["check"]
ORDERS=tuple(itertools.permutations(range(1,7),3))
WEIGHTS=(.56,.29,.15)
MODES=("score_only","score_boat","score_boat_person","score_boat_person_st")
MODEL="average_national_local_winrate70_motor30_unvalidated"
PRIOR=20
# Fixed hypotheses; not optimized against the evaluation races.
def clamp(x,lo,hi):return max(lo,min(hi,x))
def blank():return {"n":0,"rank":[0,0,0],"stN":0,"stSum":0.}
def update(hist,rows):
    for r in rows:
        for key in (("boat",r["boat"]),("racer_boat",r["racerId"],r["boat"])):
            v=hist.setdefault(key,blank())
            v["n"]+=1
            if r["finish"]<=3:v["rank"][r["finish"]-1]+=1
            st=r.get("actualST")
            if type(st) in (int,float) and math.isfinite(st) and 0<=st<=.5:
                v["stN"]+=1;v["stSum"]+=st
def forecast(inputs,hist,mode):
    check(mode in MODES,"unknown mode")
    check(len(inputs)==6 and {r["boat"] for r in inputs}==set(range(1,7)),"invalid input")
    check(all(set(r)=={"boat","racerId","score"} and type(r["score"]) in (int,float) and math.isfinite(r["score"]) for r in inputs),"only pre-race score and identity allowed")
    table={}
    for r in inputs:
        b=r["boat"];score=r["score"]
        g=hist.get(("boat",b),blank());p=hist.get(("racer_boat",r["racerId"],b),blank())
        vals=[]
        for pos in range(3):
            q=(g["rank"][pos]+1)/(g["n"]+6)
            local=(p["rank"][pos]+PRIOR*q)/(p["n"]+PRIOR)
            boat=clamp(5*math.log(q*6),-8,8) if mode!="score_only" else 0.
            personal=clamp(5*math.log(local/q),-4,4) if mode in ("score_boat_person","score_boat_person_st") else 0.
            start=0.
            if mode=="score_boat_person_st" and pos==0 and g["stN"] and p["stN"]:
                avg=g["stSum"]/g["stN"]
                personal_st=(p["stSum"]+PRIOR*avg)/(p["stN"]+PRIOR)
                start=clamp(40*(avg-personal_st),-2,2)
            vals.append(score*WEIGHTS[pos]+boat+personal+start)
        table[b]=vals
    return sorted(ORDERS,key=lambda o:(-sum(table[b][i] for i,b in enumerate(o)),o))[:10]
def eligible(rows,date):
    try:
        jst=datetime.timezone(datetime.timedelta(hours=9))
        return len(rows)==6 and all(r.get("model")==MODEL and type(r.get("score")) in (int,float) and math.isfinite(r["score"]) and L["lib"]["iso"](r["capturedAt"])<L["lib"]["iso"](r["deadlineAt"]) and L["lib"]["iso"](r["deadlineAt"]).astimezone(jst).strftime("%Y%m%d")==date for r in rows)
    except (KeyError,ValueError,TypeError):return False
def tally():
    return dict(n=0,top1=0,top10=0,first=0,personalCoverage=0)
def replay(races):
    hist={};by_day=collections.defaultdict(list)
    for key,g in sorted(races.items()):by_day[key[0]].append((key,g))
    totals={m:tally() for m in MODES};daily={};venues={};skipped=0;training=0
    contrasts=(("score_boat","score_only"),("score_boat_person","score_boat"),("score_boat_person_st","score_boat_person"),("score_boat_person_st","score_only"))
    paired={a+"_vs_"+b:dict(gain=0,loss=0) for a,b in contrasts}
    for date,groups in sorted(by_day.items()):
        day={m:tally() for m in MODES}
        for (_,venue,_),g in groups:
            if g["source"]!="service":continue
            rows=g["rows"]
            if not eligible(rows,date) or not training:
                skipped+=1;continue
            inputs=[{k:r[k] for k in ("boat","racerId","score")} for r in rows]
            actual=tuple(r["boat"] for r in sorted(rows,key=lambda r:r["finish"])[:3])
            v=venues.setdefault(str(venue),{m:tally() for m in MODES})
            covered=sum(hist.get(("racer_boat",r["racerId"],r["boat"]),blank())["n"]>=5 for r in inputs)
            hit={}
            for mode in MODES:
                pred=forecast(inputs,hist,mode)
                h=actual in pred;hit[mode]=h
                for t in (totals[mode],day[mode],v[mode]):
                    t["n"]+=1;t["top1"]+=int(pred[0]==actual);t["top10"]+=int(h);t["first"]+=int(pred[0][0]==actual[0]);t["personalCoverage"]+=covered
            for a,b in contrasts:
                k=paired[a+"_vs_"+b]
                k["gain"]+=int(hit[a] and not hit[b])
                k["loss"]+=int(hit[b] and not hit[a])
        if day["score_only"]["n"]:daily[date]=day
        # Add results only after all predictions for the date have been scored.
        for key,g in groups:
            update(hist,g["rows"]);training+=1
    n=totals["score_only"]["n"]
    check(n>0 and all(t["n"]==n for t in totals.values()),"paired denominator")
    for t in totals.values():
        t["top10Rate"]=t["top10"]/n;t["firstRate"]=t["first"]/n
        t["personalCoverageRate"]=t["personalCoverage"]/(6*n)
    for a,b in contrasts:
        p=paired[a+"_vs_"+b]
        check(totals[a]["top10"]-totals[b]["top10"]==p["gain"]-p["loss"],"paired count mismatch")
    return dict(scope="retrospective_descriptive_replay_not_live_G2",trainingDates=sorted(by_day),testDates=sorted(daily),excludedServiceRaces=skipped,totals=totals,paired=paired,byDate=daily,byVenue=venues,promotionAllowed=False,limits="Saved morning scores, result-linked racer IDs (pre-race ID provenance incomplete), preceding calendar days only. Historical result publication timestamps not available. Not original G2/G2改; no payout/ROI; no live deployment.")

def self_test():
    rows=[dict(boat=i,racerId=str(4000+i),score=60-i,finish=i,actualST=.1,model=MODEL,capturedAt="2026-11-30T00:00:00Z",deadlineAt="2026-11-30T01:00:00Z") for i in range(1,7)]
    inputs=[{k:r[k] for k in ("boat","racerId","score")} for r in rows]
    h={}
    check(forecast(inputs,h,"score_only")==forecast(inputs,h,"score_boat_person_st"),"missing-history neutrality")
    try:forecast(rows,h,"score_only")
    except ValueError:pass
    else:raise AssertionError("result fields accepted")
    check(eligible(rows,"20261130") and not eligible(rows,"20261201"),"date gate")
    train=[dict(r,finish=7-r["finish"]) for r in rows]
    races={("20261129",1,1):dict(rows=train,source="official_k"),("20261130",1,1):dict(rows=rows,source="service"),("20261130",1,2):dict(rows=rows,source="service")}
    out=replay(races)
    check(all(t["n"]==2 for t in out["totals"].values()),"same-day paired sample")
    check(all(t["personalCoverage"]==0 for t in out["totals"].values()),"coverage")
    before=forecast(inputs,h,"score_only");update(h,train)
    check(forecast(inputs,h,"score_only")==before,"baseline changes with history")
    print("AXIS_RACER_CHRONOLOGICAL_SELF_TEST passed")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root)
        out=replay(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
        print("AXIS_RACER_CHRONOLOGICAL_REPLAY_90D",json.dumps({k:out[k] for k in ("scope","testDates","excludedServiceRaces","totals","paired","promotionAllowed")},ensure_ascii=False,sort_keys=True))
