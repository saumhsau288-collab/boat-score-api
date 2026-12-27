"""Research: legacy score groups as soft modifiers of payout conditional on forecast success.
Every forecast is the same fixed marginal ten orders. Calibration uses earlier dates only.
"""
import importlib.util,json,math,sys
from pathlib import Path
from collections import defaultdict
spec=importlib.util.spec_from_file_location("i",Path(__file__).with_name("axis6-independent-high-payout-strategies.py"))
i=importlib.util.module_from_spec(spec);spec.loader.exec_module(i)
p=i.p
CAP=8000
SHRINK=25
def group(rs):
    _,tags=i.old.group(rs)
    return "outer" if "rough_outer" in tags else "rough" if "rough" in tags else "hole" if "hole" in tags else "other"
def main():
    hist,_=p.base.load(sys.argv[1]); fresh,_=p.base.load(sys.argv[2])
    raw=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):raw[r["raceId"]].append(r)
    groups={k:group(v) for k,v in raw.items() if len(v)==6 and all("morningScore" in r for r in v)}
    def generate(train,test):
        return [dict(r,group=groups[r["id"]]) for r in p.generate(train,test) if r["mode"]=="4000_marginal" and r["id"] in groups]
    cal=generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"])
    later=generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh)
    days=defaultdict(list)
    for r in later:days[r["date"]].append(r)
    results=defaultdict(list);daily={};details={}
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for r in cal)
        fit=p.Fit(cal,"any")
        hits=[r for r in cal if r["hit"]]
        prior=sum(min(CAP,r["pay"]) for r in hits)/len(hits)
        highprior=(sum(r["pay"]>=4000 for r in hits)+1)/(len(hits)+2)
        factors={}
        for g in ("outer","rough","hole","other"):
            hs=[r for r in hits if r["group"]==g]
            payout=(sum(min(CAP,r["pay"]) for r in hs)+SHRINK*prior)/(len(hs)+SHRINK)
            hp=(sum(r["pay"]>=4000 for r in hs)+SHRINK*highprior)/(len(hs)+SHRINK)
            factors[g]={"payout":payout/prior,"high":hp/highprior,"pastHits":len(hs)}
        details[date]=factors
        for r in rs:
            f=factors[r["group"]];base=fit.score(r)
            r["scores"]={"base":base,"capped_pay_weak":base*f["payout"]**.25,"capped_pay_half":base*math.sqrt(f["payout"]),
                         "capped_pay_full":base*f["payout"],"high_hit_half":base*math.sqrt(f["high"]),
                         "high_hit_full":base*f["high"]}
        daily[date]={}
        for m in rs[0]["scores"]:
            rank=sorted(rs,key=lambda r:(-r["scores"][m],r["id"]))
            for k in (10,15,20):
                picks=rank[:k]
                results[(m,k)].extend(picks)
                daily[date][f"{m}/{k}"]=i.metric(picks)
        cal.extend(rs)
    report={"scope":"Same explored Dec16–26 retrospective sample. Only verified morning score groups. Fixed ten order model, prior-day calibration; scores not probabilities. Capped payouts (8000 yen) only for calibration, actual payouts for evaluation; modifier learns payout conditional on earlier hit, not all high payouts. No tuning on Dec27 and no deployment. Six prespecified methods, exploratory only.","daily":daily,"factors":details,"results":{}}
    for (m,k),rs in results.items():
        key=f"{m}/{k}"
        a=i.metric(rs)
        a["positiveDays"]=sum(d[key]["returnIndex"]>100 for d in daily.values())
        report["results"][key]={"all":a,"dec16_25":i.metric([r for r in rs if r["date"]<"20261226"]),"dec26":i.metric([r for r in rs if r["date"]=="20261226"])}
        print(key,"n",a["n"],"hit",a["hit"],"high",a["high4000Hit"],"roi",round(a["returnIndex"],1),"exmax",round(a["returnIndexExLargest"],1),"positiveDays",a["positiveDays"])
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
