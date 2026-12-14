#!/usr/bin/env python3
"""Pinned, source-aware post-race descriptive profiles, not prediction inputs."""
import argparse, collections, copy, datetime, hashlib, json, pathlib, re, runpy
lib=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-daily-backup.py")))
check=lib["check"]
sha=lib["digest"]
METHODS=lib["METHODS"]
START,END="20260915","20261213"
ARCHIVE="202d7adb41188e39a8c29d65e09f17c3442e1213"

def group_ok(rows):
    check(len(rows)==6 and {r["boat"] for r in rows}==set(range(1,7)) and {r["finish"] for r in rows}==set(range(1,7)) and len({r["racerId"] for r in rows})==6,"six distinct normal starters required")
    check(all(type(r["boat"]) is int and type(r["finish"]) is int and re.fullmatch(r"\d{4}",r["racerId"]) for r in rows),"invalid row")

def load(root):
    sf=lib["read_tree"](root/"racer-history/v1")
    lib["validate"](sf,sf)
    service=collections.defaultdict(list)
    for path,data in sf.items():
        if path.startswith("daily/"):
            obj=json.loads(data)
            service[obj["date"]].append((path,data,obj["records"]))
    races={};sources=[]
    def add(date,venue,race,rows,source,fixed):
        check(START<=date<=END and type(venue) is int and 1<=venue<=24 and type(race) is int and 1<=race<=12,"race identity")
        group_ok(rows)
        key=(date,venue,race)
        check(key not in races,"overlapping race sources; manual reconciliation required")
        races[key]=dict(rows=rows,source=source,fixed=fixed)
    for date,items in sorted(service.items()):
        chosen=lib["choose_daily_version"](items)
        check(chosen is not None,"conflicting service date "+date)
        path,data,rows=chosen
        groups=collections.defaultdict(list)
        for r in rows:groups[(r["venue"],r["race"])].append(r)
        for (v,r),rr in groups.items():add(date,v,r,rr,"service",None)
        sources.append(dict(source="service",date=date,sha256=sha(data),races=len(groups)))
    kroot=root/"official-k-history/v1"
    kf=lib["read_tree"](kroot)
    manifest_ids={"manifests/49198055254.json":(49198055254,16711910619), "manifests/49219450406-2026-09-15.json":(49219450406,16719703468), "manifests/49219450406-2026-09-30.json":(49219450406,16719959892), "manifests/49219450406-2026-10-15.json":(49219450406,16721470133), "manifests/49219450406-2026-10-30.json":(49219450406,16720366973)}
    refs=set();dates=set()
    for path,(run,artifact) in manifest_ids.items():
        manifest=json.loads(kf[path])
        check(manifest["schema"]=="axis6_official_k_candidate_manifest_v1" and manifest["sourceRun"]==run and manifest["sourceArtifact"]==artifact and manifest["promotionAllowed"] is False,"K manifest identity")
        for e in manifest["files"]:
            path=e["path"];date=e["date"]
            check(date not in dates and path not in refs,"duplicate K file")
            dates.add(date);refs.add(path)
            data=kf[path]
            check(sha(data)==e["sha256"] and path==f"daily/{date[:4]}/{date[4:6]}/{date}/{e['sha256']}.json","K file hash")
            obj=json.loads(data)
            check(obj["schema"]=="axis6_official_k_postrace_candidate_v1" and obj["source"]=="official_K_archive_postrace" and obj["date"]==date and obj["rawSha256"]==e["rawSha256"] and obj["decodedSha256"]==e["decodedSha256"],"K provenance")
            check(len(obj["races"])==obj["acceptedRaces"]==e["races"],"K count")
            for r in obj["races"]:
                check(type(r["entryFixed"]) is bool and {x["actualCourse"] for x in r["racers"]}==set(range(1,7)),"K course or fixed flag")
                add(date,r["venue"],r["race"],r["racers"],"official_k",r["entryFixed"])
            sources.append(dict(source="official_k",date=date,sha256=sha(data),rawSha256=e["rawSha256"],races=len(obj["races"])))
    check(refs==set(kf)-set(manifest_ids),"unreferenced K files")
    check(len(dates)==76 and len(service)==14 and not (dates&set(service)),"source date coverage")
    expected={(datetime.date(2026,9,15)+datetime.timedelta(days=i)).strftime("%Y%m%d") for i in range(90)}
    check(dates|set(service)==expected,"calendar date coverage")
    return races,sources

