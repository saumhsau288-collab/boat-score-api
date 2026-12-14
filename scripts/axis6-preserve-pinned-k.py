#!/usr/bin/env python3
"""Preserve minimal post-race facts from the pinned 16-day K artifact.

No raw official text, names, predictions, or invented pre-race timestamps
are published. This is a separate candidate evidence collection.
"""
import argparse, collections, datetime, hashlib, json, pathlib, re, unicodedata, math
EXPECTED = {
  "20261114": "df7fa73cfd098bf0067d3dcf20d17c04c434988d8623f1e04b48ceef5f6c7105",
  "20261115": "4b3fbe5fb88038dd1cefb26354dad4009c6221071f0c2cce7b31fc8a480a4eb6",
  "20261116": "436017622fac4c4175c125d8ac18ac322d6bd4411decb9bf4408b64e900debdd",
  "20261117": "45eb2b5ed25b2d48e75e7e56e1a047f4d5f12bebdedfc7fac5f2cc26efd4b3c4",
  "20261118": "01272e9f9f6993b58fab9d1b1f236ee16c78b2167194b9a23bdd9d4859e60bce",
  "20261119": "82aab79868b838f290e948b0b674a53c6b34a9cb91fcacc665a3da926c008ee5",
  "20261120": "3e4bbabf4b8bfc5db55ef36a13128a8ab70bb98ae2e8805a4936465a2c405204",
  "20261121": "a6173522fdd1d2017931ba1c2b1e23cdae4b4ffdb14ff6690a33b0f1e1bccc89",
  "20261122": "ee5c31c63b92f5fafc1e0e709d3f3d21cf4f6c8229b3f9bbab3b3817a17fd173",
  "20261123": "47851c24e6237f5e15675780dee84f1ab023769ca43c33384ffd1c057f0f5a48",
  "20261124": "95909e05dbbc1525d774c6e0e83cf181fde9cf950f8cb4533b08daa5f53904ee",
  "20261125": "ae017a99d21dfb5dcb90995872236cfcd044f4d389d2afb8a598892ed0f4a2f3",
  "20261126": "8373fbcce9756746307d60e106a3743f8a768a5a7e7739a2d668669b09caf4c0",
  "20261127": "90704ab24d1a0f3ee039950dc3a67d6ecba8a2d17b52b775fc46ae5a30c199ba",
  "20261128": "7e10fb2c0a6b366d23713e96e81b30d958f78d24577eabe9344670c8c1aed377",
  "20261129": "7b6c45e22c56115847c8ffb262b144f54d58b366ecd2b234a77b436c4ef87771"
}
COUNTS = (152,147,115,125,114,112,111,153,153,147,156,149,135,153,110,170)
REJECTED = (16,9,5,7,6,8,11,15,15,9,11,7,9,15,16,22)
METHODS = {"逃げ","差し","まくり","まくり差し","抜き","恵まれ"}

def check(ok,msg):
    if not ok: raise ValueError(msg)
def sha(data):
    return hashlib.sha256(data).hexdigest()
def canonical(obj):
    return (json.dumps(obj,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)+"\n").encode()
