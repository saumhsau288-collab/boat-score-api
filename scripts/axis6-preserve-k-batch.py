#!/usr/bin/env python3
"""Preserve minimal post-race facts from the pinned 15-day K artifact from the 60-day backfill.

No raw official text, names, predictions, or invented pre-race timestamps
are published. This is a separate candidate evidence collection.
"""
import argparse, collections, datetime, hashlib, json, pathlib, re, unicodedata, math, runpy
PARSER=runpy.run_path(str(pathlib.Path(__file__).with_name('axis6-parse-k-archive.py')))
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

def check_header_date(body,date,code):
    # Match the actual official venue header, including space-padded months/days.
    dates=re.findall(r"(?m)^[ \t]*第[ \t]*\d+[ \t]*日[ \t]+(20\d{2})/[ \t]*(\d{1,2})/[ \t]*(\d{1,2})[ \t]+ボートレース",body)
    check(len(dates)==1,"missing or ambiguous official date header: "+date+" venue "+code)
    actual=datetime.date(*map(int,dates[0])).strftime("%Y%m%d")
    check(actual==date,"internal date mismatch: "+date+" venue "+code+" observed "+actual)

def test_header_date():
    for header in ("第 3日          2026/ 9/15  ボートレース福 岡", "第 1日 2026/9/15 ボートレース福岡"):
        check_header_date(header,"20260915","22")
    for header in ("第 3日 2026/ 9/16 ボートレース福岡", "2026/9/15", "第 3日 2026/9/15 ボートレース福岡\n第 4日 2026/9/15 ボートレース福岡"):
        try:
            check_header_date(header,"20260915","22")
        except ValueError:
            continue
        raise AssertionError("invalid date header accepted")
    print("AXIS_K_DATE_HEADER_SELF_TEST passed")

def prepare(root,output,batch):
    EXPECTED={r["date"]:r["sha256"] for r in batch["dates"]}
    COUNTS=[r["accepted"] for r in batch["dates"]]
    REJECTED=[r["rejected"] for r in batch["dates"]]
    n=len(EXPECTED); total=sum(COUNTS); rejected=sum(REJECTED)
    check(n==15 and len(COUNTS)==n,"batch size")
    check(all("20260915"<=d<="20261113" for d in EXPECTED),"batch date range")
    report=json.loads((root/"venue-profiles.json").read_bytes())
    check(report["scope"]=="official_K_archive_complete_normal_finish_only_parser_candidate_not_independently_checked","scope mismatch")
    check(report["dates"]==list(EXPECTED),"date coverage")
    check(report["accepted"]==total and report["rejected"]==rejected,"report count")
    source={r["date"]:r for r in report["sources"]}
    check(len(report["sources"])==len(source)==n and set(source)==set(EXPECTED),"source coverage")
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
    check(len(seen)==total,"race total")
    pending=[];manifest=[];racers=set();st=ex=fixed=0
    for i,date in enumerate(EXPECTED):
        stem="k"+date[2:]
        raw=(root/"K"/(stem+".lzh")).read_bytes()
        check(sha(raw)==EXPECTED[date],"raw hash mismatch: "+date)
        txt=(root/"decoded"/stem/(stem+".txt")).read_bytes()
        check(sha(txt)==source[date]["sha256"],"decoded hash mismatch: "+date)
        decoded=txt.decode("cp932")
        parsed,excluded=PARSER["parse"](decoded,date)
        # Reconstruct report rows from the pinned decoded source, not merely a saved summary.
        expected_rows=[r for r in report["raceRecords"] if r["date"]==date]
        check(canonical(parsed)==canonical(expected_rows) and len(excluded)==REJECTED[i],"independent parser replay mismatch")
        text=unicodedata.normalize("NFKC",decoded)
        sections=re.split(r"(?m)^\s*(\d{2})KBGN\s*$",text)
        check(len(sections)>1,"missing venue sections")
        for j in range(1,len(sections),2):
            code,body=sections[j:j+2]
            check_header_date(body,date,code)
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
    summary=dict(dates=n,races=total,starts=total*6,excludedRaces=rejected,racers=len(racers),actualSTKnown=st,exhibitionKnown=ex,entryFixedRaces=fixed)
    index=dict(schema="axis6_official_k_candidate_manifest_v1",sourceRun=49219450406,sourceArtifact=batch["id"],parserCommit="9bd0f7ba43e9c124b6f3de4b481eccc4692cc50a",summary=summary,files=manifest,promotionAllowed=False,scope="post-race facts only; no archived prediction or pre-race claims")
    pending.append((pathlib.Path(f'manifests/49219450406-{batch["start"]}.json'),canonical(index)))
    # Check every conflict before any file is created.
    for path,data in pending:
        dest=output/path
        if path.parts[0]=="daily":
            check(not any(p!=dest for p in dest.parent.glob("*.json")),"conflicting date version")
        check(not dest.exists() or (dest.is_file() and not dest.is_symlink() and dest.read_bytes()==data),"append conflict")
    for path,data in pending:append(output/path,data)
    for path,data in pending:check(sha((output/path).read_bytes())==sha(data),"readback failed")
    print("AXIS_K_PINNED_ARCHIVE_VERIFIED",json.dumps(summary,ensure_ascii=False,sort_keys=True))

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--input",type=pathlib.Path,required=True)
    p.add_argument("--output",type=pathlib.Path,required=True)
    p.add_argument("--batch",required=True)
    a=p.parse_args()
    test_header_date()
    plan=json.loads(pathlib.Path(__file__).with_name("axis6-k-60day-source-pins.json").read_text())
    selected=[b for b in plan if b["start"]==a.batch]
    check(len(selected)==1,"unknown batch")
    prepare(a.input,a.output,selected[0])
