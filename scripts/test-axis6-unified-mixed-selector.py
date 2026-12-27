"""Structural parity against the immutable Dec27 prediction-only snapshot; no results."""
import importlib.util,json,sys,math
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("u",Path(__file__).with_name("axis6-unified-research-method.py"))
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
assert len(sys.argv)==6,"historical.json dec26.json score.json shadow-input.json frozen.json"
hist=u.t.s.load(sys.argv[1])+u.t.s.load(sys.argv[2])
raw=u.mt.m.load_raw(sys.argv[1]);raw.update(u.mt.m.load_raw(sys.argv[2]))
inp=json.loads(Path(sys.argv[4]).read_text());frozen=json.loads(Path(sys.argv[5]).read_text())
groups=defaultdict(list)
for v in json.loads(Path(sys.argv[3]).read_text()):
    if v["date"]<inp["date"]:groups[v["raceId"]].append(v)
m=u.UnifiedMethod(hist,raw,groups,inp["date"])
assert frozen["inputAsOf"]==inp["asOf"]
for plan in ("reference","candidate"):
    out=m.rank_mixed(inp["races"],frozen["forecastAt"],plan,{c:frozen["cap"] for c in u.CATS},partial=True)
    assert sum(map(len,out.values()))==3*frozen["cap"]
    assert len({x["raceId"] for rows in out.values() for x in rows})==3*frozen["cap"]
    for c,rows in out.items():
        expected=frozen["plans"][plan][c]
        assert len(rows)==len(expected)
        for a,b in zip(rows,expected):
            for k in ("raceId","deadlineAt","base","orders","switched","slot","group"):assert a[k]==b[k],(plan,c,k)
            for k in ("score","risk"):assert math.isclose(a[k],b[k],rel_tol=1e-12,abs_tol=1e-12),(plan,c,k,a[k],b[k])
    print("FROZEN_PARITY",plan,3*frozen["cap"],flush=True)
try:m.rank_mixed(inp["races"],frozen["forecastAt"],"candidate",{c:8 for c in u.CATS});raise AssertionError("partial without opt-in")
except ValueError:pass
try:m.rank_mixed(inp["races"]+[inp["races"][0]],frozen["forecastAt"]);raise AssertionError("duplicate")
except ValueError:pass
print("GUARDS_OK",flush=True)
