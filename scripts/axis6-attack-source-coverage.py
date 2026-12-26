import json,sys
from collections import Counter
from pathlib import Path
rows=json.load(open(sys.argv[1]))
assert isinstance(rows,list)
keys=Counter(k for r in rows for k,v in r.items() if v is not None and v!='')
ids=Counter(str(r.get('id')) for r in rows if r.get('id') is not None)
out={'rows':len(rows),'nonNullFields':dict(keys),'idExamples':list(ids)[:8],'uniqueIds':len(ids),'methodValues':dict(Counter(str(r.get('method')) for r in rows)),'explicitRacerId':sum(bool(r.get('racerId')) for r in rows),'explicitKimarite':sum(bool(r.get('kimarite')) for r in rows),'verifiedKimarite':sum(r.get('kimariteVerified') is True for r in rows)}
Path(sys.argv[2]).write_text(json.dumps(out,indent=2,ensure_ascii=False))
print('COVERAGE_REPORT',json.dumps(out,ensure_ascii=False))
