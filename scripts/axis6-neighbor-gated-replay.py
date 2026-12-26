import json,sys,itertools,math
from collections import defaultdict,Counter
rows=json.load(open(sys.argv[1]))
def base(r):return (r["boat"],r["band"],r["rank"],r["gap"])
def gap(x):return "none" if x is None else "strong" if x>=5 else "weak" if x<=-5 else "similar"
def near(r):return base(r)+(gap(r["innerGap"]),gap(r["outerGap"]))
def label(r):return min(r["finish"],4)
train=[r for r in rows if r["date"]<"20261216"]
test=defaultdict(list)
for r in rows:
 if r["date"]>="20261216":test[r["raceId"]].append(r)
tabs=[defaultdict(Counter) for _ in range(3)]
for r in train:
 for tab,k in zip(tabs,[(),base(r),near(r)]):tab[k][label(r)]+=1
def smooth(c,p):return [(c[i+1]+30*p[i])/(sum(c.values())+30) for i in range(4)]
def probs(r):
 p=smooth(tabs[0][()],[.25]*4)
 a=smooth(tabs[1][base(r)],p)
 n=smooth(tabs[2][near(r)],a) if r["boat"]>=4 else a
 return a,n
modes={"A":(),"D":(1,2),"inner":(1,2),"outer":(1,2),"both":(1,2),"boat45":(1,2),"rank12":(1,2),"strong45":(1,2),"thirdStrong":(2,)}
def eligible(r,m):
 i=r["innerGap"] is not None and r["innerGap"]>=5
 o=r["outerGap"] is not None and r["outerGap"]>=5
 return {"A":False,"D":True,"inner":i,"outer":o,"both":i and o,"boat45":r["boat"] in (4,5),"rank12":r["rank"] in (1,2),"strong45":r["boat"] in (4,5) and (i or o),"thirdStrong":i or o}[m]
stats={m:Counter() for m in modes}
for rs in test.values():
 assert len(rs)==6 and sorted(r["finish"] for r in rs)==list(range(1,7))
 rs=sorted(rs,key=lambda r:r["boat"])
 ps=[probs(r) for r in rs]
 actual=tuple(next(i for i,r in enumerate(rs) if r["finish"]==j) for j in (1,2,3))
 for m,slots in modes.items():
  def score(order):
   return sum(math.log(ps[i][int(j in slots and eligible(rs[i],m))][j]) for j,i in enumerate(order))
  orders=sorted(itertools.permutations(range(6),3),key=lambda o:(-score(o),o))
  rank=orders.index(actual)+1
  stats[m].update(n=1,hit10=int(rank<=10),hit1=int(rank==1),rankSum=rank,secondTop=int(orders[0][1]==actual[1]),thirdTop=int(orders[0][2]==actual[2]))
report={m:dict(c,hitRate=c["hit10"]/c["n"],meanRank=c["rankSum"]/c["n"]) for m,c in stats.items()}
assert len(test)==1182
out=dict(results=report,scope="Ability-only surrogate, no actual course or result features used for scoring; not production forecast replay; same December exploratory holdout")
json.dump(out,open(sys.argv[2],"w"))
print("ORDER_REPORT",json.dumps(out))
