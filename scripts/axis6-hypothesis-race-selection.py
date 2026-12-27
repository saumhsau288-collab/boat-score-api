"""Prediction-first hypothesis selection, prior-day calibrated, fixed ten orders.
Compare unrestricted baseline, hypothesis-gated baseline, constrained variants on identical races.
"""
import importlib.util,json,sys
from pathlib import Path
from collections import defaultdict
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(path))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
h=module("h","axis6-hypothesis-order-replay.py")
t=module("t","axis6-three-category-selection.py")
p=t.p;b=h.b
CATS=("main","hole","rough");LIMITS=(10,15,20)
MODES=("base_all","hyp_baseline","hard_filter","scenario_only","hybrid_5","template_5","adaptive")
def generate(train,test):
    model=h.Replay(train);out=[]
    for date,rid,x,y,pay in test:
        preds=model.predict(x)
        a=[z for z,st in x];st=[st for z,st in x]
        ctx=(b.context(x),max(a)-min(a)<10,abs(st[2]-st[3])<.01999999)
        for cat in CATS:
            base=tuple(model.baseline(x,cat)[:10])
            variants={"base_all":base}
            for name,ps in preds.items():
                if h.H[name][0]!=cat:continue
                for mode,orders in ps.items():
                    variants[name+"/"+mode]=tuple(orders)
            for key,orders in variants.items():
                assert len(set(orders))==10
                row=dict(date=date,id=rid,x=x,y=y,pay=pay,cat=cat,key=key,top=orders,
                         context=ctx,agreement={o:sum(o in v for v in variants.values()) for o in orders},
                         hit=y in orders,ref=y in base,base=base)
                out.append(row)
    return out
def summarize(rows):
    if not rows:return dict(n=0)
    a=h.metric(rows)
    a["baseOnSame"]=h.metric([dict(r,hit=r["ref"]) for r in rows])
    a["days"]=len({r["date"] for r in rows})
    a["positiveDays"]=sum(h.metric([r for r in rows if r["date"]==d])["returnIndex"]>100 for d in {r["date"] for r in rows})
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early=generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"])
    later=generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);days=defaultdict(list);selected=defaultdict(list);disjoint=defaultdict(list);coverage={}
    for r in early:cal[r["cat"],r["key"]].append(r)
    for r in later:days[r["date"]].append(r)
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        ranked={}
        for cat in CATS:
            common=t.Fit(cal[cat,"base_all"],cat)
            fits={key:t.Fit(rows,cat) for (c,key),rows in cal.items() if c==cat and rows}
            bymode=defaultdict(list)
            for r in rs:
                if r["cat"]!=cat:continue
                key=r["key"];n=len(cal[cat,key])
                # Shrink rare hypothesis-specific calibration toward common baseline fit.
                w=n/(n+50)
                score=(1-w)*common.score(r)+w*fits.get(key,common).score(r)
                rr=dict(r,score=score)
                mode="base_all" if key=="base_all" else key.split("/")[1]
                bymode["hyp_baseline" if mode=="baseline" else mode].append(rr)
                if mode not in ("base_all","baseline"):bymode["adaptive"].append(rr)
            for m in MODES:
                # One prediction per race in each category/mode, deterministic best prior fit.
                rank=sorted(bymode[m],key=lambda r:(-r["score"],r["id"],r["key"]))
                seen=set();unique=[]
                for r in rank:
                    if r["id"] not in seen:unique.append(r);seen.add(r["id"])
                ranked[cat,m]=unique
                for k in LIMITS:selected[cat,m,k].extend(unique[:k])
                coverage.setdefault(date,{})[cat+"/"+m]=len(unique)
        # Preserve the exact baseline chosen races, replace orders only if a hypothesis is eligible.
        for cat in CATS:
            hard={r["id"]:r for r in ranked[cat,"hard_filter"]}
            for k in LIMITS:
                selected[cat,"base_then_hard",k].extend(hard.get(r["id"],r) for r in ranked[cat,"base_all"][:k])
        # Base and hypothesis adaptive represent different selection policies, same no-overlap priority.
        for m in ("base_all","adaptive"):
            for k in LIMITS:
                used=set()
                for cat in CATS:
                    picks=[r for r in ranked[cat,m] if r["id"] not in used][:k]
                    disjoint[cat,m,k].extend(picks);used.update(r["id"] for r in picks)
                    if m=="base_all":
                        hard={r["id"]:r for r in ranked[cat,"hard_filter"]}
                        disjoint[cat,"base_then_hard",k].extend(hard.get(r["id"],r) for r in picks)
        for r in rs:cal[r["cat"],r["key"]].append(r)
    report=dict(scope="Previously explored Dec16–26, early calibration Dec11–15 from predictions trained Dec1–10. Test predictions train through Dec15; daily fit only earlier dates. Fixed 10 distinct orders. Hypothesis-trigger candidates and prior score shrinkage; no current result/payout used. Overlap allowed in independent categories, disjoint main>hole>rough separate. No forced backfill when hypothesis insufficient. No live forecast alteration or deployment.",coverage=coverage,independent={},disjoint={})
    for name,sets in (("independent",selected),("disjoint",disjoint)):
        for (cat,m,k),rs in sets.items():
            a=summarize(rs);report[name][f"{cat}/{m}/{k}"]={"all":a,"dec26":summarize([r for r in rs if r["date"]=="20261226"])}
            if k==10 or (name=="disjoint" and k==20):
                print(name,cat,m,k,a["n"],a.get("hit"),a.get("targetHits"),round(a.get("returnIndex",0),1),round(a.get("returnIndexExLargest",0),1),a.get("positiveDays"),"same_base",round(a.get("baseOnSame",{}).get("returnIndex",0),1))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
