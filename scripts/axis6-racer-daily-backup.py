#!/usr/bin/env python3
"""Read-only normalized racer archive integrity and exact restore drill."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tempfile
import zipfile
from collections import Counter, defaultdict
from datetime import datetime

def check(ok, msg):
    if not ok:
        raise ValueError(msg)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def iso(s):
    d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    check(d.tzinfo is not None, "timestamp missing timezone")
    return d

def read_tree(root):
    out = {}
    for p in sorted(root.rglob("*")):
        check(not p.is_symlink(), "symlink rejected")
        if p.is_file():
            out[p.relative_to(root).as_posix()] = p.read_bytes()
    return out

def validate(files, baseline):
    check(set(baseline) <= set(files), "baseline file missing")
    for path, data in baseline.items():
        check(files[path] == data, "baseline changed: " + path)
    daily, manifests = {}, {}
    by_date = defaultdict(list)
    for path, data in files.items():
        obj = json.loads(data)
        m = re.fullmatch(r"daily/(\d{4})/(\d{2})/(\d{8})/([a-f0-9]{64})\.json", path)
        if m:
            y, month, date, h = m.groups()
            check(date[:6] == y+month and digest(data) == h, "date/hash mismatch: "+path)
            datetime.strptime(date,"%Y%m%d")
            check(obj["schema"] == "axis6_racer_daily_v1" and obj["date"] == date and obj["source"] == "verified_service_history", "daily schema")
            rows = obj["records"]
            check(isinstance(rows,list) and len(rows)>0 and len(rows)%6==0, "invalid daily rows")
            groups = defaultdict(list)
            seen = set()
            for r in rows:
                check(r["date"]==date and re.fullmatch(r"\d{4}",r["racerId"]) is not None, "identity/date")
                check(type(r["venue"]) is int and 1<=r["venue"]<=24 and type(r["race"]) is int and 1<=r["race"]<=12, "race key")
                check(iso(r["capturedAt"]) < iso(r["deadlineAt"]), "capture cutoff")
                k = (r["venue"],r["race"],r["racerId"])
                check(k not in seen, "duplicate racer")
                seen.add(k)
                groups[k[:2]].append(r)
            for group in groups.values():
                check(len(group)==6 and all(type(r[f]) is int for r in group for f in ("boat","finish")) and {r["boat"] for r in group}==set(range(1,7)) and {r["finish"] for r in group}==set(range(1,7)), "invalid race group")
            daily[(date,h)] = len(rows)
            by_date[date].append(len(rows))
        elif re.fullmatch(r"manifests/\d+-\d+\.json",path):
            check(obj["schema"]=="axis6_racer_archive_manifest_v1","manifest schema")
            check(path==f'manifests/{obj["run"]}-{obj["attempt"]}.json',"manifest identity")
            manifests[path]=obj
        else:
            raise ValueError("unexpected file: "+path)
    check(bool(daily) and bool(manifests),"empty archive")
    refs=set()
    for obj in manifests.values():
        entries=obj["files"]
        keys=[(e["date"],e["sha256"]) for e in entries]
        check(len({e["date"] for e in entries})==len(entries),"duplicate manifest date")
        for k,e in zip(keys,entries):
            check(k in daily and daily[k]==e["rows"],"missing or mismatched manifest reference")
            refs.add(k)
        n=sum(e["rows"] for e in entries)
        check(n==obj["coverage"]["boats"]==obj["coverage"]["races"]*6,"manifest total")
    check(refs==set(daily),"unreferenced daily file")
    return {"dates":len(by_date),"dailyVersions":len(daily),"manifests":len(manifests),
            "singleVersionRows":sum(v[0] for v in by_date.values() if len(v)==1),
            "multiVersionDates":sorted(k for k,v in by_date.items() if len(v)>1),
            "firstDate":min(by_date),"lastDate":max(by_date)}


# Descriptive profiles only. Do not infer that archived outcomes were available
# at an earlier prediction cutoff. Conflicting daily versions are held out.
METHODS = ("逃げ","差し","まくり","まくり差し","抜き","恵まれ")
def course(n):
    return type(n) is int and 1 <= n <= 6

def valid_st(n):
    return type(n) in (int,float) and 0 <= n <= .5

def blank_racer():
    return {"runs":0,"wins":0,"top3":0,"outerRuns":0,"outerCourseKnown":0,
            "outerInward":0,"outerTo123":0,"actualSTKnown":0,"actualSTSum":0,
            "relativeSTKnown":0,"relativeSTSum":0,"slowBy05":0,"winMethodKnown":0,
            "methods":dict.fromkeys(METHODS,0),"entryMatrix":{},"byCourse":{},"byVenue":{}}

def count_row(p,r,group):
    p["runs"]+=1
    p["wins"]+=int(r["finish"]==1)
    p["top3"]+=int(r["finish"]<=3)
    ac=r.get("actualCourse")
    if r["boat"]>=4:
        p["outerRuns"]+=1
        if course(ac):
            p["outerCourseKnown"]+=1
            p["outerInward"]+=int(ac<r["boat"])
            p["outerTo123"]+=int(ac<=3)
    if course(ac):
        key=f'{r["boat"]}:{ac}'
        p["entryMatrix"][key]=p["entryMatrix"].get(key,0)+1
        x=p["byCourse"].setdefault(str(ac),{"runs":0,"wins":0,"top3":0})
        x["runs"]+=1;x["wins"]+=int(r["finish"]==1);x["top3"]+=int(r["finish"]<=3)
    x=p["byVenue"].setdefault(str(r["venue"]),{"runs":0,"wins":0,"top3":0})
    x["runs"]+=1;x["wins"]+=int(r["finish"]==1);x["top3"]+=int(r["finish"]<=3)
    st=r.get("actualST")
    if valid_st(st):
        p["actualSTKnown"]+=1;p["actualSTSum"]+=st
    if all(valid_st(x.get("actualST")) for x in group):
        delta=st-sum(x["actualST"] for x in group if x["boat"]!=r["boat"])/5
        p["relativeSTKnown"]+=1;p["relativeSTSum"]+=delta
        p["slowBy05"]+=int(delta>=.05-1e-9)
    if r["finish"]==1 and r.get("kimarite") in METHODS:
        p["winMethodKnown"]+=1;p["methods"][r["kimarite"]]+=1

def choose_daily_version(items):
    # Only an exact record-preserving superset may replace a smaller view.
    # Do not merge separate partial snapshots or prefer a later timestamp.
    def keyed(rows):
        out={}
        for r in rows:
            key=(r["venue"],r["race"],r["boat"])
            check(key not in out,"duplicate boat in daily snapshot")
            out[key]=json.dumps(r,sort_keys=True,separators=(",",":"),ensure_ascii=False)
        return out
    indexed=[(item,keyed(item[2])) for item in items]
    if not indexed:
        return None
    maximum=max(len(k) for _,k in indexed)
    candidates=[(item,k) for item,k in indexed if len(k)==maximum and
                all(all(k.get(id)==value for id,value in other.items()) for _,other in indexed)]
    if not candidates:
        return None
    # Equivalent row sets may have different bytes; choose a deterministic path.
    return min((item for item,_ in candidates),key=lambda item:item[0])

def rolling_profiles(files,end):
    from datetime import timedelta
    end_day=datetime.strptime(end,"%Y%m%d").date()
    versions=defaultdict(list)
    for path,data in sorted(files.items()):
        if path.startswith("daily/"):
            obj=json.loads(data)
            versions[obj["date"]].append((path,data,obj["records"]))
    windows={}
    for days in (30,90,180,365):
        start=(end_day-timedelta(days=days-1)).strftime("%Y%m%d")
        profiles={}
        used=[]
        conflicts=[]
        compatible_extensions=[]
        race_count=0
        for date,items in sorted(versions.items()):
            if not start<=date<=end:
                continue
            chosen=choose_daily_version(items)
            if chosen is None:
                conflicts.append(date);continue
            if len(items)>1:
                compatible_extensions.append(date)
            path,data,rows=chosen
            used.append({"date":date,"sha256":digest(data),"rows":len(rows)})
            groups=defaultdict(list)
            for row in rows:
                groups[(row["venue"],row["race"])].append(row)
            for group in groups.values():
                check(len(group)==6,"invalid group")
                race_count+=1
                for row in group:
                    count_row(profiles.setdefault(row["racerId"],blank_racer()),row,group)
        starts=sum(p["runs"] for p in profiles.values())
        check(starts==race_count*6,"rolling count mismatch")
        check(sum(p["wins"] for p in profiles.values())==race_count,"rolling win mismatch")
        check(sum(p["top3"] for p in profiles.values())==race_count*3,"rolling top3 mismatch")
        for p in profiles.values():
            check(sum(p["methods"].values())==p["winMethodKnown"]<=p["wins"],"method count mismatch")
            check(sum(p["entryMatrix"].values())==sum(x["runs"] for x in p["byCourse"].values())<=p["runs"],"course count mismatch")
            check(sum(x["runs"] for x in p["byVenue"].values())==p["runs"],"venue count mismatch")
        summary={"start":start,"end":end,"calendarDays":days,"observedDates":len(used),
                 "unrepresentedDates":days-len(used)-len(conflicts),"conflictingDates":conflicts,
                 "compatibleVersionDates":compatible_extensions,
                 "races":race_count,"starts":starts,"racers":len(profiles),
                 "runs10":sum(p["runs"]>=10 for p in profiles.values()),
                 "outerKnown10":sum(p["outerCourseKnown"]>=10 for p in profiles.values()),
                 "winMethod5":sum(p["winMethodKnown"]>=5 for p in profiles.values())}
        windows[str(days)]={"coverage":summary,"sources":used,"profiles":profiles}
    return {"schema":"axis6_racer_rolling_descriptive_v1","end":end,
            "limits":"Normal matched historical records only, not complete official history. ST over .5 absent by source policy. Overlapping windows are not additive. Not a prediction-time feature snapshot or calibrated probability.",
            "windows":windows}

def test_rolling_profiles():
    def day(d,outer=True):
        rows=[{"date":d,"venue":1,"race":1,"racerId":str(4000+i),"boat":i,
               "actualCourse":(3 if i==6 else 6 if i==3 else i) if outer else i,
               "actualST":.20 if i==6 else .10,"finish":i,"kimarite":"逃げ" if i==1 else None}
              for i in range(1,7)]
        return json.dumps({"date":d,"records":rows}).encode()
    files={"daily/old":day("20261113"),"daily/boundary":day("20261114"),
           "daily/last":day("20261213"),"daily/future":day("20261214")}
    r=rolling_profiles(files,"20261213")["windows"]
    check(r["30"]["coverage"]["starts"]==12 and r["90"]["coverage"]["starts"]==18,"date boundary")
    p=r["30"]["profiles"]["4006"]
    check(p["outerInward"]==2 and p["slowBy05"]==2,"racer traits")
    files["daily/conflict"]=day("20261213",False)
    r=rolling_profiles(files,"20261213")["windows"]["30"]
    check(r["coverage"]["starts"]==6 and r["coverage"]["conflictingDates"]==["20261213"],"conflicting version guard")
    # A second version with one additional complete race is safe, but a changed
    # earlier result or two disjoint partial views must not be silently merged.
    base=json.loads(day("20261213"))["records"]
    extra=[{**r,"race":2} for r in base]
    full=base+extra
    def item(path,rows):
        return (path,json.dumps({"date":"20261213","records":rows}).encode(),rows)
    small=item("daily/small",base)
    large=item("daily/large",full)
    check(choose_daily_version([small,large])==large,"safe extension not selected")
    check(choose_daily_version([large,small])==large,"order dependence")
    check(choose_daily_version([small,item("daily/other",extra)]) is None,"disjoint snapshots merged")
    changed=[{**r,"actualST":.31} if r["boat"]==6 and r["race"]==1 else r for r in full]
    check(choose_daily_version([small,item("daily/changed",changed)]) is None,"historical record change accepted")
    r=rolling_profiles({small[0]:small[1],large[0]:large[1]},"20261213")["windows"]["30"]
    check(r["coverage"]["starts"]==12 and r["coverage"]["compatibleVersionDates"]==["20261213"],"extension counted incorrectly")
    print("AXIS_RACER_ROLLING_SELF_TEST passed")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("archive",type=Path)
    p.add_argument("baseline",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument('--profiles',type=Path)
    p.add_argument('--end',help='Last historical date YYYYMMDD; defaults to latest archive date')
    args=p.parse_args()
    files=read_tree(args.archive)
    baseline=read_tree(args.baseline)
    summary=validate(files,baseline)
    # Missing or corrupt baseline must be rejected.
    key=next(iter(baseline))
    for altered in ({k:v for k,v in files.items() if k!=key},{**files,key:files[key]+b" "}):
        try:
            validate(altered,baseline)
        except ValueError:
            pass
        else:
            raise AssertionError("baseline damage accepted")
    index={"schema":"axis6_daily_archive_backup_v1","summary":summary,
           "sha256":{k:digest(v) for k,v in sorted(files.items())}}
    with tempfile.TemporaryDirectory() as tmp:
        archive=Path(tmp)/"backup.zip"
        with zipfile.ZipFile(archive,"x",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr("backup-index.json",json.dumps(index,sort_keys=True))
            for k,v in sorted(files.items()):
                z.writestr("archive/"+k,v)
        with zipfile.ZipFile(archive) as z:
            check(len(z.namelist())==len(set(z.namelist())),"duplicate member")
            check(set(z.namelist())=={"backup-index.json"}|{"archive/"+k for k in files},"unexpected member")
            check(json.loads(z.read("backup-index.json"))==index,"index mismatch")
            restored={k:z.read("archive/"+k) for k in files}
        check(restored==files,"restored bytes differ")
        check(validate(restored,baseline)==summary,"restored validation mismatch")
        with args.output.open("xb") as f:
            f.write(archive.read_bytes())
    print("AXIS_RACER_DAILY_RESTORE passed",json.dumps(summary,sort_keys=True))
    if args.profiles:
        test_rolling_profiles()
        report=rolling_profiles(files,args.end or summary["lastDate"])
        with args.profiles.open("x",encoding="utf-8") as f:
            json.dump(report,f,ensure_ascii=False,sort_keys=True,separators=(",",":"))
        for days,window in report["windows"].items():
            print("AXIS_RACER_ROLLING",days,json.dumps(window["coverage"],sort_keys=True))
if __name__=="__main__":
    main()
