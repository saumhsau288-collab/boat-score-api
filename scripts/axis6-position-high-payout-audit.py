"""Historical only: select using pre-result features, then count 2000/4000/8000 yen hits."""
import sys,json,importlib.util
from collections import defaultdict
from pathlib import Path
s=importlib.util.spec_from_file_location('base',Path(__file__).with_name('axis6-position-start-width-selection.py'))
base=importlib.util.module_from_spec(s);s.loader.exec_module(base)
days,cov,ntrain=base.inputs(sys.argv[1],json.load(open(sys.argv[2])))
def evaluate(rows,feat,method,limit):
    by=defaultdict(list)
    for r in rows:by[r['key'][0]].append(r)
    results=[]
    for rs in by.values():results+=sorted(rs,key=lambda r:(-feat(r),r['key']))[:limit]
    n=len(results)
    return dict(n=n,hit=sum(r['hits'][method] for r in results),high2000=sum(r['payout']>=2000 for r in results),
                hit2000=sum(r['hits'][method] and r['payout']>=2000 for r in results),
                hit4000=sum(r['hits'][method] and r['payout']>=4000 for r in results),
                hit8000=sum(r['hits'][method] and r['payout']>=8000 for r in results))
train=[r for d,rs in days.items() if d<'20261224' for r in rs if r['joined']]
test=[r for d,rs in days.items() if d>='20261224' for r in rs if r['joined']]
# Fixed features independently available before result. No actual payout in selection.
features={'low_mass':lambda r:1-r['mass'],'disagreement':lambda r:30-r['features']['exact'],
          'narrow_ability':lambda r:-r['features']['ability'],'low_st_selection':lambda r:-r['features']['slow_width_20'],
          'fusion_mass':lambda r:r['mass']}
methods=['quota:10,0,0,0','quota:0,0,10,0','quota:0,0,0,10','quota:0,0,5,5','quota:5,2,2,1']
report={}
for k,f in features.items():
    for m in methods:
        report[k+'|'+m]={str(n):{'train':evaluate(train,f,m,n),'test':evaluate(test,f,m,n)} for n in (5,10)}
chosen={str(n):max(report,key=lambda k:(report[k][str(n)]['train']['hit2000'],report[k][str(n)]['train']['hit4000'],report[k][str(n)]['train']['hit'])) for n in (5,10)}
out={'coverage':dict(cov),'trainingRaces':ntrain,'chosenByCalibrationOnly':chosen,'chosenResults':{n:report[k][n] for n,k in chosen.items()},'all':report,'limitations':'Internal reused historical split; paired complete-result cohort; no odds; not prospective; no deployment of high payout candidates.'}
Path(sys.argv[3]).write_text(json.dumps(out,indent=2))
print('AXIS_HIGH_PAYOUT_AUDIT '+json.dumps({k:v for k,v in out.items() if k!='all'}))
