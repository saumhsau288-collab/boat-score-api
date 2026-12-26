#!/usr/bin/env python3
"""Join official B/K archives and verified meeting metadata to racer history.
Meeting-grade evidence is separate from race-level grade evidence; ambiguous
joint events are not assigned a race grade. Never claim full annual coverage.
"""
import argparse, collections, datetime as dt, json, pathlib, re, unicodedata, zipfile

def norm(x):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', x))

GRADE={'is-SGa':'SG','is-G1b':'G1','is-G3b':'G3','is-ippan':'GENERAL'}
EXTRA={'is-lady','is-venus','is-rookie__3rdadd'}

def parse_meeting(m):
    marks=set(m.get('markers',[]))
    grade=marks & GRADE.keys()
    if len(grade)!=1 or marks-(GRADE.keys()|EXTRA):
        return None
    # Do not assign a meeting-wide grade to a combined upper-grade event.
    g=GRADE[next(iter(grade))]
    # Official record lists both Grand Prix and Grand Prix Series under SG.
    same_grade_grand_prix=(g=='SG' and m['venue']=='24' and
        '20261215'<=m['date']<='20261220' and norm(m['title'])=='第41回グランプリ/グランプリシリーズ')
    if g in ('SG','G1') and re.search(r'[/／]|併催|同時開催',m.get('title','')) and not same_grade_grand_prix:
        return None
    p=re.match(r'(\d{1,2})/(\d{1,2})-',unicodedata.normalize('NFKC',m['period']))
    if not p:return None
    date=dt.datetime.strptime(m['date'],'%Y%m%d').date()
    start=dt.date(date.year,int(p[1]),int(p[2]))
    if start>date:start=start.replace(year=start.year-1)
    if not 0<=(date-start).days<=14:return None
    return g, f"{m['venue']}:{start:%Y%m%d}:{norm(m['title'])}", ('https://www.boatrace.jp/owpc/pc/data/record/list?category=1800' if same_grade_grand_prix else None)

def parse(text,kind,date):
    text=unicodedata.normalize('NFKC',text)
    groups=re.split(r'(?m)^(\d{2})'+kind+r'BGN[ \t]*\r?$',text)
    result={}
    for i in range(1,len(groups),2):
        venue,body=groups[i:i+2]
        lines=body.splitlines()
        header=next((j for j,l in enumerate(lines[:15]) if '***' in l and ('競走成績' if kind=='K' else '番組表') in l),None)
        if header is None:continue
        title=next((x.strip() for x in lines[header+1:header+4] if x.strip()),'')
        race=None
        if kind=='K': row=re.compile(r'^\s*([0-9A-Z]{2})\s+([1-6])\s+(\d{4})\s')
        else: row=re.compile(r'^\s*([1-6])\s+(\d{4})(?=\D)')
        for l in lines:
            h=re.match(r'^\s*(\d{1,2})R\s+.*H\d+\s*m',l)
            if h:race=int(h[1]);continue
            if race is None: continue
            m=row.match(l)
            if not m:continue
            boat,racer=m.groups()[-2:]
            key=(date,venue,race,int(boat))
            if key in result:raise ValueError(f'duplicate {kind} {key}')
            finish=int(m[1]) if kind=='K' and m[1] in ('01','02','03','04','05','06') else None
            # For K records store the actual status separately, including F/L/事故.
            result[key]={'racerId':racer,'title':norm(title),'finish':finish,'resultStatus':m[1] if kind=='K' else None}
    return result

def files_from_zip(path):
    with zipfile.ZipFile(path) as z:
        for n in z.namelist():
            m=re.fullmatch(r'extracted/([bk])(\d{6})/[BK]\d{6}\.utf8\.txt',n)
            if m:yield '20'+m[2],m[1].upper(),z.read(n).decode('utf8')

