"""Discover and confirm race-shape hypotheses using retrospective outcomes and pre-race proxies.
No outcome field used in trigger. Explore Dec1–15, then show Dec16–26 stability; reused dates.
"""
import importlib.util,json,sys,math
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("b",Path(__file__).with_name("axis6-high-payout-model-replay.py"))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
def extract(r):
    d,rid,x,y,pay=r
    a=[v for v,t in x];st=[t for v,t in x]
    rank=sorted(range(6),key=lambda i:(-a[i],i));top={i for i in range(6) if a[i]==max(a)}
    outer=sum(i>=3 for i in y);w=y[0]
    ev={
      "slow_sweep":outer==0,"outer_two":outer>=2,"outer_sweep":outer==3,
      "one_win":w==0,"one_outside_podium":0 not in y,"one_not_win":w!=0,
      "dash_win":w>=3,"dash_win_adjacent":w>=3 and any(abs(w-i)==1 for i in y[1:]),
      "corner_win_outer_follow":w==3 and any(i>=4 for i in y[1:]),
      "outer56_win":w>=4,"ability_top_win":w in top,
      "ability_top_placed_not_win":w not in top and any(i in top for i in y[1:]),
      "ability_top_outside":not any(i in top for i in y),
      "ability_lower3_win":w in rank[3:],"two_top_ability_podium":len(set(rank[:2])&set(y))==2,
      "slow_win_dash_placed":w<3 and outer>=1,
      "dash_win_slow_placed":w>=3 and outer<3,
      "winner_adjacent":any(abs(w-i)==1 for i in y[1:]),
    }
    cond={
      "all":True,"dash_best_st_adv_002":min(st[:3])-min(st[3:])>=.01999999,
      "slow_best_st_adv_002":min(st[3:])-min(st[:3])>=.01999999,
      "dash_best_ability_adv5":max(a[3:])-max(a[:3])>=5,
      "slow_best_ability_adv5":max(a[:3])-max(a[3:])>=5,
      "corner_st_adv_002":st[2]-st[3]>=.01999999,
      "corner_ability_adv5":a[3]-a[2]>=5,
      "corner_both_adv":st[2]-st[3]>=.01999999 and a[3]-a[2]>=5,
      "outer_top2":any(i>=4 for i in rank[:2]),"dash_top2":all(i>=3 for i in rank[:2]),
      "slow_top2":all(i<3 for i in rank[:2]),"one_ability_top":0 in top,
      "one_ability_bottom3":0 in rank[3:],"one_fastest":st[0]<=min(st),
      "close_34_st":abs(st[2]-st[3])<=.02000001,
      "close_34_ability_st":abs(a[2]-a[3])<5 and abs(st[2]-st[3])<=.02000001,
      "close_ability_all":max(a)-min(a)<10,
      "slow_fast_and_strong":max(a[:3])-max(a[3:])>=5 and min(st[3:])-min(st[:3])>=.01999999,
      "dash_fast_and_strong":max(a[3:])-max(a[:3])>=5 and min(st[:3])-min(st[3:])>=.01999999,
    }
    band="under2000" if pay<2000 else "2000-5999" if pay<6000 else "6000plus"
    return d,band,ev,cond
def rate(n,k):return k/n if n else 0
def summarize(rows,ev,cond="all",band=None):
    eligible=[r for r in rows if r[3][cond] and (band is None or r[1]==band)]
    n=len(eligible);k=sum(r[2][ev] for r in eligible)
    return dict(n=n,event=k,rate=round(100*rate(n,k),2))
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    rows=[extract(r) for r in hist+fresh]
    tr=[r for r in rows if r[0]<"20261216"];te=[r for r in rows if r[0]>="20261216"]
    evs=list(rows[0][2]);conds=list(rows[0][3]);bands=("under2000","2000-5999","6000plus")
    byband={e:{band:{"discovery":summarize(tr,e,band=band),"confirmation":summarize(te,e,band=band)} for band in bands} for e in evs}
    # Choose top training lifts within each payout-independent event, with support floor. Then report on all later races.
    discoveries=[]
    for e in evs:
        base_tr=summarize(tr,e);base_te=summarize(te,e)
        eligible=[]
        for c in conds[1:]:
            a=summarize(tr,e,c);z=summarize(te,e,c)
            if a["n"]>=70 and a["event"]>=15 and a["rate"]-base_tr["rate"]>=5:
                eligible.append((a["rate"]-base_tr["rate"],c,a,z))
        for lift,c,a,z in sorted(eligible,key=lambda v:(-v[0],v[1]))[:2]:
            # Joint occurrence of event and high payout, measured across all trigger races.
            joint=lambda rs:sum(r[2][e] and r[1]=="6000plus" and r[3][c] for r in rs)
            high=lambda rs:sum(r[1]=="6000plus" and r[3][c] for r in rs)
            discoveries.append(dict(event=e,trigger=c,train=a,test=z,trainBase=base_tr,testBase=base_te,
                trainLift=round(lift,2),testLift=round(z["rate"]-base_te["rate"],2),testHigh=high(te),testEventHigh=joint(te)))
    report=dict(scope="Retrospective verified ordinary races, already-explored periods. Discovery Dec1–15; confirmation Dec16–26 is temporal, not untouched. Outcome patterns (incl payout) provide hypotheses, not pre-race trigger; triggers use only ability and average ST, boat=course assumed. No true causal claims, no current outcomes, no selection/bets, no deployment. Multiple comparisons unadjusted.",train=len(tr),test=len(te),bands=byband,discoveries=discoveries)
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
    for e,v in byband.items():print("BAND",e,[(br,v[br]["confirmation"]["n"],v[br]["confirmation"]["rate"]) for br in bands])
    for a in discoveries:
        print("TRIGGER",a["event"],a["trigger"],a["train"]["n"],a["train"]["rate"],a["trainLift"],a["test"]["n"],a["test"]["rate"],a["testLift"],"high_event",a["testEventHigh"])
if __name__=="__main__":main()
