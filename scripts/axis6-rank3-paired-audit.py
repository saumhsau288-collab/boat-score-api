#!/usr/bin/env python3
"""Post-hoc sensitivity and paired race audit; not a new holdout or deployment."""
import argparse,collections,json,math,pathlib,runpy
C=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-conditional-rank-replay.py")))
V=C["V"];R=C["R"];check=C["check"];clamp=C["clamp"];W=C["W"];ORDERS=C["ORDERS"]
empty=C["empty"];tally=C["tally"];metrics=C["metrics"]
SCALES=(0.25,0.5,0.75,1.,1.25,1.5)
def rule(inp,v):
    # Priority of previous training-only rank-3 gates: 5/55, 5/58, 6/119.
    keys=C["conditions"](inp,v)
    if v==12:return "person","venue12"
    if v==17:return "both","venue17"
    if "lead:2to3/gap:lt5" in keys:return "both","closeInnerLead"
    return "none","fallback"
def forecast(inp,h,v,kind,scale):
    table={}
    for r in inp:
        b=r["boat"];g=h.get(("national",b),V["blank"]());loc=h.get(("venue",v,b),V["blank"]());p=h.get(("person",r["racerId"],b),V["blank"]())
        for i in range(3):
            q=(g["rank"][i]+1)/(g["n"]+6)
            a=(loc["rank"][i]+60*q)/(loc["n"]+60)
            z=(p["rank"][i]+20*q)/(p["n"]+20)
            extra=0
            if i==2:
                if kind=="both" and loc["n"]>=30:extra+=clamp(5*math.log(a/q),-4,4)
                if kind in ("both","person") and p["n"]>=5:extra+=clamp(5*math.log(z/q),-4,4)
            table[b,i]=r["score"]*W[i]+clamp(5*math.log(q*6),-8,8)+scale*extra
    return sorted(ORDERS,key=lambda o:(-sum(table[b,i] for i,b in enumerate(o)),o))[:10]
def features(inp,h,st,v):
    scores={r["boat"]:r["score"] for r in inp}
    order=sorted(scores,key=lambda b:(-scores[b],b))
    adj=order[0]<6 and order[0]+1 in order[1:3]
    outer=any(b>=4 for b in order[:2])
    known=[(r["boat"],st[(r["racerId"],r["boat"])][1]/st[(r["racerId"],r["boat"])][0]) for r in inp if st[(r["racerId"],r["boat"])][0]>=5]
    fastest=min(known,key=lambda x:(x[1],x[0]))[0] if len(known)==6 else None
    return dict(scoreOrder=order,scoreGap=round(scores[order[0]]-scores[order[1]],5),adjacentTop3=adj,outerTop2=outer,priorSTCoverage=len(known),priorFastestBoat=fastest,venue=v)
def replay(races):
    days=collections.defaultdict(list);h={};st=collections.defaultdict(lambda:[0,0.])
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    stats={p:collections.defaultdict(empty) for p in ("train","test")}
    subgroups={p:collections.defaultdict(empty) for p in stats}
    changes=[];coverage=collections.Counter();sizes=collections.Counter()
    for date,groups in sorted(days.items()):
        part="train" if date<V["CUT"] else "test"
        for (_,v,rno),g in groups:
            rr=g["rows"]
            if g["source"]!="service" or not h or not R["eligible"](rr,date):continue
            inp=[{k:r[k] for k in ("boat","racerId","score")} for r in rr]
            actual=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            base=V["forecast"](inp,h,v,"national");kind,gate=rule(inp,v)
            p=forecast(inp,h,v,kind,1.)
            expected=C["forecasts"](inp,h,v)["national" if kind=="none" else kind+"_4"]
            check(p==expected,"rank3 parity")
            b=metrics(base,actual);m=metrics(p,actual);sizes[part]+=1
            for scale in SCALES:
                q=forecast(inp,h,v,kind,scale)
                tally(stats[part][str(scale)],b,metrics(q,actual))
            f=features(inp,h,st,v)
            coverage[(part,str(f["priorSTCoverage"]))]+=1
            for k in ("adjacentTop3","outerTop2","priorSTCoverage","priorFastestBoat"):
                tally(subgroups[part][f"{gate}/{k}:{f[k]}"],b,m)
            tally(subgroups[part][gate],b,m)
            if part=="test" and b[0]!=m[0]:
                changes.append(dict(date=date,venue=v,race=rno,gate=gate,change="gain" if m[0] else "loss",actual=actual,actualScoreRanks=[f["scoreOrder"].index(x)+1 for x in actual],features=f,baselineFirst=base[0],candidateFirst=p[0],added=[o for o in p if o not in base],removed=[o for o in base if o not in p]))
        for (_,v,_),g in groups:
            V["update"](h,v,g["rows"])
            for r in g["rows"]:
                x=r.get("actualST")
                if type(x) in (int,float) and math.isfinite(x) and 0<=x<=.5:
                    t=st[(r["racerId"],r["boat"])];t[0]+=1;t[1]+=x
    check(dict(sizes)=={"train":796,"test":771},"cohort")
    t=stats["test"]["1.0"]
    check(t["base"][0]==340 and t["candidate"][0]==347 and t["gain"][0]==10 and t["loss"][0]==3 and len(changes)==13,"previous gate replication")
    for p in stats:
        for t in list(stats[p].values())+list(subgroups[p].values()):
            check(all(b-a==g-l for a,b,g,l in zip(t["base"],t["candidate"],t["gain"],t["loss"])),"paired counts")
    return dict(scope="posthoc_sensitivity_not_new_holdout",periods=dict(sizes),strengths=stats,groups=subgroups,changes=changes,priorSTCoverage={p:{n:c for (pp,n),c in coverage.items() if pp==p} for p in stats},promotionAllowed=False,limits="Existing test dates inspected; no fresh validation. Prior ST uses only earlier calendar days, not publication times. No observed current ST/course used for prediction. Current exhibition/motor/weather fields not joined; no payout or frozen G2 comparison.")
def self_test():
    inp=[dict(boat=b,racerId=str(4000+b),score=70-b) for b in range(1,7)]
    check(forecast(inp,{},17,"both",1.)==V["forecast"](inp,{},17,"national"),"neutral history")
    check(rule(inp,12)==("person","venue12"),"priority")
    print("AXIS_RANK3_AUDIT_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths")
        races,_=C["L"]["load"](a.root);out=replay(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_RANK3_AUDIT_SUMMARY",json.dumps({k:v for k,v in out.items() if k not in ("groups","changes")},ensure_ascii=False))
        for x in out["changes"]:print("AXIS_RANK3_AUDIT_CHANGE",json.dumps(x,ensure_ascii=False))
        for p,g in out["groups"].items():
            for k,t in g.items():
                if t["n"]>=20 or t["gain"][0] or t["loss"][0]:print("AXIS_RANK3_AUDIT_GROUP",json.dumps(dict(period=p,condition=k,**t),ensure_ascii=False))
