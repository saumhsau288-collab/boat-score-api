"""Freeze adaptive3 alternatives for still-open original category shadow races.
No Dec27 results are read. Original orders preserved, only exact baseline matches eligible.
"""
import importlib.util,json,datetime,sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("r",Path(__file__).with_name("axis6-integrated-slot-recovery.py"))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
b=r.b;h=r.h
def dt(s):return datetime.datetime.fromisoformat(s.replace("Z","+00:00"))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);inp=json.loads(Path(sys.argv[3]).read_text());frozen=json.loads(Path(sys.argv[4]).read_text())
    assert inp["date"]==frozen["date"]=="20261227" and inp["asOf"]==frozen["inputAsOf"]
    assert all(x[0]<inp["date"] for x in hist+fresh)
    early,_=r.generate(hist,"20261211",[x for x in hist if "20261211"<=x[0]<"20261216"])
    late,_=r.generate(hist,"20261216",[x for x in hist if x[0]>="20261216"]+fresh)
    cal=defaultdict(list)
    for x in early+late:cal[x["cat"]].append(x)
    rec=r.Recovery([x for x in hist if x[0]<"20261206"],[x for x in hist if "20261206"<=x[0]<"20261216"])
    model=h.Replay([x for x in hist if x[0]<"20261216"])
    inputs={x["id"]:x for x in inp["races"]};selected={};mismatch=[]
    for cat in r.CATS:
        risks={j:r.Risk(cal[cat],j) for j in r.SLOTS};rows=[]
        for o in frozen["disjoint"][cat]:
            src=inputs[o["raceId"]];assert src["deadlineAt"]==o["deadlineAt"]
            x=tuple((float(v["ability"]),float(v["averageST"])) for v in src["players"])
            top=tuple(model.baseline(x,cat)[:10])
            base=tuple(tuple(k-1 for k in p) for p in o["orders"])
            if base!=top:mismatch.append(o["raceId"]);continue
            a=[v for v,st in x];st=[st for v,st in x];ctx=(b.context(x),max(a)-min(a)<10,abs(st[2]-st[3])<.01999999)
            row=dict(x=x,top=top,context=ctx)
            slot=max(r.SLOTS,key=lambda j:(risks[j].score(row),-j))
            alt=rec.predict(x,cat,top,slot)
            rows.append(dict(raceId=o["raceId"],deadlineAt=o["deadlineAt"],original=o["orders"],slot=slot+1,risk=risks[slot].score(row),alternative=[[k+1 for k in q] for q in alt]))
        selected[cat]=rows
    now=datetime.datetime.now(datetime.timezone.utc)
    for cat,rows in selected.items():
        remaining=[x for x in rows if dt(x["deadlineAt"])>now+datetime.timedelta(minutes=5)]
        order=sorted(remaining,key=lambda x:(-x["risk"],x["raceId"]))
        choose={x["raceId"] for x in order[:3]}
        for x in remaining:
            x["switched"]=x["raceId"] in choose and x["original"]!=x["alternative"]
            if not x["switched"]:x["alternative"]=x["original"]
        selected[cat]=remaining
    out=dict(scope="Prospective late-day matched shadow, no Dec27 result read. Same previously frozen category races; only exact baseline match and >5 minutes before deadline at freeze. Adaptive risk top3 per remaining category, 1 order replacement, fixed Dec1–15 models, calibration through Dec26. New alternative only; original not altered. No app deployment.",date=inp["date"],forecastAt=now.isoformat(),sourceCommit="dd6d6652083b536bc69eb7a9db8ddf6a2c9d673c",inputAsOf=inp["asOf"],mismatch=mismatch,selected=selected)
    Path(sys.argv[5]).write_text(json.dumps(out,indent=2))
    print("FORWARD",json.dumps({"forecastAt":out["forecastAt"],"mismatch":mismatch,"remaining":{c:len(v) for c,v in selected.items()},"switched":{c:sum(x["switched"] for x in v) for c,v in selected.items()},"earliest":min((x["deadlineAt"] for v in selected.values() for x in v),default=None)}))
if __name__=="__main__":main()
