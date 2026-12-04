import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {appendArchiveEvidence} from './axis6-archive-d1-writer.mjs';
const sql=readFileSync(new URL('./axis6-race-archive.sql',import.meta.url),'utf8');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(sql);sqlite.exec(sql);
const db={prepare(q){return {bind(...params){return {q,params}}}},async batch(stmts){
 sqlite.exec('BEGIN');
 try{const results=stmts.map(({q,params})=>({success:true,meta:{changes:Number(sqlite.prepare(q).run(...params).changes)}}));sqlite.exec('COMMIT');return results;}
 catch(e){sqlite.exec('ROLLBACK');throw e;}
}};
const s={ready:true,schemaVersion:1,captureStatus:'server_timestamped_verified',source:'official_live_entry',date:'20261204',venue:15,race:12,capturedAt:'2026-12-04T08:00:00+09:00',cutoffAt:'2026-12-04T15:00:00+09:00',racers:Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4000+i),values:{nationalWinRate:5}}))};
const opts={db,enabled:true};
const count=t=>sqlite.prepare('SELECT COUNT(*) AS n FROM '+t).get().n;
assert.equal((await appendArchiveEvidence(s,{db})).stored,false);
assert.equal(count('axis_race_entries'),0);
assert.equal((await appendArchiveEvidence(s,opts)).changes,20);
assert.equal(count('axis_race_entries'),6);
assert.equal(count('axis_race_snapshots'),6);
assert.equal((await appendArchiveEvidence(s,opts)).duplicate,true);
const wrong=structuredClone(s);wrong.racers[5].racerId='9999';
assert.equal((await appendArchiveEvidence(wrong,opts)).stored,false);
assert.equal(count('axis_racers'),6);
const changed=structuredClone(s);changed.racers[5].values.nationalWinRate=9;
assert.equal((await appendArchiveEvidence(changed,opts)).stored,false);
assert.equal(count('axis_race_snapshots'),6);
const later={...s,capturedAt:'2026-12-04T09:00:00+09:00'};
assert.equal((await appendArchiveEvidence(later,opts)).changes,6);
assert.equal(count('axis_race_snapshots'),12);
assert.throws(()=>sqlite.prepare('INSERT INTO axis_race_entries VALUES (?,?,?,?,?)').run('20261204',15,11,1,4000));
assert.throws(()=>sqlite.prepare('INSERT INTO axis_prediction_history VALUES (?,?,?,?,?,?,?,?,?)').run('late','20261204',15,12,'test','1','2026-12-04T06:00:00Z','2026-12-04T06:00:00Z','{}'));
console.log('Archive SQLite integration tests passed');
