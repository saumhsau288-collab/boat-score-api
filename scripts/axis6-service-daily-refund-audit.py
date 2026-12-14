#!/usr/bin/env python3
"""Independent public daily payout marker comparison; no credentials or KV writes."""
import argparse, json, re, unicodedata, urllib.request, urllib.parse, collections, pathlib, hashlib, runpy, time
from html.parser import HTMLParser
L=runpy.run_path(str(pathlib.Path(__file__).with_name("axis6-racer-combined-profiles-90d.py")))
class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows=[]; self.row=None; self.cell=None; self.text=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="tr":
            self.row=[]; self.cell=None
        elif tag in ("td","th") and self.row is not None:
            self.cell={"text":[],"href":[],"attrs":[]}
        if self.cell is not None:
            if tag=="a" and a.get("href"): self.cell["href"].append(a["href"])
            for k in ("title","alt","aria-label","class"):
                if a.get(k): self.cell["attrs"].append(a[k])
    def handle_data(self,data):
        self.text.append(data)
        if self.cell is not None: self.cell["text"].append(data)
    def handle_endtag(self,tag):
        if tag in ("td","th") and self.cell is not None and self.row is not None:
            self.row.append(self.cell); self.cell=None
        elif tag=="tr" and self.row is not None:
            self.rows.append(self.row); self.row=None; self.cell=None
def norm(v): return unicodedata.normalize("NFKC",v)
def compact(c): return re.sub(r"\s+","",norm("".join(c["text"])))
def linkids(c,date):
    out=set()
    for href in c["href"]:
        u=urllib.parse.urlsplit(href)
        if not u.path.endswith("/raceresult") and u.path!="raceresult": continue
        q=urllib.parse.parse_qs(u.query)
        try:
            if q["hd"]!=[date]: continue
            v,r=int(q["jcd"][0]),int(q["rno"][0])
            if 1<=v<=24 and 1<=r<=12: out.add((v,r))
        except (ValueError,KeyError,IndexError): continue
    return out
def parse_daily(raw,date):
    parser=Parser();parser.feed(raw.decode("utf-8",errors="strict"))
    alltext=norm("".join(parser.text))
    if "本日の払戻金一覧" not in alltext or f"{int(date[4:6])}月{int(date[6:])}日" not in alltext:raise ValueError("identity")
    if "返還艇あり" not in alltext:raise ValueError("refund legend missing")
    entries=collections.defaultdict(list)
    for row in parser.rows:
        for i in range(1,len(row)-1):
            c=row[i];price=compact(c);ids=linkids(c,date)
            if len(ids)!=1 or not re.fullmatch(r"[¥￥][0-9,]+",price):continue
            k=next(iter(ids));before=row[i-1];after=row[i+1]
            combo=compact(before);pop=compact(after)
            if not re.fullmatch(r"[1-6]{3}",combo) or len(set(combo))!=3:continue
            marker=" ".join(after["attrs"]+[pop])
            marked="返" in pop or "返還" in marker or "refund" in marker.lower()
            status="refund_marked" if marked else "numeric_popularity_no_refund_marker" if re.fullmatch(r"[0-9]{1,3}",pop) and 1<=int(pop)<=120 and linkids(after,date)==ids else "marker_unknown"
            yen=int(price[1:].replace(",",""))
            if yen>0:entries[k].append(dict(combo=list(map(int,combo)),payout=yen,status=status))
    return entries
def classify(entries,key,expected):
    rows=entries.get(key,[])
    if any(x["status"]=="refund_marked" for x in rows):return "refund_marked",None
    if len(rows)!=1:return "missing_or_ambiguous",None
    q=rows[0]
    if q["combo"]!=expected:return "order_mismatch",None
    if q["status"]!="numeric_popularity_no_refund_marker":return "marker_unknown",None
    return "daily_no_refund_marker",q["payout"]
def self_test():
    date="20261213";url="/owpc/pc/race/raceresult?hd=20261213&amp;jcd=01&amp;rno=1"
    def html(pop):return f'<html>本日の払戻金一覧 12月13日 返還艇あり<table><tr><td>123</td><td><a href="{url}">¥1,000</a></td><td><a href="{url}">{pop}</a></td></tr></table></html>'.encode()
    assert classify(parse_daily(html("1"),date),(1,1),[1,2,3])==("daily_no_refund_marker",1000)
    assert classify(parse_daily(html("返"),date),(1,1),[1,2,3])==("refund_marked",None)
    assert classify(parse_daily(html("1"),date),(1,1),[2,1,3])[0]=="order_mismatch"
    assert classify(parse_daily(html("1"),date),(1,2),[1,2,3])[0]=="missing_or_ambiguous"
    print("AXIS_DAILY_REFUND_SERVICE_FIXTURE passed")
def run(root,out):
    saved,_=L["load"](root);saved={k:g for k,g in saved.items() if g["source"]=="service"}
    assert len(saved)==1567
    sources=[];checks=[];entriesByDate={}
    dates=sorted({k[0] for k in saved})
    for date in dates:
        url=f"https://www.boatrace.jp/owpc/pc/race/pay?hd={date}"
        try:
            with urllib.request.urlopen(url,timeout=25) as response:
                if response.geturl()!=url:raise ValueError("unexpected redirect")
                raw=response.read(4_000_001)
            if not 0<len(raw)<=4_000_000:raise ValueError("size")
            entries=parse_daily(raw,date);entriesByDate[date]=entries
            p=dict(date=date,source=url,sha256=hashlib.sha256(raw).hexdigest(),entries=len(entries),positiveControls=sum(any(x["status"]=="refund_marked" for x in v) for v in entries.values()),status="parsed")
        except Exception as e:
            p=dict(date=date,source=url,status="blocked",reason=type(e).__name__+":"+str(e)[:120])
        sources.append(p);print("AXIS_DAILY_REFUND_SOURCE",json.dumps(p,ensure_ascii=False),flush=True)
        if p["status"]=="blocked" and getattr(locals().get("e",None),"code",None) in (403,429,503):break
        if p["status"]=="blocked":break
        time.sleep(1)
    for (date,v,n),g in sorted(saved.items()):
        expected=[r["boat"] for r in sorted(g["rows"],key=lambda r:r["finish"])[:3]]
        status,pay=classify(entriesByDate[date],(v,n),expected) if date in entriesByDate else ("daily_unavailable",None)
        checks.append(dict(date=date,venue=v,race=n,status=status,payout=pay))
    counts=collections.Counter(x["status"] for x in checks);assert sum(counts.values())==1567
    summary=dict(n=len(checks),datesParsed=len(entriesByDate),counts=counts,promotionAllowed=False,limits="Daily table marker is corroboration, not individual verified refund status. No purchase recommendations, no model changes. Missing, ambiguous and blocked dates remain unknown.")
    out.write_text(json.dumps(dict(summary=summary,sources=sources,checks=checks),ensure_ascii=False),encoding="utf8")
    print("AXIS_DAILY_REFUND_SERVICE_SUMMARY",json.dumps(summary,ensure_ascii=False))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--root",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:run(a.root,a.out)
