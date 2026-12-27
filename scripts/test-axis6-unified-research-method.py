import importlib.util,json,sys
from pathlib import Path
from collections import defaultdict
p=Path(__file__).with_name('axis6-unified-research-method.py');s=importlib.util.spec_from_file_location('u',p);u=importlib.util.module_from_spec(s);s.loader.exec_module(u)
assert len(sys.argv)==4, 'usage: test-axis6-unified-research-method.py historical.json dec26.json score-joined.json'
hist=u.t.s.load(sys.argv[1])
raw=u.mt.m.load_raw(sys.argv[1])
score=defaultdict(list)
for v in json.load(open(sys.argv[3])):
    if v['date']<'20261226':score[v['raceId']].append(v)
m=u.UnifiedMethod(hist,raw,score,'20261226')
print('TRAIN_OK',len(hist),m.strict_count,sorted(m.legacy_factors))
# Single historical feature-only record; no live selection or performance replay.
fresh=u.t.s.load(sys.argv[2])
d,rid,x,*_=fresh[0]
actual={v["boat"]:v["morningScore"] for v in json.load(open("oldscore/score-joined.json")) if v["raceId"]==rid}
assert len(actual)==6
rec=dict(date=d,id=rid,players=[dict(boat=i+1,ability=a,averageST=st,morningScore=actual[i+1]) for i,(a,st) in enumerate(x)])
v=m.methods(rec)
for c in u.CATS:
    assert v[c]['base']==tuple(m.model.baseline(x,c)[:10])
    assert len(set(v[c]['scenario']))==10
    assert len(set(v[c]['slot']))==10
    assert len(set(v[c]['base'])-set(v[c]['slot']))<=1
print('METHODS_OK',list(v))
# historical prediction-only selector structural smoke test: 1 record, no result labels used.
for profile in u.PROFILES:
    result=m.rank([rec],profile)
    assert sum(map(len,result.values()))<=1
print('PROFILES_OK',u.PROFILES)
rec['players'][0].pop('morningScore')
assert 'legacy' not in m.methods(rec)['rough']
rec['players'][0]['course']=2
try:m.methods(rec);raise AssertionError('changed course accepted')
except ValueError:pass
try:u.UnifiedMethod(hist+[fresh[0]],raw,score,'20261226');raise AssertionError('future data accepted')
except ValueError:pass
print('GUARDS_OK')
