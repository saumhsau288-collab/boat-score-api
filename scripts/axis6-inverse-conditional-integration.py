#!/usr/bin/env python3
"""Offline inverse conditional rank model + historical gates; exploratory only."""
import argparse, collections, json, math, pathlib, runpy
C=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-conditional-rank-replay.py")))
V=C["V"];R=C["R"];check=C["check"];clamp=C["clamp"];ORDERS=C["ORDERS"]
NAMES=["boat2","boat3","boat4","boat5","boat6","relativeScore","scoreRank","innerScoreGap","outerOfLeader","venueRankPrior","personRankPrior","priorSTFast","priorSTKnown","priorInward","priorInwardKnown","priorAttackWinRate"]
D=len(NAMES)
def fresh():return [0,0.,0,0,0,0]
def update(hist,profiles,v,rows):
    V["update"](hist,v,rows)
    for r in rows:
        b=r["boat"];p=profiles[(r["racerId"],b)]
        st=r.get("actualST");course=r.get("actualCourse")
        if type(st) in (int,float) and math.isfinite(st) and 0<=st<=.5:p[0]+=1;p[1]+=st
        if b>=4 and type(course) is int and 1<=course<=6:p[2]+=1;p[3]+=int(course<b)
        p[4]+=1;p[5]+=int(r["finish"]==1 and r.get("kimarite") in ("まくり","まくり差し"))
def inputs_only(rr):
    return [{k:r[k] for k in ("boat","racerId","score")} for r in rr]
def frame(inp,h,profiles,v):
    check(len(inp)==6 and {x["boat"] for x in inp}==set(range(1,7)) and all(set(x)=={"boat","racerId","score"} and math.isfinite(x["score"]) for x in inp),"pre-race inputs only")
    scores={x["boat"]:x["score"] for x in inp};order=sorted(scores,key=lambda b:(-scores[b],b));mean=sum(scores.values())/6
    rows=[]
    for r in sorted(inp,key=lambda x:x["boat"]):
        b=r["boat"];g=h.get(("national",b),V["blank"]());l=h.get(("venue",v,b),V["blank"]());p=h.get(("person",r["racerId"],b),V["blank"]())
        s=profiles.get((r["racerId"],b),fresh())
        vec=[];offset=[]
        for i in range(3):
            q=(g["rank"][i]+1)/(g["n"]+6)
            vr=clamp(math.log(((l["rank"][i]+60*q)/(l["n"]+60))/q),-.8,.8) if l["n"]>=30 else 0.
            pr=clamp(math.log(((p["rank"][i]+20*q)/(p["n"]+20))/q),-.8,.8) if p["n"]>=5 else 0.
            # Historical ST/entry/method observations only. Missing profiles neutral.
            st=(.17-(s[1]+20*.17)/(s[0]+20))/.03 if s[0]>=5 else 0.
            inward=s[3]/(s[2]+20) if s[2]>=5 else 0.
            attack=s[5]/(s[4]+20) if s[4]>=5 else 0.
            x=[int(b==a) for a in range(2,7)]+[clamp((scores[b]-mean)/10,-5,5),(3.5-order.index(b)-1)/2,clamp((scores[b]-scores[b-1])/10,-5,5) if b>1 else 0.,int(b==order[0]+1),vr,pr,st,int(s[0]>=5),inward,int(s[2]>=5),attack]
            check(len(x)==D and all(math.isfinite(a) for a in x),"features")
            vec.append(x);offset.append((vr,pr))
        rows.append(dict(boat=b,vec=vec,offset=offset))
    return rows
def softmax(logits):
    m=max(logits);z=[math.exp(x-m) for x in logits];s=sum(z)
    return [x/s for x in z]
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def fit(records,pos,indices):
    # Conditional likelihood on actual previous finishers for training ONLY.
    samples=[]
    for r in records:
        a=r["actual"];x=[(j["boat"],[j["vec"][pos][i] for i in indices]) for j in r["frame"] if j["boat"] not in a[:pos]]
        target=next(k for k,(b,_) in enumerate(x) if b==a[pos]);samples.append(([v for _,v in x],target))
    beta=[0.]*len(indices);n=len(samples)
    check(n>0,"training")
    for step in range(180):
        g=[.03*x for x in beta]
        for x,y in samples:
            p=softmax([dot(beta,v) for v in x])
            for k in range(len(beta)):g[k]+=(sum(p[j]*v[k] for j,v in enumerate(x))-x[y][k])/n
        eta=.18/math.sqrt(1+step/80)
        beta=[v-eta*a for v,a in zip(beta,g)]
    check(all(math.isfinite(x) for x in beta),"coefficients")
    return beta
def gate(inp,v):
    keys=C["conditions"](inp,v)
    if v==12:return "person"
    if v==17 or "lead:2to3/gap:lt5" in keys:return "both"
    return "none"
def joint(frame,betas,ids,kind="none",scale=0.):
    logits={}
    for i in range(3):
        for r in frame:
            vr,pr=r["offset"][i]
            extra=(pr+(vr if kind=="both" else 0.))*scale if i==2 and kind!="none" else 0.
            logits[r["boat"],i]=dot(betas[i],[r["vec"][i][j] for j in ids])+extra
    out=[]
    def probs(remaining,pos):return zip(remaining,softmax([logits[b,pos] for b in remaining]))
    allb=list(range(1,7))
    for a,pa in probs(allb,0):
        rem=[b for b in allb if b!=a]
        for b,pb in probs(rem,1):
            for c,pc in probs([x for x in rem if x!=b],2):out.append(((a,b,c),pa*pb*pc))
    check(len(out)==120 and len({o for o,_ in out})==120 and abs(sum(p for _,p in out)-1)<1e-10,"joint normalization")
    return sorted(out,key=lambda x:(-x[1],x[0]))
