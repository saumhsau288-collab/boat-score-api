import assert from 'node:assert/strict';
import {buildArchiveIndex} from './axis6-archive-index.mjs';
// Derived read-only search. An absent racer match is not proof of non-participation.
export function searchArchive(indexes,query={}){
 const {date,venue,race,racerId}=query;
 if(date!==undefined&&(typeof date!=='string'||!/^20\d{6}$/.test(date)||!indexes.some(x=>x.date===date)))throw Error('Invalid or unloaded date');
 if(venue!==undefined&&(!Number.isInteger(venue)||venue<1||venue>24))throw Error('Invalid venue');
 if(race!==undefined&&(!Number.isInteger(race)||race<1||race>12))throw Error('Invalid race');
 if(racerId!==undefined&&(typeof racerId!=='string'||!/^\d{4}$/.test(racerId)))throw Error('Invalid racer ID');
 const rows=[];let examined=0,playerCoverageMissing=0;
 for(const index of indexes){
  if(date!==undefined&&index.date!==date)continue;
  for(const v of Object.values(index.venues)){
   if(venue!==undefined&&v.venue!==venue)continue;
   for(const s of Object.values(v.races)){
    if(race!==undefined&&s.race!==race)continue;
    examined++;
    const players=Object.values(s.players);
    if(players.length!==6)playerCoverageMissing++;
    const matches=racerId===undefined?players:players.filter(p=>p.racerId===racerId);
    if(racerId!==undefined&&!matches.length)continue;
    rows.push({date:s.date,venue:s.venue,race:s.race,morningPresent:!!s.morning,beforePresent:!!s.before,partialPresent:!!s.partial,excluded:!!s.exclusion,finishOrder:s.result?.finishOrder??null,players:matches.map(p=>({boat:p.boat,racerId:p.racerId,score:p.score,finish:s.result?s.result.finishOrder.indexOf(p.boat)+1:null}))});
   }
  }
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||a.venue-b.venue||a.race-b.race);
 return {rows,examined,playerCoverageMissing,scope:'loaded_archives_only'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',base={date,venue:21,race:1};
 const stats=Array.from({length:6},(_,i)=>({boat:i+1,racerId:String(4001+i)}));
 const m={date,venues:[21],records:[{...base,ready:true,officialVerified:true,statsVerified:true,capturedAt:'2026-12-04T00:00:00Z',deadlineAt:'2026-12-04T01:00:00Z',raceCard:{statsByBoat:stats}}]};
 const result={date,records:{'21:1':{...base,verified:true,finishOrder:[2,1,3,4,5,6]}}};
 const idx=buildArchiveIndex(date,m,null,result);
 assert.equal(searchArchive([idx],{date,venue:21}).rows.length,12);
 assert.equal(searchArchive([idx],{race:2}).rows[0].morningPresent,false);
 const q=searchArchive([idx],{racerId:'4001'});assert.equal(q.rows.length,1);assert.equal(q.rows[0].players[0].finish,2);assert.equal(q.playerCoverageMissing,11);
 assert.equal(searchArchive([idx],{racerId:'9999'}).rows.length,0);
 assert.equal(searchArchive([idx],{venue:22}).rows.length,0);
 assert.throws(()=>searchArchive([idx],{race:13}));assert.throws(()=>searchArchive([idx],{racerId:'400'}));assert.throws(()=>searchArchive([idx],{date:'20261203'}));
 console.log('AXIS_ARCHIVE_SEARCH_FIXTURE passed');
}
