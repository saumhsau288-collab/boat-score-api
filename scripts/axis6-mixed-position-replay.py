#!/usr/bin/env python3
"""Offline mixed-position method comparison. No live forecast or KV writes."""
import argparse, collections, itertools, json, math, pathlib, runpy
C=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-conditional-rank-replay.py")))
V=C["V"]; R=C["R"]; L=C["L"]; check=C["check"]; clamp=C["clamp"]; ORDERS=C["ORDERS"]; W=C["W"]; CUT=C["CUT"]
METHODS=("national","venue","person","both")
COMBOS=list(itertools.product(METHODS,repeat=3))
BASE=("national",)*3
def tables(inp,h,v):
    check(len(inp)==6 and {r["boat"] for r in inp}==set(range(1,7)) and all(set(r)=={"boat","racerId","score"} and math.isfinite(r["score"]) for r in inp),"pre-race fields only")
    out={m:{} for m in METHODS}
    for r in inp:
        b=r["boat"];g=h.get(("national",b),V["blank"]());loc=h.get(("venue",v,b),V["blank"]());p=h.get(("person",r["racerId"],b),V["blank"]())
        for i in range(3):
            q=(g["rank"][i]+1)/(g["n"]+6)
            a=(loc["rank"][i]+60*q)/(loc["n"]+60)
            z=(p["rank"][i]+20*q)/(p["n"]+20)
            base=r["score"]*W[i]+clamp(5*math.log(q*6),-8,8)
            ve=clamp(5*math.log(a/q),-4,4) if loc["n"]>=30 else 0.
            pe=clamp(5*math.log(z/q),-4,4) if p["n"]>=5 else 0.
            for m in METHODS:out[m][b,i]=base+(ve if m in ("venue","both") else 0)+(pe if m in ("person","both") else 0)
    return out
def forecast(t,mix):
    check(len(mix)==3 and all(m in METHODS for m in mix),"mix")
    return sorted(ORDERS,key=lambda o:(-sum(t[mix[i]][b,i] for i,b in enumerate(o)),o))[:10]
def select(train):
    # Each position picks a method while other positions remain national.
    # Selection never sees the later evaluation period.
    individual=[]
    for i in range(3):
        options=[tuple(m if j==i else "national" for j in range(3)) for m in METHODS]
        winner=max(options,key=lambda m:(train[m]["candidate"][i+1],train[m]["candidate"][0],-METHODS.index(m[i])))
        individual.append(winner[i])
    joint=max(COMBOS,key=lambda m:(train[m]["candidate"][0],-COMBOS.index(m)))
    return tuple(individual),joint
def replay(races):
    days=collections.defaultdict(list);h={};train={m:C["empty"]() for m in COMBOS};test={m:C["empty"]() for m in COMBOS}
    n=collections.Counter();venues=collections.defaultdict(lambda:{"base":C["empty"](),"individual":C["empty"](),"joint":C["empty"]()})
    selected=None
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    for date,groups in sorted(days.items()):
        part="train" if date<CUT else "test"
        if part=="test" and selected is None:
            check(n["train"]==796,"pinned selection count");selected=select(train)
        for (_,v,rno),g in groups:
            rr=g["rows"]
            if g["source"]!="service" or not h or not R["eligible"](rr,date):continue
            inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rr]
            a=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            t=tables(inp,h,v);base=forecast(t,BASE)
            check(base==V["forecast"](inp,h,v,"national"),"national parity")
            b=C["metrics"](base,a);n[part]+=1
            for m in COMBOS:
                p=base if m==BASE else forecast(t,m)
                C["tally"]((train if part=="train" else test)[m],b,C["metrics"](p,a))
            if part=="test":
                for name,m in zip(("base","individual","joint"),(BASE,*selected)):
                    C["tally"](venues[str(v)][name],b,C["metrics"](forecast(t,m),a))
        # Historical profile update only after every forecast for this date.
        for (_,v,_),g in groups:V["update"](h,v,g["rows"])
    check(dict(n)=={"train":796,"test":771} and selected is not None,"pinned cohort")
    for x in [*train.values(),*test.values()]:
        check(all(b-a==g-l for a,b,g,l in zip(x["base"],x["candidate"],x["gain"],x["loss"])),"paired counts")
    def item(m):return dict(mix=list(m),train=train[m],evaluation=test[m])
    return dict(scope="exploratory_mixed_position_not_frozen_nine",metricNames=["exactTop10","top1First","top1Second","top1Third","top10FirstCoverage","top10SecondCoverage","top10ThirdCoverage"],cut=CUT,periods=dict(n),selectedIndividual=item(selected[0]),selectedJoint=item(selected[1]),national=item(BASE),uniform=[item((m,)*3) for m in METHODS],all64=[item(m) for m in COMBOS],venues={str(v):venues.get(str(v),{}) for v in range(1,25)},promotionAllowed=False,limits="Previously explored 796/771 split; not independent prospective holdout. Boat, score, result-linked ID and earlier-day national/venue/person history only. No current exhibition/ST/motor, payout, or nine frozen methods. Selection fixed on earlier dates; later all64 diagnostic not a new selection.")
def self_test():
    inp=[dict(boat=b,racerId=str(4000+b),score=70-b) for b in range(1,7)]
    t=tables(inp,{},1);p=forecast(t,BASE)
    check(len(COMBOS)==64 and len(set(p))==10 and all(len(set(x))==3 for x in p),"valid combinations")
    check(all(forecast(t,m)==p for m in COMBOS),"neutral missing history")
    try:tables([dict(x,finish=x["boat"]) for x in inp],{},1)
    except ValueError:pass
    else:raise AssertionError("post-race input accepted")
    f={m:C["empty"]() for m in COMBOS}
    check(select(f)==(BASE,BASE),"tie baseline")
    check(p==V["forecast"](inp,{},1,"national"),"baseline parity")
    print("AXIS_MIXED_POSITION_FIXTURE passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths")
        races,_=L["load"](a.root);out=replay(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_MIXED_POSITION_RESULT",json.dumps({k:v for k,v in out.items() if k not in ("all64","venues")},ensure_ascii=False))
