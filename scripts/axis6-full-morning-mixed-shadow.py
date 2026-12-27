"""Full-morning prospective research freeze; read historical fixed artifacts only.
Start via manual workflow/request marker. Never write app KV or regenerate saved forecasts.
"""
import datetime,hashlib,importlib.util,json,sys
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("u",Path(__file__).with_name("axis6-unified-research-method.py"))
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
UTC=datetime.timezone.utc
JST=datetime.timezone(datetime.timedelta(hours=9))
PIN="31f5719a134c3a2b2151b00dece6c6182941b21d"
def dt(s):return datetime.datetime.fromisoformat(s.replace("Z","+00:00"))
def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def validate_snapshot(inp,expected,now):
    if expected<"20261228" or inp["date"]!=expected or now.astimezone(JST).strftime("%Y%m%d")!=expected:
        raise ValueError("expected future research date and JST date must match")
    if not dt(inp["asOf"])<=now or inp["counts"]["closedOrNear"]!=0:
        raise ValueError("not a full pre-deadline morning snapshot")
    if inp["counts"]["eligible"]!=len(inp["races"]) or len(inp["races"])<30:
        raise ValueError("insufficient eligible morning rows")
    if len({r["id"] for r in inp["races"]})!=len(inp["races"]):raise ValueError("duplicate race")
    for x in inp["races"]:
        if x["date"]!=expected or x["grade"]!="GENERAL" or dt(x["morningCapturedAt"])>dt(inp["asOf"]):
            raise ValueError("invalid morning identity/grade/capture")
        if dt(x["deadlineAt"])<=now+datetime.timedelta(minutes=8):
            raise ValueError("any eligible race within freeze buffer; abort, not partial")
    return True
def main():
    assert len(sys.argv)==7,"history.json dec26.json score.json input.json output.json expectedDate"
    hp,fp,sp,ip,op,date=sys.argv[1:];inp=json.loads(Path(ip).read_text())
    validate_snapshot(inp,date,datetime.datetime.now(UTC))
    hist=u.t.s.load(hp)+u.t.s.load(fp)
    assert all(x[0]<="20261226" for x in hist) and max(x[0] for x in hist)=="20261226"
    assert len(hist)==2343
    raw=u.mt.m.load_raw(hp);raw.update(u.mt.m.load_raw(fp))
    scores=defaultdict(list)
    for v in json.loads(Path(sp).read_text()):
        assert v["date"]<="20261226"
        scores[v["raceId"]].append(v)
    method=u.UnifiedMethod(hist,raw,scores,date)
    # Check again after training; abort if any input is too close to deadline.
    cutoff=datetime.datetime.now(UTC);validate_snapshot(inp,date,cutoff)
    plans={name:method.rank_mixed(inp["races"],cutoff.isoformat(),name) for name in ("reference","candidate")}
    now=datetime.datetime.now(UTC);validate_snapshot(inp,date,now)
    for name,groups in plans.items():
        assert all(len(v)==10 for v in groups.values())
        assert len({x["raceId"] for rows in groups.values() for x in rows})==30
        assert all(len(set(map(tuple,x["orders"])))==10 for rows in groups.values() for x in rows)
    assert plans["reference"]["main"]==plans["candidate"]["main"]
    earliest=min(x["deadlineAt"] for v in plans.values() for rows in v.values() for x in rows)
    out=dict(scope="Full available GENERAL morning cohort before any eligible race closes. Fixed model through Dec15, historical calibration through Dec26, reference vs candidate each 30R, no current result read, no app write. Current morning coverage only, not all national races.",date=date,modelCommit=PIN,
        historicalThrough="20261226",historicalRaces=len(hist),inputAsOf=inp["asOf"],forecastAt=now.isoformat(),cutoff=cutoff.isoformat(),earliestDeadline=earliest,
        cap=10,coverage=inp["counts"],sourceSHA256={k:digest(v) for k,v in (("history",hp),("fresh",fp),("score",sp),("input",ip))},plans=plans)
    Path(op).write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")))
    print("FULL_MORNING_FROZEN",json.dumps({"date":date,"forecastAt":out["forecastAt"],"earliest":earliest,"coverage":out["coverage"],"counts":{k:{c:len(v) for c,v in p.items()} for k,p in plans.items()}}))
if __name__=="__main__":main()
