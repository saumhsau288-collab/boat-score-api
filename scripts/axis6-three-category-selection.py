"""Prior-day calibration, independent legacy and modern forecast families, then category selection.
Research shadow: only remaining races from stored morning snapshot. No current outcomes.
"""
import importlib.util,json,sys,datetime,math
from collections import defaultdict,Counter
from pathlib import Path
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-split-order-neighbor-pair.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
p=s.p;i=s.i;base=s.base;joint=s.joint
CATS=("main","hole","rough")
MODE_CAT={"all_group":"main","split_both":"main","hole_band":"hole","old_hole":"hole","high_marginal":"rough","high6000_pattern":"rough","old_rough":"rough"}
def target(cat,pay):
    return True if cat=="main" else 2000<=pay<6000 if cat=="hole" else pay>=6000
class Fit(p.Fit):
    def __init__(self,rows,cat):
        self.tabs=[defaultdict(Counter) for _ in range(7)];self.total=Counter()
        for row in rows:
            for j,o in enumerate(row["top"]):
                hit=int(row["y"]==o and target(cat,row["pay"]))
                self.total[hit]+=1
                for t,k in zip(self.tabs,p.feature_keys(row,j,o)):t[k][hit]+=1
class Model:
    def __init__(self,train):
        self.split=s.Split(train);self.prior=base.Model([r[:5] for r in train]);self.hole=joint.Joint([r[:5] for r in train if 2000<=r[4]<6000],self.prior)
        self.rough=joint.Joint([r[:5] for r in train if r[4]>=6000],self.prior)
    def predict(self,x,raw):
        split=self.split.predict(x)
        tops={"all_group":tuple(self.prior.predict(x,"group")),"split_both":split["split_both"],"hole_band":self.hole.predict(x)["marginal"],
              "high_marginal":split["baseline"],"high6000_pattern":self.rough.predict(x)["sequential_pattern"]}
        rank,tags=i.old.group(raw)
        if "hole" in tags:tops["old_hole"]=i.old.old_focus(rank,False)
        if "rough" in tags:tops["old_rough"]=i.old.old_focus(rank,True)
        av=[a for a,st in x];st=[st for a,st in x]
        context=(base.context(x),max(av)-min(av)<10,abs(st[2]-st[3])<.01999999)
        return {m:dict(x=x,top=top,context=context,agreement={o:sum(o in t for t in tops.values()) for o in top}) for m,top in tops.items()}
def gen(model,rows,raw):
    out=[]
    for d,rid,x,y,pay,fin in rows:
        if rid not in raw:continue
        for m,r in model.predict(x,raw[rid]).items():out.append(dict(r,mode=m,date=d,id=rid,y=y,pay=pay,hit=y in r["top"]))
    return out
def metric(rs,cat):
    if not rs:return dict(n=0)
    return dict(i.metric(rs),targetHits=sum(r["hit"] and target(cat,r["pay"]) for r in rs),targetEvents=sum(target(cat,r["pay"]) for r in rs))
def main():
    hist=s.load(sys.argv[1]);fresh=s.load(sys.argv[2]);raw=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):raw[r["raceId"]].append(r)
    train=[r for r in hist if r[0]<"20261216"];model=Model(train)
    early=gen(Model([r for r in hist if r[0]<"20261211"]),[r for r in hist if "20261211"<=r[0]<"20261216"],raw)
    late=gen(model,[r for r in hist if r[0]>="20261216"]+fresh,raw)
    cal=defaultdict(list);days=defaultdict(list);stats=defaultdict(list)
    for r in early:cal[r["mode"]].append(r)
    for r in late:days[r["date"]].append(r)
    for d,rows in sorted(days.items()):
        assert all(r["date"]<d for rs in cal.values() for r in rs)
        for m,cat in MODE_CAT.items():
            fit=Fit(cal[m],cat)
            rank=sorted([r for r in rows if r["mode"]==m],key=lambda r:(-fit.score(r),r["id"]))
            for k in (10,15,20):stats[m,k].extend(rank[:k])
        for r in rows:cal[r["mode"]].append(r)
    results={}
    for (m,k),rs in stats.items():
        results[f"{m}/{k}"]={w:metric([r for r in rs if pred(r)],MODE_CAT[m]) for w,pred in (("all",lambda r:True),("dec26",lambda r:r["date"]=="20261226"))}
        a=results[f"{m}/{k}"]["all"];print(m,k,a["n"],a.get("hit"),a.get("targetHits"),round(a.get("returnIndex",0),1))
    # Fixed representatives: unconditional main, mid-band hole, high marginal rough.
    # Compare legacy on historical data separately rather than automatically replacing modern.
    chosen={"main":"all_group","hole":"hole_band","rough":"high_marginal"}
    # Today's result data is not read; the input is earlier saved morning snapshot alone.
    inp=json.loads(Path(sys.argv[4]).read_text());date=inp["date"]
    assert all(r[0]<date for r in hist+fresh)
    rank=defaultdict(list)
    for r in inp["races"]:
        x=tuple((float(b["ability"]),float(b["averageST"])) for b in r["players"])
        preds=model.predict(x,r["players"])
        for cat,m in chosen.items():
            row=preds[m];fit=Fit(cal[m],cat)
            rank[cat].append(dict(raceId=r["id"],deadlineAt=r["deadlineAt"],score=fit.score(row),orders=[[b+1 for b in o] for o in row["top"]]))
    now=datetime.datetime.now(datetime.timezone.utc)
    for cat in CATS:
        rank[cat]=sorted([r for r in rank[cat] if datetime.datetime.fromisoformat(r["deadlineAt"].replace("Z","+00:00"))>now+datetime.timedelta(minutes=3)],key=lambda r:(-r["score"],r["raceId"]))
    # Independent first; separate no-overlap version with main then hole then rough priority, ten each.
    independent={cat:{str(k):rank[cat][:k] for k in (10,15,20)} for cat in CATS}
    used=set();disjoint={}
    for cat in CATS:
        disjoint[cat]=[r for r in rank[cat] if r["raceId"] not in used][:10]
        used.update(r["raceId"] for r in disjoint[cat])
    report=dict(scope="Retrospective reused Dec16–26; verified general matched historical data. Fixed models through Dec15, calibration prior days. Old conditions from saved morning score reproduced only as features/eligibility; not original full production research. 10 distinct orders per race. Live selection is partial-day research-only from frozen morning input, cutoff +3m, no current results. No app change; not a betting recommendation.",historical=results,live=dict(date=date,inputAsOf=inp["asOf"],forecastAt=now.isoformat(),eligible={c:len(rank[c]) for c in CATS},chosen=chosen,independent=independent,disjoint=disjoint))
    Path(sys.argv[5]).write_text(json.dumps(report,indent=2))
    print("LIVE",json.dumps({"forecastAt":now.isoformat(),"eligible":report["live"]["eligible"],"disjoint":{c:[r["raceId"] for r in rs] for c,rs in disjoint.items()}}))
if __name__=="__main__":main()
