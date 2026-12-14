#!/usr/bin/env python3
"""Exploratory rank-specific conditional replay. Offline only; no promotion."""
import argparse, collections, itertools, json, math, pathlib, runpy
V=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-venue-chronological-replay.py")))
R=V["R"]; L=V["L"]; check=V["check"]; clamp=V["clamp"]
ORDERS=V["ORDERS"]; W=V["WEIGHTS"]; CUT=V["CUT"]
MASKS=(1,2,4,3,5,6,7)
MODES=("national",)+tuple(f"{kind}_{mask}" for kind in ("venue","person","both") for mask in MASKS)
MIN_N=40
def conditions(inp,v):
    scores={r["boat"]:r["score"] for r in inp}
    order=sorted(scores,key=lambda b:(-scores[b],b))
    gap=scores[order[0]]-scores[order[1]]
    g="lt5" if gap<5 else "5to10" if gap<10 else "ge10"
    one=order.index(1)+1
    lead="1" if order[0]==1 else "2to3" if order[0]<=3 else "4to6"
    return ("all",f"venue:{v}",f"lead:{lead}",f"gap:{g}",f"oneRank:{one}",f"lead:{lead}/gap:{g}",f"venue:{v}/lead:{lead}")
def forecasts(inp,h,v):
    check(len(inp)==6 and {r["boat"] for r in inp}==set(range(1,7)) and all(set(r)=={"boat","racerId","score"} and math.isfinite(r["score"]) for r in inp),"pre-race inputs")
    base={}; venue={}; person={}
    for r in inp:
        b=r["boat"]; g=h.get(("national",b),V["blank"]()); loc=h.get(("venue",v,b),V["blank"]()); p=h.get(("person",r["racerId"],b),V["blank"]())
        for i in range(3):
            q=(g["rank"][i]+1)/(g["n"]+6)
            a=(loc["rank"][i]+60*q)/(loc["n"]+60)
            z=(p["rank"][i]+20*q)/(p["n"]+20)
            base[b,i]=r["score"]*W[i]+clamp(5*math.log(q*6),-8,8)
            venue[b,i]=clamp(5*math.log(a/q),-4,4) if loc["n"]>=30 else 0
            person[b,i]=clamp(5*math.log(z/q),-4,4) if p["n"]>=5 else 0
    out={}
    for m in MODES:
        kind,mask=("national",0) if m=="national" else m.rsplit("_",1)
        mask=int(mask)
        t={k:z+((venue[k] if kind in ("venue","both") else 0)+(person[k] if kind in ("person","both") else 0) if mask&(1<<k[1]) else 0) for k,z in base.items()}
        out[m]=sorted(ORDERS,key=lambda o:(-sum(t[b,i] for i,b in enumerate(o)),o))[:10]
    return out
def metrics(p,a):
    return [int(a in p)]+[int(p[0][i]==a[i]) for i in range(3)]+[int(any(o[i]==a[i] for o in p)) for i in range(3)]
def empty():
    return dict(n=0,base=[0]*7,candidate=[0]*7,gain=[0]*7,loss=[0]*7)
def tally(t,a,b):
    t["n"]+=1
    for i,(x,y) in enumerate(zip(a,b)):
        t["base"][i]+=x;t["candidate"][i]+=y;t["gain"][i]+=int(y>x);t["loss"][i]+=int(x>y)
