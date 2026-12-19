// node scripts/axis6-favorite-extension-audit.mjs < single-audit-job.log
// Reads aggregate diagnostics from axis6-mode-selection-bias.mjs --favorite-hits.
// No archive access or writes. Only verified, eligible finishes enter denominators.
// A/B/C were selected on Dec 14-18. Do not tune these filters on subsequent days.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const days=new Map();
for(const line of readFileSync(0,'utf8').split(/\r?\n/)){
  const m=line.match(/\bRSEL_(PAIR15_DIAG|PAIR25_SLOTS|INTEGRATED_FAVORITE|HITS_ONLY) (\[.*\])\s*$/);
  if(!m)continue;
  const [date,...data]=JSON.parse(m[2]);
  assert(/^\d{8}$/.test(date));
  const day=days.get(date)??new Map();
  const key=m[1]==='HITS_ONLY'?data.shift():m[1];
  assert(!day.has(key),'Duplicate input for '+date+' '+key);
  day.set(key,data);
  days.set(date,day);
}
assert(days.size,'Missing audit diagnostics');
const count=rows=>[rows.length,rows.reduce((n,r)=>n+r.hit,0)];
const totals={exploration:[],forward:[]};
function report(date,rows){
  const out={};
  for(const group of ['base','A','B','C','extra','combined','BC','baseBC']){
    out[group]=count(rows.filter(({label})=>{
      if(group==='extra')return label!=='base';
      if(group==='combined')return true;
      if(group==='BC')return label==='B'||label==='C';
      if(group==='baseBC')return label!=='A';
      return group===label;
    }));
  }
  console.log(date,JSON.stringify(out));
}
console.log('Each pair is [verified races, hits]. Extra selections with pending results are not visible.');
for(const [date,day] of [...days].sort(([a],[b])=>a.localeCompare(b))){
  const rows=[],previous=[];
  function add(n,label,hit){
    assert(Number.isSafeInteger(n)&&n>0&&n<1000);
    for(let i=0;i<n;i++){
      const row={label,hit:Number(hit)};
      if(label)rows.push(row);
      previous.push(row);
    }
  }
  for(const [key,n] of Object.entries(day.get('PAIR15_DIAG')[0])){
    const [section,third,bits,depth]=key.split('/');
    assert(/^[01]{12}$/.test(bits)&&/^[0-3]$/.test(depth));
    if(section==='low')continue; // Require 2nd to 3rd score gap >=20.
    assert(section==='removed'?third==='3':section==='kept'&&/^[246]$/.test(third));
    // A requires |ST3-ST4| >= .02 in hundredths. B uses raw ST3 < ST4.
    const label=third==='6'?(bits[6]==='0'?'A':null):
      third==='3'?(bits[7]==='1'?'B':null):'base';
    add(n,label,depth==='3');
  }
  for(const [key,n] of Object.entries(day.get('PAIR25_SLOTS')[0])){
    // Input already requires |ST3-ST4| >= .02. C requires gap >=20 and ST1 <= ST2.
    const [bits,slot]=key.split('/');
    assert(/^[01]{7}$/.test(bits)&&Number.isInteger(+slot)&&Math.abs(+slot)<=10);
    const label=bits[0]==='1'?(bits[4]==='1'?'base':null):(bits[1]==='1'?'C':null);
    add(n,label,+slot>0);
  }
  assert.deepEqual(count(previous),day.get('previous').slice(2,4));
  assert.deepEqual(count(rows.filter(r=>r.label==='base')),day.get('INTEGRATED_FAVORITE').slice(1));
  report(date,rows);
  totals[date<'20261219'?'exploration':'forward'].push(...rows);
}
for(const [period,rows] of Object.entries(totals))report(period,rows);
