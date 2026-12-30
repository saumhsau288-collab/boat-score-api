#!/usr/bin/env python3
"""Research-only, dated historical profiles and same-cohort ablation."""
import argparse, collections, datetime as dt, json, math, pathlib, runpy
import numpy as np
from scipy.optimize import minimize
from scipy.special import logsumexp
P=pathlib.Path
base=runpy.run_path(str(P(__file__).with_name("axis6-low-payout-inverse.py")))
hist=runpy.run_path(str(P(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
ORDERS=base["ORDERS"]; FIELDS=base["FIELDS"]; KEY=base["KEY"]
POINTS=(6,8,10,12,15,18)
BANDS=(2000,4000,6000,8000,9999,float("inf"))
def band(p):return next(i for i,b in enumerate(BANDS) if p<=b)
def ts(t):
    try:return dt.datetime.fromisoformat(t.replace("Z","+00:00"))
    except (ValueError,AttributeError,TypeError):return None
class Stats:
    # n, top1, top2 exact, top3 exact, ST n/sum, known winning method, attack wins, escape wins
    def __init__(self): self.a=np.zeros(9)
    def add(self,r):
        a=self.a;a[0]+=1
        f=r["finish"]
        if f<=3:a[f]+=1
        st=r.get("actualST")
        if type(st) in (int,float) and math.isfinite(st) and 0<=st<=.5:a[4]+=1;a[5]+=st
        m=r.get("kimarite")
        if f==1 and m in ("逃げ","差し","まくり","まくり差し","抜き","恵まれ"):
            a[6]+=1;a[7]+=m in ("差し","まくり","まくり差し");a[8]+=m=="逃げ"
    def rates(self):return self.a[1:4]/max(1,self.a[0])
def shr(s,p,k=20):
    return (s.a[1:4]+k*p)/(s.a[0]+k)
def st(s,p,k=10):return (s.a[5]+k*p)/(s.a[4]+k)
def methods(s,p,j,k=20):
    # unknown winning methods do not count as known non-attack wins.
    denom=s.a[0]-(s.a[1]-s.a[6])
    return (s.a[j]+k*p)/(denom+k)
def get_mprior(s,j):
    return s.a[j]/max(1,s.a[0]-(s.a[1]-s.a[6]))
def z(m):
    return np.clip((m-m.mean(axis=0))/np.where(m.std(axis=0)>1e-9,m.std(axis=0),1),-3,3)
def evaluate(scores,y,rows):
    order=np.argsort(-scores,axis=1,kind="stable");payout=np.array([r["payout"] for r in rows])
    def stats(ix,n):
        h=((order[:,:n]==y[:,None]).any(axis=1))&ix; N=int(ix.sum())
        return dict(n=N,hits=int(h.sum()),hitPct=round(100*float(h.sum())/N,2) if N else None,returnPct=round(float(payout[h].sum())/(n*N),2) if N else None)
    return {str(n):stats(np.ones(len(rows),dtype=bool),n) for n in POINTS}|{"bands":{str(i):{str(n):stats(np.array([band(p)==i for p in payout]),n) for n in POINTS} for i in range(6)},"daily":{d:{str(n):stats(np.array([r["date"]==d for r in rows]),n) for n in POINTS} for d in sorted({r["date"] for r in rows})}}
def fit_gate(x,y):
    x=np.column_stack([np.ones(len(x)),x]); Y=np.eye(3)[y]
    def obj(v):
        w=v.reshape(x.shape[1],3);l=x@w;lp=l-logsumexp(l,axis=1)[:,None];p=np.exp(lp)
        return -(Y*lp).sum()/len(y)+.05*(v@v)/2, ((x.T@(p-Y))/len(y)).ravel()+.05*v
    fit=minimize(obj,np.zeros(x.shape[1]*3),jac=True,method="L-BFGS-B",options={"maxiter":200})
    assert fit.success,fit.message
    return fit.x.reshape(x.shape[1],3)
def main():
    ap=argparse.ArgumentParser();ap.add_argument("--evidence",type=P,required=True);ap.add_argument("--history",type=P,required=True);ap.add_argument("--out",type=P,required=True);a=ap.parse_args()
    races,sources=hist["load"](a.history);assert len(races)==12257
    evidence=json.loads(a.evidence.read_text())["data"];assert len(evidence)==1652 and len({KEY(r) for r in evidence})==len(evidence) and all(base["valid"](r) for r in evidence)
    src=collections.defaultdict(list)
    for k,g in sorted(races.items()):src[k[0]].append((k,g))
    byday=collections.defaultdict(list)
    for r in evidence:byday[r["date"]].append(r)
    allstats=Stats(); cs=collections.defaultdict(Stats); rs=collections.defaultdict(Stats); rc=collections.defaultdict(Stats); rv=collections.defaultdict(Stats);vs=collections.defaultdict(Stats)
    audit=collections.Counter(); selected=[]; features=[]; gates=[]; priorDates=[]; profile_n=[]; course_n=[]; venue_n=[]; method_known=[]
    # One batch per day: all targets processed before adding any of that day's outcomes.
    for day in sorted(set(src)|set(byday)):
        for r in byday[day]:
            if not base["complete"](r):audit["incomplete_base"]+=1;continue
            h=races.get(KEY(r))
            if not h or h["source"]!="service":audit["missing_roster"]+=1;continue
            roster=sorted(h["rows"],key=lambda x:x["boat"])
            if [x["boat"] for x in sorted(roster,key=lambda x:x["finish"])][:3]!=r["actual"]:audit["result_conflict"]+=1;continue
            mc=ts(r.get("morningCapturedAt"));dl=ts(r.get("deadlineAt"))
            if not(mc and dl and mc<dl and all(ts(x.get("capturedAt"))==mc and ts(x.get("deadlineAt"))==dl for x in roster)):
                audit["snapshot_mismatch"]+=1;continue
            assert priorDates and priorDates[-1]<day
            boats=sorted(r["rows"],key=lambda x:x["boat"])
            raw=np.array([[b[f] for f in FIELDS] for b in boats],float);raw[:,-1]*=-1
            zraw=z(raw)
            A=[]; M=[]; V=[]; overall=[]; sts=[]
            for i,rr in enumerate(roster,1):
                rid=rr["racerId"];p=rs[rid];c=rc[(rid,i)];g=cs[i];v=rv[(rid,r["venue"])];vg=vs[r["venue"]]
                # Predict morning course using BOAT, not realized course.
                pop=allstats.rates(); cpop=g.rates(); op=shr(p,pop); cp=shr(c,cpop)
                avst=allstats.a[5]/max(1,allstats.a[4]);ps=st(p,avst);cst=st(c,g.a[5]/max(1,g.a[4]))
                A.append([*(4*(op-pop)),*(4*(cp-cpop)),(avst-ps)*25,(avst-cst)*25])
                overall.append(op[0]);sts.append(ps)
                M.append([4*(methods(c,get_mprior(g,7),7)-get_mprior(g,7)),4*(methods(p,get_mprior(allstats,7),7)-get_mprior(allstats,7)),4*(methods(c,get_mprior(g,8),8)-get_mprior(g,8))])
                vp=vg.rates(); V.append(list(4*(shr(v,vp)-vp)))
                profile_n.append(int(p.a[0]));course_n.append(int(c.a[0]));venue_n.append(int(v.a[0]));method_known.append(int(c.a[6]))
            neigh=[]
            for i in range(6):
                neigh.append([*( (sts[j]-sts[i])*25 if 0<=j<6 else 0 for j in (i-1,i+1)),*((overall[i]-overall[j])*4 if 0<=j<6 else 0 for j in (i-1,i+1))])
            b=np.column_stack([np.eye(6),zraw]);A=np.array(A);M=np.array(M);N=np.array(neigh);V=np.array(V)
            features.append([b,np.column_stack([b,A]),np.column_stack([b,A,M]),np.column_stack([b,A,M,N]),np.column_stack([b,A,M,N,V])])
            # Race-level features available before deadline; gate only uses these, never payout.
            gates.append(np.r_[zraw[0],zraw[0]-zraw[1:].max(axis=0),np.array(A)[0],np.array(M)[0]])
            selected.append(r);audit["joined"]+=1
        for (date,venue,race),g in src[day]:
            for rr in g["rows"]:
                c=rr["actualCourse"];rid=rr["racerId"]
                for s in [allstats,cs[c],rs[rid],rc[(rid,c)],rv[(rid,venue)],vs[venue]]:s.add(rr)
        if src[day]:priorDates.append(day)
    assert selected and audit["joined"]==len(selected)
    tr=np.array([r["date"]<="20261210" for r in selected]);te=~tr
    assert tr.sum()>=100 and te.sum()>=30
    trainrows=[r for r,t in zip(selected,tr) if t];testrows=[r for r,t in zip(selected,te) if t]
    y=np.array([np.flatnonzero((ORDERS==np.array(r["actual"])-1).all(axis=1))[0] for r in selected])
    ytr=y[tr];yte=y[te];modes=["base","individual_course_st","plus_attack_win_proxy","plus_neighbors","plus_venue"]
    payout=np.array([r["payout"] for r in trainrows]);grp=np.where(payout<=2000,0,np.where(payout<=4000,1,2));assert all((grp==k).sum()>=30 for k in range(3))
    gate=np.array(gates);avg=gate[tr].mean(axis=0);sd=gate[tr].std(axis=0); gate=(gate-avg)/np.where(sd>1e-9,sd,1);gate=np.clip(gate,-3,3)
    gw=fit_gate(gate[tr],grp);glog=np.column_stack([np.ones(te.sum()),gate[te]])@gw;glog-=logsumexp(glog,axis=1)[:,None]
    testgrp=np.array([0 if r["payout"]<=2000 else 1 if r["payout"]<=4000 else 2 for r in testrows]);gacc=float(np.mean(glog.argmax(axis=1)==testgrp))
    out=dict(schema="axis6_chronological_profile_band_v1",promotionAllowed=False,sourceRun=49812230813,archive=hist["ARCHIVE"],sourceRaces=len(races),join=dict(audit),train=len(trainrows),test=len(testrows),testDates=sorted({r["date"] for r in testrows}),trainGroups=np.bincount(grp,minlength=3).tolist(),testGroups=np.bincount(testgrp,minlength=3).tolist(),gateAccuracy=round(100*gacc,2),coverage={k:{"n":len(v),"atLeast10":sum(n>=10 for n in v),"positive":sum(n>0 for n in v),"median":float(np.median(v))} for k,v in [("individual",profile_n),("course",course_n),("venue",venue_n),("knownCourseWinningMethods",method_known)]},models={},notes=["Morning only; course=boat assumption. Actual course/ST/finish/kimarite from earlier dates only.","Racer roster and pre-deadline timestamp matched to archived snapshot; outcome used only for join reconciliation and labels.","Historical archive retrospectively backfilled; date-cut reconstruction, not proof that exact dataset had been archived before each target.","Attack proxy = attack WIN per known eligible start; true attack attempt/defense unavailable.","Three payout groups (<=2000, 2001-4000, >4000) to avoid tiny bands; gate input never uses realized payout.","Same complete-case cohort, not independent untouched holdout; no production promotion. Prior normal-finish sources have incomplete refund evidence."])
    for i,name in enumerate(modes):
        X=np.array([f[i][ORDERS].reshape(len(ORDERS),-1) for f in features]);Xtr=X[tr];Xte=X[te]
        w=base["train"](Xtr,ytr);scores=Xte@w
        out["models"][name]={"all":evaluate(scores,yte,testrows)}
        # Separate fixed band experts plus mixture with pre-race gate.
        elog=[]
        for k in range(3):
            mask=grp==k;wt=base["train"](Xtr[mask],ytr[mask]);s=Xte@wt
            out["models"][name]["expert"+str(k)]=evaluate(s,yte,testrows)
            elog.append(s-logsumexp(s,axis=1)[:,None])
        elog=np.stack(elog,axis=1)
        mixed=logsumexp(elog+glog[:,:,None],axis=1)
        out["models"][name]["gated"]=evaluate(mixed,yte,testrows)
        prior=np.log(np.bincount(grp,minlength=3)/len(grp));out["models"][name]["fixed_mix"]=evaluate(logsumexp(elog+prior[None,:,None],axis=1),yte,testrows)
    a.out.write_text(json.dumps(out,ensure_ascii=False,allow_nan=False,separators=(",",":"))+"\n")
    print("AXIS_JOIN",json.dumps({k:v for k,v in out.items() if k!="models"},ensure_ascii=False))
    for name,mods in out["models"].items():
        print("AXIS_MODEL",name,json.dumps({mode:{p:data[str(p)] for p in POINTS} for mode,data in mods.items()},ensure_ascii=False))
    for name,mods in out["models"].items():
        for mode in ("all","gated"):
            print("AXIS_BANDS",name,mode,json.dumps({b:row["10"] for b,row in mods[mode]["bands"].items()},ensure_ascii=False))
    for name,mods in out["models"].items():
        print("AXIS_DAILY",name,json.dumps({mode:{d:v["10"] for d,v in mods[mode]["daily"].items()} for mode in ("all","gated")},ensure_ascii=False))
if __name__=="__main__":main()
