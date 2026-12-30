import argparse,collections,datetime as dt,itertools,json,math,pathlib
import numpy as np
from scipy.optimize import minimize
from scipy.special import logsumexp

FIELDS=['national','local','top2','top3','motor','averageST']
ORDERS=np.array(list(itertools.permutations(range(6),3)))
KEY=lambda r:(r['date'],r['venue'],r['race'])
def valid(r):
    return sorted(b['boat'] for b in r['rows'])==list(range(1,7)) and len(set(r['actual']))==3 and all(b in range(1,7) for b in r['actual']) and type(r['payout']) is int and r['payout']>0
def complete(r):
    return all(type(b.get(k)) in (int,float) and math.isfinite(b[k]) and (b[k]>0 if k in ['national','local','averageST','motor'] else b[k]>=0) for b in r['rows'] for k in FIELDS)
def rates(rows):
    c=collections.Counter(tuple(r['actual']) for r in rows)
    pos=[[sum(r['actual'][p]==i for r in rows) for i in range(1,7)] for p in range(3)]
    return {'n':len(rows),'boatCounts':pos,'topOrders':[{'order':list(k),'n':v} for k,v in c.most_common(10)]}
def rank_counts(rows,field,low=True):
    # Distinct ranks only, no arbitrary tie-breaking.
    a=np.zeros((3,6),int); n=0; ties=0; missing=0
    for r in rows:
        if low and r['payout']>2000:continue
        vals={b['boat']:b.get(field) for b in r['rows']}
        if not all(type(x) in (int,float) and math.isfinite(x) for x in vals.values()):missing+=1;continue
        if len(set(vals.values()))<6:ties+=1;continue
        order=sorted(vals,key=vals.get,reverse=field!='averageST')
        for p,b in enumerate(r['actual']):a[p,order.index(b)]+=1
        n+=1
    return dict(n=n,tiesExcluded=ties,missing=missing,rankCounts=a.tolist())
def design(rows):
    xs=[];ys=[]
    for r in rows:
        bs=sorted(r['rows'],key=lambda b:b['boat'])
        m=np.array([[b[k] for k in FIELDS] for b in bs]);m[:,-1]*=-1
        z=np.clip((m-m.mean(axis=0))/np.where(m.std(axis=0)>1e-9,m.std(axis=0),1),-3,3)
        t=np.concatenate([np.eye(6),z],axis=1)
        xs.append(t[ORDERS].reshape(len(ORDERS),-1))
        y=np.where((ORDERS==np.array(r['actual'])-1).all(axis=1))[0];ys.append(int(y[0]))
    return np.array(xs),np.array(ys)
def train(x,y):
    n=len(y); d=x.shape[-1]
    assert n>0
    def objective(w):
        logits=x@w; norm=logsumexp(logits,axis=1);p=np.exp(logits-norm[:,None])
        loss=(norm-logits[np.arange(n),y]).mean()+.035/2*(w@w)
        grad=(np.einsum('ni,nij->j',p,x)-x[np.arange(n),y].sum(axis=0))/n+.035*w
        return loss,grad
    fit=minimize(objective,np.zeros(d),jac=True,method='L-BFGS-B',options={'maxiter':200,'ftol':1e-12})
    assert fit.success,fit.message
    return fit.x
