#!/usr/bin/env python3
"""Read official daily K archive result tables; fail closed on ambiguous rows."""
import argparse, collections, json, pathlib, re, unicodedata, datetime, hashlib
NAMES='桐生 戸田 江戸川 平和島 多摩川 浜名湖 蒲郡 常滑 津 三国 びわこ 住之江 尼崎 鳴門 丸亀 児島 宮島 徳山 下関 若松 芦屋 福岡 唐津 大村'.split()
METHODS=['逃げ','差し','まくり','まくり差し','抜き','恵まれ']
def norm(s): return unicodedata.normalize('NFKC',s)
def parse(text,date):
    venue=None; race=None; method=None; fixed=False; race_label=''; rows=[]; metrics=[]; out=[]; rejected=[]; seen=set()
    def flush():
        nonlocal rows,metrics,method,race
        if race is None: return
        key=(venue,race)
        if venue is not None and method in METHODS and len(rows)==6 and all(sorted(x[i] for x in rows)==list(range(1,7)) for i in (0,1,2)) and len(set(x[3] for x in rows))==6 and key not in seen:
            seen.add(key)
            out.append(dict(date=date,venue=venue,race=race,method=method,entryFixed=fixed,raceLabel=race_label,rows=sorted(rows),postRaceMetrics=sorted(metrics,key=lambda x:x['boat'])))
        else: rejected.append(dict(venue=venue,race=race,rows=len(rows),method=method))
        race=None;method=None;rows=[];metrics=[]
    for raw in text.splitlines():
        line=norm(raw)
        # Official K section markers (e.g. 21KBGN) provide the venue identity.
        m=re.fullmatch(r'\s*(\d{2})KBGN\s*',line)
        if m:
            flush(); venue=int(m[1]);venue=venue if 1<=venue<=24 else None;continue
        if re.fullmatch(r'\s*\d{2}KEND\s*',line):
            flush();venue=None;continue
        m=re.match(r'^\s*(\d{1,2})R\s+.*H\d{3,4}m',line)
        if m:
            flush();race=int(m[1]);race=race if 1<=race<=12 else None;fixed='進入固定' in line;race_label=line[m.end(1)+1:line.index('H',m.end(1))].strip();continue
        if race is None:continue
        if '登番' in line and '進入' in line and 'ﾚｰｽﾀｲﾑ' in raw:
            method=next((x for x in sorted(METHODS,key=len,reverse=True) if line.rstrip().endswith(x)),None);continue
        if method is None:continue
        m=re.fullmatch(r'\s*(0[1-6])\s+([1-6])\s+(\d{4})\s+.+?\s+\d{1,3}\s+\d{1,3}\s+(\d\.\d{2})\s+([1-6])\s+(\d\.\d{2})\s+(?:\d+\.\d+\.\d+|\.\s*\.)\s*',line)
        if m:
            rows.append((int(m[1]),int(m[2]),int(m[5]),m[3]))
            ex=float(m[4]); st=float(m[6])
            metrics.append(dict(boat=int(m[2]),exhibitionTime=ex if 5<=ex<=9 else None,actualST=st if 0<=st<=.5 else None))
    flush()
    return out,rejected
def summarize(records):
    result=[]
    for venue in range(25):
        rs=[r for r in records if venue==0 or r['venue']==venue]
        counts=[[0]*3 for _ in range(6)];methods={m:0 for m in METHODS};by_course=[{m:0 for m in METHODS} for _ in range(6)]
        for r in rs:
            for rank,boat,course,racer in r['rows'][:3]:counts[course-1][rank-1]+=1
            methods[r['method']]+=1;by_course[r['rows'][0][2]-1][r['method']]+=1
        result.append(dict(venue=venue,n=len(rs),counts=counts,methods=methods,methodsByWinningCourse=by_course))
    return result
def summarize_entry_changes(records):
    players={}
    for r in records:
        if r.get('entryFixed'):continue
        for rank,boat,course,racer in r['rows']:
            player=players.setdefault(racer,{})
            row=player.setdefault(str(boat),dict(n=0,inward=0,outward=0,same=0,courseCounts=[0]*6))
            row['n']+=1;row['inward']+=int(course<boat);row['outward']+=int(course>boat);row['same']+=int(course==boat);row['courseCounts'][course-1]+=1
    return players
def self_test():
    sample='21KBGN\n  1R 予選 H1800m 晴\n  着 艇 登番 選手名 ﾓｰﾀｰ ﾎﾞｰﾄ 展示 進入 ｽﾀｰﾄﾀｲﾐﾝｸ ﾚｰｽﾀｲﾑ まくり差し\n'
    sample+='\n'.join(f'  0{i}  {i} 506{i} 選 手 16 137 6.75 {7-i} 0.10 1.47.0' for i in range(1,7))+'\n21KEND\n'
    r,b=parse(sample,'20261204');assert len(r)==1 and not b and r[0]['method']=='まくり差し'
    assert summarize(r)[21]['counts'][5][0]==1
    assert r[0]['postRaceMetrics'][0]==dict(boat=1,exhibitionTime=6.75,actualST=.10)
    assert parse(sample.replace('0.10','0.99'),'20261204')[0][0]['postRaceMetrics'][0]['actualST'] is None
    assert summarize_entry_changes(r)['5066']['6']['inward']==1
    assert summarize_entry_changes(r)['5061']['1']['outward']==1
    assert not parse(sample.replace('06  6','転  6'),'20261204')[0]
    print('AXIS_K_ARCHIVE_FIXTURE passed')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--self-test',action='store_true');p.add_argument('--root',type=pathlib.Path);p.add_argument('--out',type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        records=[]; rejects=[]; dates=[]; sources=[]
        for f in sorted(a.root.rglob('*')):
            m=re.fullmatch(r'k(\d{6})\.txt',f.name,re.I)
            if not f.is_file() or not m:continue
            date='20'+m[1];datetime.datetime.strptime(date,'%Y%m%d')
            if date in dates:raise ValueError('duplicate day')
            dates.append(date);raw=f.read_bytes();r,b=parse(raw.decode('cp932'),date);records.extend(r);rejects.extend(b)
            sources.append(dict(date=date,file=f.name,sha256=hashlib.sha256(raw).hexdigest(),accepted=len(r),rejected=len(b)))
            print('AXIS_K_ARCHIVE_DAY',json.dumps(dict(date=date,accepted=len(r),rejected=len(b),venues=sorted(set(x['venue'] for x in r)),rejectedSample=b[:3]),ensure_ascii=False))
        if not records:raise ValueError('no complete races parsed')
        result=dict(dates=dates,sources=sources,accepted=len(records),rejected=len(rejects),profiles=summarize(records),racerEntryProfiles=summarize_entry_changes(records),raceRecords=records,scope='official_K_archive_complete_normal_finish_only_parser_candidate_not_independently_checked')
        a.out.write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
        for row in result['profiles']:print('AXIS_K_VENUE',json.dumps(row,ensure_ascii=False))
