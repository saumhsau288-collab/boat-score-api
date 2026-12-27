"""Research-only method registry and integration. No CLI, I/O, live forecast, or deployment.
Existing models are reused; historical labels enter fit only. Consumers choose explicit
profiles, never combine several order corrections on the same race.
"""
import importlib.util
import math
import datetime
from collections import defaultdict
from pathlib import Path

def module(name,filename):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(filename))
    obj=importlib.util.module_from_spec(spec);spec.loader.exec_module(obj);return obj

r=module("recovery","axis6-integrated-slot-recovery.py")
mt=module("missed","axis6-missed-template-selection.py")
legacy=module("legacy","axis6-legacy-conditional-payout-bonus.py")
h,t,b,p=r.h,r.t,r.b,legacy.p
CATS=r.CATS
# Baseline and separate explicit experiments; not a production recommendation.
PROFILES=("baseline","slot_recovery","scenario_intersection","legacy_high_hit","legacy_focus","split_compare")
SLOT_LIMIT={"main":0,"hole":3,"rough":1}
def valid(orders):
    orders=tuple(tuple(o) for o in orders)
    if len(orders)!=10 or len(set(orders))!=10 or any(len(o)!=3 or len(set(o))!=3 or any(k not in range(6) for k in o) for o in orders):
        raise ValueError("required: ten unique valid orders")
    return orders

def row_context(x):
    a=[v for v,s in x];st=[s for v,s in x]
    return (b.context(x),max(a)-min(a)<10,abs(st[2]-st[3])<.01999999)

def old_group(players):
    if not players or len(players)!=6 or {v.get("boat") for v in players}!=set(range(1,7)):
        return None
    try:
        scores=[float(v["morningScore"]) for v in players]
        if not all(math.isfinite(x) and x>=0 for x in scores) or sum(scores)<=0:return None
        return legacy.group([dict(v,morningScore=float(v["morningScore"])) for v in players])
    except (KeyError,TypeError,ValueError):return None

class HighFamily:
    """Exact prior prediction-first four-way agreement definition; no label at prediction."""
    def __init__(self,train):
        prior=p.base.Model(train)
        self.a=p.joint.Joint([r for r in train if r[4]>=4000],prior)
        self.b=p.joint.Joint([r for r in train if r[4]>=6000],prior)
    def variants(self,x):
        a=self.a.predict(x);q=self.b.predict(x);st=[s for v,s in x]
        close=abs(min(st[:3])-min(st[3:]))<=.02000001
        return {"4000_marginal":a["marginal"],"4000_sequential":a["sequential"],
               "6000_sequential_pattern":q["sequential_pattern"],
               "adaptive_st":a["sequential"] if close else p.fusion.quota(a["marginal"],q["sequential_pattern"],5)}
    def predict(self,x):
        modes=self.variants(x)
        top=valid(modes["4000_marginal"])
        return dict(x=x,top=top,context=row_context(x),agreement={o:sum(o in v for v in modes.values()) for o in top})

