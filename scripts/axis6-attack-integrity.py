import json,sys,re
from collections import Counter,defaultdict
from pathlib import Path
rows=json.load(open(sys.argv[1]))
groups=defaultdict(list)
for r in rows: groups[(r['date'],r['raceId'])].append(r)
counts=Counter(); methods=Counter(); profiles=defaultdict(Counter)
for key,g in sorted(groups.items()):
 counts['races']+=1
 if len(g)!=6: counts['badSize']+=1;continue
 if len({str(r['id']) for r in g})!=6 or not all(re.fullmatch(r'[0-9]{4}',str(r['id'])) for r in g): counts['badId']+=1;continue
 if {str(r['course']) for r in g}!=set('123456'): counts['badCourse']+=1;continue
 if len({r['method'] for r in g})!=1: counts['methodMismatch']+=1;continue
 if {str(r['finish']).lstrip('0') for r in g}!=set('123456') or any(str(r['resultStatus']).zfill(2) not in ['01','02','03','04','05','06'] for r in g): counts['nonNormal']+=1;continue
 if not all(r['verified'] is True for r in g): counts['unverified']+=1;continue
 counts['eligible']+=1;methods[g[0]['method']]+=1
 for r in g:
  p=profiles[(str(r['id']),str(r['course']))];p['starts']+=1
  f=int(r['finish']);p['firsts']+=f==1;p['seconds']+=f==2;p['thirds']+=f==3
  if f==1:p[r['method']]+=1
out={'counts':dict(counts),'methods':dict(methods),'profiles':len(profiles),'profiles10':sum(p['starts']>=10 for p in profiles.values()),'profileRows':[{'id':k[0],'course':k[1],**p} for k,p in profiles.items()],'warning':'Descriptive only; method and actual course provenance not independently verified; no predictive use.'}
Path(sys.argv[2]).write_text(json.dumps(out,ensure_ascii=False))
print('INTEGRITY_REPORT',json.dumps({k:v for k,v in out.items() if k!='profileRows'},ensure_ascii=False))
