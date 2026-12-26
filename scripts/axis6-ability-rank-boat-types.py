import json,sys,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("axis6-neighbor-ablation-replay.py"))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
races,excluded=a.load_races(sys.argv[1])
assert len(races)==3023 and not excluded
out={}
for label,start,end in [("early","20261201","20261216"),("late","20261216","20261226"),("all","20261201","20261226")]:
    cells=defaultdict(Counter); counts=Counter()
    for rs in races:
        if not start<=rs[0]["date"]<end:continue
        if any(type(r.get("ability")) not in (int,float) or not math.isfinite(r["ability"]) for r in rs):counts["missing"]+=1;continue
        s=sorted(rs,key=lambda r:-r["ability"])
        g=[x["ability"]-y["ability"] for x,y in zip(s,s[1:])]
        cuts=[i+1 for i,x in enumerate(g) if x>=10]
        if sum(g)<10:k="F"
        elif len(cuts)==1 and sum(x for x in g if x<10)<10:k="ABCDE"[cuts[0]-1]
        elif min(g)>=5 and max(g)<=2*min(g):k="G"
        elif len(cuts)>1:k="H"
        else:k="U"
        pos="tie" if g[2]==0 else str(sum(r["boat"]<=3 for r in s[:3]))
        counts[k]+=1
        for r in rs:
            lo=1+sum(x["ability"]>r["ability"] for x in rs)
            hi=sum(x["ability"]>=r["ability"] for x in rs)
            rank=str(lo) if lo==hi else f"{lo}-{hi}"
            for key in ("all",k,k+":"+pos):
                c=cells[(key,rank,r["boat"])]
                c["n"]+=1
                if r["finish"]<=3:c[str(r["finish"])]+=1
    rows=[dict(type=k,rank=r,boat=b,n=c["n"],counts=[c[str(i)] for i in (1,2,3)],rates=[c[str(i)]/c["n"] for i in (1,2,3)]) for (k,r,b),c in sorted(cells.items())]
    assert sum(c["n"] for c in rows if c["type"]=="all")==6*(sum(counts.values())-counts["missing"])
    out[label]={"counts":dict(counts),"cells":rows}
Path(sys.argv[2]).write_text(json.dumps(out,indent=2))
print("RANK_BOAT_SUMMARY",json.dumps({w:{"counts":v["counts"],"cells":[c for c in v["cells"] if c["type"] in ("all","F:3","U:3","F:0","U:0") and c["n"]>=20]} for w,v in out.items()}))
