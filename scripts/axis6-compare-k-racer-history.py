#!/usr/bin/env python3
"""Cross-check post-race official K candidates with stored service evidence.

Read-only. Does not promote historical candidates, alter archive files, or
manufacture pre-race capture timestamps.
"""
import argparse
import collections
import json
import pathlib
import re
import hashlib
import datetime

def require(ok,msg):
    if not ok: raise ValueError(msg)

def identity(date,venue,race,boat):
    require(isinstance(date,str) and re.fullmatch(r"20\d{6}",date),"invalid date")
    datetime.datetime.strptime(date,"%Y%m%d")
    require(type(venue) is int and 1<=venue<=24 and type(race) is int and 1<=race<=12 and type(boat) is int and 1<=boat<=6,"invalid race identity")
    return date,venue,race,boat

def index_k(report):
    require(report.get("scope")=="official_K_archive_complete_normal_finish_only_parser_candidate_not_independently_checked","unexpected K scope")
    out={}
    for race in report["raceRecords"]:
        rows=race["rows"]
        require(len(rows)==6 and all(sorted(r[i] for r in rows)==list(range(1,7)) for i in (0,1,2)) and len({str(r[3]) for r in rows})==6,"invalid K race")
        metrics={r["boat"]:r for r in race["postRaceMetrics"]}
        require(len(race["postRaceMetrics"])==6 and set(metrics)==set(range(1,7)),"invalid K metrics")
        for finish,boat,course,racer in rows:
            key=identity(race["date"],race["venue"],race["race"],boat)
            require(key not in out and re.fullmatch(r"\d{4}",str(racer)),"duplicate or invalid K row")
            out[key]={"racerId":str(racer),"finish":finish,"actualCourse":course,"actualST":metrics[boat].get("actualST"),"exhibitionTime":metrics[boat].get("exhibitionTime"),"kimarite":race["method"] if finish==1 else None}
    require(len(out)==report["accepted"]*6,"K count mismatch")
    return out

def index_service(root):
    versions=collections.defaultdict(list)
    for p in sorted(root.rglob("*.json")):
        raw=p.read_bytes()
        require(hashlib.sha256(raw).hexdigest()==p.stem,"service hash mismatch")
        obj=json.loads(raw)
        require(obj["schema"]=="axis6_racer_daily_v1" and obj["source"]=="verified_service_history","invalid service source")
        indexed={}
        for r in obj["records"]:
            key=identity(r["date"],r["venue"],r["race"],r["boat"])
            require(key[0]==obj["date"] and key not in indexed,"invalid service row")
            indexed[key]=r
        require(len(indexed)>0 and len(indexed)%6==0,"invalid service size")
        versions[obj["date"]].append(indexed)
    out={}; conflicts=[]
    for date,items in sorted(versions.items()):
        candidates=[x for x in items if all(all(x.get(k)==v for k,v in y.items()) for y in items)]
        if not candidates:
            conflicts.append(date);continue
        out.update(candidates[0])
    return out,conflicts

FIELDS=("racerId","finish","actualCourse","actualST","exhibitionTime","kimarite")
def same(a,b,field):
    if field in ("actualST","exhibitionTime"):
        return type(a) in (int,float) and type(b) in (int,float) and abs(a-b)<1e-6
    return a==b

def compare(k,service,conflicts=()):
    shared=set(k)&set(service)
    fields={f:dict(equal=0,different=0,missing=0) for f in FIELDS}
    differences=[]; race_mismatch=set(); race_coverage=collections.Counter()
    for key in sorted(shared):
        race_coverage[key[:3]]+=1
        for field in FIELDS:
            a,b=k[key].get(field),service[key].get(field)
            if a is None or b is None:
                fields[field]["missing"]+=1;continue
            if same(a,b,field):
                fields[field]["equal"]+=1
            else:
                fields[field]["different"]+=1;race_mismatch.add(key[:3])
                if len(differences)<50:differences.append(dict(key=key,field=field,k=a,service=b))
    return dict(scope="descriptive_crosscheck_only_not_a_prediction_input",
                kStarts=len(k),serviceStarts=len(service),overlapStarts=len(shared),
                overlapCompleteRaces=sum(n==6 for n in race_coverage.values()),
                overlapPartialRaces=sum(n!=6 for n in race_coverage.values()),
                differingRaces=len(race_mismatch),kOnlyStarts=len(set(k)-set(service)),
                serviceOnlyStarts=len(set(service)-set(k)),serviceConflictDates=list(conflicts),
                fields=fields,differenceExamples=differences,
                promotionAllowed=False)

def self_test():
    a={("20261130",1,1,i):dict(racerId=str(4000+i),finish=i,actualCourse=i,actualST=.1,exhibitionTime=6.75,kimarite="逃げ" if i==1 else None) for i in range(1,7)}
    b={key:dict(v) for key,v in a.items()}
    b[("20261130",1,1,6)]["actualCourse"]=5
    b[("20261130",1,1,5)]["actualST"]=None
    r=compare(a,b)
    require(r["overlapCompleteRaces"]==1 and r["differingRaces"]==1,"race comparison")
    require(r["fields"]["actualCourse"]["different"]==1 and r["fields"]["actualST"]["missing"]==1,"field comparison")
    require(compare(a,{})["overlapStarts"]==0 and not compare(a,{})["promotionAllowed"],"zero overlap guard")
    require(not r["promotionAllowed"],"promotion forbidden")
    print("AXIS_K_RACER_RECONCILIATION_SELF_TEST passed")

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--k",type=pathlib.Path)
    p.add_argument("--service-daily",type=pathlib.Path)
    p.add_argument("--out",type=pathlib.Path)
    a=p.parse_args()
    if a.self_test:
        self_test()
    else:
        require(a.k and a.service_daily and a.out,"all paths required")
        service,conflicts=index_service(a.service_daily)
        report=compare(index_k(json.loads(a.k.read_text(encoding="utf8"))),service,conflicts)
        with a.out.open("x",encoding="utf8") as f:json.dump(report,f,ensure_ascii=False,indent=2)
        print("AXIS_K_RACER_RECONCILIATION",json.dumps(report,ensure_ascii=False))
