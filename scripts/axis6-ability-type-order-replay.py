import json,sys,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("axis6-neighbor-ablation-replay.py"))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
races,excluded=a.load_races(sys.argv[1])
assert len(races)==3023 and not excluded
def features(rs):
    s=sorted(rs,key=lambda r:-r["ability"])
    g=[x["ability"]-y["ability"] for x,y in zip(s,s[1:])]
    cuts=[i+1 for i,x in enumerate(g) if x>=10]
    if sum(g)<10:k="F"
    elif len(cuts)==1 and sum(x for x in g if x<10)<10:k="ABCDE"[cuts[0]-1]
    elif min(g)>=5 and max(g)<=2*min(g):k="G"
    elif len(cuts)>1:k="H"
    else:k="U"
    pos="tie" if g[2]==0 else str(sum(r["boat"]<=3 for r in s[:3]))
    out=[]
    for r in rs:
        lo=1+sum(x["ability"]>r["ability"] for x in rs)
        hi=sum(x["ability"]>=r["ability"] for x in rs)
        base=(r["boat"],lo,hi)
        out.append([base,base+(k,),base+(k,pos),base+(k,pos,a.gap(r["innerGap"]),a.gap(r["outerGap"]))])
    return out
cut="20261216"
tabs=[defaultdict(Counter) for _ in range(4)]
globalc=Counter()
for rs in races:
    if rs[0]["date"]>=cut:continue
    for r,keys in zip(rs,features(rs)):
        f=min(r["finish"],4);globalc[f]+=1
        for t,k in zip(tabs,keys):t[k][f]+=1
stats=[Counter() for _ in tabs]
orders=list(__import__("itertools").permutations(range(6),3))
for rs in races:
    if rs[0]["date"]<cut:continue
    probs=[]
    for keys in features(rs):
        p=a.smooth(globalc,[.25]*4);levels=[]
        for t,k in zip(tabs,keys):
            p=a.smooth(t[k],p);levels.append(p)
        probs.append(levels)
    actual=tuple(next(j for j,r in enumerate(rs) if r["finish"]==f) for f in (1,2,3))
    for i,c in enumerate(stats):
        ranked=sorted(orders,key=lambda o:(-sum(math.log(probs[b][i][j]) for j,b in enumerate(o)),o))
        rank=ranked.index(actual)+1
        c["races"]+=1
        c["hit10"]+=int(rank<=10)
        c["hit1"]+=int(rank==1)
        c["rankSum"]+=rank
        for r,p in zip(rs,probs):
            f=min(r["finish"],4)-1
            c["n"]+=1
            c["logloss"]-=math.log(p[i][f])
            c["brier"]+=sum((v-int(j==f))**2 for j,v in enumerate(p[i]))
out={chr(65+i):dict(c,meanLogLoss=c["logloss"]/c["n"],meanBrier=c["brier"]/c["n"],hitRate=c["hit10"]/c["races"],meanRank=c["rankSum"]/c["races"]) for i,c in enumerate(stats)}
assert all(c["n"]==1182*6 for c in stats)
Path(sys.argv[2]).write_text(json.dumps(out,indent=2))
print("TYPE_REPLAY",json.dumps(out))
