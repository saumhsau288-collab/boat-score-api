"""Prediction-first plus restored historical score-based high-payout selection.
Research only; use verified stored morningScore, never substitute official ability.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("p",Path(__file__).with_name("axis6-prediction-first-race-selection.py"))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
MODE="4000_marginal"; LIMITS=(10,15,20)
def features(rows):
    scores=[r["morningScore"] for r in sorted(rows,key=lambda r:r["boat"])]
    order=sorted(range(6),key=lambda i:(-scores[i],i));total=sum(scores)
    d34=100*abs(scores[2]-scores[3])/total;d23=100*abs(scores[1]-scores[2])/total
    d56=100*abs(scores[4]-scores[5])/total
    return dict(hole=6<=d34<8,rough=8<=d23<10,outerRough=8<=d23<10 and any(i>=4 for i in order[:2]),
                lowHole=6<=d34<7,lowRough=8<=d23<9,outerTop=any(i>=4 for i in order[:2]),
                oneBelow3=order.index(0)>=3,wide56=8<=d56<10,tightTop3=scores[order[0]]-scores[order[2]]<5,
                venue=rows[0]["raceId"].split(":")[1],
                d34Band=1 if 6<=d34<7 else 2 if 7<=d34<8 else 0,
                d23Band=1 if 8<=d23<9 else 2 if 9<=d23<10 else 0)
FEATURES=("d34Band","d23Band","outerTop","oneBelow3","wide56","tightTop3","outerRough")
class PayoutFit:
    def __init__(self,rows):
        self.tables={k:defaultdict(Counter) for k in FEATURES+("venue",)}
        self.total=Counter()
        for r in rows:
            y=int(r["pay"]>=4000);self.total[y]+=1
            for k,t in self.tables.items():t[r["old"][k]][y]+=1
    def score(self,f,venue=False):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        terms=[]
        for k in FEATURES+(("venue",) if venue else ()):
            c=self.tables[k][f[k]];rate=(c[1]+50*prior)/(sum(c.values())+50)
            terms.append(math.log(rate))
        return math.exp(sum(terms)/len(terms))
def metric(rs):
    if not rs:return dict(n=0,hit=0,high4000Hit=0,high8000Hit=0,returnIndex=None,returnIndexExLargest=None)
    a=p.metric(rs);ret=[r["pay"] for r in rs if r["hit"]]
    return dict(a,returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*len(rs)))
def main():
    history,_=p.base.load(sys.argv[1]);fresh,_=p.base.load(sys.argv[2])
    raw=json.loads(Path(sys.argv[3]).read_text());groups=defaultdict(list)
    for r in raw:groups[r["raceId"]].append(r)
    old={rid:features(rs) for rid,rs in groups.items() if len(rs)==6 and all("morningScore" in r for r in rs)}
    train=[r for r in history if r[0]<"20261216"]
    first=p.generate([r for r in history if r[0]<"20261211"],[r for r in history if "20261211"<=r[0]<"20261216"])
    test=p.generate(train,[r for r in history if r[0]>="20261216"]+fresh)
    prior_cal=[r for r in first if r["mode"]==MODE]
    # Old payout tendency can train on all earlier races with valid saved score.
    old_cal=[dict(pay=r[4],old=old[r[1]]) for r in train if r[1] in old]
    days=defaultdict(list)
    for r in test:
        if r["mode"]==MODE:days[r["date"]].append(r)
    selected=defaultdict(list);all_daily={}
    for date,rs in sorted(days.items()):
        assert max(r["date"] for r in prior_cal)<date
        fit=p.Fit(prior_cal,"any");payfit=PayoutFit(old_cal)
        for r in rs:
            r["fit"]=fit.score(r)
            if r["id"] in old:
                r["old"]=old[r["id"]];r["oldp"]=payfit.score(r["old"]);r["oldpv"]=payfit.score(r["old"],True)
        covered=[r for r in rs if "old" in r]
        modes={
           "fit_all":(rs,lambda r:r["fit"]),
           "fit_matched":(covered,lambda r:r["fit"]),
           "old_gate":([r for r in covered if r["old"]["hole"] or r["old"]["rough"]],lambda r:r["fit"]),
           "old_outer_gate":([r for r in covered if r["old"]["outerRough"]],lambda r:r["fit"]),
           "old_payout_only":(covered,lambda r:r["oldp"]),
           "fit_x_oldp":(covered,lambda r:r["fit"]*r["oldp"]),
           "fit_x_oldp_venue":(covered,lambda r:r["fit"]*r["oldpv"]),
           "fit_bonus_old":(covered,lambda r:r["fit"]*(1.25 if r["old"]["hole"] or r["old"]["rough"] else 1))}
        all_daily[date]=dict(n=len(rs),scoreCovered=len(covered),oldGate=len(modes["old_gate"][0]),outerGate=len(modes["old_outer_gate"][0]),selected={})
        for name,(pop,fn) in modes.items():
            if name!="fit_all" and not pop:continue
            rank=sorted(pop,key=lambda r:(-fn(r),r["id"]))
            all_daily[date]["selected"][name]={}
            for k in LIMITS:
                picks=rank[:k];selected[(name,k)].extend(picks)
                all_daily[date]["selected"][name][k]=metric(picks)
        prior_cal.extend(rs)
        old_cal.extend(dict(pay=r["pay"],old=r["old"]) for r in covered)
    result={}
    for (m,k),rs in selected.items():
        result.setdefault(m,{})[k]=dict(exploratory=metric([r for r in rs if r["date"]<"20261226"]),fresh=metric([r for r in rs if r["date"]=="20261226"]))
    report=dict(scope="Saved morning app scores restored, historical score conditions reproduced as features only. Original full main exclusion, daily time ordering, and historic saved orders not reconstructed. Prior-only calibration updates. Same explored December 16–25 plus Dec26 already seen in preceding research; not independent. Fixed forecast model, ten distinct orders. No late actual payouts/results in selection. No deployment.",scoreRows=len(old),daily=all_daily,results=result)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
    print("OLD_SELECTION_FUSION",json.dumps({"scoreRows":len(old),"results":result}))
if __name__=="__main__":main()
