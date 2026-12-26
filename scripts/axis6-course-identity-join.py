import json, sys, importlib.util
from collections import defaultdict, Counter
from pathlib import Path
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("axis6-competition-conditional-audit.py"))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
idx=json.load(open(sys.argv[1])); k=json.load(open(sys.argv[2]))
official={}
for r in k["raceRecords"]:
    key=f'{r["date"]}:{int(r["venue"]):02d}:{r["race"]}'
    if key in official: raise ValueError("duplicate "+key)
    official[key]=r
hist={i:p.get("competitionHistory",{}).get("rows",[]) for i,p in idx["racers"].items()}
races=defaultdict(list)
for i,rows in hist.items():
    for r in rows:
        races[r["raceId"]].append(dict(r,id=i,ability=idx["racers"][i].get("ability")))
coverage=Counter(); cells=defaultdict(list); matched=[]
for key,rs in races.items():
    if not (a.START<=rs[0]["date"]<=a.END and a.clean(rs,"GENERAL")): continue
    coverage["eligible"]+=1
    kr=official.get(key)
    if not kr: coverage["missingK"]+=1;continue
    by={str(i):(f,b,c) for f,b,c,i in kr["rows"]}
    if set(by)!={r["id"] for r in rs} or any(by[r["id"]][0]!=r["finish"] for r in rs):
        coverage["identityOrFinishMismatch"]+=1;continue
    coverage["matched"]+=1
    boats={by[r["id"]][1]:r for r in rs}
    for r in rs:
        f,b,c=by[r["id"]];g=a.observed_group(hist[r["id"]],r["date"])
        band,rank,gap=a.features(r,rs)
        row=dict(r,boat=b,course=c,group=g,band=band,rank=rank,gap=gap,method=kr["method"],innerGap=r["ability"]-boats[b-1]["ability"] if b>1 else None,outerGap=r["ability"]-boats[b+1]["ability"] if b<6 else None)
        matched.append(row)
        for dim,val in [("boat",b),("course",c),("boatBand",f"{b}:{band}"),("courseBand",f"{c}:{band}")]:
            cells[(g,dim,str(val))].append(row)
def stats(rows):
    x=a.count(rows)
    x["winningMethods"]=dict(Counter(r["method"] for r in rows if r["finish"]==1))
    return x
assert coverage["eligible"]==3023 and coverage["matched"]>0
report={"coverage":dict(coverage),"groups":{g:stats([r for r in matched if r["group"]==g]) for g in a.GROUPS},"cells":[dict(group=g,dimension=d,value=v,**stats(rs)) for (g,d,v),rs in sorted(cells.items())],"scope":"Retrospective descriptive only; actual course and method not pre-race features; observed competition coverage incomplete"}
Path(sys.argv[3]).mkdir(parents=True,exist_ok=True)
Path(sys.argv[3],"report.json").write_text(json.dumps(report,ensure_ascii=False))
Path(sys.argv[3],"matched.json").write_text(json.dumps(matched,ensure_ascii=False))
print("COURSE_JOIN",json.dumps(report["coverage"]))
print("COURSE_GROUPS",json.dumps(report["groups"],ensure_ascii=False))
