import json,sys,math
from collections import defaultdict,Counter
rows=[r for r in json.load(open(sys.argv[1])) if r["boat"]>=4 and r["finish"]!=1]
def label(r):return 0 if r["finish"]==2 else 1 if r["finish"]==3 else 2
def base(r):return (r["boat"],r["band"],r["rank"],r["gap"])
def gap(x,t):return "none" if x is None else "strong" if x>=t else "weak" if x<=-t else "similar"
def near(r,t):return base(r)+(gap(r["innerGap"],t),gap(r["outerGap"],t))
def evaluate(train,test,t,mode):
 tables=[defaultdict(Counter) for _ in range(4)]
 def keys(r):return [(),base(r),near(r,t),(r["group"],)+near(r,t)]
 for r in train:
  for tab,k in zip(tables,keys(r)):tab[k][label(r)]+=1
 def smooth(c,p):return [(c[i]+30*p[i])/(sum(c.values())+30) for i in range(3)]
 sums=[0.,0.,0.,0.]
 for r in test:
  p=[1/3]*3
  for i,k in enumerate(keys(r)):
   if i==2 and mode=="base":break
   if i==3 and (mode!="limited" or r["group"] not in ("G1_observed","SG_1") or sum(tables[i][k].values())<10):break
   p=smooth(tables[i][k],p)
  y=label(r)
  for i in range(3):sums[i]+=(p[i]-(i==y))**2
  sums[3]-=math.log(p[y])
 return dict(n=len(test),second=sums[0]/len(test),third=sums[1]/len(test),brier3=sum(sums[:3])/len(test),logloss=sums[3]/len(test))
a=[r for r in rows if r["date"]<"20261211"];v=[r for r in rows if "20261211"<=r["date"]<"20261216"];train=a+v;test=[r for r in rows if r["date"]>="20261216"]
assert a and v and test
candidates=[(t,m) for t in (3,5,8,10) for m in ("neighbor","limited")]
validation=[dict(threshold=t,mode=m,**evaluate(a,v,t,m)) for t,m in candidates]
best=min(validation,key=lambda x:x["brier3"])
report=dict(validation=validation,selected=best,holdoutBaseline=evaluate(train,test,5,"base"),holdoutSelected=evaluate(train,test,best["threshold"],best["mode"]),holdoutFixed5=evaluate(train,test,5,"neighbor"),scope="Conditional non-win, exploratory December split; limited group requires 10 training observations in exact cell")
json.dump(report,open(sys.argv[2],"w"))
print("THRESHOLD_REPORT",json.dumps(report))
