import json,sys,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("axis6-neighbor-ablation-replay.py"))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
races,excluded=a.load_races(sys.argv[1])
out={}
for t in (5,10,15):
    windows={}
    for label,start,end in [("early","20261201","20261216"),("late","20261216","20261226"),("all","20261201","20261226")]:
        cells=defaultdict(Counter)
        for rs in races:
            if not start<=rs[0]["date"]<end:continue
            if any(type(r.get("ability")) not in (int,float) or not math.isfinite(r["ability"]) for r in rs):continue
            s=sorted(rs,key=lambda r:-r["ability"])
            g=[x["ability"]-y["ability"] for x,y in zip(s,s[1:])]
            cuts=[i+1 for i,x in enumerate(g) if x>=t]
            if sum(g)<t: k="F"
            elif len(cuts)==1 and sum(x for x in g if x<t)<t:k="ABCDE"[cuts[0]-1]
            elif min(g)>=t/2 and max(g)<=2*min(g):k="G"
            elif len(cuts)>1:k="H"
            else:k="U"
            if k not in ("F","U"):continue
            top=s[:3]
            if g[2]==0:pos="boundary_tie"
            else:
                inner=sum(r["boat"]<=3 for r in top)
                pos=["outer","outer_majority","inner_majority","inner"][inner]
            near=sum(abs(x["ability"]-y["ability"])<5 for x,y in zip(rs,rs[1:]))
            for key in (k,k+":"+pos,k+":"+pos+":adjacent_"+str(near)):
                c=cells[key];c["n"]+=1
                for r in rs:
                    if r["finish"]<=3:
                        c[f'boat{r["boat"]}_finish{r["finish"]}']+=1
                        if pos!="boundary_tie" and r in top:c[f'top3_finish{r["finish"]}']+=1
                        if r["ability"]==s[0]["ability"]:c[f'leader_finish{r["finish"]}']+=1
        windows[label]={k:dict(c) for k,c in sorted(cells.items())}
    out[str(t)]=windows
assert len(races)==3023 and not excluded
for t,expected in [("5",(73,2006)),("10",(910,1598)),("15",(1757,990))]:
    assert tuple(out[t]["all"][k]["n"] for k in ("F","U"))==expected
Path(sys.argv[2]).write_text(json.dumps(out,indent=2))
print("POSITION_SUMMARY",json.dumps({t:{w:{k:dict(c) for k,c in v.items() if k.count(":")==1 or ":" not in k} for w,v in ws.items()} for t,ws in out.items()}))
