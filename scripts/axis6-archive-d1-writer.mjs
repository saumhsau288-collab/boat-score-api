import {planArchiveMigration} from './axis6-archive-migration-plan.mjs';
// Dedicated research database only. No automatic writes or Worker integration.
export async function appendArchiveEvidence(snapshot,{db,enabled=false}={}){
 const p=planArchiveMigration(snapshot);
 if(!p.ready)return {stored:false,reason:p.reason};
 if(enabled!==true)return {stored:false,reason:'research_writes_disabled'};
 if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function')return {stored:false,reason:'research_binding_missing'};
 const key=[p.date,p.venue,p.race];
 const statements=[];
 const add=(sql,...params)=>statements.push(db.prepare(sql).bind(...params));
 try{
  add('INSERT INTO axis_race_days(race_date) VALUES (?) ON CONFLICT(race_date) DO NOTHING',p.date);
  add('INSERT INTO axis_race_events(race_date,venue,race_number) VALUES (?,?,?) ON CONFLICT(race_date,venue,race_number) DO NOTHING',...key);
  for(const e of p.entries){
   add('INSERT INTO axis_racers(racer_id,racer_name) VALUES (?,?) ON CONFLICT(racer_id) DO NOTHING',e.racerId,e.racerName);
   // A conflicting boat assignment deliberately attempts an invalid NULL racer_id.
   // The NOT NULL constraint aborts the entire D1 batch; equal assignments are ignored.
   add('INSERT INTO axis_race_entries(race_date,venue,race_number,boat,racer_id) VALUES (?,?,?,?,?) ON CONFLICT(race_date,venue,race_number,boat) DO UPDATE SET racer_id=NULL WHERE axis_race_entries.racer_id<>excluded.racer_id',...key,e.boat,e.racerId);
   // Exact replays are no-ops; conflicting evidence is rejected atomically.
   add('INSERT INTO axis_race_snapshots(race_date,venue,race_number,boat,captured_at,cutoff_at,source,version,payload_json) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(race_date,venue,race_number,boat,captured_at,source,version) DO UPDATE SET payload_json=NULL WHERE axis_race_snapshots.payload_json<>excluded.payload_json OR axis_race_snapshots.cutoff_at<>excluded.cutoff_at',...key,e.boat,p.capturedAt,p.cutoffAt,p.source,p.version,e.payload);
  }
  const results=await db.batch(statements);
  if(!Array.isArray(results)||results.length!==statements.length||results.some(x=>x?.success!==true))return {stored:false,reason:'batch_not_confirmed'};
  const changes=results.reduce((n,x)=>n+(Number(x.meta?.changes)||0),0);
  return {stored:true,raceKey:p.raceKey,changes,duplicate:changes===0};
 }catch(e){return {stored:false,reason:'atomic_batch_rejected'};}
}
