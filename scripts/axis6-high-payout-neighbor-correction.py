"""Exploratory neighbor and 3/4 boundary correction for high-payout sequential orders.
Run: python3 scripts/axis6-high-payout-neighbor-correction.py input.json output.json
"""
import importlib.util, math,json,sys
from collections import Counter,defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("joint",Path(__file__).with_name("axis6-high-payout-joint-order.py"))
joint=importlib.util.module_from_spec(spec);spec.loader.exec_module(joint)
base=joint.base
THRESHOLD=4000
MODES={"baseline":("none",0,(0,1,2))}
for side in ("st","ability","both","boundary"):
    for slots,positions in (("all",(0,1,2)),("first",(0,)),("second_third",(1,2))):
        for w in (.5,1.):
            MODES[f"{side}_{slots}_{w:g}"]=(side,w,positions)

def diff(a,b,t):
    d=round(a-b,6)
    return 1 if d>=t else -1 if d<=-t else 0

def key(x,i):
    return base.keys(x,i)[2] # boat, group ability rank, count at or above

def near_key(x,i,j,mode):
    a,s=x[i]; b,t=x[j]
    return key(x,i)+(j-i,)+( (diff(t,s,.02),) if mode=="st" else (diff(a,b,5),) if mode=="ability" else (diff(t,s,.02),diff(a,b,5)) )

def neighbors(i):
    return [j for j in (i-1,i+1) if 0<=j<6]

def log_ratios(model,x,i,slot,side):
    p=base.smooth(model.slot[key(x,i)],model.global_p)
    if side=="boundary":
        js=[3] if i==2 else [2] if i==3 else []
        mode="both"
    else:
        js=neighbors(i);mode=side
    if not js:return 0.
    vals=[]
    for j in js:
        near=base.smooth(model.near[mode][near_key(x,i,j,mode)],p)
        vals.append(math.log(near[slot]/p[slot]))
    return sum(vals)/len(vals)

class Corrected:
    def __init__(self,train):
        high=[r for r in train if r[4]>=THRESHOLD]
        self.joint=joint.Joint(high,base.Model(train))
        self.slot=defaultdict(Counter);self.near={k:defaultdict(Counter) for k in ("st","ability","both")}
        g=Counter()
        for _,_,x,y,pay in high:
            for i in range(6):
                slot=y.index(i) if i in y else 3
                g[slot]+=1;self.slot[key(x,i)][slot]+=1
                for j in neighbors(i):
                    for k,t in self.near.items():t[near_key(x,i,j,k)][slot]+=1
        self.global_p=base.smooth(g,[.25]*4)
    def predict(self,x):
        m=self.joint
        ps=[[.75*v+.25*w for v,w in zip(m.model.probs(x,i,"group"),m.prior.probs(x,i,"group"))] for i in range(6)]
        c=base.context(x)
        def next_probs(prefix,j):
            allowed=[i for i in range(6) if i not in prefix]
            z=sum(ps[i][j] for i in allowed);p={i:ps[i][j]/z for i in allowed}
            if j:
                t=m.next[prefix];n=sum(t.values());p={i:(t[i]+30*p[i])/(n+30) for i in allowed}
                t=m.next_context[(c,prefix)];n=sum(t.values());p={i:(t[i]+20*p[i])/(n+20) for i in allowed}
            return p
        prefixes={():next_probs((),0)}
        for o in base.ORDERS:
            for j in (1,2):
                if o[:j] not in prefixes:prefixes[o[:j]]=next_probs(o[:j],j)
        seq={o:math.prod(prefixes[o[:j]][i] for j,i in enumerate(o)) for o in base.ORDERS}
        corr={k:[[log_ratios(self,x,i,j,k) for i in range(6)] for j in range(3)] for k in ("st","ability","both","boundary")}
        ranks={}
        for name,(side,w,slots) in MODES.items():
            if not w:
                ranks[name]=sorted(base.ORDERS,key=lambda o:(-seq[o],o))[:10]
            else:
                ranks[name]=sorted(base.ORDERS,key=lambda o:(-seq[o]*math.exp(w*sum(corr[side][j][o[j]] for j in slots)),o))[:10]
        assert tuple(ranks["baseline"])==m.predict(x)["sequential"]
        return ranks

def profiles(x):
    a=[v for v,s in x];s=[s for v,s in x]
    ds=min(s[:3])-min(s[3:])
    return ("similar_st" if abs(ds)<=.02000001 else "different_st",
            "corner_ability_"+str(diff(a[3],a[2],5)),
            "corner_st_"+str(diff(s[2],s[3],.02)),
            "adjacent_tight_"+str(sum(abs(s[i]-s[i+1])<=.02000001 for i in range(5))>=3))

def update(c,hit,ref,pay):
    c.update(n=1,hit10=int(hit),high4000Hit=int(hit and pay>=4000),high8000Hit=int(hit and pay>=8000),
             highGained=int(hit and not ref and pay>=4000),highLost=int(ref and not hit and pay>=4000),returned=pay if hit else 0)

def summarize(c):
    return dict(c,hitRate=100*c["hit10"]/c["n"],returnIndex=100*c["returned"]/(1000*c["n"]))

def run(train,test):
    model=Corrected(train)
    stats=defaultdict(lambda:defaultdict(Counter))
    for d,rid,x,y,pay in test:
        tops=model.predict(x);ref=y in tops["baseline"];p=profiles(x)
        for name,orders in tops.items():
            assert len(set(orders))==10
            for k in ("all",p[0],*(p[0]+":"+v for v in p[1:])):
                update(stats[name][k],y in orders,ref,pay)
    return dict(train=len(train),test=len(test),modes={m:{k:summarize(c) for k,c in ss.items()} for m,ss in stats.items()})

def main():
    races,excluded=base.load(sys.argv[1])
    early=run([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=run([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    selected={target:max(MODES,key=lambda m:early["modes"][m]["similar_st"][target]) for target in ("high4000Hit","high8000Hit","hit10")}
    report=dict(scope="Exploratory same reused date split; no payout, actual course, tilt or result enters prediction. Ability and mean ST only; course=boat assumption, 4 corner. No race selection. Fixed ten unique orders. Historical feature availability unverified. Earlier mode selection for similar ST group, late not independent.",valid=len(races),excluded=excluded,earlySelected=selected,early=early,late=late)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
