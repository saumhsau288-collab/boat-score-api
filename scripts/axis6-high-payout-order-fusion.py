"""Fixed-ten fusion of existing order models; historical research only.
Usage: python3 scripts/axis6-high-payout-order-fusion.py input.json output.json
"""
import importlib.util,json,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("joint",Path(__file__).with_name("axis6-high-payout-joint-order.py"))
joint=importlib.util.module_from_spec(spec);spec.loader.exec_module(joint)
base=joint.base
# Predeclared research variants; candidate names are training threshold + mode.
PAIRS={
    "4000_same":((4000,"marginal"),(4000,"sequential")),
    "4000_pattern":((4000,"marginal"),(4000,"sequential_pattern")),
    "6000_same":((6000,"marginal"),(6000,"sequential_pattern")),
    "cross":((4000,"marginal"),(6000,"sequential_pattern")),
    "cross_sequential":((4000,"sequential"),(6000,"sequential_pattern")),
}
QUOTAS=(2,4,5,6,8)

def quota(a,b,k):
    # Keep the first k from A, then enough unique B orders to reach ten.
    # This ensures exactly ten even with duplicate predictions.
    out=list(a[:k])
    for o in b:
        if o not in out:out.append(o)
        if len(out)==10:break
    assert len(out)==len(set(out))==10
    return tuple(out)

def rrf(a,b):
    # Equal-weight reciprocal rank over two top-ten lists; no payout input.
    score=Counter()
    for orders in (a,b):
        for i,o in enumerate(orders,1):score[o]+=1/(10+i)
    return tuple(sorted(score,key=lambda o:(-score[o],o))[:10])

def balanced(a,b):
    out=[]
    for pair in zip(a,b):
        for o in pair:
            if o not in out:out.append(o)
            if len(out)==10:return tuple(out)
    raise AssertionError("insufficient unique orders")

def update(c,hit,ref,pay):
    c.update(n=1,hit10=int(hit),high4000Hit=int(hit and pay>=4000),high8000Hit=int(hit and pay>=8000),
             returned=pay if hit else 0,highGained=int(hit and not ref and pay>=4000),
             highLost=int(ref and not hit and pay>=4000),allGained=int(hit and not ref),allLost=int(ref and not hit))

def summarize(c):
    n=c["n"]
    return dict(c,hitRate=100*c["hit10"]/n,high4000HitRate=100*c["high4000Hit"]/n,returnIndex=100*c["returned"]/(1000*n))

def run(train,test):
    prior=base.Model(train)
    models={t:joint.Joint([r for r in train if r[4]>=t],prior) for t in (4000,6000)}
    stats=defaultdict(Counter);days=defaultdict(lambda:defaultdict(Counter)); bands=defaultdict(lambda:defaultdict(Counter))
    overlap=Counter()
    for d,rid,x,y,pay in test:
        preds={(t,m):top for t,model in models.items() for m,top in model.predict(x).items()}
        ref=y in preds[(4000,"marginal")]
        choices={f"{t}_{m}":p for (t,m),p in preds.items() if m in ("marginal","sequential","sequential_pattern")}
        for name,(ak,bk) in PAIRS.items():
            a,b=preds[ak],preds[bk]
            overlap[name]+=len(set(a)&set(b))
            for k in QUOTAS:choices[f"{name}_quota{k}"]=quota(a,b,k)
            choices[f"{name}_rrf"]=rrf(a,b)
            choices[f"{name}_alternate"]=balanced(a,b)
        band=base.BANDS[sum(pay>=t for t in base.THRESHOLDS)]
        for name,top in choices.items():
            assert len(set(top))==len(top)==10
            hit=y in top
            for c in (stats[name],days[name][d],bands[name][band]):update(c,hit,ref,pay)
    return dict(train=len(train),test=len(test),models={m:summarize(c) for m,c in stats.items()},
                bands={m:{b:summarize(c) for b,c in bc.items()} for m,bc in bands.items()},
                days={m:{d:summarize(c) for d,c in dc.items()} for m,dc in days.items()},
                meanOverlap={m:v/len(test) for m,v in overlap.items()})

def main():
    races,exclusions=base.load(sys.argv[1])
    early=run([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=run([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    # Choose only among fusion candidates on early outcomes; deterministic tie order.
    candidates=[m for m in early["models"] if "_quota" in m or m.endswith(("_rrf","_alternate"))]
    selected={target:max(candidates,key=lambda m:early["models"][m][target]) for target in ("high4000Hit","high8000Hit","hit10")}
    report=dict(scope="Exploratory, reused chronological dates; candidate model families previously explored on same late data. No current payout/result enters prediction; fixed 10 unique orders. Historical ability/ST availability unverified. No race selection. Paired gains/losses vs 4000 marginal.",valid=len(races),excluded=exclusions,earlySelected=selected,early=early,late=late)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