def replay(races):
    days=collections.defaultdict(list);hist={}
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    buckets={p:collections.defaultdict(empty) for p in ("train","test")}
    observations=[]; sizes=collections.Counter()
    for date,groups in sorted(days.items()):
        part="train" if date<CUT else "test"
        for (_,v,rno),g in groups:
            if g["source"]!="service" or not hist or not R["eligible"](g["rows"],date):continue
            rr=g["rows"]; inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rr]
            a=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            pred=forecasts(inp,hist,v)
            for m,old in (("national","national"),("venue_7","venue"),("both_7","venue_person")):
                check(pred[m]==V["forecast"](inp,hist,v,old),"baseline parity")
            vals={m:metrics(p,a) for m,p in pred.items()}
            keys=conditions(inp,v); sizes[part]+=1
            for key in keys:
                for m in MODES[1:]:tally(buckets[part][key,m],vals["national"],vals[m])
            if part=="test":observations.append((keys,vals))
        for (_,v,_),g in groups:V["update"](hist,v,g["rows"])
    check(dict(sizes)=={"train":796,"test":771},"pinned cohort")
    # Select once on early dates; final period must never choose the rules.
    chosen={}
    for (key,m),t in sorted(buckets["train"].items()):
        delta=t["candidate"][0]-t["base"][0]
        if t["n"]<MIN_N or delta<3 or delta/t["n"]<.03 or t["gain"][0]<2*t["loss"][0]:continue
        score=(delta/t["n"],delta,-MODES.index(m))
        if key not in chosen or score>chosen[key][0]:chosen[key]=(score,m)
    policy=empty(); used=collections.Counter()
    for keys,vals in observations:
        available=[k for k in keys if k in chosen]
        key=max(available,key=lambda k:(chosen[k][0],k)) if available else None
        m=chosen[key][1] if key else "national"
        used[m]+=1;tally(policy,vals["national"],vals[m])
    # Separate rank-targeted diagnostics. Selection uses only training observations.
    # This is exploratory because the existing test interval has already been inspected.
    rankPolicies={}
    for i in (1,2,3):
        winners={}
        for (key,m),t in sorted(buckets["train"].items()):
            if int(m.rsplit("_",1)[1]) != 1<<(i-1):continue
            delta=t["candidate"][i]-t["base"][i]
            if t["n"]<MIN_N or delta<3 or delta/t["n"]<.03 or t["gain"][i]<2*t["loss"][i]:continue
            if t["candidate"][0]<t["base"][0]:continue
            score=(delta/t["n"],delta,-MODES.index(m))
            if key not in winners or score>winners[key][0]:winners[key]=(score,m)
        result=empty(); uses=collections.Counter()
        for keys,vals in observations:
            available=[k for k in keys if k in winners]
            key=max(available,key=lambda k:(winners[k][0],k)) if available else None
            m=winners[key][1] if key else "national"
            uses[m]+=1;tally(result,vals["national"],vals[m])
        rankPolicies[str(i)]=dict(policy=result,used=dict(uses),selected=[dict(condition=k,mode=m,train=buckets["train"][k,m],test=buckets["test"].get((k,m),empty())) for k,(_,m) in sorted(winners.items())])
    rows=[]
    for (key,m),train in sorted(buckets["train"].items()):
        test=buckets["test"].get((key,m),empty())
        for t in (train,test):
            check(all(b-a==g-l for a,b,g,l in zip(t["base"],t["candidate"],t["gain"],t["loss"])),"paired metric")
        rows.append(dict(condition=key,mode=m,train=train,test=test,selected=key in chosen and chosen[key][1]==m))
    return dict(scope="exploratory_not_frozen_G2",metricNames=["exactTop10","top1First","top1Second","top1Third","top10FirstCoverage","top10SecondCoverage","top10ThirdCoverage"],periods=dict(sizes),rankPolicies=rankPolicies,policy=policy,used=dict(used),selected={k:x[1] for k,x in chosen.items()},rows=rows,promotionAllowed=False,limits="Many correlated comparisons; no confirmed prospective validation. Only boat/score/result-linked racer ID and prior days' results, no current actual course/ST, payout or frozen G2. Minimum 40 training races, exploratory thresholds fixed before this run; future independent period needed.")
def self_test():
    inp=[dict(boat=b,racerId=str(4000+b),score=70-b) for b in range(1,7)]
    p=forecasts(inp,{},1)
    check(all(o==p["national"] for o in p.values()),"missing history neutral")
    check(len(set(p["national"]))==10,"unique orders")
    check("lead:1" in conditions(inp,1),"condition")
    t=empty();tally(t,[0]*7,[1]*7);check(t["gain"]==[1]*7 and t["loss"]==[0]*7,"gain")
    print("AXIS_CONDITIONAL_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root); out=replay(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_CONDITIONAL_SUMMARY",json.dumps({k:v for k,v in out.items() if k!="rows"},ensure_ascii=False))
        for r in out["rows"]:
            if r["selected"]:print("AXIS_CONDITIONAL_SELECTED",json.dumps(r,ensure_ascii=False))
