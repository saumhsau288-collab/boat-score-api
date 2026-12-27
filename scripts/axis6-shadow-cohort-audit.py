"""Audit overlap of immutable shadow forecasts and matched prior-day afternoon comparison.
No new current-day orders are produced or changed.
"""
import importlib.util,datetime,json,sys,itertools
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("ind",Path(__file__).with_name("axis6-independent-high-payout-strategies.py"))
ind=importlib.util.module_from_spec(spec);spec.loader.exec_module(ind)
p=ind.p;base=p.base
METHODS=("new","old_rough","old_outer")
LIMITS=(10,15,20);JST=datetime.timezone(datetime.timedelta(hours=9))
def dt(x):return datetime.datetime.fromisoformat(x.replace("Z","+00:00"))
def overlap(shadow):
    result={}
    for k in LIMITS:
        groups={m:{r["raceId"]:{tuple(o) for o in r["orders"]} for r in shadow["selected"][m]["orders"][str(k)]} for m in METHODS}
        union=set().union(*(set(v) for v in groups.values()))
        pairs={}
        for a,b in itertools.combinations(METHODS,2):
            common=set(groups[a])&set(groups[b])
            pairs[a+"__"+b]=dict(commonRaces=len(common),identicalTen=sum(groups[a][i]==groups[b][i] for i in common),
                                  commonOrders=sum(len(groups[a][i]&groups[b][i]) for i in common))
        all_orders={(rid,o) for m,v in groups.items() for rid,orders in v.items() for o in orders}
        result[k]=dict(selectedSum=sum(map(len,groups.values())),uniqueRaces=len(union),uniqueRaceOrders=len(all_orders),
                       duplicatedRaceCount=sum(map(len,groups.values()))-len(union),pairs=pairs)
    return result
def main():
    hist,_=base.load(sys.argv[1]);fresh,_=base.load(sys.argv[2])
    archive=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):archive[r["raceId"]].append(r)
    shadow=json.loads(Path(sys.argv[4]).read_text())
    day=dt(shadow["inputAsOf"]).astimezone(JST)
    cutoff=(day+datetime.timedelta(minutes=5)).time()
    raw=json.loads(Path(sys.argv[2]).read_text())
    deadlines={r["raceId"]:dt(r["deadlineAt"]).astimezone(JST) for r in raw}
    train=[r for r in hist if r[0]<"20261216"]
    early=ind.expand(p.generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"]),archive)
    late=ind.expand(p.generate(train,[r for r in hist if r[0]>="20261216"]),archive)
    assert all(r["date"]<"20261226" for r in early+late)
    rows=ind.expand(p.generate(train,fresh),archive)
    prior={}
    for m in METHODS:
        f=p.Fit([r for r in early+late if r["strategy"]==m],"any")
        prior[m]=sorted([dict(r,fit=f.score(r)) for r in rows if r["strategy"]==m],key=lambda r:(-r["fit"],r["id"]))
    comparison={}
    for m,rank in prior.items():
        aft=[r for r in rank if deadlines[r["id"]].time()>=cutoff]
        comparison[m]=dict(fullEligible=len(rank),afternoonEligible=len(aft),
                           full={k:ind.metric(rank[:k]) for k in LIMITS},
                           afternoon={k:ind.metric(aft[:k]) for k in LIMITS})
    report=dict(scope="Immutable current forecast overlap; prior-day historical comparison only, using same JST input time plus 5-minute cutoff. Dec26 previously examined, not independent. Matched eligible races only. No new current-day predictions and no current-day outcome used.",shadowDate=shadow["date"],historicalDate="20261226",cutoffJST=str(cutoff),overlap=overlap(shadow),historicalComparison=comparison)
    Path(sys.argv[5]).write_text(json.dumps(report,indent=2))
    print("SHADOW_COHORT_AUDIT",json.dumps(report))
if __name__=="__main__":main()
