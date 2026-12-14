#!/usr/bin/env python3
"""Compare descriptive venue/course rates between two historical periods."""
import argparse, collections, json, math, pathlib

def check(ok,msg):
    if not ok:raise ValueError(msg)
METHODS=("逃げ","差し","まくり","まくり差し","抜き","恵まれ")
FIELDS=("wins","top3")+METHODS
def count(t,field):
    return t[field] if field in ("wins","top3") else t["methods"][field]
def interval(k,n):
    # Wilson interval describes finite-sample binomial uncertainty.
    z=1.95996398454;p=k/n;d=1+z*z/n
    center=(p+z*z/(2*n))/d
    half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
    return [max(0,center-half),min(1,center+half)]
def analyze(report):
    check(report["scope"]=="postrace_descriptive_method_frequency_only","scope")
    a,b=report["parts"]["earlier60"],report["parts"]["later16"]
    rows=[];totals={}
    for field in FIELDS:
        st=collections.Counter()
        for key,t in sorted(a["venueCourse"].items()):
            check(key in b["venueCourse"],"missing later group")
            v,c=key.split(":");u=b["venueCourse"][key]
            if min(t["starts"],u["starts"])<20:continue
            k,l=count(t,field),count(u,field);n,m=t["starts"],u["starts"]
            p,q=k/n,l/m
            ga,gb=a["course"][c],b["course"][c]
            # Exclude the focal venue from the comparison denominator.
            gn,gm=ga["starts"]-n,gb["starts"]-m
            gk,gl=count(ga,field)-k,count(gb,field)-l
            check(gn>0 and gm>0 and 0<=gk<=gn and 0<=gl<=gm,"complement")
            dp,dq=p-gk/gn,q-gl/gm
            ia,ib=interval(k,n),interval(l,m)
            ja,jb=interval(gk,gn),interval(gl,gm)
            # Conservative descriptive screen; not multiplicity-adjusted inference.
            dir_a=1 if ia[0]>ja[1] else -1 if ia[1]<ja[0] else 0
            dir_b=1 if ib[0]>jb[1] else -1 if ib[1]<jb[0] else 0
            st["groups"]+=1
            st["sameDirection"]+=int(dp*dq>0)
            st["oppositeDirection"]+=int(dp*dq<0)
            st["screenBothSame"]+=int(dir_a==dir_b and dir_a!=0)
            st["screenBothOpposite"]+=int(dir_a*dir_b<0)
            rows.append(dict(field=field,venue=int(v),course=int(c),earlier=dict(n=n,k=k,rate=p,interval=ia,otherVenueRate=gk/gn,difference=dp),later=dict(n=m,k=l,rate=q,interval=ib,otherVenueRate=gl/gm,difference=dq),screenBothSame=dir_a==dir_b and dir_a!=0,screenBothOpposite=dir_a*dir_b<0))
        totals[field]=dict(st)
    return dict(scope="descriptive_historical_stability_only",summary=totals,rows=rows,promotionAllowed=False,limits="Per-start historical frequency conditional on actual course, not attempted technique success or pre-race predictive probability. Wilson intervals ignore race/date dependence and multiple comparisons; non-overlap is a descriptive screen, not a formal test. No model fitting.")
def self_test():
    check(interval(0,100)[0]==0 and interval(100,100)[1]>.999999,"interval boundary")
    lo,hi=interval(50,100);check(lo<.5<hi,"interval interior")
    print("AXIS_METHOD_VENUE_STABILITY_SELF_TEST passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--input",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.input and a.out,"paths")
        out=analyze(json.loads(a.input.read_text()))
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_METHOD_VENUE_STABILITY",json.dumps(out["summary"],ensure_ascii=False,sort_keys=True))
