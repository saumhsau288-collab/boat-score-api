"""Analyze relative order gains by realized payout band; replay separate main selectors.
All actual payout bands are retrospective evaluation, never same-day input.
"""
import importlib.util,json,sys
from collections import defaultdict,Counter
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-split-order-neighbor-pair.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
p=s.p;i=s.i
MODES=("high_baseline","all_payout_group","split_both","fusion_both")
def generate(train,test):
    m=s.Split(train);all_model=s.base.Model([r[:5] for r in train])
    out=[]
    for d,rid,x,y,pay,fin in test:
        pred=m.predict(x)
        modes={"high_baseline":pred["baseline"],"all_payout_group":tuple(all_model.predict(x,"group")),
               "split_both":pred["split_both"],"fusion_both":pred["fusion_both"]}
        av=[a for a,st in x];st=[st for a,st in x]
        context=(s.base.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
        for name,top in modes.items():
            out.append(dict(date=d,id=rid,x=x,y=y,pay=pay,top=top,hit=y in top,ref=y in modes["all_payout_group"],mode=name,context=context,agreement={o:sum(o in orders for orders in modes.values()) for o in top}))
    return out
class LowFit(p.Fit):
    def __init__(self,rows):
        self.tabs=[defaultdict(Counter) for _ in range(7)]; self.total=Counter()
        for r in rows:
            for j,o in enumerate(r["top"]):
                h=int(o==r["y"] and r["pay"]<2000)
                self.total[h]+=1
                for t,k in zip(self.tabs,p.feature_keys(r,j,o)):t[k][h]+=1
def metric(rs):
    if not rs:return {}
    return dict(i.metric(rs),low2000=sum(r["pay"]<2000 for r in rs),low2000Hit=sum(r["hit"] and r["pay"]<2000 for r in rs),
                gained=sum(r["hit"] and not r["ref"] for r in rs),lost=sum(r["ref"] and not r["hit"] for r in rs))
def main():
    hist=s.load(sys.argv[1]);fresh=s.load(sys.argv[2])
    early=generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"])
    later=generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);days=defaultdict(list);selected=defaultdict(list);bands=defaultdict(list)
    for r in early:cal[r["mode"]].append(r)
    for r in later:
        days[r["date"]].append(r)
        band=s.base.BANDS[sum(r["pay"]>=t for t in s.base.THRESHOLDS)]
        bands[r["mode"],band].append(r)
    for d,rs in sorted(days.items()):
        assert all(r["date"]<d for rows in cal.values() for r in rows)
        bymode={m:[r for r in rs if r["mode"]==m] for m in MODES}
        ranks={}
        for m,rows in bymode.items():
            for target,fit in (("any",p.Fit(cal[m],"any")),("low",LowFit(cal[m]))):
                ranks[(m,target)]=sorted(rows,key=lambda r:(-fit.score(r),r["id"]))
        for k in (10,15,20):
            for (m,t),rank in ranks.items():
                selected[m,t,k].extend(rank[:k])
            # Compare orders on the same main selection from unconditional model.
            ids={r["id"] for r in ranks["all_payout_group","any"][:k]}
            for m,rows in bymode.items():selected[m,"matched_main",k].extend(r for r in rows if r["id"] in ids)
        for r in rs:cal[r["mode"]].append(r)
    report={"scope":"Reused Dec16–26 verified retrospective general races; not production main selection. Low payout <2000 used as historical calibration target only. All models 10 distinct orders; test features ability and mean ST, assumed four corner. Prior-day fit; frozen group predictors trained through Dec15. No actual tilt/course and no deployment.",
            "bands":{"/".join(k):metric(rs) for k,rs in bands.items()},
            "selection":{"/".join(map(str,k)):{"all":metric(rs),"dec26":metric([r for r in rs if r["date"]=="20261226"])} for k,rs in selected.items()}}
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
    for k,a in report["bands"].items():
        print("band",k,a["n"],a["hit"],round(a["hitRate"],1))
    for k,v in report["selection"].items():
        if k.endswith("/10") or k.endswith("/20"):
            a=v["all"];print("selection",k,a["n"],a["hit"],round(a["hitRate"],1),a["low2000Hit"],round(a["returnIndex"],1))
if __name__=="__main__":main()
