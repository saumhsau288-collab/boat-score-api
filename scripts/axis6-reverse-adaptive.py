import json,sys,itertools,math
from collections import defaultdict,Counter
g=defaultdict(list)
for r in json.load(open(sys.argv[1])):g[(r['date'],r['raceId'])].append(r)
rs=[sorted(v,key=lambda x:x['boat']) for v in g.values() if len(v)==6 and all(x.get('verified') and isinstance(x.get('ability'),(int,float)) and math.isfinite(x['ability']) and isinstance(x.get('averageST'),(int,float)) and math.isfinite(x['averageST']) for x in v) and {x['finish'] for x in v}==set(range(1,7)) and {x['boat'] for x in v}==set(range(1,7))]
def key(v,i):
 x=v[i];return (i, sum(y['ability']>x['ability'] for y in v),sum(y['averageST']<x['averageST'] for y in v[i//3*3:i//3*3+3]))
def run(train,test):
 t=defaultdict(Counter);b=defaultdict(Counter)
 for v in train:
  for i,x in enumerate(v):t[key(v,i)][x['finish']]+=1;b[i][x['finish']]+=1
 out=defaultdict(Counter)
 for v in test:
  p=[]
  for i in range(6):
   c=t[key(v,i)];q=b[i];p.append([(c[j]+20*(q[j]+1)/(sum(q.values())+6))/(sum(c.values())+20) for j in range(1,7)])
  actual=tuple(next(i for i,x in enumerate(v) if x['finish']==j) for j in (1,2,3))
  a=sorted(range(6),key=lambda i:v[i]['ability'])[:2]
  six=max(range(6),key=lambda i:p[i][5]);five=max((i for i in range(6) if i!=six),key=lambda i:p[i][4])
  c=sorted(range(6),key=lambda i:sum(p[i][:3]))[:2]
  modes=[('baseline',[]),('six_only',[six]),('reverse',[six,five])]
  for threshold in (.15,.20,.25,.30,.35,.40):
   modes.append(('adaptive_'+str(threshold),[i for i in c if sum(p[i][:3])<=threshold]))
  for name,excluded in modes:
   pool=[i for i in range(6) if i not in excluded]
   orders=sorted(itertools.permutations(pool,3),key=lambda o:-math.prod(p[i][j] for j,i in enumerate(o)))
   z=out[name];z['n']+=1;z['excluded']+=len(excluded);z['fourBoat']+=len(excluded)==2;z['fiveBoat']+=len(excluded)==1;z['coverage']+=set(actual)<=set(pool);z['hit10']+=actual in orders[:10]
   if excluded:z['bothBottom2']+=all(v[i]['finish']>=5 for i in excluded)
   if name=='reverse':z['six']+=v[six]['finish']==6;z['five']+=v[five]['finish']==5
 return out
report={ 'early':run([v for v in rs if v[0]['date']<'20261211'],[v for v in rs if '20261211'<=v[0]['date']<'20261216']), 'late':run([v for v in rs if v[0]['date']<'20261216'],[v for v in rs if v[0]['date']>='20261216'])}
assert all(report.values())
json.dump(report,open(sys.argv[2],'w'));print('REVERSE_REPORT',json.dumps(report))
