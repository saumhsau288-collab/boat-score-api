import json,sys
from collections import defaultdict
rows=json.load(open(sys.argv[1]))
def stat(rs):
 n=len(rs); f=[sum(r["finish"]==i for r in rs) for i in (1,2,3)]
 return dict(n=n,first=f[0],second=f[1],third=f[2],nonFirst=n-f[0],conditional=(f[1]+f[2])/(n-f[0]) if n>f[0] else None)
groups=sorted({r["group"] for r in rows})
out={}
for g in groups:
 rr=[r for r in rows if r["group"]==g]
 out[g]={d:{str(b):stat([r for r in rr if r[d]==b]) for b in range(1,7)} for d in ("boat","course")}
 out[g]["outer"]=stat([r for r in rr if r["boat"]>=4])
cells=defaultdict(list)
for r in rows:
 if r["boat"]>=4 and r["finish"]!=1:
  cells[(r["boat"],r["band"],r["rank"],r["gap"])].append(r)
matched={}
for g in groups:
 if g=="other_observed":continue
 n=hits=expected=0
 for rs in cells.values():
  x=stat([r for r in rs if r["group"]==g]); y=stat([r for r in rs if r["group"]=="other_observed"])
  if y["n"]>=10:
   n+=x["n"];hits+=x["second"]+x["third"];expected+=x["n"]*y["conditional"]
 matched[g]=dict(n=n,rate=hits/n if n else None,control=expected/n if n else None)
report=dict(groups=out,matchedOuter=matched)
json.dump(report,open(sys.argv[2],"w"),ensure_ascii=False)
print("OUTER_REPORT",json.dumps(report,ensure_ascii=False))
