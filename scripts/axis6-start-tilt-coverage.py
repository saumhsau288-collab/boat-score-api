import json,sys,re
from collections import Counter,defaultdict
from pathlib import Path
rows=json.load(open(sys.argv[1]))
fields=Counter(); nonnull=Counter(); examples=defaultdict(list)
for r in rows:
    for k,v in r.items():
        fields[k]+=1
        if v is not None and v!="":
            nonnull[k]+=1
            if len(examples[k])<3 and isinstance(v,(str,int,float,bool)):examples[k].append(v)
report={"rows":len(rows),"races":len({r["raceId"] for r in rows}),"fields":[{"key":k,"present":n,"nonNull":nonnull[k],"examples":examples[k] if re.search(r"start|tilt|dash|slow|(^|_)st|average|exhibit|course",k,re.I) else []} for k,n in sorted(fields.items())]}
Path(sys.argv[2]).write_text(json.dumps(report,ensure_ascii=False,indent=2))
print("START_TILT_COVERAGE",json.dumps(report,ensure_ascii=False))
