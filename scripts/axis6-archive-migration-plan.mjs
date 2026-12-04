// Pure migration planner for verified pre-deadline racer evidence.
// No database access or writes. Caller must separately review and apply.
export function planArchiveMigration(s) {
 const reject=reason=>({ready:false,reason});
 if(s?.ready!==true||s.schemaVersion!==1||s.captureStatus!=='server_timestamped_verified'||s.source!=='official_live_entry')return reject('unverified_source');
 const {date,venue,race,racers}=s;
 if(typeof date!=='string'||!/^\d{8}$/.test(date))return reject('invalid_date');
 const iso=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6);
 const day=new Date(iso+'T00:00:00Z');
 if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==iso)return reject('invalid_date');
 if(!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reject('invalid_race');
 const capture=Date.parse(s.capturedAt),cutoff=Date.parse(s.cutoffAt);
 if(!Number.isFinite(capture)||!Number.isFinite(cutoff)||capture>=cutoff)return reject('invalid_capture');
 if(!Array.isArray(racers)||racers.length!==6)return reject('invalid_entries');
 const boats=new Set(),ids=new Set(),entries=[];
 for(const x of racers){
  if(!Number.isInteger(x?.boat)||x.boat<1||x.boat>6||boats.has(x.boat))return reject('invalid_boat');
  if(!/^[1-9]\d{0,8}$/.test(String(x.racerId))||ids.has(Number(x.racerId)))return reject('invalid_racer_id');
  if(!x.values||typeof x.values!=='object'||Array.isArray(x.values))return reject('missing_values');
  boats.add(x.boat);ids.add(Number(x.racerId));
  entries.push({boat:x.boat,racerId:Number(x.racerId),racerName:typeof x.racerName==='string'?x.racerName:null,payload:JSON.stringify(x.values)});
 }
 const capturedAt=new Date(capture).toISOString(),cutoffAt=new Date(cutoff).toISOString();
 return {ready:true,raceKey:date+':'+venue+':'+race,date,venue,race,capturedAt,cutoffAt,source:s.source,version:String(s.schemaVersion),entries:entries.sort((a,b)=>a.boat-b.boat)};
}
