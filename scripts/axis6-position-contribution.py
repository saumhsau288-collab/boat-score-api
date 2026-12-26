"""Ablate lower-place factors and measure exact position/pair prediction on held-out dates."""
import sys,json,math,itertools,importlib.util
from pathlib import Path
from collections import defaultdict,Counter

# Reuse the previous tested estimator, without changing its training inputs.
base_path=Path(__file__).with_name('axis6-position-four-boat.py')
spec=importlib.util.spec_from_file_location('four_boat',base_path)
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
R=range(6)
MASKS=[(),(3,),(4,),(5,),(3,4),(3,5),(4,5),(3,4,5)]
def label(m):return '+'.join(str(j+1) for j in m) or 'none'
FULL=list(itertools.permutations(R))
PAIRS=[(0,1),(0,2),(1,2)]
def run(train,test):
    predict=base.fit(train);out=defaultdict(lambda:defaultdict(Counter))
    for v in test:
        p,q=predict(v);actual=tuple(next(i for i in R if v[i]['finish']==j+1) for j in R)
        kind='mixed' if max(x['ability'] for x in v)-min(x['ability'] for x in v)<10 else 'spread'
        # Coherent mass over all 720 assignments; each boat appears once.
        marginal=[[0.]*6 for _ in R];pair_mass={ij:Counter() for ij in PAIRS}
        for order in FULL:
            mass=math.prod(q[i][j] for j,i in enumerate(order))
            for j,i in enumerate(order):marginal[j][i]+=mass
            for ij,c in pair_mass.items():c[tuple(order[j] for j in ij)]+=mass
        full_map=max(FULL,key=lambda o:math.prod(q[i][j] for j,i in enumerate(o)))
        for scope in ('all',kind):
            st=out[scope]['positions'];st['n']+=1
            for j in R:
                st['base_'+str(j+1)]+=max(R,key=lambda i:p[i][j])==actual[j]
                st['raw_'+str(j+1)]+=max(R,key=lambda i:q[i][j])==actual[j]
                st['joint_'+str(j+1)]+=max(R,key=lambda i:marginal[j][i])==actual[j]
                st['map_'+str(j+1)]+=full_map[j]==actual[j]
            for ij,c in pair_mass.items():
                k=''.join(str(j+1) for j in ij);t=tuple(actual[j] for j in ij)
                ordered=sorted(c,key=lambda o:-c[o])
                st['pair_'+k]+=ordered[0]==t;st['pair_top3_'+k]+=t in ordered[:3]
        upper={o:math.prod(q[i][j] for j,i in enumerate(o)) for o in base.TRIPLES}
        results={}
        for m in MASKS:
            scores={o:upper[o]*sum(math.prod(q[rest[j-3]][j] for j in m) for rest in base.REST[o]) for o in base.TRIPLES}
            ranked=sorted(base.TRIPLES,key=lambda o:-scores[o])
            results[label(m)]=actual[:3] in ranked[:10]
        for scope in ('all',kind):
            for k,hit in results.items():
                st=out[scope][k];st['n']+=1;st['hit']+=hit;st['gain']+=hit and not results['4+5+6'];st['loss']+=not hit and results['4+5+6']
    return out
def main():
    rs=base.races(sys.argv[1]);report={}
    for name,start,end in [('early','20261211','20261216'),('late','20261216','99999999')]:
        train=[v for v in rs if v[0]['date']<start];test=[v for v in rs if start<=v[0]['date']<end]
        report[name]={'train':len(train),'test':len(test),'stats':run(train,test)}
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
    for k,v in report.items():print(k,json.dumps(v['stats']['all']))
if __name__=='__main__':main()
