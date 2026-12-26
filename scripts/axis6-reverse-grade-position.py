import json,sys,itertools,math
from collections import defaultdict,Counter
g=defaultdict(list)
for r in json.load(open(sys.argv[1])):g[(r['date'],r['raceId'])].append(r)
rs=[sorted(v,key=lambda x:x['boat']) for v in g.values() if len(v)==6 and all(x.get('verified') and isinstance(x.get('ability'),(int,float)) and math.isfinite(x['ability']) and isinstance(x.get('averageST'),(int,float)) and math.isfinite(x['averageST']) for x in v) and {x['finish'] for x in v}==set(range(1,7)) and {x['boat'] for x in v}==set(range(1,7))]
def key(v,i):
 x=v[i];return (i, sum(y['ability']>x['ability'] for y in v),sum(y['averageST']<x['averageST'] for y in v[i//3*3:i//3*3+3]))
def positionkey(v,i,j):
 x=v[i]; a=x['ability']; st=x['averageST']
 ar=sum(y['ability']>a for y in v); sr=sum(y['averageST']<st for y in v)
 inner=v[max(0,i-1)]; outer=v[min(5,i+1)]
 features=[(ar,), (ar,int(a>=inner['ability']),int(a>=outer['ability'])), (ar//2,sr//2), (ar//2,int(sr>=3)), (ar,sr//2), (ar,sr,int(i>0 and st-inner['averageST']>=.02))]
 return (i,j,*features[j])
def run(train,test):
 t=defaultdict(Counter);b=defaultdict(Counter);pos=defaultdict(Counter);experience=defaultdict(set);group=defaultdict(Counter);pooled=defaultdict(Counter)
 for v in train:
  for x in v:
   grade=str(x.get('grade','')).upper().replace('Ⅰ','1').replace('Ｉ','I')
   if grade in ('SG','G1','GI') and x.get('id'):experience[str(x['id'])].add((grade,str(x.get('meetingId'))))
 def tier(x):
  return str(x.get('group','unknown'))
 for v in train:
  for i,x in enumerate(v):
   t[key(v,i)][x['finish']]+=1;b[i][x['finish']]+=1
   group[(i,tier(x),sum(y['ability']>x['ability'] for y in v)//2)][x['finish']]+=1
   pooled[(i,sum(y['ability']>x['ability'] for y in v)//2)][x['finish']]+=1
   for j in range(6):pos[positionkey(v,i,j)][int(x['finish']==j+1)]+=1
 out=defaultdict(Counter)
 for v in test:
  p=[]
  for i in range(6):
   c=t[key(v,i)];q=b[i];p.append([(c[j]+20*(q[j]+1)/(sum(q.values())+6))/(sum(c.values())+20) for j in range(1,7)])
  pp={}
  for smooth in (10,20,50):
   pp[smooth]=[]
   for i in range(6):
    row=[]
    for j in range(6):
     c=pos[positionkey(v,i,j)]
     row.append((c[1]+smooth*p[i][j])/(sum(c.values())+smooth))
    pp[smooth].append(row)
  modes=[('pooled',(), 'none'),('first',(0,), 'all'),('second',(1,), 'all'),('third',(2,), 'all'),('place',(1,2), 'all'),('bottom',(3,4,5), 'all'),('sg',tuple(range(6)), 'sg'),('g1',tuple(range(6)), 'g1'),('all',tuple(range(6)), 'all')]
  for mode,mask,scope in modes:
   pp[mode]=[]
   for i in range(6):
    x=v[i]; ar=sum(y['ability']>x['ability'] for y in v)//2
    c=pooled[(i,ar)]; d=group[(i,tier(x),ar)]
    base=[(c[j+1]+50*pp[20][i][j])/(sum(c.values())+50) for j in range(6)]
    use=scope=='all' or (scope=='sg' and tier(x).startswith('SG_')) or (scope=='g1' and tier(x)=='G1_observed')
    pp[mode].append([(d[j+1]+50*base[j])/(sum(d.values())+50) if use and j in mask else base[j] for j in range(6)])
  actual=tuple(next(i for i,x in enumerate(v) if x['finish']==j) for j in (1,2,3))
  a=sorted(range(6),key=lambda i:v[i]['ability'])[:2]
  six=max(range(6),key=lambda i:p[i][5]);five=max((i for i in range(6) if i!=six),key=lambda i:p[i][4])
  c=sorted(range(6),key=lambda i:sum(p[i][:3]))[:2]
  for name,w,scope,mask in [('baseline',0,'fusion',0)]+[(f'fusion_{w}',w,'fusion',0) for w in (1.,1.75)]+[(f'position_{k}_{w}',w,'position',k) for k in (20,)+tuple(m[0] for m in modes) for w in (1.,1.75)]:
   excluded=[]
   pool=[i for i in range(6) if i not in excluded]
   prob=pp[mask] if scope=='position' else p
   def score(o):
    upper=sum(math.log(prob[i][j]) for j,i in enumerate(o))
    if not w:return upper
    if scope in ('fusion','position'):
     rest=[i for i in pool if i not in o]
     lower=sum(math.prod(prob[i][j+3] for j,i in enumerate(q)) for q in itertools.permutations(rest))
     return upper+w*math.log(lower)
    return upper-w*sum(sum(p[i][mask-1:]) for i in o if scope=='all' or (scope=='dash' and i>=3) or (scope=='outer' and i>=4))
   orders=sorted(itertools.permutations(pool,3),key=lambda o:-score(o))
   kind='mixed' if max(x['ability'] for x in v)-min(x['ability'] for x in v)<10 else 'spread'
   for label in (name,kind+':'+name):
    z=out[label];z['n']+=1;z['hit10']+=actual in orders[:10]
   if excluded:z['bothBottom2']+=all(v[i]['finish']>=5 for i in excluded)
   if name=='reverse':z['six']+=v[six]['finish']==6;z['five']+=v[five]['finish']==5
 out['experience_audit']=Counter('train:'+tier(x) for v in train for x in v)
 out['experience_audit'].update('test:'+tier(x) for v in test for x in v)
 return out
print('GRADE_AUDIT',json.dumps({k:dict(Counter(str(x.get(k)) for v in rs for x in v)) for k in ('grade','gradeScope','singleGradeMeeting','band','group')},ensure_ascii=False))
report={ 'early':run([v for v in rs if v[0]['date']<'20261211'],[v for v in rs if '20261211'<=v[0]['date']<'20261216']), 'late':run([v for v in rs if v[0]['date']<'20261216'],[v for v in rs if v[0]['date']>='20261216'])}
assert all(report.values())
json.dump(report,open(sys.argv[2],'w'));print('REVERSE_REPORT',json.dumps(report))
