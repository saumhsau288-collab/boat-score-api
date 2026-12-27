"""Pre-deadline prospective comparison of fixed mixed-cap research plans.
Historical input only, no current outcomes, no app deployment.
"""
import importlib.util,json,math,sys,datetime
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-unified-selection-replay.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
u,r,h,t,b,p=s.u,s.r,s.h,s.t,s.b,s.p
def dt(s):return datetime.datetime.fromisoformat(s.replace("Z","+00:00"))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=defaultdict(list)
    for v in json.loads(Path(sys.argv[3]).read_text()):raw[v["raceId"]].append(v)
    inp=json.loads(Path(sys.argv[4]).read_text());date=inp["date"]
    assert date=="20261227" and all(x[0]<date for x in hist+fresh)
    groups={k:u.old_group(v) for k,v in raw.items()}
    early,_=r.generate(hist,"20261211",[x for x in hist if "20261211"<=x[0]<"20261216"])
    late,_=r.generate(hist,"20261216",[x for x in hist if x[0]>="20261216"]+fresh)
    cal=defaultdict(list)
    for x in early+late:
        x["group"]=groups.get(x["id"]);cal[x["cat"]].append(x)
    model=h.Replay([v for v in hist if v[0]<"20261216"])
    rec=r.Recovery([v for v in hist if v[0]<"20261206"],[v for v in hist if "20261206"<=v[0]<"20261216"])
    ranks=defaultdict(list)
    for cat in u.CATS:
        cs=cal[cat];fit=t.Fit(cs,cat);anyfit=p.Fit(cs,"any");factors=s.group_factors(cs,cat,"group")
        risks={j:r.Risk(cs,j) for j in r.SLOTS}
        for rg in inp["races"]:
            assert rg["date"]==date
            players=sorted(rg["players"],key=lambda v:v["boat"])
            assert [v["boat"] for v in players]==list(range(1,7))
            x=tuple((float(v["ability"]),float(v["averageST"])) for v in players)
            top=u.valid(model.baseline(x,cat)[:10])
            variants={j:u.valid(rec.predict(x,cat,top,j)) for j in r.SLOTS}
            row=dict(x=x,top=top,context=u.row_context(x),agreement={o:sum(o in v for v in [top]+list(variants.values())) for o in top})
            j=max(r.SLOTS,key=lambda j:(risks[j].score(row),-j))
            legacy=u.old_group(players)
            scores=dict(target=fit.score(row),legacy_conditional=anyfit.score(row)*math.sqrt(factors.get(legacy,1)))
            ranks[cat].append(dict(raceId=rg["id"],deadlineAt=rg["deadlineAt"],scores=scores,orders=[[k+1 for k in o] for o in top],
                slot=j+1,risk=risks[j].score(row),alternate=[[k+1 for k in o] for o in variants[j]],group=legacy))
    now=datetime.datetime.now(datetime.timezone.utc)
    eligible={rg["id"] for rg in inp["races"] if dt(rg["deadlineAt"])>now+datetime.timedelta(minutes=8)}
    cap=min(10,len(eligible)//3)
    assert cap>0
    plans={}
    for name,priority,methods,correction in [
        ("reference",("main","hole","rough"),{"main":"target","hole":"target","rough":"target"},False),
        ("candidate",("main","rough","hole"),{"main":"target","hole":"target","rough":"legacy_conditional"},True)]:
        used=set();selected={}
        for cat in priority:
            choices=sorted([x for x in ranks[cat] if x["raceId"] in eligible and x["raceId"] not in used],key=lambda v:(-v["scores"][methods[cat]],v["raceId"]))[:cap]
            used.update(x["raceId"] for x in choices)
            chosen={x["raceId"] for x in sorted(choices,key=lambda v:(-v["risk"],v["raceId"]))[:3]} if correction and cat!="main" else set()
            selected[cat]=[]
            for x in choices:
                y=dict(raceId=x["raceId"],deadlineAt=x["deadlineAt"],base=x["orders"],orders=x["alternate"] if x["raceId"] in chosen else x["orders"],
                       score=x["scores"][methods[cat]],group=x["group"],slot=x["slot"],risk=x["risk"])
                y["switched"]=y["base"]!=y["orders"]
                assert len(set(map(tuple,y["orders"])))==10
                assert len(set(map(tuple,y["orders"]))-set(map(tuple,y["base"])))<=1
                selected[cat].append(y)
            assert len(selected[cat])==cap
        assert len(used)==3*cap
        plans[name]=selected
    assert plans["reference"]["main"]==plans["candidate"]["main"]
    out=dict(scope="Prospective partial late-day research. Fixed prior exploratory candidate vs reference, same eligible snapshot, reduced equal per-category cap due to remaining races. Both plans disjoint internally; same main. Candidate main>rough>hole, target hole and legacy conditional rough, up to three slot-risk exchanges each. Reference main>hole>rough target and unchanged orders. Candidate-base retained for matched order comparison. No Dec27 results, no app deployment.",date=date,inputArtifact=17955563533,inputAsOf=inp["asOf"],
             forecastAt=now.isoformat(),eligible=len(eligible),cap=cap,eligibleIds=sorted(eligible),plans=plans)
    Path(sys.argv[5]).write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")))
    print("FROZEN",out["forecastAt"],"eligible",len(eligible),"cap",cap,"changed",{k:sum(x["switched"] for x in v) for k,v in plans["candidate"].items()},"earliest",min(x["deadlineAt"] for v in plans.values() for rows in v.values() for x in rows))
if __name__=="__main__":main()
