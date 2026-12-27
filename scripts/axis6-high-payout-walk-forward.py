"""Research-only walk-forward selector. Each test date uses strictly earlier outcomes.
Usage: python3 scripts/axis6-high-payout-walk-forward.py input.json output.json
"""
import importlib.util
import json, math, sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("selector",Path(__file__).with_name("axis6-high-payout-selection-replay.py"))
sel=importlib.util.module_from_spec(spec); spec.loader.exec_module(sel)
base=sel.base
LIMITS=(10,15,20)
TEST_START="20261216"
CAL_START="20261206"

def prepare_day(history,today):
    prior=base.Model(history)
    model=base.Model([r for r in history if r[4]>=4000])
    rows=[]
    for d,rid,x,y,pay in today:
        top,vals=sel.features(model,prior,x)
        rows.append(dict(date=d,id=rid,x=vals,hit=y in top,pay=pay))
    return rows

def fit_scores(history):
    high=[r for r in history if r["pay"]>=4000]
    p_pay,_=sel.fit(history,lambda r:r["pay"]>=4000)
    p_joint,_=sel.fit(history,lambda r:r["pay"]>=4000 and r["hit"])
    p_cond,_=sel.fit(high,lambda r:r["hit"])
    p_any,_=sel.fit(history,lambda r:r["hit"])
    return {
        "payout_only":p_pay,
        "joint":p_joint,
        "two_stage":lambda x:p_pay(x)*p_cond(x),
        "balanced":lambda x:math.sqrt(p_joint(x)*p_pay(x)*p_cond(x)),
        "payout_x_any_hit":lambda x:p_pay(x)*p_any(x),
        "confidence":lambda x:x[0],
    }

def result(rows):
    m=sel.metric(rows)
    days=sel.daily(rows)
    by_date={d:sel.metric(rs) for d,rs in sorted(days.items())}
    returns=[r["pay"] for r in rows if r["hit"]]
    largest=max(returns,default=0)
    m.update(byDate=by_date,daysPositive=sum(v["returnIndex"]>100 for v in by_date.values()),
             daysHighHit=sum(v["high4000Hit"]>0 for v in by_date.values()),
             largestReturn=largest,
             returnIndexExLargest=100*(sum(returns)-largest)/(1000*len(rows)),
             minLeaveOneDayOut=min(sel.metric([r for r in rows if r["date"]!=d])["returnIndex"] for d in days),
             maxLeaveOneDayOut=max(sel.metric([r for r in rows if r["date"]!=d])["returnIndex"] for d in days))
    return m

def main():
    races,excluded=base.load(sys.argv[1])
    grouped=defaultdict(list)
    for r in races:grouped[r[0]].append(r)
    past=[]; calibration=[]; selected=defaultdict(list); test=[]; expected=defaultdict(float)
    day_records=[]
    # Each calibration prediction is itself produced by a model trained on earlier dates.
    for date,today in sorted(grouped.items()):
        if date>=CAL_START:
            rows=prepare_day(past,today)
            if date>=TEST_START:
                assert calibration and max(r["date"] for r in calibration)<date
                funcs=fit_scores(calibration)
                day_records.append(dict(date=date,orderTrain=len(past),calibration=len(calibration),candidates=len(rows)))
                test.extend(rows)
                for k in LIMITS:
                    expected[k]+=min(k,len(rows))*sum(r["hit"] and r["pay"]>=4000 for r in rows)/len(rows)
                    for name,fn in funcs.items():
                        top=sorted(rows,key=lambda r:(-fn(r["x"]),r["id"]))[:k]
                        selected[(name,k)].extend(top)
            calibration.extend(rows)
        past.extend(today)
    report=dict(scope="Exploratory rolling historical evaluation, not new independent data. One 4000+ conditional group order model retrained each date on earlier outcomes; daily selection fits only earlier out-of-time predictions. No current result or payout used by score. Feature snapshot availability unverified. Covered matched races only. Return index fixed 100 yen per order, not future expected return.",excluded=excluded,days=day_records,all=result(test),selection={})
    for (name,k),rows in selected.items():
        report["selection"].setdefault(name,{})[k]=dict(result(rows),randomExpectedHighHits=expected[k])
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
