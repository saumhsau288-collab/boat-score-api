import {readFile} from 'node:fs/promises';
import {compareSelections} from './axis6-selection-fusion-research.mjs';
const path=process.argv[2];
if(!path) throw Error('Usage: node scripts/axis6-selection-run.mjs <normalized-races.json>');
const data=JSON.parse(await readFile(path,'utf8'));
const rows=Array.isArray(data)?data:data.rows;
if(!Array.isArray(rows)||!rows.length) throw Error('No normalized race rows');
for(const r of rows){
 if(!['main','single','combined'].includes(r.category)||typeof r.eligible!=='boolean'||!Array.isArray(r.orders)||r.orders.length!==10||new Set(r.orders).size!==10||!Number.isFinite(r.payoutScore)||r.payoutScore<0||r.payoutScore>1||!Number.isInteger(r.agreement)||!Array.isArray(r.boats)||typeof r.venueFit!=='boolean') throw Error('Invalid normalized race schema');
}
console.log(JSON.stringify(compareSelections(rows),null,2));
