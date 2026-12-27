"""Race-type adaptive fixed-ten order prediction, chronological research only.
Usage: python3 scripts/axis6-high-payout-adaptive-fusion.py input.json output.json
"""
import importlib.util,json,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("fusion",Path(__file__).with_name("axis6-high-payout-order-fusion.py"))
fusion=importlib.util.module_from_spec(spec);spec.loader.exec_module(fusion)
joint=fusion.joint;base=joint.base
MODES=("4000_marginal","4000_sequential","4000_pattern_alternate","6000_sequential_pattern","cross_quota5","cross_quota2")
TARGETS=("high4000","high8000")
STRATEGIES=("ability_shape","start_shape","angle_shape")
SMOOTH=50
MIN_SUPPORT=20

def race_type(x,scheme):
    a=[v for v,s in x]; s=[s for v,s in x]
    diff=max(a[3:])-max(a[:3]); ds=min(s[:3])-min(s[3:])
    if scheme=="ability_shape":
        if max(a)-min(a)<10:return "tight"
        if diff>=5:return "dash"
        if diff<=-5:return "slow"
        return "mixed"
    if scheme=="start_shape":
        if ds>.02000001:return "dash_fast"
        if ds<-.02000001:return "slow_fast"
        return "similar_st"
    if scheme=="angle_shape":
        if a[3]-a[2]>=5 and s[3]<=s[2]+.000001:return "corner_advantage"
        if s[3]-s[2]>.02000001:return "corner_late"
        if max(a)-min(a)<10:return "tight"
        if diff>=5:return "dash"
        if diff<=-5:return "slow"
        return "mixed"
    raise ValueError(scheme)

def predict(train,test):
    prior=base.Model(train)
    m4=joint.Joint([r for r in train if r[4]>=4000],prior)
    m6=joint.Joint([r for r in train if r[4]>=6000],prior)
    rows=[]
    for date,rid,x,y,pay in test:
        p=m4.predict(x);q=m6.predict(x)
        tops={"4000_marginal":p["marginal"],"4000_sequential":p["sequential"],
              "4000_pattern_alternate":fusion.balanced(p["marginal"],p["sequential_pattern"]),
              "6000_sequential_pattern":q["sequential_pattern"],
              "cross_quota5":fusion.quota(p["marginal"],q["sequential_pattern"],5),
              "cross_quota2":fusion.quota(p["marginal"],q["sequential_pattern"],2)}
        assert all(len(set(v))==10 for v in tops.values())
        rows.append(dict(date=date,id=rid,types={s:race_type(x,s) for s in STRATEGIES},pay=pay,hits={k:y in v for k,v in tops.items()}))
    return rows

def success(r,mode,target):
    return r["hits"][mode] and r["pay"]>=int(target[4:])

def fit(rows,scheme,target):
    # Bayesian-style shrinkage to each method's overall earlier rate, with 50 pseudo-races.
    overall={m:sum(success(r,m,target) for r in rows)/len(rows) for m in MODES}
    default=max(MODES,key=lambda m:overall[m])
    populations=defaultdict(list)
    for r in rows:populations[r["types"][scheme]].append(r)
    mapping={}; details={}
    for t,rs in sorted(populations.items()):
        hits={m:sum(success(r,m,target) for r in rs) for m in MODES}
        score={m:(hits[m]+SMOOTH*overall[m])/(len(rs)+SMOOTH) for m in MODES}
        mapping[t]=max(MODES,key=lambda m:score[m]) if len(rs)>=MIN_SUPPORT else default
        details[t]=dict(n=len(rs),highHits=hits,chosen=mapping[t])
    return dict(mapping=mapping,default=default,details=details,overall=overall)

def evaluate(rows,fn,scheme=None):
    stats=Counter();by_type=defaultdict(Counter);by_date=defaultdict(Counter);uses=Counter()
    for r in rows:
        mode=fn(r)
        uses[mode]+=1
        hit=r["hits"][mode];ref=r["hits"]["4000_marginal"];pay=r["pay"]
        fusion.update(stats,hit,ref,pay)
        fusion.update(by_date[r["date"]],hit,ref,pay)
        if scheme:fusion.update(by_type[r["types"][scheme]],hit,ref,pay)
    return dict(fusion.summarize(stats),modeUses=dict(uses),byType={k:fusion.summarize(v) for k,v in by_type.items()},byDate={k:fusion.summarize(v) for k,v in by_date.items()})

def main():
    races,excluded=base.load(sys.argv[1])
    early=predict([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=predict([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    fixed={m:{"early":evaluate(early,lambda r:m),"late":evaluate(late,lambda r:m)} for m in MODES}
    adaptive={}
    for target in TARGETS:
        for scheme in STRATEGIES:
            rules=fit(early,scheme,target)
            fn=lambda r:rules["mapping"].get(r["types"][scheme],rules["default"])
            adaptive[f"{target}_{scheme}"]=dict(rules=rules,early=evaluate(early,fn,scheme),late=evaluate(late,fn,scheme))
    selected={target:max((k for k in adaptive if k.startswith(target)),key=lambda k:adaptive[k]["early"][target+"Hit"]) for target in TARGETS}
    report=dict(scope="Reused exploratory chronological data; no result or payout enters race typing or model routing. Routing choices learned only on earlier 424 races. Candidate families previously explored using same late dates, no fresh independent test. Historical feature availability unverified. No race selection or deployment.",valid=len(races),excluded=excluded,early=len(early),late=len(late),earlySelected=selected,fixed=fixed,adaptive=adaptive)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