class UnifiedMethod:
    def __init__(self,hist,raw_outcomes,score_rows,as_of,cut="20261216"):
        # Fixed historical order models. Prior-date calibration only.
        if cut!="20261216" or as_of<cut or any(v[0]>=as_of for v in hist):
            raise ValueError("history must precede as_of; fixed Dec16 model cut")
        if len({v[1] for v in hist})!=len(hist):raise ValueError("duplicate training race")
        self.as_of=as_of;self.cut=cut
        if any(len(v)!=6 for v in hist):raise ValueError("full verified historical finish order required (split model)")
        full_train=[v for v in hist if v[0]<cut]
        hist=[v[:5] for v in hist]
        first=[v for v in hist if v[0]<"20261211"];train=[v for v in hist if v[0]<cut]
        early=[v for v in hist if "20261211"<=v[0]<cut];late=[v for v in hist if v[0]>=cut]
        if not first or not early:raise ValueError("no chronological calibration")
        self.model=h.Replay(train)
        self.split=t.s.Split(full_train)
        self.rec=r.Recovery([v for v in hist if v[0]<"20261206"],[v for v in hist if "20261206"<=v[0]<cut])
        _,_,self.bt,self.rt,self.strict_count=mt.fit_templates(hist,raw_outcomes,cut)
        e,_=r.generate(hist,"20261211",early);l,_=r.generate(hist,cut,late)
        self.fit={};self.risk={};self.base_anyfit={};self.base_group_factors={}
        groups={rid:old_group(rs) for rid,rs in score_rows.items()}
        for cat in CATS:
            cal=[v for v in e+l if v["cat"]==cat]
            self.fit[cat]=t.Fit(cal,cat)
            self.risk[cat]={j:r.Risk(cal,j) for j in r.SLOTS}
            self.base_anyfit[cat]=p.Fit(cal,"any")
            hits=[v for v in cal if v["hit"] and groups.get(v["id"]) is not None]
            prior=(sum(h.payout_target(cat,v["pay"]) for v in hits)+1)/(len(hits)+2)
            by=defaultdict(list)
            for v in hits:by[groups[v["id"]]].append(v)
            self.base_group_factors[cat]={k:((sum(h.payout_target(cat,v["pay"]) for v in vs)+25*prior)/(len(vs)+25))/prior for k,vs in by.items()}
        ec=r.s.generate(first,early);lc=r.s.generate(train,late)
        self.scenario_fit={}
        for cat in CATS:
            for key in {v["key"] for v in ec+lc if v["cat"]==cat}:
                cal=[v for v in ec+lc if v["cat"]==cat and v["key"]==key]
                self.scenario_fit[cat,key]=(len(cal),t.Fit(cal,cat))
        self.high=HighFamily(train)
        highcal=p.generate(first,early)+p.generate(train,late)
        oldcal=[dict(v,group=groups[v["id"]]) for v in highcal
                if v["mode"]=="4000_marginal" and groups.get(v["id"]) is not None]
        self.highfit=p.Fit(oldcal,"any") if oldcal else None
        clean={rid:[dict(v,morningScore=float(v["morningScore"])) for v in rs] for rid,rs in score_rows.items() if groups[rid] is not None}
        expanded=legacy.i.expand(highcal,clean)
        self.oldfits={cat:p.Fit(v,"any") for cat in ("hole","rough") if (v:=[x for x in expanded if x["strategy"]=="old_"+cat])}
        hits=[v for v in oldcal if v["hit"]]
        self.legacy_factors={}
        if hits:
            prior=(sum(v["pay"]>=4000 for v in hits)+1)/(len(hits)+2)
            for name in ("outer","rough","hole","other"):
                hs=[v for v in hits if v["group"]==name]
                rate=(sum(v["pay"]>=4000 for v in hs)+legacy.SHRINK*prior)/(len(hs)+legacy.SHRINK)
                self.legacy_factors[name]=math.sqrt(rate/prior)
    def methods(self,record):
        """Generate 10-order alternatives for one clean pre-race input, no result fields."""
        if record.get("date")!=self.as_of:raise ValueError("race date must equal as_of")
        players=record["players"]
        if len(players)!=6 or {v.get("boat") for v in players}!=set(range(1,7)):raise ValueError("six boats required")
        x=tuple((float(v["ability"]),float(v["averageST"])) for v in sorted(players,key=lambda z:z["boat"]))
        if any(not math.isfinite(a) or not math.isfinite(st) or st<=0 for a,st in x):raise ValueError("missing/invalid morning ability or ST")
        if any(v.get("course",v["boat"])!=v["boat"] for v in players):raise ValueError("morning boat=course only; confirmed changed course unsupported")
        ctx=row_context(x);preds=self.model.predict(x);rank,top,fav,_,_=mt.order_features(x)
        allowed=[o for o in b.ORDERS if (mt.m.band_rank(x,o[0])>=4 or not bool(top&set(o))) and any(k in fav for k in o[1:])]
        miss=tuple(sorted(allowed,key=lambda o:(-(self.bt[o]+1)*(self.rt[tuple(rank.index(k) for k in o)]+1),o))[:10]) if len(allowed)>=10 else ()
        result={}
        group=old_group(players)
        for cat in CATS:
            base=valid(self.model.baseline(x,cat)[:10])
            vars={j:valid(self.rec.predict(x,cat,base,j)) for j in r.SLOTS}
            row=dict(x=x,top=base,context=ctx,agreement={o:sum(o in v for v in [base]+list(vars.values())) for o in base})
            j=max(r.SLOTS,key=lambda j:(self.risk[cat][j].score(row),-j))
            variants={"base_all":base}
            for name,ps in preds.items():
                if h.H[name][0]==cat:
                    variants.update({name+"/"+mode:valid(orders) for mode,orders in ps.items()})
            def score(key):
                order=variants[key];n,f=self.scenario_fit.get((cat,key),(0,None))
                common=self.scenario_fit[cat,"base_all"][1]
                rr=dict(row,top=order,agreement={o:sum(o in v for v in variants.values()) for o in order})
                w=n/(n+50)
                return (1-w)*common.score(rr)+w*(f or common).score(rr)
            keys=[k for k in variants if k.endswith("/hard_filter")]
            key=sorted(keys,key=lambda k:(-score(k),k))[0] if keys else "base_all"
            first=variants[key];add=[]
            if key!="base_all" and miss:
                rk,tp,_=h.context(x);ev=h.H[key.split("/")[0]][2]
                add=[o for o in miss if o not in first and h.event(ev,o,rk,tp)][:3]
            fused=valid(first[:10-len(add)]+tuple(add))
            target=self.fit[cat].score(row);any_score=self.base_anyfit[cat].score(row)
            result[cat]=dict(base=base,score=target,selectionScores=dict(target=target,balanced=math.sqrt(target*any_score),
                legacy_conditional=any_score*math.sqrt(self.base_group_factors[cat].get(group,1))),slot=vars[j],slot_index=j+1,
               risk=self.risk[cat][j].score(row),scenario=fused,scenarioKey=key,scenarioTriggers=sorted(preds),
               scenarioSupported=len(add),missTemplate=miss)
        result["main"]["split"]=valid(self.split.predict(x)["split_both"])
        if group is not None and self.highfit is not None and group in self.legacy_factors:
            high=self.high.predict(x)
            result["rough"]["legacy"]=dict(orders=high["top"],group=group,score=self.highfit.score(high)*self.legacy_factors[group])
        if group is not None:
            rank,tags=legacy.i.old.group([dict(v,morningScore=float(v["morningScore"])) for v in players])
            for cat in ("hole","rough"):
                if cat not in tags or cat not in self.oldfits:continue
                focus=valid(legacy.i.old.old_focus(rank,cat=="rough"))
                # legacy expand agreement counts modern four-family forecasts + one
                high=self.high.predict(x)
                families=self.high.variants(x).values()
                rr=dict(high,top=focus,agreement={o:1+sum(o in v for v in families) for o in focus})
                result[cat]["legacyFocus"]=dict(orders=focus,tags=tags,score=self.oldfits[cat].score(rr))
        return result
    def rank(self,records,profile="baseline",limit=10,minimum_score=None):
        """Optional offline/research disjoint selector. Explicit profile, no forced backfill.
        Scores are ranking indices, not probabilities. Minimum score must be independently calibrated.
        No I/O and no clock; consumer requires a frozen, cutoff-valid snapshot.
        """
        if profile not in PROFILES or type(limit)!=int or not 10<=limit<=20:raise ValueError("invalid profile/limit")
        if len({v["id"] for v in records})!=len(records):raise ValueError("duplicate race")
        pool={c:[] for c in CATS}
        for rec in records:
            for cat,v in self.methods(rec).items():
                score=v["score"];orders=v["base"]
                if profile=="legacy_high_hit" and cat=="rough":
                    if "legacy" not in v:continue
                    score=v["legacy"]["score"];orders=v["legacy"]["orders"]
                elif profile=="legacy_focus" and cat in ("hole","rough"):
                    if "legacyFocus" not in v:continue
                    score=v["legacyFocus"]["score"];orders=v["legacyFocus"]["orders"]
                elif profile=="scenario_intersection" and cat in ("main","hole"):orders=v["scenario"]
                elif profile=="split_compare" and cat=="main":orders=v["split"]
                if minimum_score is not None and score<minimum_score:continue
                pool[cat].append(dict(raceId=rec["id"],score=score,orders=valid(orders),_v=v))
        used=set();out={}
        for cat in CATS:
            chosen=[v for v in sorted(pool[cat],key=lambda v:(-v["score"],v["raceId"])) if v["raceId"] not in used][:limit]
            used.update(v["raceId"] for v in chosen)
            if profile=="slot_recovery":
                change=sorted(chosen,key=lambda v:(-v["_v"]["risk"],v["raceId"]))[:SLOT_LIMIT[cat]]
                for v in change:v["orders"]=v["_v"]["slot"]
            for v in chosen:
                v["orders"]=[[k+1 for k in o] for o in valid(v["orders"])];v.pop("_v")
            out[cat]=chosen
        return out
    def rank_mixed(self,records,cutoff,plan="reference",limits=None,partial=False):
        """Explicit research plan from the Dec27 frozen comparison; baseline rank unchanged.
        Filter against a caller-supplied UTC snapshot timestamp, not result values.
        The 8-minute buffer mirrors the forward freeze. No IO/save/deploy.
        Candidate rough first, score=any-hit times sqrt(prior conditional target factor);
        eligible base orders are unchanged before ranking, then at most three slot swaps.
        """
        if plan not in ("reference","candidate"):raise ValueError("unknown plan")
        limits=dict(limits or {c:10 for c in CATS})
        if set(limits)!=set(CATS) or any(type(v)!=int or not (1 if partial else 10)<=v<=20 for v in limits.values()):
            raise ValueError("invalid category caps")
        now=datetime.datetime.fromisoformat(cutoff.replace("Z","+00:00"))
        if now.tzinfo is None:raise ValueError("timezone-aware cutoff required")
        if len({x["id"] for x in records})!=len(records):raise ValueError("duplicate race")
        eligible=[]
        for rec in records:
            deadline=datetime.datetime.fromisoformat(rec["deadlineAt"].replace("Z","+00:00"))
            if deadline.tzinfo is None:raise ValueError("timezone-aware deadline required")
            if rec["date"]!=self.as_of:raise ValueError("race date mismatch")
            if deadline>now+datetime.timedelta(minutes=8):eligible.append(rec)
        pool={c:[] for c in CATS}
        for rec in eligible:
            for cat,v in self.methods(rec).items():
                method="legacy_conditional" if plan=="candidate" and cat=="rough" else "target"
                pool[cat].append(dict(raceId=rec["id"],deadlineAt=rec["deadlineAt"],score=v["selectionScores"][method],
                    group=old_group(rec["players"]),slot=v["slot_index"],risk=v["risk"],_base=v["base"],_alt=v["slot"]))
        used=set();out={}
        priority=("main","rough","hole") if plan=="candidate" else CATS
        for cat in priority:
            chosen=[v for v in sorted(pool[cat],key=lambda v:(-v["score"],v["raceId"])) if v["raceId"] not in used][:limits[cat]]
            used.update(v["raceId"] for v in chosen)
            change={v["raceId"] for v in sorted(chosen,key=lambda v:(-v["risk"],v["raceId"]))[:3]} if plan=="candidate" and cat!="main" else set()
            for v in chosen:
                base=valid(v.pop("_base"));alt=valid(v.pop("_alt"))
                orders=alt if v["raceId"] in change else base
                if len(set(orders)-set(base))>1:raise ValueError("multiple exchanges")
                v["base"]=[[k+1 for k in o] for o in base]
                v["orders"]=[[k+1 for k in o] for o in orders]
                v["switched"]=base!=orders
            out[cat]=chosen
        return out
