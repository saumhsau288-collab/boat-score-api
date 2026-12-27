"""Prior-date difficulty model: one-position coverage, pair coverage and single-slot omissions.
Research only, fixed ten original orders and independent race ranking per target.
"""
import importlib.util,json,math,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("h",Path(__file__).with_name("axis6-hypothesis-order-replay.py"))
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
b=h.b
CATS=("main","hole","rough")
PAIRS=((0,1),(0,2),(1,2))
EVENTS=("first","second","third","pair12","pair13","pair23","miss1","miss2","miss3")
def generate(train,test):
    model=h.Replay(train)
    out=[]
    for date,rid,x,y,pay in test:
        for cat in CATS:
            top=tuple(model.baseline(x,cat)[:10])
            cols=[Counter(o[j] for o in top) for j in range(3)]
            pairs=[Counter((o[j],o[k]) for o in top) for j,k in PAIRS]
            a=[q for q,st in x];st=[st for q,st in x];rank=sorted(range(6),key=lambda k:(-a[k],k))
            cov=[y[j] in cols[j] for j in range(3)]
            pc=[(y[j],y[k]) in p for (j,k),p in zip(PAIRS,pairs)]
            ev=dict(zip(EVENTS,(*cov,*pc,pc[2] and not cov[0],pc[1] and not cov[1],pc[0] and not cov[2])))
            # Conditional target features: forecast shape & ability/ST context only.
            common=(b.context(x),max(a)-min(a)<10,0 in rank[:2],any(k>=4 for k in rank[:2]))
            fs={}
            for j,name in enumerate(EVENTS[:3]):
                c=cols[j];fs[name]=common+(len(c),max(c.values()),c.get(0,0)>=5,sum(v for k,v in c.items() if k>=3)>=5,
                    any(k not in c and st[k]<=min(st) for k in range(6)))
            for n,((j,k),p) in enumerate(zip(PAIRS,pairs)):
                fs[EVENTS[3+n]]=common+(len(p),max(p.values()),len(cols[j]),len(cols[k]),max(cols[j].values()),max(cols[k].values()))
            for j,name in enumerate(EVENTS[6:]):
                other=[k for k in range(3) if k!=j];pair=pairs[PAIRS.index(tuple(other))]
                omitted=set(range(6))-set(cols[j])
                fs[name]=common+(len(omitted),0 in omitted,any(k>=4 for k in omitted),any(st[k]<=min(st) for k in omitted),
                     any(any(st[l]-st[k]>=.01999999 for l in (k-1,k+1) if 0<=l<6) for k in omitted),len(pair),max(pair.values()))
            out.append(dict(cat=cat,date=date,id=rid,pay=pay,hit=y in top,events=ev,features=fs))
    return out
class Fit:
    def __init__(self,rows,event):
        self.event=event;self.total=Counter();self.tabs=[defaultdict(Counter) for _ in rows[0]["features"][event]]
        for r in rows:
            y=int(r["events"][event]);self.total[y]+=1
            for tab,k in zip(self.tabs,r["features"][event]):tab[k][y]+=1
    def score(self,r):
        prior=(self.total[1]+1)/(sum(self.total.values())+2)
        vals=[]
        for t,k in zip(self.tabs,r["features"][self.event]):
            c=t[k];v=(c[1]+40*prior)/(sum(c.values())+40)
            vals.append(math.log(v/prior))
        return prior*math.exp(sum(vals)/len(vals))
def metric(rows):
    if not rows:return dict(n=0)
    n=len(rows);ret=[r["pay"] for r in rows if r["hit"]]
    return dict(n=n,hit=sum(r["hit"] for r in rows),hitRate=100*sum(r["hit"] for r in rows)/n,
       returnIndex=100*sum(ret)/(1000*n),eventCounts={e:sum(r["events"][e] for r in rows) for e in EVENTS},
       eventRates={e:100*sum(r["events"][e] for r in rows)/n for e in EVENTS})
def main():
    hist,_=b.load(sys.argv[1]);fresh,_=b.load(sys.argv[2])
    early=generate([r for r in hist if r[0]<"20261211"],[r for r in hist if "20261211"<=r[0]<"20261216"])
    test=generate([r for r in hist if r[0]<"20261216"],[r for r in hist if r[0]>="20261216"]+fresh)
    cal=defaultdict(list);days=defaultdict(list);stats=defaultdict(list)
    for r in early:cal[r["cat"]].append(r)
    for r in test:days[r["date"]].append(r)
    for date,rs in sorted(days.items()):
        assert all(r["date"]<date for rows in cal.values() for r in rows)
        for cat in CATS:
            sub=[r for r in rs if r["cat"]==cat]
            for event in EVENTS:
                fit=Fit(cal[cat],event);rank=sorted(sub,key=lambda r:(-fit.score(r),r["id"]))
                for k in (10,15,20):stats[cat,event,k].extend(rank[:k])
            cal[cat].extend(sub)
    report=dict(scope="Previously explored verified Dec16–26. Fixed category orders trained through Dec15; prior-date calibration early Dec11–15 + earlier test days. Pre-race ability/mean ST and forecast coverage; actual finish used only as historical label. Pair means pair in same candidate ticket, not marginal coverage. Miss slot means other pair exists but actual slot absent from all ten. Independent selectors per event, no payout/result in current ranking. Event coverage not actual two-way bet profitability. No deployment.",all={cat:metric([r for r in test if r["cat"]==cat]) for cat in CATS},selected={})
    for cat,a in report["all"].items():print("ALL",cat,a["n"],a["hit"],{e:round(v,1) for e,v in a["eventRates"].items()})
    for (cat,event,k),rs in stats.items():
        a=metric(rs)
        report["selected"][f"{cat}/{event}/{k}"]={"all":a,"dec26":metric([r for r in rs if r["date"]=="20261226"])}
        if k in (10,20):print(cat,event,k,a["n"],a["eventCounts"][event],round(a["eventRates"][event],1),a["hit"],round(a["returnIndex"],1))
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