def files_from_dir(path):
    for n in pathlib.Path(path).glob('**/*.utf8.txt'):
        m=re.fullmatch(r'([BK])(\d{6})\.utf8\.txt',n.name,re.I)
        if m:yield '20'+m[2],m[1].upper(),n.read_text(encoding='utf8')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--archives',required=True);p.add_argument('--grades',required=True)
    p.add_argument('--index',required=True);p.add_argument('--out',required=True)
    p.add_argument('--retrieved-at',default=None)
    a=p.parse_args()
    captured=dt.datetime.fromisoformat(a.retrieved_at.replace('Z','+00:00')) if a.retrieved_at else dt.datetime.now(dt.timezone.utc)
    if captured.tzinfo is None:raise ValueError('retrieved-at must include timezone')
    # Conservative as-of date strictly later than collection UTC date.
    asof=(captured.astimezone(dt.timezone.utc).date()+dt.timedelta(days=1)).strftime('%Y%m%d')
    grades=json.load(open(a.grades,encoding='utf8'))
    gm={}
    for m in grades['rows']:
        k=(m['date'],m['venue'])
        if k in gm:raise ValueError('duplicate meeting metadata')
        gm[k]=m
    x=json.load(open(a.index,encoding='utf8'))
    if x['version']!='axis6_official_index_v1' or len(x['racers'])!=1658:raise ValueError('unexpected base index')
    grouped=collections.defaultdict(dict)
    for date,kind,t in (files_from_zip(a.archives) if zipfile.is_zipfile(a.archives) else files_from_dir(a.archives)):
        if kind in grouped[date]:raise ValueError('duplicate archive')
        grouped[date][kind]=t
    histories=collections.defaultdict(list); counts=collections.Counter(); perday={}
    for date,docs in sorted(grouped.items()):
        c=collections.Counter()
        if set(docs)!={'B','K'}:perday[date]={'missing_pair':1};continue
        b,k=parse(docs['B'],'B',date),parse(docs['K'],'K',date)
        for key,row in k.items():
            _,v,r,boat=key
            c['resultRows']+=1
            if key not in b or b[key]['racerId']!=row['racerId'] or b[key]['title']!=row['title']:
                c['identityMismatch']+=1;continue
            c['identityMatched']+=1
            m=gm.get((date,v))
            if not m or norm(m['title'])!=row['title']:
                c['meetingMismatch']+=1;continue
            grade=parse_meeting(m)
            if not grade:c['unresolvedGrade']+=1;continue
            if row['racerId'] not in x['racers']:
                c['missingBaseAbility']+=1;continue
            g,meeting,grade_proof=grade
            rec={'date':date,'raceId':f'{date}:{v}:{r}','meetingId':meeting,'grade':g,
                 'gradeScope':'meeting','singleGradeMeeting':True,'verified':True,'finish':row['finish'],
                 'resultStatus':row['resultStatus'],'sourceUrl':m['sourceUrl'],
                 'archiveUrl':f'https://www1.mbrace.or.jp/od2/K/{date[:6]}/k{date[2:]}.lzh',
                 'availableAt':captured.isoformat()}
            if grade_proof:rec['gradeProofUrl']=grade_proof
            histories[row['racerId']].append(rec);c[g]+=1;c['joined']+=1
        counts.update(c);perday[date]=dict(c)
    if not counts['joined']:raise ValueError('No matched rows')
    for rid,rows in histories.items():
        x['racers'][rid]['competitionHistory']={'racerId':rid,'coverageComplete':False,'rows':rows,
            'coverageStart':min(grouped),'coverageThrough':max(grouped)}
    x['availableFrom']=max(x['availableFrom'],asof)
    x['competitionHistoryScope']='meeting-grade research; partial archive coverage'
    out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True)
    (out/'axis6-official-index.json').write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    report={'asOf':x['availableFrom'],'baseRacers':len(x['racers']),'linkedRacers':len(histories),
            'days':perday,'totals':dict(counts),'gradeMapErrors':grades.get('errors',[])}
    (out/'join-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':main()
