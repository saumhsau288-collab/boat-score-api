"""Research-only high-payout joint-order models; no result fields enter predict.
Run: python3 scripts/axis6-high-payout-joint-order.py input.json output.json
"""
import importlib.util, itertools, json, math, sys
from collections import Counter, defaultdict
from pathlib import Path

spec=importlib.util.spec_from_file_location("base",Path(__file__).with_name("axis6-high-payout-model-replay.py"))
base=importlib.util.module_from_spec(spec); spec.loader.exec_module(base)
ORDERS=base.ORDERS
THRESHOLDS=(4000,6000,8000)
PATTERNS=list(itertools.product((False,True),repeat=3))
MODES=("marginal","pattern_normalized","sequential","sequential_pattern","sequential_context_pattern")
def pattern(o): return tuple(i>=3 for i in o)
def extra_context(x):
    a=[v for v,s in x]; s=[s for v,s in x]
    return base.context(x)+(max(a)-min(a)>=10,a[3]-a[2]>=5,s[2]-s[3]>.02)

class Joint:
    def __init__(self,samples,prior):
        self.model=base.Model(samples); self.prior=prior
        self.pattern_all=Counter(); self.pattern_context=defaultdict(Counter); self.pattern_extra=defaultdict(Counter)
        self.next=defaultdict(Counter); self.next_context=defaultdict(Counter)
        for _,_,x,y,pay in samples:
            pat=pattern(y); c=base.context(x)
            self.pattern_all[pat]+=1; self.pattern_context[c][pat]+=1; self.pattern_extra[extra_context(x)][pat]+=1
            for j in (1,2):
                self.next[y[:j]][y[j]]+=1
                self.next_context[(c,y[:j])][y[j]]+=1
    def predict(self,x):
        # All model input is strictly a tuple of six (ability, averageST) pairs.
        ps=[[.75*v+.25*w for v,w in zip(self.model.probs(x,i,"group"),self.prior.probs(x,i,"group"))] for i in range(6)]
        context=base.context(x); c=self.model.patterns[context]
        marginal={o:math.prod(ps[i][j] for j,i in enumerate(o)) for o in ORDERS}
        def next_probs(prefix,j):
            allowed=[i for i in range(6) if i not in prefix]
            z=sum(ps[i][j] for i in allowed)
            p={i:ps[i][j]/z for i in allowed}
            if j:
                t=self.next[prefix]; n=sum(t.values())
                p={i:(t[i]+30*p[i])/(n+30) for i in allowed}
                t=self.next_context[(context,prefix)]; n=sum(t.values())
                p={i:(t[i]+20*p[i])/(n+20) for i in allowed}
            return p
        prefixes={():next_probs((),0)}
        for o in ORDERS:
            for j in (1,2):
                if o[:j] not in prefixes: prefixes[o[:j]]=next_probs(o[:j],j)
        seq={o:math.prod(prefixes[o[:j]][i] for j,i in enumerate(o)) for o in ORDERS}
        global_pat={p:(self.pattern_all[p]+5)/(sum(self.pattern_all.values())+40) for p in PATTERNS}
        h=self.pattern_context[context]; n=sum(h.values())
        pat_c={p:(h[p]+30*global_pat[p])/(n+30) for p in PATTERNS}
        h=self.pattern_extra[extra_context(x)]; n=sum(h.values())
        pat_e={p:(h[p]+30*pat_c[p])/(n+30) for p in PATTERNS}
        def rescale(dist,pattern_prior):
            mass=Counter()
            for o,v in dist.items(): mass[pattern(o)]+=v
            total=sum(mass.values())
            # Blend explicitly estimated pattern probability with the implicit probability
            # of the order scores; within each pattern preserve relative probabilities.
            return {o:v/mass[pattern(o)]*(.5*pattern_prior[pattern(o)]+.5*mass[pattern(o)]/total) for o,v in dist.items()}
        dists={"marginal":{o:v*math.sqrt((c[pattern(o)]+5)/(sum(c.values())+40)) for o,v in marginal.items()},
               "pattern_normalized":rescale(marginal,pat_c),
               "sequential":seq,"sequential_pattern":rescale(seq,pat_c),
               "sequential_context_pattern":rescale(seq,pat_e)}
        # Original baseline, exact scoring/tie-breaking from existing code.
        rankings={m:sorted(ORDERS,key=lambda o:(-v[o],o)) for m,v in dists.items()}
        rankings["marginal"] = self.model.predict(x,"group",self.prior)
        return {m:tuple(o[:10]) for m,o in rankings.items()}

def accum(c,hit,pay,top,actual):
    c.update(n=1,hit10=int(hit),payout=pay if hit else 0,
             high4000Hit=int(hit and pay>=4000),high8000Hit=int(hit and pay>=8000),
             firstHit=int(top[0]==actual[0]),secondHit=int(top[1]==actual[1]),thirdHit=int(top[2]==actual[2]),
             patternHit=int(pattern(top)==pattern(actual)))

def summarize(c):
    n=c["n"]
    return dict(c,hitRate=100*c["hit10"]/n,returnIndex=100*c["payout"]/(1000*n))

def run(train,test):
    prior=base.Model(train); models={t:Joint([r for r in train if r[4]>=t],prior) for t in THRESHOLDS}
    stats=defaultdict(lambda:defaultdict(Counter))
    for date,rid,x,y,pay in test:
        band=base.BANDS[sum(pay>=t for t in base.THRESHOLDS)]
        for t,model in models.items():
            preds=model.predict(x)
            assert all(len(set(v))==10 for v in preds.values())
            for mode,top in preds.items():
                name=f"{t}_{mode}"
                for key in ("all",band):
                    accum(stats[name][key],y in top,pay,top[0],y)
    return {"train":len(train),"test":len(test),"models":{m:{b:summarize(c) for b,c in v.items()} for m,v in stats.items()}}

def main():
    races,exclusions=base.load(sys.argv[1])
    early=run([r for r in races if r[0]<"20261211"],[r for r in races if "20261211"<=r[0]<"20261216"])
    late=run([r for r in races if r[0]<"20261216"],[r for r in races if "20261216"<=r[0]<"20261226"])
    selected={k:max(early["models"],key=lambda m:early["models"][m]["all"][k]) for k in ("high4000Hit","high8000Hit")}
    report=dict(scope="Same exploratory chronology as previous replays; historical feature availability unverified; no current payout/result in scoring; actual prior slot only used as training label; prediction conditions on candidate prefixes. All eligible races, 10 unique orders per model; no race selection or deployment.",valid=len(races),excluded=exclusions,earlySelected=selected,early=early,late=late)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
if __name__=="__main__":main()
