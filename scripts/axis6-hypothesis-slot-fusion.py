"""Rank/slot complement fusion of original and missed-only hypotheses.
Keep exact baseline selection as prior fusion replay; evaluate on every selected race.
"""
import importlib.util,json,sys,math
from pathlib import Path
from collections import defaultdict
spec=importlib.util.spec_from_file_location("f",Path(__file__).with_name("axis6-hypothesis-fusion-missed.py"))
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
s=f.s;mt=f.mt;t=f.t;h=f.h;b=f.b
CATS=f.CATS;LIMITS=f.LIMITS
NEW=("consensus_rank","first7_replace2","first7_replace3","first7_late23","first5_late23","first7_joint_support")
MODES=("base","first","first_intersection3","first7_miss3")+NEW
def merge(first,extras,n):
    a=list(first[:n]);a.extend(o for o in extras if o not in a);a.extend(o for o in first if o not in a)
    return tuple(a[:10])
def rank_weight(orders):
    return {o:1/(j+1) for j,o in enumerate(orders)}
def slot_support(orders):
    tabs=[defaultdict(float) for _ in range(3)]
    for rank,o in enumerate(orders):
        for j,k in enumerate(o):tabs[j][k]+=1/(rank+1)
    return tabs
def augment(rows,miss):
    by=defaultdict(dict)
    for r in rows:by[r["cat"],r["id"]][r["mode"]]=r
    out=[]
    for (cat,rid),m in by.items():
        out.extend(m[k] for k in ("base","first","first_intersection3","first7_miss3"))
        first=m["first"];a=tuple(first["top"]);z=tuple(m["miss10"]["top"])
        rank,top,_=h.context(first["x"])
        event_name=h.H[first["firstKey"].split("/")[0]][2] if first["firstKey"]!="base_all" else None
        def eligible(o):return event_name is None or h.event(event_name,o,rank,top)
        aw=rank_weight(a);zw=rank_weight(z);ap=slot_support(a);zp=slot_support(z)
        # Common exact orders get both rank weights, plus partial positional consensus.
        union=set(a)|set(z)
        def cons(o):
            return 2*aw.get(o,0)+zw.get(o,0)+.1*sum(math.sqrt(ap[j][k]*zp[j][k]) for j,k in enumerate(o))
        consensus=sorted([o for o in union if eligible(o)],key=lambda o:(-cons(o),o))
        # Use first hypothesis winner and one retained placing; late hypothesis provides missing slot.
        ext2={ (x[0],y[1],x[2]) for x in a for y in z if len({x[0],y[1],x[2]})==3}
        ext3={ (x[0],x[1],y[2]) for x in a for y in z if len({x[0],x[1],y[2]})==3}
        ext23={ (x[0],y[1],y[2]) for x in a for y in z if len({x[0],y[1],y[2]})==3}
        def ranked(ext,late_slots):
            return sorted([o for o in ext if eligible(o)],key=lambda o:(-math.prod((zp if j in late_slots else ap)[j][k] for j,k in enumerate(o)),o))
        both=[o for o in b.ORDERS if eligible(o) and all(ap[j][k]>0 and zp[j][k]>0 for j,k in enumerate(o))]
        both=sorted(both,key=lambda o:(-math.prod(math.sqrt(ap[j][k]*zp[j][k]) for j,k in enumerate(o)),o))
        variants={
          "consensus_rank":merge((),consensus+list(a),0),
          "first7_replace2":merge(a,ranked(ext2,{1}),7),
          "first7_replace3":merge(a,ranked(ext3,{2}),7),
          "first7_late23":merge(a,ranked(ext23,{1,2}),7),
          "first5_late23":merge(a,ranked(ext23,{1,2}),5),
          "first7_joint_support":merge(a,both,7)}
        if not miss[rid]["active"]:variants={k:a for k in NEW}
        for mode,orders in variants.items():
            assert len(set(orders))==10
            out.append(dict(first,mode=mode,top=orders,hit=first["y"] in orders,ref=first["y"] in m["base"]["top"],
                            firstHit=first["hit"],agreement={o:sum(o in v for v in [a,z]+list(variants.values())) for o in orders}))
    return out
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2]);raw=mt.m.load_raw(sys.argv[1]);raw.update(mt.m.load_raw(sys.argv[2]))
    early,em,ne=f.prepare(hist,raw,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"])
    late,lm,nl=f.prepare(hist,raw,"20261216",[r for r in hist if r[0]>="20261216"]+fresh)
    firstcal=defaultdict(list);cal=defaultdict(list);day=defaultdict(list)
    for date in sorted({r["date"] for r in early}):
        rs=[r for r in early if r["date"]==date]
        for r in augment(f.candidates(rs,em,firstcal),em):cal[r["cat"],r["mode"]].append(r)
        for r in rs:firstcal[r["cat"],r["key"]].append(r)
    for r in late:day[r["date"]].append(r)
    matched=defaultdict(list);independent=defaultdict(list)
    for date,rs in sorted(day.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        cs=augment(f.candidates(rs,lm,firstcal),lm);by=defaultdict(list);ranks={}
        for r in cs:by[r["cat"],r["mode"]].append(r)
        for cat in CATS:
            for mode in MODES:
                fit=t.Fit(cal[cat,mode],cat);rank=sorted(by[cat,mode],key=lambda r:(-fit.score(r),r["id"]))
                ranks[cat,mode]=rank
                for k in LIMITS:independent[cat,mode,k].extend(rank[:k])
        for k in LIMITS:
            used=set()
            for cat in CATS:
                picks=[r for r in ranks[cat,"base"] if r["id"] not in used][:k];ids={r["id"] for r in picks};used.update(ids)
                for mode in MODES:matched[cat,mode,k].extend(r for r in by[cat,mode] if r["id"] in ids)
        for r in rs:firstcal[r["cat"],r["key"]].append(r)
        for r in cs:cal[r["cat"],r["mode"]].append(r)
    report=dict(scope="Previously explored Dec16–26. Same baseline selection & prior first-hypothesis fit as prior fusion study. Six slot-complement/consensus variants, all 10 unique orders; first-event constraint maintained when first hypothesis active. Historical strict misses only for later template; no actual outcome or payout in generating candidates or selecting. Separate independent selections; disjoint matched priority main>hole>rough. No live or deployment.",matched={},independent={})
    for name,sets in (("matched",matched),("independent",independent)):
        for key,rs in sets.items():
            a=f.metric(rs);report[name]["/".join(map(str,key))]={"all":a,"dec26":f.metric([r for r in rs if r["date"]=="20261226"])}
            if name=="matched" and key[-1] in (10,20) or name=="independent" and key[0]=="hole" and key[-1]==10:
                print(name,*key,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["firstGained"],a["firstLost"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
