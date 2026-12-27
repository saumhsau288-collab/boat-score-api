"""Export fixed, prior-only mixed selector tables; verify against Python forecast."""
import importlib.util,json,sys,datetime
from collections import defaultdict
from pathlib import Path
spec=importlib.util.spec_from_file_location("u",Path(__file__).with_name("axis6-unified-research-method.py"))
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
h,p,t,r=u.h,u.p,u.t,u.r
key=lambda k:json.dumps(k,separators=(",",":"))
def counts(c,n=2):return [c.get(i,0) for i in range(n)]
def tab(t,n=2):return {key(k):counts(v,n) for k,v in t.items() if sum(v.values())}
def fit(f):return dict(total=counts(f.total),tabs=[tab(t) for t in f.tabs])
def main():
    hp,fp,sp,ip,op,test=sys.argv[1:]
    hist=u.t.s.load(hp)+u.t.s.load(fp)
    assert len(hist)==2343 and max(v[0] for v in hist)=="20261226"
    raw=u.mt.m.load_raw(hp);raw.update(u.mt.m.load_raw(fp))
    scores=defaultdict(list)
    for v in json.loads(Path(sp).read_text()):scores[v["raceId"]].append(v)
    inp=json.loads(Path(ip).read_text())
    m=u.UnifiedMethod(hist,raw,scores,inp["date"])
    out=dict(version="mixed_20261227_v1",historicalThrough="20261226",models={},recovery={},fit={},anyfit={},risk={},group=m.base_group_factors)
    for c in u.CATS:
        mod=m.model.models[c]
        out["models"][c]=dict(globalc=counts(mod.globalc,4),tabs=[tab(x,4) for x in mod.tabs[2:]],patterns={key(k):{key(p):n for p,n in v.items() if n} for k,v in mod.patterns.items() if sum(v.values())})
        out["recovery"][c]=[dict(total=counts(m.rec.totals[c,j]),tabs=[tab(x) for x in m.rec.tabs[c,j]]) for j in r.SLOTS]
        out["fit"][c]=fit(m.fit[c]);out["anyfit"][c]=fit(m.base_anyfit[c]);out["risk"][c]=[fit(m.risk[c][j]) for j in r.SLOTS]
    Path(op).write_text("export default "+json.dumps(out,separators=(",",":"))+";\n")
    fixtures=[]
    for rec in inp["races"]:
        res=m.methods(rec)
        fixtures.append(dict(record=rec,derived={c:{k:res[c][k] for k in ("base","slot","score","slot_index","risk","selectionScores")} for c in u.CATS}))
    Path(test).write_text(json.dumps(fixtures,separators=(",",":")))
if __name__=="__main__":main()
