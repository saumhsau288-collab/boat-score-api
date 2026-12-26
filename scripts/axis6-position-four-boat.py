import json,sys,math,itertools
from collections import Counter,defaultdict
from pathlib import Path
R=range(6)
TRIPLES=list(itertools.permutations(R,3))
PAIRS=list(itertools.combinations(R,2))
REST={o:list(itertools.permutations([i for i in R if i not in o])) for o in TRIPLES}

def races(path):
    g=defaultdict(list)
    for x in json.load(open(path)):g[x['date'],x['raceId']].append(x)
    return [sorted(v,key=lambda x:x['boat']) for v in g.values() if len(v)==6 and {x['boat'] for x in v}==set(range(1,7)) and {x['finish'] for x in v}==set(range(1,7)) and all(x.get('verified') and all(isinstance(x.get(k),(int,float)) and math.isfinite(x[k]) for k in ('ability','averageST')) for x in v)]
def key(v,i):
    x=v[i];return i,sum(y['ability']>x['ability'] for y in v),sum(y['averageST']<x['averageST'] for y in v[i//3*3:i//3*3+3])
def poskey(v,i,j):
    x=v[i];a=x['ability'];st=x['averageST'];ar=sum(y['ability']>a for y in v);sr=sum(y['averageST']<st for y in v)
    inner=v[max(0,i-1)];outer=v[min(5,i+1)]
    features=[(ar,),(ar,int(a>=inner['ability']),int(a>=outer['ability'])),(ar//2,sr//2),(ar//2,int(sr>=3)),(ar,sr//2),(ar,sr,int(i>0 and st-inner['averageST']>=.02))]
    return i,j,*features[j]
def fit(train):
    t=defaultdict(Counter);b=defaultdict(Counter);pos=defaultdict(Counter);pooled=defaultdict(Counter)
    for v in train:
        for i,x in enumerate(v):
            t[key(v,i)][x['finish']]+=1;b[i][x['finish']]+=1
            pooled[i,key(v,i)[1]//2][x['finish']]+=1
            for j in R:pos[poskey(v,i,j)][int(x['finish']==j+1)]+=1
    def predict(v):
        p=[];q=[]
        for i in R:
            c=t[key(v,i)];prior=b[i];p.append([(c[j]+20*(prior[j]+1)/(sum(prior.values())+6))/(sum(c.values())+20) for j in range(1,7)])
            d=pooled[i,key(v,i)[1]//2];row=[]
            for j in R:
                c=pos[poskey(v,i,j)]
                pj=(c[1]+20*p[i][j])/(sum(c.values())+20)
                row.append((d[j+1]+50*pj)/(sum(d.values())+50))
            q.append(row)
        return p,q
    return predict
def run(train,test):
    predict=fit(train);out=defaultdict(lambda:defaultdict(Counter))
    for v in test:
        p,q=predict(v)
        actual=tuple(next(i for i in R if v[i]['finish']==j) for j in (1,2,3))
        old=sorted(TRIPLES,key=lambda o:-math.prod(p[i][j] for j,i in enumerate(o)))
        upper={o:math.prod(q[i][j] for j,i in enumerate(o)) for o in TRIPLES}
        lower={o:sum(math.prod(q[i][j+3] for j,i in enumerate(rest)) for rest in REST[o]) for o in TRIPLES}
        weight={o:upper[o]*lower[o] for o in TRIPLES}
        ranked=sorted(TRIPLES,key=lambda o:-weight[o]);total=sum(weight.values())
        # All mass scores use the same six-place model, not actual finish.
        miss={i:sum(weight[o] for o in TRIPLES if i not in o)/total for i in R}
        safe={pair:sum(weight[o] for o in TRIPLES if not set(pair).intersection(o))/total for pair in PAIRS}
        # Joint 5th/6th posterior, summed over all orders of the remaining boats.
        bottom=Counter()
        for o in TRIPLES:
            for rest in REST[o]:
                bottom[tuple(sorted(rest[1:]))]+=upper[o]*math.prod(q[i][j+3] for j,i in enumerate(rest))
        six=max(R,key=lambda i:q[i][5])
        five=max((i for i in R if i!=six),key=lambda i:q[i][4])
        joint=max(PAIRS,key=lambda pair:bottom[pair]);safe_pair=max(PAIRS,key=lambda pair:safe[pair]);one=max(R,key=lambda i:miss[i])
        # Optimize retained model mass of just 10 triples within a four-boat pool.
        ticket_mass=lambda pair:sum(weight[o] for o in [o for o in ranked if not set(pair).intersection(o)][:10])
        best10=max(PAIRS,key=ticket_mass)
        options={'baseline':(old,()),'pooled_6':(ranked,()),'sequential_5_6':(ranked,(six,five)), 'joint_5_6':(ranked,joint),'max_podium_coverage':(ranked,safe_pair),'max_10_mass':(ranked,best10),'one_exclusion':(ranked,(one,))}
        for threshold in (.5,.6,.7,.8):
            excluded=safe_pair if safe[safe_pair]>=threshold else ((one,) if miss[one]>=threshold else ())
            options['adaptive_'+str(threshold)]=(ranked,excluded)
        kind='mixed' if max(x['ability'] for x in v)-min(x['ability'] for x in v)<10 else 'spread'
        for name,(r,excluded) in options.items():
            picks=[o for o in r if not set(excluded).intersection(o)][:10]
            assert len(picks)==len(set(picks))==10
            for label in ('all',kind):
                z=out[label][name];z['n']+=1;z['hit']+=actual in picks;z['coverage']+=not set(excluded).intersection(actual);z['four']+=len(excluded)==2;z['five']+=len(excluded)==1
                z['gain']+=actual in picks and actual not in ranked[:10];z['loss']+=actual not in picks and actual in ranked[:10]
                if len(excluded)==2:z['both_bottom2']+=all(v[i]['finish']>=5 for i in excluded)
    return out

def main():
    rs=races(sys.argv[1]);report={}
    for name,start,end in [('early','20261211','20261216'),('late','20261216','99999999')]:
        train=[v for v in rs if v[0]['date']<start];test=[v for v in rs if start<=v[0]['date']<end]
        assert train and test
        report[name]={'train':len(train),'test':len(test),'stats':run(train,test)}
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2))
    for split,s in report.items():
        print(split,s['train'],s['test'])
        for k,v in s['stats']['all'].items():
            print(k,dict(v),f"{100*v['hit']/v['n']:.2f}%")
if __name__=='__main__':main()
