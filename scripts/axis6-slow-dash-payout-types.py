import json,sys
from collections import defaultdict,Counter
from pathlib import Path
def context(rs):
    d=max(x["ability"] for x in rs[3:])-max(x["ability"] for x in rs[:3])
    s=min(x["averageST"] for x in rs[:3])-min(x["averageST"] for x in rs[3:])
    return (1 if d>=5 else -1 if d<=-5 else 0,1 if s>.02 else -1 if s<-.02 else 0)
def gap(x,y,t):
    d=round(x-y,4)
    return -1 if d < -t else 1 if d > t else 0
def extra(rs,i):
    v=rs[i]["averageST"]
    inner=gap(v,rs[i-1]["averageST"],.02) if i not in (0,3) else 9
    outer=gap(v,rs[i+1]["averageST"],.02) if i not in (2,5) else 9
    return inner,outer
def boundary(rs):
    return (gap(rs[3]["averageST"],rs[2]["averageST"],.02),gap(rs[3]["ability"],rs[2]["ability"],5))
def classify(rs,t=10):
    v=sorted((r["ability"] for r in rs),reverse=True)
    g=[x-y for x,y in zip(v,v[1:])]
    cuts=[i+1 for i,x in enumerate(g) if x>=t]
    if sum(g)<t:k="F_mixed"
    elif len(cuts)==1 and sum(x for x in g if x<t)<t:k="ABCDE"[cuts[0]-1]+"_strong"
    elif min(g)>=t/2 and max(g)<=2*min(g):k="G_stair"
    elif len(cuts)>1:k="H_complex"
    else:k="U_unclear"
    return k

groups=defaultdict(list)
for r in json.load(open(sys.argv[1])):groups[r["raceId"]].append(r)
out={}
for label,start,end in [("all","20261201","20261226"),("early","20261201","20261216"),("late","20261216","20261226")]:
    cells=defaultdict(Counter)
    for rs in groups.values():
        if len(rs)!=6 or not start<=rs[0]["date"]<end:continue
        rs=sorted(rs,key=lambda r:r["boat"]);p=rs[0]["payout"]
        band="under2000" if p<2000 else "2000-3999" if p<4000 else "4000-5999" if p<6000 else "6000-7999" if p<8000 else "8000plus"
        k=classify(rs);v=sorted(rs,key=lambda r:-r["ability"])
        pattern="".join("D" if r["boat"]>=4 else "S" for r in sorted(rs,key=lambda r:r["finish"])[:3])
        leader="tie" if v[0]["ability"]==v[1]["ability"] else str(v[0]["boat"])
        keys=["all",k,k+":leader:"+leader,k+":cornerAbility:"+str(gap(rs[3]["ability"],rs[2]["ability"],5))]
        if all(r["averageST"] is not None for r in rs):keys.append(k+":ST:"+str(context(rs)[1]))
        if rs[3]["tilt"] is not None:keys.append(k+":cornerTilt:"+str(rs[3]["tilt"]>0))
        for key in keys:
            c=cells[key];c["n"]+=1;c[band]+=1;c[band+":"+pattern]+=1
    out[label]=dict(cells)
Path(sys.argv[2]).write_text(json.dumps(out))
print("PAYOUT_TYPES",json.dumps({w:{k:{b:n for b,n in c.items() if ":" not in b} for k,c in v.items() if ":" not in k} for w,v in out.items()}))
