"""All category, all slot missed-only one-order recovery, risk gate and disjoint selection."""
import importlib.util,json,math,sys
from pathlib import Path
from collections import Counter,defaultdict
spec=importlib.util.spec_from_file_location("s",Path(__file__).with_name("axis6-hypothesis-race-selection.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
h=s.h;t=s.t;b=s.b
CATS=("main","hole","rough");SLOTS=(0,1,2);LIMITS=(10,15,20)
FIXED={"main":0,"hole":1,"rough":2}
def pair(o,j):return tuple(k for n,k in enumerate(o) if n!=j)
def missing(top,y,j):return y[j] not in {o[j] for o in top}
def event(top,y,j):return missing(top,y,j) and pair(y,j) in {pair(o,j) for o in top}
def keys(x,o,j):
    k=o[j];a,st=x[k];adj=[i for i in (k-1,k+1) if 0<=i<6]
    q=pair(o,j)
    return (k,1+sum(v>a for v,t in x),1+sum(t<st for v,t in x),
            any(x[i][1]-st>=.01999999 for i in adj),
            None if k==0 else x[k-1][1]-st>=.01999999,
            None if k==5 else x[k+1][1]-st>=.01999999,
            abs(q[0]-k)==1,abs(q[1]-k)==1,tuple(i>=3 for i in o))
def insert(q,j,k):
    a=list(q);a.insert(j,k);return tuple(a)
class Recovery:
    def __init__(self,seed,discover):
        old=h.Replay(seed);self.tabs={(cat,j):[defaultdict(Counter) for _ in range(9)] for cat in CATS for j in SLOTS}
        self.totals=defaultdict(Counter);self.counts=Counter()
        for date,rid,x,y,pay in discover:
            for cat in CATS:
                top=old.baseline(x,cat)[:10]
                for j in SLOTS:
                    if not missing(top,y,j):continue
                    self.counts[cat,j]+=1
                    absent=set(range(6))-{o[j] for o in top};q=pair(y,j)
                    for k in absent-set(q):
                        cand=insert(q,j,k);ok=int(k==y[j]);self.totals[cat,j][ok]+=1
                        for tab,key in zip(self.tabs[cat,j],keys(x,cand,j)):tab[key][ok]+=1
    def predict(self,x,cat,top,j):
        absent=set(range(6))-{o[j] for o in top};pairs={}
        for ix,o in enumerate(top):pairs.setdefault(pair(o,j),ix)
        candidates=[insert(q,j,k) for q in pairs for k in absent-set(q)]
        if not candidates:return top
        c=self.totals[cat,j];prior=(c[1]+1)/(sum(c.values())+2)
        def score(o):
            return math.exp(sum(math.log((tab[k][1]+30*prior)/(sum(tab[k].values())+30)) for tab,k in zip(self.tabs[cat,j],keys(x,o,j)))/9)/math.sqrt(1+pairs[pair(o,j)])
        o=sorted(candidates,key=lambda o:(-score(o),o))[0]
        assert o not in top
        return tuple(list(top[:9])+[o])
def feat(r,j):
    top=r["top"];x=r["x"];a=[v for v,st in x];st=[st for v,st in x]
    omit=set(range(6))-{o[j] for o in top};pairs=Counter(pair(o,j) for o in top)
    return (len(omit),0 in omit,any(k>=4 for k in omit),any(st[k]<=min(st) for k in omit),
      any(any(st[v]-st[k]>=.01999999 for v in (k-1,k+1) if 0<=v<6) for k in omit),
      len(pairs),max(pairs.values()),*(len({o[k] for o in top}) for k in SLOTS if k!=j),
      r["context"][0],r["context"][1],r["context"][2])
class Risk:
    def __init__(self,rs,j):
        self.j=j;self.tabs=[defaultdict(Counter) for _ in feat(rs[0],j)];self.total=Counter()
        for r in rs:
            y=int(r["events"][j]);self.total[y]+=1
            for tab,k in zip(self.tabs,feat(r,j)):tab[k][y]+=1
    def score(self,r):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        return prior*math.exp(sum(math.log((tab[k][1]+40*prior)/(sum(tab[k].values())+40)/prior) for tab,k in zip(self.tabs,feat(r,self.j)))/len(self.tabs))
def generate(hist,cut,test):
    m=h.Replay([r for r in hist if r[0]<cut]);rec=Recovery([r for r in hist if r[0]<"20261206"],[r for r in hist if "20261206"<=r[0]<cut])
    rows=[]
    for d,rid,x,y,pay in test:
        a=[v for v,st in x];st=[st for v,st in x];ctx=(b.context(x),max(a)-min(a)<10,abs(st[2]-st[3])<.01999999)
        for cat in CATS:
            top=tuple(m.baseline(x,cat)[:10])
            variants={j:rec.predict(x,cat,top,j) for j in SLOTS}
            assert all(len(set(v))==10 for v in variants.values())
            rows.append(dict(date=d,id=rid,x=x,y=y,pay=pay,cat=cat,top=top,context=ctx,
              agreement={o:sum(o in v for v in [top]+list(variants.values())) for o in top},
              hit=y in top,ref=y in top,events={j:event(top,y,j) for j in SLOTS},variants=variants,slot=-1))
    return rows,{f"{k[0]}/{k[1]+1}":v for k,v in rec.counts.items()}
def modify(r,j):
    top=r["variants"][j]
    return dict(r,hit=r["y"] in top,slot=j if top!=r["top"] else -1)
def gain(r,j):
    z=modify(r,j)
    d=int(z["hit"])-int(r["hit"])
    return d if r["cat"]=="main" else d*min(8000,r["pay"])/1000 if h.payout_target(r["cat"],r["pay"]) else 0
def metric(rows):
    a=h.metric(rows)
    if a["n"]:a.update(changes=sum(r["slot"]>=0 for r in rows),slotUses=dict(Counter(str(r["slot"]+1) for r in rows if r["slot"]>=0)),
      recovered=sum(r["hit"] and not r["ref"] for r in rows))
    return a
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early,n1=generate(hist,"20261211",[r for r in hist if "20261211"<=r[0]<"20261216"])
    test,n2=generate(hist,"20261216",[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);days=defaultdict(list);stats=defaultdict(list);daily={}
    for r in early:cal[r["cat"]].append(r)
    for r in test:days[r["date"]].append(r)
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        ranked={};risk={}
        for cat in CATS:
            fit=t.Fit(cal[cat],cat);risk[cat]={j:Risk(cal[cat],j) for j in SLOTS}
            ranked[cat]=sorted([r for r in rs if r["cat"]==cat],key=lambda r:(-fit.score(r),r["id"]))
        for k in LIMITS:
            used=set()
            for cat in CATS:
                picks=[r for r in ranked[cat] if r["id"] not in used][:k];used.update(r["id"] for r in picks)
                stats[cat,"baseline",k].extend(picks)
                def prob(r,j):return risk[cat][j].score(r)
                best={r["id"]:max(SLOTS,key=lambda j:(prob(r,j),-j)) for r in picks}
                for n in (1,3):
                    fixed=FIXED[cat]
                    chosen={r["id"] for r in sorted(picks,key=lambda r:(-prob(r,fixed),r["id"]))[:n]}
                    stats[cat,f"fixed{n}",k].extend(modify(r,fixed) if r["id"] in chosen else r for r in picks)
                    adaptive={r["id"] for r in sorted(picks,key=lambda r:(-prob(r,best[r["id"]]),r["id"]))[:n]}
                    stats[cat,f"adaptive{n}",k].extend(modify(r,best[r["id"]]) if r["id"] in adaptive else r for r in picks)
                # Prior-only mean gain gate by slot, shrink toward zero. No same-day labels.
                gains={j:sum(gain(r,j) for r in cal[cat])/(len(cal[cat])+50) for j in SLOTS}
                allowed=[j for j in SLOTS if gains[j]>(.005 if cat=="main" else .01)]
                candidates=sorted(picks,key=lambda r:(-max((prob(r,j) for j in allowed),default=0),r["id"]))
                chosen={r["id"]:max(allowed,key=lambda j:(prob(r,j),-j)) for r in candidates[:3]} if allowed else {}
                stats[cat,"gain_gate3",k].extend(modify(r,chosen[r["id"]]) if r["id"] in chosen else r for r in picks)
        for r in rs:cal[r["cat"]].append(r)
    report=dict(scope="Previously explored Dec16–26. All categories and slots use prior missed-slot-only replacement models trained Dec6–15 (early Dec6–10), baseline trained through Dec15, prior-day risk and score fit. Matched disjoint baseline selection priority main>hole>rough; preserve original two other slots and replace only one distinct candidate; fixed10 orders. Fixed policy main1/hole2/rough3, dynamic max missing-slot risk, prior paired mean gain gate. No current payout/result/course/tilt/exhibition. No deployment.",earlyTraining=n1,lateTraining=n2,results={})
    for key,rs in stats.items():
        a=metric(rs);report["results"]["/".join(map(str,key))]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        if key[-1] in (10,20):print(*key,a["n"],a["hit"],a["targetHits"],round(a["returnIndex"],1),round(a["returnIndexExLargest"],1),a["changes"],a["gained"],a["lost"],a["slotUses"])
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
