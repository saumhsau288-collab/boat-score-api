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
