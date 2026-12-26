import json,sys,math
from collections import defaultdict,Counter
rows=json.load(open(sys.argv[1]))
def gap(x): return "none" if x is None else "strong" if x>=5 else "weak" if x<=-5 else "similar"
def key(r): return (r["boat"],r["band"],r["rank"],r["gap"])
def neighbor(r): return key(r)+(gap(r["innerGap"]),gap(r["outerGap"]))
def y(r): return int(r["finish"] in (2,3))
rr=[r for r in rows if r["boat"]>=4 and r["finish"]!=1]
train=[r for r in rr if r["date"]<"20261216"];test=[r for r in rr if r["date"]>="20261216"]
tables=[defaultdict(Counter) for _ in range(4)]
for r in train:
 for t,k in zip(tables,[(),key(r),neighbor(r),(r["group"],)+neighbor(r)]): t[k][y(r)]+=1
def smooth(c,p):return (c[1]+30*p)/(sum(c.values())+30)
def score(rs):
 if not rs:return None
 loss=[0.,0.,0.];support=0
 for r in rs:
  p=smooth(tables[0][()],.4)
  ps=[smooth(tables[1][key(r)],p)]
  ps.append(smooth(tables[2][neighbor(r)],ps[-1]))
  c=tables[3][(r["group"],)+neighbor(r)]
  ps.append(smooth(c,ps[-1]));support+=sum(c.values())>=10
  for i,p in enumerate(ps):loss[i]+=(p-y(r))**2
 return dict(n=len(rs),support=support,brier=[v/len(rs) for v in loss])
groups=sorted({r["group"] for r in rr})
desc={}
for g in groups:
 desc[g]={}
 for side in ("innerGap","outerGap"):
  desc[g][side]={}
  for v in ("strong","similar","weak","none"):
   z=[r for r in rr if r["group"]==g and gap(r[side])==v]
   desc[g][side][v]=dict(n=len(z),hits=sum(map(y,z)),rate=sum(map(y,z))/len(z) if z else None)
report=dict(train=len(train),test=len(test),all=score(test),groups={g:score([r for r in test if r["group"]==g]) for g in groups},descriptive=desc,modelOrder=["ability and boat","plus neighbors","plus competition group"],scope="Exploratory chronological split, conditional on actual non-win, not ticket accuracy")
json.dump(report,open(sys.argv[2],"w"),ensure_ascii=False)
print("NEIGHBOR_REPORT",json.dumps(report,ensure_ascii=False))
