#!/usr/bin/env python3
"""Collect six explicitly verified single-grade SG meetings from the official annual schedule.
The mixed November SG/G2 meeting is deliberately excluded pending race-grade evidence.
"""
import argparse, collections, datetime as dt, hashlib, importlib.util, json, pathlib, subprocess, tempfile, time, urllib.request
spec=importlib.util.spec_from_file_location('join',pathlib.Path(__file__).with_name('axis6-join-competition-history.py'))
join=importlib.util.module_from_spec(spec);spec.loader.exec_module(join)
SCHEDULE='https://www.boatrace.jp/owpc/pc/race/gradesch?hcd=01'
EVENTS={
 'classic':('20260324','20260329','07','第61回ボートレースクラシック'),
 'allstar':('20260526','20260531','06','第53回ボートレースオールスター'),
 'grandchampion':('20260623','20260628','14','第36回グランドチャンピオン'),
 'ocean':('20260728','20260802','11','第31回オーシャンカップ'),
 'memorial':('20260825','20260830','01','第72回ボートレースメモリアル'),
 'derby':('20261027','20261101','13','第73回ボートレースダービー'),
}
def dates(a,b):
 start=dt.date.fromisoformat(a[:4]+'-'+a[4:6]+'-'+a[6:])
 end=dt.date.fromisoformat(b[:4]+'-'+b[4:6]+'-'+b[6:])
 return [(start+dt.timedelta(days=n)).strftime('%Y%m%d') for n in range((end-start).days+1)]
def download(date,kind):
 stem=kind.lower()+date[2:]
 url=f'https://www1.mbrace.or.jp/od2/{kind}/{date[:6]}/{stem}.lzh'
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=45) as r: raw=r.read(4000001)
 if not 20<len(raw)<=4000000 or raw[2:5]!=b'-lh':raise ValueError('invalid LZH')
 with tempfile.TemporaryDirectory() as d:
  p=pathlib.Path(d)/'archive.lzh';p.write_bytes(raw)
  names=subprocess.check_output(['bsdtar','-tf',str(p)],text=True).splitlines()
  files=[n for n in names if n.upper()==stem.upper()+'.TXT']
  if len(files)!=1:raise ValueError('unexpected archive member')
  doc=subprocess.check_output(['bsdtar','-xOf',str(p),files[0]]).decode('cp932')
 return doc,hashlib.sha256(raw).hexdigest(),url
def main():
 p=argparse.ArgumentParser();p.add_argument('--event',choices=EVENTS,required=True);p.add_argument('--base',required=True);p.add_argument('--out',required=True);a=p.parse_args()
 start,end,venue,title=EVENTS[a.event]
 title=join.norm(title);meeting=f'{venue}:{start}:{title}'
 captured=dt.datetime.now(dt.timezone.utc);x=json.load(open(a.base,encoding='utf8'))
 assert x['version']=='axis6_official_index_v1' and len(x['racers'])==1658
 assert not any(r.get('competitionHistory') for r in x['racers'].values())
 histories=collections.defaultdict(list);days={};allcounts=collections.Counter()
 for day in dates(start,end):
  c=collections.Counter();details={}
  try:
   docs={}
   for kind in ['B','K']:
    doc,sha,url=download(day,kind);docs[kind]=join.parse(doc,kind,day);details[kind]={'sha256':sha,'url':url};time.sleep(1)
   b={k:v for k,v in docs['B'].items() if k[1]==venue};k={key:v for key,v in docs['K'].items() if key[1]==venue}
   # Accept only complete, identity-matched individual races; never infer missing boats.
   if any(v['title']!=title for v in [*b.values(),*k.values()]):raise ValueError('meeting title mismatch')
   verified={}
   for race in range(1,13):
    br={key:v for key,v in b.items() if key[2]==race}
    kr={key:v for key,v in k.items() if key[2]==race}
    if len(br)!=6 or len(kr)!=6 or br.keys()!=kr.keys() or len({v['racerId'] for v in kr.values()})!=6 or any(br[key]['racerId']!=v['racerId'] for key,v in kr.items()):
     c['excludedRaces']+=1;continue
    verified.update(kr);c['verifiedRaces']+=1
   if not verified:raise ValueError('no complete matched races')
   for (_,_,race,boat),r in verified.items():
    c['identityMatched']+=1
    if r['racerId'] not in x['racers']:c['missingBaseAbility']+=1;continue
    histories[r['racerId']].append({'date':day,'raceId':f'{day}:{venue}:{race}','meetingId':meeting,'grade':'SG','gradeScope':'meeting','singleGradeMeeting':True,'verified':True,'boat':boat,'finish':r['finish'],'resultStatus':r['resultStatus'],'sourceUrl':SCHEDULE,'gradeProofUrl':f'https://www.boatrace.jp/owpc/pc/race/raceresult?hd={end}&jcd={venue}&rno=12','archiveUrl':details['K']['url'],'availableAt':dt.datetime.now(dt.timezone.utc).isoformat()})
    c['joined']+=1
   c['success']=int(c['verifiedRaces']==12)
   c['partial']=int(c['verifiedRaces']<12)
  except Exception as e:details['error']=str(e);c['failed']=1
  days[day]={'counts':dict(c),'archive':details};allcounts.update(c)
  print('AXIS_SG_DAY '+json.dumps({'event':a.event,'date':day,**days[day]},ensure_ascii=False),flush=True)
 for rid,rows in histories.items():x['racers'][rid]['competitionHistory']={'racerId':rid,'coverageComplete':False,'coverageStart':rows[0]['date'],'coverageThrough':rows[-1]['date'],'rows':rows}
 now=dt.datetime.now(dt.timezone.utc)
 x['availableFrom']=max(x['availableFrom'],(now.date()+dt.timedelta(days=1)).strftime('%Y%m%d'))
 x['competitionHistoryScope']='verified single-grade SG meeting archive, partial calendar coverage'
 out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True)
 (out/'axis6-official-index.json').write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')),encoding='utf8')
 report={'event':a.event,'meetingId':meeting,'officialSchedule':SCHEDULE,'days':days,'totals':dict(allcounts),'racers':len(histories),'complete':allcounts['success']==len(dates(start,end))}
 (out/'event-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
 print('AXIS_SG_EVENT '+json.dumps({k:v for k,v in report.items() if k!='days'},ensure_ascii=False),flush=True)
 if not allcounts['joined']:raise SystemExit('no verified SG entries')
if __name__=='__main__':main()
