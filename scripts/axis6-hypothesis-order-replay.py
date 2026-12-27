"""Convert discovered race-shape hypotheses into fixed 10-order candidates.
No result/payout enters prediction. Prior-only template counts and baseline model.
"""
import importlib.util,math,json,sys
from collections import defaultdict,Counter
from pathlib import Path
spec=importlib.util.spec_from_file_location("h",Path(__file__).with_name("axis6-hypothesis-discovery.py"))
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
b=h.b
H={
 "main_one":("main","one_ability_top","one_win"),
 "main_slow_two":("main","slow_top2","two_top_ability_podium"),
 "hole_one_out":("hole","one_ability_bottom3","one_not_win"),
 "hole_top_places":("hole","dash_best_ability_adv5","ability_top_placed_not_win"),
 "rough_dash_win":("rough","dash_fast_and_strong","dash_win"),
 "rough_two_dash":("rough","dash_top2","outer_two"),
 "rough_dash_adjacent":("rough","dash_best_ability_adv5","dash_win_adjacent"),
 "rough_corner_follow":("rough","corner_both_adv","corner_win_outer_follow")}
def context(x):
    a=[v for v,t in x];st=[t for v,t in x];rank=sorted(range(6),key=lambda k:(-a[k],k));top={k for k in rank if a[k]==a[rank[0]]}
    cond={
      "one_ability_top":0 in top,"slow_top2":all(k<3 for k in rank[:2]),
      "one_ability_bottom3":0 in rank[3:],
      "dash_best_ability_adv5":max(a[3:])-max(a[:3])>=5,
      "dash_fast_and_strong":max(a[3:])-max(a[:3])>=5 and min(st[:3])-min(st[3:])>=.01999999,
      "dash_top2":all(k>=3 for k in rank[:2]),
      "corner_both_adv":a[3]-a[2]>=5 and st[2]-st[3]>=.01999999}
    return rank,top,cond
def event(name,o,rank,top):
    w=o[0]
    return {"one_win":w==0,"two_top_ability_podium":set(rank[:2]).issubset(o),
      "one_not_win":w!=0,"ability_top_placed_not_win":w not in top and any(k in top for k in o[1:]),
      "dash_win":w>=3,"outer_two":sum(k>=3 for k in o)>=2,
      "dash_win_adjacent":w>=3 and any(abs(w-k)==1 for k in o[1:]),
      "corner_win_outer_follow":w==3 and any(k>=4 for k in o[1:])}[name]
def payout_target(cat,pay):
    return cat=="main" or (2000<=pay<6000 if cat=="hole" else pay>=6000)
def unique_mix(a,b,n=5):
    picks=list(a[:n])
    picks.extend(o for o in b if o not in picks)
    return picks[:10]
class Replay:
    def __init__(self,train):
        self.prior=b.Model(train)
        self.models={"main":self.prior,"hole":b.Model([r for r in train if 2000<=r[4]<6000]),"rough":b.Model([r for r in train if r[4]>=4000])}
        self.tables={k:(Counter(),Counter()) for k in H}
        for _,_,x,y,pay in train:
            rank,top,cond=context(x)
            for name,(cat,trigger,e) in H.items():
                if cond[trigger] and event(e,y,rank,top) and payout_target(cat,pay):
                    bt,rt=self.tables[name];bt[y]+=1;rt[tuple(rank.index(k) for k in y)]+=1
    def baseline(self,x,cat):
        model=self.models[cat];ps=[model.probs(x,k,"group") for k in range(6)]
        if cat!="main":ps=[[.75*v+.25*w for v,w in zip(a,self.prior.probs(x,k,"group"))] for k,a in enumerate(ps)]
        pats=model.patterns[b.context(x)]
        def score(o):
            return sum(math.log(ps[k][j]) for j,k in enumerate(o))+.5*math.log((pats[tuple(k>=3 for k in o)]+5)/(sum(pats.values())+40))
        return sorted(b.ORDERS,key=lambda o:(-score(o),o))
    def predict(self,x):
        rank,top,cond=context(x);cache={};out={}
        for name,(cat,trigger,e) in H.items():
            if not cond[trigger]:continue
            if cat not in cache:cache[cat]=self.baseline(x,cat)
            base=cache[cat]
            allowed=[o for o in base if event(e,o,rank,top)]
            assert len(allowed)>=10
            bt,rt=self.tables[name]
            # Pure scenario ranking: occurrence of the allowed order by boat and relative ability rank in prior races.
            pure=sorted(allowed,key=lambda o:(-(bt[o]+1)*(rt[tuple(rank.index(k) for k in o)]+1),o))
            variants={"baseline":base[:10],"hard_filter":allowed[:10],"scenario_only":pure[:10],
              "hybrid_5":unique_mix(allowed,base),"template_5":unique_mix(pure,base)}
            assert all(len(set(v))==10 for v in variants.values())
            out[name]=variants
        return out
def metric(rs):
    n=len(rs)
    if not n:return dict(n=0)
    hit=sum(r["hit"] for r in rs);ret=[r["pay"] for r in rs if r["hit"]]
    return dict(n=n,hit=hit,hitRate=100*hit/n,targetHits=sum(r["hit"] and payout_target(r["cat"],r["pay"]) for r in rs),
      high6000Hits=sum(r["hit"] and r["pay"]>=6000 for r in rs),
      returnIndex=100*sum(ret)/(1000*n),returnIndexExLargest=100*(sum(ret)-max(ret,default=0))/(1000*n),
      gained=sum(r["hit"] and not r["ref"] for r in rs),lost=sum(r["ref"] and not r["hit"] for r in rs))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);train=[r for r in hist if r[0]<"20261216"]
    test=[r for r in hist if r[0]>="20261216"]+fresh;model=Replay(train)
    stats=defaultdict(list)
    for date,rid,x,y,pay in test:
        for hname,variants in model.predict(x).items():
            ref=y in variants["baseline"]
            for m,orders in variants.items():stats[hname,m].append(dict(date=date,pay=pay,hit=y in orders,ref=ref,cat=H[hname][0]))
    report=dict(scope="Previously explored Dec16–26; train counts only Dec1–15. Eight hypotheses from earlier study. Same pre-race trigger cohort and ten distinct candidate orders; pure template weights historical observed boat-order & rank-order frequency with add-one smoothing within trigger and event; main uses all payouts, hole 2000–5999, rough >=6000 for template training. Baseline rough >=4000, all 120 orders; hard forces all 10 to satisfy event, hybrid prioritizes 5 and preserves baseline fill. No live results or deployment. Multiple hypotheses exploratory; actual course and tilt not used.",train=len(train),test=len(test),templateCounts={k:sum(v[0].values()) for k,v in model.tables.items()},results={})
    for (name,m),rs in stats.items():
        out={"all":metric(rs),"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        report["results"][name+"/"+m]=out
        a=out["all"];print(name,m,a["n"],a["hit"],round(a["hitRate"],1),a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["gained"],a["lost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
