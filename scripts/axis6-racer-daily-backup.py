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

def main():
    p=argparse.ArgumentParser()
    p.add_argument("archive",type=Path)
    p.add_argument("baseline",type=Path)
    p.add_argument("output",type=Path)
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
if __name__=="__main__":
    main()
