#!/usr/bin/env python3
"""Research-only retrospective actual-course assignment audit, no live use."""
import argparse, collections, itertools, json, math, pathlib, runpy
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
check=L["check"]
IDENTITY=tuple(range(1,7))
PERMS=tuple(itertools.permutations(IDENTITY))
MODES=("boat_order","historical_global","historical_personal")
TEST_START,TEST_END="20261114","20261129"
PRIOR=20

def update(hist,rows):
    for r in rows:
        b,c,person=r["boat"],r["actualCourse"],r["racerId"]
        for key in (("boat",b),("person",person,b)):
            hist.setdefault(key,[0]*6)[c-1]+=1

def forecast(ids,hist,mode):
    check(len(ids)==6 and len(set(ids))==6 and mode in MODES,"invalid input")
    if mode=="boat_order":return IDENTITY
    table=[]
    for b,person in enumerate(ids,1):
        g=hist.get(("boat",b),[0]*6);p=hist.get(("person",person,b),[0]*6)
        # Identity-favoring, nonzero prior; shrink personal matrix to global.
        q=[(v+1+int(c==b)*5)/(sum(g)+11) for c,v in enumerate(g,1)]
        probs=q if mode=="historical_global" else [(v+PRIOR*z)/(sum(p)+PRIOR) for v,z in zip(p,q)]
        table.append([math.log(x) for x in probs])
    # Enforce unique courses; ties prefer fewer deviations from boat order.
    return max(PERMS,key=lambda perm:(sum(table[i][c-1] for i,c in enumerate(perm)),-sum(abs(i+1-c) for i,c in enumerate(perm)),tuple(-c for c in perm)))

def blank():
    return dict(races=0,exact=0,correctBoats=0,changedActualRaces=0,changedActualExact=0,predictedChangeRaces=0,changedBoats=0,changedBoatsCorrect=0,actualInwardOuter=0,predictedInwardOuter=0,correctInwardOuter=0)
def tally(t,pred,actual):
    t["races"]+=1;t["exact"]+=int(pred==actual)
    t["correctBoats"]+=sum(a==p for a,p in zip(actual,pred))
    t["changedActualRaces"]+=int(actual!=IDENTITY)
    t["changedActualExact"]+=int(actual!=IDENTITY and pred==actual)
    t["predictedChangeRaces"]+=int(pred!=IDENTITY)
    for i,(a,p) in enumerate(zip(actual,pred),1):
        if a!=i:t["changedBoats"]+=1;t["changedBoatsCorrect"]+=int(a==p)
        if i>=4:
            t["actualInwardOuter"]+=int(a<i)
            t["predictedInwardOuter"]+=int(p<i)
            t["correctInwardOuter"]+=int(a<i and p<i)

def audit(races):
    hist={};bydate=collections.defaultdict(list)
    for key,g in sorted(races.items()):
        if g["source"]=="official_k":bydate[key[0]].append((key,g))
    totals={m:blank() for m in MODES};daily={};venues={};fixedExcluded=0;train=0;coverage=0
    for date,groups in sorted(bydate.items()):
        if date>TEST_END:break
        is_test=TEST_START<=date<=TEST_END
        day={m:blank() for m in MODES}
        for (_,v,_),g in groups:
            if g["fixed"] is not False:
                if is_test:fixedExcluded+=1
                continue
            if not is_test:continue
            rows=sorted(g["rows"],key=lambda r:r["boat"])
            actual=tuple(r["actualCourse"] for r in rows)
            check(sorted(actual)==list(IDENTITY),"invalid actual course")
            ids=tuple(r["racerId"] for r in rows)
            coverage+=sum(sum(hist.get(("person",person,b),[]))>=5 for b,person in enumerate(ids,1))
            venue=venues.setdefault(str(v),{m:blank() for m in MODES})
            for m in MODES:
                pred=forecast(ids,hist,m)
                for t in (totals[m],day[m],venue[m]):tally(t,pred,actual)
        if is_test:daily[date]=day
        # All target-date results are withheld until every prediction on that date is scored.
        for _,g in groups:
            if g["fixed"] is False:update(hist,g["rows"]);train+=1
    n=totals["boat_order"]["races"]
    check(n==2174 and fixedExcluded==28 and len(daily)==16,"pinned test cohort")
    check(all(t["races"]==n for t in totals.values()),"paired denominators")
    return dict(scope="retrospective_nonfixed_official_K_course_assignment_only",testStart=TEST_START,testEnd=TEST_END,totals=totals,byDate=daily,byVenue=venues,excludedFixed=fixedExcluded,personalCoverage5=coverage,coverageDenominator=6*n,historyRacesThroughEnd=train,promotionAllowed=False,limits="Fixed-entry classification and identities come from post-race archive. Historical availability at actual prediction cutoff not independently verified. No finish prediction or deployment; normal six-boat results only.")

def self_test():
    ids=tuple(str(4000+i) for i in IDENTITY)
    check(all(forecast(ids,{},m)==IDENTITY for m in MODES),"empty-history neutrality")
    h={}
    rows=[dict(boat=b,actualCourse=7-b,racerId=ids[b-1]) for b in IDENTITY]
    for _ in range(30):update(h,rows)
    check(forecast(ids,h,"historical_personal")==tuple(reversed(IDENTITY)),"learned assignment")
    t=blank();tally(t,IDENTITY,tuple(reversed(IDENTITY)))
    check(t["correctBoats"]==0 and t["changedActualRaces"]==1 and t["actualInwardOuter"]==3,"metrics")
    print("AXIS_ENTRY_CHRONOLOGICAL_SELF_TEST passed")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        check(a.root and a.out,"paths required")
        races,_=L["load"](a.root)
        out=audit(races)
        with a.out.open("x",encoding="utf8") as f:json.dump(out,f,ensure_ascii=False,sort_keys=True,allow_nan=False)
        print("AXIS_ENTRY_CHRONOLOGICAL_AUDIT",json.dumps({k:out[k] for k in ("totals","excludedFixed","personalCoverage5","coverageDenominator","promotionAllowed")},ensure_ascii=False,sort_keys=True))
