import assert from 'node:assert/strict';
import {extractOfficialResultRacers} from './extract-official-result-racers.mjs';
const report=extractOfficialResultRacers({pages:[
 {date:'20261118',venue:2,race:2,status:'fetch_failed'},
 {date:'20261118',venue:2,race:3,status:'raw_html_saved',url:'https://www.boatrace.jp/owpc/pc/race/raceresult?rno=3&jcd=02&hd=20261118',html:'<html>no finish table</html>'}
]});
assert.equal(report.rows.length,2);
assert.equal(report.statusCounts.not_saved,1);
assert.equal(report.statusCounts.finish_table_not_found,1);
assert.equal(report.entryCoursesExtractedRaces,0);
assert.equal(report.independentlyVerifiedRaces,0);
console.log('Official result diagnostic status checks passed (synthetic only)');

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const worker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const start=worker.indexOf('function parseOfficialFinishOrder(html)'),end=worker.indexOf('// Normalize harmless typography',start);
assert.ok(start>=0&&end>start);
const parse=vm.runInNewContext(worker.slice(start,end)+';parseOfficialFinishOrder');
const table=rows=>'<table><tr><th>着</th><th>枠</th></tr>'+rows.map(([rank,boat])=>'<tr><td>'+rank+'</td><td>'+boat+'</td></tr>').join('')+'</table>';
const normal=Array.from({length:6},(_,i)=>[String(i+1),i+1]);
assert.equal(parse(table(normal)).verified,true);
for(const label of ['転','落','F','Ｌ','欠','失']){
 const rows=normal.map(x=>[...x]);rows[5][0]=label;
 const result=parse(table(rows));
 assert.equal(result.verified,false);
 assert.equal(result.reason,'official_nonfinish_excluded');
 assert.equal(result.excludedBoats[0].boat,6);
 assert.equal(result.finishOrder.length,0);
}
for(const rows of [normal.slice(0,5),normal.map((x,i)=>i===5?['?',6]:x),normal.map((x,i)=>i===5?['転',5]:x),normal.map((x,i)=>i===5?['転',6]:i===4?['4',5]:x)]){
 const result=parse(table(rows));assert.equal(result.verified,false);assert.notEqual(result.reason,'official_nonfinish_excluded');
}
console.log('Worker finish order and nonfinish exclusion fixtures passed');

const finishHTML='<table class="is-w495"><tr><th>着</th><th>枠</th><th>ボートレーサー</th><th>タイム</th></tr>'+Array.from({length:6},(_,i)=>'<tr><td>'+(i+1)+'</td><td>'+(i+1)+'</td><td><span class="is-fs12">'+(4001+i)+'</span><span class="is-fs18">選手'+i+'</span></td><td>1.50</td></tr>').join('')+'</table>';
const startHTML='<table><tr><th>スタート情報</th></tr>'+[2,1,3,4,5,6].map(b=>'<tr><td><span class="table1_boatImage1Number">'+b+'</span></td></tr>').join('')+'</table>';
const decisionHTML=x=>'<table><tr><th>決まり手</th></tr><tr><td>'+x+'</td></tr></table>';
const candidate=html=>extractOfficialResultRacers({pages:[{date:'20261118',venue:2,race:3,status:'raw_html_saved',url:'https://www.boatrace.jp/owpc/pc/race/raceresult?rno=3&jcd=02&hd=20261118',html:finishHTML+startHTML+html}]}).rows[0];
for(const x of ['逃げ','差し','まくり','まくり差し','抜き','恵まれ']){
 const r=candidate(decisionHTML(x));assert.equal(r.kimariteCandidate,x);assert.equal(r.kimariteIndependentlyVerified,false);assert.equal(r.actualEntryCoursesVerified,false);assert.equal(r.racers.find(x=>x.boat===2).actualEntryCourse,1);
}
assert.equal(candidate('').kimariteCandidate,null);
assert.equal(candidate(decisionHTML('不明')).kimariteCandidate,null);
assert.equal(candidate(decisionHTML('逃げ')+decisionHTML('差し')).kimariteCandidate,null);
assert.equal(candidate('<table><tr><th>別項目</th><td>まくり</td></tr></table>').kimariteCandidate,null);
console.log('AXIS_KIMARITE_FIXTURE passed');
