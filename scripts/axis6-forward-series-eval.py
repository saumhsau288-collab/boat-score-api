"""Frozen forecasting policy, sequential held-out days. No same-day selection labels."""
import importlib.util,json,sys,datetime
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("p",Path(__file__).with_name("axis6-prediction-first-race-selection.py"))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
MODE="4000_marginal"
LIMITS=(10,15,20)
def day(date):return datetime.datetime.strptime(date,"%Y%m%d").date()
def main():
    historical,excluded=p.base.load(sys.argv[1])
    assert all(r[0]<"20261226" for r in historical)
    train=[r for r in historical if r[0]<"20261216"]
    early=p.generate([r for r in historical if r[0]<"20261211"],[r for r in historical if "20261211"<=r[0]<"20261216"])
    late=p.generate(train,[r for r in historical if "20261216"<=r[0]<"20261226"])
    cal=[r for r in early+late if r["mode"]==MODE]
    grouped=defaultdict(list); date_sources={}; exclusions={}
    for fn in sys.argv[3:]:
        rs,e=p.base.load(fn); dates={r[0] for r in rs}
        if not rs:
            raise ValueError("empty holdout source "+fn)
        assert len(dates)==1
        date=next(iter(dates))
        assert date>="20261226" and date not in date_sources
        date_sources[date]=Path(fn).name
        exclusions[date]=e;grouped[date].extend(rs)
    dates=sorted(grouped)
    assert dates and dates[0]=="20261226"
    assert all((day(b)-day(a)).days==1 for a,b in zip(dates,dates[1:]))
    all_rows=[]; selections=defaultdict(list); daily={}
    for date in dates:
        assert max(r["date"] for r in cal)<date
        scorer=p.Fit(cal,"any")
        rows=[r for r in p.generate(train,grouped[date]) if r["mode"]==MODE]
        for r in rows:r["score"]=scorer.score(r)
        ranked=sorted(rows,key=lambda r:(-r["score"],r["id"]))
        daily[date]=dict(calibration=len(cal),eligible=len(ranked),all=p.metric(ranked),selected={},
                         selectedIds={},selectedForecasts={})
        for k in LIMITS:
            picked=ranked[:k];selections[k].extend(picked)
            daily[date]["selected"][k]=p.metric(picked)
            daily[date]["selectedIds"][k]=[r["id"] for r in picked]
            daily[date]["selectedForecasts"][k]=[dict(id=r["id"],orders=[[i+1 for i in o] for o in r["top"]],score=r["score"]) for r in picked]
        all_rows.extend(ranked)
        cal.extend(rows) # labels appended only after the day's selection is fixed
    def cumulative(rows):
        ret=[r["pay"] for r in rows if r["hit"]];a=p.metric(rows)
        return dict(a,largestReturn=max(ret,default=0),returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*len(rows)))
    report=dict(scope="Fixed Dec15 order model, chronological post-day calibration update, no same-day outcomes in selection; first held-out date Dec26. Matched sample, retrospective not prospective; ability timestamp unverified. 10 primary, 15 secondary, 20 exploratory; no policy switching. Missing/empty dates fail closed rather than being silently skipped.",orderTrain=len(train),dates=dates,exclusions=exclusions,daily=daily,all=cumulative(all_rows),selected={k:cumulative(v) for k,v in selections.items()})
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
    compact={k:v for k,v in report.items() if k!="daily"}
    compact["daily"]={d:{k:v for k,v in a.items() if k not in ("selectedForecasts","selectedIds")} for d,a in daily.items()}
    print("FORWARD_SERIES",json.dumps(compact))
if __name__=="__main__":main()