def replay(races):
    days=collections.defaultdict(list);h={};profiles=collections.defaultdict(fresh);records=[]
    for key,g in sorted(races.items()):days[key[0]].append((key,g))
    for date,groups in sorted(days.items()):
        for (_,v,rno),g in groups:
            rr=g["rows"]
            if g["source"]!="service" or not h or not R["eligible"](rr,date):continue
            inp=inputs_only(rr);actual=tuple(r["boat"] for r in sorted(rr,key=lambda r:r["finish"])[:3])
            old=C["forecasts"](inp,h,v);kind=gate(inp,v)
            records.append(dict(date=date,venue=v,race=rno,actual=actual,frame=frame(inp,h,profiles,v),gate=kind,base=old["national"],old=old["national" if kind=="none" else kind+"_4"]))
        # Never update the profile using today's outcomes before forecasting all races.
        for (_,v,_),g in groups:update(h,profiles,v,g["rows"])
    train=[r for r in records if r["date"]<V["CUT"]];test=[r for r in records if r["date"]>=V["CUT"]]
    check(len(train)==796 and len(test)==771,"pinned cohort")
    basic=list(range(9));hist=list(range(D))
    models={name:(idx,[fit(train,i,idx) for i in range(3)]) for name,idx in (("inverse_basic",basic),("inverse_history",hist))}
    modes=[("inverse_basic","inverse_basic",0.),("inverse_history","inverse_history",0.),("inverse_basic_gate_half","inverse_basic",.5),("inverse_basic_gate_full","inverse_basic",1.),("inverse_history_gate_half","inverse_history",.5),("inverse_history_gate_full","inverse_history",1.)]
    results={};conditions={};paired=[]
    for part,rs in (("train",train),("test",test)):
        totals=collections.defaultdict(C["empty"]);groups=collections.defaultdict(C["empty"]);loss=collections.Counter();top20=collections.Counter()
        for r in rs:
            a=r["actual"];b=C["metrics"](r["base"],a);old=C["metrics"](r["old"],a)
            C["tally"](totals["old_rank3_gate"],b,old)
            predictions={}
            for name,m,scale in modes:
                ids,bs=models[m];q=joint(r["frame"],bs,ids,r["gate"],scale)
                p=[o for o,_ in q[:10]];z=C["metrics"](p,a);predictions[name]=z
                C["tally"](totals[name],b,z)
                C["tally"](groups[(r["gate"],name)],b,z)
                prob=next(prob for o,prob in q if o==a);loss[name]-=math.log(prob);top20[name]+=int(a in [o for o,_ in q[:20]])
            if part=="test":
                for name,baseName in (("inverse_basic_gate_full","inverse_basic"),("inverse_history_gate_full","inverse_history"),("inverse_history","inverse_basic")):
                    z=predictions[name][0];y=predictions[baseName][0]
                    if z!=y:paired.append(dict(date=r["date"],venue=r["venue"],race=r["race"],mode=name,vs=baseName,gain=bool(z),gate=r["gate"]))
        for t in list(totals.values())+list(groups.values()):
            check(all(b-a==g-l for a,b,g,l in zip(t["base"],t["candidate"],t["gain"],t["loss"])),"paired")
        results[part]=dict(n=len(rs),metrics=totals,logLoss={k:v/len(rs) for k,v in loss.items()},top20=dict(top20))
        conditions[part]=[dict(gate=k,mode=m,**t) for (k,m),t in sorted(groups.items())]
    check(results["test"]["metrics"]["old_rank3_gate"]["candidate"][0]==347,"prior gate parity")
    return dict(scope="offline_exploratory_inverse_integration",features=NAMES,coefficients={m:dict(indices=ids,rankCoefficients=bs) for m,(ids,bs) in models.items()},results=results,conditions=conditions,paired=paired,promotionAllowed=False,limits="Reused historical split, not fresh holdout. Earlier dates only, but result-linked IDs and publication timestamps unverified. Morning reconstructed score only; no current before-race ST/course/weather/motor/exhibition, no stored G2/G2-kai or ROI comparison. Gate offsets are fixed exploratory hypotheses, not calibrated.")
def self_test():
    inp=[dict(boat=i,racerId=str(4000+i),score=60-i) for i in range(1,7)]
    f=frame(inp,{}, {},1);q=joint(f,[[0.]*9 for _ in range(3)],list(range(9)))
    check(all(abs(p-1/120)<1e-12 for _,p in q),"uniform")
    try:frame([dict(x,finish=x["boat"]) for x in inp],{}, {},1)
    except ValueError:pass
    else:raise AssertionError("postrace data accepted")
    print("AXIS_INVERSE_INTEGRATION_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths")
        races,_=C["L"]["load"](a.root);out=replay(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_INVERSE_INTEGRATION_RESULT",json.dumps({k:v for k,v in out.items() if k not in ("paired","conditions")},ensure_ascii=False))
        for part,rows in out["conditions"].items():
            for r in rows:print("AXIS_INVERSE_INTEGRATION_GATE",json.dumps(dict(period=part,**r),ensure_ascii=False))
