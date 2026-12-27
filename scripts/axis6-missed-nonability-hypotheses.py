"""Mine race-shape hypotheses ONLY in previously predicted misses with ability upset.
Retrospective analysis, no causal attribution, no live prediction.
"""
import importlib.util,json,math,sys
from pathlib import Path
from collections import Counter,defaultdict
spec=importlib.util.spec_from_file_location("b",Path(__file__).with_name("axis6-high-payout-model-replay.py"))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
def load_raw(path):
    groups=defaultdict(dict)
    for r in json.loads(Path(path).read_text()):groups[r["raceId"]][r["boat"]-1]=r
    return groups
def ability_orders(model,x):
    # Same ability+boat group model, skip average-ST rank table & ST-conditioned group pattern.
    prior=b.smooth(model.globalc,[.25]*4); ps=[b.smooth(model.tabs[2][b.keys(x,k)[2]],prior) for k in range(6)]
    return sorted(b.ORDERS,key=lambda o:(-sum(math.log(ps[k][j]) for j,k in enumerate(o)),o))[:10]
def band_rank(x,k):return 1+sum(a>x[k][0] for a,s in x)
def finite(v):return isinstance(v,(int,float)) and math.isfinite(v)
def est(v):return finite(v) and 0<=v<=.5
def candidate(x,raw,k):
    a,st=x[k];left=k-1 if k else None;right=k+1 if k<5 else None
    near=[j for j in (left,right) if j is not None]
    raw=raw or {};r=raw.get(k,{})
    e=r.get("exhibitionST");tilt=r.get("tilt");en=[raw.get(j,{}).get("exhibitionST") for j in near]
    innerE=raw.get(left,{}).get("exhibitionST");outerE=raw.get(right,{}).get("exhibitionST")
    return {
      "outer_boat":k>=3,
      "avg_faster_inner_002":None if left is None else x[left][1]-st>=.01999999,
      "avg_faster_outer_002":None if right is None else x[right][1]-st>=.01999999,
      "avg_faster_any_adj_002":any(x[j][1]-st>=.01999999 for j in near),
      "avg_fastest_or_tied":st<=min(t for a,t in x),
      "avg_faster_both_002":None if len(near)<2 else all(x[j][1]-st>=.01999999 for j in near),
      "ex_faster_inner_003":None if not est(e) or not est(innerE) else innerE-e>=.02999999,
      "ex_faster_outer_003":None if not est(e) or not est(outerE) else outerE-e>=.02999999,
      "ex_faster_any_adj_003":None if not est(e) or not all(est(v) for v in en) else any(v-e>=.02999999 for v in en),
      "ex_improves_avg_005":None if not est(e) else st-e>=.04999999,
      "ex_fastest_or_tied":None if not all(est(raw.get(j,{}).get("exhibitionST")) for j in range(6)) else e<=min(raw[j]["exhibitionST"] for j in range(6)),
      "tilt_positive":None if not finite(tilt) else tilt>=.5,
      "tilt_outer_positive":None if not finite(tilt) else k>=3 and tilt>=.5,
      "tilt_greater_inner":None if left is None or not finite(tilt) or not finite(raw.get(left,{}).get("tilt")) else tilt>raw[left]["tilt"],
      "tilt_positive_ex_adv":None if not finite(tilt) or not est(e) or not est(innerE) else tilt>=.5 and innerE-e>=.02999999,
    }
def mine(train,test,raw):
    m=b.Model(train);rows=[];counts=Counter();outcomes=Counter()
    for d,rid,x,y,pay in test:
        counts["all"]+=1
        if y in ability_orders(m,x):continue
        counts["ability_miss"]+=1
        if y in m.predict(x,"group"):continue
        counts["both_miss"]+=1
        maxa=max(a for a,st in x);top={k for k in range(6) if x[k][0]==maxa}
        lower=band_rank(x,y[0])>=4
        absent=not bool(top&set(y))
        if not(lower or absent):continue
        counts["strict_upset"]+=1;counts["lower_rank_winner"]+=lower;counts["top_absent"]+=absent
        R=raw.get(rid,{})
        # Actual course & finish method are post-race descriptors, never prediction features.
        w=y[0];rec=R.get(w,{})
        if isinstance(rec.get("method"),str):
            outcomes["method_"+rec["method"]]+=1;outcomes["method_known"]+=1
        if isinstance(rec.get("course"),int):
            outcomes["actual_course_known"]+=1;outcomes["actual_course_changed"]+=rec["course"]!=w+1
            outcomes["actual_course_inward"]+=rec["course"]<w+1
        outcomes["outer_winner"]+=w>=3;outcomes["outer_two_podium"]+=sum(k>=3 for k in y)>=2
        outcomes["winner_adjacent_podium"]+=any(abs(w-k)==1 for k in y[1:])
        outcomes["high6000"]+=pay>=6000
        # Compare candidates within the strict cohort, only non-max ability; no winning labels in candidate features.
        for k in range(6):
            if k in top:continue
            rows.append(dict(date=d,rid=rid,boat=k,win=k==w,podium=k in y,lower=band_rank(x,k)>=4,feat=candidate(x,R,k)))
    return counts,outcomes,rows
def stat(rows,key,target):
    valid=[r for r in rows if r["feat"][key] is not None]
    yes=[r for r in valid if r["feat"][key]]
    no=[r for r in valid if not r["feat"][key]]
    def calc(rs):
        n=len(rs);hits=sum(r[target] for r in rs)
        return dict(n=n,hits=hits,rate=100*hits/n if n else None)
    a,c=calc(yes),calc(no);return dict(yes=a,no=c,delta=a["rate"]-c["rate"] if a["n"] and c["n"] else None)
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=load_raw(sys.argv[1]);raw.update(load_raw(sys.argv[2]))
    dcount,dout,dr=mine([r for r in hist if r[0]<"20261206"],[r for r in hist if "20261206"<=r[0]<"20261216"],raw)
    tcount,tout,tr=mine([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh,raw)
    results={}
    for target in ("win","podium"):
        for key in dr[0]["feat"]:
            a=stat(dr,key,target);z=stat(tr,key,target)
            results[target+"/"+key]=dict(discovery=a,confirmation=z)
            if a["yes"]["n"]>=25 and a["no"]["n"]>=25 and a["delta"] is not None and a["delta"]>0:
                print(target,key,"disc",a["yes"]["n"],round(a["yes"]["rate"],1),round(a["no"]["rate"],1),"test",z["yes"]["n"],round(z["yes"]["rate"] or 0,1),round(z["no"]["rate"] or 0,1),"lift",round(z["delta"] or 0,1))
    report=dict(scope="Strict retrospective miss cohort: ability+boat model without average ST misses, ability+boat+averageST group baseline also misses, and winning boat strict ability rank >=4 OR no tied highest ability boat in top3. Discovery Dec6–15 using Dec1–5 model; temporal confirmation Dec16–26 using Dec1–15 model; previously explored dates. Candidate analysis only non-max-ability boats in strict misses. Conditions evaluated on available fields; missing excluded per comparison; exhibition ST/tilt capture timestamps not verified for pre-deadline use; actual course and win method post-race descriptors. Outcome-defined cohort unavailable ex ante; no causation or prospective selection claims. No app deployment.",discoveryCounts=dict(dcount),confirmationCounts=dict(tcount),discoveryOutcomes=dict(dout),confirmationOutcomes=dict(tout),results=results)
    print("COUNTS",json.dumps({k:v for k,v in report.items() if k.endswith(("Counts","Outcomes"))},ensure_ascii=False))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
