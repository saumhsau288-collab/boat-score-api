import {readFile,writeFile} from 'node:fs/promises';
export function parseResults(text,date){
 const rows=[];let venue=null,race=null;const seen=new Set();
 for(const raw of text.split(/\r?\n/)){
  const line=raw.normalize('NFKC');
  const v=line.match(/^\s*(\d{2})KBGN\s*$/);
  if(v){venue=v[1];race=null;continue;}
  if(/^\s*\d{2}KEND/.test(line)){venue=null;race=null;continue;}
  const r=line.match(/^\s*(\d{1,2})R\s+.*\bH\d+m\b/);
  if(r){race=Number(r[1]);continue;}
  const m=line.match(/^\s*(0[1-6])\s+([1-6])\s+(\d{4})\s+/);
  if(!m||!venue||!race)continue;
  const key=[date,venue,race,m[2]].join(':');
  if(seen.has(key))throw Error('Duplicate '+key);
  seen.add(key);
  rows.push({date,venue,race,boat:Number(m[2]),racerId:m[3],finish:Number(m[1]),grade:null});
 }
 return rows;
}
if(process.argv[2]){
 const [path,date,out]=process.argv.slice(2);
 const rows=parseResults(new TextDecoder('shift_jis',{fatal:true}).decode(await readFile(path)),date);
 if(!rows.length)throw Error('No normal finish rows parsed');
 await writeFile(out,JSON.stringify(rows,null,2));
 console.log(JSON.stringify({rows:rows.length,racers:new Set(rows.map(x=>x.racerId)).size,venues:new Set(rows.map(x=>x.venue)).size}));
}
