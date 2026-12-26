"""Research only: fixed chronological holdout of empirical racer outcome rates."""
import sys, json, math
from collections import Counter, defaultdict
from datetime import datetime

SPLIT = '20261216'
SCOPES = ['all','slow','dash','course','1','2','3','4','5','6']
METRICS = ['first','second','third','top3','attack']
THRESHOLDS = [1,3,5,10,20]

def corr(x,y):
    if len(x)<3: return None
    a=sum(x)/len(x); b=sum(y)/len(y)
    xx=sum((v-a)**2 for v in x); yy=sum((v-b)**2 for v in y)
    return sum((v-a)*(w-b) for v,w in zip(x,y))/math.sqrt(xx*yy) if xx and yy else None

def rounded(v):
    return round(v,6) if v is not None else None

def analyze(rows):
    races=defaultdict(list)
    for r in rows: races[(str(r['date']),str(r['raceId']))].append(r)
    periods=[defaultdict(Counter),defaultdict(Counter)]
    baselines=[defaultdict(Counter),defaultdict(Counter)]
    dates=[Counter(),Counter()]
    exclusions=Counter()
    for (date,race), rr in sorted(races.items()):
        try:
            datetime.strptime(date,'%Y%m%d')
            valid=(len(rr)==6 and all(r.get('verified') is True for r in rr)
                   and len({str(r['id']) for r in rr})==6
                   and sorted(int(r['course']) for r in rr)==list(range(1,7))
                   and sorted(int(r['finish']) for r in rr)==list(range(1,7))
                   and len({r['method'] for r in rr})==1)
            if not valid: raise ValueError('incomplete')
        except (KeyError,ValueError,TypeError):
            exclusions['invalidRace']+=1
            continue
        p=int(date>=SPLIT); dates[p][date]+=1
        for r in rr:
            c=int(r['course']); f=int(r['finish']); i=str(r['id'])
            values=Counter(starts=1,first=int(f==1),second=int(f==2),third=int(f==3),
                           top3=int(f<=3),attack=int(f==1 and r['method'] in ('まくり','まくり差し')))
            for s in ('all','slow' if c<=3 else 'dash', 'course',str(c)):
                key=(i,c) if s=='course' else (i,0)
                base=c if s=='course' else 0
                periods[p][(s,key)].update(values)
                baselines[p][(s,base)].update(values)
    report={'split':SPLIT,'inputRows':len(rows),'inputRaces':len(races),
            'exclusions':dict(exclusions),'periods':[{'dates':dict(d),'races':sum(d.values()),'starts':6*sum(d.values())} for d in dates],
            'scopes':{}}
    assert all(dates), 'both periods required'
    for s in SCOPES:
        early={k:v for (ss,k),v in periods[0].items() if ss==s}
        late={k:v for (ss,k),v in periods[1].items() if ss==s}
        shared=early.keys() & late.keys()
        entry={'earlyProfiles':len(early),'lateProfiles':len(late),'overlap':len(shared),
               'earlyStarts':sum(p['starts'] for p in early.values()),
               'lateStarts':sum(p['starts'] for p in late.values()),'thresholds':{}}
        for threshold in THRESHOLDS:
            both=sorted(k for k in shared if min(early[k]['starts'],late[k]['starts'])>=threshold)
            test=sorted(k for k in shared if early[k]['starts']>=threshold)
            starts=sum(late[k]['starts'] for k in test)
            result={'matchedBoth':len(both),'matchedLateStarts':sum(late[k]['starts'] for k in both),
                    'predictiveProfiles':len(test),'predictiveStarts':starts,'metrics':{}}
            for m in METRICS:
                x=[early[k][m]/early[k]['starts'] for k in both]
                y=[late[k][m]/late[k]['starts'] for k in both]
                vals={'pearson':rounded(corr(x,y)),
                      'mae':rounded(sum(abs(a-b) for a,b in zip(x,y))/len(both)) if both else None,
                      'earlyMean':rounded(sum(x)/len(x)) if x else None,
                      'lateMean':rounded(sum(y)/len(y)) if y else None,
                      'brier':{}}
                for strength in ['baseline',0,5,10,20]:
                    err=0.0
                    for k in test:
                        a,b=early[k],late[k]
                        prior=baselines[0][(s,k[1])]
                        mu=prior[m]/prior['starts']
                        q=mu if strength=='baseline' else (a[m]+strength*mu)/(a['starts']+strength)
                        err+=b[m]*(1-q)**2+(b['starts']-b[m])*q*q
                    vals['brier'][str(strength)]=rounded(err/starts) if starts else None
                result['metrics'][m]=vals
            entry['thresholds'][str(threshold)]=result
        report['scopes'][s]=entry
    for period in ['earlyStarts','lateStarts']:
        sc=report['scopes']
        assert sc['all'][period]==sc['slow'][period]+sc['dash'][period]==sc['course'][period]==sum(sc[str(c)][period] for c in range(1,7))
    return report

if __name__=='__main__':
    report=analyze(json.load(open(sys.argv[1],encoding='utf-8')))
    with open(sys.argv[2],'w',encoding='utf-8') as f: json.dump(report,f,ensure_ascii=False,indent=2)
    print('TEMPORAL_INPUT',json.dumps({k:v for k,v in report.items() if k!='scopes'}))
    for s,entry in report['scopes'].items():
        print('TEMPORAL_SCOPE',s,json.dumps({k:v for k,v in entry.items() if k!='thresholds'}))
        for n,v in entry['thresholds'].items():
            print('TEMPORAL_METRICS',s,n,json.dumps({'both':v['matchedBoth'],'testProfiles':v['predictiveProfiles'],'testStarts':v['predictiveStarts'],
                'metrics':{m:{'r':x['pearson'],'mae':x['mae'],'brier':x['brier']} for m,x in v['metrics'].items()}},separators=(',',':')))
