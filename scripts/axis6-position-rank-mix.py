"""Reallocate ten unique orders among the user's overlapping rank bands."""
import sys,json,math,importlib.util
from pathlib import Path
from collections import defaultdict,Counter
spec=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-four-boat.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
BANDS=(range(1,11),range(4,14),range(10,20))
ALLOCATIONS=((10,0,0),(9,1,0),(9,0,1),(8,1,1),(7,2,1),(7,1,2),(6,3,1),(6,2,2),(5,3,2),(5,2,3),(4,3,3),(3,4,3),(2,4,4),(0,5,5))
CUT=0.7184663031762197
def picks(alloc):
    seen=[]
    for band,n in zip(BANDS,alloc):
        if not n:continue
        added=[]
        for rank in band:
            if rank not in seen:
                seen.append(rank);added.append(rank)
                if len(added)==n:break
        if len(added)!=n:return None
    assert len(seen)==len(set(seen))==10
    return tuple(seen)
def get_rows(train,test):
    predict=base.fit(train);rows=[]
    for v in test:
        _,q=predict(v)
        weight={o:math.prod(q[i][j] for j,i in enumerate(o))*sum(math.prod(q[i][j+3] for j,i in enumerate(rest)) for rest in base.REST[o]) for o in base.TRIPLES}
        ranked=sorted(base.TRIPLES,key=lambda o:-weight[o])
        actual=tuple(next(i for i in range(6) if v[i]['finish']==j) for j in (1,2,3))
        rows.append(dict(date=v[0]['date'],id=v[0]['raceId'],mass=sum(weight[o] for o in ranked[:10])/sum(weight.values()),rank=1+ranked.index(actual)))
    return rows
def select(rows,mode):
    by=defaultdict(list)
    for r in rows:by[r['date']].append(r)
    if mode=='all':return rows
    selected=[]
    for v in by.values():
        v=sorted(v,key=lambda r:(-r['mass'],r['id']))
        count=20 if mode=='top20' else max(10,sum(r['mass']>=CUT for r in v))
        selected.extend(v[:count])
    return selected
def main():
    rs=base.races(sys.argv[1]);report={}
    for name,start,end in [('early','20261211','20261216'),('late','20261216','99999999')]:
        tr=[v for v in rs if v[0]['date']<start];te=[v for v in rs if start<=v[0]['date']<end]
        rows=get_rows(tr,te);report[name]={}
        for mode in ('all','top20','floor10'):
            selected=select(rows,mode);results={}
            for alloc in ALLOCATIONS:
                ranks=picks(alloc)
                if ranks is None:continue
                hits=sum(r['rank'] in ranks for r in selected)
                gain=sum(r['rank'] in ranks and r['rank']>10 for r in selected)
                loss=sum(r['rank'] not in ranks and r['rank']<=10 for r in selected)
                results['+'.join(map(str,alloc))]=dict(ranks=ranks,n=len(selected),hit=hits,rate=100*hits/len(selected),gain=gain,loss=loss)
            report[name][mode]=results
    assert report['late']['top20']['10+0+0']['hit']==129
    assert report['late']['floor10']['10+0+0']['hit']==78
    assert report['early']['top20']['10+0+0']['hit']==61
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
    for mode in ('top20','floor10','all'):
        print(mode)
        for k,r in report['late'][mode].items():
            print(k,r['ranks'], report['early'][mode][k]['hit'],r['hit'],r['n'],round(r['rate'],1),r['gain'],r['loss'])
if __name__=='__main__':main()
