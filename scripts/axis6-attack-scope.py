import json,sys
from collections import Counter,defaultdict
rows=json.load(open(sys.argv[1]))
groups=defaultdict(Counter)
for r in rows:
 if not r.get('verified') or str(r.get('finish')).lstrip('0') not in list('123456'):continue
 c=int(r['course']); f=int(r['finish'])
 for scope in ['all','slow' if c<=3 else 'dash',str(c)]:
  p=groups[(str(r['id']),scope)];p['starts']+=1;p['first']+=f==1;p['second']+=f==2;p['third']+=f==3;p['attack']+=f==1 and r['method'] in ['まくり','まくり差し']
report={}
for scope in ['all','slow','dash','1','2','3','4','5','6']:
 ps=[p for (i,s),p in groups.items() if s==scope]
 report[scope]={'profiles':len(ps),'starts':sum(p['starts'] for p in ps),'min5':sum(p['starts']>=5 for p in ps),'min10':sum(p['starts']>=10 for p in ps),'min20':sum(p['starts']>=20 for p in ps),'attackWins':sum(p['attack'] for p in ps)}
json.dump({'summary':report,'profiles':[{'id':i,'scope':s,**p} for (i,s),p in groups.items()]},open(sys.argv[2],'w'),ensure_ascii=False)
print('SCOPE_REPORT',json.dumps(report))
