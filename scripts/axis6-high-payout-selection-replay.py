"""Research-only race selection for conditional high-payout order models.
Usage: python3 scripts/axis6-high-payout-selection-replay.py input.json output.json
"""
import importlib.util
import json, math, statistics, sys
from collections import Counter, defaultdict
from pathlib import Path

spec=importlib.util.spec_from_file_location("payout_model",Path(__file__).with_name("axis6-high-payout-model-replay.py"))
base=importlib.util.module_from_spec(spec); spec.loader.exec_module(base)
THRESHOLDS=(4000,6000,8000)
LIMITS=(10,15,20)
FEATURES=("confidence_mass","top1_share","gap10_11","baseline_overlap","ability_spread","dash_best_minus_slow_best","boat1_minus_best_other","dash_fastest_advantage","course4_st_advantage","course4_ability_advantage","adjacent_similar_st","dash_first_share")

def scores(model,x,prior=None):
    ps=[model.probs(x,i,"group") for i in range(6)]
    if prior:
        ps=[[.75*a+.25*b for a,b in zip(p,prior.probs(x,i,"group"))] for i,p in enumerate(ps)]
    c=model.patterns[base.context(x)]
    def score(o):
        pat=tuple(i>=3 for i in o)
        return sum(math.log(ps[i][j]) for j,i in enumerate(o))+.5*math.log((c[pat]+5)/(sum(c.values())+40))
    ranked=sorted(((score(o),o) for o in base.ORDERS),key=lambda pair:(-pair[0],pair[1]))
    weights=[math.exp(s-ranked[0][0]) for s,o in ranked]
    z=sum(weights)
    return ranked,weights,z

def features(model,prior,x):
    ranked,w,z=scores(model,x,prior)
    top=tuple(o for s,o in ranked[:10])
    assert list(top)==model.predict(x,"group",prior)
    base_top=set(prior.predict(x,"group"))
    a=[v for v,s in x]; s=[s for v,s in x]
    vals=(sum(w[:10])/z,w[0]/z,ranked[9][0]-ranked[10][0],len(set(top)&base_top),
          max(a)-min(a),max(a[3:])-max(a[:3]),a[0]-max(a[1:]),
          min(s[:3])-min(s[3:]),s[2]-s[3],a[3]-a[2],
          sum(abs(s[i]-s[i+1])<=.02000001 for i in range(5)),sum(o[0]>=3 for o in top)/10)
    return top,vals

def prepare(train,test):
    prior=base.Model(train)
    models={t:base.Model([r for r in train if r[4]>=t]) for t in THRESHOLDS}
    out={t:[] for t in THRESHOLDS}
    for d,rid,x,y,pay in test:
        for t,m in models.items():
            top,vals=features(m,prior,x)
            out[t].append({"date":d,"id":rid,"x":vals,"hit":y in top,"pay":pay})
    return out

def sigmoid(v): return 1/(1+math.exp(-max(-35,min(35,v))))

def fit(rows,target):
    # Ridge logistic, fixed regularization; only the earlier calibration window.
    cols=list(zip(*(r["x"] for r in rows)))
    mean=[statistics.mean(c) for c in cols]
    scale=[statistics.pstdev(c) or 1 for c in cols]
    def transformed(x): return [1]+[(v-m)/s for v,m,s in zip(x,mean,scale)]
    xs=[transformed(r["x"]) for r in rows]; ys=[int(target(r)) for r in rows]
    w=[0.]*(len(mean)+1)
    w[0]=math.log((sum(ys)+.5)/(len(ys)-sum(ys)+.5))
    for _ in range(500):
        g=[0.]*len(w)
        for x,y in zip(xs,ys):
            err=sigmoid(sum(v*b for v,b in zip(x,w)))-y
            for i,v in enumerate(x): g[i]+=err*v
        for i in range(len(w)): w[i]-=.2*(g[i]/len(xs)+(0.12*w[i] if i else 0))
    return lambda x:sigmoid(sum(v*b for v,b in zip(transformed(x),w))),dict(zip(("intercept",)+FEATURES,w))

def metric(rows):
    n=len(rows); hit=sum(r["hit"] for r in rows); target=sum(r["hit"] and r["pay"]>=4000 for r in rows)
    return dict(n=n,hit=hit,hitRate=100*hit/n,high4000=sum(r["pay"]>=4000 for r in rows),high4000Hit=target,
                high4000HitRate=100*target/n,high8000=sum(r["pay"]>=8000 for r in rows),
                high8000Hit=sum(r["hit"] and r["pay"]>=8000 for r in rows),
                returnIndex=100*sum(r["pay"] for r in rows if r["hit"])/(n*1000))

def daily(rows):
    days=defaultdict(list)
    for r in rows: days[r["date"]].append(r)
    return days

def evaluate(rows, selectors):
    ds=daily(rows); result={"all":metric(rows),"limits":{}}
    for k in LIMITS:
        result["limits"][k]={}
        expected=sum(min(k,len(rs))*sum(r["hit"] and r["pay"]>=4000 for r in rs)/len(rs) for rs in ds.values())
        for name,fn in selectors.items():
            selected=[r for rs in ds.values() for r in sorted(rs,key=lambda r:(-fn(r["x"]),r["id"]))[:k]]
            result["limits"][k][name]=dict(metric(selected),days=len(ds),expectedRandom4000Hits=expected)
    return result

def main():
    races,excluded=base.load(sys.argv[1])
    a=[r for r in races if r[0]<"20261211"]
    b=[r for r in races if "20261211"<=r[0]<"20261216"]
    c=[r for r in races if r[0]<"20261216"]
    d=[r for r in races if "20261216"<=r[0]<"20261226"]
    early=prepare(a,b); late=prepare(c,d)
    result={}
    for t in THRESHOLDS:
        early_rows=early[t]; late_rows=late[t]
        p_hit,w_hit=fit(early_rows,lambda r:r["hit"] and r["pay"]>=4000)
        p_pay,w_pay=fit(early_rows,lambda r:r["pay"]>=4000)
        # Fixed score definitions; no late outcome used in ranking.
        selectors={"confidence":lambda x:x[0],"high_payout_likelihood":p_pay,
                   "joint_high_hit":p_hit,"combined":lambda x:p_pay(x)*x[0],
                   "dash_strength":lambda x:x[5],"weak_inner":lambda x:-x[6]}
        e=evaluate(early_rows,selectors); l=evaluate(late_rows,selectors)
        # Learned early scores are in-sample here; only later evaluation meaningful.
        selected=max(selectors,key=lambda k:e["limits"][15][k]["high4000Hit"])
        # descriptive profiles on 424 early cases, outcome only for research
        populations={"all":early_rows,"high_hit":[r for r in early_rows if r["hit"] and r["pay"]>=4000]}
        profiles={name:{f:statistics.mean(r["x"][i] for r in rs) for i,f in enumerate(FEATURES)} for name,rs in populations.items() if rs}
        result[t]=dict(early=e,late=l,earlySelected=selected,earlyProfiles=profiles,weights={"joint":w_hit,"payout":w_pay})
    report=dict(scope="Reused exploratory dates; 10–20 per day from available matched races only, not all national races. Feature confidence is uncalibrated score mass. Ability/ST historical availability not verified. 4000/6000 model candidates identified using same late period previously. Calibration and selector selection on the early window; late is not a fresh independent holdout. No outcome used in ranking. No live deployment.",excluded=excluded,counts=[len(a),len(b),len(c),len(d)],models=result)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__": main()
