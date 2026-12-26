import json,sys,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("axis6-neighbor-ablation-replay.py"))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
races,excluded=a.load_races(sys.argv[1])
def classify(rs,t):
    if any(type(r.get("ability")) not in (int,float) or not math.isfinite(r["ability"]) for r in rs):
        return "U_missing",[]
    s=sorted(rs,key=lambda r:(-r["ability"],r["boat"]))
    g=[x["ability"]-y["ability"] for x,y in zip(s,s[1:])]
    cuts=[i+1 for i,x in enumerate(g) if x>=t]
    if sum(g)<t: k="F_mixed"
    elif len(cuts)==1 and sum(x for x in g if x<t)<t: k="ABCDE"[cuts[0]-1]+"_"+str(cuts[0])+"_strong"
    elif min(g)>=t/2 and max(g)<=2*min(g): k="G_stair"
    elif len(cuts)>1: k="H_complex"
    else: k="U_unclear"
    return k,s
out={}
for t in (5,10,15):
    windows={}
    for label,start,end in [("all","20261201","20261226"),("early","20261201","20261216"),("late","20261216","20261226")]:
        cells=defaultdict(lambda:{"n":0,"rankFinish":[[0]*3 for _ in range(6)],"boatFinish":[[0]*3 for _ in range(6)],"top2Boats":Counter(),"tiedRaces":0})
        for rs in races:
            if not start<=rs[0]["date"]<end: continue
            k,s=classify(rs,t); c=cells[k];c["n"]+=1
            for r in rs:
                if r["finish"]<=3:c["boatFinish"][r["boat"]-1][r["finish"]-1]+=1
            if s:
                c["top2Boats"][str(sorted(r["boat"] for r in s[:2]))]+=1
                if len({r["ability"] for r in s})<6:c["tiedRaces"]+=1
                for i,r in enumerate(s):
                    if r["finish"]<=3:c["rankFinish"][i][r["finish"]-1]+=1
        n=sum(c["n"] for c in cells.values())
        for c in cells.values():
            c["share"]=c["n"]/n
            c["rankFinishRates"]=[[v/c["n"] for v in row] for row in c["rankFinish"]]
        windows[label]={"n":n,"types":dict(cells),"classifiedShare":sum(c["n"] for k,c in cells.items() if not k.startswith("U"))/n}
    out[str(t)]=windows
report={"races":len(races),"excluded":excluded,"thresholds":out,"scope":"Descriptive general races; ability snapshot timing unverified; tied ability ordered by boat number; no payout or production replay."}
assert len(races)==3023 and not excluded
for w in out.values():assert w["all"]["n"]==3023
Path(sys.argv[2]).write_text(json.dumps(report,ensure_ascii=False,indent=2))
print("TYPE_COUNTS",json.dumps({t:{w:{k:c["n"] for k,c in v["types"].items()} for w,v in ws.items()} for t,ws in out.items()}))
