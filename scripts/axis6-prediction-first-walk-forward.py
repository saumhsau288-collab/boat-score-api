"""Predeclared any-hit prediction-first selectors; frozen vs rolling chronological replay."""
import importlib.util,json,sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("prediction",Path(__file__).with_name("axis6-prediction-first-race-selection.py"))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
base=p.base
MODES=("4000_marginal","6000_sequential_pattern")
LIMITS=(10,15,20)
STRATEGIES=("frozen_both","fixed_orders_rolling_fit","rolling_orders_fixed_fit","rolling_both")

def only(rows):return [r for r in rows if r["mode"] in MODES]
def fits(rows):
    return {m:p.Fit([r for r in rows if r["mode"]==m],"any") for m in MODES}

def score_and_pick(rows,fitted):
    chosen={}
    for mode in MODES:
        sub=[dict(r,score=fitted[mode].score(r)) for r in rows if r["mode"]==mode]
        ranked=sorted(sub,key=lambda r:(-r["score"],r["id"]))
        for k in LIMITS:chosen[(mode,k)]=ranked[:k]
    return chosen

def metrics(rs):
    a=p.metric(rs);n=len(rs);pays=[r["pay"] for r in rs if r["hit"]]
    d=defaultdict(list)
    for r in rs:d[r["date"]].append(r)
    by_date={day:p.metric(rows) for day,rows in sorted(d.items())}
    largest=max(pays,default=0)
    return dict(a,high6000Hit=sum(r["hit"] and r["pay"]>=6000 for r in rs),
                largestReturn=largest,returnIndexExLargest=100*(sum(pays)-largest)/(n*1000),
                positiveDays=sum(v["returnIndex"]>100 for v in by_date.values()),
                byDate=by_date,
                minLeaveOneDayOut=min(p.metric([r for r in rs if r["date"]!=day])["returnIndex"] for day in d))

def main():
    races,exclusions=base.load(sys.argv[1]);days=defaultdict(list)
    for r in races:days[r[0]].append(r)
    pre10=[r for r in races if r[0]<"20261211"];pre15=[r for r in races if r[0]<"20261216"]
    calibration=only(p.generate(pre10,[r for r in races if "20261211"<=r[0]<"20261216"]))
    fixed_fit=fits(calibration)
    fixed_history=list(calibration);rolling_history=[];past=[];selected=defaultdict(list);records=[]
    for day,rs in sorted(days.items()):
        if day>="20261206":
            rolling_rows=only(p.generate(past,rs))
            if day>="20261216":
                assert max(r["date"] for r in fixed_history)<day and max(r["date"] for r in rolling_history)<day
                fixed_rows=only(p.generate(pre15,rs))
                records.append(dict(date=day,races=len(rs),orderTrain=len(past),fixedCal=len(fixed_history)//len(MODES),rollingCal=len(rolling_history)//len(MODES)))
                variants={
                    "frozen_both":(fixed_rows,fixed_fit),
                    "fixed_orders_rolling_fit":(fixed_rows,fits(fixed_history)),
                    "rolling_orders_fixed_fit":(rolling_rows,fixed_fit),
                    "rolling_both":(rolling_rows,fits(rolling_history))}
                for name,(rows,fit) in variants.items():
                    for (m,k),picks in score_and_pick(rows,fit).items():selected[(name,m,k)].extend(picks)
                fixed_history.extend(fixed_rows) # only after today's selections are frozen
            rolling_history.extend(rolling_rows)
        past.extend(rs)
    results={}
    for (name,m,k),rs in selected.items():
        results.setdefault(name,{}).setdefault(m,{})[k]=metrics(rs)
    report=dict(scope="Same previously explored dates; not an independent forward test. Fixed any-hit scorer and 10/15/20 per day; order and calibration refresh compared. Rolling rows are genuinely historical out-of-time predictions; only prior outcomes enter ranking. Feature availability unverified. No deployment. Eligible sample only.",valid=len(races),excluded=exclusions,days=records,results=results)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