def aggregate(races):
    profiles={};source_counts=collections.Counter();day_counts=collections.Counter()
    fixed_counts=collections.Counter()
    for (date,venue,race),g in sorted(races.items()):
        source_counts[g["source"]]+=1;day_counts[date]+=1
        flag="unknown" if g["fixed"] is None else ("fixed" if g["fixed"] else "free")
        fixed_counts[flag]+=1
        rows=g["rows"];group_ok(rows)
        for raw in rows:
            r=dict(raw,venue=venue)
            p=profiles.setdefault(r["racerId"],{"all":lib["blank_racer"](),"source":{},"entryByStatus":{}})
            for target in (p["all"],p["source"].setdefault(g["source"],lib["blank_racer"]())):
                lib["count_row"](target,r,rows)
            ent=p["entryByStatus"].setdefault(flag,{"runs":0,"courseKnown":0,"outerKnown":0,"outerInward":0,"outerTo123":0,"matrix":{}})
            ent["runs"]+=1
            ac=r.get("actualCourse")
            if lib["course"](ac):
                ent["courseKnown"]+=1
                key=f'{r["boat"]}:{ac}'
                ent["matrix"][key]=ent["matrix"].get(key,0)+1
                if r["boat"]>=4:
                    ent["outerKnown"]+=1;ent["outerInward"]+=int(ac<r["boat"]);ent["outerTo123"]+=int(ac<=3)
    allp=[p["all"] for p in profiles.values()]
    for p in profiles.values():
        a=p["all"]
        check(sum(x["runs"] for x in p["source"].values())==a["runs"]==sum(x["runs"] for x in p["entryByStatus"].values()),"source/entry denominator")
        check(sum(a["methods"].values())==a["winMethodKnown"]<=a["wins"],"method denominator")
        check(sum(x["runs"] for x in a["byVenue"].values())==a["runs"],"venue count")
        for e in p["entryByStatus"].values():
            check(sum(e["matrix"].values())==e["courseKnown"]<=e["runs"] and e["outerTo123"]<=e["outerInward"]<=e["outerKnown"]<=e["courseKnown"],"entry denominator")
    n=len(races);starts=sum(p["runs"] for p in allp)
    check(starts==6*n and sum(p["wins"] for p in allp)==n and sum(p["top3"] for p in allp)==3*n,"combined totals")
    summary=dict(days=len(day_counts),races=n,starts=starts,racers=len(profiles),sourceRaces=dict(source_counts),entryStatusRaces=dict(fixed_counts),runs10=sum(p["runs"]>=10 for p in allp),outerKnown10=sum(p["outerCourseKnown"]>=10 for p in allp),freeOuterKnown10=sum(p["entryByStatus"].get("free",{}).get("outerKnown",0)>=10 for p in profiles.values()),relativeST10=sum(p["relativeSTKnown"]>=10 for p in allp),winMethod5=sum(p["winMethodKnown"]>=5 for p in allp),actualSTKnown=sum(p["actualSTKnown"] for p in allp),winMethodKnown=sum(p["winMethodKnown"] for p in allp))
    return summary,profiles,dict(day_counts)

def self_test():
    rows=[dict(boat=i,finish=i,racerId=str(4000+i),actualCourse=7-i,actualST=.10,kimarite="逃げ" if i==1 else None) for i in range(1,7)]
    races={("20261114",1,1):dict(rows=rows,source="official_k",fixed=True),("20261115",1,1):dict(rows=rows,source="official_k",fixed=False),("20261213",1,1):dict(rows=rows,source="service",fixed=None)}
    s,p,_=aggregate(races)
    check(s["starts"]==18 and p["4006"]["entryByStatus"]["free"]["outerKnown"]==1 and p["4006"]["entryByStatus"]["unknown"]["outerKnown"]==1 and p["4006"]["entryByStatus"]["fixed"]["outerKnown"]==1,"fixed-entry separation")
    check(p["4006"]["all"]["runs"]==3 and p["4006"]["source"]["official_k"]["runs"]==2,"source separation")
    print("AXIS_RACER_COMBINED_SELF_TEST passed")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"root and out required")
        races,sources=load(a.root)
        summary,profiles,days=aggregate(races)
        check(summary["days"]==90 and summary["races"]==12257 and summary["starts"]==73542 and summary["sourceRaces"]=={"official_k":10690,"service":1567} and summary["entryStatusRaces"]=={"fixed":168,"free":10522,"unknown":1567},"pinned cohort totals")
        out=dict(schema="axis6_racer_combined_descriptive_v1",archiveCommit=ARCHIVE,start=START,end=END,summary=summary,dailyRaces=days,sources=sources,profiles=profiles,promotionAllowed=False,limits="Post-race descriptive candidate data. Mixed source coverage, not complete official history; fixed and unknown entry status excluded from free-entry-only metrics. No historical pre-race inference or forecast.")
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
        print("AXIS_RACER_COMBINED_90D",json.dumps(summary,ensure_ascii=False,sort_keys=True))
