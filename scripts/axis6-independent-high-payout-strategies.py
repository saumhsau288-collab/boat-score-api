"""Independent legacy and prediction-first selectors, fixed 10 orders per race.
Use the same archived score-joined sample; prior calibration only.
"""
import importlib.util,json,sys
from collections import defaultdict,Counter
from pathlib import Path

def load_module(name,filename):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(filename))
    obj=importlib.util.module_from_spec(spec);spec.loader.exec_module(obj);return obj
p=load_module("prediction","axis6-prediction-first-race-selection.py")
old=load_module("old","axis6-old-order-matched-replay.py")
base=p.base
LIMITS=(10,15,20)
MODEL_KEYS=("new","old_focus","old_rough","old_hole","old_outer","condition_fusion")

def expand(rows,score_groups):
    # Existing modern forecast and agreement remain exactly unchanged.
    per=defaultdict(dict)
    for r in rows:per[r["id"]][r["mode"]]=r
    result=[]
    for rid,ms in per.items():
        current=ms["4000_marginal"]
        result.append(dict(current,strategy="new"))
        if rid not in score_groups:continue
        rank,tags=old.group(score_groups[rid])
        if not tags:continue
        rough="rough" in tags
        focus=old.old_focus(rank,rough)
        adj=tuple(tuple(rank[i] for i in o) for o in old.ADJ)
        seq=ms["4000_sequential"]["top"]
        fusion=old.fusion.quota(adj if rough else focus,seq,5)
        def make(name,top):
            assert len(set(top))==10
            return dict(current,strategy=name,top=top,hit=current["y"] in top,
                        agreement={o:1+sum(o in r["top"] for r in ms.values()) for o in top},tags=tags)
        result.append(make("old_focus",focus))
        result.append(make("old_rough" if rough else "old_hole",focus))
        if "rough_outer" in tags:result.append(make("old_outer",focus))
        result.append(make("condition_fusion",fusion))
    return result

def metric(rows):
    if not rows:return dict(n=0,hit=0,high4000Hit=0,high8000Hit=0,returnIndex=None,returnIndexExLargest=None)
    ret=[r["pay"] for r in rows if r["hit"]]
    return dict(p.metric(rows),high3000Hit=sum(r["hit"] and r["pay"]>=3000 for r in rows),
                returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*len(rows)),
                largestReturn=max(ret,default=0))
def unique_portfolio(old_rank,new_rank,k,share):
    count=round(k*share)
    chosen=list(old_rank[:count]);used={r["id"] for r in chosen}
    for r in new_rank:
        if r["id"] not in used:chosen.append(r);used.add(r["id"])
        if len(chosen)==k:break
    assert len(used)==len(chosen)
    return chosen

def main():
    historic,_=base.load(sys.argv[1]);fresh,_=base.load(sys.argv[2])
    groups=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):groups[r["raceId"]].append(r)
    train=[r for r in historic if r[0]<"20261216"]
    early=expand(p.generate([r for r in historic if r[0]<"20261211"],[r for r in historic if "20261211"<=r[0]<"20261216"]),groups)
    later=expand(p.generate(train,[r for r in historic if r[0]>="20261216"]+fresh),groups)
    cal=defaultdict(list);daily=defaultdict(list)
    for r in early:cal[r["strategy"]].append(r)
    for r in later:daily[r["date"]].append(r)
    selected=defaultdict(list);day_report={}
    for date,rows in sorted(daily.items()):
        ranks={}
        for strategy in MODEL_KEYS:
            sub=[r for r in rows if r["strategy"]==strategy]
            if not sub or not cal[strategy]:ranks[strategy]=[];continue
            assert max(r["date"] for r in cal[strategy])<date
            scorer=p.Fit(cal[strategy],"any")
            ranks[strategy]=sorted((dict(r,score=scorer.score(r)) for r in sub),key=lambda r:(-r["score"],r["id"]))
        day_report[date]={"eligible":{k:len(v) for k,v in ranks.items()},"selected":{}}
        for k in LIMITS:
            choices={m:rs[:k] for m,rs in ranks.items()}
            for share in (.25,.5,.75):
                choices[f"portfolio_old_{share:g}"]=unique_portfolio(ranks["old_focus"],ranks["new"],k,share)
            for name,rs in choices.items():
                assert len({r["id"] for r in rs})==len(rs)<=k
                selected[(name,k)].extend(rs)
                day_report[date]["selected"].setdefault(name,{})[k]=metric(rs)
        for r in rows:cal[r["strategy"]].append(r)
    results={}
    for (m,k),rs in selected.items():
        results.setdefault(m,{})[k]=dict(exploratory=metric([r for r in rs if r["date"]<"20261226"]),
                                         dec26=metric([r for r in rs if r["date"]=="20261226"]),
                                         selectedStrategies=dict(Counter(r["strategy"] for r in rs)))
    report=dict(scope="Same previously explored dates; old focus exact frozen code, old order conditional fusion fixed 5+5. Independent prediction-first any-hit fit learned only on previous race days, per old category. Old eligibility from stored score share gaps with rough priority; old main-exclusion/deadline sorting not reproduced. Daily max 10/15/20, strict old gates not backfilled; mixed portfolio reserves old slots, then new unique races up to cap. Ten orders each; no current result/payout enters scores; no production deployment.",results=results,daily=day_report)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
