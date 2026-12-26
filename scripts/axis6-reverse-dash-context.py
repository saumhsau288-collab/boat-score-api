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
  for name,w,scope,mask in [('baseline',0,'all',(0,1,2))]+[(f'{scope}_{mask}_{w}',w,scope,mask) for w in (.5,1.) for scope in ('56','strong4','weak4','fast4','slow4','close56','gap56','slow56','fast56') for mask in ((2,),)]:
   excluded=[]
   pool=[i for i in range(6) if i not in excluded]
   orders=sorted(itertools.permutations(pool,3),key=lambda o:-(sum(math.log(p[i][j]) for j,i in enumerate(o))-w*sum((p[i][5] if j in mask and (scope=='all' or (scope=='slow' and i<3) or (i>=4 and (scope=='56' or (scope=='strong4' and v[3]['ability']>=max(v[4]['ability'],v[5]['ability'])) or (scope=='weak4' and v[3]['ability']<min(v[4]['ability'],v[5]['ability'])) or (scope=='fast4' and v[3]['averageST']<=min(v[4]['averageST'],v[5]['averageST'])) or (scope=='slow4' and v[3]['averageST']>=max(v[4]['averageST'],v[5]['averageST'])) or (scope=='close56' and abs(v[4]['ability']-v[5]['ability'])<=3) or (scope=='gap56' and abs(v[4]['ability']-v[5]['ability'])>3) or (scope=='slow56' and v[i]['averageST']-v[i-1]['averageST']>=.02) or (scope=='fast56' and v[i-1]['averageST']-v[i]['averageST']>=.02)))) else 0) for j,i in enumerate(o))))
   kind='mixed' if max(x['ability'] for x in v)-min(x['ability'] for x in v)<10 else 'spread'
   for label in (name,kind+':'+name):
    z=out[label];z['n']+=1;z['hit10']+=actual in orders[:10]
   if excluded:z['bothBottom2']+=all(v[i]['finish']>=5 for i in excluded)
   if name=='reverse':z['six']+=v[six]['finish']==6;z['five']+=v[five]['finish']==5
 return out
report={ 'early':run([v for v in rs if v[0]['date']<'20261211'],[v for v in rs if '20261211'<=v[0]['date']<'20261216']), 'late':run([v for v in rs if v[0]['date']<'20261216'],[v for v in rs if v[0]['date']>='20261216'])}
assert all(report.values())
json.dump(report,open(sys.argv[2],'w'));print('REVERSE_REPORT',json.dumps(report))
