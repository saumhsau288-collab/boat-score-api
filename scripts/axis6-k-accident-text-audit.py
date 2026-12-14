#!/usr/bin/env python3
"""Compare preserved service race identities and finishes with official K text.
No KV, deployment, mutation of archives, or claim of verified refund absence."""
import argparse,collections,hashlib,json,pathlib,re,runpy,unicodedata
K=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-parse-k-archive.py")))
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
status=re.compile(r"^\s*(F\d*|L\d*|転覆|転|落水|落|失格|失|欠場|欠|不完走|不|妨害失格|妨|フライング|出遅れ)\s+([1-6])\s+(\d{4})(?:\s|$)",re.I)
refund=re.compile(r"返還艇あり|返還艇(?:番)?\s*[:：]?\s*[1-6](?:\s|$)")
def markers(text):
    venue=race=None;out=collections.defaultdict(list)
    for raw in text.splitlines():
        line=unicodedata.normalize("NFKC",raw)
        m=re.fullmatch(r"\s*(\d{2})KBGN\s*",line)
        if m:venue=int(m[1]);race=None;continue
        if re.fullmatch(r"\s*\d{2}KEND\s*",line):venue=race=None;continue
        m=re.match(r"^\s*(\d{1,2})R\s+.*H\d{3,4}m",line)
        if m:race=int(m[1]);continue
        if venue is None or race is None:continue
        m=status.match(line)
        if m:out[venue,race].append(dict(kind="finish_status",status=m[1],boat=int(m[2]),racerId=m[3]))
        elif refund.search(line):out[venue,race].append(dict(kind="explicit_refund_marker"))
    return out
def compare(root,decoded):
    saved,_=L["load"](root);saved={k:g for k,g in saved.items() if g["source"]=="service"}
    assert len(saved)==1567
    sources={}; evidence={};counts=collections.Counter();daily=collections.defaultdict(collections.Counter);details=[]
    for f in sorted(decoded.rglob("*")):
        m=re.fullmatch(r"k(\d{6})\.txt",f.name,re.I)
        if not f.is_file() or not m:continue
        date="20"+m[1]
        if date in sources:raise ValueError("duplicate official date")
        raw=f.read_bytes();txt=raw.decode("cp932");normal,rejected=K["parse"](txt,date);marks=markers(txt)
        by={(r["venue"],r["race"]):r for r in normal}
        if len(by)!=len(normal):raise ValueError("duplicate official parsed identity")
        sources[date]=dict(decodedSha256=hashlib.sha256(raw).hexdigest(),normal=len(normal),rejected=len(rejected),marked=len(marks))
        for key,g in saved.items():
            if key[0]!=date:continue
            _,v,n=key;mark=marks.get((v,n),[]);r=by.get((v,n))
            a=sorted((x["finish"],x["boat"],x["racerId"]) for x in g["rows"])
            b=sorted((x[0],x[1],x[3]) for x in r["rows"]) if r else None
            kind="explicit_accident_or_refund" if mark else "normal_order_identity_match" if a==b else "normal_order_identity_mismatch" if r else "missing_or_nonstandard"
            evidence[key]=kind
            if kind!="normal_order_identity_match":details.append(dict(date=date,venue=v,race=n,status=kind,markers=mark))
    for (date,v,n),g in saved.items():
        kind=evidence.get((date,v,n),"official_date_unavailable")
        daily[date][kind]+=1;counts[kind]+=1
    assert sum(counts.values())==1567
    return dict(scope="official_K_text_independent_crosscheck",sources=sources,counts=counts,daily=daily,details=details,promotionAllowed=False,limits="Exact six-racer and finish match is evidence of normal finish only, not proof of no refund. Markers only in anchored result rows or explicit refund text. Missing or unparsed races remain unconfirmed. No payout, no retraining, no KV.")
def self_test():
    txt="21KBGN\n  1R 予選 H1800m 晴\n Ｆ 6 5066 選手\n  2R 予選 H1800m 晴\n 転 5 5065 選手\n  3R 予選 H1800m 晴\n 返還艇あり\n  4R 予選 H1800m 晴\n 返還なし\n 返還艇\n  01 1 5061 選手 F.01\n21KEND"
    a=markers(txt);assert set(a)=={(21,1),(21,2),(21,3)} and a[21,1][0]["status"]=="F"
    print("AXIS_K_ACCIDENT_FIXTURE passed")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--decoded",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:
        r=compare(a.root,a.decoded);a.out.write_text(json.dumps(r,ensure_ascii=False,sort_keys=True),encoding="utf8")
        print("AXIS_K_ACCIDENT_SUMMARY",json.dumps({k:v for k,v in r.items() if k!="details"},ensure_ascii=False))
