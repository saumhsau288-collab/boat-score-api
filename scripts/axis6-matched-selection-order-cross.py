"""Crossed replay: hold race selection or ten orders constant within old eligible races.
No tuning on evaluated dates, no deployment. Existing retrospective data only.
"""
import importlib.util,json,sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("independent",Path(__file__).with_name("axis6-independent-high-payout-strategies.py"))
i=importlib.util.module_from_spec(spec);spec.loader.exec_module(i)
p=i.p
def main():
    hist,_=p.base.load(sys.argv[1]); fresh,_=p.base.load(sys.argv[2])
    groups=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):groups[r["raceId"]].append(r)
    early=i.expand(p.generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"]),groups)
    later=i.expand(p.generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh),groups)
    cal=defaultdict(list);days=defaultdict(list)
    for r in early:cal[r["strategy"]].append(r)
    for r in later:days[r["date"]].append(r)
    selected=defaultdict(list);daily={}
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        byid=defaultdict(dict)
        for r in rs:byid[r["id"]][r["strategy"]]=r
        fit={m:p.Fit(cal[m],"any") for m in ("new","old_focus")}
        day={}
        for cohort in ("all_old","rough","hole","rough_outer"):
            ids=[rid for rid,v in byid.items() if "old_focus" in v and (cohort=="all_old" or cohort in v["old_focus"]["tags"])]
            ranks={m:sorted(ids,key=lambda rid:(-fit[m].score(byid[rid][m]),rid)) for m in fit}
            for size in (10,15,20):
                for selector,rank in ranks.items():
                    picks=rank[:size]
                    for order in fit:
                        rows=[byid[rid][order] for rid in picks]
                        key=(cohort,size,selector,order)
                        selected[key].extend(rows)
                        day["/".join(map(str,key))]=i.metric(rows)
        daily[date]=day
        for r in rs:cal[r["strategy"]].append(r)
    report={"scope":"Matched old-eligible race population. Same selectors each choose up to N daily; each selected race graded with both old exact focus and new fixed marginal orders. Selection scores fit only earlier race days. Dec16–26 previously explored, not independent; old main exclusion and deadline sort not reconstructed. Ten distinct orders per race. All high payouts reflect realized payout, never input on selected date. Return index assumes 100 yen per order for comparison only.","results":{},"daily":daily}
    for key,rs in selected.items():
        report["results"]["/".join(map(str,key))]={w:i.metric([r for r in rs if pred(r)]) for w,pred in (("all",lambda r:True),("dec16_25",lambda r:r["date"]<"20261226"),("dec26",lambda r:r["date"]=="20261226"))}
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
    for key,v in report["results"].items():
        if key.startswith(("all_old/10","all_old/15","all_old/20","rough/10","hole/10","rough_outer/10")):
            a=v["all"]; print(key, "n",a["n"],"hit",a["hit"],"high",a["high4000Hit"],"roi",round(a["returnIndex"],1) if a["n"] else None,"exmax",round(a["returnIndexExLargest"],1) if a["n"] else None)
if __name__=="__main__":main()
