"""Compare exact historical frozen order lists on same score-matched cohorts.
Historical sources: axis6-focused-orders.mjs; Actions 50565165174 AXIS_PAIRED_WINNER chaos-23.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("fusion",Path(__file__).with_name("axis6-high-payout-order-fusion.py"))
fusion=importlib.util.module_from_spec(spec);spec.loader.exec_module(fusion)
joint=fusion.joint;base=joint.base
# Exact historical hole frozen boat numbers. Convert to zero-based candidate indices.
HOLE=tuple(tuple(i-1 for i in o) for o in ((1,5,4),(1,2,5),(2,1,5),(1,4,5),(1,5,2),(1,3,2),(1,2,3),(2,1,3),(2,3,1),(3,1,2)))
# Exact historical rank-adjacentFinish, from Dec20 paired winner log; ranks, not boats.
ADJ=tuple(tuple(int(i)-1 for i in o) for o in ("142","143","134","145","146","135","213","123","126","342"))
BOAT=((72,65,55,43,34,15),(69,37,42,42,61,33),(49,45,48,45,43,54))
RANK=((73,51,50,40,40,30),(52,57,47,55,39,34),(50,39,48,56,53,38))
def old_focus(rank,rough):
    if not rough:return HOLE
    weights=[[BOAT[j][i]*RANK[j][rank.index(i)] for i in range(6)] for j in range(3)]
    def score(o):
        return weights[0][o[0]]*weights[1][o[1]]*math.sqrt(weights[2][o[2]])
    ordered=sorted(base.ORDERS,key=lambda o:(-score(o),o))
    picks=ordered[:7]
    for j in (0,1,1):
        o=next((o for o in ordered if all(o[j]!=b[j] for b in picks)),None)
        if o is not None:picks.append(o)
    for o in ordered:
        if len(picks)==10:break
        if o not in picks:picks.append(o)
    return tuple(picks)

def group(rows):
    a=[r["morningScore"] for r in sorted(rows,key=lambda r:r["boat"])]
    ranked=sorted(range(6),key=lambda i:(-a[i],i));total=sum(a)
    d34=100*abs(a[2]-a[3])/total;d23=100*abs(a[1]-a[2])/total
    tags=[]
    if 8<=d23<10:
        tags.append("rough")
        if 8<=d23<9:tags.append("rough_narrow")
        if any(i>=4 for i in ranked[:2]):tags.append("rough_outer")
    elif 6<=d34<8:
        tags.append("hole")
        if 6<=d34<7:tags.append("hole_narrow")
    return ranked,tags

def update(c,hit,pay,target):
    c.update(n=1,hit10=int(hit),target=int(pay>=target),targetHit=int(hit and pay>=target),
             high4000Hit=int(hit and pay>=4000),high8000Hit=int(hit and pay>=8000),returned=pay if hit else 0)
    if hit:c["largest"]=max(c["largest"],pay)
def summary(c):
    n=c["n"]
    return dict(c,hitRate=100*c["hit10"]/n,returnIndex=100*c["returned"]/(1000*n),
                returnIndexExLargest=100*(c["returned"]-c["largest"])/(1000*n))
def main():
    historic,excluded=base.load(sys.argv[1]);fresh,_=base.load(sys.argv[2])
    rows=defaultdict(list)
    for r in json.loads(Path(sys.argv[3]).read_text()):rows[r["raceId"]].append(r)
    train=[r for r in historic if r[0]<"20261216"]
    prior=base.Model(train);a=joint.Joint([r for r in train if r[4]>=4000],prior);b=joint.Joint([r for r in train if r[4]>=6000],prior)
    stats=defaultdict(lambda:defaultdict(lambda:defaultdict(Counter)))
    for date,rid,x,y,pay in [r for r in historic if r[0]>="20261216"]+fresh:
        if rid not in rows:continue
        rank,tags=group(rows[rid])
        if not tags:continue
        rough="rough" in tags;target=3000 if rough else 2000
        focus=old_focus(rank,rough)
        adj=tuple(tuple(rank[i] for i in o) for o in ADJ)
        p=a.predict(x);q=b.predict(x)
        old=adj if rough else focus
        choices={"old_focus":focus,"new_marginal":p["marginal"],"new_sequential":p["sequential"],
                 "new_6000_pattern":q["sequential_pattern"],
                 "old_best_new_marginal_5":fusion.quota(old,p["marginal"],5),
                 "old_best_new_sequential_5":fusion.quota(old,p["sequential"],5),
                 "old_best_new_6000_pattern_5":fusion.quota(old,q["sequential_pattern"],5)}
        if rough:
            choices["old_rank_adjacent"]=adj
            choices["old_focus_new_marginal_5"]=fusion.quota(focus,p["marginal"],5)
            choices["old_focus_new_sequential_5"]=fusion.quota(focus,p["sequential"],5)
            choices["old_focus_new_6000_pattern_5"]=fusion.quota(focus,q["sequential_pattern"],5)
        period="exploratory" if date<"20261226" else "fresh26"
        for tag in tags:
            for m,orders in choices.items():
                assert len(set(orders))==10
                update(stats[period][tag][m],y in orders,pay,target)
    result={w:{tag:{m:summary(c) for m,c in v.items()} for tag,v in gs.items()} for w,gs in stats.items()}
    report=dict(scope="Exact old frozen hole and chaos focus order definitions and logged rank-adjacentFinish ten orders, mapped with archived morning scores. Same matched race cohorts with 3/4 share 6–8 or 2/3 8–10 (rough priority), narrower subgroups. No old main-exclusion or deadline-based daily cap reproduced; all eligible matched races. Fixed 10 orders per method, no current payout in prediction. Dec16–25 explored before; Dec26 also seen in preceding research, not independent. No deployment.",results=result)
    Path(sys.argv[4]).write_text(json.dumps(report,indent=2))
    print("OLD_ORDER_MATCHED",json.dumps(report))
if __name__=="__main__":main()