def eval_model(x,y,rows,w):
    scores=x@w; order=np.argsort(-scores,axis=1,kind='stable')
    result={}
    for n in [6,8,10,12,15,18]:
        hit=(order[:,:n]==y[:,None]).any(axis=1)
        l=np.array([r['payout']<=2000 for r in rows]);pa=np.array([r['payout'] for r in rows])
        result[str(n)]={'n':len(rows),'hits':int(hit.sum()),'lowN':int(l.sum()),'lowHits':int((l&hit).sum()),'hitPct':round(100*hit.mean(),2),'lowHitPct':round(100*(hit&l).sum()/l.sum(),2) if l.sum() else None,'lowHitAllPct':round(100*(hit&l).mean(),2),'returnPct':round(float(pa[hit].sum())/(n*len(rows)),2)}
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument('evidence');p.add_argument('out');p.add_argument('--history',default=None);args=p.parse_args()
    src=json.load(open(args.evidence));rows=src['data'];assert len({KEY(r) for r in rows})==len(rows) and all(valid(r) for r in rows)
    low=[r for r in rows if r['payout']<=2000];hi=[r for r in rows if r['payout']>2000]
    rank={k:rank_counts(rows,k) for k in FIELDS}
    # prior saved evaluation, race key & actual placing & pre-deadline capture validation
    join=collections.Counter();individual=collections.defaultdict(lambda: {'lowStarts':0,'lowWins':0,'lowSeconds':0,'lowThirds':0,'highStarts':0,'highTop3':0,'lowBoats':[0]*6});rank_score=np.zeros((3,6),int);rank_score_hi=np.zeros((3,6),int)
    if args.history:
        h={}
        for path in sorted(pathlib.Path(args.history).glob('history-*.json')):
            o=json.load(open(path))
            for k,rs in o['groups'].items():h[(o['date'],*map(int,k.split(':')))]=rs
        for r in rows:
            rs=h.get(KEY(r))
            if rs is None:join['missing']+=1;continue
            if len(rs)!=6 or {b[0] for b in rs}!=set(range(1,7)) or len({b[1] for b in rs})!=6 or [b[0] for b in sorted(rs,key=lambda x:x[2])][:3]!=r['actual']:join['conflict']+=1;continue
            if not all(b[4] and b[5] and b[4]<b[5] and type(b[3]) in (int,float) for b in rs):join['invalid']+=1;continue
            if len({b[3] for b in rs})!=6:join['tie']+=1;continue
            order=[b[0] for b in sorted(rs,key=lambda b:-b[3])]
            lo=r['payout']<=2000;join['low' if lo else 'high']+=1
            t=rank_score if lo else rank_score_hi
            for j,b in enumerate(r['actual']):t[j,order.index(b)]+=1
            for b,rid,finish,*_ in rs:
                q=individual[rid]
                if lo:
                    q['lowStarts']+=1;q['lowBoats'][b-1]+=1
                    if finish in (1,2,3):q[['lowWins','lowSeconds','lowThirds'][finish-1]]+=1
                else:
                    q['highStarts']+=1;q['highTop3']+=int(finish<=3)
    # complete cases, train before the holdout cutoff.
    eligible=[r for r in rows if complete(r)]
    tr=[r for r in eligible if r['date']<='20261210'];te=[r for r in eligible if r['date']>'20261210']
    X,y=design(tr);Z,z=design(te);mask=np.array([r['payout']<=2000 for r in tr])
    models={}
    for name,w in [('all_train',train(X,y)),('low_train',train(X[mask],y[mask]))]:
        v=w.reshape(3,12);models[name]={'boatCoefficients':v[:,:6].round(5).tolist(),'featureCoefficients':v[:,6:].round(5).tolist(),'holdout':eval_model(Z,z,te,w),'daily':{date:eval_model(Z[idx],z[idx],[te[i] for i in idx],w) for date in sorted(set(r['date'] for r in te)) for idx in [[i for i,r in enumerate(te) if r['date']==date]]}}
    result=dict(schema='axis6_low_payout_inverse_v1',payoutLimit=2000,source='GitHub Actions artifact 17006648485 / run 49812230813',promotionAllowed=False,all=rates(rows),low=rates(low),high=rates(hi),daily={d:{'n':sum(r['date']==d for r in rows),'low':sum(r['date']==d for r in low)} for d in sorted({r['date'] for r in rows})},lowRankCounts=rank,scoreJoin=dict(join),lowScoreRankCounts=rank_score.tolist(),highScoreRankCounts=rank_score_hi.tolist(),complete=len(eligible),train=len(tr),trainLow=int(mask.sum()),holdout=len(te),holdoutLow=sum(r['payout']<=2000 for r in te),featureOrder=FIELDS,models=models,limits=['Refund/incident screening from artifact; completeness not independently reverified','Payout label used only in training cohort and evaluation, not inference','Complete cases only; no extrapolation to missing records','Holdout dates used in past research, not untouched independent holdout','ST sign reversed; z-score within race; coefficients are not 0-100 probabilities','Return assumes equal 100 yen per unique order, all holdout races, gross return'])
    # Descriptive only, based on realized low-payout cohort; baseline by boat, not actual course.
    denom=join['low']
    if denom:
        matched_low=[r for r in low if KEY(r) in h and len(h[KEY(r)])==6 and {b[0] for b in h[KEY(r)]}==set(range(1,7)) and len({b[1] for b in h[KEY(r)]})==6 and [b[0] for b in sorted(h[KEY(r)],key=lambda x:x[2])][:3]==r['actual'] and all(b[4] and b[5] and b[4]<b[5] and type(b[3]) in (int,float) for b in h[KEY(r)]) and len({b[3] for b in h[KEY(r)]})==6]
        assert len(matched_low)==denom
        base=[sum(b in r['actual'] for r in matched_low)/denom for b in range(1,7)]
        for rid,q in individual.items():
            n=q['lowStarts'];top=q['lowWins']+q['lowSeconds']+q['lowThirds']
            prior=sum(a*b for a,b in zip(q['lowBoats'],base))/n if n else None
            q['lowTop3Points']=round(100*(top+20*prior)/(n+20),3) if n else None
            q['boatAdjustedLiftPoints']=round(q['lowTop3Points']-100*prior,3) if n else None
        result['individualSummary']={'ids':len(individual),'lowIds':sum(v['lowStarts']>0 for v in individual.values()),'lowStarts5Plus':sum(v['lowStarts']>=5 for v in individual.values()),'lowStarts10Plus':sum(v['lowStarts']>=10 for v in individual.values()),'lowStarts20Plus':sum(v['lowStarts']>=20 for v in individual.values()),'boatTop3Baseline':base,'limits':'Conditional retrospective score: outcome-defined group; no causality or prospective probability. 20 pseudo-starts provisional. Boat rather than actual course.'}
        result['individual']={k:v for k,v in sorted(individual.items())}
    pathlib.Path(args.out).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:result[k] for k in ['low','high','scoreJoin','lowScoreRankCounts','highScoreRankCounts','complete','train','trainLow','holdout','holdoutLow','featureOrder']},ensure_ascii=False))
    for name,m in models.items():print(name,m['featureCoefficients'],m['holdout'])
if __name__=='__main__':main()
