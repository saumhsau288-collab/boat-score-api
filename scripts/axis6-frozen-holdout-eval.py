"""Evaluate frozen Dec-15 order model and expanding calibration on Dec 26 only."""
import importlib.util,json,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location("p",Path(__file__).with_name("axis6-prediction-first-race-selection.py"))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
historical,excluded=p.base.load(sys.argv[1]);fresh,excluded_fresh=p.base.load(sys.argv[2])
assert all(r[0]<"20261226" for r in historical)
assert all(r[0]=="20261226" for r in fresh)
assert not {r[1] for r in historical}&{r[1] for r in fresh}
train=[r for r in historical if r[0]<"20261216"]
early=p.generate([r for r in historical if r[0]<"20261211"],[r for r in historical if "20261211"<=r[0]<"20261216"])
late=p.generate(train,[r for r in historical if "20261216"<=r[0]<"20261226"])
mode="4000_marginal"
cal=[r for r in early+late if r["mode"]==mode]
scorer=p.Fit(cal,"any")
rows=[r for r in p.generate(train,fresh) if r["mode"]==mode]
for r in rows:r["score"]=scorer.score(r)
ranked=sorted(rows,key=lambda r:(-r["score"],r["id"]))
report=dict(date="20261226",orderTrain=len(train),calibration=len(cal),eligible=len(ranked),excluded=excluded_fresh,
            scope="Frozen 4000 marginal order model (through Dec15), expanding order-fit score through Dec25, 10/day primary, 15/day secondary. Fresh retrospective date not previously examined; no current results used in ranking. Matched subset only; not prospective saved forecasts.")
if ranked:
    report["all"]=p.metric(ranked)
    report["selected"]={str(k):p.metric(ranked[:k]) for k in (10,15,20)}
    report["selectedIds"]={str(k):[r["id"] for r in ranked[:k]] for k in (10,15,20)}
Path(sys.argv[3]).write_text(json.dumps(report,indent=2))
print("FRESH_FROZEN_HOLDOUT",json.dumps(report))
