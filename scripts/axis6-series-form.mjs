// Research-only series form reconstruction. Official point rates are not inferred.
const dayMs=86400000,parseDay=d=>typeof d==='string'&&/^\d{8}$/.test(d)?Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00+09:00'):NaN;
const day=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const validDate=d=>Number.isFinite(parseDay(d))&&day(parseDay(d))===d;
const clean=s=>String(s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim();
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
const idOK=id=>/^\d{4}$/.test(String(id??''));
const venueOK=v=>Number.isInteger(v)&&v>=1&&v<=24;
const rosterOK=a=>Array.isArray(a)&&six(a.map(x=>x?.boat))&&a.every(x=>idOK(x.racerId))&&new Set(a.map(x=>String(x.racerId))).size===6;
function dateLabel(d){return Number(d.slice(4,6))+'月'+Number(d.slice(6,8))+'日';}
// A prior "初日" linked by the official racecard is mandatory. Reject conflicting or
// non-consecutive meeting calendars, and never infer the meeting from roster overlap.
export function parseMeetingCalendar(html,date,venue){
 if(!validDate(date)||!venueOK(venue)||typeof html!=='string'||html.length>1000000)return null;
 const first=new Set(),links=new Map(),full=clean(html).replace(/\s+/g,'');
 for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const label=clean(m[2]).replace(/\s+/g,''),match=label.match(/^(\d{1,2}月\d{1,2}日)(初日|\d{1,2}日目|最終日)$/);if(!match)continue;
  try{
   const u=new URL(m[1].replace(/&amp;/gi,'&'),'https://www.boatrace.jp'),d=u.searchParams.get('hd');
   if(u.origin!=='https://www.boatrace.jp'||u.pathname!=='/owpc/pc/race/racelist'||u.searchParams.get('jcd')!==String(venue).padStart(2,'0')||!validDate(d)||dateLabel(d)!==match[1])continue;
   if(links.has(d)&&links.get(d)!==match[2])return null;
   links.set(d,match[2]);if(match[2]==='初日')first.add(d);
  }catch{}
 }
 if(first.size!==1)return null;const start=[...first][0],n=(parseDay(date)-parseDay(start))/dayMs;
 if(!Number.isInteger(n)||n<1||n>6)return null;
 const todayLabel=dateLabel(date),ordinal=n+1;
 if(!full.includes(todayLabel+ordinal+'日目')&&!full.includes(todayLabel+'最終日'))return null;
 const precedingDates=[];
 for(let i=0;i<n;i++){
  const d=day(parseDay(start)+i*dayMs);if(links.get(d)!==(i===0?'初日':(i+1)+'日目'))return null;precedingDates.push(d);
 }
 return {date,venue,start,ordinal,precedingDates,source:'official_racecard_calendar'};
}
// Uses only prior days' morning roster and verified original official result.
// Average finish position is a proxy, not the official point rate or qualification threshold.
export function reconstructSeriesForm(calendar,currentRow,mornings,archives,at){
 if(!calendar||calendar.date!==currentRow?.date||calendar.venue!==currentRow?.venue||!validDate(calendar.start)||!validDate(calendar.date)||!Number.isFinite(at)||day(at)!==calendar.date||!rosterOK(currentRow.raceCard?.racers)||!Array.isArray(calendar.precedingDates)||!calendar.precedingDates.length)return null;
 const span=(parseDay(calendar.date)-parseDay(calendar.start))/dayMs;
 if(span!==calendar.precedingDates.length||span<1||span>6||calendar.ordinal!==span+1||!calendar.precedingDates.every((d,i)=>d===day(parseDay(calendar.start)+i*dayMs)))return null;
 const ids=currentRow.raceCard.racers.map(x=>({boat:x.boat,id:String(x.racerId),n:0,sum:0,top3:0,missing:false}));
 for(const date of calendar.precedingDates){
  const state=mornings.get(date),archive=archives.get(date);
  if(state?.date!==date||archive?.date!==date||!Array.isArray(state.records))return null;
  const rows=state.records.filter(r=>r?.venue===calendar.venue);
  if(rows.length!==12||new Set(rows.map(r=>r.race)).size!==12||!rows.every(r=>Number.isInteger(r.race)&&r.race>=1&&r.race<=12&&r.date===date&&r.ready===true&&r.officialVerified===true&&Date.parse(r.capturedAt)<Date.parse(r.deadlineAt)&&day(Date.parse(r.capturedAt))===date&&rosterOK(r.raceCard?.racers)))return null;
  for(const r of rows){
   const slots=r.raceCard.racers,matched=ids.filter(x=>slots.some(y=>String(y.racerId)===x.id));if(!matched.length)continue;
   const k=r.venue+':'+r.race,x=archive.records?.[k];
   const cap=Date.parse(x?.capturedAt);
   const verified=!archive.exclusions?.[k]&&x?.date===date&&x.venue===r.venue&&x.race===r.race&&x.verified===true&&x.refundStatus==='none'&&six(x.finishOrder)&&rosterOK(x.racerIdentities)&&Number.isFinite(cap)&&cap>=Date.parse(r.deadlineAt)&&cap<=at;
   let sourceOK=false;try{const u=new URL(x?.source);sourceOK=u.origin==='https://www.boatrace.jp'&&u.pathname==='/owpc/pc/race/raceresult'&&u.searchParams.get('hd')===date&&u.searchParams.get('jcd')===String(r.venue).padStart(2,'0')&&u.searchParams.get('rno')===String(r.race);}catch{}
   for(const f of matched){
    const boat=slots.find(y=>String(y.racerId)===f.id).boat;
    if(!verified||!sourceOK||!x.racerIdentities.some(y=>y.boat===boat&&String(y.racerId)===f.id)){f.missing=true;continue;}
    const rank=x.finishOrder.indexOf(boat)+1;f.n++;f.sum+=rank;f.top3+=Number(rank<=3);
   }
  }
 }
 if(ids.some(x=>x.missing||x.n<2))return null;
 return {source:'prior_verified_finish_position_proxy',rows:ids.map(x=>({boat:x.boat,n:x.n,meanFinish:x.sum/x.n,top3Rate:x.top3/x.n}))};
}
// Research groups fixed before the replay: better-performing inner boat vs attacking
// outer boat (relative recent form, NOT verified intent or qualification security).
export function classifySeriesForm(form,attackBoat){
 const inner=form?.rows?.find(x=>x.boat===1),att=form?.rows?.find(x=>x.boat===attackBoat);
 if(!inner||!att||attackBoat===1)return 'unknown';
 const gap=att.meanFinish-inner.meanFinish;
 return gap>=1?'inner_form_ahead':gap<=-1?'attacker_form_ahead':'similar_form';
}
