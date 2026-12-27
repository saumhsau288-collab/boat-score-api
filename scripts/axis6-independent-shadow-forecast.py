"""Write prospective research forecasts for three independent methods, no current labels."""
import importlib.util,json,sys,datetime
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("ind",Path(__file__).with_name("axis6-independent-high-payout-strategies.py"))
ind=importlib.util.module_from_spec(spec);spec.loader.exec_module(ind)
p=ind.p;base=ind.base;old=ind.old;joint=p.joint
METHODS=("new","old_rough","old_outer")
LIMITS=(10,15,20)
def parse_time(s):return datetime.datetime.fromisoformat(s.replace("Z","+00:00"))
def main():
    historic,_=base.load(sys.argv[1]);fresh,_=base.load(sys.argv[2])
    inp=json.loads(Path(sys.argv[4]).read_text());date=inp["date"]
    assert date>="20261227" and all(r[0]<date for r in historic+fresh)
    groups=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):groups[r["raceId"]].append(r)
    train=[r for r in historic if r[0]<"20261216"]
    early=ind.expand(p.generate([r for r in historic if r[0]<"20261211"],[r for r in historic if "20261211"<=r[0]<"20261216"]),groups)
    late=ind.expand(p.generate(train,[r for r in historic if r[0]>="20261216"]+fresh),groups)
    cal={m:[r for r in early+late if r["strategy"]==m] for m in METHODS}
    scorer={m:p.Fit(rs,"any") for m,rs in cal.items()}
    prior=base.Model(train);a=joint.Joint([r for r in train if r[4]>=4000],prior);b=joint.Joint([r for r in train if r[4]>=6000],prior)
    modes=defaultdict(list)
    # The forecast function takes only morning inputs. No dummy result/payout fields.
    for r in inp["races"]:
        x=tuple((float(v["ability"]),float(v["averageST"])) for v in r["players"])
        pa=a.predict(x);pb=b.predict(x);st=[s for v,s in x];av=[v for v,s in x]
        close=abs(min(st[:3])-min(st[3:]))<=.02000001
        tops={"4000_marginal":pa["marginal"],"4000_sequential":pa["sequential"],"6000_sequential_pattern":pb["sequential_pattern"],
              "adaptive_st":pa["sequential"] if close else ind.old.fusion.quota(pa["marginal"],pb["sequential_pattern"],5)}
        context=(base.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
        top=tops["4000_marginal"]
        row=dict(id=r["id"],date=date,x=x,context=context,top=top,agreement={o:sum(o in t for t in tops.values()) for o in top},deadlineAt=r["deadlineAt"])
        modes["new"].append(dict(row,score=scorer["new"].score(row)))
        rank,tags=old.group(r["players"])
        if "rough" in tags:
            top=old.old_focus(rank,True)
            row=dict(row,top=top,agreement={o:1+sum(o in t for t in tops.values()) for o in top})
            modes["old_rough"].append(dict(row,score=scorer["old_rough"].score(row)))
            if "rough_outer" in tags:modes["old_outer"].append(dict(row,score=scorer["old_outer"].score(row)))
    # Final deadline check immediately before persisting.
    now=datetime.datetime.now(datetime.timezone.utc)
    selected={}
    for m in METHODS:
        ranked=sorted([r for r in modes[m] if parse_time(r["deadlineAt"])>now+datetime.timedelta(minutes=2)],key=lambda r:(-r["score"],r["id"]))
        selected[m]={"eligible":len(ranked),"orders":{str(k):[{"raceId":r["id"],"deadlineAt":r["deadlineAt"],"score":r["score"],
                          "orders":[[i+1 for i in o] for o in r["top"]]} for r in ranked[:k]] for k in LIMITS}}
        assert all(len(set(tuple(o) for o in r["orders"]))==10 for r in selected[m]["orders"]["20"])
    report=dict(scope="Prospective research shadow only; no current outcome/payout used. Partial-day if generated after deadlines started. No live app changes. Fixed order training through Dec15; calibration through Dec26; later dates require explicit calibration extension.",date=date,inputAsOf=inp["asOf"],forecastAt=now.isoformat(),calibrationThrough="20261226",orderTraining=len(train),calibration={m:len(rs) for m,rs in cal.items()},selected=selected)
    Path(sys.argv[5]).write_text(json.dumps(report,indent=2))
    print("SHADOW_SAVED",json.dumps({k:v for k,v in report.items() if k!="selected"}|{"selected":{m:{"eligible":v["eligible"],"counts":{k:len(rs) for k,rs in v["orders"].items()}} for m,v in selected.items()}}))
if __name__=="__main__":main()