def append(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists():
        check(path.is_file() and not path.is_symlink() and path.read_bytes()==data,"existing file conflict: "+str(path))
    else:
        with path.open("xb") as f:f.write(data)
    check(path.read_bytes()==data,"restore mismatch")
def metric(value,lo,hi):
    return value is None or (type(value) in (int,float) and math.isfinite(value) and lo<=value<=hi)

def prepare(root,output):
    report=json.loads((root/"venue-profiles.json").read_bytes())
    check(report["scope"]=="official_K_archive_complete_normal_finish_only_parser_candidate_not_independently_checked","scope mismatch")
    check(report["dates"]==list(EXPECTED),"date coverage")
    check(report["accepted"]==2202 and report["rejected"]==181,"report count")
    source={r["date"]:r for r in report["sources"]}
    check(len(report["sources"])==len(source)==16 and set(source)==set(EXPECTED),"source coverage")
    groups=collections.defaultdict(list)
    seen=set()
    for r in report["raceRecords"]:
        date,venue,race=r["date"],r["venue"],r["race"]
        check(date in EXPECTED and type(venue) is int and 1<=venue<=24 and type(race) is int and 1<=race<=12,"race identity")
        key=(date,venue,race)
        check(key not in seen,"duplicate race");seen.add(key)
        rows=r["rows"]
        check(len(rows)==6 and all(sorted(x[i] for x in rows)==list(range(1,7)) for i in (0,1,2)),"normal six-boat permutation")
        check(len({x[3] for x in rows})==6 and all(re.fullmatch(r"\d{4}",x[3]) for x in rows),"racer identity")
        check(r["method"] in METHODS and type(r["entryFixed"]) is bool,"method/entry fixed")
        metrics={x["boat"]:x for x in r["postRaceMetrics"]}
        check(len(r["postRaceMetrics"])==6 and set(metrics)==set(range(1,7)),"metric identity")
        entries=[]
        for finish,boat,course,racer in sorted(rows,key=lambda x:x[1]):
            m=metrics[boat]
            check(metric(m["actualST"],0,.5) and metric(m["exhibitionTime"],5,9),"metric range")
            entries.append(dict(boat=boat,racerId=racer,finish=finish,actualCourse=course,actualST=m["actualST"],exhibitionTime=m["exhibitionTime"],kimarite=r["method"] if finish==1 else None))
        groups[date].append(dict(venue=venue,race=race,entryFixed=r["entryFixed"],racers=entries))
    check(len(seen)==2202,"race total")
    pending=[];manifest=[];racers=set();st=ex=fixed=0
    for i,date in enumerate(EXPECTED):
        stem="k"+date[2:]
        raw=(root/"K"/(stem+".lzh")).read_bytes()
        check(sha(raw)==EXPECTED[date],"raw hash mismatch: "+date)
        txt=(root/"decoded"/stem/(stem+".txt")).read_bytes()
        check(sha(txt)==source[date]["sha256"],"decoded hash mismatch: "+date)
        text=unicodedata.normalize("NFKC",txt.decode("cp932"))
        sections=re.split(r"(?m)^\s*(\d{2})KBGN\s*$",text)
        check(len(sections)>1,"missing venue sections")
        for j in range(1,len(sections),2):
            code,body=sections[j:j+2]
            dates=re.findall(r"\b20\d{2}/\d{1,2}/\d{1,2}\b",body)
            check(len(dates)==1 and datetime.datetime.strptime(dates[0],"%Y/%m/%d").strftime("%Y%m%d")==date,"internal date mismatch")
            check(re.search(r"(?m)^\s*"+code+r"KEND\s*$",body),"section identity mismatch")
        rows=sorted(groups[date],key=lambda r:(r["venue"],r["race"]))
        check(len(rows)==source[date]["accepted"]==COUNTS[i] and source[date]["rejected"]==REJECTED[i],"daily count")
        for r in rows:
            fixed+=r["entryFixed"]
            for x in r["racers"]:
                racers.add(x["racerId"]);st+=x["actualST"] is not None;ex+=x["exhibitionTime"] is not None
        obj=dict(schema="axis6_official_k_postrace_candidate_v1",date=date,source="official_K_archive_postrace",rawSha256=EXPECTED[date],decodedSha256=sha(txt),acceptedRaces=len(rows),excludedRaces=REJECTED[i],races=rows)
        data=canonical(obj);h=sha(data)
        path=pathlib.Path("daily")/date[:4]/date[4:6]/date/(h+".json")
        pending.append((path,data));manifest.append(dict(date=date,path=path.as_posix(),sha256=h,rawSha256=EXPECTED[date],decodedSha256=sha(txt),races=len(rows)))
    summary=dict(dates=16,races=2202,starts=13212,excludedRaces=181,racers=len(racers),actualSTKnown=st,exhibitionKnown=ex,entryFixedRaces=fixed)
    check(summary==dict(dates=16,races=2202,starts=13212,excludedRaces=181,racers=1497,actualSTKnown=13190,exhibitionKnown=13212,entryFixedRaces=28),"summary mismatch")
    index=dict(schema="axis6_official_k_candidate_manifest_v1",sourceRun=49198055254,sourceArtifact=16711910619,parserCommit="caf3253ab093ea529713991dee899e57773408c7",sourceZipSha256="8ee24910ef3f37019aa01687c23ff374fa27e03dc8f63455e0cf4f6867cd9bd9",summary=summary,files=manifest,promotionAllowed=False,scope="post-race facts only; no archived prediction or pre-race claims")
    pending.append((pathlib.Path("manifests/49198055254.json"),canonical(index)))
    # Check every conflict before any file is created.
    for path,data in pending:
        dest=output/path
        check(not dest.exists() or (dest.is_file() and not dest.is_symlink() and dest.read_bytes()==data),"append conflict")
    for path,data in pending:append(output/path,data)
    for path,data in pending:check(sha((output/path).read_bytes())==sha(data),"readback failed")
    print("AXIS_K_PINNED_ARCHIVE_VERIFIED",json.dumps(summary,ensure_ascii=False,sort_keys=True))

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--input",type=pathlib.Path,required=True)
    p.add_argument("--output",type=pathlib.Path,required=True)
    a=p.parse_args();prepare(a.input,a.output)
