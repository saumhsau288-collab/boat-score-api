import {generateTwelveIndependentMethods} from './generate-twelve-independent-methods.mjs';
import {matchOfficialCourseStats} from './match-official-course-stats.mjs';
import officialCourseData from './research/course-stats/2027-1.json' with {type:'json'};
const ALLOWED_ORIGINS = new Set([
  'https://ancient-brook-67e7.saumh-sau-288.workers.dev',
  'https://rough-math-6d4c.saumh-sau-288.workers.dev'
]);
function cors(request) {
  const origin = request.headers.get('Origin');
  return origin && ALLOWED_ORIGINS.has(origin) ? {'Access-Control-Allow-Origin':origin,'Vary':'Origin'} : {};
}
function reply(request, data, status=200) {
  return new Response(JSON.stringify(data), {status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive',...cors(request)}});
}
// Verified beforeinfo only: short-lived per-isolate reuse for the same exact race.
// A cache miss or worker restart simply falls back to the official fetch.
const verifiedBeforeinfoCache=new Map();
// Bound repeat yellow fallback requests, including failed and incomplete responses.
const yellowBeforeinfoAttempts=new Map();
function claimYellowBeforeinfoAttempt(date,venue,race,now=Date.now()){
  const key=beforeinfoCacheKey(date,venue,race),last=yellowBeforeinfoAttempts.get(key);
  if(Number.isFinite(last)&&now>=last&&now-last<30000)return false;
  yellowBeforeinfoAttempts.delete(key);
  if(yellowBeforeinfoAttempts.size>=288)yellowBeforeinfoAttempts.delete(yellowBeforeinfoAttempts.keys().next().value);
  yellowBeforeinfoAttempts.set(key,now);return true;
}
function beforeinfoCacheKey(date,venue,race){return date+':'+Number(venue)+':'+Number(race);}
function getVerifiedBeforeinfo(date,venue,race){
  const key=beforeinfoCacheKey(date,venue,race),item=verifiedBeforeinfoCache.get(key);
  if(!item)return null;
  if(Date.now()-item.savedAt>120000){verifiedBeforeinfoCache.delete(key);return null;}
  return item;
}
function mergeBeforeinfoExhibition(oldValue,newValue){
  const rows=new Map();
  for(const value of [oldValue,newValue]){
    if(value?.verified!==true&&value?.partialVerified!==true)continue;
    if(!Array.isArray(value.rows))continue;
    for(const row of value.rows){
      if(!Number.isInteger(row?.boat)||row.boat<1||row.boat>6||value.rows.filter(x=>x?.boat===row.boat).length!==1)continue;
      const prev=rows.get(row.boat)||{boat:row.boat};
      if(prev.name&&row.name&&prev.name!==row.name)continue;
      rows.set(row.boat,{...prev,name:row.name||prev.name,exhibitionTime:Number.isFinite(row.exhibitionTime)&&row.exhibitionTime>=5&&row.exhibitionTime<=9?row.exhibitionTime:prev.exhibitionTime??null,tilt:Number.isFinite(row.tilt)&&row.tilt>=-2&&row.tilt<=3?row.tilt:prev.tilt??null});
    }
  }
  const list=[...rows.values()].sort((a,b)=>a.boat-b.boat);
  return {rows:list,verified:list.length===6&&list.every(x=>x.exhibitionTime!==null&&x.tilt!==null),partialVerified:list.some(x=>x.exhibitionTime!==null),candidateCount:list.length};
}
function validBeforeinfoStart(x){
  return x?.verified===true&&Array.isArray(x.rows)&&x.rows.length===6&&new Set(x.rows.map(r=>r.boat)).size===6&&x.rows.every(r=>Number.isInteger(r.boat)&&r.boat>=1&&r.boat<=6);
}
function mergeBeforeinfo(old,exhibition,start,weather){
  const ex=mergeBeforeinfoExhibition(old?.exhibition,exhibition);
  const st=validBeforeinfoStart(start)?start:validBeforeinfoStart(old?.start)?old.start:{verified:false,rows:[]};
  return {savedAt:Date.now(),exhibition:ex,start:st,weather:weather?.verified===true?weather:old?.weather??null};
}
function saveVerifiedBeforeinfo(date,venue,race,exhibition,start,weather=null){
  const key=beforeinfoCacheKey(date,venue,race);
  const old=verifiedBeforeinfoCache.get(key);
  const item=mergeBeforeinfo(old&&Date.now()-old.savedAt<=120000?old:null,exhibition,start,weather);
  if(!item.exhibition.partialVerified&&!validBeforeinfoStart(item.start))return;
  if(verifiedBeforeinfoCache.size>=30&&!verifiedBeforeinfoCache.has(key))verifiedBeforeinfoCache.delete(verifiedBeforeinfoCache.keys().next().value);
  verifiedBeforeinfoCache.set(key,item);
}
async function readSharedVerifiedBeforeinfo(env,date,venue,race){
  if(!env?.MORNING_KV)return null;
  try{
    const item=JSON.parse(await env.MORNING_KV.get('verified-beforeinfo:'+beforeinfoCacheKey(date,venue,race))||'null');
    if(item?.date!==date||item?.venue!==Number(venue)||item?.race!==Number(race)||!Number.isFinite(item.savedAt)||Date.now()-item.savedAt>120000||Date.now()<item.savedAt)return null;
    const ex=mergeBeforeinfoExhibition(null,item.exhibition);
    if(!ex.partialVerified&&!validBeforeinfoStart(item.start))return null;
    return {savedAt:item.savedAt,exhibition:ex,start:validBeforeinfoStart(item.start)?item.start:{verified:false,rows:[]},weather:item.weather?.verified===true?item.weather:null};
  }catch{return null;}
}
async function writeSharedVerifiedBeforeinfo(env,date,venue,race,exhibition,start,weather=null){
  if(!env?.MORNING_KV)return;
  if(exhibition?.partialVerified||exhibition?.verified||validBeforeinfoStart(start)||weather?.verified)await sendYellowEvidence(env,date,venue,race,'before',{capturedAt:new Date().toISOString(),exhibition,start,weather});
  try{
    const old=await readSharedVerifiedBeforeinfo(env,date,venue,race);
    const item=mergeBeforeinfo(old,exhibition,start,weather);
    if(!item.exhibition.partialVerified&&!validBeforeinfoStart(item.start))return;
    if(old&&JSON.stringify([old.exhibition,old.start,old.weather])===JSON.stringify([item.exhibition,item.start,item.weather]))return;
    await env.MORNING_KV.put('verified-beforeinfo:'+beforeinfoCacheKey(date,venue,race),JSON.stringify({date,venue:Number(venue),race:Number(race),...item}),{expirationTtl:180});
  }catch{}
}
// Short-lived per-isolate deduplication reduces repeated official-site traffic.
// Failures and unverified data are never persisted across requests.
// Limit upstream connections; preserve original venue/race order in results.
async function mapOfficialLimited(items, limit, mapper) {
  const results=new Array(items.length);
  let next=0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length){
      const index=next++;
      results[index]=await mapper(items[index]);
    }
  }));
  return results;
}
async function officialScheduleVenueCandidates(date) {
  try {
    let res=null;
    // Retry transport timeouts once; never mark venues as closed on failure.
    for(const timeoutMs of [9000,15000]){
      try{
        res=await fetch('https://www.boatrace.jp/owpc/pc/race/index?hd='+date,{
          headers:{Accept:'text/html'},signal:AbortSignal.timeout(timeoutMs)
        });
        break;
      }catch(error){
        if(error?.name!=='TimeoutError'&&error?.name!=='AbortError')throw error;
      }
    }
    if(!res?.ok)return null;
    const html=await res.text();if(html.length>1000000)return null;
    const codes=new Set();
    for(const match of html.matchAll(/href=["']([^"']*racelist[^"']*)["']/gi)){
      try {
        const link=new URL(match[1].replace(/&amp;/g,'&'),'https://www.boatrace.jp');
        if(!link.pathname.includes('/owpc/pc/race/racelist'))continue;
        const code=Number(link.searchParams.get('jcd')),hd=link.searchParams.get('hd');
        if(Number.isInteger(code)&&code>=1&&code<=24&&(!hd||hd===date))codes.add(code);
      }catch{}
    }
    return codes.size?[...codes].sort((a,b)=>a-b):null;
  }catch{return null;}
}
// Never share in-flight fetch promises across Cloudflare Worker requests.
// A promise started in another request context can never settle here.
async function getVerifiedList(_key, producer) {
  return await producer();
}

// UTC 23:00 is 08:00 JST the following calendar day.
// This handler requires a Cloudflare Cron Trigger and a KV binding named MORNING_KV.
// Without both, no unattended morning report is created.
function jstDateFromUtc(date) {
  return new Date(date.getTime()+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
}
// Research only: original pre-deadline ability metrics, never reconstructed.
function archivedAbilityStats(row,date){
 if(!validSavedMorningRecord(row,date))return null;
 const rows=row?.raceCard?.statsByBoat;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x?.boat)).size!==6||!rows.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6))return null;
 const metric=(v,max)=>{if(v==null||typeof v==='boolean'||!['number','string'].includes(typeof v)||String(v).trim()==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=max?n:null;};
 return rows.map(x=>({boat:x.boat,national:metric(x.nationwide?.winRate,10),local:metric(x.local?.winRate,10),averageST:metric(x.averageST,.5)})).sort((a,b)=>a.boat-b.boat);
}
function archivedAverageST(row,date){
 if(!validSavedMorningRecord(row,date))return null;
 const rows=row?.raceCard?.statsByBoat;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x?.boat)).size!==6||!rows.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6))return null;
 return rows.map(x=>({boat:x.boat,st:typeof x.averageST==='number'&&Number.isFinite(x.averageST)&&x.averageST>=0&&x.averageST<=.5?x.averageST:null})).sort((a,b)=>a.boat-b.boat);
}
function validSavedMorningRecord(row,date){
 const scores=row?.rankedScores,c=Date.parse(row?.capturedAt||''),d=Date.parse(row?.deadlineAt||'');
 if(row?.date!==date||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x?.boat)).size!==6||!scores.every(x=>x&&Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return false;
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 return day(c)===date&&day(d)===date&&JSON.stringify(row.predictedOrder)===JSON.stringify(scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat));
}
function savedMorningHit(row,p,result,now=Date.now(),isNew=false){
 if(!row||!p||p.ready!==true||p.capturedAt!==row.capturedAt)return null;
 const capture=Date.parse(row.capturedAt),deadline=Date.parse(row.deadlineAt);
 if(!Number.isFinite(capture)||!Number.isFinite(deadline)||capture>=deadline||now<deadline)return null;
 const order=result?.finishOrder;
 if(result?.verified!==true||result.date!==row.date||result.venue!==row.venue||result.race!==row.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return null;
 const valid=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
 if(!valid(p.main,isNew?10:6)||!valid(p.upset,isNew?4:6)||new Set([...p.main,...p.upset].map(x=>x.join('-'))).size!==(isNew?14:12))return null;
 const actual=order.slice(0,3).join('-');
 return {main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual),actual,method:isNew?'morning_new_10_4':'legacy_6_6'};
}
// Frozen morning evidence is reused by the same scoring model; no late external inputs.
function frozenMorningRecent(row){
 const e=row?.morningRecent;
 const t=Date.parse(e?.capturedAt),c=Date.parse(row?.capturedAt);
 if(e?.version!==1||e.status!=='verified'||!Number.isFinite(t)||!Number.isFinite(c)||t>c||c-t>3600000||row?.raceCard?.racers?.length!==6)return null;
 const rows=yellowRecentRows(e.rows,row);
 return rows.length===6?{capturedAt:e.capturedAt,deadlineAt:row.deadlineAt,rows}:null;
}
// Scheduled TRACE collection requires explicit permission for the data source.
// Do not retry, disguise requests, follow redirects, or substitute unverified data.
async function collectFrozenMorningRecent(date,venue,race,official,env){
 const fail=(status,reason)=>({version:1,status,reason,rows:[]});
 const now=Date.now();
 if(jstDateFromUtc(new Date(now))!==date||new Date(now+9*3600000).getUTCHours()!==8||official?.racers?.length!==6)return fail('outside_window_or_unverified','capture_window_or_official_identity');
 if(env?.TRACE_SOURCE_AUTHORIZED!=='1')return fail('source_not_authorized','permission_not_configured');
 let stage='request';
 try{
  const url='https://makulabo-jp.com/data/'+String(venue).padStart(2,'0')+'/'+race+'/heatmap?hd='+date;
  const res=await fetch(url,{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!res.ok)return fail('http_'+res.status,'http_response');
  stage='body';
  const html=await res.text();
  if(html.length>1000000)return fail('oversize','response_too_large');
  stage='parse';
  const parsed=parseLast50Heatmap(html);
  if(!parsed.verified)return fail('unverified',parsed.reason||'invalid_heatmap');
  const rows=yellowRecentRows(parsed.rows,{raceCard:{racers:official.racers}});
  if(rows.length!==6)return fail('unverified','official_identity_or_counts_mismatch');
  const at=Date.now();
  if(jstDateFromUtc(new Date(at))!==date||new Date(at+9*3600000).getUTCHours()!==8)return fail('outside_window_or_unverified','response_after_morning_window');
  return {version:1,status:'verified',capturedAt:new Date(at).toISOString(),rows};
 }catch(error){
  const name=String(error?.name||'Error');
  const reason=name==='TimeoutError'||name==='AbortError'?'timeout':name==='TypeError'?'fetch_or_response_type_error':name==='SyntaxError'?'parse_error':'other_error';
  console.warn('morning_trace_failed',JSON.stringify({date,venue,race,stage,reason}));
  return fail('unavailable',stage+':'+reason);
 }
}
function buildMorningNewPrediction(row,capturedAt){
 if(!yellowScoresValid(row?.rankedScores)||!Number.isFinite(Date.parse(capturedAt))||!(Date.parse(capturedAt)<Date.parse(row.deadlineAt)))return null;
 const recent=frozenMorningRecent(row);
  const model=yellowModels(row,{before:null,recent})[1];
 if(!model)return null;
 const formation={verified:true,assumedCourse:true,rows:[1,2,3,4,5,6].map(boat=>({boat,course:boat,startStyle:null,startStyleVerified:false}))};
 const picks=rankServerYellowTrifectaCandidates(model.rankedScores,model.firstPlaceBonus,formation);
 return picks.ready?{...picks,capturedAt,rankedScores:model.rankedScores,predictedOrder:model.rankedScores.map(x=>x.boat),method:'morning_new_local_10_4_v1',localFallback:model.localFallback,nationalFallbackBoats:model.nationalFallbackBoats,formationProvisional:true,before:false,recent:!!recent,recentCount:recent?.rows.length||0,sharedBaseVersion:row.morningRecent?.version===1?'morning_frozen_v1':null}:null;
}
function validMorningNewPrediction(row){
 const p=row?.morningNew;
 return p?.ready===true&&p.method==='morning_new_local_10_4_v1'&&p.capturedAt===row.capturedAt&&Date.parse(p.capturedAt)<Date.parse(row.deadlineAt)&&yellowScoresValid(p.rankedScores)&&JSON.stringify(p.predictedOrder)===JSON.stringify(p.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat))&&p.main?.length===10&&p.upset?.length===4&&[...p.main,...p.upset].every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===14;
}
function morningRankingSource(row,method){
 if(method==='morning_new_local_10_4_v1')return validMorningNewPrediction(row)?row.morningNew:null;
 return row;
}
function morningRankingRows(records){
 return records.map(row=>validMorningNewPrediction(row)?{...row,rankedScores:row.morningNew.rankedScores,predictedOrder:row.morningNew.predictedOrder,rankingMethod:'morning_new_local_10_4_v1'}:{...row,rankingMethod:'legacy'});
}
function morningRankingEvidenceMatches(pick,row){
 const source=morningRankingSource(row,pick.rankingMethod);
 return !!(source&&Array.isArray(source.rankedScores)&&JSON.stringify(pick.predictedOrder)===JSON.stringify(source.predictedOrder)&&JSON.stringify(pick.rankedScores)===JSON.stringify(source.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>({boat:x.boat,score:x.score}))));
}

// G2 provisional morning projection of retrospective M5 coefficients.
// Not refitted for morning; omit unavailable exhibition columns. Never replace G.
const AXIS_G2_MORNING_RATIO=[
 [1.183914705097941,5.064083582893143,1.1777514268096756,1.1661456881486736,1.0018881452670574,0.7947237778245451,1.5542507649121533,1.2050056166112064,1.0339759074686405,1.1233880262298146,1.0091208646667826,1.0442506677626129],
 [0.9580856142216393,1.1370144425151363,1.8475293980312375,1.761110306825994,1.12129497273869,1.0614035209187842,1.4988634403966576,1.1577218144639645,1.0016564116703313,1,1.227954707899731,1.06181113107131],
 [1.088947095662842,0.6353758084226261,1.2197540112225234,1.2326002947583612,1.1622165515147556,1.1062721286203219,1.2070208869549806,0.9981119148518697,1.0054663916589244,1,1.0084260137625323,1.050712104538094]
];
// Relative order weights are descriptive model scores, not calibrated probabilities.
function axisG2SelectionMetrics(candidates,main,upset){
 if(!Array.isArray(candidates)||candidates.length!==120||!candidates.every(x=>Number.isFinite(x.score)))return null;
 const max=Math.max(...candidates.map(x=>x.score)),weights=candidates.map(x=>Math.exp(x.score-max)),total=weights.reduce((a,b)=>a+b,0);
 if(!(total>0))return null;
 const w=new Map(candidates.map((x,i)=>[x.order.join('-'),weights[i]/total]));
 const sum=a=>a.reduce((n,x)=>n+(w.get(x.join('-'))||0),0);
 return {version:'g2_relative_weights_v1',main:sum(main),upset:sum(upset),chaos:-[...w.values()].reduce((n,x)=>n+(x>0?x*Math.log(x):0),0)/Math.log(120),boatOne:sum(candidates.filter(x=>x.order[0]===1).map(x=>x.order))};
}
function axisG2SelectionMetricsValid(m){return m?.version==='g2_relative_weights_v1'&&['main','upset','chaos','boatOne'].every(k=>Number.isFinite(m[k])&&m[k]>=0&&m[k]<=1+1e-12)&&m.main+m.upset<=1+1e-12;}
// Fixed retrospective reference, source run 48728515671/job149791871717; inputs through 2026-12-04 only.
// Individual category trial, not the 09:00 daily selection. Percentile is not a calibrated probability.
const AXIS_G2_TIMED_GRID={"version":"g2_timed_reference_grid_v1","trainingThrough":"20261204","n":481,"morning":{"main":[0.17881201084084275,0.2194941350603073,0.22922943058167472,0.2329070814151835,0.23583960852071334,0.24002376544709356,0.24330071653001445,0.24990024711127265,0.25280489246289267,0.2597444674152491,0.2664567000769989,0.26928636540957945,0.2713515472595533,0.27364355672732205,0.2751009111941579,0.2776809062627651,0.2826316569602938,0.28557793965024114,0.288922846482033,0.2905541545808391,0.29402854137049667,0.2959672117267511,0.2995370060124995,0.30258459309349384,0.30416458398802365,0.3064817729580471,0.30745168459537486,0.31071430827286467,0.31233276045843716,0.3147500678895891,0.3174259608014298,0.31873318292637454,0.32015136854888054,0.32257665512495765,0.32507240622538985,0.3269188291575503,0.32801038018525136,0.33140918554861226,0.3332169737912904,0.33481467556033284,0.3377715677271137,0.3386760890758195,0.34038969675160097,0.3432350785655354,0.34590768404683436,0.3476262001662297,0.3489493302599504,0.3502647233772085,0.3547735347953032,0.35662573576581535,0.35833001581167334,0.35941424118042786,0.3604033131368973,0.36327232177364277,0.36453870494633545,0.3657827524503763,0.3670973390499213,0.3700138620182833,0.37276098249100825,0.3743922872760026,0.3766538137552213,0.37795246949831884,0.3784258859381184,0.3788219960792246,0.3798898206800112,0.38055042944199635,0.3812861871270704,0.3832313917025938,0.3855477356120689,0.38760731505917473,0.38884873045900087,0.3906674723510108,0.3920165231196552,0.39336585131009866,0.39594770709147376,0.3994987620241069,0.4012989669091863,0.40223588701153906,0.40309502035603817,0.40540802946902316,0.40833708508488537,0.4107692786484916,0.41315616969215607,0.4156613484906655,0.4165001618914213,0.4195681678079203,0.42116843496188067,0.42617434033388385,0.42873053568245295,0.43177433532503257,0.4343741316052886,0.4395831074215874,0.4427223506705849,0.4487775526879879,0.45285650494693996,0.4593495137821307,0.46198504106871274,0.46467208998123966,0.47154550652419436,0.4801051140369755,0.5161209525629462],"upset":[0.04928174934393038,0.058638495671350974,0.06038983488797862,0.06192459705998849,0.06396418082453663,0.0652564664714517,0.06582815991827515,0.06710350788330408,0.06807843696048471,0.07015476294382234,0.07105139109852741,0.0714702409783311,0.07254674948439656,0.07346560036140784,0.07486948076512191,0.07578323847991583,0.07694529662615784,0.07777658320398485,0.07898377502146563,0.07966807775227121,0.08019189788498014,0.08062475970619368,0.08207942537225729,0.08291155957760311,0.08395621977745789,0.084862471771559,0.08515996706001815,0.08616198011844557,0.08640050232612058,0.08775904772466668,0.08890856972631539,0.08957665015917551,0.09000221201880815,0.09175282211765334,0.09244403615802022,0.09336730516572062,0.09430184665376566,0.09479820556586697,0.09574035621603239,0.09691129235289926,0.09737357990282783,0.09789672596654315,0.0991214868840879,0.10008403341766249,0.10111108874708279,0.10137444118018478,0.10159662068094501,0.102389623019674,0.10305757528431993,0.10398778455121688,0.10453309386136997,0.105400597916978,0.10607714385523928,0.10695203290524195,0.10740938563993208,0.10803897140980465,0.10875515549990859,0.10969117011124682,0.11078745943839802,0.11133865334580446,0.11202196318676368,0.112519277935556,0.11419130018367595,0.1155632434549715,0.11619481857646277,0.11725225092053616,0.11806717424433175,0.11876724896979998,0.1191205065268729,0.11954770981985331,0.12031797591755179,0.12174316299512859,0.12290817770027229,0.12380455789722473,0.12416951527354009,0.12528454108994475,0.12604276380951104,0.12734759948874216,0.1286004738957361,0.1296560327280369,0.13112385213507222,0.13256397056020666,0.13310970875928366,0.1337983816403439,0.13478490087991468,0.13596052435283362,0.13705401030115394,0.13908209687373527,0.1414197438315158,0.1427197599342407,0.14328265381268088,0.144109770663509,0.144981757233275,0.14718725980286307,0.14840141604479262,0.15004896253102507,0.15190026020782224,0.1557078837123208,0.15850264051395951,0.16074394785570598,0.17460764173717142],"chaos":[0.4077656931646377,0.42556558744603523,0.4343015827128803,0.44564693131216504,0.44748197574993154,0.45135934001146627,0.4542861393285903,0.45768166382649694,0.4619835279930419,0.46688908130888235,0.4724445468646247,0.4744149113107331,0.4762964509507223,0.4797289476250363,0.4853394788906834,0.4880176647947948,0.48971547326063725,0.49229242867115974,0.49330156737393965,0.4953522246467127,0.4968621117436442,0.49799514941150896,0.5000069297260655,0.500954893516566,0.5029073723309729,0.5050084681087531,0.5066437849631592,0.5089350652103911,0.5118249455942446,0.5132621662052418,0.5158796764351988,0.5165833848987089,0.5179563153193724,0.5189261091279692,0.5205509107760976,0.5223426268305469,0.5228290517433715,0.5237569083681546,0.5248090209436622,0.5271329821629724,0.5278791060316865,0.5292454169958141,0.530466635827573,0.5314923462057923,0.5333782600640933,0.5343462044216133,0.5356063147022273,0.5376810842698834,0.5387680814156663,0.5401758431900853,0.5425294323770419,0.5429684796162262,0.5450474695763149,0.5459875279046786,0.5469082994321152,0.5483145500976424,0.54994022568251,0.5510676702564761,0.5529781209800363,0.5539495861340658,0.5552763993676444,0.5560910844251776,0.5574866072836315,0.5594387954663884,0.5612774948854915,0.5626535059755442,0.5632171239476466,0.5650217587916175,0.5667057156648556,0.5688363883473376,0.5706076201416691,0.5724167881488645,0.5734571315639152,0.5748940430996529,0.5769250225695631,0.5774623777694148,0.5788254090915481,0.580165592036301,0.5816895199421019,0.5836308103849385,0.5862515135950606,0.5882478548005439,0.5893614652031138,0.5910168313438975,0.5922620346602114,0.5975586733892357,0.5981138028439389,0.6026464362335003,0.604843353663276,0.6074970248525435,0.6102998177357386,0.6116200173114382,0.6138715355371711,0.618315830484883,0.6240157102000727,0.6267260766805302,0.6312704013665823,0.6378579848656514,0.6431058920880728,0.6458051679349377,0.6852055707149037]},"before":{"main":[0.1795322781080899,0.19857703309323985,0.22183579155585018,0.23362817218925497,0.24139687912330135,0.24871572230204508,0.25450612128799677,0.25941110414052354,0.26407722497037683,0.2690476300358161,0.2738582470862235,0.2750446024079026,0.27940696054418535,0.28158786844418493,0.2865609355624427,0.2893011250877597,0.29395177646041026,0.2966773615024729,0.2995292690141279,0.3034620615078026,0.3072185923511124,0.31088600412904627,0.3130266509688941,0.3163441256441432,0.3202252566901605,0.321641649011432,0.32264131263280704,0.3250500047338811,0.32804379802736916,0.33012096785190553,0.3343585371746932,0.3361109575662891,0.3409031909960991,0.34266879160842084,0.3458815733738056,0.3492831176264722,0.35064873051662904,0.3523947358909751,0.35697735108704576,0.3596481351419752,0.3609580654258449,0.361942314915449,0.3634314818775271,0.3657395592770132,0.3678142069140554,0.37052836738861644,0.3724897883734703,0.37414116780828033,0.377891660562978,0.38001824779645393,0.3826567111786385,0.3851238872325714,0.3876642756100436,0.3894447672720455,0.3921419715997753,0.3987445925858273,0.4012585691312906,0.40476779462774837,0.4065055470533805,0.40966338350158976,0.4108565604002078,0.4121813037288663,0.41507979750769886,0.41734448066229235,0.4207012651857646,0.4222076448212238,0.42251353659747765,0.4240418727513118,0.4257838754090573,0.4289592378174008,0.4310343841834979,0.43388086417548505,0.43795089136144727,0.4408391568868969,0.44271604513615814,0.44668593504301574,0.44749334227636667,0.45179370828826054,0.45366503316604134,0.4546072857942008,0.4581262754689624,0.4590603659376487,0.459776890386474,0.4634359751450297,0.46561719422559156,0.4679179991401891,0.46935560503673146,0.47374131122166124,0.4760231205352987,0.48025038764411915,0.4846816671157764,0.4915989766556739,0.4947425194574664,0.4988220657724166,0.5056153216043423,0.5148997613704724,0.5182216099974669,0.5225691397822426,0.5327861516697036,0.5447047893940857,0.5676767467858996],"upset":[0.04029114081500849,0.04753726945311181,0.04998589494445486,0.052802154023728086,0.056383858094586285,0.057201449320747645,0.05889424137853749,0.06054019323050633,0.06168992166618836,0.062403394384949934,0.06315336444734973,0.06451185008408507,0.06556438302079275,0.06680022646666742,0.06855762190699796,0.07019509143656755,0.07138869716746044,0.07236997145121682,0.07322133284745447,0.07385496865398762,0.07452974048820231,0.07510132018747505,0.07675297658137045,0.07796490857302285,0.07927523878321041,0.07990642524220887,0.0815005704534407,0.08196266107933631,0.08263498789503768,0.08467254410144431,0.08524582769061077,0.08652213013715981,0.08723785106849478,0.08795525839820148,0.08884506064089126,0.09002112038904006,0.09056193478490138,0.09250533074266466,0.09399789959366792,0.09507745227658465,0.09575683071436245,0.0971563699991652,0.09830298367262601,0.09882043597710667,0.10047868818749393,0.10131431455373754,0.10196415690464036,0.10429426319558709,0.10532747466383818,0.10684086570950438,0.10728813739107182,0.10765276499725807,0.10875227721069505,0.11001729280808524,0.11103037900060647,0.11183055311744983,0.11216316890864945,0.11282374103230954,0.11500061363630805,0.11650565411937383,0.11776681589491897,0.11882636650510177,0.11957320695462902,0.12021177338798303,0.12197515638114592,0.12280726227997145,0.12479203098328051,0.12535761295378625,0.12623025805450752,0.12733757903271486,0.12846986250742462,0.13010567076012158,0.13123878045835005,0.13240867292867442,0.13336091738924744,0.13380143522727575,0.13458231106892776,0.135609485984321,0.13635200377714432,0.13785711426666242,0.13932382622391745,0.1400317519206113,0.14063730504707364,0.14162153598998536,0.14200882689588334,0.1432525017865888,0.1435050500796401,0.1445768333329924,0.14734051257172276,0.1494436801065385,0.1512140652121144,0.15246205700912366,0.15317726381949107,0.15450639358547366,0.15569748731959365,0.15934039093866056,0.16217134922776164,0.1635074416909402,0.16655495118148422,0.16987008818009802,0.18869899001552579],"chaos":[0.3504116161854506,0.3716162003657953,0.3790522398655095,0.3856460628589327,0.38931610474770556,0.3920644450622501,0.40248556012648395,0.4124264275415072,0.4178117866245069,0.4231733877680579,0.42470063455548523,0.4305577295840008,0.4337660751027788,0.4374709292903618,0.4427561147025262,0.4452119620651048,0.44920341586060775,0.4525646820834949,0.45384718828561693,0.45473439541714045,0.45625966417600305,0.4575007762970182,0.4590865053871628,0.46151070232713914,0.4639339523883449,0.46504770127033623,0.46615964680376065,0.4681974323307204,0.4699123475013204,0.4719755218030705,0.47333104066700377,0.47447315363760323,0.4756139142879323,0.47670504918574086,0.4790198521583636,0.481098953983245,0.48262540985667557,0.4837794898505775,0.48628152882831466,0.48876803361055565,0.48965811689170424,0.4920285760586499,0.49343026919993527,0.49682871378248283,0.5001579374019444,0.5022072849294359,0.5031485652153604,0.5051415495258131,0.5065802866134551,0.507581845669914,0.510336170992699,0.5114786426787691,0.5137047112168801,0.515845130789001,0.5173559649842805,0.5190179600499074,0.5207497632251546,0.5233274071062539,0.5259532019862343,0.5272118014159216,0.5288782422820341,0.5307315411404789,0.5323381132527635,0.5334600301691158,0.5348887360958565,0.5360065816791084,0.538251759321708,0.5420608199439904,0.5450734707493109,0.5470639966409645,0.5479578625600446,0.550958732926419,0.5516609913494169,0.5540627892832535,0.5555290457865746,0.5572701531479479,0.5621734367405042,0.5629319646119055,0.5675001209437815,0.5692468623586326,0.5704651870221004,0.5729196012842763,0.5743284324818217,0.5767726939201764,0.5812131348499796,0.5833225294842416,0.5848503774531157,0.5870733310100166,0.5897756898523278,0.5908370872623006,0.5920481696952145,0.5936103211352464,0.5976613676852612,0.6019481414083163,0.6070708830104707,0.6118784389351336,0.6200047088699125,0.627637102202617,0.6415501164030466,0.6546013440024696,0.684158055521109]}};
function axisG2TimedClassTrial(morning,before){
 const labels=['main','upset','chaos'];
 if(!axisG2SelectionMetricsValid(morning?.selectionMetrics)||!axisG2SelectionMetricsValid(before?.selectionMetrics))return null;
 // Reference was learned on complete motor/ST inputs. Do not extrapolate to omission policies.
 if(morning.motorPolicy||morning.stPolicy||before.motorPolicy||before.stPolicy)return null;
 const classify=(p,grid)=>{
  const m=p.selectionMetrics,v={main:m.main,upset:m.upset,chaos:Math.max(0,1-m.main-m.upset)};
  const ranks=Object.fromEntries(labels.map(k=>{let i=0;while(i<grid[k].length&&grid[k][i]<=v[k])i++;return [k,Math.max(0,i-1)];}));
  const k=labels.slice().sort((a,b)=>ranks[b]-ranks[a]||labels.indexOf(a)-labels.indexOf(b))[0];
  return {category:ranks[k]>=60?k:null,rank:ranks[k]};
 };
 return {version:AXIS_G2_TIMED_GRID.version,trainingThrough:AXIS_G2_TIMED_GRID.trainingThrough,referenceN:AXIS_G2_TIMED_GRID.n,threshold:60,morning:classify(morning,AXIS_G2_TIMED_GRID.morning),before:classify(before,AXIS_G2_TIMED_GRID.before)};
}
function axisG2SelectMorning(rows,outside=false){
 const count=new Map();for(const p of rows){const id=p.venue+':'+p.race;count.set(id,(count.get(id)||0)+1);}
 const pool=rows.filter(p=>count.get(p.venue+':'+p.race)===1&&p.g2Saved===true&&axisG2SelectionMetricsValid(p.selectionMetrics));
 const value=(p,k)=>outside&&k==='chaos'?Math.max(0,1-p.selectionMetrics.main-p.selectionMetrics.upset):p.selectionMetrics[k];
 const by=k=>pool.slice().sort((a,b)=>value(b,k)-value(a,k)||a.venue-b.venue||a.race-b.race);
 const categories={main:[],upset:[],chaos:[]},ranked=Object.fromEntries(Object.keys(categories).map(k=>[k,by(k)])),used=new Set();
 for(let i=0;i<20;i++)for(const k of Object.keys(categories)){const p=ranked[k].find(x=>!used.has(x.venue+':'+x.race));if(p){used.add(p.venue+':'+p.race);categories[k].push(p);}}
 return {categories,boatOne:by('boatOne').slice(0,20),eligible:pool.length,method:outside?'g2_outside_mass_v2':'g2_relative_weights_v1'};
}
// Section 418: independent inverse selection trial. Fixed historical fits, not calibrated
// or accepted replacement models. Never change baseline tickets or past saved records.
const AXIS_G2_INVERSE_MORNING=[[-0.8863630555181358,-0.9005776049683941,-1.1094176213944047,-1.3537094246140942,-1.7151435887225022,0.35667079124249096,0.11297214868468404,0.10413633932352659,0.13180801780066043,0.014071822992300576],[0.051659495044659165,0.06317199846160056,-0.33967778783932834,-0.5415588557182134,-1.0071102695841971,0.45611456796665034,-0.03346065907194841,0.08009015204198329,0.250297204549497,0.04206557228768036],[0.13136726571572377,0.125037797875313,-0.16761346384976536,-0.16255296012072237,-0.47503257001571914,0.277698557378408,0.10341000704158819,0.054693318376165666,0.0741360534547898,-0.047263054567466524]];
const AXIS_G2_INVERSE_BEFORE=[[-0.9128088115094994,-0.9014250254849887,-0.7986306324645652,-1.0178350758392376,-1.443692050615902,0.46689357496125583,0.018891139117565802,0.7316103527286527,-0.5300850701047307,-0.382080745238063],[0.06499694998947916,0.04995214014255939,-0.24936144690945597,-0.36607108560513846,-0.8868753984736562,0.40313127585451486,0.003255357288276304,0.4941681866754751,-0.3229411077124168,-0.19777209263779555],[0.067916768047724,0.08421865607825516,-0.04703173041437554,-0.12363214296622364,-0.4110636854718578,0.35930146883997627,0.03774528115176822,0.3201458663264553,-0.2483787209648547,-0.02226350280388317]];
function axisG2InverseMass(boats,courses,exTimes,before,main,upset,trace=null){
 const revised=before!==null,weather=before?.weather;
 if(!Array.isArray(boats)||boats.length!==6||new Set(boats.map(x=>x.boat)).size!==6||!boats.every(q=>q.boat>=1&&q.boat<=6&&Number.isInteger(q.boat)&&Number.isFinite(q.score)&&q.national>0&&q.national<=10&&q.avg>0&&q.avg<=.5&&q.motor>0&&q.motor<=100))return null;
 if(revised&&(!courses||!exTimes||new Set(boats.map(q=>courses.get(q.boat))).size!==6||!boats.every(q=>Number.isInteger(courses.get(q.boat))&&courses.get(q.boat)>=1&&courses.get(q.boat)<=6&&Number.isFinite(exTimes.get(q.boat))&&exTimes.get(q.boat)>=5&&exTimes.get(q.boat)<=9)||weather?.verified!==true||!Number.isFinite(weather.windSpeed)||weather.windSpeed<0||weather.windSpeed>60||!Number.isFinite(weather.waveHeight)||weather.waveHeight<0||weather.waveHeight>500))return null;
 const triple=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 if(!Array.isArray(main)||!Array.isArray(upset)||main.length!==10||upset.length!==10||![...main,...upset].every(triple)||new Set([...main,...upset].map(x=>x.join('-'))).size!==20)return null;
 const mean=k=>boats.reduce((n,q)=>n+q[k],0)/6,exMean=revised?boats.reduce((n,q)=>n+exTimes.get(q.boat),0)/6:0;
 const beta=revised?AXIS_G2_INVERSE_BEFORE:AXIS_G2_INVERSE_MORNING;
 const values=boats.map(q=>{
  const course=revised?courses.get(q.boat):q.boat,outer=course>=4;
  const v=[2,3,4,5,6].map(c=>+(course===c)).concat(revised?[q.national-mean('national'),(mean('avg')-q.avg)/.03,(exMean-exTimes.get(q.boat))/.1,outer?weather.windSpeed/5:0,outer?weather.waveHeight/5:0]:[q.national-mean('national'),(q.score-mean('score'))/10,(mean('avg')-q.avg)/.03,(q.motor-mean('motor'))/10,(q.local>0?q.local:q.national)-q.national]);
  return {boat:q.boat,z:beta.map((b,j)=>b.reduce((a,x,i)=>a+x*v[i],0)+(trace?(revised?AXIS_G2_TRACE_COEF.inverseBefore:AXIS_G2_TRACE_COEF.inverseMorning)[j]*trace.features.get(q.boat)[j]:0))};
 });
 const probs=(a,j)=>{const max=Math.max(...a.map(x=>x.z[j])),w=a.map(x=>Math.exp(x.z[j]-max)),total=w.reduce((n,x)=>n+x,0);return a.map((x,i)=>({boat:x.boat,p:w[i]/total}));};
 const m=new Set(main.map(x=>x.join('-'))),u=new Set(upset.map(x=>x.join('-'))),out=[];
 for(const a of probs(values,0))for(const b of probs(values.filter(x=>x.boat!==a.boat),1))for(const c of probs(values.filter(x=>x.boat!==a.boat&&x.boat!==b.boat),2))out.push({order:[a.boat,b.boat,c.boat],p:a.p*b.p*c.p});
 if(out.length!==120||!out.every(x=>Number.isFinite(x.p)&&x.p>0)||Math.abs(out.reduce((n,x)=>n+x.p,0)-1)>1e-10)return null;
 const sum=pred=>out.reduce((n,x)=>n+(pred(x)?x.p:0),0);
 const metrics={version:'g2_relative_weights_v1',model:revised?'axis_inverse_before_weather_omit_v1':'axis_inverse_morning_v1',main:sum(x=>m.has(x.order.join('-'))),upset:sum(x=>u.has(x.order.join('-'))),chaos:-out.reduce((n,x)=>n+x.p*Math.log(x.p),0)/Math.log(120),boatOne:sum(x=>x.order[0]===1)};
 return axisG2InverseMetricsValid(metrics,revised)?metrics:null;
}
function axisG2InverseMetricsValid(m,revised=false){return m?.model===(revised?'axis_inverse_before_weather_omit_v1':'axis_inverse_morning_v1')&&axisG2SelectionMetricsValid(m);}
function axisG2InverseSelectionRows(rows){return rows.filter(p=>axisG2InverseMetricsValid(p.inverseSelectionMetrics)&&!p.motorPolicy&&!p.stPolicy).map(p=>({...p,selectionMetrics:p.inverseSelectionMetrics}));}

// Freeze the category selection once at the end of the morning capture window.
function axisG2MorningFreezeWindow(date,now){
 const local=new Date(now+9*3600000);
 return Number.isFinite(now)&&local.toISOString().slice(0,10).replaceAll('-','')===date&&local.getUTCHours()===9&&local.getUTCMinutes()<15;
}
// TRACE is a separate saved cohort; never substitute its ranks or results into G2.
function axisG2TraceSelectionRows(rows){
 return rows.filter(p=>p.traceComparison?.traceTrial===true&&p.traceComparison.traceVersion==='g2_trace_rank_v1'&&axisG2InverseMetricsValid(p.traceComparison.traceInverseMetrics)&&p.g2Saved===true).map(p=>{
  const t=p.traceComparison;
  return {venue:p.venue,race:p.race,deadlineAt:p.deadlineAt,capturedAt:p.capturedAt,traceVersion:t.traceVersion,traceCapturedAt:t.traceCapturedAt,order:t.order,predictedOrder:t.evaluationOrder,g2PredictedOrder:t.predictedOrder,main:t.main,upset:t.upset,selectionMetrics:t.traceInverseMetrics,status:t.status==='excluded'?'excluded':t.hit?(t.hit.main||t.hit.upset?'hit':'miss'):t.status==='upcoming'?'upcoming':'pending',actual:t.actual,payout:t.payout,g2Saved:true};
 });
}
function axisG2SelectionIdentity(p){return {venue:p.venue,race:p.race,deadlineAt:p.deadlineAt,capturedAt:p.capturedAt,order:p.order,main:p.main,upset:p.upset,selectionMetrics:p.selectionMetrics,...(p.traceVersion==='g2_trace_rank_v1'?{traceVersion:p.traceVersion,traceCapturedAt:p.traceCapturedAt}:{}),...(p.stPolicy==='adjacent_st_omitted_v1'?{stPolicy:p.stPolicy,stOmittedBoats:p.stOmittedBoats}:{}),...(p.motorPolicy==='race_motor_omitted_v1'?{motorPolicy:p.motorPolicy,motorOmittedBoats:p.motorOmittedBoats}:{})};}
async function freezeAxisG2MorningSelection(env,date,clock=()=>Date.now()){
 const now=clock(),kv=env?.MORNING_KV;
 if(!kv||date<'20261211'||!axisG2MorningFreezeWindow(date,now))return 'outside_window';
 const key='g2-morning-selection:v1:'+date;
 if(await kv.get(key))return 'exists';
 const state=JSON.parse(await kv.get('morning:'+date)||'null');
 if(state?.date!==date||!Array.isArray(state.records))return 'morning_unavailable';
 const at=clock();if(!axisG2MorningFreezeWindow(date,at))return 'outside_window';
 const rows=axisG2MorningRows(state.records,date,null,at).filter(p=>Date.parse(p.deadlineAt)>at&&Date.parse(p.capturedAt)<=at).map(p=>({...p,g2Saved:p.extensionVersion==='g2_order_20_v1'}));
 const selected=axisG2SelectMorning(rows,date>='20261212');
 if(!selected.eligible)return 'no_eligible';
 const categories=Object.fromEntries(Object.entries(selected.categories).map(([k,v])=>[k,v.map(axisG2SelectionIdentity)])),boatOne=selected.boatOne.map(axisG2SelectionIdentity);
 const inverse=date>='20261212'?axisG2SelectMorning(axisG2InverseSelectionRows(rows),true):null;
 const inverseSelection=inverse?.eligible?{version:1,date,eligible:inverse.eligible,selectionMethod:'g2_outside_mass_v2',categories:Object.fromEntries(Object.entries(inverse.categories).map(([k,v])=>[k,v.map(axisG2SelectionIdentity)])),boatOne:inverse.boatOne.map(axisG2SelectionIdentity)}:null;
 const saved=clock();if(!axisG2MorningFreezeWindow(date,saved)||[...Object.values(categories).flat(),...boatOne,...(inverseSelection?[...Object.values(inverseSelection.categories).flat(),...inverseSelection.boatOne]:[])].some(p=>Date.parse(p.deadlineAt)<=saved))return 'outside_window';
 const traceRows=date>='20261212'&&rows.some(p=>p.traceComparison)?axisG2TraceSelectionRows(rows).filter(p=>Date.parse(p.deadlineAt)>saved&&Date.parse(p.capturedAt)<=saved):[];
 const trace=traceRows.length?axisG2SelectMorning(traceRows,true):null;
 const traceSelection=trace?.eligible?{version:1,date,savedAt:new Date(saved).toISOString(),eligible:trace.eligible,selectionMethod:'g2_outside_mass_v2',categories:Object.fromEntries(Object.entries(trace.categories).map(([k,v])=>[k,v.map(axisG2SelectionIdentity)])),boatOne:trace.boatOne.map(axisG2SelectionIdentity)}:null;
 const unifiedSelection=axisG2UnifiedSelect(rows,date,saved);
 await kv.put(key,JSON.stringify({version:1,date,savedAt:new Date(saved).toISOString(),eligible:selected.eligible,categories,boatOne,...(unifiedSelection?.eligible?{unifiedSelection}:{}),...(traceSelection?{traceSelection}:{}),...(inverseSelection?{inverseSelection:{...inverseSelection,savedAt:new Date(saved).toISOString()}}:{}),...(selected.method==='g2_outside_mass_v2'?{selectionMethod:selected.method}:{})}),{expirationTtl:31536000});
 return 'saved';
}
function axisG2ReadMorningSelection(snapshot,date,rows,now=Date.now()){
 const at=Date.parse(snapshot?.savedAt);
 if(snapshot?.version!==1||snapshot.date!==date||!axisG2MorningFreezeWindow(date,at)||at>now||!Number.isInteger(snapshot.eligible)||snapshot.eligible<1||snapshot.eligible>288)return null;
 if(snapshot.selectionMethod!==undefined&&(snapshot.selectionMethod!=='g2_outside_mass_v2'||date<'20261212'))return null;
 const categories=snapshot.categories,one=snapshot.boatOne;
 if(!categories||!['main','upset','chaos'].every(k=>Array.isArray(categories[k])&&categories[k].length<=20)||!Array.isArray(one)||one.length>20)return null;
 const all=['main','upset','chaos'].flatMap(k=>categories[k]),id=p=>p?.venue+':'+p?.race;
 if(new Set(all.map(id)).size!==all.length||new Set(one.map(id)).size!==one.length||all.length!==Math.min(snapshot.eligible,60)||one.length!==Math.min(snapshot.eligible,20))return null;
 const counts=new Map(),index=new Map();for(const p of rows){counts.set(id(p),(counts.get(id(p))||0)+1);index.set(id(p),p);}
 const read=p=>{const row=index.get(id(p));return counts.get(id(p))===1&&row?.g2Saved===true&&Date.parse(p.capturedAt)<=at&&at<Date.parse(p.deadlineAt)&&JSON.stringify(axisG2SelectionIdentity(row))===JSON.stringify(p)?row:null;};
 const resolved=Object.fromEntries(['main','upset','chaos'].map(k=>[k,categories[k].map(read)])),resolvedOne=one.map(read);
 if([...Object.values(resolved).flat(),...resolvedOne].some(p=>!p))return null;
 return {categories:resolved,boatOne:resolvedOne,eligible:snapshot.eligible,method:snapshot.selectionMethod==='g2_outside_mass_v2'?'g2_outside_mass_frozen_v2':'g2_relative_weights_frozen_v1',savedAt:snapshot.savedAt};
}

// Section 428 fixed experimental 10-order selection. No result inputs or official model changes.
const AXIS_G2_TEN_CONFIG={"morning":{"name":"G2","train":347,"outsideTrain":148,"learn":214,"cal":203,"beta":[-0.009732162171519464,-0.47191845233284774,0.12314948397015033,0.06346635990053656,-0.08905524679212382,0.036460669746221606,-0.16411441902813584,0.04311206156995984,0.023960425568562493,-0.028208102070786334,0.047209781829476674,0.08787323170934523,-0.055496923017531924,0.03801272532440955,-0.05867338126367681],"b":[[0.0855320663066474,0.14040402496241883,0.05341179166385356,-0.055465498843546616,0.03663574872925492,-0.1007867543865143,-0.15172691065984528,-0.03647640082822338,-0.08590755527598584,-0.3750187268744522,-0.10240150458096033,0,0,0,0,0,0,0,0,0,0,-0.01111994392952173,0,0,-0.02284840712273545,0.034964662748735595,0,0,0.009835102677400138,0,-0.006029122409102237,0.0259756884621815,0.0016513451428583393,0,-0.008091893874473803,-0.031782545573797207,0.008243228167853498,0.0035483376659082985],[-2.502476293649614,0.008418223676999336,0.03947800295582345,0.006877903894090772,0.09467514055446566,-0.04398122999768135,0.04950360945292293,0.04057475254572667,-0.02615030559359963,0.018014970730956637,0.048875819193709605,0,0,0,0,0,0,0,0,0,0,-0.012298016503380554,0,0,0.04575506088698348,-0.030101421977132014,0,0,-0.011869259175055696,0,0.014049840494665703,-0.008807572454252831,0.020111299186153644,0,0.0078585972638431,-0.011666132026155138,-0.007219287700582357,-0.011829637032828305],[-1.5902712986054088,-0.002899864708202783,-0.04053164910037664,0.03391999150137296,-0.13547890507634003,0.02070943575508834,-0.014453541341614027,-0.009551012644238674,-0.018705469785476093,0.08259918431886504,0.02322555112444198,0,0,0,0,0,0,0,0,0,0,0.01044516150703443,0,0,-0.010526830039531757,-0.025404685350579166,0,0,-0.005380982692594258,0,0.033226822303425226,-0.0009681115217317798,0.00011559149232997013,0,0.00690013608650661,0.008912896469469017,-0.008283275429819414,-0.007126985174125203]],"base":[0.4766355140186916,0.08411214953271028,0.1588785046728972],"threshold":[0.5570914525064138,0.09042387721152494,0.16889254703438214],"active":[true,true,true]},"before":{"name":"G2改","train":316,"outsideTrain":125,"learn":187,"cal":173,"beta":[-0.1316176427306884,-0.43332938086122613,0.024714963373677845,0.03463111315910649,0.07954640495961438,0.02712937894064425,-0.18156227402061453,0.11354426851379833,-0.03349435367271846,0.22325423278611783,-0.11490229708971819,0.0151288033705025,-0.0698336844236304,0.14809197077513436,-0.06448779820172498],"b":[[0.18095474483096813,0.17586943799647947,0.03970791697997774,-0.014715641630419387,-0.01969802921590338,-0.15009739662404478,-0.16588181419406017,-0.06028669151872675,-0.09556207888485357,-0.38933705256472817,-0.08040507386698484,-0.05000250076470434,0.00604471287794944,-0.17045503353497718,0,0,0,0,0,0,0,-0.01584132045791471,0,0,-0.06581064791100959,0.03660455830114041,0,0,0.015265004713670835,0,0.017022867736349395,0.043209926859886914,0.0026787473197524714,0,-0.03592411861410854,-0.03274115364916701,0.024127981356738933,0.01858314426569451],[-2.202888190363378,-0.09984478925360521,0.07134528913462755,-0.04129977191664374,0.15726118264288091,0.05141843774216118,0.08994525652596212,0.07376115632173368,-0.03810763110149468,0.0829912396336475,0.08889854817538893,-0.038653372409034686,-0.06240593682854592,0.1866370544489227,0,0,0,0,0,0,0,-0.004625529848231253,0,0,0.03397088215317354,-0.048274279081188594,0,0,0.0018017738641247962,0,0.0234027141786361,-0.01560190154059859,0.009146947929302719,0,0.022929210578199678,-0.021567066528423696,-0.018269904871697572,0.009059172910875327],[-1.6146417081143247,-0.06961197642551199,-0.05345587622591389,0.04364266679238798,-0.09583201894900412,0.024804533668694954,0.014587581615504065,0.042576973732626214,-0.031968614050627245,0.10837725290529943,0.07389259618667797,-0.002560103771264759,0.0007602678629541269,0.04277985859315369,0,0,0,0,0,0,0,-0.017304848698508995,0,0,0.021675464814588395,-0.02989546944641642,0,0,-0.020457940936743257,0,0.027652581442544986,0.004968767846985884,-0.018821289800321828,0,0.049943490559375976,-0.01917386468121426,-0.005572196427686598,0.007939841701360214]],"base":[0.48128342245989303,0.11764705882352941,0.16042780748663102],"threshold":[0.5698193370600063,0.13428298832308297,0.17245005423000884],"active":[true,true,true]}};
function axisG2UnifiedOrdersValid(t,p){
 const k=a=>a.join('-'),ok=a=>Array.isArray(a)&&a.length===10&&a.every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
 const u=t?.unifiedOrders;
 return u?.version==='axis6_unified_order_v1'&&['main','upset','chaos'].every(x=>ok(u[x]))&&new Set([...u.main,...u.upset,...u.chaos].map(k)).size===30&&u.upset.every(x=>x[0]!==u.main[0][0])&&Array.isArray(u.scores)&&u.scores.length===3&&u.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&Array.isArray(u.mass)&&u.mass.length===3&&u.mass.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&u.mass.reduce((a,b)=>a+b,0)<=1+1e-12;
}
function axisG2UnifiedSelect(rows,date,at){
 if(date<'20261214'||!axisG2MorningFreezeWindow(date,at))return null;
 const keys=['main','upset','chaos'],id=p=>p.venue+':'+p.race,counts=new Map();
 for(const p of rows)counts.set(id(p),(counts.get(id(p))||0)+1);
 const pool=rows.filter(p=>counts.get(id(p))===1&&p.g2Saved===true&&Date.parse(p.capturedAt)<=at&&at<Date.parse(p.deadlineAt)&&!p.motorPolicy&&!p.stPolicy&&axisG2SelectionMetricsValid(p.selectionMetrics)&&axisG2TenTrialValid(p.tenTrial,p,'morning',p.capturedAt)&&axisG2UnifiedOrdersValid(p.tenTrial,p));
 const rank=(p,k,i,trial)=>trial?p.tenTrial.unifiedOrders.scores[i]:k==='chaos'?Math.max(0,1-p.selectionMetrics.main-p.selectionMetrics.upset):p.selectionMetrics[k];
 const select=trial=>{
  const sorted=keys.map((k,i)=>pool.slice().sort((a,b)=>rank(b,k,i,trial)-rank(a,k,i,trial)||a.venue-b.venue||a.race-b.race)),used=new Set(),out={main:[],upset:[],chaos:[]};
  for(let j=0;j<20;j++)for(const [i,k] of keys.entries()){
   const p=sorted[i].find(x=>!used.has(id(x)));if(!p)continue;used.add(id(p));
   out[k].push({venue:p.venue,race:p.race,capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,oldMain:p.main,oldUpset:p.upset,oldChaos:p.tenTrial.chaos,unifiedOrders:p.tenTrial.unifiedOrders});
  }return out;
 };
 return {version:'axis6_unified_selection_order_v1',date,savedAt:new Date(at).toISOString(),eligible:pool.length,eligibleIds:pool.map(id).sort(),baseline:select(false),unified:select(true)};
}
function axisG2UnifiedRead(saved,date,rows,at){
 if(!saved||saved.version!=='axis6_unified_selection_order_v1'||saved.date!==date||Date.parse(saved.savedAt)!==at||at>Date.now()||!axisG2MorningFreezeWindow(date,at)||!Number.isInteger(saved.eligible)||saved.eligible<1||saved.eligible>288)return null;
 const id=p=>p.venue+':'+p.race,keys=['main','upset','chaos'],counts=new Map(),index=new Map();
 for(const p of rows){counts.set(id(p),(counts.get(id(p))||0)+1);index.set(id(p),p);}
 if(saved.eligibleIds!==undefined){
  if(!Array.isArray(saved.eligibleIds)||saved.eligibleIds.length!==saved.eligible||new Set(saved.eligibleIds).size!==saved.eligible||saved.eligibleIds.some(k=>typeof k!=='string'||counts.get(k)!==1))return null;
  const expected=axisG2UnifiedSelect(saved.eligibleIds.map(k=>index.get(k)),date,at);
  if(!expected||JSON.stringify(expected)!==JSON.stringify(saved))return null;
 }else{
  // Older snapshots lack the full eligible pool. Verify only immutable selected
  // rows, never reconstruct or replace their selections with later arrivals.
  for(const arm of ['baseline','unified']){
   const group=saved[arm];if(!keys.every(k=>Array.isArray(group?.[k])&&group[k].length<=20))return null;
   const selected=keys.flatMap(k=>group[k]);
   if(selected.length!==Math.min(saved.eligible,60)||new Set(selected.map(id)).size!==selected.length)return null;
   for(const p of selected){
    if(counts.get(id(p))!==1)return null;
    const one=axisG2UnifiedSelect([index.get(id(p))],date,at);
    if(one?.eligible!==1||JSON.stringify(one.baseline.main[0])!==JSON.stringify(p))return null;
   }
  }
 }
 const decorate=arm=>Object.fromEntries(Object.entries(arm).map(([k,v])=>[k,v.map(p=>{const row=index.get(id(p));return {...p,status:row.status,actual:row.actual,payout:row.payout};})]));
 return {...saved,baseline:decorate(saved.baseline),unified:decorate(saved.unified),verification:saved.eligibleIds?'frozen_pool':'selected_rows_only'};
}
function axisG2TenTrial(row,date,before,p){
 if(date<'20261212'||!p||p.motorPolicy||p.stPolicy||p.weatherTrial||p.integratedTrial||p.manualCourseApplied||row?.collectionPhase!=='morning_08')return null;
 const trace=p.traceTrial===true?axisG2TraceEvidence(row,date):null;
 if(p.traceTrial===true&&(!trace||p.traceVersion!=='g2_trace_rank_v1'||p.traceCapturedAt!==trace.capturedAt))return null;
 const start=Date.parse(row.capturedAt),end=Date.parse(row.deadlineAt),bt=Date.parse(before?.capturedAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||new Date(start+32400000).getUTCHours()!==8||new Date(start+32400000).toISOString().slice(0,10).replaceAll('-','')!==date||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||before&&(!Number.isFinite(bt)||bt<start||bt>=end||end-bt>900000))return null;
 const sum=a=>a.reduce((x,y)=>x+y,0),dot=(a,b)=>sum(a.map((x,i)=>x*b[i])),k=a=>a.join('-'),perm=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 const stats=row.raceCard?.statsByBoat,ranked=row.rankedScores?.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 if(!Array.isArray(stats)||!perm(stats.map(t=>t.boat),6)||!Array.isArray(ranked)||!perm(ranked.map(t=>t.boat),6)||!ranked.every(t=>Number.isFinite(t.score))||!p.main||!p.upset||p.main.length!==10||p.upset.length!==10||![...p.main,...p.upset].every(a=>perm(a,3)))return null;
 const used=new Set([...p.main,...p.upset].map(k));if(used.size!==20)return null;
 const boats=row.rankedScores.map(x=>{const t=stats.find(v=>v.boat===x.boat);return {boat:x.boat,score:x.score,n:Number(t.nationwide?.winRate),local:Number(t.local?.winRate),st:Number(t.averageST),motor:Number(t.motor?.secondPlaceRate)};});
 if(!boats.every(q=>q.n>0&&q.n<=10&&q.st>0&&q.st<=.5&&q.motor>0&&q.motor<=100))return null;
 const w=before?.weather,ex=before?.exhibition?.rows,st=before?.start?.rows,mean=k=>sum(boats.map(x=>x[k]))/6;
 if(before&&(!Array.isArray(ex)||!perm(ex.map(t=>t.boat),6)||!ex.every(t=>Number.isFinite(t.exhibitionTime)&&t.exhibitionTime>=5&&t.exhibitionTime<=9)||!Array.isArray(st)||!perm(st.map(t=>t.boat),6)||!perm(st.map(t=>t.course),6)||w?.verified!==true||!Number.isFinite(w.windSpeed)||w.windSpeed<0||w.windSpeed>60||!Number.isFinite(w.waveHeight)||w.waveHeight<0||w.waveHeight>500))return null;
 const exMean=before?sum(ex.map(t=>t.exhibitionTime))/6:0,coef=before?AXIS_G2_INVERSE_BEFORE:AXIS_G2_INVERSE_MORNING,cfg=before?AXIS_G2_TEN_CONFIG.before:AXIS_G2_TEN_CONFIG.morning;
 const v=boats.map(q=>{const course=before?st.find(t=>t.boat===q.boat).course:q.boat,outer=course>=4;const f=[2,3,4,5,6].map(c=>+(course===c)).concat(before?[q.n-mean('n'),(mean('st')-q.st)/.03,(exMean-ex.find(t=>t.boat===q.boat).exhibitionTime)/.1,outer?w.windSpeed/5:0,outer?w.waveHeight/5:0]:[q.n-mean('n'),(q.score-mean('score'))/10,(mean('st')-q.st)/.03,(q.motor-mean('motor'))/10,(q.local>0&&q.local<=10?q.local:q.n)-q.n]);return {boat:q.boat,z:coef.map((b,j)=>dot(b,f)+(trace?(before?AXIS_G2_TRACE_COEF.inverseBefore:AXIS_G2_TRACE_COEF.inverseMorning)[j]*trace.features.get(q.boat)[j]:0))};});
 const probs=(a,j)=>{const max=Math.max(...a.map(x=>x.z[j])),w=a.map(x=>Math.exp(x.z[j]-max)),t=sum(w);return a.map((x,i)=>({boat:x.boat,p:w[i]/t}));},q=[];
 for(const a of probs(v,0))for(const b of probs(v.filter(x=>x.boat!==a.boat),1))for(const c of probs(v.filter(x=>x.boat!==a.boat&&x.boat!==b.boat),2))q.push({order:[a.boat,b.boat,c.boat],score:Math.log(a.p*b.p*c.p)});
 const normalize=a=>{const max=Math.max(...a.map(x=>x.score)),w=a.map(x=>Math.exp(x.score-max)),t=sum(w);return a.map((x,i)=>({...x,p:w[i]/t}));};
 const all=normalize(q.sort((a,b)=>b.score-a.score||a.order.join('').localeCompare(b.order.join('')))),rank=new Map(ranked.map((x,i)=>[x.boat,i+1]));
 const features=order=>order.flatMap(boat=>{const t=boats.find(x=>x.boat===boat),course=before?st.find(x=>x.boat===boat).course:boat;return [(rank.get(boat)-3.5)/2.5,(course-3.5)/2.5,(t.n-mean('n'))/2,(mean('st')-t.st)/.05,(t.motor-mean('motor'))/20];});
 const outside=normalize(all.filter(x=>!used.has(k(x.order))).map(x=>({...x,score:Math.log(x.p)+dot(cfg.beta,features(x.order))}))).sort((a,b)=>b.p-a.p||k(a.order).localeCompare(k(b.order)));
 if(outside.length!==100||!outside.every(x=>Number.isFinite(x.p)))return null;
 const chaos=outside.slice(0,10).map(x=>x.order),mass=[sum(all.filter(x=>p.main.some(a=>k(a)===k(x.order))).map(x=>x.p)),sum(all.filter(x=>p.upset.some(a=>k(a)===k(x.order))).map(x=>x.p))];mass.push(Math.max(0,1-sum(mass))*sum(outside.slice(0,10).map(x=>x.p)));
 const one=boats.find(x=>x.boat===1),others=boats.filter(x=>x.boat!==1),outer=boats.filter(x=>x.boat>=4);
 const f=[(ranked[0].score-ranked[1].score)/10,(rank.get(1)-1)/5,(Math.max(...boats.map(t=>t.n))-one.n)/2,(one.st-Math.min(...others.map(t=>t.st)))/.05,(Math.max(...boats.map(t=>t.motor))-one.motor)/20,(Math.max(...outer.map(t=>t.n))-one.n)/2,(one.st-Math.min(...outer.map(t=>t.st)))/.05,before?w.windSpeed/5:0,before?w.waveHeight/5:0,before?(ex.find(t=>t.boat===1).exhibitionTime-Math.min(...ex.map(t=>t.exhibitionTime)))/.1:0];
 const vec=[1,...mass.map(x=>x*3),...f.map(x=>Math.max(-4,Math.min(4,x))),...Array.from({length:24},(_,i)=>+(row.venue===i+1))],scores=cfg.b.map(b=>1/(1+Math.exp(-Math.max(-40,Math.min(40,dot(b,vec))))));
 if(!scores.every(Number.isFinite))return null;
 const choice=scores.map((v,j)=>({j,v,lift:v/Math.max(.01,cfg.base[j])})).filter(x=>cfg.active[x.j]&&x.v>=cfg.threshold[x.j]).sort((a,b)=>b.lift-a.lift||b.v-a.v||a.j-b.j)[0]?.j??-1;
 let unifiedOrders=null;
 if(date>='20261214'&&!trace){
  const main=all.slice(0,10).map(x=>x.order),mainKeys=new Set(main.map(k)),upset=all.filter(x=>x.order[0]!==main[0][0]&&!mainKeys.has(k(x.order))).slice(0,10).map(x=>x.order),keys=new Set([...main,...upset].map(k));
  const other=normalize(all.filter(x=>!keys.has(k(x.order))).map(x=>({...x,score:Math.log(x.p)+dot(cfg.beta,features(x.order))}))).sort((a,b)=>b.p-a.p||k(a.order).localeCompare(k(b.order)));
  const chaos=other.slice(0,10).map(x=>x.order),mass=[sum(all.filter(x=>main.some(a=>k(a)===k(x.order))).map(x=>x.p)),sum(all.filter(x=>upset.some(a=>k(a)===k(x.order))).map(x=>x.p))];mass.push(Math.max(0,1-sum(mass))*sum(other.slice(0,10).map(x=>x.p)));
  const trialVec=[1,...mass.map(x=>x*3),...f.map(x=>Math.max(-4,Math.min(4,x))),...Array.from({length:24},(_,i)=>+(row.venue===i+1))],scores=cfg.b.map(b=>1/(1+Math.exp(-Math.max(-40,Math.min(40,dot(b,trialVec))))));
  const u={version:'axis6_unified_order_v1',main,upset,chaos,mass,scores};if(axisG2UnifiedOrdersValid({unifiedOrders:u},p))unifiedOrders=u;
 }
 return {version:trace?'g2_ten_trace_sensitivity_v1':'g2_ten_selection_trial_v1',...(trace?{traceCapturedAt:trace.capturedAt}:{}),phase:before?'before':'morning',capturedAt:before?before.capturedAt:row.capturedAt,category:['main','upset','chaos'][choice]||null,chaos,mass,scores,...(unifiedOrders?{unifiedOrders}:{})};
}
function axisG2TenTrialValid(t,p,phase,cap){
 const perm=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 if(t?.version!==(p?.traceTrial===true?'g2_ten_trace_sensitivity_v1':'g2_ten_selection_trial_v1')||(p?.traceTrial===true&&(!t.traceCapturedAt||t.traceCapturedAt!==p.traceCapturedAt||!Number.isFinite(Date.parse(t.traceCapturedAt))||Date.parse(t.traceCapturedAt)>Date.parse(p.capturedAt)))||t.phase!==phase||t.capturedAt!==cap||!Array.isArray(t.chaos)||t.chaos.length!==10||!Array.isArray(p?.main)||p.main.length!==10||!Array.isArray(p?.upset)||p.upset.length!==10||![...p.main,...p.upset,...t.chaos].every(perm)||new Set([...p.main,...p.upset,...t.chaos].map(x=>x.join('-'))).size!==30||!Array.isArray(t.scores)||t.scores.length!==3||!t.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||!Array.isArray(t.mass)||t.mass.length!==3||!t.mass.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||t.mass.reduce((a,b)=>a+b,0)>1+1e-12)return false;
 const cfg=phase==='before'?AXIS_G2_TEN_CONFIG.before:AXIS_G2_TEN_CONFIG.morning,choice=t.scores.map((v,j)=>({j,v,lift:v/Math.max(.01,cfg.base[j])})).filter(x=>cfg.active[x.j]&&x.v>=cfg.threshold[x.j]).sort((a,b)=>b.lift-a.lift||b.v-a.v||a.j-b.j)[0]?.j??-1;
 return t.category===(['main','upset','chaos'][choice]||null)&&(!t.unifiedOrders||axisG2UnifiedOrdersValid(t,p));
}

function buildAxisG2Morning(row,date){const p=axisG2Projection(row,date,null);if(!p||typeof axisG2TenTrial!=='function')return p;const t=axisG2TenTrial(row,date,null,p);return t?{...p,tenTrial:t}:p;}
// Joint observed-factor fit from section 323; venue offsets are a separate fitted
// component, combined only in this explicitly experimental model. n>=30 training races.
const AXIS_G2_INTEGRATED_TRIAL_COEF=[[-0.057283807386862125,-0.12567005104249745,-0.06672813474745999,0.16621818639943844,0.035936206404053005,-0.024571382463104634,-0.02034886522992087],[-0.035941247522878264,-0.109162067664872,-0.069369778467468,-0.08360841823988953,0.03247583051279383,-0.020004228124612836,0.004109109067088995],[-0.01250364457079528,-0.04841344108024921,-0.0008291409719992133,0.04239466423846615,0.010585497353050399,0.05602546268577782,0.0374674983686926]];
const AXIS_G2_INTEGRATED_TRIAL_VENUE={"11":[[-0.012563701034101123,-0.006193947080362856],[-0.0207694547065048,0.050504242579153355],[0.03642451038023446,-0.08458474725091421]],"12":[[0.060482997629782,-0.063666140977211],[-0.06388322516067822,0.011889106197865802],[0.03550527272366646,0.04458526905202668]],"13":[[0.1172867689278841,-0.08485868663503461],[0.04423223154913924,-0.03205194878329904],[-0.05186095390744857,-0.07040997105993911]],"19":[[0.026046922640010184,-0.045808662936747326],[0.002048807451510318,0.0013607594236553864],[-0.00035477198069737165,-0.06841603571965003]]};
function axisG2IntegratedTrialOffset(q,course,j,before,venue){
 const start=before.start.rows,st=start.find(v=>v.boat===q.boat),ex=before.exhibition.rows.find(v=>v.boat===q.boat);
 const numeric=typeof st?.startTiming==='number'&&Number.isFinite(st.startTiming)&&st.startTiming>=0&&st.startTiming<=.5;
 const tilt=typeof ex?.tilt==='number'&&Number.isFinite(ex.tilt)&&ex.tilt>=-2&&ex.tilt<=3?ex.tilt:0;
 const styles=start.every(v=>v.startStyleVerified===true&&['S','D'].includes(v.startStyle));
 const kado=styles&&st?.startStyle==='D'&&course>1&&start.some(v=>v.course===course-1&&v.startStyle==='S');
 const follower=styles&&st?.startStyle==='D'&&course>2&&start.some(v=>v.course===course-1&&v.startStyle==='D')&&start.some(v=>v.course===course-2&&v.startStyle==='S');
 const x=[numeric&&q.avg>0?(q.avg-st.startTiming)/.1:0,course>=4?before.weather.windSpeed/5:0,course>=4?before.weather.waveHeight/5:0,tilt,+(course!==q.boat),+kado,+follower];
 const v=AXIS_G2_INTEGRATED_TRIAL_VENUE[venue]?.[j];
 return AXIS_G2_INTEGRATED_TRIAL_COEF[j].reduce((a,c,i)=>a+c*x[i],0)+(v?(course===1?v[0]:course>=4?v[1]:0):0);
}
// Section 424: frozen TRACE rank offsets, comparison only. Do not infer missing rows.
const AXIS_G2_TRACE_COEF={morning:[0.31604765194603346,0.5428271650470282,0.08370493543436743],before:[0.24722729571888502,0.5220966009857476,0.08034751479640094],inverseMorning:[0.5538557441299216,0.3602524296912347,0.06410317936420885],inverseBefore:[0.49326118863817625,0.364573432146358,0.11167197883361017]};
function axisG2TraceEvidence(row,date){
 if(date<'20261212'||!validSavedMorningRecord(row,date)||row.collectionPhase!=='morning_08'||row.morningRecent?.status!=='verified')return null;
 const t=frozenMorningRecent(row),racers=row.raceCard?.racers;
 if(!t||new Set(racers.map(x=>x.boat)).size!==6||new Set(racers.map(x=>normalizeLast50RacerName(x.name))).size!==6||!racers.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&normalizeLast50RacerName(x.name))||new Set(t.rows.map(x=>x.boat)).size!==6)return null;
 const at=new Date(Date.parse(t.capturedAt)+32400000),capture=new Date(Date.parse(row.capturedAt)+32400000);
 if(at.getUTCHours()!==8||capture.getUTCHours()!==8||at.toISOString().slice(0,10).replaceAll('-','')!==date)return null;
 const mean=[0,1,2].map(j=>t.rows.reduce((s,r)=>s+(r.counts[j]+2)/(r.runs+12),0)/6);
 return {capturedAt:t.capturedAt,features:new Map(t.rows.map(r=>[r.boat,[0,1,2].map(j=>Math.log(((r.counts[j]+2)/(r.runs+12))/mean[j]))]))};
}
function buildAxisG2Trace(row,date,before=null){
 try{const p=axisG2Projection(row,date,before,null,false,false,false,false,true);if(!p||typeof axisG2TenTrial!=='function')return p;const t=axisG2TenTrial(row,date,before,p);return t?{...p,tenTrial:t}:p;}catch(e){console.warn('g2_trace_trial_unavailable',String(e?.name||'Error'));return null;}
}
function axisG2TracePredictionValid(p,row,date,before=null){
 if(!p||p.traceTrial!==true||p.traceVersion!=='g2_trace_rank_v1'||p.method!==(before?'axis_g2_before_m5_reference_v1':'axis_g2_morning_m5_projection_v1')||p.capturedAt!==row?.capturedAt||p.traceCapturedAt!==row?.morningRecent?.capturedAt||!axisG2TraceEvidence(row,date))return false;
 const perm=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 return !p.motorPolicy&&!p.stPolicy&&p.extensionVersion==='g2_order_20_v1'&&p.courseAssumed===!before&&perm(p.order,3)&&perm(p.predictedOrder,6)&&perm(p.evaluationOrder,6)&&p.predictedOrder.slice(0,3).join('-')===p.order.join('-')&&Array.isArray(p.main)&&Array.isArray(p.upset)&&p.main.length===10&&p.upset.length===10&&[...p.main,...p.upset].every(x=>perm(x,3))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===20&&p.main[0].join('-')===p.order.join('-')&&p.upset.every(x=>x[0]!==p.order[0])&&(!before||p.beforeCapturedAt===before.capturedAt)&&axisG2SelectionMetricsValid(p.selectionMetrics)&&(!p.traceInverseMetrics||axisG2InverseMetricsValid(p.traceInverseMetrics,!!before));
}
function axisG2TraceView(p,morning,extra={}){
 const actual=morning.actual,excluded=morning.status==='excluded';
 return {method:p.method,traceTrial:true,traceVersion:p.traceVersion,traceCapturedAt:p.traceCapturedAt,capturedAt:p.capturedAt,beforeCapturedAt:p.beforeCapturedAt,extensionVersion:p.extensionVersion,order:p.order,predictedOrder:p.predictedOrder,evaluationOrder:p.evaluationOrder,main:p.main,upset:p.upset,selectionMetrics:p.selectionMetrics,...(p.traceInverseMetrics?{traceInverseMetrics:p.traceInverseMetrics}:{}),...(typeof axisG2TenTrialValid==='function'&&axisG2TenTrialValid(p.tenTrial,p,p.beforeCapturedAt?'before':'morning',p.beforeCapturedAt||p.capturedAt)?{tenTrial:p.tenTrial}:{}),actual,status:excluded?'excluded':actual?(p.order.join('-')===actual?'match':'different'):morning.status,hit:actual&&!excluded?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null,payout:morning.payout??null,...extra};
}

function axisG2Projection(row,date,before,manual=null,includeScenario=false,weatherTrial=false,integratedTrial=false,interactive=false,traceTrial=false){
 if(date<'20261210'||!validSavedMorningRecord(row,date))return null;
 if(interactive){if(row.collectionPhase!=='interactive_reference'||weatherTrial||integratedTrial||date!==jstDateFromUtc(new Date())||Date.now()>=Date.parse(row.deadlineAt)||Date.parse(row.capturedAt)>Date.now())return null;}
 else if(row.collectionPhase!=='morning_08')return null;
 const stats=row.raceCard?.statsByBoat;
 const metric=(v,max)=>v!=null&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
 if(!Array.isArray(stats)||stats.length!==6||new Set(stats.map(x=>x.boat)).size!==6)return null;
 const boats=row.rankedScores.map(x=>{const t=stats.find(v=>v.boat===x.boat);return {boat:x.boat,score:x.score,national:metric(t?.nationwide?.winRate,10),local:metric(t?.local?.winRate,10),motor:metric(t?.motor?.secondPlaceRate,100),avg:metric(t?.averageST,.5)};});
 if(!boats.every(x=>x.national>0))return null;
 const stOmittedBoats=boats.filter(q=>!(q.avg>0)).map(q=>q.boat).sort((a,b)=>a-b);
 if(stOmittedBoats.length&&date<'20261212')return null;
 const motorOmittedBoats=boats.filter(q=>!(q.motor>0)).map(q=>q.boat).sort((a,b)=>a-b),motorOmitted=motorOmittedBoats.length>0;
 if(motorOmitted&&date<'20261212')return null;
 if(motorOmitted){
  // Preserve the 70/30 input score scale but omit motor rank for ALL boats.
  // 10.5 = mean of 3*rank (1..6), not a replacement motor percentage.
  const num=v=>v==null||String(v).trim()===''?NaN:Number(v);
  const a=stats.map(t=>({boat:t.boat,win:num(t.nationwide?.winRate),local:num(t.local?.winRate),top2:num(t.nationwide?.secondPlaceRate),top3:num(t.nationwide?.thirdPlaceRate)}));
  const rank=k=>new Map(a.slice().sort((x,y)=>y[k]-x[k]||x.boat-y.boat).map((x,i)=>[x.boat,6-i]));
  for(const x of a)x.avg=(x.win+(x.local>0&&x.local<=10?x.local:x.win))/2;
  const avg=rank('avg'),places=a.every(x=>Number.isFinite(x.top2)&&x.top2>=0&&x.top2<=100&&Number.isFinite(x.top3)&&x.top3>=x.top2&&x.top3<=100);
  const r2=places?rank('top2'):null,r3=places?rank('top3'):null;
  for(const q of boats)q.score=7*avg.get(q.boat)+10.5+(places?(r2.get(q.boat)+r3.get(q.boat))/100:0);
 }
 const revised=before!==null;
 const trace=traceTrial?axisG2TraceEvidence(row,date):null;
 if(traceTrial&&(!trace||interactive||manual||weatherTrial||integratedTrial||motorOmitted||stOmittedBoats.length))return null;
 // Section 325 fixed, first-place-only weather candidate; default G2 remains identical.
 const weather=weatherTrial||integratedTrial?before?.weather:null;
 if(weatherTrial&&integratedTrial)return null;
 if((weatherTrial||integratedTrial)&&(!revised||manual||date<'20261211'||weather?.verified!==true||!Number.isFinite(weather.windSpeed)||weather.windSpeed<0||weather.windSpeed>60||!Number.isFinite(weather.waveHeight)||weather.waveHeight<0||weather.waveHeight>500))return null;
 if(manual&&(!revised||date!==jstDateFromUtc(new Date())||!(Date.now()<Date.parse(row.deadlineAt))||!manualYellowFormation(manual.rows?.map(x=>x.boat),manual.rows?.map(x=>x.startStyle))))return null;
 let courses=null,exTimes=null,exTop=null,exMean=null;
 if(revised){
  const t=Date.parse(before?.capturedAt),end=Date.parse(row.deadlineAt),ex=before?.exhibition,st=before?.start,racers=row.raceCard?.racers;
  if(!Number.isFinite(t)||!Number.isFinite(Date.parse(row.capturedAt))||t<Date.parse(row.capturedAt)||t>=end||t>Date.now()||end-t>900000||before.deadlineAt!==row.deadlineAt||before.date!==date||before.venue!==row.venue||before.race!==row.race||!yellowStartValid(st)||ex?.verified!==true||!Array.isArray(ex.rows)||ex.rows.length!==6||new Set(ex.rows.map(v=>v.boat)).size!==6||!Array.isArray(racers)||racers.length!==6||!ex.rows.every(v=>Number.isInteger(v.boat)&&v.boat>=1&&v.boat<=6&&Number.isFinite(v.exhibitionTime)&&v.exhibitionTime>=5&&v.exhibitionTime<=9&&racers.some(a=>a.boat===v.boat&&typeof v.name==='string'&&last50RacerNamesMatch(a.name,v.name))))return null;
  courses=new Map((manual||st).rows.map(v=>[v.boat,v.course]));exTimes=new Map(ex.rows.map(v=>[v.boat,v.exhibitionTime]));exTop=new Set(ex.rows.slice().sort((a,b)=>a.exhibitionTime-b.exhibitionTime||a.boat-b.boat).slice(0,3).map(v=>v.boat));exMean=ex.rows.reduce((a,b)=>a+b.exhibitionTime,0)/6;
 }
 const values=boats.map(q=>{const course=courses?.get(q.boat)??q.boat;const inner=boats.find(v=>(courses?.get(v.boat)??v.boat)===course-1);const x=[(q.score-35)/20,...[1,2,3,4,5].map(i=>+(course===i)),(q.national-5)/2,((q.local>0?q.local:q.national)-5)/2,inner?(q.score-inner.score)/10:0,inner&&inner.avg>0&&q.avg>0?(inner.avg-q.avg)/.03:0,motorOmitted?0:+(q.motor>=40),motorOmitted?0:(q.motor-35)/10];return {boat:q.boat,z:AXIS_G2_MORNING_RATIO.map((r,j)=>{const base=r.reduce((sum,v,i)=>sum+Math.log(v)*x[i],0);if(!revised)return base;const top=+exTop.has(q.boat),coef=[[1.385,.922,1.503],[1.264,.935,1.120],[1.000,1.043,.995]][j];return base+Math.log(coef[0])*top+Math.log(coef[1])*top*(motorOmitted?0:+(q.motor>=40))+Math.log(coef[2])*(exMean-exTimes.get(q.boat))/.1+(weatherTrial&&j===0&&course>=4?-.13485859173744177*weather.windSpeed/5-.08843703277798194*weather.waveHeight/5:0)+(integratedTrial?axisG2IntegratedTrialOffset(q,course,j,before,row.venue):0);})};});
 if(trace){const coef=revised?AXIS_G2_TRACE_COEF.before:AXIS_G2_TRACE_COEF.morning;for(const x of values)x.z=x.z.map((z,j)=>z+coef[j]*trace.features.get(x.boat)[j]);}
 const candidates=[];let best=null;
 for(const a of values)for(const b of values)for(const c of values){if(a.boat===b.boat||a.boat===c.boat||b.boat===c.boat)continue;const order=[a.boat,b.boat,c.boat],score=a.z[0]+b.z[1]+c.z[2];candidates.push({order,score});if(!best||score>best.score||(score===best.score&&order.join('')<best.order.join('')))best={order,score};}
 if(!best||!Number.isFinite(best.score)||!candidates.every(x=>Number.isFinite(x.score)))return null;
 candidates.sort((a,b)=>b.score-a.score||a.order.join('').localeCompare(b.order.join('')));
 const main=candidates.slice(0,10).map(x=>x.order),used=new Set(main.map(x=>x.join('-')));
 const upset=candidates.filter(x=>x.order[0]!==best.order[0]&&!used.has(x.order.join('-'))).slice(0,10).map(x=>x.order);
 const inverseSelectionMetrics=date>='20261212'&&!interactive&&!manual&&!weatherTrial&&!integratedTrial&&!motorOmitted&&!stOmittedBoats.length?axisG2InverseMass(boats,courses,exTimes,before,main,upset):null;
 const traceInverseMetrics=trace?axisG2InverseMass(boats,courses,exTimes,before,main,upset,trace):null;
 const remaining=values.filter(x=>!best.order.includes(x.boat)).sort((a,b)=>b.z[2]-a.z[2]||a.boat-b.boat).map(x=>x.boat);
 return {method:integratedTrial?'axis_g2_before_integrated_trial_v1':weatherTrial?'axis_g2_before_weather_trial_v1':revised?'axis_g2_before_m5_reference_v1':'axis_g2_morning_m5_projection_v1',...(weatherTrial?{weatherTrial:true}:{}),...(integratedTrial?{integratedTrial:true,trialCoverage:{numericST:before.start.rows.filter(v=>typeof v.startTiming==='number'&&Number.isFinite(v.startTiming)&&v.startTiming>=0&&v.startTiming<=.5).length,tilt:before.exhibition.rows.filter(v=>typeof v.tilt==='number'&&Number.isFinite(v.tilt)&&v.tilt>=-2&&v.tilt<=3).length,verifiedStyles:before.start.rows.every(v=>v.startStyleVerified===true&&['S','D'].includes(v.startStyle)),venueApplied:!!AXIS_G2_INTEGRATED_TRIAL_VENUE[row.venue]}}:{}),extensionVersion:'g2_order_20_v1',capturedAt:row.capturedAt,...(inverseSelectionMetrics&&!trace?{inverseSelectionMetrics}:{}),...(trace?{traceTrial:true,traceVersion:'g2_trace_rank_v1',traceCapturedAt:trace.capturedAt,...(traceInverseMetrics?{traceInverseMetrics}:{})}:{}),...(revised?{beforeCapturedAt:before.capturedAt,referenceRecalculation:true,...(manual?{manualCourseApplied:true,manualStyleApplied:false}:{})}:{}),order:best.order,predictedOrder:[...best.order,...remaining],evaluationOrder:boats.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat),main,upset,...(!revised||(!weatherTrial&&!integratedTrial)?{selectionMetrics:axisG2SelectionMetrics(candidates,main,upset)}:{}),...(includeScenario?{scenarioOrders:candidates.map(x=>x.order)}:{}),courseAssumed:!revised,...(stOmittedBoats.length?{stPolicy:'adjacent_st_omitted_v1',stOmittedBoats}:{}),...(motorOmitted?{motorPolicy:'race_motor_omitted_v1',motorOmittedBoats}:{}),localFallbackBoats:boats.filter(q=>!(q.local>0)).map(q=>q.boat)};
}
// Freeze a distinct G2 revised snapshot only from verified pre-deadline evidence.
async function saveAxisG2BeforeSnapshot(kv,date,row,before,now=()=>Date.now()){
 const cutoff=Date.parse(row?.deadlineAt),captured=Date.parse(before?.capturedAt);
 if(!kv||!Number.isFinite(cutoff)||!Number.isFinite(captured)||now()>=cutoff||captured>now())return 'ineligible';
 const morning=axisG2MorningRows([row],date,null,now())[0];
 if(!morning?.main||!morning?.upset)return 'ineligible';
 const key='g2-before-frozen:v1:'+date+':'+row.venue+':'+row.race;
 if(await kv.get(key))return 'exists';
 const prediction=axisG2Projection(row,date,before);
 if(!prediction||prediction.referenceRecalculation!==true)return 'ineligible';
 const trial=date>='20261211'&&before?.weather?.verified===true?axisG2Projection(row,date,before,null,false,true):null;
 const integrated=trial?axisG2Projection(row,date,before,null,false,false,true):null;
 const tracePrediction=row.morningG2Trace&&axisG2TracePredictionValid(row.morningG2Trace,row,date)?buildAxisG2Trace(row,date,before):null;
 const {referenceRecalculation,...frozen}=prediction;
 const tenTrial=typeof axisG2TenTrial==='function'?axisG2TenTrial(row,date,before,prediction):null;if(tenTrial)frozen.tenTrial=tenTrial;
 const saved=now();
 if(saved<captured||saved>=cutoff)return 'ineligible';
 const timedClass=date>='20261212'?axisG2TimedClassTrial(morning,prediction):null;
 const trialFrozen=trial?.method==='axis_g2_before_weather_trial_v1'&&trial.weatherTrial===true?{...trial,referenceRecalculation:false}:null;
 const integratedFrozen=integrated?.method==='axis_g2_before_integrated_trial_v1'&&integrated.integratedTrial===true?{...integrated,referenceRecalculation:false}:null;
 // Single write keeps the baseline and trials paired at the same capture time.
 await kv.put(key,JSON.stringify({version:1,date,venue:row.venue,race:row.race,deadlineAt:row.deadlineAt,morningCapturedAt:row.capturedAt,beforeCapturedAt:before.capturedAt,savedAt:new Date(saved).toISOString(),prediction:frozen,...(timedClass?{timedClass}:{}),...(trialFrozen?{weatherTrialPrediction:trialFrozen}:{}),...(integratedFrozen?{integratedTrialPrediction:integratedFrozen}:{}),...(tracePrediction?{tracePrediction:{...tracePrediction,referenceRecalculation:false}}:{})}),{expirationTtl:31536000});
 return 'saved';
}
function axisG2MorningRows(records,date,archive,now=Date.now()){
 const counts=new Map();for(const row of records){const id=row.venue+':'+row.race;counts.set(id,(counts.get(id)||0)+1);}
 const rows=[];
 for(const row of records){
  const id=row.venue+':'+row.race,p=row.morningG2;
  if(counts.get(id)!==1||row.collectionPhase!=='morning_08'||!validSavedMorningRecord(row,date)||p?.method!=='axis_g2_morning_m5_projection_v1'||p.capturedAt!==row.capturedAt||!Array.isArray(p.order)||p.order.length!==3||new Set(p.order).size!==3||!p.order.every(b=>Number.isInteger(b)&&b>=1&&b<=6))continue;
  const closed=now>=Date.parse(row.deadlineAt),f=archive?.date===date?archive.records?.[id]:null,ex=archive?.date===date?archive.exclusions?.[id]:null;
  const identity=x=>x?.date===date&&x.venue===row.venue&&x.race===row.race;
  const excluded=closed&&(identity(ex)||(identity(f)&&f.refundStatus==='yes'));
  const valid=closed&&!excluded&&identity(f)&&f.verified===true&&f.refundStatus==='none'&&Array.isArray(f.finishOrder)&&f.finishOrder.length===6&&new Set(f.finishOrder).size===6&&f.finishOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
  const settlement=excluded?(identity(ex)?ex:f):valid?f:null;
  const actual=valid?f.finishOrder.slice(0,3).join('-'):excluded?excludedDisplayOrder(settlement,date,row.venue,row.race):null;
  const permutation=x=>Array.isArray(x)&&x.length===6&&new Set(x).size===6&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
  const triple=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
  const extended=p.extensionVersion==='g2_order_20_v1'&&permutation(p.predictedOrder)&&permutation(p.evaluationOrder)&&p.predictedOrder.slice(0,3).join('-')===p.order.join('-')&&p.main?.length===10&&p.upset?.length===10&&[...p.main,...p.upset].every(triple)&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===20&&p.main[0].join('-')===p.order.join('-')&&p.upset.every(x=>x[0]!==p.order[0]);
  const pay=settlement?.payouts?.length===1?settlement.payouts[0]:null;
  const extension=extended?{extensionVersion:p.extensionVersion,predictedOrder:p.predictedOrder,evaluationOrder:p.evaluationOrder,main:p.main,upset:p.upset,hit:valid?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null,payout:pay&&pay.combination===actual&&Number.isSafeInteger(pay.yen)&&pay.yen>0?pay.yen:null}:null;
  const traceComparison=extended&&row.morningG2Trace&&axisG2TracePredictionValid(row.morningG2Trace,row,date)?axisG2TraceView(row.morningG2Trace,{actual,status:excluded?'excluded':!closed?'upcoming':'pending',payout:extension?.payout??null}):null;
  rows.push({venue:row.venue,race:row.race,deadlineAt:row.deadlineAt,capturedAt:row.capturedAt,order:p.order,...extension,...(extended&&date>='20261212'&&typeof axisG2TenTrialValid==='function'&&axisG2TenTrialValid(p.tenTrial,p,'morning',row.capturedAt)?{tenTrial:p.tenTrial}:{}),...(traceComparison?{traceComparison}:{}),...(extended&&axisG2SelectionMetricsValid(p.selectionMetrics)?{selectionMetrics:p.selectionMetrics}:{}),...(extended&&date>='20261212'&&axisG2InverseMetricsValid(p.inverseSelectionMetrics)&&!p.motorPolicy&&!p.stPolicy?{inverseSelectionMetrics:p.inverseSelectionMetrics}:{}),...(extended&&date>='20261212'&&p.motorPolicy==='race_motor_omitted_v1'&&Array.isArray(p.motorOmittedBoats)&&p.motorOmittedBoats.length>=1&&p.motorOmittedBoats.length<=6&&new Set(p.motorOmittedBoats).size===p.motorOmittedBoats.length&&p.motorOmittedBoats.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?{motorPolicy:p.motorPolicy,motorOmittedBoats:p.motorOmittedBoats}:{}),...(extended&&date>='20261212'&&p.stPolicy==='adjacent_st_omitted_v1'&&Array.isArray(p.stOmittedBoats)&&p.stOmittedBoats.length>=1&&p.stOmittedBoats.length<=6&&new Set(p.stOmittedBoats).size===p.stOmittedBoats.length&&p.stOmittedBoats.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?{stPolicy:p.stPolicy,stOmittedBoats:p.stOmittedBoats}:{}),actual,...(excluded?{exclusionReason:settlement?.refundStatus==='yes'?'返還':(settlement?.boats||[]).map(x=>x.status).filter(Boolean).join('、')||'集計対象外'}:{}),status:excluded?'excluded':!closed?'upcoming':!valid?'pending':actual===p.order.join('-')?'match':'different',localFallbackBoats:p.localFallbackBoats});
 }
 return rows.sort((a,b)=>a.venue-b.venue||a.race-b.race);
}

// Validate and expose only the frozen derived prediction, never the original inputs.
function axisG2FrozenBefore(snapshot,row,date,morning,now=Date.now(),weatherTrial=false,integratedTrial=false,traceMode=false){
 if((weatherTrial&&integratedTrial)||(traceMode&&(weatherTrial||integratedTrial)))return null;
 const p=integratedTrial?snapshot?.integratedTrialPrediction:weatherTrial?snapshot?.weatherTrialPrediction:snapshot?.prediction,mt=Date.parse(row?.capturedAt),bt=Date.parse(snapshot?.beforeCapturedAt),st=Date.parse(snapshot?.savedAt),end=Date.parse(row?.deadlineAt);
 if(!row||!morning?.main||!morning?.upset||snapshot?.version!==1||snapshot.date!==date||snapshot.venue!==row.venue||snapshot.race!==row.race||snapshot.morningCapturedAt!==row.capturedAt||snapshot.deadlineAt!==row.deadlineAt||![mt,bt,st,end,now].every(Number.isFinite)||!(mt<=bt&&bt<=st&&st<end&&st<=now&&end-bt<=900000))return null;
 if(traceMode?p?.traceTrial!==true:p?.traceTrial===true)return null;
 const perm=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 if(p?.method!==(integratedTrial?'axis_g2_before_integrated_trial_v1':weatherTrial?'axis_g2_before_weather_trial_v1':'axis_g2_before_m5_reference_v1')||((weatherTrial||integratedTrial)&&date<'20261211')||(weatherTrial?p.weatherTrial!==true:p.weatherTrial===true)||(integratedTrial?p.integratedTrial!==true:p.integratedTrial===true)||p.extensionVersion!=='g2_order_20_v1'||p.capturedAt!==row.capturedAt||p.beforeCapturedAt!==snapshot.beforeCapturedAt||p.referenceRecalculation===true||p.manualCourseApplied||p.courseAssumed!==false||!perm(p.order,3)||!perm(p.predictedOrder,6)||!perm(p.evaluationOrder,6)||p.predictedOrder.slice(0,3).join('-')!==p.order.join('-')||!Array.isArray(p.main)||p.main.length!==10||!Array.isArray(p.upset)||p.upset.length!==10||![...p.main,...p.upset].every(a=>perm(a,3))||new Set([...p.main,...p.upset].map(a=>a.join('-'))).size!==20||p.main[0].join('-')!==p.order.join('-')||!p.upset.every(a=>a[0]!==p.order[0]))return null;
 const actual=morning.actual,excluded=morning.status==='excluded';
 const expectedTimedClass=!weatherTrial&&!integratedTrial&&date>='20261212'&&snapshot.timedClass?axisG2TimedClassTrial(morning,p):null;
 const timedClass=expectedTimedClass&&JSON.stringify(snapshot.timedClass)===JSON.stringify(expectedTimedClass)?expectedTimedClass:null;
 return {method:p.method,extensionVersion:p.extensionVersion,capturedAt:p.capturedAt,beforeCapturedAt:p.beforeCapturedAt,savedAt:snapshot.savedAt,frozenBefore:true,referenceRecalculation:false,...(timedClass?{timedClass}:{}),...(!weatherTrial&&!integratedTrial&&date>='20261212'&&typeof axisG2TenTrialValid==='function'&&axisG2TenTrialValid(p.tenTrial,p,'before',snapshot.beforeCapturedAt)?{tenTrial:p.tenTrial}:{}),...(weatherTrial?{weatherTrial:true}:{}),...(integratedTrial?{integratedTrial:true,trialCoverage:p.trialCoverage??null}:{}),order:p.order,predictedOrder:p.predictedOrder,evaluationOrder:p.evaluationOrder,main:p.main,upset:p.upset,...(!weatherTrial&&!integratedTrial&&axisG2SelectionMetricsValid(p.selectionMetrics)?{selectionMetrics:p.selectionMetrics}:{}),...(!weatherTrial&&!integratedTrial&&date>='20261212'&&axisG2InverseMetricsValid(p.inverseSelectionMetrics,true)&&!p.motorPolicy&&!p.stPolicy?{inverseSelectionMetrics:p.inverseSelectionMetrics}:{}),...(date>='20261212'&&p.motorPolicy==='race_motor_omitted_v1'&&Array.isArray(p.motorOmittedBoats)&&p.motorOmittedBoats.length>=1&&p.motorOmittedBoats.length<=6&&new Set(p.motorOmittedBoats).size===p.motorOmittedBoats.length&&p.motorOmittedBoats.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?{motorPolicy:p.motorPolicy,motorOmittedBoats:p.motorOmittedBoats}:{}),...(date>='20261212'&&p.stPolicy==='adjacent_st_omitted_v1'&&Array.isArray(p.stOmittedBoats)&&p.stOmittedBoats.length>=1&&p.stOmittedBoats.length<=6&&new Set(p.stOmittedBoats).size===p.stOmittedBoats.length&&p.stOmittedBoats.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?{stPolicy:p.stPolicy,stOmittedBoats:p.stOmittedBoats}:{}),actual,status:excluded?'excluded':actual?(actual===p.order.join('-')?'match':'different'):morning.status,hit:actual&&!excluded?{main:p.main.some(a=>a.join('-')===actual),upset:p.upset.some(a=>a.join('-')===actual)}:null,payout:morning.payout??null};
}
async function readAxisG2FrozenBefore(kv,date,venue,race){
 try{return JSON.parse(await kv.get('g2-before-frozen:v1:'+date+':'+venue+':'+race)||'null');}catch{return null;}
}
// Shared read-only G2 response: does not expose raw inputs or alter archived predictions.
function axisSharedG2Data(state,date,venue,race,archive,beforeArchive,manual=null,frozen=null){
 const empty={g2Comparison:null,g2BeforeReference:null,g2WeatherTrial:null,g2IntegratedTrial:null,g2Trace:null,g2BeforeTrace:null};
 if(state?.date!==date||!Array.isArray(state.records))return empty;
 const records=state.records.filter(x=>x.venue===venue&&x.race===race);
 const g2Comparison=axisG2MorningRows(records,date,archive)[0]||null;
 if(!g2Comparison||records.length!==1)return empty;
 const before=beforeArchive?.date===date?beforeArchive.records?.[venue+':'+race]:null;
 const row=records[0];
 const morningProjection=axisG2Projection(row,date,null,null,true);
 if(morningProjection&&g2Comparison.main&&g2Comparison.upset&&JSON.stringify([morningProjection.main,morningProjection.upset])===JSON.stringify([g2Comparison.main,g2Comparison.upset]))g2Comparison.scenarioOrders=morningProjection.scenarioOrders;
 if(morningProjection&&!g2Comparison.main&&!g2Comparison.upset)g2Comparison.referenceExtension={order:morningProjection.order,predictedOrder:morningProjection.predictedOrder,evaluationOrder:morningProjection.evaluationOrder};
 let g2BeforeReference=null,g2WeatherTrial=null,g2IntegratedTrial=null,g2Trace=null,g2BeforeTrace=null;
 if(row.morningG2Trace&&axisG2TracePredictionValid(row.morningG2Trace,row,date))g2Trace=axisG2TraceView(row.morningG2Trace,g2Comparison);
 if(before){const p=axisG2Projection(row,date,before,manual,true);if(p){
  const actual=g2Comparison.actual;
  g2BeforeReference={...p,actual,status:g2Comparison.status==='excluded'?'excluded':actual?'reference':g2Comparison.status,hit:actual&&g2Comparison.status!=='excluded'?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null,payout:g2Comparison.payout??null};
 }}
 if(!manual){const saved=axisG2FrozenBefore(frozen,row,date,g2Comparison);if(saved){
  if(g2BeforeReference?.scenarioOrders&&JSON.stringify([saved.main,saved.upset,saved.order])===JSON.stringify([g2BeforeReference.main,g2BeforeReference.upset,g2BeforeReference.order]))saved.scenarioOrders=g2BeforeReference.scenarioOrders;
  g2BeforeReference=saved;
  g2WeatherTrial=axisG2FrozenBefore(frozen,row,date,g2Comparison,Date.now(),true);
  g2IntegratedTrial=axisG2FrozenBefore(frozen,row,date,g2Comparison,Date.now(),false,true);
 }
  // Keep TRACE visibility independent of the baseline prediction, with the same validation gates.
  if(g2Trace&&before&&frozen?.tracePrediction&&axisG2TracePredictionValid(frozen.tracePrediction,row,date,before)&&axisG2FrozenBefore({...frozen,prediction:frozen.tracePrediction},row,date,g2Comparison,Date.now(),false,false,true))g2BeforeTrace=axisG2TraceView(frozen.tracePrediction,g2Comparison,{frozenBefore:true,savedAt:frozen.savedAt});
 }
 return {g2Comparison,g2BeforeReference,g2WeatherTrial,g2IntegratedTrial,g2Trace,g2BeforeTrace};
}

// Frozen AXIS6 research display: independent of existing G and archived categories.
// Training through 2026-12-07; deterministic read-only calculation from verified morning inputs.
const AXIS_RESEARCH_TEN_MODEL={"n":951,"bands":{"0":[2056,175,236,278],"1":[1405,208,235,252],"2":[2069,512,439,382],"3":[176,56,41,39]},"base":{"2/2":[335,61,99,83],"2/1":[452,306,57,36],"1/6":[201,5,11,24],"1/4":[224,13,33,45],"0/3":[331,17,59,64],"0/5":[372,6,31,48],"2/4":[322,42,79,65],"2/5":[311,31,60,65],"2/3":[347,60,107,69],"1/1":[231,122,46,22],"0/2":[332,32,65,54],"0/6":[421,1,12,36],"1/2":[256,29,66,57],"1/3":[251,28,53,54],"2/6":[302,12,37,64],"0/1":[227,105,41,18],"0/4":[373,14,28,58],"3/1":[41,28,4,4],"1/5":[242,11,26,50],"3/2":[28,7,9,6],"3/6":[27,1,5,14],"3/4":[32,9,7,6],"3/5":[26,5,8,5],"3/3":[22,6,8,4]}};
function axisResearchRaceSelection(records,date,archive,now=Date.now()){
 if(date<'20261208')return null;
 const model=AXIS_RESEARCH_TEN_MODEL,band=s=>s<30?0:s<40?1:s<60?2:3,rows=[],counts=new Map();
 for(const row of records){const id=row.venue+':'+row.race;counts.set(id,(counts.get(id)||0)+1);}
 for(const row of records){
  const id=row.venue+':'+row.race,rr=row.rankedScores;
  if(counts.get(id)!==1||row.collectionPhase==='outside_morning_window'||!validSavedMorningRecord(row,date)||new Set(rr.map(x=>x.score)).size!==6)continue;
  const ranked=rr.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat),rank=new Map(ranked.map((x,i)=>[x.boat,i+1]));
  const rates=new Map(rr.map(x=>{const b=band(x.score),z=model.bands[b]||[0,0,0,0],y=model.base[b+'/'+x.boat]||[0,0,0,0];return [x.boat,[1,2,3].map(p=>(y[p]+20*(z[0]?z[p]/z[0]:1/6))/(y[0]+20))]}));
  const a=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(i!==j&&i!==k&&j!==k){const p=[i,j,k];a.push({p,w:p.reduce((v,n,t)=>v*rates.get(n)[t],1),s:p.reduce((v,n)=>v+rank.get(n),0),r:p.map(n=>rank.get(n)).join('-')})}
  const total=a.reduce((v,x)=>v+x.w,0);if(!(total>0))continue;for(const x of a)x.w/=total;
  a.sort((x,y)=>y.w-x.w||x.s-y.s||x.r.localeCompare(y.r));const ten=a.slice(0,10),mass=ten.reduce((v,x)=>v+x.w,0);if(mass<.5)continue;
  const main=ten.map(x=>x.p),deadlineAt=row.deadlineAt,closed=now>=Date.parse(deadlineAt),f=archive?.date===date?archive.records?.[id]:null,ex=archive?.date===date?archive.exclusions?.[id]:null;
  const identity=x=>x?.date===date&&x.venue===row.venue&&x.race===row.race;
  const excluded=closed&&(identity(ex)||(identity(f)&&f.refundStatus==='yes'));
  const order=f?.finishOrder,verified=closed&&identity(f)&&f.verified===true&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
  const actual=verified?order.slice(0,3).join('-'):excluded?excludedDisplayOrder(identity(ex)?ex:f,date,row.venue,row.race):null,valid=verified&&f.refundStatus==='none'&&!excluded;
  const status=excluded?'excluded':!closed?'upcoming':!valid?'pending':main.some(t=>t.join('-')===actual)?'hit':'miss';
  const settlement=excluded?(identity(ex)?ex:f):verified?f:null,pay=settlement?.payouts?.length===1?settlement.payouts[0]:null;
  const payout=pay&&Number.isSafeInteger(pay.yen)&&pay.yen>0&&(!actual||pay.combination===actual)?pay.yen:null;
  rows.push({date,venue:row.venue,race:row.race,capturedAt:row.capturedAt,deadlineAt,main,upset:[],predictedOrder:ranked.map(x=>x.boat),researchMass:mass,researchGap:ranked[0].score-ranked[1].score,status,actual,payout,exclusionReason:excluded?'返還・事故等':null,predictionMethod:'axis6_research_frozen_10_v1'});
 }
 rows.sort((a,b)=>b.researchMass-a.researchMass||a.venue-b.venue||a.race-b.race);
 return {method:'axis6_research_frozen_10_v1',eligible:rows.length,rows:rows.slice(0,20),provisional:true};
}

function buildVerifiedMorningCategories(records,date){
  const valid=records.filter(row=>row?.collectionPhase!=='outside_morning_window'&&validSavedMorningRecord(row,date));
  const byKey=new Map(valid.map(row=>[row.venue+':'+row.race,row]));
  const ranking=classifyDailyRaceCandidates(morningRankingRows(valid));
  const categories={main:ranking.main,upset:ranking.upset,chaos:ranking.chaos};
  for(const [category,picks] of Object.entries(categories)){
    for(const pick of picks){
      const row=byKey.get(pick.venue+':'+pick.race);
      if(!row||pick.date!==date||pick.category!==category||pick.capturedAt!==row.capturedAt||pick.deadlineAt!==row.deadlineAt||!morningRankingEvidenceMatches(pick,row))
        throw Error('Morning ranking evidence mismatch: '+category+':'+pick.venue+':'+pick.race);
    }
  }
  // Copy original saved tickets only; never generate tickets during evidence repair.
  for(const picks of Object.values(categories))for(const pick of picks){
    const row=byKey.get(pick.venue+':'+pick.race);
    const p=row.averageMorning;
    if(p?.ready===true&&p.capturedAt===row.capturedAt){
      pick.averageMorning=JSON.parse(JSON.stringify(p));
    }
    if(row.localMorning?.ready===true&&row.localMorning.capturedAt===row.capturedAt)
      pick.localMorning=JSON.parse(JSON.stringify(row.localMorning));
    if(row.morningNew&&validMorningNewPrediction(row))pick.morningNew=JSON.parse(JSON.stringify(row.morningNew));
  }
  return categories;
}
// Distinguish source failure, missing evidence and candidate shortage without exposing raw errors.
function summarizeMorningCollectionGaps(state,date){
 const rows=Array.isArray(state?.records)?state.records:[];
 const valid=new Set(rows.filter(row=>validSavedMorningRecord(row,date)&&row.collectionPhase!=='outside_morning_window').map(row=>row.venue+':'+row.race));
 const venues=[...new Set((Array.isArray(state?.venues)?state.venues:[]).filter(v=>Number.isInteger(v)&&v>=1&&v<=24))].sort((a,b)=>a-b);
 const allowed=/^(?:official_http_[1-5][0-9]{2}|official_timeout|official_fetch_failed|official_six_boat_stats_unverified|invalid_boat_identity|invalid_or_missing_morning_metrics|invalid_predeadline_record|deadline_order_conflict|invalid_morning_evidence|official_unexpected_content_type|official_response_too_large|deadline_unverified|deadline_passed|retry_exhausted_without_detail)$/;
 const counts={},missing=[];
 for(const venue of venues)for(let race=1;race<=12;race++){
  const id=venue+':'+race;if(valid.has(id))continue;
  const raw=state.collectionFailures?.[id]?.reason??state.collectionFailures?.['venue:'+venue]?.reason;
  const reason=typeof raw==='string'?(allowed.test(raw)?raw:raw.startsWith('race_fetch_or_build_failed:')?'race_fetch_or_build_failed':'other_recorded_failure'):'no_failure_detail';
  counts[reason]=(counts[reason]||0)+1;
  missing.push({venue,race,reason,attempts:Number.isInteger(state.attempts?.[venue])?state.attempts[venue]:0});
 }
 return {expectedSlots:venues.length*12,verifiedSlots:venues.length*12-missing.length,missing,counts};
}
// Unified read-only coverage, never promote a recovery row to original morning.
function unifiedMorningCoverage(state,recovery,date,now=Date.now()){
 const venues=[...new Set((Array.isArray(state?.venues)?state.venues:[]).filter(v=>Number.isInteger(v)&&v>=1&&v<=24))].sort((a,b)=>a-b);
 if(state?.date!==date||recovery&&(recovery.date!==date||recovery.version!==1||!Array.isArray(recovery.records)))throw Error('Unified archive identity mismatch');
 const group=rows=>{const m=new Map();for(const x of rows||[]){const id=x?.venue+':'+x?.race;const a=m.get(id)||[];a.push(x);m.set(id,a);}return m;};
 const original=group(Array.isArray(state.records)?state.records:[]),later=group(recovery?.records);
 const totals={expected:venues.length*12,morning:0,recovery:0,missing:0},byVenue=[],records=[];
 for(const venue of venues){
  const counts={venue,expected:12,morning:0,recovery:0,missing:0};
  for(let race=1;race<=12;race++){
   const id=venue+':'+race,a=original.get(id)||[],b=later.get(id)||[];
   const valid=x=>validSavedMorningRecord(x,date)&&Date.parse(x.capturedAt)<=now;
   const m=a.length===1&&valid(a[0])&&a[0].collectionPhase!=='outside_morning_window'&&new Date(Date.parse(a[0].capturedAt)+9*3600000).getUTCHours()===8?a[0]:null;
   const q=b.length===1&&valid(b[0])&&b[0].collectionPhase==='outside_morning_window'&&new Date(Date.parse(b[0].capturedAt)+9*3600000).getUTCHours()>=9?b[0]:null;
   const row=m||q,source=m?'morning':q?'recovery':'missing';
   counts[source]++;totals[source]++;
   records.push({venue,race,source,capturedAt:row?.capturedAt??null,deadlineAt:row?.deadlineAt??null,originalUnverified:a.length>0&&!m,rankedScores:row?.rankedScores??null,predictedOrder:row?.predictedOrder??null});
  }
  byVenue.push({...counts,covered:counts.morning+counts.recovery,morningComplete:counts.morning===12,coverageComplete:counts.missing===0});
 }
 return {status:'verified',date,totals:{...totals,covered:totals.morning+totals.recovery},byVenue,records,note:'Separate cohorts; recovery never counts as morning evidence.'};
}
// Read-only original-morning completion. Never trust a persisted completion flag alone.
function verifiedMorningCompletion(state,date,now=Date.now()){
 const coverage=unifiedMorningCoverage(state,null,date,now);
 const completedVenues=coverage.byVenue.filter(x=>x.morningComplete).map(x=>x.venue);
 const stored=Array.isArray(state.completedVenues)?state.completedVenues:[];
 const falselyCompleted=[...new Set(stored)].filter(v=>!completedVenues.includes(v));
 const unmarkedCompleted=completedVenues.filter(v=>!stored.includes(v));
 const complete=coverage.totals.expected>0&&coverage.totals.missing===0;
 const status=complete?'completed':state.status==='completed'?'incomplete':state.status;
 return {status,complete,completedVenues,storedStatus:state.status??null,storedCompletedVenues:stored,falselyCompleted,unmarkedCompleted,verifiedRacesByVenue:Object.fromEntries(coverage.byVenue.map(x=>[x.venue,x.morning])),verifiedRecords:coverage.totals.morning};
}
// Fail closed at the final serialization boundary; no timestamps are synthesized.
function assertMorningArchiveIntegrity(state,key){
  if(!state||!/^20[0-9]{6}$/.test(state.date)||key!=='morning:'+state.date)
    throw Error('Morning archive identity mismatch');
  const rows=state.records??[];
  if(!Array.isArray(rows)||!Array.isArray(state.venues)||!Array.isArray(state.completedVenues))
    throw Error('Morning archive structure mismatch');
  const venues=new Set(state.venues);
  if(venues.size!==state.venues.length||state.venues.some(v=>!Number.isInteger(v)||v<1||v>24))
    throw Error('Morning archive venue mismatch');
  const slots=new Map();
  for(const row of rows){
    if(!validSavedMorningRecord(row,state.date)||!venues.has(row.venue))
      throw Error('Morning archive invalid record: '+String(row?.venue)+':'+String(row?.race));
    const id=row.venue+':'+row.race;
    if(slots.has(id))throw Error('Morning archive duplicate record: '+id);
    slots.set(id,row);
  }
  const expected=state.venues.filter(v=>Array.from({length:12},(_,i)=>slots.has(v+':'+(i+1))).every(Boolean));
  const marked=new Set(state.completedVenues);
  if(marked.size!==state.completedVenues.length||marked.size!==expected.length||expected.some(v=>!marked.has(v)))
    throw Error('Morning archive completion mismatch');
  if(state.status==='completed'&&expected.length!==venues.size)
    throw Error('Morning archive premature completion');
  return {recordCount:slots.size,completeVenues:expected.length};
}
async function persistMorningState(env,key,state){
  // Audit the serialized payload before writing; never manufacture missing evidence.
  if(state.categoryEvidenceVersion===2){
    const expected=buildVerifiedMorningCategories(state.records,state.date);
    const counts={};
    for(const category of ['main','upset','chaos']){
      const picks=state.categories[category];
      if(JSON.stringify(picks)!==JSON.stringify(expected[category]))throw Error('Morning persistence evidence mismatch: '+category);
      counts[category]={saved:picks.length,target:20,shortfall:Math.max(0,20-picks.length)};
    }
    state.persistenceAudit={version:1,checkedAt:new Date().toISOString(),counts,recordCount:state.records.length,collectionFailureCount:Object.keys(state.collectionFailures||{}).length,status:Object.values(counts).every(x=>x.shortfall===0)?'complete':'shortfall'};
  }
  const payload=JSON.stringify(state);
  assertMorningArchiveIntegrity(JSON.parse(payload),key);
  await env.MORNING_KV.put(key,payload,{expirationTtl:31536000});
  // KV reads may be eventually consistent: report a mismatch without rewriting the archive.
  const readback=await env.MORNING_KV.get(key);
  if(readback!==payload)console.warn('Morning KV readback not yet confirmed',key);
  else if(typeof console?.log==='function')console.log('Morning KV readback confirmed',key,state.records?.length??0);
  try{await archiveIndependentResearchG(env,state.date,state.records);}catch(error){console.error('research_g_archive_failed',String(error));}
}
// Separate recovery archive; never mutate the original morning snapshot.
async function saveMorningRecoveryBatch(env,date,rows,now=Date.now()){
  if(!env?.MORNING_KV||!/^20[0-9]{6}$/.test(date)||jstDateFromUtc(new Date(now))!==date||new Date(now+9*3600000).getUTCHours()<9)throw Error('Invalid recovery window');
  const key='morning-recovery:v1:'+date;
  const original=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
  const prior=JSON.parse(await env.MORNING_KV.get(key)||'null');
  if((original&&original.date!==date)||(prior&&(prior.date!==date||prior.version!==1||!Array.isArray(prior.records))))throw Error('Recovery archive identity mismatch');
  const existing=new Set((original?.records||[]).filter(row=>validSavedMorningRecord(row,date)).map(row=>row.venue+':'+row.race));
  const records=Array.isArray(prior?.records)?prior.records.slice():[];
  for(const row of records)existing.add(row.venue+':'+row.race);
  let added=0;
  for(const row of Array.isArray(rows)?rows.slice(0,12):[]){
    if(!validSavedMorningRecord(row,date)||row.collectionPhase!=='outside_morning_window'||new Date(Date.parse(row.capturedAt)+9*3600000).getUTCHours()<9||Date.parse(row.capturedAt)>now||Date.now()>=Date.parse(row.deadlineAt))continue;
    const id=row.venue+':'+row.race;
    if(existing.has(id))continue;
    existing.add(id);records.push(row);added++;
  }
  if(added)await env.MORNING_KV.put(key,JSON.stringify({date,version:1,records,updatedAt:new Date().toISOString()}),{expirationTtl:31536000});
  return {date,added,total:records.length};
}
// Bounded recovery of missing cards, independent of the original morning ranking.
async function runScheduledMorningRecovery(env,scheduledTime,shared=null){
  const date=jstDateFromUtc(new Date(scheduledTime));
  const hour=new Date(scheduledTime+9*3600000).getUTCHours();
  if(hour<9||hour>20||jstDateFromUtc(new Date())!==date)return {status:'outside_window'};
  const [original,prior,before]=shared?.date===date?[shared.morning,JSON.parse(await env.MORNING_KV.get('morning-recovery:v1:'+date)||'null'),shared.before]:await Promise.all(['morning:','morning-recovery:v1:','before-archive:v1:'].map(async prefix=>JSON.parse(await env.MORNING_KV.get(prefix+date)||'null')));
  if([original,prior,before].some(x=>x&&x.date!==date))throw Error('Recovery archive date mismatch');
  const existing=new Set([...(original?.records||[]),...(prior?.records||[])].filter(row=>validSavedMorningRecord(row,date)).map(row=>row.venue+':'+row.race));
  const known=[...Object.values(before?.deadlines||{}),...Object.values(before?.records||{}),...(original?.records||[])];
  const pending=new Map();
  for(const row of known){
    const id=row.venue+':'+row.race,deadline=Date.parse(row.deadlineAt);
    if(row.date===date&&Number.isInteger(row.venue)&&row.venue>=1&&row.venue<=24&&Number.isInteger(row.race)&&row.race>=1&&row.race<=12&&!existing.has(id)&&Number.isFinite(deadline)&&deadline>Date.now()+60000)pending.set(id,row);
  }
  const selected=[...pending.values()].sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)).slice(0,6);
  if(!selected.length)return {date,status:'no_known_missing',added:0};
  let recoveryDenied=false;
  const failures={};
  const fail=reason=>{failures[reason]=(failures[reason]||0)+1;return null;};
  const started=Date.now();
  const rows=await mapOfficialLimited(selected,1,async ({venue,race,deadlineAt})=>{
    if(recoveryDenied)return fail('access_deferred');
    if(Date.now()-started>=90000)return fail('batch_budget_deferred');
    if(Date.now()+30000>=Date.parse(deadlineAt))return fail('deadline_too_close');
    try{
      const official=await fetchOfficialRacers(date,venue,race);
      if(['official_http_403','official_http_429'].includes(official?.reason))recoveryDenied=true;
      const row=buildMorningRaceInputs(date,venue,race,official);
      if(row.ready!==true)return fail(official?.reason||row.reason||'inputs_unverified');
      const capturedAt=new Date().toISOString();
      if(!(Date.parse(capturedAt)<Date.parse(row.deadlineAt)))return fail('deadline_unverified_or_passed');
      if(Date.parse(row.deadlineAt)!==Date.parse(deadlineAt))return fail('deadline_conflict');
      const predictedOrder=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
      const averageMorning={...rankTrifectaCandidates(row.rankedScores),rankedScores:row.rankedScores,predictedOrder,method:row.method,capturedAt};
      const localMorning=row.localMorning?.ready?{...row.localMorning,capturedAt}:null;
      const savedRow={...row,averageMorning,localMorning,capturedAt,collectionPhase:'outside_morning_window',predictedOrder,evidenceVersion:2,raceCard:{racers:official.racers,statsByBoat:official.statsByBoat},courseStats:matchOfficialCourseStats(officialCourseData,date,official,null)};
      return {...savedRow,morningNew:buildMorningNewPrediction(savedRow,capturedAt)};
    }catch(error){console.warn('morning_recovery_fetch_failed',venue,race,String(error));return fail('recovery_exception');}
  });
  const valid=rows.filter(row=>validSavedMorningRecord(row,date));
  if(!valid.length)return {date,status:recoveryDenied?'access_denied':'no_verified_rows',added:0,selected:selected.length,failures};
  return {status:recoveryDenied?'partial_access_denied':'processed',...await saveMorningRecoveryBatch(env,date,valid),selected:selected.length,failures};
}
// Stop starting new morning requests on explicit upstream access limits.
function morningAccessCooldown(official,now=Date.now()){
 const reason=official?.reason;
 if(reason!=='official_http_403'&&reason!=='official_http_429')return null;
 const raw=official.retryAfter;
 const requested=typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw)*1000:typeof raw==='string'?Date.parse(raw)-now:0;
 const delay=Math.max(reason==='official_http_403'?1800000:900000,Number.isFinite(requested)?requested:0);
 return {reason,until:new Date(Math.min(now+delay,now+86400000)).toISOString()};
}
async function runScheduledMorning(env,scheduledTime) {
  const date=jstDateFromUtc(new Date(scheduledTime));
  if(!env?.MORNING_KV)throw Error('MORNING_KV binding is required');
  const key='morning:'+date;
  let state;
  // A failed read is not evidence of an empty archive. Abort rather than overwrite saved progress.
  try{state=JSON.parse(await env.MORNING_KV.get(key)||'null');}catch(error){console.error('morning_archive_read_failed',date,error?.name||'Error',String(error?.message||error));throw error;}
  // Preserve verified progress when the official schedule is temporarily unavailable.
  // Only use venues from an earlier schedule verified for this same date.
  // Compare meaningful archived state, ignoring only generated refresh timestamps.
  const stableMorningPayload=value=>JSON.stringify(value,(k,v)=>['updatedAt','boatOneRankedAt'].includes(k)?undefined:v);
  const previousMorningPayload=stableMorningPayload(state);
  if(state?.date===date&&Date.parse(state.morningCooldownUntil||'')>Date.now())return {date,status:'cooldown',until:state.morningCooldownUntil,reason:state.morningCooldownReason};
  const freshVenues=await officialScheduleVenueCandidates(date);
  const venues=freshVenues?.length?freshVenues:
    (state?.date===date&&Array.isArray(state.venues)&&state.venues.length?state.venues:null);
  if(!venues?.length){
    if(state&&Array.isArray(state.completedVenues)){
      state.scheduleLastCheck='unverified';
      state.updatedAt=new Date().toISOString();
      await persistMorningState(env,key,state);
    }else{
      await env.MORNING_KV.put(key,JSON.stringify({date,status:'schedule_unverified',
        updatedAt:new Date().toISOString(),venues:[],completedVenues:[],failedVenues:[],
        categories:{main:[],upset:[],chaos:[]}}),{expirationTtl:31536000});
    }
    return {date,status:'schedule_unverified'};
  }
  if(!state||state.date!==date||!Array.isArray(state.completedVenues))
    state={date,status:'running',venues,completedVenues:[],failedVenues:[],attempts:{},records:[],updatedAt:null};
  state.scheduleLastCheck=freshVenues?.length?'verified':'reused_previous_verified_schedule';
  if(!state.attempts||typeof state.attempts!=='object')state.attempts={};
  if(!Array.isArray(state.failedVenues))state.failedVenues=[];
  if(!Array.isArray(state.records))state.records=[];
  state.venues=venues;
  // Reject both sides of a conflicting timetable; do not guess which deadline is correct.
  const conflictingDeadlines=records=>{
    const bad=new Set();
    for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){
      const a=records[i],b=records[j];
      if(a?.date!==date||b?.date!==date||a.venue!==b.venue||a.race===b.race)continue;
      const x=Date.parse(a.deadlineAt),y=Date.parse(b.deadlineAt);
      if(Number.isFinite(x)&&Number.isFinite(y)&&(a.race-b.race)*(x-y)<=0){bad.add(a.venue+':'+a.race);bad.add(b.venue+':'+b.race);}
    }
    return bad;
  };
  // Preserve a diagnostic for every quarantined morning record, even if the earlier scan appeared valid.
  state.collectionFailures=state.collectionFailures||{};
  const initialConflicts=conflictingDeadlines(state.records);
  const verified=new Map();
  state.invalidMorningRecords=Array.isArray(state.invalidMorningRecords)?state.invalidMorningRecords:[];
  const invalidKeys=new Set(state.invalidMorningRecords.map(x=>x?.date+':'+x?.venue+':'+x?.race));
  for(const row of state.records){
    const id=row?.date+':'+row?.venue+':'+row?.race;
    if(validSavedMorningRecord(row,date)&&!initialConflicts.has(row.venue+':'+row.race)){if(!verified.has(id))verified.set(id,row);}
    else {
      if(!invalidKeys.has(id)){state.invalidMorningRecords.push(row);invalidKeys.add(id);}
      if(row?.date===date&&Number.isInteger(row.venue)&&Number.isInteger(row.race)){
        const k=row.venue+':'+row.race;
        state.collectionFailures[k]??={reason:initialConflicts.has(k)?'deadline_order_conflict':'invalid_morning_evidence',attempt:state.attempts[row.venue]||0,at:new Date().toISOString()};
      }
    }
  }
  state.records=[...verified.values()];
  state.completedVenues=venues.filter(v=>state.records.filter(x=>x.venue===v).length===12);
  // Prioritize verified upcoming deadlines without increasing upstream concurrency.
  const knownMorningDeadlines=new Map(),morningNow=Date.now();
  try{
    const before=JSON.parse(await env.MORNING_KV.get('before-archive:v1:'+date)||'null');
    if(before?.date===date){
      const conflicts=new Set();
      for(const row of [...Object.values(before.deadlines||{}),...Object.values(before.records||{}),...state.records]){
        if(row?.date!==date||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12)continue;
        const t=Date.parse(row.deadlineAt),id=row.venue+':'+row.race;
        if(!Number.isFinite(t))continue;
        if(knownMorningDeadlines.has(id)&&knownMorningDeadlines.get(id)!==t)conflicts.add(id);
        knownMorningDeadlines.set(id,t);
      }
      for(const id of conflicts)knownMorningDeadlines.delete(id);
    }
  }catch(error){console.warn('morning_priority_read_failed',date,String(error?.name||'Error'));}
  const savedMorningIds=new Set(state.records.map(x=>x.venue+':'+x.race));
  const venuePriority=v=>{
    let next=Infinity;
    for(let race=1;race<=12;race++){
      const id=v+':'+race,t=knownMorningDeadlines.get(id);
      if(!savedMorningIds.has(id)&&Number.isFinite(t)&&t>morningNow)next=Math.min(next,t);
    }
    return next;
  };
  const remaining=venues.filter(v=>!state.completedVenues.includes(v)&&(state.attempts[v]||0)<3).sort((a,b)=>{
    // First attempts remain ahead of retries to avoid starving unscanned venues.
    const attempts=(state.attempts[a]||0)-(state.attempts[b]||0);
    return attempts||(venuePriority(a)-venuePriority(b))||a-b;
  }).slice(0,2);
  if(!remaining.length){
    // A subsequent cron invocation must not leave a stale 'running' snapshot.
    const exhausted=venues.filter(v=>!state.completedVenues.includes(v)&&(state.attempts[v]||0)>=3);
    state.exhaustedVenues=exhausted;
    for(const v of exhausted)for(let race=1;race<=12;race++){
      if(!state.records.some(x=>x.venue===v&&x.race===race)){
        const k=v+':'+race;
        state.collectionFailures[k]??={reason:'retry_exhausted_without_detail',attempt:state.attempts[v]||0,at:new Date().toISOString()};
      }
    }
    state.status=state.completedVenues.length>=venues.length?'completed':'incomplete';
    state.updatedAt=new Date().toISOString();
    state.categories=buildVerifiedMorningCategories(state.records,date);
    state.categoryEvidenceVersion=2;
    state.boatOneRanking=rankMorningBoatOne(state.records,date);
    state.boatOneRankedAt=state.updatedAt;
    if(state.persistenceAudit?.version===1&&previousMorningPayload===stableMorningPayload(state)){
      // Keep retries for missing G mirrors, but do not rewrite an unchanged morning archive.
      try{await archiveIndependentResearchG(env,state.date,state.records);}catch(error){console.error('research_g_archive_failed',String(error));}
      return {date,status:state.status,records:state.records.length,completedVenues:state.completedVenues.length,exhaustedVenues:exhausted.length};
    }
    await persistMorningState(env,key,state);
    return {date,status:state.status,records:state.records.length,completedVenues:state.completedVenues.length,exhaustedVenues:exhausted.length};
  }
  let accessCooldown=null;
  for(const venue of remaining){
    if(accessCooldown)break;
    const previousAttempts=state.attempts[venue]||0;
    state.attempts[venue]=previousAttempts+1;
    try{
      // Retry only missing races; never mark a venue complete after a partial scan.
      const completedRaces=new Set(state.records.filter(x=>x.venue===venue&&validSavedMorningRecord(x,date)).map(x=>x.race));
      const missingRaces=Array.from({length:12},(_,i)=>i+1).filter(r=>!completedRaces.has(r)).sort((a,b)=>{
        const priority=r=>{const t=knownMorningDeadlines.get(venue+':'+r);return Number.isFinite(t)&&t>Date.now()?t:Infinity;};
        return (priority(a)-priority(b))||a-b;
      });
      const rows=await mapOfficialLimited(missingRaces,3,async race=>{
        if(accessCooldown)return {date,venue,race,deferred:true};
        try {
        const official=await fetchOfficialRacers(date,venue,race);
        const cooldown=morningAccessCooldown(official);
        if(cooldown&&(!accessCooldown||Date.parse(cooldown.until)>Date.parse(accessCooldown.until)))accessCooldown=cooldown;
        const row=buildMorningRaceInputs(date,venue,race,official);
        if(row.ready!==true)return {...row,date,venue,race,reason:official?.reason||row.reason};
        // Validate the official deadline before spending an optional external request.
        const deadline=Date.parse(row.deadlineAt||'');
        const now=Date.now();
        if(!Number.isFinite(deadline)||now>=deadline)return {...row,ready:false,reason:!Number.isFinite(deadline)?'deadline_unverified':'deadline_passed'};
        // Preserve time to finalize the verified base near the race or morning cutoff.
        const morningEnd=Math.floor(now/3600000)*3600000+3600000;
        const optionalBudget=Math.min(deadline,morningEnd)-now;
        const morningRecent=optionalBudget<=12000?{version:1,status:'skipped_time_budget',rows:[]}:await collectFrozenMorningRecent(date,venue,race,official,env);
        const capturedAt=new Date().toISOString();
        const predictedOrder=row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
        if(!Number.isFinite(deadline)||Date.parse(capturedAt)>=deadline||predictedOrder.length!==6||new Set(predictedOrder).size!==6||!predictedOrder.every(x=>Number.isInteger(x)&&x>=1&&x<=6))
          return {...row,ready:false,reason:!Number.isFinite(deadline)?'deadline_unverified':Date.parse(capturedAt)>=deadline?'deadline_passed':'invalid_predeadline_record'};
        const averageMorning={...rankTrifectaCandidates(row.rankedScores),rankedScores:row.rankedScores,predictedOrder,method:row.method,capturedAt};
        const localMorning=row.localMorning?.ready?{...row.localMorning,capturedAt}:null;
        const savedRow={...row,morningCaptureSchema:'axis6-morning-frozen-20261205-v1',morningRecent,averageMorning,localMorning,capturedAt,collectionPhase:new Date(Date.parse(capturedAt)+9*3600000).getUTCHours()===8?'morning_08': 'outside_morning_window',predictedOrder,evidenceVersion:2,raceCard:{racers:official.racers,statsByBoat:official.statsByBoat},courseStats:matchOfficialCourseStats(officialCourseData,date,official,null)};
        const morningG2=buildAxisG2Morning(savedRow,date),morningG2Trace=morningG2?buildAxisG2Trace(savedRow,date):null;
        return {...savedRow,morningNew:buildMorningNewPrediction(savedRow,capturedAt),morningG2,...(morningG2Trace?{morningG2Trace}:{})};
        } catch(e) { return {date,venue,race,ready:false,reason:'race_fetch_or_build_failed:'+String(e?.message||e).slice(0,160)}; }
      });
      const existing=new Set(state.records.map(x=>x.date+':'+x.venue+':'+x.race));
      const incoming=rows.filter(x=>validSavedMorningRecord(x,date));
      state.collectionFailures=state.collectionFailures||{};
      for(const row of rows){
        if(row.deferred)continue;
        const id=venue+':'+row.race;
        if(validSavedMorningRecord(row,date))delete state.collectionFailures[id];
        else state.collectionFailures[id]={reason:row.reason||'invalid_morning_evidence',attempt:state.attempts[venue],at:new Date().toISOString()};
      }
      const conflicts=conflictingDeadlines([...state.records,...incoming]);
      for(const row of incoming.filter(x=>conflicts.has(x.venue+':'+x.race))){
        state.collectionFailures[venue+':'+row.race]={reason:'deadline_order_conflict',attempt:state.attempts[venue],at:new Date().toISOString()};
        const id=row.date+':'+row.venue+':'+row.race;
        if(!invalidKeys.has(id)){state.invalidMorningRecords.push({...row,quarantineReason:'deadline_order_conflict'});invalidKeys.add(id);}
      }
      for(const row of incoming.filter(x=>!conflicts.has(x.venue+':'+x.race))){
        const id=row.date+':'+row.venue+':'+row.race;
        if(!existing.has(id)){state.records.push(row);existing.add(id);completedRaces.add(row.race);}
      }
      if(completedRaces.size===12){
        if(!state.completedVenues.includes(venue))state.completedVenues.push(venue);
        state.failedVenues=state.failedVenues.filter(v=>v!==venue);
      }else if(!state.failedVenues.includes(venue)){
        state.failedVenues.push(venue);
      }
    }catch(e){state.collectionFailures=state.collectionFailures||{};state.collectionFailures['venue:'+venue]={reason:String(e?.message||e).slice(0,300),attempt:state.attempts[venue],at:new Date().toISOString()};if(!state.failedVenues.includes(venue))state.failedVenues.push(venue);}
    if(accessCooldown){
      state.attempts[venue]=previousAttempts;
      state.morningCooldownUntil=accessCooldown.until;
      state.morningCooldownReason=accessCooldown.reason;
    }
    if(state.completedVenues.includes(venue))delete state.collectionFailures['venue:'+venue];
    console.log('morning_venue_progress',JSON.stringify({date,venue,attempt:state.attempts[venue],saved:state.records.filter(x=>x.venue===venue).length,missing:12-state.records.filter(x=>x.venue===venue).length,gaps:summarizeMorningCollectionGaps(state,date).missing.filter(x=>x.venue===venue),cooldown:accessCooldown?.reason??null}));
    state.updatedAt=new Date().toISOString();
    state.categories=buildVerifiedMorningCategories(state.records,date);
    state.categoryEvidenceVersion=2;
    state.boatOneRanking=rankMorningBoatOne(state.records,date);
    state.boatOneRankedAt=state.updatedAt;
    const exhausted=venues.filter(v=>!state.completedVenues.includes(v)&&(state.attempts[v]||0)>=3);
    state.status=state.completedVenues.length>=venues.length?'completed':exhausted.length+state.completedVenues.length>=venues.length?'incomplete':'partial';
    state.exhaustedVenues=exhausted;
    await persistMorningState(env,key,state);
  }
  const coverage={records:state.records.length,completedVenues:state.completedVenues.length,expectedVenues:venues.length};
  if(accessCooldown)return {date,status:'cooldown',...coverage,...accessCooldown};
  return {date,status:state.status,...coverage};
}
// Separate, bounded official result archive. Never overwrite a verified result with a failed fetch.
// Daily research audit: use only archived pre-deadline scores and verified official results.
function summarizeRacerHistory(date,morning,archive,before){
 const out={date,version:1,matched:0,missingIdentity:0,excluded:0,records:[]},seen=new Set();
 const six=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x?.boat)).size===6&&rows.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6);
 if(morning?.date!==date||archive?.date!==date)return out;
 for(const row of morning.records||[]){
  if(!validSavedMorningRecord(row,date))continue;
  const id=row.venue+':'+row.race,result=archive.records?.[id],order=result?.finishOrder;
  if(seen.has(id))continue;
  if(archive.exclusions?.[id]||result?.refundStatus!=='none'||result?.verified!==true||result.date!==date||result.venue!==row.venue||result.race!==row.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){out.excluded++;continue;}
  const validIds=a=>six(a)&&new Set(a.map(x=>String(x.racerId))).size===6&&a.every(x=>/^\d{4}$/.test(String(x.racerId)));
  const saved=row.raceCard?.racers,official=result.racerIdentities,rawStats=row.raceCard?.statsByBoat;
  if(validIds(saved)&&validIds(official)&&!saved.every(x=>official.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId)))){out.missingIdentity++;continue;}
  const racers=validIds(official)?official:validIds(saved)?saved:null;
  if(!racers){out.missingIdentity++;continue;}
  const stats=Array.isArray(rawStats)?rawStats.filter(s=>racers.some(x=>x.boat===s.boat&&String(x.racerId)===String(s.racerId))):[];
  const b=before?.date===date?before.records?.[id]:null,t=Date.parse(b?.capturedAt||''),deadline=Date.parse(row.deadlineAt);
  const validBefore=b?.date===date&&b.venue===row.venue&&b.race===row.race&&Number.isFinite(t)&&t<deadline&&deadline-t<=900000;
  const start=validBefore&&b.start?.verified===true&&six(b.start.rows)&&new Set(b.start.rows.map(x=>x.course)).size===6&&b.start.rows.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6)?b.start.rows:[];
  const exhibition=validBefore&&b.exhibition?.verified===true&&six(b.exhibition.rows)?b.exhibition.rows:[];
  seen.add(id);out.matched++;
  for(const x of racers){
   const s=stats.find(z=>z.boat===x.boat),st=start.find(z=>z.boat===x.boat),ex=exhibition.find(z=>z.boat===x.boat);
   out.records.push({key:date+':'+id+':'+String(x.racerId),date,venue:row.venue,race:row.race,racerId:String(x.racerId),boat:x.boat,score:row.rankedScores.find(z=>z.boat===x.boat).score,model:row.method||null,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,averageST:typeof s?.averageST==='number'&&Number.isFinite(s.averageST)&&s.averageST>=0&&s.averageST<=.5?s.averageST:null,exhibitionCourse:st?.course??null,actualCourse:result.raceTraits?.verified===true?result.raceTraits.rows?.find(z=>z.boat===x.boat)?.course??null:null,actualST:result.raceTraits?.verified===true?result.raceTraits.rows?.find(z=>z.boat===x.boat)?.st??null:null,kimarite:order[0]===x.boat?result.raceTraits?.kimarite??null:null,exhibitionTime:Number.isFinite(ex?.exhibitionTime)&&ex.exhibitionTime>=5&&ex.exhibitionTime<=9?ex.exhibitionTime:null,finish:order.indexOf(x.boat)+1});
  }
 }
 out.records.sort((a,b)=>a.venue-b.venue||a.race-b.race||a.boat-b.boat);
 return out;
}
function summarizeArchivedRanks(date,morning,archive){
 const summary={date,version:1,matched:0,missingResult:0,excluded:0,firstRankWins:0,rankByFinish:Array.from({length:6},()=>Array(6).fill(0)),excludedReasons:{},records:[]};
 const seen=new Set();
 const exclude=reason=>{summary.excluded++;summary.excludedReasons[reason]=(summary.excludedReasons[reason]||0)+1;};
 for(const row of (Array.isArray(morning?.records)?morning.records:[])){
  const id=row.venue+':'+row.race;
  if(row.date!==date||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||seen.has(id)){exclude('invalid_or_duplicate_race');continue;}seen.add(id);
  const capture=Date.parse(row.capturedAt||''),deadline=Date.parse(row.deadlineAt||'');
  if(!Number.isFinite(capture)||!Number.isFinite(deadline)||capture>=deadline){exclude('missing_or_late_timestamp');continue;}
  const scores=row.rankedScores;
  if(row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))){exclude('invalid_scores');continue;}
  const result=archive?.records?.[id],order=result?.finishOrder;
  if(result?.verified!==true||result.date!==date||result.venue!==row.venue||result.race!==row.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){summary.missingResult++;continue;}
  const ranked=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
  summary.matched++;if(ranked[0]===order[0])summary.firstRankWins++;
  ranked.forEach((boat,i)=>summary.rankByFinish[i][order.indexOf(boat)]++);
  summary.records.push({venue:row.venue,race:row.race,ranked,finishOrder:order,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,model:row.method||null});
 }
 summary.firstRankWinRate=summary.matched?summary.firstRankWins/summary.matched:null;
 return summary;
}
// Aggregate archived research observations, never reconstruct missing forecasts.
function summarizeRankAuditWindow(endDate,days,audits){
 const result={endDate,days,availableDays:0,missingDays:[],matched:0,missingResult:0,excluded:0,firstRankWins:0,rankByFinish:Array.from({length:6},()=>Array(6).fill(0)),byVenue:{},byModel:{}};
 const seen=new Set();
 for(const {date,audit} of audits){
  if(!audit||audit.date!==date||audit.version!==1||!Array.isArray(audit.records)){result.missingDays.push(date);continue;}
  result.availableDays++;
  result.missingResult+=Number.isInteger(audit.missingResult)&&audit.missingResult>=0?audit.missingResult:0;
  result.excluded+=Number.isInteger(audit.excluded)&&audit.excluded>=0?audit.excluded:0;
  for(const row of audit.records){
   const {venue,race,ranked,finishOrder}=row;
   const validOrder=x=>Array.isArray(x)&&x.length===6&&new Set(x).size===6&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
   const key=date+':'+venue+':'+race,capture=Date.parse(row.capturedAt||''),deadline=Date.parse(row.deadlineAt||'');
   if(seen.has(key)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12||!validOrder(ranked)||!validOrder(finishOrder)||!Number.isFinite(capture)||!Number.isFinite(deadline)||capture>=deadline){result.excluded++;continue;}
   seen.add(key);result.matched++;
   const hit=ranked[0]===finishOrder[0]?1:0;result.firstRankWins+=hit;
   ranked.forEach((boat,i)=>result.rankByFinish[i][finishOrder.indexOf(boat)]++);
   for(const [group,id] of [[result.byVenue,String(venue)],[result.byModel,'model:'+String(row.model||'unknown')]]){
    const item=group[id]||(group[id]={matched:0,firstRankWins:0});item.matched++;item.firstRankWins+=hit;
   }
  }
 }
 result.firstRankWinRate=result.matched?result.firstRankWins/result.matched:null;
 for(const group of [result.byVenue,result.byModel])for(const item of Object.values(group))item.firstRankWinRate=item.firstRankWins/item.matched;
 return result;
}
async function readRankAuditWindows(env,endDate){
 const end=Date.parse(endDate.slice(0,4)+'-'+endDate.slice(4,6)+'-'+endDate.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10).replace(/-/g,'')!==endDate)throw Error('Invalid calendar date');
 const audits=[];
 for(let offset=0;offset<30;offset++){
  const date=new Date(end-offset*86400000).toISOString().slice(0,10).replace(/-/g,'');
  const raw=await env.MORNING_KV.get('rank-audit:v1:'+date);
  let audit=null;try{audit=JSON.parse(raw||'null');}catch{}
  audits.push({date,audit});
 }
 return {endDate,windows:[7,14,30].map(days=>summarizeRankAuditWindow(endDate,days,audits.slice(0,days))),note:'Descriptive archived rank statistics only; missing days excluded, no automatic model changes.'};
}
// Descriptive pre-race measurements paired with verified results, not a forecast.
function summarizeBoatOneOuter(records){
 const make=()=>({sample:0,courses:Array.from({length:5},(_,i)=>({course:i+2,second:0,third:0}))});
 const overall=make(),byVenue={};let excluded=0;
 for(const r of records){const s=r.start,o=r.finishOrder;const valid=x=>Array.isArray(x)&&x.length===6&&new Set(x).size===6&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 if(!Array.isArray(s)||!valid(s.map(x=>x.boat))||!valid(s.map(x=>x.course))||!valid(o)){excluded++;continue;}
 if(o[0]!==1||s.find(x=>x.boat===1).course!==1)continue;
 const second=s.find(x=>x.boat===o[1]).course,third=s.find(x=>x.boat===o[2]).course;
 for(const g of [overall,byVenue[r.venue]||(byVenue[r.venue]=make())]){g.sample++;g.courses[second-2].second++;g.courses[third-2].third++;}
 }
 for(const g of [overall,...Object.values(byVenue)])for(const x of g.courses){x.secondRate=g.sample?x.second/g.sample:null;x.thirdRate=g.sample?x.third/g.sample:null;x.placeRate=g.sample?(x.second+x.third)/g.sample:null;}
 return {overall,byVenue,excluded,courseSource:'verified_predeadline_exhibition_not_actual_race_entry'};
}
function summarizeBonusWeatherResearch(date,morning,before,results,now=Date.now()){
 const make=()=>({matched:0,boatOneWins:0,insideBoatWins:0,outerBoatWins:0,kadoVerified:0,kadoTopThree:0,kadoFollowerTopThree:0,kadoAttackFollower:0});
 const tally=()=>({matched:0,mainHits:0,upsetHits:0,eitherHits:0,firstRankHits:0});
 const report={date,bonus:{without:tally(),with18:tally(),bothHit:0,withoutOnly:0,with18Only:0,bothMiss:0,missingResult:0,excluded:0,unrankable:0},weather:{overall:make(),byWindSpeed:{},byWaveHeight:{},byDirection:{},byVenue:{},missingWeather:0,missingResult:0,excluded:0}};
 const validFinish=(f,row)=>f?.verified===true&&f.date===date&&f.venue===row.venue&&f.race===row.race&&Array.isArray(f.finishOrder)&&f.finishOrder.length===6&&new Set(f.finishOrder).size===6&&f.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 const seen=new Set();
 const formation={verified:true,assumedCourse:true,rows:[1,2,3,4,5,6].map(boat=>({boat,course:boat,startStyle:null,startStyleVerified:false}))};
 for(const row of morning?.records||[]){
  if(!validSavedMorningRecord(row,date)){report.bonus.excluded++;continue;}
  const key=row.venue+':'+row.race;
  if(seen.has(key)){report.bonus.excluded++;continue;}seen.add(key);
  const f=results?.records?.[key];
  if(now<Date.parse(row.deadlineAt)||!validFinish(f,row)){report.bonus.missingResult++;continue;}
  const scores=validMorningNewPrediction(row)?row.morningNew.rankedScores:row.rankedScores;
  const a=rankServerYellowTrifectaCandidates(scores,0,formation),b=rankServerYellowTrifectaCandidates(scores,18,formation);
  if(!a.ready||!b.ready){report.bonus.unrankable++;continue;}
  const actual=f.finishOrder.slice(0,3).join('-');
  const count=(p,t)=>{const main=p.main.some(x=>x.join('-')===actual),upset=p.upset.some(x=>x.join('-')===actual);t.matched++;t.mainHits+=Number(main);t.upsetHits+=Number(upset);t.eitherHits+=Number(main||upset);t.firstRankHits+=Number(p.firstPlaceOrder[0]===f.finishOrder[0]);return main||upset;};
  const x=count(a,report.bonus.without),y=count(b,report.bonus.with18);
  report.bonus[x?(y?'bothHit':'withoutOnly'):(y?'with18Only':'bothMiss')]++;
 }
 const group=(map,key)=>map[key]||(map[key]=make());
 const speedBand=n=>n<3?'0-2':n<5?'3-4':n<7?'5-6':'7+';
 const waveBand=n=>n<3?'0-2':n<6?'3-5':n<10?'6-9':'10+';
 for(const [id,row] of Object.entries(before?.records||{})){
  const c=Date.parse(row?.capturedAt),d=Date.parse(row?.deadlineAt);
  if(row?.date!==date||id!==row.venue+':'+row.race||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||d-c>900000){report.weather.excluded++;continue;}
  const f=results?.records?.[id];
  if(now<d||!validFinish(f,row)){report.weather.missingResult++;continue;}
  const w=row.weather;
  if(w?.verified!==true||!Number.isFinite(w.windSpeed)||w.windSpeed<0||!Number.isFinite(w.waveHeight)||w.waveHeight<0){report.weather.missingWeather++;continue;}
  const direction=w.windDirectionVerified===true&&typeof w.windDirection==='string'&&w.windDirection.trim()?w.windDirection.trim().slice(0,80):'unknown';
  const v=report.weather.byVenue[row.venue]||(report.weather.byVenue[row.venue]={overall:make(),byWindSpeed:{},byWaveHeight:{},byDirection:{}});
  const sr=row.start?.rows;
  let kado=null,follower=null;
  if(row.start?.verified===true&&Array.isArray(sr)&&sr.length===6&&new Set(sr.map(x=>x.boat)).size===6&&new Set(sr.map(x=>x.course)).size===6&&sr.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6&&x.startStyleVerified===true&&['S','D'].includes(x.startStyle))){
   const ordered=sr.slice().sort((a,b)=>a.course-b.course),n=ordered.findIndex(x=>x.startStyle==='D');
   if(n>0&&ordered.slice(n).every(x=>x.startStyle==='D')){kado=ordered[n].boat;follower=ordered[n+1]?.boat??null;}
  }
  const o=f.finishOrder,top=o.slice(0,3);
  for(const g of [report.weather.overall,group(report.weather.byWindSpeed,speedBand(w.windSpeed)),group(report.weather.byWaveHeight,waveBand(w.waveHeight)),group(report.weather.byDirection,direction),v.overall,group(v.byWindSpeed,speedBand(w.windSpeed)),group(v.byWaveHeight,waveBand(w.waveHeight)),group(v.byDirection,direction)]){
   g.matched++;g.boatOneWins+=Number(o[0]===1);g.insideBoatWins+=Number(o[0]<=3);g.outerBoatWins+=Number(o[0]>=4);
   if(kado!==null){g.kadoVerified++;g.kadoTopThree+=Number(top.includes(kado));g.kadoFollowerTopThree+=Number(follower!==null&&top.includes(follower));g.kadoAttackFollower+=Number(o.indexOf(kado)<2&&follower!==null&&top.includes(follower)&&o.indexOf(follower)>o.indexOf(kado));}
  }
 }
 const pct=(n,d)=>d?Math.round(n*10000/d)/100:null;
 for(const t of [report.bonus.without,report.bonus.with18])for(const k of ['mainHits','upsetHits','eitherHits','firstRankHits'])t[k+'Rate']=pct(t[k],t.matched);
 const rates=g=>{g.boatOneWinRate=pct(g.boatOneWins,g.matched);g.outerBoatWinRate=pct(g.outerBoatWins,g.matched);g.kadoTopThreeRate=pct(g.kadoTopThree,g.kadoVerified);g.kadoAttackFollowerRate=pct(g.kadoAttackFollower,g.kadoVerified);};
 for(const v of [report.weather,...Object.values(report.weather.byVenue)]){rates(v.overall);for(const g of [...Object.values(v.byWindSpeed),...Object.values(v.byWaveHeight),...Object.values(v.byDirection)])rates(g);}
 return {...report,note:'Read-only retrospective simulation, identical archived scores and current 10+4 ranker, not actual saved tickets. Weather is predeadline observation; boat numbers are not actual race courses. Kado uses fully verified exhibition S/D only. Six-boat results do not independently establish refund, accident or F exclusions.'};
}
function summarizeBeforeArchive(date,before,archive){
 const summary={date,version:1,matched:0,missingResult:0,excluded:0,records:[],model:'observation-only-v1'};
 const validBoats=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x?.boat)).size===6&&rows.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6);
 for(const [id,row] of Object.entries(before?.records||{})){
  const capture=Date.parse(row?.capturedAt||''),deadline=Date.parse(row?.deadlineAt||'');
  if(row?.date!==date||id!==row.venue+':'+row.race||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||!Number.isFinite(capture)||!Number.isFinite(deadline)||capture>=deadline||deadline-capture>900000||row.exhibition?.verified!==true||row.start?.verified!==true||!validBoats(row.exhibition.rows)||!validBoats(row.start.rows)){summary.excluded++;continue;}
  const result=archive?.records?.[id],order=result?.finishOrder;
  if(result?.verified!==true||result.date!==date||result.venue!==row.venue||result.race!==row.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){summary.missingResult++;continue;}
  summary.records.push({date,venue:row.venue,race:row.race,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,finishOrder:order,exhibition:row.exhibition.rows,start:row.start.rows,weather:row.weather||null});
  summary.matched++;
 }
 return summary;
}
function summarizeResultScan(targets,due,pending,rows,today){const failures={};for(const row of rows){if(!row.record){const key=row.reason||'unknown';failures[key]=(failures[key]||0)+1;}}return {targets:targets.length,due:today?due.size:targets.length,attempted:pending.length,saved:rows.filter(row=>row.record).length,failures};}
async function runScheduledResultArchive(env,scheduledTime,today=false,shared=null,daysAgo=today?0:1){
 if(!env?.MORNING_KV)throw Error('MORNING_KV binding is required');
 const date=jstDateFromUtc(new Date(scheduledTime-daysAgo*86400000));
 const key='result-archive:v1:'+date;
 const morning=shared?.date===date?shared.morning:JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
 let state=JSON.parse(await env.MORNING_KV.get(key)||'null');
 const before=shared?.date===date?shared.before:JSON.parse(await env.MORNING_KV.get('before-archive:v1:'+date)||'null');
 const known=[...(morning?.date===date&&Array.isArray(morning.venues)?morning.venues:[]),...(before?.date===date&&Array.isArray(before.venues)?before.venues:[]),...(state?.date===date&&Array.isArray(state.venues)?state.venues:[])];
 const candidates=known.length?known:await officialScheduleVenueCandidates(date);
 const venues=[...new Set((candidates||[]).filter(v=>Number.isInteger(v)&&v>=1&&v<=24))];
 if(!venues.length)return {date,status:'no_venues',attempted:0,enrichmentAttempted:0};
 const previousState=state?.date===date?state:null;
 const previousMetadata=previousState?JSON.stringify([previousState.venues,previousState.targetCount,previousState.verifiedCount,previousState.status]):null;
 if(!state||state.date!==date)state={date,version:1,records:{},attempts:{},updatedAt:null};
 const targets=venues.flatMap(venue=>Array.from({length:12},(_,i)=>({venue,race:i+1})));
 state.exclusions??={};
 const retryAllowed=id=>!state.records[id]&&!state.exclusions[id]&&((state.attempts[id]||0)<(today?3:6)||(today&&(state.attempts[id]||0)===3&&state.failures?.[id]==='result_rows_incomplete_or_nonstandard'));
 const due=new Set();
 let settledVenuesSkipped=0;
 if(today){
  for(const venue of venues){
   // No timetable read is needed when every race is already saved or has exhausted today's retry budget.
   if(Array.from({length:12},(_,i)=>venue+':'+(i+1)).every(id=>!retryAllowed(id))){settledVenuesSkipped++;continue;}
   let table=null;try{table=JSON.parse(await env.MORNING_KV.get('display-timetable:v1:'+date+':'+venue)||'null');}catch{}
   if(table?.date!==date||table.venue!==venue||!Array.isArray(table.times)||table.times.length!==12||!table.times.every((t,i)=>Number.isFinite(Date.parse(t))&&jstDateFromUtc(new Date(t))===date&&(i===0||Date.parse(t)>Date.parse(table.times[i-1])))){
    for(const row of (Array.isArray(morning?.records)?morning.records:[])){if(row.venue===venue&&validSavedMorningRecord(row,date)&&Date.parse(row.deadlineAt)+15*60000<=scheduledTime)due.add(venue+':'+row.race);}
    continue;
   }
   table.times.forEach((t,i)=>{if(Date.parse(t)+15*60000<=scheduledTime)due.add(venue+':'+(i+1));});
  }
 }
 const pendingCandidates=targets.filter(({venue,race})=>{const id=venue+':'+race;return retryAllowed(id)&&(!today||due.has(id));}).sort((a,b)=>(state.attempts[a.venue+':'+a.race]||0)-(state.attempts[b.venue+':'+b.race]||0));
 // Bounded settlement enrichment for already archived results. Never replace verified finish evidence.
 const settlementMissing=r=>r&&(!Array.isArray(r.payouts)||!r.payouts.length||!['yes','none'].includes(r.refundStatus));
 state.settlementAttempts??={};
 state.settlementAttemptsV2??={};
 state.settlementAttemptsV3??={};
 state.racerEvidenceAttemptsV2??={};
 const racerEvidenceMissing=r=>r?.verified===true&&(!Array.isArray(r.racerIdentities)||r.racerIdentities.length!==6||r.raceTraits?.verified!==true||!r.raceTraits?.kimarite);
 const enrichmentPriority=id=>Math.min(settlementMissing(state.exclusions[id]||state.records[id])?(state.settlementAttemptsV3[id]||0):Infinity,racerEvidenceMissing(state.records[id])?(state.racerEvidenceAttemptsV2[id]||0):Infinity);
 const enrichment=targets.filter(({venue,race})=>{
  const id=venue+':'+race;
  return (settlementMissing(state.exclusions[id]||state.records[id])&&(state.settlementAttemptsV3[id]||0)<3)||(racerEvidenceMissing(state.records[id])&&(state.racerEvidenceAttemptsV2[id]||0)<3);
 }).sort((a,b)=>enrichmentPriority(a.venue+':'+a.race)-enrichmentPriority(b.venue+':'+b.race)).slice(0,today?Math.min(4,Math.max(1,12-pendingCandidates.length)):Math.max(4,12-pendingCandidates.length));
 // Reserve one settlement slot even during a busy current-day backlog; keep the total request budget at 12.
 // Historical scans reserve up to four settlement slots; unused slots return to result collection.
 const pending=pendingCandidates.slice(0,12-enrichment.length);
 const enrichedIds=new Set(enrichment.map(x=>x.venue+':'+x.race));
 const rows=await mapOfficialLimited([...pending,...enrichment],2,async ({venue,race})=>{
  const id=venue+':'+race,source='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+race+'&jcd='+String(venue).padStart(2,'0')+'&hd='+date;
  try{const response=await fetch(source,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(18000)});
   if(!response.ok)return {id,reason:'http_'+response.status};
   const html=await response.text();if(html.length>1000000)return {id,reason:'response_too_large'};
   const result=parseOfficialFinishOrder(html),settlement=axisOfficialSettlement(html);
   const settlementShape=axisSettlementShape(html);
   if(result.reason==='official_nonfinish_excluded'&&result.excludedBoats?.length||settlement.refundStatus==='yes')return {id,reason:'official_excluded',exclusion:{date,venue,race,boats:result.excludedBoats||[],finishOrder:result.verified?result.finishOrder:null,displayPodium:result.displayPodium||null,...settlement,settlementShape,source,capturedAt:new Date().toISOString()}};
   if(result.verified!==true)return {id,reason:result.reason||'unverified'};
   return {id,record:{date,venue,race,finishOrder:result.finishOrder,verified:true,racerIdentities:parseOfficialResultIdentities(html,result.finishOrder),raceTraits:parseOfficialRaceTraits(html,result.finishOrder[0]),...settlement,settlementShape,source,capturedAt:new Date().toISOString()}};
  }catch(error){return {id,reason:['TimeoutError','AbortError'].includes(error?.name)?'official_timeout':'fetch_failed'};}
 });
 if(!state.failures)state.failures={};
 for(const row of rows){
  if(enrichedIds.has(row.id)){
   if(racerEvidenceMissing(state.records[row.id]))state.racerEvidenceAttemptsV2[row.id]=(state.racerEvidenceAttemptsV2[row.id]||0)+1;
   state.settlementAttempts[row.id]=(state.settlementAttempts[row.id]||0)+1;
   state.settlementAttemptsV2[row.id]=(state.settlementAttemptsV2[row.id]||0)+1;
   state.settlementAttemptsV3[row.id]=(state.settlementAttemptsV3[row.id]||0)+1;
   const oldExclusion=state.exclusions[row.id],old=oldExclusion||state.records[row.id],fresh=row.exclusion||row.record;
   if(!old||!fresh||old.date!==fresh.date||old.venue!==fresh.venue||old.race!==fresh.race)continue;
   if(old.finishOrder&&fresh.finishOrder&&old.finishOrder.join(',')!==fresh.finishOrder.join(','))continue;
   if(!oldExclusion&&!fresh.finishOrder&&!row.exclusion)continue;
   if(fresh.settlementShape)old.settlementShape=fresh.settlementShape;
   if(Array.isArray(fresh.racerIdentities)&&fresh.racerIdentities.length===6&&!old.racerIdentities)old.racerIdentities=fresh.racerIdentities;
   if(fresh.raceTraits?.verified===true&&old.raceTraits?.verified!==true)old.raceTraits=fresh.raceTraits;
   else if(fresh.raceTraits?.kimarite&&!old.raceTraits?.kimarite)old.raceTraits={...(old.raceTraits||{verified:false,rows:[]}),kimarite:fresh.raceTraits.kimarite};
   if(oldExclusion&&!old.displayPodium&&Array.isArray(fresh.displayPodium))old.displayPodium=fresh.displayPodium;
    const payout=fresh.payouts?.length===1?fresh.payouts:null;
   if(payout&&(!old.payouts?.length)&&(!old.finishOrder||old.finishOrder.slice(0,3).join('-')===payout[0].combination))old.payouts=payout;
   if(fresh.refundStatus==='yes'||(!['yes','none'].includes(old.refundStatus)&&fresh.refundStatus==='none'))old.refundStatus=fresh.refundStatus;
   if(!oldExclusion&&row.exclusion){
    state.exclusions[row.id]={...old,boats:fresh.boats||[],settlementCapturedAt:fresh.capturedAt};
    delete state.records[row.id];
   }else old.settlementCapturedAt=fresh.capturedAt;
   continue;
  }
  state.attempts[row.id]=(state.attempts[row.id]||0)+1;
  if(row.record){state.records[row.id]=row.record;delete state.failures[row.id];}
  else if(row.exclusion){state.exclusions[row.id]=row.exclusion;delete state.failures[row.id];}
  else state.failures[row.id]=row.reason;
 }
 state.venues=venues;state.targetCount=targets.length;state.updatedAt=new Date().toISOString();
 state.verifiedCount=Object.keys(state.records).length;
 state.lastScan={...summarizeResultScan(targets,due,pending,rows,today),settledVenuesSkipped,dueScope:today?'venues_with_remaining_attempts':'all_targets',settlementShapes:rows.filter(r=>r.record||r.exclusion).slice(0,4).map(r=>({id:r.id,...(r.record||r.exclusion).settlementShape})),racerTraitsKnown:Object.values(state.records).filter(r=>r.raceTraits?.verified===true).length,kimariteKnown:Object.values(state.records).filter(r=>r.raceTraits?.kimarite).length,enrichmentAttempted:enrichment.length,enrichmentResponses:rows.filter(r=>enrichedIds.has(r.id)&&(r.record||r.exclusion)).length,payoutKnown:Object.values({...state.records,...state.exclusions}).filter(r=>r.payouts?.length===1).length,refundKnown:Object.values({...state.records,...state.exclusions}).filter(r=>['yes','none'].includes(r.refundStatus)).length};
 console.log('RESULT_ARCHIVE_SCAN '+JSON.stringify({date,...state.lastScan}));
 state.status=state.verifiedCount===targets.length?'completed':targets.every(({venue,race})=>state.records[venue+':'+race]||state.exclusions[venue+':'+race]||(state.attempts[venue+':'+race]||0)>=6)?'incomplete':'partial';
 const nextMetadata=JSON.stringify([state.venues,state.targetCount,state.verifiedCount,state.status]);
 if(rows.length||previousMetadata!==nextMetadata)await env.MORNING_KV.put(key,JSON.stringify(state),{expirationTtl:31536000});
 // Write derived audits only if their serialized contents changed; a failed read must not be treated as empty.
 const auditPayloads=[['rank-audit:v1:'+date,JSON.stringify({...summarizeArchivedRanks(date,morning,state),racerHistory:summarizeRacerHistory(date,morning,state,before)})],['before-audit:v1:'+date,JSON.stringify(summarizeBeforeArchive(date,before,state))]];
 for(const [auditKey,payload] of auditPayloads){
  const previous=await env.MORNING_KV.get(auditKey);
  if(previous!==payload)await env.MORNING_KV.put(auditKey,payload,{expirationTtl:31536000});
 }
 return {date,status:state.status,...state.lastScan};
}
// Preserve verified individual exhibition readings across predeadline scans.
function mergeArchivedPartialBeforeinfo(previous,observation){
 const end=Date.parse(observation?.deadlineAt),captured=Date.parse(observation?.capturedAt);
 const result={...previous};
 if(!Number.isFinite(end)||!Number.isFinite(captured)||captured>=end||end-captured>900000)return result;
 for(const k of ['exhibition','start','weather']){
  const old=result[k],oldTime=Date.parse(old?.capturedAt);
  const same=Date.parse(old?.deadlineAt)===end&&Number.isFinite(oldTime)&&oldTime<end&&end-oldTime<=900000;
  const incoming=observation[k];
  if(k==='exhibition'){
   if(incoming?.verified!==true&&incoming?.partialVerified!==true)continue;
   if(same&&oldTime>captured)continue;
   const merged=mergeBeforeinfoExhibition(same?old.data:null,incoming);
   if(!merged.partialVerified)continue;
   if(same&&JSON.stringify(old.data)===JSON.stringify(merged))continue;
   result[k]={capturedAt:observation.capturedAt,deadlineAt:observation.deadlineAt,source:observation.source,data:merged};
  }else if(incoming?.verified===true&&!same){
   result[k]={capturedAt:observation.capturedAt,deadlineAt:observation.deadlineAt,source:observation.source,data:incoming};
  }
 }
 return result;
}
// Ignore timestamps alone; scheduler-health remains the latest execution heartbeat.
function beforeArchiveFingerprint(state){
 const {updatedAt,lastScan,...data}=state;
 if(lastScan){const {at,...scan}=lastScan;data.lastScan=scan;}
 return JSON.stringify(data);
}
async function persistBeforeArchiveIfChanged(kv,key,state,previousFingerprint){
 if(beforeArchiveFingerprint(state)===previousFingerprint)return false;
 state.updatedAt=new Date().toISOString();
 await kv.put(key,JSON.stringify(state),{expirationTtl:31536000});
 return true;
}
// Report actual automatic yellow save outcome, not merely an HTTP success.
function classifyAutomaticYellowSave(ok,data,date,venue,race){
 if(!ok||!data||data.date!==date||data.venue!==venue||data.race!==race)return 'failed';
 const statuses=data.yellowSaveStatuses;
 if(!Array.isArray(statuses)||statuses.length!==2||statuses.includes('save_failed'))return 'failed';
 if(!statuses.every(x=>x==='saved'||x==='not_saved'))return 'failed';
 if(!statuses.every(x=>x==='saved'))return 'incomplete';
 const snapshots=data.yellowSnapshots;
 if(!Array.isArray(snapshots)||snapshots.length!==2||!snapshots.every((p,i)=>p?.date===date&&p.venue===venue&&p.race===race&&p.mode===i&&Number.isFinite(Date.parse(p.savedAt))&&Date.parse(p.savedAt)>=Date.parse(p.morningCapturedAt)&&Date.parse(p.savedAt)<Date.parse(p.deadlineAt)&&p.picks?.main?.length===10&&p.picks?.upset?.length===4))return 'failed';
 return snapshots.every(p=>p.beforeComplete===true&&p.recent===true&&p.recentCount===6)?'complete':'saved_partial';
}
// Seed missing timetable identities from a verified race card, not prediction evidence.
function discoverVenueDeadlines(html,date,venue,known,now=Date.now()){
 if(!Number.isInteger(venue)||venue<1||venue>24||extractOfficialBoatRows(html).verified!==true)return [];
 const times=Array.from({length:12},(_,i)=>extractOfficialRaceDeadline(html,date,i+1));
 const verifiedTimes=times.filter(t=>t!==null).map(t=>Date.parse(t));
 if(verifiedTimes.length<2||verifiedTimes.some((t,i)=>!Number.isFinite(t)||(i>0&&t<=verifiedTimes[i-1])))return [];
 // Seed only verified individual slots; missing times remain eligible for discovery.
 return times.map((deadlineAt,i)=>({date,venue,race:i+1,deadlineAt})).filter(row=>row.deadlineAt!==null&&!known.has(venue+':'+row.race)&&Date.parse(row.deadlineAt)>now+1000);
}
// Research-only time-stamped pre-deadline observations; never replace morning records.
async function runScheduledBeforeArchive(env,scheduledTime,shared=null){
 if(!env?.MORNING_KV)throw Error('MORNING_KV binding is required');
 const date=jstDateFromUtc(new Date(scheduledTime)),now=Date.now();
 const morning=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
 
 const key='before-archive:v1:'+date;
 const state=JSON.parse(await env.MORNING_KV.get(key)||'null')||{date,version:1,records:{},attempts:{}};
 const previousFingerprint=beforeArchiveFingerprint(state);
 const candidates=new Map();
 const validIdentity=row=>row?.date===date&&Number.isInteger(row.venue)&&row.venue>=1&&row.venue<=24&&Number.isInteger(row.race)&&row.race>=1&&row.race<=12&&Number.isFinite(Date.parse(row.deadlineAt||''));
 const morningByRace=new Map();
 for(const row of (morning?.date===date&&Array.isArray(morning.records)?morning.records:[])){
  if(validIdentity(row)&&row.ready===true){const id=row.venue+':'+row.race;candidates.set(id,row);if(validSavedMorningRecord(row,date))morningByRace.set(id,row);}
 }
 state.deadlines=state.deadlines||{};
 state.discoveryAttempts=state.discoveryAttempts||{};
 state.discoveryFailures=state.discoveryFailures||{};
 state.partialRecords=state.partialRecords||{};
 state.failures=state.failures||{};
 state.attemptHistory=state.attemptHistory||{};
 if(Date.parse(state.cooldownUntil||'')>now){return {date,status:'cooldown',cooldownUntil:state.cooldownUntil,cooldownReason:state.cooldownReason};}
 const venues=Array.isArray(morning?.venues)&&morning.date===date&&morning.venues.length?morning.venues:(state.venues?.length?state.venues:await officialScheduleVenueCandidates(date)||[]);
 state.venues=venues;
 for(const row of Object.values(state.deadlines))if(validIdentity(row))candidates.set(row.venue+':'+row.race,row);
 for(const row of Object.values(state.records))if(validIdentity(row)&&!candidates.has(row.venue+':'+row.race))candidates.set(row.venue+':'+row.race,row);
 const missing=venues.filter(v=>Number.isInteger(v)&&v>=1&&v<=24).flatMap(venue=>Array.from({length:12},(_,i)=>({venue,race:i+1}))).filter(({venue,race})=>!candidates.has(venue+':'+race)&&(state.discoveryAttempts[venue+':'+race]||0)<8).sort((a,b)=>(state.discoveryAttempts[a.venue+':'+a.race]||0)-(state.discoveryAttempts[b.venue+':'+b.race]||0)||a.race-b.race).slice(0,6);
 let accessDenied=false;
 const noteDenied=res=>{if(res.status!==403&&res.status!==429)return;accessDenied=true;const raw=res.headers?.get?.('Retry-After');const seconds=raw&&/^\d+$/.test(raw)?Number(raw)*1000:Date.parse(raw||'')-Date.now();const delay=Math.max(res.status===403?1800000:900000,Number.isFinite(seconds)?seconds:0);const until=Date.now()+delay;if(!Number.isFinite(Date.parse(state.cooldownUntil||''))||until>Date.parse(state.cooldownUntil)){state.cooldownUntil=new Date(until).toISOString();state.cooldownReason='http_'+res.status;}};
 const discovered=await mapOfficialLimited(missing,1,async ({venue,race})=>{
  const id=venue+':'+race;
  if(accessDenied||candidates.has(id))return {id,deferred:true};
  try{
   const url='https://www.boatrace.jp/owpc/pc/race/racelist?rno='+race+'&jcd='+String(venue).padStart(2,'0')+'&hd='+date;
   const res=await fetch(url,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(15000)});
   if(!res.ok){noteDenied(res);return {id,reason:'http_'+res.status};}
   const html=await res.text();
   if(html.length>1000000)return {id,reason:'response_too_large'};
   const deadlineAt=extractOfficialRaceDeadline(html,date,race);
   if(!deadlineAt)return {id,reason:'deadline_unverified'};
   if(extractOfficialBoatRows(html).verified!==true)return {id,reason:'six_boat_rows_unverified'};
   const row={date,venue,race,deadlineAt};
   const seeded=discoverVenueDeadlines(html,date,venue,candidates);
   for(const item of seeded){const k=venue+':'+item.race;state.deadlines[k]=item;candidates.set(k,item);delete state.discoveryFailures[k];}
   return {id,row,confirmedThisScan:true,seeded:seeded.length};
  }catch(e){return {id,reason:'fetch_or_parse_'+String(e?.name||'error')};}
 });
 for(const item of discovered){if(item.deferred)continue;state.discoveryAttempts[item.id]=(state.discoveryAttempts[item.id]||0)+1;if(item.row){state.deadlines[item.id]=item.row;candidates.set(item.id,item.row);delete state.discoveryFailures[item.id];}else state.discoveryFailures[item.id]={reason:item.reason||'unknown',at:new Date().toISOString()};}
 const eligible=[...candidates.values()].filter(row=>{
  const id=row.venue+':'+row.race,deadline=Date.parse(row.deadlineAt||'');
  return row.date===date&&Number.isInteger(row.venue)&&row.venue>=1&&row.venue<=24&&Number.isInteger(row.race)&&row.race>=1&&row.race<=12&&Number.isFinite(deadline)&&deadline-Date.now()<=900000&&deadline-Date.now()>=15000&&!state.records[id]&&(state.attempts[id]||0)<6;
 }).sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt));
 const pending=eligible.slice(0,18);
 const confirmedThisScan=new Set(discovered.filter(x=>x.confirmedThisScan).map(x=>x.id));
 state.lastScan={at:new Date().toISOString(),targetCount:venues.length*12,knownDeadlineCount:candidates.size,discoveryBatch:missing.length,discoveryFetched:discovered.filter(x=>!x.deferred).length,discoverySeeded:discovered.reduce((n,x)=>n+(x.seeded||0),0),eligibleCount:eligible.length,selectedCount:pending.length,expiredUnverified:[...candidates.values()].filter(row=>Date.parse(row.deadlineAt)<=now&&!state.records[row.venue+':'+row.race]).length,futureCount:[...candidates.values()].filter(row=>Date.parse(row.deadlineAt)>now+900000).length};
 const rows=await mapOfficialLimited(pending,1,async row=>{
  const id=row.venue+':'+row.race;let deadline=Date.parse(row.deadlineAt),stage='deadline_recheck';
  if(accessDenied)return {id,deferred:true};
  const source='https://www.boatrace.jp/owpc/pc/race/beforeinfo?rno='+row.race+'&jcd='+String(row.venue).padStart(2,'0')+'&hd='+date;
  try{
   if(!confirmedThisScan.has(id)){
   const check=await fetch('https://www.boatrace.jp/owpc/pc/race/racelist?rno='+row.race+'&jcd='+String(row.venue).padStart(2,'0')+'&hd='+date,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(15000)});
   if(!check.ok){noteDenied(check);return {id,reason:'deadline_recheck_http_'+check.status};}
   const page=await check.text();
   const confirmed=page.length<=1000000&&extractOfficialBoatRows(page).verified===true?extractOfficialRaceDeadline(page,date,row.race):null;
   if(!confirmed)return {id,reason:'deadline_recheck_unverified'};
   deadline=Date.parse(confirmed);
   state.deadlines[id]={date,venue:row.venue,race:row.race,deadlineAt:confirmed};
   }
   if(deadline-Date.now()>900000)return {id,deferred:true};
   stage='beforeinfo';
   if(accessDenied)return {id,deferred:true};
   const budget=Math.min(15000,deadline-Date.now()-1000);if(budget<1000)return {id,reason:'deadline_near'};
   const res=await fetch(source,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(budget)});
   if(!res.ok){noteDenied(res);return {id,reason:'http_'+res.status};}const html=await res.text();if(html.length>1000000)return {id,reason:'response_too_large'};
   const capturedAt=new Date().toISOString();if(Date.parse(capturedAt)>=deadline)return {id,reason:'deadline_passed'};
   if(deadline-Date.parse(capturedAt)>900000)return {id,deferred:true};
   const exhibition=extractOfficialExhibition(html),start=await enrichGamagoriStart(date,row.venue,row.race,extractOfficialStartExhibition(html)),weather=extractOfficialWeather(html);
   const verifiedAt=new Date().toISOString();if(Date.parse(verifiedAt)>=deadline)return {id,reason:'deadline_passed_during_verification'};
   const observation={date,venue:row.venue,race:row.race,deadlineAt:new Date(deadline).toISOString(),capturedAt:verifiedAt,source,exhibition,start,weather,model:'observation-only-v1'};
   if(exhibition.verified!==true||start.verified!==true||exhibition.rows?.length!==6||start.rows?.length!==6)return {id,reason:'exhibition_or_start_unverified',details:{exhibition:exhibition.verified===true,start:start.verified===true,weather:weather.verified===true,exhibitionRows:exhibition.candidateCount??0,startRows:start.candidateCount??0},partial:observation};
   const savedBase=morningByRace.get(id);
   const base=savedBase&&Date.parse(savedBase.capturedAt)<Date.parse(capturedAt)&&Date.parse(savedBase.deadlineAt)===deadline?savedBase:null;
   if(base){
    const recalculate=(scores,method)=>{
     const ex=applyVerifiedExhibitionAdjustment(scores,exhibition);
     const st=applyVerifiedStartAdjustment(ex.rankedScores,start,base.raceCard?.statsByBoat||[]);
     if(!ex.applied&&!st.applied)return null;
     const rankedScores=st.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
     const picks=rankTrifectaCandidates(rankedScores);
     return picks.ready?{status:'provisional_not_calibrated',method,morningCapturedAt:base.capturedAt,capturedAt,rankedScores,predictedOrder:rankedScores.map(x=>x.boat),main:picks.main,upset:picks.upset,firstPlaceBonus:picks.firstPlaceBonus,predictionVersion:picks.predictionVersion,firstPlaceOrder:picks.firstPlaceOrder,exhibitionApplied:ex.applied,startApplied:st.applied,startReason:st.reason,weatherApplied:false,makulaboApplied:false}:null;
    };
    observation.researchPrediction=recalculate(base.rankedScores,'morning_plus_verified_exhibition_start_v1');
    observation.localResearchPrediction=base.localMorning?.ready===true?recalculate(base.localMorning.rankedScores,'local_morning_plus_verified_exhibition_start_v1'):null;
   }
   return {id,record:observation};
  }catch(e){return {id,reason:stage+'_'+String(e?.name||'error')};}
 });
 for(const row of rows){if(row.deferred)continue;state.attempts[row.id]=(state.attempts[row.id]||0)+1;state.attemptHistory[row.id]=[...(state.attemptHistory[row.id]||[]),{at:new Date().toISOString(),outcome:row.record?'saved':row.reason||'unknown',details:row.details||null}].slice(-6);if(row.record&&!state.records[row.id]){state.records[row.id]=row.record;delete state.failures[row.id];}else if(!row.record){state.failures[row.id]={reason:row.reason||'unknown',details:row.details||null,at:new Date().toISOString()};if(row.partial){const p=mergeArchivedPartialBeforeinfo(state.partialRecords[row.id],row.partial);if(Object.keys(p).length)state.partialRecords[row.id]=p;}}}
 state.lastScan.accessDenied=accessDenied;
 state.lastScan.cooldownUntil=state.cooldownUntil||null;
 state.lastScan.cooldownReason=state.cooldownReason||null;
 state.lastScan.reusedDeadlineCount=rows.filter(x=>!x.deferred&&confirmedThisScan.has(x.id)).length;
 state.lastScan.savedMorningInputs=morningByRace.size;
 state.lastScan.alreadyArchivedCount=[...candidates.keys()].filter(id=>!!state.records[id]).length;
 state.lastScan.attemptedCount=rows.filter(x=>!x.deferred).length;
 state.lastScan.savedCount=rows.filter(x=>x.record).length;
 state.lastScan.deferredCount=rows.filter(x=>x.deferred).length;
 state.lastScan.failureReasons={};
 for(const item of rows)if(!item.record&&!item.deferred){const reason=item.reason||'unknown';state.lastScan.failureReasons[reason]=(state.lastScan.failureReasons[reason]||0)+1;}
 const archiveWritten=await persistBeforeArchiveIfChanged(env.MORNING_KV,key,state,previousFingerprint);
 console.log('before_archive_scan',JSON.stringify({date,...state.lastScan,archiveWritten}));
 // G2 revised snapshots are separate from historical reference recalculations.
 const g2Counts=new Map();
 for(const row of (morning?.date===date&&Array.isArray(morning.records)?morning.records:[])){const id=row.venue+':'+row.race;g2Counts.set(id,(g2Counts.get(id)||0)+1);}
 const g2SnapshotStats={saved:0,exists:0,ineligible:0,failed:0};
 const g2Candidates=Object.values(state.records).filter(b=>Date.parse(b.deadlineAt)>Date.now()&&g2Counts.get(b.venue+':'+b.race)===1&&morningByRace.get(b.venue+':'+b.race)?.morningG2);
 await mapOfficialLimited(g2Candidates,2,async b=>{try{const status=await saveAxisG2BeforeSnapshot(env.MORNING_KV,date,morningByRace.get(b.venue+':'+b.race),b);g2SnapshotStats[status]++;}catch(e){g2SnapshotStats.failed++;console.warn('g2_before_snapshot_failed',b.venue+':'+b.race,String(e?.name||'Error'));}});
 // Final snapshots use the same verified server endpoint as the interactive view.
 const finalCandidates=Object.values(state.records).filter(b=>b.researchPrediction&&b.localResearchPrediction&&Date.parse(b.deadlineAt)>Date.now()+5000);
 const finalArchiveStats={attempted:0,complete:0,fallback:0,failed:0,skipped:0,yellowDuplicateSkipped:0,yellowAttempted:0,yellowSavedComplete:0,yellowSavedPartial:0,yellowIncomplete:0,yellowFailed:0};
 const yellowOutcomes=new Map();
 const noteYellowOutcome=(b,outcome)=>yellowOutcomes.set(b.venue+':'+b.race,outcome);
 const yellowCompletedThisScan=new Set();
 await mapOfficialLimited(accessDenied?[]:finalCandidates.sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)).slice(0,18),3,async b=>{
  const id=b.venue+':'+b.race;
  try{
   const finalKey='four-final:v1:'+date+':'+id;
   if(Date.now()>=Date.parse(b.deadlineAt)||await env.MORNING_KV.get(finalKey)){finalArchiveStats.skipped++;return;}
   finalArchiveStats.attempted++;
   const params=new URLSearchParams({date,venue:String(b.venue),race:String(b.race)});
   const origin='https://boat-score-2-preview.saumh-sau-288.workers.dev';
   const evidenceKey='recent50-evidence:v1:'+date+':'+id;
   if(env.TRACE_SOURCE_AUTHORIZED==='1'&&!morningByRace.get(id)?.morningRecent&&!await env.MORNING_KV.get(evidenceKey)){
    const response=await workerFetchForArchive(new Request(origin+'/api/makulabo/heatmap?'+params),env);
    if(!response.ok)console.warn('automatic_makulabo_unavailable',id,response.status);
   }
   if(Date.now()>=Date.parse(b.deadlineAt))return;
   const response=await workerFetchForArchive(new Request(origin+'/api/morning/race-predictions?'+params),env);
   const data=await response.json();
   const outcome=classifyAutomaticYellowSave(response.ok,data,date,b.venue,b.race);
   noteYellowOutcome(b,outcome);
   if(outcome==='complete'&&(date<'20261202'||validFrozenResearchG(data.yellowResearchG)))yellowCompletedThisScan.add(id);
   if(data.finalStatus==='saved'){finalArchiveStats.complete++;return;}
   const cutoff=Date.parse(b.deadlineAt),savedAt=new Date().toISOString();
   if(!response.ok||!data.beforeAverage||!data.beforeLocal||Date.parse(savedAt)>=cutoff)return;
   if(data.beforeAverage.makulaboApplied===true&&data.beforeLocal.makulaboApplied===true)return;
   const fallbackKey='four-fallback:v1:'+date+':'+id;
   if(!await env.MORNING_KV.get(fallbackKey)&&Date.now()<cutoff){
    await env.MORNING_KV.put(fallbackKey,JSON.stringify({date,venue:b.venue,race:b.race,savedAt,deadlineAt:b.deadlineAt,morningCapturedAt:b.researchPrediction.morningCapturedAt,average:data.beforeAverage,local:data.beforeLocal,status:'before_only_fallback'}),{expirationTtl:31536000});
    finalArchiveStats.fallback++;
   }
  }catch(e){finalArchiveStats.failed++;console.error('automatic_final_archive_failed',id,String(e?.message||e));}
 });
 if(env.YELLOW_RACE_LOCK){
  const yellowCandidates=[...morningByRace.values()].filter(b=>Date.parse(b.deadlineAt)>Date.now()+5000&&Date.parse(b.deadlineAt)-Date.now()<=900000).sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)).slice(0,18);
  finalArchiveStats.yellowDuplicateSkipped=yellowCandidates.filter(b=>yellowCompletedThisScan.has(b.venue+':'+b.race)).length;
  await mapOfficialLimited(yellowCandidates.filter(b=>!yellowCompletedThisScan.has(b.venue+':'+b.race)),2,async b=>{try{const params=new URLSearchParams({date,venue:String(b.venue),race:String(b.race)});const response=await workerFetchForArchive(new Request('https://boat-score-2-preview.saumh-sau-288.workers.dev/api/morning/race-predictions?'+params),env);const outcome=classifyAutomaticYellowSave(response.ok,await response.json(),date,b.venue,b.race);noteYellowOutcome(b,outcome);if(outcome==='failed')console.warn('yellow_fallback_archive_failed',b.venue+':'+b.race,response.status);}catch(e){noteYellowOutcome(b,'failed');console.warn('yellow_fallback_archive_failed',b.venue+':'+b.race,String(e?.message||e));}});
 }
 for(const outcome of yellowOutcomes.values()){
  finalArchiveStats.yellowAttempted++;
  finalArchiveStats[{complete:'yellowSavedComplete',saved_partial:'yellowSavedPartial',incomplete:'yellowIncomplete',failed:'yellowFailed'}[outcome]]++;
 }
 if(shared){shared.date=date;shared.morning=morning;shared.before=state;}
 const archiveSummary={date,status:accessDenied?'access_denied':'finished',cooldownUntil:state.cooldownUntil||null,scanAt:new Date().toISOString(),archiveWritten,eligible:finalCandidates.length,g2SnapshotStats,...finalArchiveStats};
 console.log('automatic_final_archive_scan',JSON.stringify(archiveSummary));
 return archiveSummary;
}
// Read-only daily storage inventory. A planned slot is not proof of a completed race.
function buildArchiveInventory(date,morning,before,result,now=Date.now()){
 const validVenue=v=>Number.isInteger(v)&&v>=1&&v<=24;
 const validRace=r=>Number.isInteger(r)&&r>=1&&r<=12;
 const validId=x=>x?.date===date&&validVenue(x.venue)&&validRace(x.race);
 const orderOK=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 const sixRows=a=>Array.isArray(a)&&orderOK(a.map(x=>x?.boat));
 const timely=x=>{const c=Date.parse(x?.capturedAt||''),d=Date.parse(x?.deadlineAt||'');return Number.isFinite(c)&&Number.isFinite(d)&&c<d;};
 const m=new Map(),b=new Map(),f=new Map();
 for(const row of Array.isArray(morning?.records)?morning.records:[]){
  if(validId(row)&&row.ready===true&&row.officialVerified===true&&row.statsVerified===true&&sixRows(row.rankedScores)&&row.rankedScores.every(x=>Number.isFinite(x.score)))m.set(row.venue+':'+row.race,row);
 }
 for(const [k,row] of Object.entries(before?.records||{})){
  if(validId(row)&&k===row.venue+':'+row.race&&timely(row)&&Date.parse(row.deadlineAt)-Date.parse(row.capturedAt)<=900000&&row.exhibition?.verified===true&&row.start?.verified===true&&sixRows(row.exhibition.rows)&&sixRows(row.start.rows))b.set(k,row);
 }
 for(const [k,row] of Object.entries(result?.records||{})){
  if(validId(row)&&k===row.venue+':'+row.race&&row.verified===true&&orderOK(row.finishOrder))f.set(k,row);
 }
 const venues=[...new Set([morning,before,result].flatMap(x=>Array.isArray(x?.venues)?x.venues:[]).filter(validVenue))].sort((a,b)=>a-b);
 const partialOK=(x,k)=>x?.data?.verified===true&&timely(x)&&Date.parse(x.deadlineAt)-Date.parse(x.capturedAt)<=900000&&jstDateFromUtc(new Date(x.capturedAt))===date&&jstDateFromUtc(new Date(x.deadlineAt))===date&&(k==='weather'||sixRows(x.data.rows));
 const counts={morning:0,morningTimed:0,morningOrder:0,before:0,exhibition:0,start:0,weather:0,partial:0,results:0,complete:0};
 const rows=[];
 for(const venue of venues)for(let race=1;race<=12;race++){
  const k=venue+':'+race,mr=m.get(k),br=b.get(k),fr=f.get(k),p=before?.partialRecords?.[k]||{};
  const deadlineAt=before?.deadlines?.[k]?.deadlineAt||br?.deadlineAt||mr?.deadlineAt||null;
  const deadline=Date.parse(deadlineAt||'');
  const expired=Number.isFinite(deadline)&&deadline<=now;
  const morningOK=!!mr,morningTimed=!!mr&&timely(mr),morningOrder=morningTimed&&orderOK(mr.predictedOrder);
  const exhibition=!!br||partialOK(p.exhibition,'exhibition'),start=!!br||partialOK(p.start,'start'),weather=br?.weather?.verified===true||partialOK(p.weather,'weather');
  const partial=!br&&(exhibition||start||weather);
  const flags={morning:morningOK,morningTimed,morningOrder,before:!!br,exhibition,start,weather,partial,results:!!fr,complete:morningOrder&&!!br&&!!fr};
  for(const key of Object.keys(counts))if(flags[key])counts[key]++;
  const missing=[];
  if(!morningOK)missing.push('morning_missing');else if(!morningOrder)missing.push('morning_evidence_missing');
  if(!br)missing.push(expired?'before_missing':Number.isFinite(deadline)?'before_pending':'deadline_unknown');
  if(!fr)missing.push(expired?'result_unconfirmed':Number.isFinite(deadline)?'result_pending':'result_unconfirmed_deadline_unknown');
  const reason=x=>typeof x==='string'?x:typeof x?.reason==='string'?x.reason:null;
  rows.push({venue,race,deadlineAt,flags,missing,failures:{deadline:reason(before?.discoveryFailures?.[k]),before:reason(before?.failures?.[k]),result:reason(result?.failures?.[k])},attempts:{deadline:before?.discoveryAttempts?.[k]||0,before:before?.attempts?.[k]||0,result:result?.attempts?.[k]||0}});
 }
 const stamp=x=>Number.isFinite(Date.parse(x||''))?x:null;
 return {date,expected:venues.length?venues.length*12:null,venues,counts,rows,updatedAt:{morning:stamp(morning?.updatedAt),before:stamp(before?.updatedAt),result:stamp(result?.updatedAt)},lastScan:before?.lastScan||null,archivesPresent:{morning:!!morning,before:!!before,result:!!result},source:'worker_kv_automatic_only',note:'予定枠数は実開催確定数ではありません。研究用GitHub保存・事後展示・例外着順の集計は含みません。未確認は中止・返還・不的中を意味しません。'};
}

async function sendYellowEvidence(env,date,venue,race,kind,payload){
 try{
  if(!env?.YELLOW_RACE_LOCK||!['before','recent'].includes(kind)||date!==new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,''))return;
  const v=Number(venue),r=Number(race);
  if(!Number.isInteger(v)||v<1||v>24||!Number.isInteger(r)||r<1||r>12)return;
  const q=new URLSearchParams({date,venue:String(v),race:String(r)});
  await env.YELLOW_RACE_LOCK.get(env.YELLOW_RACE_LOCK.idFromName(date+':'+v+':'+r)).fetch(new Request('https://yellow.internal/internal/yellow-evidence?'+q,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,...payload})}));
 }catch(e){console.warn('yellow_evidence_delivery_failed',kind,String(e?.message||e).slice(0,100));}
}
function yellowScoresValid(rows){
 return Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x?.boat)).size===6&&rows.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
}
function yellowStartValid(x){
 return validBeforeinfoStart(x)&&new Set(x.rows.map(r=>r.course)).size===6&&x.rows.every(r=>Number.isInteger(r.course)&&r.course>=1&&r.course<=6);
}
function yellowStylesComplete(x){return yellowStartValid(x)&&x.rows.every(r=>r.startStyleVerified===true&&['S','D'].includes(r.startStyle));}
function yellowMergeStart(old,next){
 if(!yellowStartValid(next))return old;
 if(!yellowStartValid(old)||!next.rows.every(x=>old.rows.some(y=>x.boat===y.boat&&x.course===y.course)))return next;
 return {...next,rows:next.rows.map(x=>{const y=old.rows.find(z=>z.boat===x.boat);return x.startStyleVerified===true&&['S','D'].includes(x.startStyle)?x:y?.startStyleVerified===true&&['S','D'].includes(y.startStyle)?{...x,startStyle:y.startStyle,startStyleVerified:true,startStyleSource:y.startStyleSource}:x;})};
}
function yellowRecentRows(rows,base){
 const racers=base?.raceCard?.racers;
 return !Array.isArray(rows)?[]:rows.filter(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&rows.filter(y=>y?.boat===x.boat).length===1&&Number.isInteger(x.runs)&&x.runs>=1&&x.runs<=50&&Array.isArray(x.counts)&&x.counts.length===6&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts.reduce((a,b)=>a+b,0)===x.runs&&(!Array.isArray(racers)||racers.length!==6||racers.some(y=>y.boat===x.boat&&typeof x.name==='string'&&last50RacerNamesMatch(y.name,x.name)))).map(x=>({boat:x.boat,name:x.name??null,runs:x.runs,counts:x.counts}));
}
function yellowCollectEvidence(base,deadline,previous,archive,partial,events,recentArchive,shared){
 const end=Date.parse(deadline),valid=(x,windowMs)=>{const t=Date.parse(x?.capturedAt);return Number.isFinite(t)&&t<end&&t<=Date.now()&&end-t<=windowMs&&(!x.deadlineAt||Date.parse(x.deadlineAt)===end);};
 const list=[previous?.before,archive].filter(x=>valid(x,900000));
 for(const k of ['exhibition','start','weather']){const p=partial?.[k];if(valid(p,900000))list.push({capturedAt:p.capturedAt,deadlineAt:p.deadlineAt,[k]:p.data});}
 if(Number.isFinite(shared?.savedAt)){const p={capturedAt:new Date(shared.savedAt).toISOString(),exhibition:shared.exhibition,start:shared.start,weather:shared.weather};if(valid(p,900000))list.push(p);}
 for(const x of events||[])if(x.kind==='before'&&valid(x,900000))list.push(x);
 list.sort((a,b)=>Date.parse(a.capturedAt)-Date.parse(b.capturedAt));
 let before=null;
 for(const x of list){
  let ex=x.exhibition;const racers=base?.raceCard?.racers;
  if(Array.isArray(racers)&&racers.length===6&&Array.isArray(ex?.rows)){
   const rows=ex.rows.filter(y=>racers.some(z=>z.boat===y.boat&&typeof y.name==='string'&&last50RacerNamesMatch(z.name,y.name)));
   ex={...ex,rows,verified:ex.verified===true&&rows.length===6,partialVerified:rows.some(y=>Number.isFinite(y.exhibitionTime))};
  }
  const exhibition=mergeBeforeinfoExhibition(before?.exhibition,ex),start=yellowMergeStart(before?.start,x.start),weather=x.weather?.verified===true?x.weather:before?.weather??null;
  if(exhibition.partialVerified||yellowStartValid(start)||weather)before={capturedAt:x.capturedAt,deadlineAt:deadline,exhibition,start:start??null,weather};
 }
 const recentList=[previous?.recent,...(events||[]).filter(x=>x.kind==='recent')];
 if(recentArchive?.morningCapturedAt===base.capturedAt)recentList.push(recentArchive);
 const map=new Map();let capturedAt=null;
 for(const e of recentList.filter(x=>valid(x,86400000)).sort((a,b)=>Date.parse(a.capturedAt)-Date.parse(b.capturedAt)))for(const row of yellowRecentRows(e.rows,base)){map.set(row.boat,row);capturedAt=e.capturedAt;}
 return {before,recent:base?.morningRecent?.version===1?frozenMorningRecent(base):map.size?{capturedAt,deadlineAt:deadline,rows:[...map.values()].sort((a,b)=>a.boat-b.boat)}:null};
}
function yellowManualStartForScoring(formation,observed){
 if(!formation?.manual||!yellowStartValid(observed))return observed;
 return {...observed,rows:formation.rows.map(x=>{const actual=observed.rows.find(y=>y.boat===x.boat);return {...actual,boat:x.boat,course:x.course,startStyle:x.startStyle,startStyleVerified:x.startStyleVerified,originalCourse:actual?.course??null};})};
}
// G: frozen research method; separate from the existing yellow scoring and S/D logic.
function rankFrozenResearchG(rows,version='fixed_20261202_gap5_10_4_v1',recentBonus=null){
 const revised=version==='fixed_20261204_boat1_15_adj5_v2';
 if(!yellowScoresValid(rows))return null;
 const raw=new Map(rows.map(x=>[x.boat,x.score]));
 const ranked=rows.map(x=>({...x,score:x.score+(revised?(x.boat===1?15:raw.get(x.boat)-raw.get(x.boat-1)>=5?4:0):0)+(recentBonus?.get(x.boat)||0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const counts=[[0,541,136,120,97,51,20],[0,156,254,228,143,121,63],[0,93,172,183,181,171,165]],weights=[6,5,4,3,2,1],blend=[.35,.5,.5];
 const gap=ranked[2].score-ranked[3].score,comb=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  const boats=[a,b,c];if(new Set(boats).size!==3)continue;
  const score=boats.reduce((sum,boat,j)=>{
   let rank=weights[ranked.findIndex(x=>x.boat===boat)]/21;
   if(j===2&&gap<=5&&boat===ranked[3].boat)rank*=1.1;
   return sum+Math.log((1-blend[j])*rank+blend[j]*(counts[j][boat]+2)/(965+12));
  },0);
  comb.push({boats,key:boats.join('-'),score});
 }
 comb.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=comb.slice(0,10),used=new Set(main.map(x=>x.key)),upset=comb.filter(x=>!used.has(x.key)&&x.boats[0]!==ranked[0].boat).slice(0,4);
 return {version,predictedOrder:ranked.map(x=>x.boat),rank11to20:comb.slice(10,20).map(x=>x.boats),main:main.map(x=>x.boats),upset:upset.map(x=>x.boats),rank4Gap:gap,rank4Boost:gap<=5,trainingN:965,source:'morning_saved'};
}
// Preserve frozen prediction versions for historical replay.
// G+ v1: fixed experimental correction; never train on the outcomes under test.
function rankResearchGPlus(row,evidence,manual=null){
 if(!yellowScoresValid(row?.rankedScores))return null;
 const ex=applyVerifiedExhibitionAdjustment(row.rankedScores,evidence?.before?.exhibition);
 const observed=yellowStartValid(evidence?.before?.start)?evidence.before.start:null;
 const formation=manual||observed;
 const st=applyVerifiedStartAdjustment(ex.rankedScores,yellowManualStartForScoring(manual,observed),row.raceCard?.statsByBoat||[]);
 const recent=yellowRecentRows(evidence?.recent?.rows,row),byBoat=new Map(recent.map(x=>[x.boat,x]));
 const ranked=st.rankedScores.map(x=>({...x,score:x.score+(byBoat.has(x.boat)?Math.round(byBoat.get(x.boat).counts[0]/byBoat.get(x.boat).runs*1000)/100:0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const course=formation?.verified===true&&Array.isArray(formation.rows)&&formation.rows.length===6&&new Set(formation.rows.map(x=>x.boat)).size===6&&new Set(formation.rows.map(x=>x.course)).size===6&&formation.rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)?formation.rows.slice().sort((a,b)=>a.course-b.course):null;
 const counts=[[0,541,136,120,97,51,20],[0,156,254,228,143,121,63],[0,93,172,183,181,171,165]],weights=[6,5,4,3,2,1],blend=[.35,.5,.5];
 const gap=ranked[2].score-ranked[3].score,comb=[],scoreByBoat=new Map(ranked.map(x=>[x.boat,x.score]));
 let kado=null,follower=null,kadoBasis='unavailable';
 if(course){
  const styles=course.map(x=>x.startStyleVerified===true?x.startStyle:null);
  const possible=Array.from({length:7},(_,i)=>i).filter(n=>styles.every((v,i)=>!v||v===(i<n?'S':'D')));
  const boundary=possible.length===1?possible[0]:possible.includes(3)?3:null;
  if(boundary!==null&&boundary>0&&boundary<5){
   const k=course[boundary],f=course[boundary+1],inner=course.slice(0,boundary);
   if(scoreByBoat.get(k.boat)>=inner.reduce((a,b)=>a+scoreByBoat.get(b.boat),0)/inner.length){kado=k.boat;follower=f.boat;kadoBasis=possible.length===1?'confirmed':'provisional_course4';}
  }
 }
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  const boats=[a,b,c];if(new Set(boats).size!==3)continue;
  let score=boats.reduce((sum,boat,j)=>{
   let rank=weights[ranked.findIndex(x=>x.boat===boat)]/21;
   if(j===2&&gap<=5&&boat===ranked[3].boat)rank*=1.1;
   const position=course?.find(x=>x.boat===boat)?.course??boat;
   // Boat-number frequencies are only a proxy for course frequencies: fixed 25% blend.
   const prior=(.75*(counts[j][boat]+2)+.25*(counts[j][position]+2))/(965+12);
   return sum+Math.log((1-blend[j])*rank+blend[j]*prior);
  },0);
  if(kado&&follower&&boats.indexOf(kado)>=0&&boats.indexOf(kado)<2&&boats.indexOf(follower)>boats.indexOf(kado))score+=Math.log(kadoBasis==='confirmed'?1.15:1.075);
  comb.push({boats,key:boats.join('-'),score});
 }
 comb.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const main=comb.slice(0,10),used=new Set(main.map(x=>x.key)),upset=comb.filter(x=>!used.has(x.key)&&x.boats[0]!==ranked[0].boat).slice(0,4);
 return {version:'research_g_plus_v1',rank11to20:comb.slice(10,20).map(x=>x.boats),main:main.map(x=>x.boats),upset:upset.map(x=>x.boats),rankedScores:ranked,exhibition:ex.applied===true,exhibitionComplete:ex.applied===true&&!(ex.excludedBoats||[]).length,st:st.applied===true,stComplete:st.applied===true&&!(st.excludedBoats||[]).length,course:!!course,manual:!!manual,recentCount:recent.length,weatherAvailable:evidence?.before?.weather?.verified===true,kado,kadoBasis,kadoFollower:follower,entryOrder:course?.map(x=>x.boat)??null,entryStyles:course?.map(x=>x.startStyleVerified===true?x.startStyle:null)??null,entrySource:manual?"manual":course?"official_exhibition":"unverified"};
}
function validResearchGPlus(p){return p?.version==='research_g_plus_v1'&&p.main?.length===10&&p.upset?.length===4&&[...p.main,...p.upset].every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(t=>t.join('-'))).size===14;}
function manualYellowFormation(boats,styles){
 if(!Array.isArray(boats)||boats.length!==6||new Set(boats).size!==6||!boats.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||!Array.isArray(styles)||styles.length!==6||!styles.every(x=>x===null||x==='S'||x==='D'))return null;
 if(!/^S*D*$/.test(styles.filter(Boolean).join('')))return null;
 return {verified:true,manual:true,rows:boats.map((boat,i)=>({boat,course:i+1,startStyle:styles[i],startStyleVerified:styles[i]!==null}))};
}
function historicalGPlus(row,pair){
 const l=pair?.snapshots?.[0],g=l?.researchG;
 if(!row||!l||!validSavedMorningRecord(row,l.date)||row.venue!==l.venue||row.race!==l.race||row.capturedAt!==l.morningCapturedAt||row.deadlineAt!==l.deadlineAt||!validFrozenResearchG(g))return null;
 const replay=rankFrozenResearchG(row.rankedScores,g.version);
 if(JSON.stringify([replay.main,replay.upset])!==JSON.stringify([g.main,g.upset]))return null;
 const saved=Date.parse(l.savedAt),end=Date.parse(l.deadlineAt);
 const valid=(e,window)=>Number.isFinite(Date.parse(e?.capturedAt))&&Date.parse(e.capturedAt)<=saved&&Date.parse(e.capturedAt)<end&&end-Date.parse(e.capturedAt)<=window&&(!e.deadlineAt||e.deadlineAt===l.deadlineAt);
 const evidence={before:valid(pair.evidence?.before,900000)?pair.evidence.before:null,recent:valid(pair.evidence?.recent,86400000)?pair.evidence.recent:null};
 const m=pair.manual,manual=m&&m.date===l.date&&m.venue===l.venue&&m.race===l.race&&m.revision===l.manualRevision&&m.morningCapturedAt===row.capturedAt&&m.deadlineAt===l.deadlineAt&&Date.parse(m.savedAt)<=saved&&Date.parse(m.savedAt)<end?manualYellowFormation(m.boats,m.styles):null;
 return rankResearchGPlus(row,evidence,manual);
}
function auditGRecentOnly(row,pair,actual,audit){
 const l=pair?.snapshots?.[0],g=l?.researchG,e=pair?.evidence?.recent;
 if(!row||!l||!validSavedMorningRecord(row,l.date)||row.venue!==l.venue||row.race!==l.race||row.capturedAt!==l.morningCapturedAt||row.deadlineAt!==l.deadlineAt||!validFrozenResearchG(g)){audit.skipped++;return;}
 const t=Date.parse(e?.capturedAt),end=Date.parse(l.deadlineAt),saved=Date.parse(l.savedAt);
 if(!Number.isFinite(t)||!(t<end&&t<=saved&&end-t<=86400000)||e.deadlineAt!==l.deadlineAt||row.raceCard?.racers?.length!==6){audit.skipped++;return;}
 const recent=yellowRecentRows(e.rows,row);
 if(recent.length!==6){audit.skipped++;return;}
 const baseline=rankFrozenResearchG(row.rankedScores,g.version);
 if(JSON.stringify([baseline.main,baseline.upset])!==JSON.stringify([g.main,g.upset])){audit.skipped++;return;}
 const hit=(p,k)=>p[k].some(x=>x.join('-')===actual);
 const baseHit=hit(baseline,'main')||hit(baseline,'upset');
 audit.matched++;
 for(const cap of [0,3,5,10]){
  const bonus=new Map(recent.map(x=>[x.boat,cap*x.counts[0]/x.runs]));
  const p=rankFrozenResearchG(row.rankedScores,g.version,bonus),m=hit(p,'main'),u=hit(p,'upset'),h=m||u,q=audit.methods[cap];
  q.main+=+m;q.upset+=+u;q.hit+=+h;q.gain+=+(h&&!baseHit);q.loss+=+(!h&&baseHit);
 }
}
function newGPlusBucket(){return {matched:0,gMain:0,gUpset:0,gHits:0,plusMain:0,plusUpset:0,plusHits:0,plusOnly:0,gOnly:0,changed:0};}
function addGPlusAudit(a,g,p,actual,venue){
 const hit=x=>[x.main.some(t=>t.join('-')===actual),x.upset.some(t=>t.join('-')===actual)];
 const [gm,gu]=hit(g),[pm,pu]=hit(p),gh=gm||gu,ph=pm||pu;
 const v=a.venues[venue]??=newGPlusBucket(),k=p.exhibitionComplete&&p.stComplete&&p.course&&p.recentCount===6?'complete':p.exhibition||p.st||p.course||p.recentCount?'partial':'none',c=a.conditions[k]??=newGPlusBucket();
 for(const q of [a,v,c]){q.matched++;q.gMain+=+gm;q.gUpset+=+gu;q.gHits+=+gh;q.plusMain+=+pm;q.plusUpset+=+pu;q.plusHits+=+ph;q.plusOnly+=+(ph&&!gh);q.gOnly+=+(gh&&!ph);q.changed+=+(JSON.stringify([g.main,g.upset])!==JSON.stringify([p.main,p.upset]));}
}
function validFrozenResearchG(p){
 return ['fixed_20261202_gap5_10_4_v1','fixed_20261204_boat1_15_adj5_v2'].includes(p?.version)&&p.source==='morning_saved'&&p.trainingN===965&&p.main?.length===10&&p.upset?.length===4&&[...p.main,...p.upset].every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===14;
}
async function saveIndependentResearchG(env,row,date){
 if(!env?.YELLOW_RACE_LOCK||date<'20261202'||!validSavedMorningRecord(row,date))return 'invalid_base';
 if(Date.now()>=Date.parse(row.deadlineAt))return 'closed';
 try{
  const q=new URLSearchParams({date,venue:String(row.venue),race:String(row.race)});
  const response=await env.YELLOW_RACE_LOCK.get(env.YELLOW_RACE_LOCK.idFromName(date+':'+row.venue+':'+row.race)).fetch(new Request('https://yellow.internal/internal/research-g-save?'+q,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)}));
  if(!response.ok)return 'save_failed';
  return (await response.json()).status||'save_failed';
 }catch(error){console.error('research_g_save_failed',date,row.venue,row.race,String(error));return 'save_failed';}
}
async function archiveIndependentResearchG(env,date,records){
 if(!env?.YELLOW_RACE_LOCK||date<'20261202')return;
 const confirmed=archiveIndependentResearchG.confirmed||(archiveIndependentResearchG.confirmed=new Map());
 const now=Date.now();
 for(const [id,expires] of confirmed)if(expires<=now)confirmed.delete(id);
 const identity=row=>JSON.stringify([date,row.venue,row.race,row.capturedAt,row.deadlineAt]);
 const rows=(records||[]).filter(row=>validSavedMorningRecord(row,date)&&now<Date.parse(row.deadlineAt)&&!confirmed.has(identity(row)));
 const outcomes=await mapOfficialLimited(rows,3,async row=>{
  const status=await saveIndependentResearchG(env,row,date);
  if(status==='saved'||status==='already_saved')confirmed.set(identity(row),Date.parse(row.deadlineAt));
  return status;
 });
 const summary={};for(const status of outcomes)summary[status]=(summary[status]||0)+1;
 console.log('G_INDEPENDENT_ARCHIVE',JSON.stringify({date,summary}));
}
// Equal-vote ensemble: deterministic, no outcome-dependent selection or retrospective weights.
function rankOverlapEnsemble(methods,minVotes=1,allowPartial=false){
 if(!Array.isArray(methods)||methods.length<2||!methods.every(p=>Array.isArray(p?.main)&&Array.isArray(p?.upset)&&(allowPartial?p.main.length<=10&&p.upset.length<=4:p.main.length===10&&p.upset.length===4)&&[...p.main,...p.upset].every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(t=>t.join('-'))).size===p.main.length+p.upset.length))return null;
 const votes=new Map();
 for(const p of methods)for(const kind of ['main','upset'])p[kind].forEach((t,i)=>{
  const key=t.join('-'),v=votes.get(key)||{key,boats:t.slice(),main:0,upset:0,rank:0};
  v[kind]++;v.rank+=(kind==='main'?14:4)-i;votes.set(key,v);
 });
 if(!Number.isInteger(minVotes)||minVotes<1||minVotes>methods.length)return null;
 const sorted=[...votes.values()].filter(v=>v.main+v.upset>=minVotes).sort((a,b)=>(b.main+b.upset)-(a.main+a.upset)||b.main-a.main||b.rank-a.rank||a.key.localeCompare(b.key));
 const main=sorted.filter(x=>x.main>0).slice(0,10),used=new Set(main.map(x=>x.key));
 const upset=sorted.filter(x=>!used.has(x.key)&&(minVotes===1||x.upset>0)).sort((a,b)=>b.upset-a.upset||(b.main+b.upset)-(a.main+a.upset)||b.rank-a.rank||a.key.localeCompare(b.key)).slice(0,4);
 if(!allowPartial&&minVotes===1&&(main.length!==10||upset.length!==4))return null;
 return {main:main.map(x=>x.boats),upset:upset.map(x=>x.boats),uniqueCandidates:votes.size,qualifiedCandidates:sorted.length};
}
function accumulateStrictOverlap(group,picks,actual,minVotes){
 const q=(group.strict??={})[minVotes]??={matched:0,selected:0,full14:0,mainPoints:0,upsetPoints:0,mainHits:0,upsetHits:0,eitherHits:0};
 q.matched++;
 const n=picks.main.length+picks.upset.length;
 q.selected+=Number(n>0);q.full14+=Number(n===14);
 q.mainPoints+=picks.main.length;q.upsetPoints+=picks.upset.length;
 const mh=Number(picks.main.some(t=>t.join('-')===actual)),uh=Number(picks.upset.some(t=>t.join('-')===actual));
 q.mainHits+=mh;q.upsetHits+=uh;q.eitherHits+=Number(mh||uh);
 q.eitherRate=Math.round(10000*q.eitherHits/q.matched)/100;
 q.selectedRate=q.selected?Math.round(10000*q.eitherHits/q.selected)/100:null;
 q.averagePoints=Math.round(100*(q.mainPoints+q.upsetPoints)/q.matched)/100;
}
function accumulateOverlapComparison(bucket,methods,actual,venue){
 const combined=rankOverlapEnsemble(Object.values(methods));
 if(!combined)return false;
 const hit=p=>{const main=Number(p.main.some(t=>t.join('-')===actual)),upset=Number(p.upset.some(t=>t.join('-')===actual));return {mainHits:main,upsetHits:upset,eitherHits:Number(main||upset)};};
 const all={...methods,ensemble:combined};
 const strict=Array.from({length:Object.keys(methods).length-1},(_,i)=>[i+2,rankOverlapEnsemble(Object.values(methods),i+2)]);
 const venueBucket=bucket.venues[venue]??={matched:0,methods:{}};
 for(const group of [bucket,venueBucket]){
  group.matched++;
  for(const [minVotes,picks] of strict)accumulateStrictOverlap(group,picks,actual,minVotes);
  for(const [key,p] of Object.entries(all)){
   const counts=group.methods[key]??={mainHits:0,upsetHits:0,eitherHits:0};
   for(const [k,n] of Object.entries(hit(p)))counts[k]+=n;
   counts.eitherRate=Math.round(counts.eitherHits*10000/group.matched)/100;
   counts.mainRate=Math.round(counts.mainHits*10000/group.matched)/100;
   counts.upsetRate=Math.round(counts.upsetHits*10000/group.matched)/100;
  }
 }
 return true;
}
// Collapse correlated variants before the inter-family vote. No single-member filling.
function buildFamilyOverlap(methods){
 const left=rankOverlapEnsemble([methods.left,methods.leftB,methods.leftF],2);
 const right=rankOverlapEnsemble([methods.right,methods.rightB,methods.rightF],2);
 const G=methods.G;
 if(!left||!right||!rankOverlapEnsemble([G,G],2))return null;
 const groups=[left,right,G];
 const two=rankOverlapEnsemble(groups,2,true),three=rankOverlapEnsemble(groups,3,true);
 return two&&three?{left,right,G,two,three}:null;
}
// Research partition: every G ticket belongs to exactly one support bucket.
function accumulateVenueHistory(venues,venue,method,version,picks,actual){
 if(!Number.isInteger(venue)||venue<1||venue>24||typeof version!=='string'||!rankOverlapEnsemble([picks,picks],2))return false;
 const row=venues[venue]??={methods:{}};
 const m=row.methods[method]??={versions:{}};
 const hit=(p)=>Number(p.some(t=>t.join('-')===actual));
 const main=hit(picks.main),upset=hit(picks.upset);
 for(const q of [m,m.versions[version]??={}]){
  q.matched=(q.matched||0)+1;q.mainHits=(q.mainHits||0)+main;q.upsetHits=(q.upsetHits||0)+upset;q.eitherHits=(q.eitherHits||0)+Number(main||upset);
 }
 return true;
}
function partitionFamilySupport({left,right,G}){
 const keys=p=>new Set([...p.main,...p.upset].map(t=>t.join('-')));
 const l=keys(left),r=keys(right),g=keys(G);
 const support=t=>Number(l.has(t.join('-')))+Number(r.has(t.join('-')));
 const filter=(p,predicate)=>({main:p.main.filter(predicate),upset:p.upset.filter(predicate)});
 const mainKeys=new Set([...left.main,...right.main].map(t=>t.join('-')));
 const other=[...left.main,...left.upset].filter(t=>r.has(t.join('-'))&&!g.has(t.join('-')));
 const bothWithoutG={main:other.filter(t=>mainKeys.has(t.join('-'))),upset:other.filter(t=>!mainKeys.has(t.join('-')))};
 return {GOnly:filter(G,t=>support(t)===0),GLeftOnly:filter(G,t=>l.has(t.join('-'))&&!r.has(t.join('-'))),GRightOnly:filter(G,t=>r.has(t.join('-'))&&!l.has(t.join('-'))),GAllThree:filter(G,t=>support(t)===2),GAnySupport:filter(G,t=>support(t)>=1),leftRightWithoutG:filter(bothWithoutG,t=>!g.has(t.join('-')))};
}
function accumulateFamilyOverlap(bucket,methods,actual,venue){
 const combined=buildFamilyOverlap(methods);if(!combined)return false;
 const {left,right,G,two,three}=combined;
 const support=partitionFamilySupport(combined);
 const v=bucket.venues[venue]??={matched:0,methods:{}};

 for(const group of [bucket,v]){
  group.matched++;
  for(const [n,p] of [[2,two],[3,three]])accumulateStrictOverlap(group,p,actual,n);
  for(const [name,p] of Object.entries({leftFamily:left,rightFamily:right,G})){
   const q=(group.familyDetails??={})[name]??={};
   accumulateStrictOverlap(q,p,actual,1);
  }
  for(const [name,p] of Object.entries(support)){
   const q=(group.supportDetails??={})[name]??={};
   accumulateStrictOverlap(q,p,actual,1);
  }
 }
 return true;
}
function savedFamilyPrediction(snapshots,date,venue,race,deadlineAt,actual,now=Date.now()){
 if(!Array.isArray(snapshots)||snapshots.length!==2)return null;
 const [l,r]=snapshots;
 if(!l||!r||!Number.isFinite(Date.parse(deadlineAt))||!snapshots.every((p,i)=>p.date===date&&p.venue===venue&&p.race===race&&p.mode===i&&p.deadlineAt===deadlineAt&&p.savedAt===l.savedAt&&p.morningCapturedAt===l.morningCapturedAt&&p.manualRevision===l.manualRevision&&Date.parse(p.savedAt)>=Date.parse(p.morningCapturedAt)&&Date.parse(p.savedAt)<Date.parse(deadlineAt)&&Date.parse(p.savedAt)<=now&&p.comparisonB?.version==='boat_penalty8_v1'&&p.comparisonF?.version==='boat_penalty8_rank4_gap3_boost2_v1')||!validFrozenResearchG(l.researchG))return null;
 const p=buildFamilyOverlap({left:l.picks,right:r.picks,leftB:l.comparisonB,rightB:r.comparisonB,leftF:l.comparisonF,rightF:r.comparisonF,G:l.researchG});
 if(!p)return null;
 const decorate=x=>({...x,hit:actual&&now>=Date.parse(deadlineAt)?{main:x.main.some(t=>t.join('-')===actual),upset:x.upset.some(t=>t.join('-')===actual)}:null});
 return {version:'family_overlap_v1',source:'derived_from_saved_pair',savedAt:l.savedAt,two:decorate(p.two),three:decorate(p.three),complete:snapshots.every(x=>x.beforeComplete&&x.recentCount===6&&!x.localFallback)};
}
// G audit only: classify original frozen tickets; do not change generation or storage.
function classifyFrozenGMiss(prediction,finish){
 const actual=finish.slice(0,3),tickets=[...prediction.main,...prediction.upset];
 const [a,b,c]=actual,key=actual.join('-'),sorted=actual.slice().sort((x,y)=>x-y).join('-');
 if(tickets.some(t=>t.join('-')===key))return 'hit';
 if(tickets.some(t=>t.slice().sort((x,y)=>x-y).join('-')===sorted))return 'wrongOrder';
 if(!tickets.some(t=>t[0]===a))return 'winnerMissing';
 if(!tickets.some(t=>t[0]===a&&t[1]===b))return 'secondMissing';
 return 'thirdMissing';
}
function newFrozenGMissAudit(){
 return {matched:0,hit:0,wrongOrder:0,winnerMissing:0,secondMissing:0,thirdMissing:0,venues:{},details:[]};
}
function addFrozenGMissAudit(a,prediction,finish,venue,race){
 const category=classifyFrozenGMiss(prediction,finish);
 const v=a.venues[venue]??={matched:0,hit:0,wrongOrder:0,winnerMissing:0,secondMissing:0,thirdMissing:0};
 for(const q of [a,v]){q.matched++;q[category]++;}
 if(category!=='hit')a.details.push({venue,race,actual:finish.slice(0,3),category,firstCandidates:[...new Set([...prediction.main,...prediction.upset].map(t=>t[0]))].sort((a,b)=>a-b),rank4Gap:Number.isFinite(prediction.rank4Gap)?prediction.rank4Gap:null,rank4Boost:prediction.rank4Boost===true});
}
function summarizeFrozenGPair(pair,date,venue,race,result,now=Date.now()){
 const snapshots=pair?.snapshots,validPicks=p=>p?.main?.length===10&&p?.upset?.length===4&&[...p.main,...p.upset].every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(t=>t.join('-'))).size===14;
 if(date<'20261202'||pair?.date!==date||pair.venue!==venue||pair.race!==race||!Array.isArray(snapshots)||snapshots.length!==2)return {status:'invalid'};
 const [left,right]=snapshots;
 if(!left?.researchG)return {status:'missing'};
 if(!validFrozenResearchG(left.researchG)||!snapshots.every((p,i)=>p?.date===date&&p.venue===venue&&p.race===race&&p.mode===i&&p.deadlineAt===left.deadlineAt&&p.morningCapturedAt===left.morningCapturedAt&&p.savedAt===left.savedAt&&p.manualRevision===(pair.manual?.revision??null)&&Number.isFinite(Date.parse(p.morningCapturedAt))&&Date.parse(p.savedAt)>=Date.parse(p.morningCapturedAt)&&Date.parse(p.savedAt)<Date.parse(p.deadlineAt)&&validPicks(p.picks)))return {status:'invalid'};
 const finish=result?.finishOrder;
 if(now<Date.parse(left.deadlineAt)||result?.verified!==true||result.date!==date||result.venue!==venue||result.race!==race||!Array.isArray(finish)||finish.length!==6||new Set(finish).size!==6||!finish.every(b=>Number.isInteger(b)&&b>=1&&b<=6))return {status:'unmatched'};
 const actual=finish.slice(0,3).join('-'),hits=p=>({main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)});
 return {status:'matched',g:hits(left.researchG),left:hits(left.picks),right:hits(right.picks)};
}
function yellowModels(base,evidence,formation=null){
 if(!base||!yellowScoresValid(base.rankedScores))return [];
 const avg=yellowScoresValid(base.averageMorning?.rankedScores)?base.averageMorning:{...rankTrifectaCandidates(base.rankedScores),rankedScores:base.rankedScores};
 let local=yellowScoresValid(base.localMorning?.rankedScores)?base.localMorning:null,localFallback=false;
 const statsFallback=(base.raceCard?.statsByBoat||[]).filter(x=>x.local?.winRate==null||String(x.local.winRate).trim()===''||!Number.isFinite(Number(x.local.winRate))||Number(x.local.winRate)<=0||Number(x.local.winRate)>10).map(x=>x.boat);
 let nationalFallbackBoats=[...new Set([...(base.nationalFallbackBoats||[]),...(local?.nationalFallbackBoats||[]),...statsFallback])].sort((a,b)=>a-b);
 if(!local){
  const validLocal=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=10;
  const stats=base.raceCard?.statsByBoat||[];
  const derived=buildMorningRaceInputs(base.date,base.venue,base.race,{verified:true,statsVerified:true,statsByBoat:stats,deadlineAt:base.deadlineAt});
  local=yellowScoresValid(derived.localMorning?.rankedScores)?derived.localMorning:avg;localFallback=true;
  nationalFallbackBoats=[...new Set([...nationalFallbackBoats,...(derived.nationalFallbackBoats||[])])].sort((a,b)=>a-b);
 }
 const b=evidence.before,recent=evidence.recent?.rows||[],byBoat=new Map(recent.map(x=>[x.boat,x]));
 return [avg,local].map((p,i)=>{
  const ex=applyVerifiedExhibitionAdjustment(p.rankedScores,b?.exhibition);
  const scoringStart=yellowManualStartForScoring(formation,b?.start);
  const observedStart=yellowStartValid(scoringStart);
  const st=applyVerifiedStartAdjustment(ex.rankedScores,observedStart?scoringStart:null,base.raceCard?.statsByBoat||[]);
  const substituted=st.averageSTSubstitutions?.length||0,scored=6-(st.excludedBoats?.length||0);
  const startBasis=!st.applied?'none':!observedStart||substituted===scored?'averageST':substituted?'exhibitionAndAverageST':'exhibitionST';
  const rankedScores=st.rankedScores.map(x=>({...x,score:x.score+(byBoat.has(x.boat)?Math.round(byBoat.get(x.boat).counts[0]/byBoat.get(x.boat).runs*1000)/100:0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
  return {rankedScores,firstPlaceBonus:p.firstPlaceBonus===18?18:0,before:ex.applied||yellowStartValid(b?.start),startBasis,scoringVersion:'yellow_avg_st_fallback_v1',beforeComplete:ex.applied&&b?.exhibition?.verified===true&&!(ex.excludedBoats||[]).length&&st.applied&&!(st.excludedBoats||[]).length&&yellowStartValid(b?.start)&&b?.weather?.verified===true,exhibitionApplied:ex.applied,startApplied:st.applied,weatherAvailable:b?.weather?.verified===true,recent:recent.length>0,recentCount:recent.length,localFallback:localFallback&&i===1||nationalFallbackBoats.length>0,nationalFallbackBoats};
 });
}
async function yellowFallbackBase(date,venue,race){
 if(date!==new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,''))return null;
 try{
  const official=await fetchOfficialRacers(date,venue,race,{interactive:true}),base=buildMorningRaceInputs(date,venue,race,official),capturedAt=new Date().toISOString();
  if(!base.ready||!yellowScoresValid(base.rankedScores)||!(Date.parse(capturedAt)<Date.parse(base.deadlineAt)))return null;
  const predictedOrder=base.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);
  const row={...base,capturedAt,predictedOrder,averageMorning:{...rankTrifectaCandidates(base.rankedScores),rankedScores:base.rankedScores,predictedOrder,capturedAt},localMorning:base.localMorning?{...base.localMorning,capturedAt}:null,raceCard:{racers:official.racers,statsByBoat:official.statsByBoat},baseSource:'official_fallback'};
  return validSavedMorningRecord(row,date)?row:null;
 }catch{return null;}
}

const yellowInternalEnvironments = new WeakSet();
// Optional Access gate for a separately configured public environment.
// The existing isolated preview remains unchanged until explicitly enabled.
const axisAccessInternal = Symbol('axis-access-internal');
// Stage 1: legacy administrator UI and its narrowly scoped core read endpoints.
// This list does not grant access: the public worker must first verify role=admin.
export const AXIS_PUBLIC_LEGACY_ADMIN_GET = Object.freeze(['/','/index.html','/api/official/active-venues','/api/official/racers-only','/api/official/race-data','/api/official/beforeinfo','/api/official/result','/api/predict/selected-race','/api/predict/independent-methods','/api/morning/venues','/api/morning/snapshot','/api/daily/verified-venue-screen','/api/research/race-review','/api/research/archive-inventory','/api/research/morning-recovery','/api/research/before-archive','/api/research/morning-boat-one-audit','/api/research/rank-audit','/api/research/rank-audit-windows','/api/research/result-archive','/api/research/yellow-daily-summary','/api/makulabo/heatmap','/api/morning/race-predictions']);
const AXIS_TERMS_VERSION='2026-12-05-draft-3';
const AXIS_PLANS=Object.freeze({day:{days:1},week:{days:7},month:{days:30}});
function axisTermsPage(expired=false,trial=false){
 const content=expired?(trial?'24時間のお試し利用が終了しました。':'利用期間が終了しました。')+' ご利用いただきありがとうございました。継続利用をご希望の方は、ThreadsのDMにてAXIS運営事務局までお問い合わせください。':'利用前に以下の条件をご確認ください。';
 return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6 利用案内</title><body style="font:1rem system-ui;line-height:1.65;max-width:680px;margin:auto;padding:20px;background:#0b1424;color:#e5f0ff"><h1 style="color:#70c8ff">AXIS 6</h1><p>'+content+'</p><h2>AXIS 6 利用契約・同意事項（案）</h2><p>運営：AXIS ／ 問い合わせ：AXIS運営事務局（ThreadsのDM）</p><p>20歳以上限定。統計分析は参考情報であり、的中・利益・損失回復を保証しません。舟券購入は自己判断で、生活費や借入金の使用、損失を追う購入は避けてください。</p><p>無料体験は初回利用から24時間。自動課金・自動更新なし。継続利用は管理者の承認制です。利用者都合の中止・未利用・不的中は原則返金なし。ただし法令上必要な返金は行います。緊急時等は予告なく停止・廃止することがあります。未提供期間は法令に従い対応します。</p><h2>個人情報の取扱い（案）</h2><p>メールアドレス、同意日時・規約版、利用期限、管理者承認履歴を認証、契約管理、不正防止および問い合わせ対応に使用します。重複試用防止用ブラウザ識別情報は90日間の照合に使用します。認証・保管にはCloudflareのサービスを利用します。法令に基づく場合等を除き、目的外の提供を行いません。開示・訂正・削除等の相談は紹介元の管理者へご連絡ください。詳細な運営者情報と保存期間は正式公開前に確定します。</p><h2>禁止事項・権利</h2><p>AXISが権利を有する独自分析情報・画面・プログラムの無断転載、複製、再配布、転売、商用利用は禁止します。登録メールアドレスの利用権限の譲渡・貸与・共有、認証回避、不正アクセスは禁止します。規約違反時は利用停止・契約解除・削除請求等を行うことがあります。悪質な場合は法令に基づき法的措置を検討します。所定期間の利用権の付与であり、所有権・知的財産権は移転しません。本サービスはBOAT RACE公式サービスではなく、外部サービスとの提携を保証しません。</p><p>ギャンブルに問題を感じた場合は利用を中止し、相談窓口へご相談ください。利用停止を希望する場合は管理者へお申し出ください。</p>'+(expired?'':'<form method="post" action="/api/access/consent"><label><input required type="checkbox" name="age" value="yes">20歳以上です</label><br><label><input required type="checkbox" name="terms" value="yes">利用条件・的中非保証を確認し、同意します</label><br><label><input required type="checkbox" name="privacy" value="yes">個人情報の取扱いを確認し、同意します</label><input type="hidden" name="version" value="'+AXIS_TERMS_VERSION+'"><p><button>同意して利用する</button></p></form>')+'<footer>© 2026 AXIS</footer></body></html>',{status:expired?403:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}

function axisSharedRacerCell(value,boat=null){const td=document.createElement('td');td.textContent=value===null||value===undefined||value===''?'未確認':String(value);if(Number.isInteger(boat)&&boat>=1&&boat<=6){td.style.backgroundColor=['#fff','#222','#dc2626','#2563eb','#eab308','#16a34a'][boat-1];td.style.color=boat===1||boat===5?'#111':'#fff';td.style.fontWeight='700';}return td;}
function axisSharedMorningRaceButton(index,name,race){
 const button=document.createElement('button');button.type='button';button.textContent=(index+1)+'位  '+name+' '+race+'R';button.style.cssText='display:block;width:100%;margin:6px 0;padding:7px 9px;text-align:left;min-height:42px;white-space:pre-line;overflow-wrap:anywhere';return button;
}
function axisSharedMorningRaceFrame(status,article=document.createElement('article')){
 const color=({hit:'#4ade80',miss:'#f87171',excluded:'#94a3b8'}[status]||'#ffffff');
 article.style.cssText='box-sizing:border-box;min-width:0;border:3px solid '+color+';border-radius:9px;padding:8px;margin:10px 0;overflow-wrap:anywhere;color:#ffffff';
 return article;
}
function axisSharedMorningOrderText(order,size){return Array.isArray(order)&&order.length===size&&new Set(order).size===size&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?order.join('-'):'未確認';}
function axisSharedMorningActual(info){const order=typeof info.actual==='string'?info.actual.split('-').map(Number):[];return axisSharedMorningOrderText(order,3);}
function axisSharedMorningPayout(value){return Number.isSafeInteger(value)&&value>0?value.toLocaleString('ja-JP')+'円':'未取得';}
function axisSharedMorningVerdict(status){return ({hit:'的中 🎯',miss:'ハズレ',excluded:'集計対象外',upcoming:'締切前',pending:'照合前'}[status]||'照合前');}
function axisSharedMorningDeadline(value,fallback='未確認'){const t=Date.parse(value||'');return Number.isFinite(t)?new Date(t).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}):fallback;}
function axisSharedMorningCategorySummary(rows,statusOf,research=false,g2=false){const counts={hit:0,miss:0};for(const item of rows){const status=statusOf(item);if(status==='hit'||status==='miss')counts[status]++;}const n=counts.hit+counts.miss;const summary=document.createElement('small');summary.style.display='block';summary.textContent=(g2?'朝G2（本命10点＋穴10点）：的中 ':research?'研究10通り：的中 ':'朝の保存方式（新14点／旧12点）：的中 ')+counts.hit+' / 照合 '+n+'R　的中率 '+(n?(100*counts.hit/n).toFixed(1)+'%':'未確認');return summary;}
// Shared morning display boundary: role-specific API authorization remains unchanged.
function axisSharedMorningG2Section(d,names){const g2section=document.createElement('details');const g2head=document.createElement('summary');g2head.textContent='G2 朝イチ暫定着順（検証用） '+(d.morningG2?.length||0)+'R';g2section.append(g2head);const g2note=document.createElement('p');g2note.textContent='M5の朝取得項目のみ。進入は艇番仮定、直前情報なし。独立検証前。';g2section.append(g2note);const grouped=new Map(),counts=new Map();for(const p of d.morningG2||[]){if(!Number.isInteger(p.venue)||p.venue<1||p.venue>24||!Number.isInteger(p.race)||p.race<1||p.race>12)continue;const id=p.venue+':'+p.race;counts.set(id,(counts.get(id)||0)+1);}for(const p of d.morningG2||[]){if(counts.get(p.venue+':'+p.race)!==1||!['match','different'].includes(p.status)||typeof p.actual!=='string'||!Array.isArray(p.order)||p.order.length!==3||new Set(p.order).size!==3||!p.order.every(b=>Number.isInteger(b)&&b>=1&&b<=6))continue;const actual=p.actual.split('-').map(Number);if(actual.length!==3||new Set(actual).size!==3||!actual.every(b=>Number.isInteger(b)&&b>=1&&b<=6)||((p.order.join('-')===p.actual)!==(p.status==='match')))continue;const q=grouped.get(p.venue)||{matched:0,exact:0};q.matched++;q.exact+=+(p.status==='match');grouped.set(p.venue,q);}const summary=document.createElement('details'),summaryHead=document.createElement('summary');summaryHead.textContent='開催場別・上位3着順の完全一致（朝G2）';summary.append(summaryHead);let matched=0,exact=0;for(const q of grouped.values()){matched+=q.matched;exact+=q.exact;}const total=document.createElement('p');total.textContent='全国：一致 '+exact+' / 照合 '+matched+'R'+(matched?' ／ '+(100*exact/matched).toFixed(1)+'%':' ／ 未確認');summary.append(total);for(const [v,q] of [...grouped.entries()].sort((a,b)=>a[0]-b[0])){const line=document.createElement('p');line.textContent=(names[v-1]||v+'場')+'：一致 '+q.exact+' / '+q.matched+'R ／ '+(100*q.exact/q.matched).toFixed(1)+'%';summary.append(line);}g2section.append(summary);for(const p of d.morningG2||[]){const line=document.createElement('p');line.textContent=(names[p.venue-1]||p.venue+'場')+' '+p.race+'R ／ '+axisSharedMorningDeadline(p.deadlineAt)+' ／ G2着順 '+p.order.join('-')+' ／ 実着順 '+axisSharedMorningActual(p)+' ／ '+({match:'一致',different:'不一致',excluded:'集計対象外',upcoming:'締切前',pending:'照合前'}[p.status]||'未確認');g2section.append(line);}return g2section;}
function axisSharedG2CategoryStatus(p,key,display=false){
 if(!['main','upset','chaos'].includes(key)||!p?.g2Saved||!['hit','miss'].includes(p.status))return p?.status==='excluded'?'excluded':p?.status==='upcoming'?'upcoming':'pending';
 const valid=a=>Array.isArray(a)&&a.length===10&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
 if(typeof p.actual!=='string'||!/^[1-6]-[1-6]-[1-6]$/.test(p.actual)||new Set(p.actual.split('-')).size!==3||!valid(p.main)||!valid(p.upset)||new Set([...p.main,...p.upset].map(a=>a.join('-'))).size!==20)return 'pending';
 const m=p.main.some(a=>a.join('-')===p.actual),u=p.upset.some(a=>a.join('-')===p.actual);
 if((m||u)!==(p.status==='hit'))return 'pending';
 return (key==='main'?m:key==='upset'||display?u:!m&&!u)?'hit':'miss';
}
function axisSharedG2CategoryLabel(key,display=false){return ({main:'本命予想レース',upset:'本命以外が来そうなレース',chaos:display?'荒れ予想レース（穴10点）':'荒れ予想レース（従来20点外）'}[key]||'1号艇1着期待度');}
function axisSharedG2CategoryVerdict(p,key,display=false){const status=axisSharedG2CategoryStatus(p,key,display);return (display?({hit:'的中',miss:'ハズレ',excluded:'集計対象外',upcoming:'締切前',pending:'照合前'}[status]):({hit:'分類一致',miss:'分類不一致',excluded:'集計対象外',upcoming:'締切前',pending:'照合前'}[status]));}
function axisSharedG2CategorySummary(rows,key,display=false){const counts={hit:0,miss:0};for(const p of rows){const status=axisSharedG2CategoryStatus(p,key,display);if(status==='hit'||status==='miss')counts[status]++;}const n=counts.hit+counts.miss,el=document.createElement('small');el.style.display='block';el.textContent=(display?(key==='main'?'本命10点':'穴10点'):({main:'本命10点内',upset:'穴10点内',chaos:'20点全不一致'}[key]))+(display?'：的中 ':'：分類一致 ')+counts.hit+' / 照合 '+n+'R ／ '+(display?'的中率 ':'一致率 ')+(n?(100*counts.hit/n).toFixed(1)+'%':'未確認');return el;}
function axisSharedG2DisplayOverall(p){const m=axisSharedG2CategoryStatus(p,'main',true),u=axisSharedG2CategoryStatus(p,'upset',true);return m==='hit'||u==='hit'?'的中 🎯':m==='miss'&&u==='miss'?'ハズレ':axisSharedMorningVerdict(m);}
function axisSharedG2DisplayTickets(p,key){const nl=String.fromCharCode(10);if(!p?.g2Saved)return '朝G2の20点保存未確認';const main='本命10点：'+(p.main?.map(t=>t.join('-')).join('、')||'未確認'),hole='穴10点：'+(p.upset?.map(t=>t.join('-')).join('、')||'未確認');return key==='main'?main:key==='upset'||key==='chaos'?hole:main+nl+hole;}
function axisSharedG2SelectionLabel(method){return ({g2_outside_mass_frozen_v2:'3分類試験・固定保存済み',g2_outside_mass_v2:'3分類試験・未固定',g2_relative_weights_frozen_v1:'旧選定・固定保存済み',g2_relative_weights_v1:'旧相対評価・未固定'}[method]||'従来選定順');}
function axisSharedG2InverseSection(view,names,onSelect,trace=false){
 const selection=trace?view?.g2TraceSelection:view?.g2InverseSelection;
 if(!selection?.categories)return null;
  const section=document.createElement('details'),summary=document.createElement('summary');summary.textContent=trace?'G2＋TRACE 逆算選定・比較試験（朝固定）':'逆算選定・比較試験（朝固定）';section.append(summary);
  const note=document.createElement('p');note.textContent=(trace?'照合済み朝TRACEの独立保存のみ。候補不足は実数表示。':'既存G2の着順・区分は変更なし。')+'逆算重みで別に分類した比較用（未採用・確率保証なし）。対象 '+selection.eligible+'R';section.append(note);
  for(const key of ['main','upset','chaos']){
   const rows=selection.categories[key]||[],group=document.createElement('details'),title=document.createElement('summary');title.textContent=axisSharedG2CategoryLabel(key)+' '+rows.length+'/20R';group.append(title,axisSharedG2CategorySummary(rows,key));
   for(const [i,p] of rows.entries()){
    const button=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),detail=document.createElement('p');button.onclick=()=>onSelect(p,button);const m=p.selectionMetrics;
    detail.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+' ／ '+(trace?'G2＋TRACE':'G2')+'着順 '+axisSharedMorningOrderText(p.order,3)+' ／ 逆算重み 本命 '+(100*m.main).toFixed(1)+' / 穴 '+(100*m.upset).toFixed(1)+' / 20点外 '+(100*Math.max(0,1-m.main-m.upset)).toFixed(1)+' ／ '+axisSharedG2CategoryVerdict(p,key)+' ／ 公式着順 '+axisSharedMorningActual(p)+(trace?' ／ 払戻金 '+axisSharedMorningPayout(p.payout)+String.fromCharCode(10)+'本命 '+p.main.map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'穴 '+p.upset.map(x=>x.join('-')).join('、'):'');const frame=axisSharedMorningRaceFrame(p.status);frame.append(button,detail);group.append(frame);
   }
   section.append(group);
  }
 return section;
}
function axisSharedG2TenVerdict(p,key=p?.tenTrial?.category){
 if(!['main','upset','chaos'].includes(key))return 'unselected';
 if(p?.status==='excluded')return 'excluded';
 const items=key==='chaos'?p?.tenTrial?.chaos:p?.[key];
 const validTriple=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 if(!Array.isArray(items)||items.length!==10||!items.every(validTriple)||new Set(items.map(x=>x.join('-'))).size!==10)return 'pending';
 if(!['hit','miss','match','different'].includes(p?.status)||typeof p.actual!=='string'||!validTriple(p.actual.split('-').map(Number))||p.actual.split('-').map(Number).join('-')!==p.actual)return 'pending';
 return items.some(a=>a.join('-')===p.actual)?'hit':'miss';
}
function axisSharedG2TenTrialSections(view,names,onSelect,before=false){
 const root=document.createDocumentFragment();
 for(const [ten,isTrace] of (before?[[view?.g2BeforeTenRows,false],[view?.g2BeforeTenTraceRows,true]]:[[view?.g2TenTrialRows,false],[view?.g2TenTraceTrialRows,true]])){if(Array.isArray(ten)&&ten.length){const section=document.createElement('details'),title=document.createElement('summary');title.textContent=(before?'G2改・直前保存 ':'')+(isTrace?'TRACE＋':'')+'3方式・各10点 適合選定（研究比較）';section.append(title);section.open=true;const note=document.createElement('p');note.textContent=(before?'締切前の独立保存のみ。朝G2の固定一覧とは別。'+(isTrace?'TRACE選別係数未校正。':''):isTrace?'検証済み朝TRACEのみ。選別係数は非TRACE版を固定流用した感度試験（未校正）。':'朝の締切前保存のみ。従来9時固定60Rの荒れ（本命・穴20点外）とは別の荒れ専用10点。')+'選別対象外 '+ten.filter(p=>!p.tenTrial.category).length+'R／評価対象 '+ten.length+'R。';section.append(note);for(const [key,label] of [['main','本命'],['upset','穴'],['chaos','荒れ専用']]){const rows=ten.filter(p=>p.tenTrial.category===key),g=document.createElement('details'),h=document.createElement('summary');const matched=rows.filter(p=>['hit','miss'].includes(axisSharedG2TenVerdict(p,key))),hit=matched.filter(p=>axisSharedG2TenVerdict(p,key)==='hit');h.textContent=label+' '+rows.length+'R ／ 10点一致 '+hit.length+'/'+matched.length+' '+(matched.length?(100*hit.length/matched.length).toFixed(1)+'%':'—');g.append(h);for(const [i,p] of rows.entries()){const b=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),d=document.createElement('p');b.onclick=()=>onSelect(p,b);d.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';d.textContent='適合 '+label+'10点 ／ 締切 '+axisSharedMorningDeadline(p.deadlineAt)+(before?' ／ 保存 '+axisSharedMorningDeadline(p.savedAt)+' ／ 朝分類 '+({main:'本命',upset:'穴',chaos:'荒れ専用'}[p.morningCategory]||'未選別'):'')+String.fromCharCode(10)+(key==='chaos'?p.tenTrial.chaos:p[key]).map(a=>a.join('-')).join('、')+String.fromCharCode(10)+'公式着順 '+axisSharedMorningActual(p)+' ／ 払戻金 '+axisSharedMorningPayout(p.payout)+' ／ '+({excluded:'対象外',hit:'一致',miss:'不一致',pending:'照合前'}[axisSharedG2TenVerdict(p,key)]||'照合前');const frame=axisSharedMorningRaceFrame(axisSharedG2TenVerdict(p,key));frame.append(b,d);if(!isTrace&&key!=='chaos')axisSharedG2VenueOutline(frame,p.venue,p.deadlineAt,before?'before':'morning',key,p.status);g.append(frame);}section.append(g);}root.append(section);}}
 if(!before&&Array.isArray(view?.g2TenTrialRows)&&view.g2TenTrialRows.length&&!(view?.g2TenTraceTrialRows?.length)){const note=document.createElement('p');note.textContent='TRACE＋3方式：検証済み朝保存なし（非TRACEの予想とは別）';root.append(note);}
 return root;
}
function axisSharedG2BeforeTenSection(view,names,onSelect){
 const root=document.createElement('details'),h=document.createElement('summary'),note=document.createElement('p'),c=view?.g2BeforeTenCoverage;
 h.textContent='G2改・直前全国一覧（独立保存）';root.append(h,note);
 note.textContent=!c||c.status==='unavailable'?'直前保存の取得未確認':c.status==='not_applicable'?'新方式適用日前':c.status==='approval_pending'?'直前情報の公開承認待ち':'朝保存対象 '+c.eligible+'R ／ 直前10点保存 '+c.saved+'R ／ TRACE '+c.traceSaved+'R ／ 直前未保存 '+c.missing+'R ／ 通常直前・検証不合格等 '+c.invalid+'R';
 if(c?.status==='ok'){if(Number.isInteger(c.unifiedSaved)){const p=document.createElement('p');p.textContent='新統合・直前着順保存 '+c.unifiedSaved+'/'+c.eligible+'R';root.append(p);}root.append(axisSharedG2TenTrialSections(view,names,onSelect,true));}
 return root;
}
// Display-only retrospective venue comparison, frozen through 20261213 (same-race saved pairs).
function axisSharedG2VenueReference(venue,deadlineAt,method,category){
 const t=Date.parse(deadlineAt||'');if(!Number.isFinite(t)||t<Date.parse('2026-12-14T00:00:00+09:00')||!Number.isInteger(venue)||!['morning','before'].includes(method)||!['main','upset','chaos'].includes(category))return null;
 // [paired N, morning main, before main, morning upset, before upset]
 const counts={6:[14,5,3,1,2],8:[9,3,3,0,1],11:[11,5,4,4,5],12:[9,1,2,4,4],13:[9,6,6,1,2],15:[10,4,2,2,2],17:[16,9,9,1,1],18:[8,4,3,1,0],19:[10,5,7,1,2],22:[11,4,5,2,1]};
 const a=counts[venue];if(!a||a[0]<8)return null;const main=category==='main',m=a[main?1:3],b=a[main?2:4],own=method==='morning'?m:b,other=method==='morning'?b:m;if(own<=other)return null;
 return {n:a[0],own,other,label:(main?'本命':'穴')+'10点・場別過去比較 '+(method==='morning'?'G2':'G2改')+' '+own+'/'+a[0]+'R ／ '+(method==='morning'?'G2改':'G2')+' '+other+'/'+a[0]+'R（12/12～13・少数参考）'};
}
function axisSharedG2VenueOutline(frame,venue,deadlineAt,method,category,status){
 if(status==='excluded')return;
 const ref=axisSharedG2VenueReference(venue,deadlineAt,method,category);if(!ref)return;
 frame.style.outline='2px solid #60a5fa';frame.style.outlineOffset='2px';
 const small=document.createElement('small');small.style.cssText='display:block;color:#93c5fd;margin:4px 0;overflow-wrap:anywhere';small.textContent='青枠：'+ref.label;frame.append(small);
}
function axisSharedG2UnifiedSection(view,names,onSelect){
 const s=view?.g2UnifiedSelection;if(!s){const c=view?.g2UnifiedCoverage;if(!c)return null;const p=document.createElement('p');p.textContent='新統合予想：'+({not_saved:'固定保存未確認',invalid:'固定保存の検証不一致',unavailable:'保存情報取得不可'}[c.status]||'未確認')+' ／ 朝の新着順保存 '+c.morningSaved+'/'+c.morningBaseline+'R';return p;}
 const root=document.createElement('details'),h=document.createElement('summary'),note=document.createElement('p'),keys=['main','upset','chaos'],labels={main:'本命',upset:'本命以外',chaos:'荒れ'};
 h.textContent='新・統合着順＋レース選定（朝固定・比較試験） '+s.eligible+'R';root.append(h,note);root.open=true;
 note.textContent='旧・新を同一候補から各20Rまで選定。固定 '+axisSharedMorningDeadline(s.savedAt)+'。新着順は逆算モデルによる未校正試験。従来20点は変更なし。荒れ専用10点は別研究。';
 const valid=p=>['hit','miss'].includes(p.status)&&typeof p.actual==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(p.actual)&&new Set(p.actual.split('-')).size===3;
 const old=(p,k)=>k==='main'?p.oldMain:k==='upset'?p.oldUpset:p.oldChaos;
 const hits=(p,a)=>a.some(x=>x.join('-')===p.actual);
 const rate=(n,d)=>n+'/'+d+'R'+(d?' '+(100*n/d).toFixed(1)+'%':'');
 for(const k of keys){
  const a=s.baseline[k]||[],b=s.unified[k]||[],av=a.filter(valid),bv=b.filter(valid),g=document.createElement('details'),title=document.createElement('summary'),sub=document.createElement('p');
  title.textContent=labels[k]+' 新 '+b.length+'/20R';g.append(title,sub);g.open=k==='main';
  sub.textContent='旧選定・旧10点 '+rate(av.filter(p=>hits(p,old(p,k))).length,av.length)+' ／ 新選定・新10点 '+rate(bv.filter(p=>hits(p,p.unifiedOrders[k])).length,bv.length)+' ／ 同じ新選定Rの旧10点 '+rate(bv.filter(p=>hits(p,old(p,k))).length,bv.length);
  if(k==='chaos')sub.textContent+='（荒れ専用10点の比較。現行表示の穴10点・🎯とは別）';
  for(const [i,p] of b.entries()){
   const frame=axisSharedMorningRaceFrame(p.status==='excluded'?'excluded':valid(p)?hits(p,p.unifiedOrders[k])?'hit':'miss':p.status),btn=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),d=document.createElement('p');btn.onclick=()=>onSelect(p,btn);d.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
   d.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+String.fromCharCode(10)+'新10点：'+p.unifiedOrders[k].map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'旧10点：'+old(p,k).map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'実着順 '+axisSharedMorningActual(p)+' ／ 払戻 '+axisSharedMorningPayout(p.payout);frame.append(btn,d);g.append(frame);
  }root.append(g);
 }return root;
}
function axisSharedG2MorningSelection(data,names,onSelect){
 const root=document.createElement('section'),view=data?.g2MorningView||data,head=document.createElement('h3'),note=document.createElement('p');
 head.textContent='朝イチ G2 保存予想';root.append(head,note);const legend=document.createElement('small');legend.textContent='レース枠・的中率：本命は本命10点、穴・荒れは穴10点。緑＝的中／赤＝ハズレ／白＝照合前／灰＝集計対象外。青の外枠＝開催場別10点の過去比較（少数参考、的中保証なし）。🎯は本命・穴の合計20点に含まれる場合のみ。';root.append(legend);
 const unified=axisSharedG2UnifiedSection(view,names,onSelect);if(unified)root.append(unified);
 const categories=view?.g2Categories;
 if(!categories){note.textContent='朝G2選定データ未確認';return root;}
 note.textContent=axisSharedG2SelectionLabel(view.g2SelectionMethod)+' ／ 本命 '+(categories.main?.length||0)+'/20R ／ 穴 '+(categories.upset?.length||0)+'/20R ／ 荒れ '+(categories.chaos?.length||0)+'/20R ／ 20点保存 '+(view.g2SavedCount||0)+'R・着順のみ保存 '+(view.g2OrderOnlyCount||0)+'R';
 for(const [key,label] of [['main','本命'],['upset','穴'],['chaos','荒れ'],['boatOne','1号艇1着期待度']]){
  const rows=key==='boatOne'?(view.g2BoatOne||[]):(categories[key]||[]),section=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent=axisSharedG2CategoryLabel(key,true)+' '+rows.length+'/20R';section.append(summary);section.open=key==='main';
  if(key!=='boatOne')section.append(axisSharedG2CategorySummary(rows,key,true));
  for(const [i,p] of rows.entries()){
   if(!Number.isInteger(p.venue)||p.venue<1||p.venue>24||!Number.isInteger(p.race)||p.race<1||p.race>12)continue;
   const button=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),detail=document.createElement('p'),nl=String.fromCharCode(10);
   button.onclick=()=>onSelect(p,button);detail.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;margin:4px 0 12px';
   detail.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+' ／ '+(key==='boatOne'?axisSharedG2DisplayOverall(p):(key==='main'?'本命10点':'穴10点')+'：'+axisSharedG2CategoryVerdict(p,key,true)+' ／ 20点：'+axisSharedG2DisplayOverall(p))+nl+'評価点順：'+axisSharedMorningOrderText(p.predictedOrder,6)+nl+'予想着順：'+axisSharedMorningOrderText(p.g2PredictedOrder,6)+nl+axisSharedG2DisplayTickets(p,key)+nl+'公式着順：'+axisSharedMorningActual(p)+' ／ 払戻金：'+axisSharedMorningPayout(p.payout)+(p.exclusionReason?nl+'除外理由：'+p.exclusionReason:'');
   const frame=axisSharedMorningRaceFrame(key==='boatOne'?p.status:axisSharedG2CategoryStatus(p,key,true));frame.append(button,detail);if(p.g2Saved&&key!=='boatOne')axisSharedG2VenueOutline(frame,p.venue,p.deadlineAt,'morning',key,p.status);section.append(frame);
  }
  root.append(section);
 }
 const supplement=view.g2Supplement;
 if(['reference_only','fixed_supplement'].includes(supplement?.status)){
  const section=document.createElement('details'),summary=document.createElement('summary'),note=document.createElement('p'),keys=['main','upset','chaos'],labels={main:'本命',upset:'穴',chaos:'荒れ'};
  const count=keys.reduce((n,k)=>n+(supplement.categories[k]?.length||0),0);
  const fixed=supplement.status==='fixed_supplement';summary.textContent=(fixed?'当日G2補填・別枠保存 ':'当日補填候補（G2参考・未保存） ')+count+'R';section.append(summary);section.open=true;
  note.textContent=fixed?'朝イチとは別に締切前固定保存済み。朝イチの的中率には加えません。保存時刻 '+axisSharedMorningDeadline(supplement.savedAt):'朝イチ実績には追加しません。締切前の検証済み補完出走表のみ。表示時点の候補で、固定保存・的中率集計の対象外です。';section.append(note);
  for(const k of keys){
   const rows=supplement.categories[k]||[],h=document.createElement('h4');h.textContent=labels[k]+' '+rows.length+'/'+supplement.shortfall[k]+'R';section.append(h);
   for(const [i,p] of rows.entries()){if(!fixed&&Date.parse(p.deadlineAt)<=Date.now())continue;const button=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),detail=document.createElement('p'),nl=String.fromCharCode(10);button.onclick=()=>onSelect(p,button);detail.style.whiteSpace='pre-wrap';detail.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+nl+(fixed?'当日補填・保存済み':'補完候補・未保存')+nl+'予想着順：'+axisSharedMorningOrderText(p.g2PredictedOrder,6)+nl+'本命10点：'+p.main.map(t=>t.join('-')).join('、')+nl+'穴10点：'+p.upset.map(t=>t.join('-')).join('、');const frame=axisSharedMorningRaceFrame(p.status);frame.append(button,detail);section.append(frame);}
  }
  root.append(section);
 }
 root.append(axisSharedG2TenTrialSections(view,names,onSelect),axisSharedG2BeforeTenSection(view,names,onSelect));
 const inverse=axisSharedG2InverseSection(view,names,onSelect);if(inverse)root.append(inverse);const trace=axisSharedG2InverseSection(view,names,onSelect,true);if(trace)root.append(trace);
 return root;
}
function axisIndividualFitFrame(frame,label,cutoff,now=Date.now()){
 if(!frame)return;
 frame.querySelector('[data-individual-fit]')?.remove();
 frame.style.borderColor='#ffffff';
 if(!label||!Number.isFinite(cutoff)||now>=cutoff)return;
 frame.style.borderColor='#60a5fa';
 const note=document.createElement('small');note.dataset.individualFit='1';note.style.cssText='display:block;color:#93c5fd;margin:5px 0;overflow-wrap:anywhere';note.textContent=label;frame.append(note);
 setTimeout(()=>{if(note.parentNode===frame){note.remove();frame.style.borderColor='#ffffff';}},Math.max(0,Math.min(2147483647,cutoff-now)));
}
function axisIndividualG2Reference(data,p,key,now=Date.now()){
 if(!['g2Comparison','g2BeforeReference'].includes(key)||p?.status==='excluded'||p?.interactiveReference||p?.referenceRecalculation||p?.manualCourseApplied||p?.motorPolicy||p?.stPolicy||p?.extensionVersion!=='g2_order_20_v1'||p?.main?.length!==10||p?.upset?.length!==10)return null;
 const cutoff=Date.parse(data?.deadlineAt||data?.g2Comparison?.deadlineAt||p.deadlineAt||'');
 if(!Number.isFinite(cutoff)||now>=cutoff||data?.closed===true||data?.manualEntry)return null;
 if(key==='g2BeforeReference'&&p.frozenBefore!==true)return null;
 const category=p.tenTrial?.category;if(!['main','upset'].includes(category))return null;
 const ref=axisSharedG2VenueReference(Number(data?.venue??data?.g2Comparison?.venue),new Date(cutoff).toISOString(),key==='g2Comparison'?'morning':'before',category);
 return ref?{cutoff,label:'開催場・レース分類の参考適合：'+ref.label+'／今回の分類 '+(category==='main'?'本命':'穴')}:null;
}
function axisSharedG2Cards(host,data){
 if(!host)return;
 const methods=[['G2','g2Comparison','#ffffff'],['G2改','g2BeforeReference','#ffffff'],['G2改・風波試験','g2WeatherTrial','#a78bfa'],['G2改・統合試験','g2IntegratedTrial','#a78bfa'],['G2＋TRACE','g2Trace','#ffffff'],['G2改＋TRACE','g2BeforeTrace','#ffffff']];
 for(const [name,key,color] of methods){
  const p=data?.[key],card=document.createElement('article'),h=document.createElement('h3');card.style.cssText='flex:0 0 calc((100% - 8px)/2);min-width:0;box-sizing:border-box;padding:7px 5px;border:2px solid '+color+';border-radius:8px;scroll-snap-align:start;overflow-wrap:anywhere';h.textContent=name;card.append(h);
  const line=t=>{const el=document.createElement('p');el.style.cssText='margin:6px 0;white-space:pre-wrap';el.textContent=t;card.append(el);};
  if(!Array.isArray(p?.order)||p.order.length!==3){line(!data?'レース選択後に表示':key==='g2Comparison'?'朝イチG2保存なし':key==='g2BeforeReference'?(Number.isFinite(Date.parse(data.deadlineAt||data.g2Comparison?.deadlineAt||''))&&Date.parse(data.deadlineAt||data.g2Comparison?.deadlineAt)-Date.now()>900000?'締切15分前から直前反映（開始 '+new Date(Date.parse(data.deadlineAt||data.g2Comparison?.deadlineAt)-900000).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'})+'）':'照合済み締切前展示・進入データ待ち'):key==='g2WeatherTrial'?'締切前の風波試験保存なし':key==='g2IntegratedTrial'?'締切前の統合試験保存なし':key==='g2Trace'||key==='g2BeforeTrace'?'朝の照合済み6艇TRACE・締切前保存なし':'方式未実装');host.append(card);continue;}
  line(p.interactiveReference?(key==='g2Comparison'?'個別予想・未保存（朝イチ実績対象外）':'個別予想・直前反映・未保存'):p.weatherTrial||p.integratedTrial?'研究比較用・締切前保存（現行G2改とは別、未採用）':p.frozenBefore?'G2改・締切前独立保存済み':p.referenceRecalculation?'未保存の参考再計算・展示タイム／進入反映':'朝イチ保存済み（暫定）');if(p.interactiveReference&&p.referenceInputSource==='verified_archived_card')line('保存済み公式出走表を使用・参考再計算時点の予想');if(p.manualCourseApplied)line('手動進入反映済み・S/D独立補正なし');if(p.integratedTrial&&p.trialCoverage){const c=p.trialCoverage;line('数値展示ST '+c.numericST+'/6・チルト '+c.tilt+'/6・S/D '+(c.verifiedStyles?'確認済':'補正なし')+'・場別 '+(c.venueApplied?'試験補正あり':'補正なし')+'・風向補正なし');}
  if(['g2Comparison','g2BeforeReference'].includes(key)){const m=p.selectionMetrics;if(m?.version==='g2_relative_weights_v1'&&[m.main,m.upset].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&m.main+m.upset<=1+1e-12){const fmt=v=>(100*v).toFixed(1);line('3分類相対指標（確率ではない）'+String.fromCharCode(10)+'本命 '+fmt(m.main)+' ／ 本命以外 '+fmt(m.upset)+' ／ 20点外 '+fmt(Math.max(0,1-m.main-m.upset)));}}
  if(p.traceTrial){line('TRACE着順別補正・比較試験（未採用）');if(p.traceCapturedAt)line('朝TRACE取得 '+axisSharedMorningDeadline(p.traceCapturedAt));const m=p.traceInverseMetrics;if(m&&[m.main,m.upset].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&m.main+m.upset<=1+1e-12)line('TRACE逆算適合度（相対重み） 本命 '+(100*m.main).toFixed(1)+' ／ 穴 '+(100*m.upset).toFixed(1)+' ／ 20点外 '+(100*Math.max(0,1-m.main-m.upset)).toFixed(1));}
  if(['g2Comparison','g2BeforeReference'].includes(key)&&p.inverseSelectionMetrics){const m=p.inverseSelectionMetrics;if(m.version==='g2_relative_weights_v1'&&[m.main,m.upset].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&m.main+m.upset<=1+1e-12)line('逆算適合度・比較試験（未採用）'+String.fromCharCode(10)+'本命 '+(100*m.main).toFixed(1)+' ／ 穴 '+(100*m.upset).toFixed(1)+' ／ 20点外 '+(100*Math.max(0,1-m.main-m.upset)).toFixed(1));}
  if(p.motorPolicy==='race_motor_omitted_v1'&&Array.isArray(p.motorOmittedBoats))line('モーター情報不足（'+p.motorOmittedBoats.join('・')+'号艇）：6艇ともモーター評価除外・試験方式');
  if(p.stPolicy==='adjacent_st_omitted_v1'&&Array.isArray(p.stOmittedBoats))line('平均ST不明（'+p.stOmittedBoats.join('・')+'号艇）：関連ST差補正除外・試験方式');
  if(key==='g2BeforeReference'&&p.frozenBefore&&p.timedClass?.version==='g2_timed_reference_grid_v1'){const c=p.timedClass,labels={main:'本命',upset:'本命以外',chaos:'荒れ'},name=x=>labels[x?.category]||'分類保留';line('個別3分類試験（朝9時選定とは別）'+String.fromCharCode(10)+'朝G2 '+name(c.morning)+' → G2改 '+name(c.before)+String.fromCharCode(10)+'相対指標の過去分布順位：'+c.morning.rank+' → '+c.before.rank+'（確率ではない）');if(p.hit&&p.status!=='excluded'){const actual=p.hit.main?'main':p.hit.upset?'upset':'chaos';line('直前分類照合：'+(!c.before.category?'分類保留':c.before.category===actual?'分類一致':'分類不一致'));}}
  line('評価点順：'+(p.evaluationOrder?.join(' → ')||'未保存'));
  line('予想着順（1〜3着）：'+p.order.join(' → '));
  if(p.predictedOrder?.length===6)line('4〜6着（暫定）：'+p.predictedOrder.slice(3).join(' → '));
  else if(p.referenceExtension){line('参考再計算（未保存）');line('参考評価点順：'+p.referenceExtension.evaluationOrder.join(' → '));line('参考予想着順：'+p.referenceExtension.predictedOrder.join(' → '));}
  if(p.main?.length===10&&p.upset?.length===10){const t=p.tenTrial,lists=[['本命',p.main,'main'],['穴',p.upset,'upset']];if(t?.chaos?.length===10){lists.push(['荒れ専用',t.chaos,'chaos']);line((t.version==='g2_ten_trace_sensitivity_v1'?'TRACE感度試験（選別未校正）・':'3方式比較・')+({main:'本命適合',upset:'穴適合',chaos:'荒れ適合'}[t.category]||'選別対象外'));}for(const [label,items,category] of lists){line(label+' 10点'+(t?.category===category?'（適合）':''));const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;font-size:clamp(11px,3.1vw,15px)';if(t?.category===category)grid.style.cssText+=';border:1px solid #94a3b8;border-radius:6px;padding:4px';for(const item of items){const el=document.createElement('span');el.style.cssText='padding:2px;text-align:center;border:1px solid #64748b;border-radius:4px;white-space:nowrap';el.textContent=item.join('-');grid.append(el);}card.append(grid);}}else line('10＋10：未保存');
  line('公式着順：'+(p.actual||'未確認'));
  line((p.referenceRecalculation?'参考照合：':'従来20点の結果：')+(p.status==='excluded'?'集計対象外':p.hit?(p.hit.main?'🎯 本命':p.hit.upset?'🎯 穴':'不的中'):p.actual?(p.status==='match'?'3着順一致（20点未照合）':p.status==='different'?'3着順不一致（20点未照合）':'照合前'):'照合前'));
  if(p.tenTrial?.chaos?.length===10){const k=p.tenTrial.category,v=axisSharedG2TenVerdict(p,k),label={main:'本命',upset:'穴',chaos:'荒れ専用'}[k];line('適合10点の結果：'+(label?label+' ／ ':'')+({hit:'🎯 一致',miss:'不一致',excluded:'集計対象外',pending:'照合前',unselected:'選別対象外'}[v]||'照合前'));}
  line('公式払戻金：'+(Number.isFinite(p.payout)?p.payout.toLocaleString('ja-JP')+'円':'未取得'));
  const fit=axisIndividualG2Reference(data,p,key);if(fit)axisIndividualFitFrame(card,fit.label,fit.cutoff);
  host.append(card);
 }
}
// Member-only pilot: no client prediction logic and no upstream requests.
function axisLegacyBrandHeader(adminLinks=false){return "<header aria-label=\"AXIS 6\" style=\"display:flex;align-items:center;gap:12px;padding:12px 4px 14px;border-bottom:1px solid #354760;margin-bottom:10px\"><svg width=\"52\" height=\"52\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" style=\"flex:none\"><rect x=\"1\" y=\"1\" width=\"62\" height=\"62\" rx=\"14\" fill=\"#17253b\" stroke=\"#4590c8\"/><path d=\"M9 47 L24 15 L39 47 M15 35 H33\" stroke=\"#72c8ff\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M53 16 C39 16 36 29 36 38 C36 51 55 51 55 39 C55 29 43 28 37 35\" stroke=\"#e5f0ff\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\"/></svg><div><h1 style=\"margin:0;letter-spacing:.12em;font-size:1.65rem\">AXIS 6</h1><small style=\"letter-spacing:.08em;color:#72c8ff\">RACE ANALYTICS SYSTEM</small></div></header>" .replace('</header>',adminLinks?"<a id=\"axisAdminAccessLink\" href=\"/admin/access\" hidden style=\"margin-left:auto;color:#72c8ff;padding:10px\">利用者管理</a><a id=\"axisAdminCommonLink\" href=\"/app\" hidden style=\"color:#72c8ff;padding:10px\">共通画面</a></header>":'</header>');}
function axisLegacyRaceSelect(kind){return kind==='venue'?"<select id=\"venue\"><option value=\"\">競艇場を選択</option><option value=\"1\">桐生</option><option value=\"2\">戸田</option><option value=\"3\">江戸川</option><option value=\"4\">平和島</option><option value=\"5\">多摩川</option><option value=\"6\">浜名湖</option><option value=\"7\">蒲郡</option><option value=\"8\">常滑</option><option value=\"9\">津</option><option value=\"10\">三国</option><option value=\"11\">びわこ</option><option value=\"12\">住之江</option><option value=\"13\">尼崎</option><option value=\"14\">鳴門</option><option value=\"15\">丸亀</option><option value=\"16\">児島</option><option value=\"17\">宮島</option><option value=\"18\">徳山</option><option value=\"19\">下関</option><option value=\"20\">若松</option><option value=\"21\">芦屋</option><option value=\"22\">福岡</option><option value=\"23\">唐津</option><option value=\"24\">大村</option></select>":"<select id=\"race\"><option value=\"\">レースを選択</option><option value=\"1\">1R</option><option value=\"2\">2R</option><option value=\"3\">3R</option><option value=\"4\">4R</option><option value=\"5\">5R</option><option value=\"6\">6R</option><option value=\"7\">7R</option><option value=\"8\">8R</option><option value=\"9\">9R</option><option value=\"10\">10R</option><option value=\"11\">11R</option><option value=\"12\">12R</option></select>";}
function axisLegacyVenueRatePanel(member=false){return "<aside id=\"gVenueRates\" aria-label=\"開催場別G方式の過去検証\" style=\"min-width:0;border:1px solid #64748b;border-radius:8px;padding:7px;background:#101c2e;font-size:12px;line-height:1.45\"><strong id=\"gVenueTitle\">G方式・開催場別的中率</strong>"+(member?"<div id=\"memberVenueRates\" role=\"status\" aria-live=\"polite\">開催場を選択してください</div><button type=\"button\" id=\"memberVenueRefresh\" style=\"margin:3px 0;padding:5px;font-size:11px\">実績を取得</button><small style=\"font-size:10px;display:block\">締切前保存・結果照合済みの公式情報方式の実績のみ<br>緑：全国平均超／白：平均±3pt／黄：平均未満（±3pt外）</small></aside>":"<div id=\"gVenueValues\" aria-live=\"polite\" style=\"display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 6px;margin:5px 0\"></div><div id=\"gVenueSample\">開催場を選択してください</div><div style=\"margin-top:6px;border-top:1px solid #354760;padding-top:6px\"><strong>保存予想の実績（前3日）</strong><div id=\"gVenueLive\" role=\"status\">開催場を選択してください</div><div style=\"border-top:1px solid #354760;margin-top:6px;padding-top:6px\"><strong>直前予想・独自統計なし（前3日）</strong><div id=\"gVenueOfficial\" role=\"status\">開催場を選択してください</div></div><button type=\"button\" id=\"gVenueLiveRefresh\" style=\"margin:3px 0;padding:5px;font-size:11px\">実績を取得</button></div><div style=\"border-top:1px solid #354760;margin-top:6px;padding-top:6px\"><strong>公開版と共通の保存実績</strong><div id=\"gVenueCommon\" role=\"status\">開催場を選択してください</div></div><small style=\"font-size:10px;display:block\">過去参考値：11/29～12/03・朝評価点再計算（652R）<br>緑：平均超／白：平均±3pt／黄：平均未満（±3pt外）</small></aside>");}
function axisRenderSharedVenueRates(box,data,selected){
 if(!box)return;
 box.replaceChildren();
 if(!selected){box.textContent='開催場を選択してください';return;}
 if(!data){box.textContent='集計確認中';return;}
 const rate=(q,k,den='matched')=>Number.isSafeInteger(q?.[den])&&q[den]>0&&Number.isSafeInteger(q[k])&&q[k]>=0&&q[k]<=q[den]?(100*q[k]/q[den]).toFixed(1)+'%':'—';
 const line=(root,t,strong=false)=>{const p=document.createElement(strong?'strong':'div');p.textContent=t;p.style.cssText=strong?'display:block;margin:5px 0 2px':'margin:2px 0';root.append(p);};
 const section=(title,g,metrics)=>{if(!g)return;const el=document.createElement('div');el.style.cssText='border-top:1px solid #354760;margin-top:5px;padding-top:4px';line(el,title,true);for(const [label,row,nation] of [['当日',g.selectedDay?.venues?.[selected],g.selectedDay?.nation],['前3日',g.venues?.[selected],g.nation]]){line(el,label+'（場／全国）',true);for(const [name,k,den] of metrics){line(el,name+' '+rate(row,k,den)+'／'+rate(nation,k,den));}}box.append(el);};
 section('G2 朝・3着順一致',data.g2,[['一致','exact','matched']]);
 section('G2／G2改 保存的中率',data.g2Frozen,[['朝G2 20点','morningEitherHits','matched'],['G2改 20点','eitherHits','matched']]);
 section('G2改 参考・3着順一致',data.g2Before,[['朝G2','morningExact','matched'],['G2改','exact','matched']]);
 if(data.g2TraceRates){
  const el=document.createElement('details'),head=document.createElement('summary');head.textContent='TRACE 4方式・同一対象比較';el.append(head);
  for(const [label,row,nation] of [['当日',data.g2TraceRates.selectedDay?.venues?.[selected],data.g2TraceRates.selectedDay?.nation],['前3日',data.g2TraceRates.venues?.[selected],data.g2TraceRates.nation]]){
   line(el,label+'（場／全国）',true);line(el,'照合 '+(row?.matched??'—')+'／'+(nation?.matched??'—')+'R');
   for(const [name,key] of [['G2','morning'],['G2改','before'],['G2＋TRACE','morningTrace'],['G2改＋TRACE','beforeTrace']]){
    const pack=q=>q?{...q[key],matched:q.matched}:null,a=pack(row),b=pack(nation);
    line(el,name,true);for(const [label,k] of [['1着','first'],['2着','second'],['3着','third'],['3着順一致','exact'],['本命10点','mainHits'],['穴10点','upsetHits'],['20点','eitherHits']])line(el,label+' '+rate(a,k)+'／'+rate(b,k));
   }
   line(el,'逆算最大区分変化 '+rate(row,'transitionChanged','transitionMatched')+'／'+rate(nation,'transitionChanged','transitionMatched'));
   if(row?.categoryTen||nation?.categoryTen){
    const block=document.createElement('details'),head=document.createElement('summary');head.textContent='本命・穴・荒れ専用10点 別実績（独立母集団）';block.append(head);
    const metric=b=>b?.matched?b.hits+'/'+b.matched+'R '+(100*b.hits/b.matched).toFixed(1)+'%':'—';
    const categoryROI=b=>b?.payoutMatched?(100*b.returnYen/(1000*b.payoutMatched)).toFixed(1)+'%（'+b.payoutMatched+'R）':'—';
    for(const [key,name] of [['morning','朝G2'],['before','G2改'],['morningTrace','朝G2＋TRACE'],['beforeTrace','G2改＋TRACE']]){
     const a=row?.categoryTen?.[key],b=nation?.categoryTen?.[key];line(block,name,true);
     line(block,'対象 '+(a?.eligible??'—')+'／'+(b?.eligible??'—')+'R・未取得等 '+(a?.unavailable??'—')+'／'+(b?.unavailable??'—')+'R・選別外 '+(a?.unselected??'—')+'／'+(b?.unselected??'—')+'R');
     for(const [k,label] of [['main','本命'],['upset','穴'],['chaos','荒れ専用']]){
      line(block,label+' '+metric(a?.[k])+' ／ '+metric(b?.[k]));
      line(block,'仮想回収率 '+categoryROI(a?.[k])+' ／ '+categoryROI(b?.[k]));
     }
    }
    line(block,'※各10点100円・公式払戻確認済みのみ。');el.append(block);
   }
   if(row?.selectedTen||nation?.selectedTen){
    line(el,'適合10点・同一レース比較（組ごとに対象が異なる）',true);
    const pct=(q,side)=>q?.matched?(100*q[side].hits/q.matched).toFixed(1)+'%':'—';
    const roi=(q,side)=>q?.payoutMatched?(100*q[side].returnYen/(1000*q.payoutMatched)).toFixed(1)+'%':'—';
    for(const [k,label] of [['morningBefore','朝G2 → G2改'],['morningTrace','朝G2 → 朝TRACE'],['beforeTrace','G2改 → G2改TRACE'],['traceBefore','朝TRACE → G2改TRACE']]){
     const a=row?.selectedTen?.[k],b=nation?.selectedTen?.[k];line(el,label,true);
     line(el,'比較 '+(a?.matched??'—')+'/'+(a?.eligible??'—')+'R ／ '+(b?.matched??'—')+'/'+(b?.eligible??'—')+'R');
     line(el,'一致率 '+pct(a,'left')+' → '+pct(a,'right')+' ／ '+pct(b,'left')+' → '+pct(b,'right'));
     line(el,'払戻確認済み '+(a?.payoutMatched??'—')+'／'+(b?.payoutMatched??'—')+'R');
     line(el,'仮想回収率（各10点100円） '+roi(a,'left')+' → '+roi(a,'right')+' ／ '+roi(b,'left')+' → '+roi(b,'right'));
     line(el,'分類変更 '+(a?.changed??'—')+'／'+(b?.changed??'—')+'R');
     const detail=document.createElement('details'),head=document.createElement('summary');head.textContent='分類の移行内訳（双方選別・照合済み）';detail.append(head);
     const labels={main:'本命',upset:'穴',chaos:'荒れ専用'};
     const cell=q=>q?.matched?q.matched+'R・一致 '+q.leftHits+'→'+q.rightHits:'—';
     for(const x of Object.keys(labels))for(const y of Object.keys(labels)){
      const l=a?.transition?.[x]?.[y],r=b?.transition?.[x]?.[y];
      if(l?.matched||r?.matched)line(detail,labels[x]+'→'+labels[y]+' '+cell(l)+' ／ '+cell(r));
     }
     if(!a?.matched&&!b?.matched)line(detail,'比較対象なし');
     el.append(detail);
    }
   }
   line(el,'※最大相対重みの変化。全国20R固定区分とは別。');
  }
  box.append(el);
 }
 if(data.status==='ok'&&data.legacyAvailable!==false)section('従来G＋直前・的中率',data,[['14点','eitherHits','matched']]);
 if(!data.g2&&!data.g2Frozen&&!data.g2Before&&(data.status!=='ok'||data.legacyAvailable===false))line(box,'未取得');
 line(box,'—：照合なし');
}
function axisMemberPage(preview=false,adminCommon=false,publicReadOnly=false){
 let html=String.raw`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6</title><link rel="manifest" href="/axis6.webmanifest"><style>body{background:#0b1424;color:#e5f0ff;font:14px system-ui,sans-serif;max-width:720px;margin:auto;padding:18px}section{background:#17253b;padding:18px;border-radius:14px;margin:14px 0;box-shadow:0 2px 9px #172a4212}h2{font-size:18px;margin:4px 0 8px} @media(max-width:759px){body{padding:8px}section{padding:10px}}p{margin:6px 0}select,button{font:inherit;padding:8px;max-width:100%;margin:4px 0}#venue,#race{width:100%;min-width:0}#memberVenueRates{font-size:12px;overflow-wrap:anywhere}nav{display:flex;gap:5px}nav button{flex:1}button{background:#1768a6;color:white;border:0;border-radius:8px}h1{color:#70c8ff}pre{white-space:pre-wrap;overflow-wrap:anywhere}*{box-sizing:border-box}.member-scroll{overflow-x:auto}.member-table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}.member-table th,.member-table td{padding:7px 5px;text-align:center;border:1px solid #52647c}.member-table th{background:#243650}.member-table th:nth-child(1),.member-table td:nth-child(1){position:sticky;left:0;z-index:1;background:#17253b}.member-table th:nth-child(2),.member-table td:nth-child(2){position:sticky;left:28px;z-index:1;background:#17253b}.member-table th:first-child,.member-table td:first-child{width:28px;min-width:28px;max-width:28px;padding:7px 2px}.member-table th:nth-child(2),.member-table td:nth-child(2){min-width:74px}.member-table th:nth-child(-n+2){background:#243650}.member-table-controls{display:flex;gap:8px;margin:6px 0}.member-table-controls button{flex:1;min-height:44px}.member-panels:focus-visible,.member-scroll:focus-visible{outline:2px solid #70c8ff;outline-offset:2px}.member-panels{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity}.member-panels article{flex:0 0 calc((100% - 8px)/2);min-width:0;border:2px solid #e5e7eb;border-radius:8px;padding:7px 5px;scroll-snap-align:start;overflow-wrap:anywhere}.member-panels article.blue{border-color:#3b82f6}.member-panels article.yellow{border-color:#facc15}.member-picks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;font-size:clamp(11px,3.1vw,15px);white-space:nowrap}.member-picks span{padding:3px;text-align:center;border:1px solid #52647c;border-radius:4px}.member-note{font-size:12px;color:#cbd5e1}.member-morning-card{border:1px solid #52647c;border-radius:8px;padding:7px;margin:8px 0;min-width:0}.member-morning-card p{overflow-wrap:anywhere}.member-morning-card[data-result="hit"]{border-color:#4ade80}.member-morning-card[data-result="miss"]{border-color:#f87171}.member-morning-card[data-result="excluded"]{border-color:#94a3b8}.member-morning-card .member-morning-result{color:#fff}.member-morning-card[data-result="hit"] .member-morning-result{color:#86efac}.member-morning-card[data-result="miss"] .member-morning-result{color:#fca5a5}</style>${axisLegacyBrandHeader(false)}<p id="expiry" role="status"></p><p id="memberRoleNotice" class="member-note">利用権限確認中</p><nav aria-label="共通画面メニュー" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px"><button type="button" onclick="document.getElementById('venue').scrollIntoView()">レース・予想</button><button type="button" onclick="document.getElementById('memberComparisons').scrollIntoView()">予想比較</button><button type="button" onclick="document.getElementById('memberScenario').scrollIntoView()">展開指定</button><button type="button" onclick="document.getElementById('morningMember').scrollIntoView()">朝8時一覧</button></nav><p id="trialRemaining" aria-live="off"></p><section><h2>開催場・レースをまとめて選択</h2><label for="day">開催日</label><input id="day" type="date"><br><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.55fr);gap:8px;align-items:start"><div style="min-width:0"><label for="venue">競艇場</label>${axisLegacyRaceSelect('venue')}</div>${axisLegacyVenueRatePanel(true)}</div><label for="race">レース</label>${axisLegacyRaceSelect('race')}<br><fieldset id="memberFormation" style="min-width:0;padding:8px;margin:6px 0;border:1px solid #64748b;border-radius:8px"><legend>進入・S/D手動設定</legend><div id="memberFormationRows" style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px"></div><small>横ドラッグ、または2艇をタップして交換。S/Dは未選択でも可。締切後は変更不可。</small><p id="memberFormationOrder" class="member-note" style="margin:4px 0"></p><br><button type="button" id="memberResetFormation" style="font-size:13px;padding:8px">初期配置に戻す</button> <button type="button" id="memberApplyFormation" style="font-size:13px;padding:8px">予想に反映</button><p id="memberFormationStatus">未反映</p></fieldset><button id="load" style="width:100%;min-height:44px;font-weight:700">このレースを予想</button><p id="status" role="status"></p><p class="member-note">選手比較表：横に指で動かすか、下のボタンで移動できます。</p><div class="member-table-controls"><button type="button" id="memberTableLeft">◀ 左へ</button><button type="button" id="memberTableRight">右へ ▶</button></div><div id="memberTableScroll" class="member-scroll" role="region" aria-label="出走選手比較表（左右スクロール可能）" tabindex="0"><table class="member-table" aria-label="出走表"><thead><tr><th>艇</th><th>選手</th><th>全国</th><th>当地</th><th>全国<br>2連率%</th><th>全国<br>3連率%</th><th>当地<br>2連率%</th><th>当地<br>3連率%</th><th>モーター<br>2連率%</th><th>モーター<br>3連率%</th><th>平均ST</th><th>展示</th><th>展示ST</th><th>進入</th><th>チルト</th><th>朝評価点</th><th>直前評価点<br>（参考）</th></tr></thead><tbody id="memberRacers"><tr><td colspan="17">レース選択後に表示</td></tr></tbody></table></div><p class="member-note" id="memberEvidence"></p><pre id="out"></pre></section><section id="memberComparisons"><h2>予想比較</h2><p class="member-note">保存予想の反映・振り返り</p><p class="member-note">白枠：通常／場別適合の青枠は照合資料がある方式のみ（参考）</p><p class="member-note">左右にスワイプ、またはボタンで移動</p><div class="member-table-controls"><button type="button" id="memberMethodLeft" aria-controls="memberMethods">◀ 左へ</button><button type="button" id="memberMethodRight" aria-controls="memberMethods">右へ ▶</button></div><div id="memberMethods" class="member-panels" role="region" aria-label="予想方式の横スクロール比較" tabindex="0"><article><h3>G方式</h3><p>レース選択後に表示</p></article><article><h3>G方式＋直前</h3><p>レース選択後に表示</p></article></div></section><section id="memberG2Comparison"><h2>G2系比較（研究用）</h2><p class="member-note">左右にスワイプして比較。保存済みの方式と参考再計算を区別し、未実装の方式は保留します。</p><div class="member-table-controls"><button type="button" id="memberG2Left" aria-controls="memberG2Methods">◀ 左へ</button><button type="button" id="memberG2Right" aria-controls="memberG2Methods">右へ ▶</button></div><div id="memberG2Methods" class="member-panels" role="region" aria-label="G2系研究方式の横スクロール比較" tabindex="0"></div></section><section id="memberScenario" style="padding:12px"><h2 style="font-size:18px;margin:4px 0 8px">展開指定予想</h2><p class="member-note" style="margin:4px 0 8px">複数選択可・指定なしは全艇対象</p><div id="memberScenarioRows"></div><button type="button" id="memberScenarioRun">指定条件で予想</button> <button type="button" id="memberScenarioClear">指定解除</button><p id="memberScenarioStatus" role="status"></p><div id="memberScenarioResult"></div></section><section id="morningMember"><h2>朝8時の全国レース予想ランキング</h2><p id="memberMorningStatus">保存データ確認中</p><p class="member-note">公開版：<a style="color:#72c8ff" href="https://axis6.saumh-sau-288.workers.dev/">AXIS 6 公開版を開く</a></p><button type="button" id="memberMorningRefresh">一覧更新</button><p class="member-note">本命・穴・荒れ各20R／1号艇1着期待度20R。G2の20点保存済み候補のみ表示。候補不足時は実数を表示。</p><div id="memberMorningRows" aria-label="朝8時の全国ランキング"></div></section><p>分析情報は参考情報であり、的中・利益を保証しません。無理な舟券購入はお控えください。</p><footer style="font-size:12px;color:#a9b9ce">AXIS 6は、競艇データを独自に分析し、買い目選びの参考情報を提供するアプリです。開催場別の成績を継続分析し、予想精度の向上を目指しています。<br>運営：AXIS ／ © 2026 AXIS</footer><script>
function __name(target,value){return Object.defineProperty(target,'name',{value,configurable:true});}
const venue=document.getElementById('venue'),race=document.getElementById('race'),out=document.getElementById('out'),status=document.getElementById('status'),expiry=document.getElementById('expiry'),load=document.getElementById('load'),day=document.getElementById('day');day.value=day.max=new Date(Date.now()+9*3600000).toISOString().slice(0,10);let generation=0,authorized=false,stopped=false,sessionDeadline=null,checking=null,loading=false;const remaining=document.getElementById("trialRemaining");const memberTableScroll=document.getElementById('memberTableScroll');for(const [id,direction] of [['memberTableLeft',-1],['memberTableRight',1]])document.getElementById(id).addEventListener('click',()=>memberTableScroll.scrollBy({left:direction*Math.max(120,memberTableScroll.clientWidth-100),behavior:'smooth'}));for(const [hostId,leftId,rightId] of [['memberMethods','memberMethodLeft','memberMethodRight'],['memberG2Methods','memberG2Left','memberG2Right']]){const host=document.getElementById(hostId);for(const [id,direction] of [[leftId,-1],[rightId,1]])document.getElementById(id).addEventListener('click',()=>{const card=host.firstElementChild;host.scrollBy({left:direction*(card?card.getBoundingClientRect().width+8:host.clientWidth),behavior:'smooth'});});}load.disabled=true;status.textContent='利用権限確認中';window.addEventListener('error',()=>{status.textContent='画面処理エラー。再読み込みしてください。';});window.addEventListener('unhandledrejection',()=>{status.textContent='通信または画面処理エラー。再読み込みしてください。';});
const names='桐生 戸田 江戸川 平和島 多摩川 浜名湖 蒲郡 常滑 津 三国 びわこ 住之江 尼崎 鳴門 丸亀 児島 宮島 徳山 下関 若松 芦屋 福岡 唐津 大村'.split(' ');
race.disabled=true;venue.addEventListener('change',()=>{race.value='';race.disabled=!venue.value;});
let memberMorningGeneration=0;
function renderMemberRecovery(host,recovery){
 const section=document.createElement('details'),head=document.createElement('summary'),note=document.createElement('p'),rows=Array.isArray(recovery?.records)?recovery.records:[];
 head.textContent='9時以降の補完予想（朝8時とは別集計） '+rows.length+'R';section.append(head);note.className='member-note';
 note.textContent=recovery?.status==='ok'?'朝8時の保存予想には加えません。結果は公式確認・返還なしの照合のみ。':recovery?.status==='not_saved'?'保存済み補完予想なし':'補完予想は未確認';section.append(note);
 if(recovery?.status==='ok'){
  const summary=document.createElement('p'),matched=rows.filter(x=>x.status==='hit'||x.status==='miss'),hits=matched.filter(x=>x.status==='hit').length;
  summary.className='member-note';summary.textContent='照合 '+matched.length+'R ／ 的中 '+hits+'R ／ 的中率 '+(matched.length?(100*hits/matched.length).toFixed(1)+'%':'未確認');section.append(summary);
  for(const [i,p] of rows.entries()){
   const article=axisSharedMorningRaceFrame(p.status),button=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),detail=document.createElement('p'),nl=String.fromCharCode(10);
   button.onclick=()=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();};
   detail.className='member-note';detail.style.whiteSpace='pre-wrap';detail.textContent='取得 '+axisSharedMorningDeadline(p.capturedAt)+' ／ 締切 '+axisSharedMorningDeadline(p.deadlineAt)+' ／ '+axisSharedMorningVerdict(p.status)+nl+'評価点順 '+axisSharedMorningOrderText(p.predictedOrder,6)+nl+'公式着順 '+axisSharedMorningActual(p)+' ／ 払戻金 '+axisSharedMorningPayout(p.payout)+nl+'本命 '+(p.main?.map(x=>x.join('-')).join('、')||'未確認')+nl+'穴 '+(p.upset?.map(x=>x.join('-')).join('、')||'未確認');
   article.append(button,detail);section.append(article);
  }
 }
 host.append(section);
}
let memberMorningController=null,memberVenueController=null,memberPredictionController=null;
function cancelMemberRequests(){for(const controller of [memberMorningController,memberVenueController,memberPredictionController])controller?.abort();memberPredictionController=null;loading=false;}
async function loadMemberMorning(){
 if(stopped||!authorized)return;
 memberMorningController?.abort();const controller=new AbortController();memberMorningController=controller;
 const token=++memberMorningGeneration,date=day.value.replaceAll('-',''),host=document.getElementById('memberMorningRows'),note=document.getElementById('memberMorningStatus');
 host.replaceChildren();note.textContent='保存済み朝予想を確認中';const started=performance.now();
 try{
  const r=await fetch('/api/member/morning?'+new URLSearchParams({date}),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});
  if(token!==memberMorningGeneration||stopped||!authorized)return;if(memberAccessResponse(r.status))return;const d=await r.json();if(token!==memberMorningGeneration||stopped||!authorized)return;if(!d||typeof d!=='object'||Array.isArray(d))throw Error('invalid_response');if(!r.ok&&(!d.status||d.status==='ok'))throw Error('HTTP '+r.status);if(d.date!==date){note.textContent='選択日と取得情報が一致しません。一覧を更新してください。';return;}
  if(d.status!=='ok'){note.textContent=d.status==='approval_pending'?'この接続先では朝予想を公開していません。公開版URL（axis6.saumh-sau-288.workers.dev）から開き直してください。':d.status==='not_saved'?'保存済み朝予想なし':'保存データ取得不可（'+(d.reason||'再試行してください')+'）';renderMemberRecovery(host,d.recovery);return;}
  const g2View=d.g2Categories&&typeof d.g2Categories==='object';if(g2View){d.categories=d.g2Categories;d.boatOneRanking=d.g2BoatOne||[];d.researchSelection=false;}
  note.textContent=(g2View?'朝G2保存予想（'+axisSharedG2SelectionLabel(d.g2SelectionMethod)+'）：本命 ':'保存済み予想：本命 ')+(d.categories?.main?.length||0)+'/20R ／ 穴 '+(d.categories?.upset?.length||0)+'/20R ／ 荒れ '+(d.categories?.chaos?.length||0)+'/20R ／ 1号艇1着期待度 '+(d.boatOneRanking?.length||0)+'/20R';if(!d.boatOneRanking?.length&&!['main','upset','chaos'].some(k=>d.categories?.[k]?.length))note.textContent=g2View?'朝G2の20点保存済み選定なし。保存済み着順は下のG2暫定着順欄で確認できます。':'照合可能な朝予想がありません（未保存・検証不足）';if(g2View)note.textContent+=' ／ 20点保存 '+(d.g2SavedCount||0)+'R・着順のみ保存 '+(d.g2OrderOnlyCount||0)+'R';
  if(g2View&&['g2_relative_weights_v1','g2_relative_weights_frozen_v1','g2_outside_mass_v2','g2_outside_mass_frozen_v2'].includes(d.g2SelectionMethod))note.textContent+=' ／ G2選定対象 '+d.g2SelectionEligible+'R・相対評価は確率ではありません';
  if(g2View)note.textContent+=' ／ 枠・的中率は本命10点／穴・荒れは穴10点。青外枠は場別過去比較（少数参考）。🎯は合計20点内。';
  note.textContent+='（取得 '+((performance.now()-started)/1000).toFixed(1)+'秒）';
  const renderStarted=performance.now();
  const unified=axisSharedG2UnifiedSection(d,names,p=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();});if(unified)host.append(unified);
  for(const [key,label] of [['main','本命'],['upset','穴'],['chaos','荒れ'],['boatOne','1号艇1着期待度']]){
   const source=key==='boatOne'?d.boatOneRanking:d.categories?.[key],rows=Array.isArray(source)?source:[],section=document.createElement('details'),head=document.createElement('summary');head.textContent=(g2View?axisSharedG2CategoryLabel(key,true):key==='chaos'&&d.researchSelection?'荒れて予想しにくいレース（研究10通り）':label)+' '+rows.length+'/20R';section.append(head);section.open=true;if(key!=='boatOne')section.append(g2View?axisSharedG2CategorySummary(rows,key,true):axisSharedMorningCategorySummary(rows,item=>item.status,key==='chaos'&&!!d.researchSelection,false));if(!rows.length){const empty=document.createElement('p');empty.className='member-note';empty.textContent='締切前の保存・検証済み候補なし';section.append(empty);}
   const renderRows=()=>{
   if(token!==memberMorningGeneration||stopped||!authorized||controller.signal.aborted)return;
   const fragment=document.createDocumentFragment();
   for(const [i,p] of rows.entries()){
    const resultStatus=g2View&&key!=='boatOne'?axisSharedG2CategoryStatus(p,key,true):key==='boatOne'&&!g2View?p.ticketStatus:p.status,article=axisSharedMorningRaceFrame(resultStatus),button=axisSharedMorningRaceButton(i,names[p.venue-1]||p.venue+'場',p.race),info=document.createElement('p');
    button.onclick=()=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();};

     info.className='member-note';info.style.whiteSpace='pre-wrap';if(key==='boatOne'&&!g2View){const nl=String.fromCharCode(10);info.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+' ／ '+(p.status==='win'?'1号艇1着':p.status==='loss'?'1号艇以外1着':p.status==='excluded'?'集計対象外':'結果未確認')+nl+'G方式：'+axisSharedMorningVerdict(p.ticketStatus)+nl+'実着順：'+axisSharedMorningActual(p)+nl+'払戻金：'+axisSharedMorningPayout(p.payout)+nl+'G本命10点：'+(p.main?.map(x=>x.join('-')).join('、')||'保存なし')+nl+'G穴4点：'+(p.upset?.map(x=>x.join('-')).join('、')||'保存なし');}else info.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+' ／ '+axisSharedMorningVerdict(p.status)+String.fromCharCode(10)+'公式着順 '+axisSharedMorningActual(p)+' ／ 払戻金 '+axisSharedMorningPayout(p.payout)+String.fromCharCode(10)+(p.predictionMethod==='axis6_research_frozen_10_v1'?'研究10通り '+(p.main?.map(x=>x.join('-')).join('、')||'未確認'):'本命 '+(p.main?.map(x=>x.join('-')).join('、')||'未確認')+String.fromCharCode(10)+'穴 '+(p.upset?.map(x=>x.join('-')).join('、')||'未確認'));
    if(g2View){const nl=String.fromCharCode(10);info.textContent='締切 '+axisSharedMorningDeadline(p.deadlineAt)+nl+(key==='boatOne'?'':(key==='main'?'本命10点':'穴10点')+'：'+axisSharedG2CategoryVerdict(p,key,true)+nl)+'20点：'+axisSharedG2DisplayOverall(p)+nl+'予想着順（4〜6着は暫定）：'+(p.g2PredictedOrder?.length===6?p.g2PredictedOrder.join(' → '):'未確認')+nl+axisSharedG2DisplayTickets(p,key)+nl+'公式着順 '+axisSharedMorningActual(p)+' ／ 払戻金 '+axisSharedMorningPayout(p.payout)+(p.exclusionReason?nl+'除外理由：'+p.exclusionReason:'');}
    const rank=document.createElement('div');rank.style.cssText='display:flex;align-items:center;gap:3px;margin:4px 0;flex-wrap:nowrap';const researchOrder=p.predictionMethod==='axis6_research_frozen_10_v1';const label=document.createElement('small');label.textContent='評価点順';rank.append(label);
    const order=p.predictedOrder;if(Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){for(const n of order){const b=document.createElement('span');b.textContent=String(n);b.style.cssText='display:inline-block;flex:1;max-width:32px;text-align:center;border:1px solid #888;border-radius:3px;font-weight:700;padding:2px 0';b.style.backgroundColor=['#fff','#222','#dc2626','#2563eb','#facc15','#15803d'][n-1];b.style.color=n===1||n===5?'#111':'#fff';rank.append(b);}}else{const missing=document.createElement('small');missing.textContent='保存順位未確認';rank.append(missing);}
    info.className='member-note';info.style.color='#ffffff';article.append(button,rank,info);if(g2View&&p.g2Saved&&key!=='boatOne')axisSharedG2VenueOutline(article,p.venue,p.deadlineAt,'morning',key,resultStatus);fragment.append(article);
   }
   section.append(fragment);
   };
   // Keep the first category open; defer other card creation until expanded.
   section.open=key==='main';if(section.open)renderRows();else{let rendered=false;section.addEventListener('toggle',()=>{if(section.open&&!rendered){rendered=true;renderRows();}});}
   host.append(section);
  }
  if(g2View)host.append(axisSharedG2BeforeTenSection(d,names,p=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();}));
  if(g2View)host.append(axisSharedG2TenTrialSections(d,names,p=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();}));
  const inverse=axisSharedG2InverseSection(d,names,p=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();});if(inverse)host.append(inverse);
  const trace=axisSharedG2InverseSection(d,names,p=>{if(stopped||!authorized||loading)return;venue.value=String(p.venue);venue.dispatchEvent(new Event('change'));race.value=String(p.race);race.dispatchEvent(new Event('change'));load.scrollIntoView({block:'center'});load.click();},true);if(trace)host.append(trace);
  host.append(axisSharedMorningG2Section(d,names));renderMemberRecovery(host,d.recovery);note.textContent+=' ／ 初期描画 '+((performance.now()-renderStarted)/1000).toFixed(2)+'秒';
 }catch(e){if(token===memberMorningGeneration&&!stopped&&!controller.signal.aborted)note.textContent=e?.name==='TimeoutError'?'朝予想取得がタイムアウトしました':/^HTTP [1-5][0-9]{2}$/.test(e?.message||'')?'朝予想API応答エラー（'+e.message+'）':e?.message==='invalid_response'||e?.name==='SyntaxError'?'朝予想の応答形式が不正です':'保存データを取得できません。再試行してください';}finally{if(memberMorningController===controller)memberMorningController=null;}
}
document.getElementById('memberMorningRefresh').onclick=loadMemberMorning;
let memberVenueData=null,memberVenueGeneration=0,memberVenueRequestedDate=null;
${axisRenderSharedVenueRates.toString()}
function renderMemberVenueRates(){
 for(const option of venue.options)if(option.value)option.textContent=names[Number(option.value)-1];
 axisRenderSharedVenueRates(document.getElementById('memberVenueRates'),memberVenueData,venue.value);
}
async function loadMemberVenueRates(){
 if(stopped||!authorized)return;
 if(!venue.value){memberVenueController?.abort();memberVenueGeneration++;memberVenueRequestedDate=null;memberVenueData=null;renderMemberVenueRates();return;}
 memberVenueRequestedDate=day.value.replaceAll('-','');
 memberVenueController?.abort();const controller=new AbortController();memberVenueController=controller;
 const token=++memberVenueGeneration,date=day.value.replaceAll('-','');memberVenueData=null;renderMemberVenueRates();
 try{const r=await fetch('/api/member/venue-rates?'+new URLSearchParams({date}),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});if(token!==memberVenueGeneration||stopped||!authorized)return;if(memberAccessResponse(r.status))return;if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(token!==memberVenueGeneration||stopped||!authorized)return;if(!d||typeof d!=='object'||Array.isArray(d)||d.date!==date)throw Error('invalid_response');memberVenueData=d;renderMemberVenueRates();}catch(e){if(token===memberVenueGeneration&&!stopped&&!controller.signal.aborted){memberVenueData={status:e?.name==='TimeoutError'?'timeout':'unavailable'};renderMemberVenueRates();const detail=/^HTTP [1-5][0-9]{2}$/.test(e?.message||'')?'（'+e.message+'）':e?.message==='invalid_response'||e?.name==='SyntaxError'?'（応答形式または開催日不一致）':'';if(detail)document.getElementById('memberVenueRates').append(document.createTextNode(detail));}}finally{if(memberVenueController===controller)memberVenueController=null;}
}
document.getElementById('memberVenueRefresh').onclick=()=>{if(authorized&&!stopped&&venue.value)void loadMemberVenueRates();};
let memberManual=null,memberCutoff=null,memberBoats=[1,2,3,4,5,6],memberSD=Array(6).fill(null),memberSelected=-1;
const memberFormation=document.getElementById('memberFormation'),memberFormationRows=document.getElementById('memberFormationRows'),memberFormationStatus=document.getElementById('memberFormationStatus');
const memberFormationColors=['#eee','#222','#dc2626','#2563eb','#eab308','#16a34a'];
function memberFormationChanged(){generation++;memberPredictionController?.abort();memberManual=null;clearMemberMethods();out.textContent='';status.textContent='設定変更・再予想が必要です';memberFormationStatus.textContent='未反映';}
function renderMemberFormation(){
 memberFormationRows.replaceChildren();
 memberBoats.forEach((boat,i)=>{
  const col=document.createElement('div'),label=document.createElement('small'),b=document.createElement('button');col.style.minWidth='0';label.textContent=(i+1)+'コース';label.style.cssText='display:block;text-align:center;font-size:10px;white-space:nowrap';
  b.type='button';b.dataset.memberEntryIndex=String(i);b.textContent=String(boat);b.setAttribute('aria-label',(i+1)+'コース '+boat+'号艇');b.setAttribute('aria-pressed',String(memberSelected===i));b.style.cssText='width:100%;padding:9px 0;margin:3px 0;touch-action:none;font-weight:bold;background:'+memberFormationColors[boat-1]+';color:'+([1,5].includes(boat)?'#111':'#fff')+';outline:'+(memberSelected===i?'2px solid #facc15':'none');
  let start=null;
  b.onpointerdown=e=>{if(memberFormation.disabled||loading)return;start={x:e.clientX,y:e.clientY};b.setPointerCapture(e.pointerId);};
  b.onpointercancel=()=>{start=null;};
  function tap(){if(memberFormation.disabled||loading)return;if(memberSelected<0){memberSelected=i;}else{const j=memberSelected;memberSelected=-1;if(j!==i){[memberBoats[i],memberBoats[j]]=[memberBoats[j],memberBoats[i]];memberFormationChanged();}}renderMemberFormation();}
  b.onpointerup=e=>{if(!start||memberFormation.disabled||loading){start=null;return;}const moved=Math.abs(e.clientX-start.x)>12;start=null;if(moved){const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-member-entry-index]');if(target&&memberFormationRows.contains(target)){const j=Number(target.dataset.memberEntryIndex);if(j!==i){const item=memberBoats.splice(i,1)[0];memberBoats.splice(j,0,item);memberFormationChanged();}}memberSelected=-1;renderMemberFormation();}else tap();};
  b.onclick=e=>{if(e.detail===0)tap();};
  col.append(label,b);
  for(const v of ['S','D']){const t=document.createElement('button');t.type='button';t.textContent=v;t.setAttribute('aria-label',(i+1)+'コース '+v);t.setAttribute('aria-pressed',String(memberSD[i]===v));t.style.cssText='width:100%;padding:5px 0;margin:2px 0;font-size:12px;opacity:'+(memberSD[i]===v?'1':'.45');t.onclick=()=>{if(memberFormation.disabled||loading)return;memberSD[i]=memberSD[i]===v?null:v;memberFormationChanged();renderMemberFormation();};col.append(t);}
  memberFormationRows.append(col);
 });
 const possible=Array.from({length:7},(_,i)=>i).filter(n=>memberSD.every((v,i)=>v===null||v===(i<n?'S':'D')));
 const boundaries=possible.filter(n=>n>0&&n<6).sort((a,b)=>Math.abs(a-3)-Math.abs(b-3)||a-b);
 const k=boundaries[0];
 document.getElementById('memberFormationOrder').textContent='進入 '+memberBoats.join('-')+' ／ '+(!possible.length?'S/Dの並びを確認':k===undefined?'角艇なし':'角艇 '+memberBoats[k]+'号艇（'+(k+1)+'コース・'+(memberSD.every(Boolean)?'確定':'暫定')+'）');
}
function resetMemberFormation(){memberManual=null;memberCutoff=null;memberSelected=-1;memberBoats=[1,2,3,4,5,6];memberSD=Array(6).fill(null);memberFormation.disabled=true;renderMemberFormation();memberFormationStatus.textContent='未反映';}
document.getElementById('memberApplyFormation').onclick=()=>{if(stopped||!authorized||loading||memberFormation.disabled||!Number.isFinite(memberCutoff)||Date.now()>=memberCutoff)return;if(!/^S*D*$/.test(memberSD.filter(Boolean).join(''))){memberFormationStatus.textContent='S/Dの順序を確認してください';return;}memberManual={boats:memberBoats.join('-'),styles:memberSD.map(x=>x||'?').join('')};memberFormationStatus.textContent='反映確認中';load.click();};
document.getElementById('memberResetFormation').onclick=()=>{if(stopped||loading||memberFormation.disabled||!Number.isFinite(memberCutoff)||Date.now()>=memberCutoff)return;const cutoff=memberCutoff;generation++;resetMemberFormation();memberCutoff=cutoff;memberFormation.disabled=!Number.isFinite(cutoff)||Date.now()>=cutoff;clearMemberMethods();out.textContent='';status.textContent='手動設定解除・再予想が必要です';};
renderMemberFormation();
function enumerateScenarioOrders(fixed){
 if(!Array.isArray(fixed)||fixed.length!==3||!fixed.every(x=>Array.isArray(x)&&new Set(x).size===x.length&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6)))return null;
 const orders=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  const order=[a,b,c];
  if(new Set(order).size===3&&fixed.every((x,i)=>!x.length||x.includes(order[i])))orders.push(order);
 }
 return orders;
}
function rankScenarioCombinations(rows,fixed){
 const six=Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
 if(!six)return {ready:false,reason:'scores'};
 const orders=enumerateScenarioOrders(fixed);
 if(!orders)return {ready:false,reason:'invalid'};
 if(!fixed.some(x=>x.length)||!orders.length)return {ready:false,reason:'conditions'};
 const scores=new Map(rows.map(x=>[x.boat,x.score]));
 const combinations=orders.map(order=>({order,strength:scores.get(order[0])*.56+scores.get(order[1])*.29+scores.get(order[2])*.15}));
 combinations.sort((a,b)=>b.strength-a.strength||a.order.join('').localeCompare(b.order.join('')));
 const main=combinations.slice(0,6).map(x=>x.order);
 const used=new Set(main.map(x=>x.join('-')));
 const remaining=combinations.filter(x=>!used.has(x.order.join('-')));
 // Under a fixed inner winner the usual outer-winner definition cannot apply.
 // Prefer outer winners if allowed, then remaining ranked combinations.
 const alternatives=[...remaining.filter(x=>x.order[0]>=4),...remaining.filter(x=>x.order[0]<4)];
 return {ready:true,total:combinations.length,main,upset:alternatives.slice(0,6).map(x=>x.order)};
}
let memberScenarioScores=null,memberScenarioData=null;
const scenarioRows=document.getElementById('memberScenarioRows'),scenarioStatus=document.getElementById('memberScenarioStatus'),scenarioResult=document.getElementById('memberScenarioResult'),scenarioChecks=[[],[],[]];
for(let i=0;i<3;i++){const row=document.createElement('div'),label=document.createElement('strong');label.textContent=(i+1)+'着 ';row.style.cssText='display:grid;grid-template-columns:2.1em repeat(6,minmax(0,1fr));align-items:center;gap:3px;margin:5px 0';label.style.cssText='font-size:13px;white-space:nowrap';row.append(label);for(let n=1;n<=6;n++){const wrap=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=String(n);input.setAttribute('aria-label',(i+1)+'着 '+n+'号艇');wrap.style.cssText='display:flex;align-items:center;justify-content:center;gap:2px;padding:5px 0;min-width:0;min-height:34px;font-size:13px;border:1px solid #64748b;border-radius:4px;white-space:nowrap';input.style.cssText='width:12px;height:12px;margin:0;flex:none';wrap.style.background=['#fff','#222','#dc2626','#2563eb','#eab308','#16a34a'][n-1];wrap.style.color=[1,5].includes(n)?'#111':'#fff';input.onchange=()=>{scenarioResult.replaceChildren();scenarioStatus.textContent='条件変更・未計算';};wrap.append(input,String(n));row.append(wrap);scenarioChecks[i].push(input);}scenarioRows.append(row);}
function clearMemberScenario(){memberScenarioScores=null;memberScenarioData=null;scenarioResult.replaceChildren();scenarioStatus.textContent='レース予想取得後に利用できます';}
document.getElementById('memberScenarioClear').onclick=()=>{scenarioChecks.flat().forEach(x=>x.checked=false);scenarioResult.replaceChildren();scenarioStatus.textContent='指定解除';};
document.getElementById('memberScenarioRun').onclick=()=>{
 if(stopped||!authorized||loading)return;
 scenarioResult.replaceChildren();
 const fixed=scenarioChecks.map(xs=>xs.filter(x=>x.checked).map(x=>Number(x.value)));
 if(!fixed.some(x=>x.length)){scenarioStatus.textContent='1～3着のいずれかを指定してください';return;}
 if(!enumerateScenarioOrders(fixed)?.length){scenarioStatus.textContent='成立する組み合わせがありません';return;}
 const d2=memberScenarioData,source=d2?.g2BeforeReference||d2?.g2Comparison,orders=source?.scenarioOrders;
 const valid=Array.isArray(orders)&&orders.length===120&&orders.every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6))&&new Set(orders.map(x=>x.join('-'))).size===120;
 if(!valid){scenarioStatus.textContent='G2・G2改の展開評価未取得。先にレース予想を取得してください。';return;}
 const matched=orders.filter(x=>fixed.every((f,i)=>!f.length||f.includes(x[i]))),main=matched.slice(0,10),upset=matched.slice(10,20);
 const picks={ready:true,total:matched.length,main,upset};
 scenarioStatus.textContent='条件内 '+picks.total+'通り／'+(d2.g2BeforeReference?'G2改':'G2')+'参考予想（指定条件内の評価順）';
 for(const [label,items] of [['本命',picks.main],['穴・別候補',picks.upset]]){const h=document.createElement('p'),grid=document.createElement('div');h.textContent=label+' '+items.length+'点';grid.className='member-picks';for(const item of items){const el=document.createElement('span');el.textContent=item.join('-');grid.append(el);}scenarioResult.append(h,grid);}
 const p=document.createElement('p');p.className='member-note';const actual=source?.actual,excluded=source?.status==='excluded'||d2?.excluded===true;const hit=actual&&[...picks.main,...picks.upset].some(x=>x.join('-')===actual);p.textContent='公式着順：'+(actual||'未確認')+' ／ '+(excluded?'集計対象外':actual?(hit?'参考照合：的中':'参考照合：不的中'):'照合前')+' ／ 払戻金：'+(Number.isFinite(source?.payout)?source.payout.toLocaleString('ja-JP')+'円':'未取得');scenarioResult.append(p);
};
function clearMemberMethods(){clearMemberScenario();const host=document.getElementById('memberMethods');host.replaceChildren();host.scrollLeft=0;for(const [name,color] of [['G方式',''],['G方式＋直前','']]){const article=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p');article.className=color;h.textContent=name;p.textContent='レース選択後に表示';article.append(h,p);host.append(article);}const researchHost=document.getElementById("memberG2Methods");researchHost.replaceChildren();researchHost.scrollLeft=0;axisSharedG2Cards(researchHost,null);const racersBody=document.getElementById('memberRacers');racersBody.replaceChildren();const emptyRow=document.createElement('tr'),emptyCell=document.createElement('td');emptyCell.colSpan=17;emptyCell.textContent='レース選択後に表示';emptyRow.append(emptyCell);racersBody.append(emptyRow);document.getElementById('memberTableScroll').scrollLeft=0;document.getElementById('memberEvidence').textContent='';}
function renderMemberRacers(d){const body=document.getElementById('memberRacers');body.replaceChildren();const metric=(x,n=2)=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(n):'未確認';for(const b of Array.isArray(d.racers)?d.racers:[]){const tr=document.createElement('tr');const values=[b.boat,b.name||'—',metric(b.national),metric(b.local),metric(b.nationalSecond),metric(b.nationalThird),metric(b.localSecond),metric(b.localThird),metric(b.motor),metric(b.motorThird),metric(b.averageST),metric(b.exhibitionTime),typeof b.exhibitionST==='string'?b.exhibitionST:metric(b.exhibitionST),b.course??'未確認',typeof b.tilt==='number'&&Number.isFinite(b.tilt)?b.tilt.toFixed(1):'未確認',metric(b.morningScore??(d.racerScoreSource==='morning_saved'?b.score:null),1),metric(b.beforeScore??(d.reviewOnly?b.score:null),1)];values.forEach((v,i)=>{const td=axisSharedRacerCell(v,i===0?b.boat:null);tr.append(td);});body.append(tr);}document.getElementById('memberEvidence').textContent=d.racerScoreSource==='morning_saved'?'朝評価点：保存値 ／ 直前評価点：展示・ST補正の保存済み参考値（予想への反映とは別） ／ 直前情報：締切前の保存値のみ':'展示 '+(d.exhibition?'反映':'未反映')+' ／ ST '+(d.st?'反映':'未反映')+' ／ 進入 '+(d.course?'確認済':'未確認')+' ／ 風波 '+(d.weather?'取得済':'未取得');const w=d.weatherValues;document.getElementById('memberEvidence').textContent+=' ／ 風速 '+(w?(Number.isFinite(w.windSpeed)?metric(w.windSpeed,1)+'m/s':'未確認'):'未確認')+' ／ 波高 '+(w?(Number.isFinite(w.waveHeight)?metric(w.waveHeight,0)+'cm':'未確認'):'未確認')+' ／ 風向 '+(w?.windDirection||'未確認');}
${axisSharedRacerCell.toString()}
${axisSharedMorningRaceButton.toString()}
${axisSharedMorningRaceFrame.toString()}
${axisSharedMorningOrderText.toString()}
${axisSharedMorningActual.toString()}
${axisSharedMorningPayout.toString()}
${axisSharedMorningVerdict.toString()}
${axisSharedMorningDeadline.toString()}
${axisSharedMorningCategorySummary.toString()}
${axisSharedG2UnifiedSection.toString()}
${axisSharedG2CategoryStatus.toString()}
${axisSharedG2CategoryLabel.toString()}
${axisSharedG2CategoryVerdict.toString()}
${axisSharedG2CategorySummary.toString()}
${axisSharedG2DisplayOverall.toString()}
${axisSharedG2DisplayTickets.toString()}
${axisSharedG2InverseSection.toString()}
${axisSharedG2TenVerdict.toString()}
${axisSharedG2TenTrialSections.toString()}
${axisSharedG2BeforeTenSection.toString()}
${axisSharedG2SelectionLabel.toString()}
${axisSharedMorningG2Section.toString()}
${axisSharedG2VenueReference.toString()}
${axisSharedG2VenueOutline.toString()}
${axisIndividualFitFrame.toString()}
${axisIndividualG2Reference.toString()}
${axisSharedG2Cards.toString()}
function renderMemberMethods(d){const host=document.getElementById('memberMethods');host.replaceChildren();host.scrollLeft=0;for(const [name,method,color] of [['G方式',d.morning,''],['G方式＋直前',d.plus,'']]){const panel=document.createElement('article'),h=document.createElement('h3');panel.className=color;h.textContent=name;panel.append(h);if(method&&Array.isArray(method.main)&&Array.isArray(method.upset)){const rank=document.createElement('p');rank.className='member-note';const order=method.predictedOrder;rank.textContent='評価点順：';if(Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){order.forEach((n,i)=>{if(i)rank.append(' → ');const chip=document.createElement('span');chip.textContent=String(n);chip.style.cssText='display:inline-block;min-width:20px;text-align:center;border-radius:3px;padding:2px 3px;font-weight:bold;border:1px solid #64748b';chip.style.background=['#fff','#222','#dc2626','#2563eb','#eab308','#16a34a'][n-1];chip.style.color=[1,5].includes(n)?'#111':'#fff';rank.append(chip);});}else rank.append('未取得');panel.append(rank);if(name==='G方式＋直前'){const detail=document.createElement('p');detail.className='member-note';detail.style.whiteSpace='pre-wrap';const entry=method.entryOrder,valid=Array.isArray(entry)&&entry.length===6&&new Set(entry).size===6&&entry.every(n=>Number.isInteger(n)&&n>=1&&n<=6)&&['manual','official_exhibition'].includes(method.entrySource);const styles=method.entryStyles;detail.textContent=(method.referenceRecalculation?'参考再計算の進入：':'保存時の進入：')+(valid?entry.join('-')+(method.entrySource==='manual'?'（手動）':'（展示）'):'未確認')+String.fromCharCode(10)+'S/D：'+(valid&&Array.isArray(styles)&&styles.length===6&&styles.every(x=>x===null||x==='S'||x==='D')?styles.map(x=>x||'?').join(' / '):'未確認');const k=method.kado,f=method.kadoFollower,linked=valid&&entry.indexOf(k)>=1&&entry.indexOf(k)<5&&entry[entry.indexOf(k)+1]===f&&['confirmed','provisional_course4'].includes(method.kadoBasis);detail.textContent+=String.fromCharCode(10)+'角艇補正：'+(linked?k+'号艇（'+(method.kadoBasis==='confirmed'?'確認':'暫定')+'）':'なし・未確認')+String.fromCharCode(10)+'連動艇：'+(linked?f+'号艇':'なし・未確認')+String.fromCharCode(10)+'展開：'+(linked?k+'号艇の攻めに'+f+'号艇が連動する想定（研究補正）':'連動補正なし・未確認');panel.append(detail);}if(name==='G2'){const q=document.createElement('p');q.textContent='予想着順（4〜6着は暫定）：'+(method.predictedOrder?.join('-')||'未保存');panel.append(q);}if(method.unsavedMorning||method.referenceRecalculation){const n=document.createElement('p');n.className='member-note';n.textContent='未保存の参考再計算';panel.append(n);}for(const [label,items] of [['本命',method.main],['穴',method.upset]]){const title=document.createElement('p'),grid=document.createElement('div');title.textContent=label+' '+items.length+'点';grid.className='member-picks';for(const item of items){const span=document.createElement('span');span.textContent=item.join('-');grid.append(span);}panel.append(title,grid);}const result=document.createElement('p');result.className='member-note';result.style.whiteSpace='pre-wrap';const hit=method.hit&&(method.hit.main||method.hit.upset);const verdict=d.excluded||d.outcome==='excluded'?'集計対象外':d.actual&&method.hit?(hit?'🎯 的中':'不的中'):'照合前';result.textContent='公式着順：'+(d.actual||'未確認')+String.fromCharCode(10)+((d.reviewOnly&&d.closed)||method.referenceRecalculation?'参考照合：':'結果：')+verdict+String.fromCharCode(10)+'公式払戻金：'+(Number.isFinite(d.payout)?d.payout.toLocaleString('ja-JP')+'円':'未取得');panel.append(result);}else{const p=document.createElement('p');p.textContent='利用できる情報なし';panel.append(p);}host.append(panel);}const researchHost=document.getElementById("memberG2Methods");researchHost.replaceChildren();researchHost.scrollLeft=0;axisSharedG2Cards(researchHost,d);}function stopMember(message){cancelMemberRequests();const menu=document.getElementById('memberAdminMenu');if(menu)menu.hidden=true;document.getElementById('memberRoleNotice').textContent='利用停止';clearMemberMethods();memberFormation.disabled=true;memberManual=null;stopped=true;authorized=false;memberVenueGeneration++;memberMorningGeneration++;document.getElementById('memberMorningRows').replaceChildren();document.getElementById('memberMorningStatus').textContent='利用停止';memberVenueData=null;renderMemberVenueRates();generation++;out.textContent='';load.disabled=true;status.textContent=message;remaining.textContent='';}
// Read-only refresh of a selected, already loaded race during the final 15 minutes.
function memberG2RefreshEligible(state,now){
 return state.authorized&&!state.stopped&&!state.loading&&!state.hidden&&!state.manual&&!state.frozen&&state.today===state.date&&!!state.venue&&!!state.race&&state.loadedDate===state.date&&Number(state.loadedVenue)===Number(state.venue)&&Number(state.loadedRace)===Number(state.race)&&Number.isFinite(state.cutoff)&&state.cutoff>now&&state.cutoff-now<=900000;
}
let memberG2RefreshBusy=false,memberG2LastReference=null;
async function refreshMemberG2(){
 const current=memberScenarioData,date=day.value.replaceAll('-',''),v=venue.value,r=race.value,cutoff=Date.parse(current?.g2Comparison?.deadlineAt||'');
 const eligible=()=>memberG2RefreshEligible({authorized,stopped,loading,hidden:document.hidden,manual:!!memberManual,frozen:!!memberScenarioData?.g2BeforeReference?.frozenBefore,today:new Date(Date.now()+9*3600000).toISOString().slice(0,10).replaceAll('-',''),date:day.value.replaceAll('-',''),venue:venue.value,race:race.value,loadedDate:memberScenarioData?.date,loadedVenue:memberScenarioData?.venue,loadedRace:memberScenarioData?.race,cutoff:Date.parse(memberScenarioData?.g2Comparison?.deadlineAt||'')},Date.now());
 if(memberG2RefreshBusy||!eligible())return;
 const token=generation,reference=current.g2Comparison?.interactiveReference===true&&!current.g2BeforeReference;
 if(reference&&memberG2LastReference?.generation===token&&Date.now()-memberG2LastReference.at<120000)return;
 if(reference)memberG2LastReference={generation:token,at:Date.now()};
 memberG2RefreshBusy=true;
 try{
  const response=await fetch('/api/member/saved?'+new URLSearchParams({date,venue:v,race:r,...(reference?{}:{g2Only:'1'})}),{cache:'no-store',signal:AbortSignal.timeout(reference?40000:8000)});
  if(token!==generation||!eligible()||memberScenarioData!==current)return;
  if(memberAccessResponse(response.status))return;
  if(!response.ok)return;
  const data=await response.json(),p=data?.g2BeforeReference;
  if(token!==generation||!eligible()||memberScenarioData!==current||data.date!==date||Number(data.venue)!==Number(v)||Number(data.race)!==Number(r)||data.g2Comparison?.deadlineAt!==current.g2Comparison.deadlineAt||Date.now()>=cutoff)return;
  const referenceOk=reference&&data.closed!==true&&data.g2Comparison?.interactiveReference===true&&p?.interactiveReference===true&&p.referenceRecalculation===true&&p.deadlineAt===current.g2Comparison.deadlineAt&&p.actual===null&&p.hit===null&&p.payout===null;
  if(p?.frozenBefore!==true&&!referenceOk)return;
  const valid=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
  if(p.main?.length!==10||p.upset?.length!==10||![...p.main,...p.upset].every(valid)||new Set([...p.main,...p.upset].map(x=>x.join('-'))).size!==20)return;
  if(referenceOk&&(!valid(data.g2Comparison.order)||data.g2Comparison.main?.length!==10||data.g2Comparison.upset?.length!==10||![...data.g2Comparison.main,...data.g2Comparison.upset].every(valid)||new Set([...data.g2Comparison.main,...data.g2Comparison.upset].map(x=>x.join('-'))).size!==20))return;
  memberScenarioData={...current,g2Comparison:data.g2Comparison,g2BeforeReference:p,g2WeatherTrial:data.g2WeatherTrial||null,g2IntegratedTrial:data.g2IntegratedTrial||null};
  if(referenceOk&&data.ready===true&&data.racers?.length===6){renderMemberRacers(data);}
  const host=document.getElementById('memberG2Methods');host.replaceChildren();axisSharedG2Cards(host,memberScenarioData);
  scenarioResult.replaceChildren();scenarioStatus.textContent=p.scenarioOrders?.length===120?'G2改更新済み・着順を指定してください':'G2改の展開評価未取得';
  const nl=String.fromCharCode(10),line=(name,q)=>name+'：'+(q?.main?.length===10&&q?.upset?.length===10?'本命 10点 '+q.main.map(x=>x.join('-')).join('、')+nl+'穴 10点 '+q.upset.map(x=>x.join('-')).join('、'):'未取得');
  out.textContent=(referenceOk?'G2改・締切前参考再計算へ自動更新（未保存）':'G2改・締切前独立保存へ自動更新')+nl+'締切 '+new Date(cutoff).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'})+nl+line(referenceOk?'G2（参考再計算）':'G2（朝イチ）',data.g2Comparison)+nl+line(referenceOk?'G2改（参考再計算）':'G2改（保存済み）',p)+nl+'公式着順：照合前';
  status.textContent=referenceOk?'G2改の直前参考予想を自動反映しました（未保存）':'G2改の締切前保存を自動反映しました';
 }catch{}finally{memberG2RefreshBusy=false;}
}
function memberTick(){if(memberCutoff!==null&&Date.now()>=memberCutoff){memberFormation.disabled=true;memberManual=null;}if(stopped||sessionDeadline===null)return;if(performance.now()>=sessionDeadline){stopMember('24時間のお試し利用が終了しました。管理者へご相談ください。');return;}const n=Math.ceil((sessionDeadline-performance.now())/1000);remaining.textContent='お試し残り時間 '+[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');}
let memberAuthRetry=false;
function suspendMemberAuth(){if(stopped)return;cancelMemberRequests();const menu=document.getElementById('memberAdminMenu');if(menu)menu.hidden=true;document.getElementById('memberRoleNotice').textContent='利用権限再確認中';memberAuthRetry=true;authorized=false;memberVenueGeneration++;memberMorningGeneration++;generation++;clearMemberMethods();memberFormation.disabled=true;memberManual=null;out.textContent='';load.disabled=true;memberVenueData=null;renderMemberVenueRates();document.getElementById('memberMorningRows').replaceChildren();document.getElementById('memberMorningStatus').textContent='認証通信を再確認中';status.textContent='認証通信が一時的に不安定です。自動で再確認します。';}
// Never allow protected actions after a failed authentication response.
function memberAccessResponse(code){
 if(code===401){suspendMemberAuth();status.textContent='認証セッションを再確認中（401）。復旧しない場合は画面を再読み込みしてください。';return true;}
 if(code===403){stopMember('利用権限が確認できません（403）。利用期限・管理者設定をご確認ください。');return true;}
 return false;
}
async function session(){if(stopped)return false;if(checking)return checking;checking=(async()=>{for(let attempt=0;attempt<3;attempt++){if(stopped)return false;try{const r=await fetch('/api/access/session',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(stopped)return false;if(r.status===403){memberAccessResponse(403);return false;}if(r.status===401){memberAccessResponse(401);if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));continue;}if(!r.ok)throw Error('session_unavailable');const d=await r.json();if(stopped)return false;if(d.authenticated!==true||d.role!==${JSON.stringify(adminCommon?'admin':'member')}||(d.expiresAt!==null&&(!Number.isSafeInteger(d.expiresAt)||!Number.isSafeInteger(d.serverNow)))){stopMember('利用権限を確認できません。');return false;}const recover=memberAuthRetry;sessionDeadline=d.expiresAt===null?null:performance.now()+Math.max(0,d.expiresAt-d.serverNow);expiry.textContent=d.expiresAt?'利用期限 '+new Date(d.expiresAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'利用中';authorized=true;document.getElementById('memberRoleNotice').textContent=d.role==='admin'?'管理者モード：共通予想画面（共有保存・研究管理は管理者メニュー）':'利用者モード：個別予想・参考再計算（共有データの変更なし）';const adminMenu=document.getElementById('memberAdminMenu');if(adminMenu)adminMenu.hidden=d.role!=='admin';memberTick();if(stopped)return false;memberAuthRetry=false;memberFormation.disabled=loading||day.value<day.max||!Number.isFinite(memberCutoff)||Date.now()>=memberCutoff;load.disabled=loading;if(recover){status.textContent='認証が復旧しました。必要に応じて再予想してください。';void loadMemberVenueRates();void loadMemberMorning();}return true;}catch{if(stopped)return false;suspendMemberAuth();if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}}return false;})();try{return await checking;}finally{checking=null;}}
load.onclick=async()=>{if(!venue.value||!race.value){status.textContent='開催場とレースを選択してください。';return;}if(stopped){status.textContent='利用権限を再確認するため画面を更新してください。';return;}if(loading){status.textContent='予想取得中です。';return;}loading=true;const g=++generation,controller=new AbortController(),started=performance.now();memberPredictionController=controller;status.textContent='予想ボタン受付・利用権限確認中';load.disabled=true;let cardPending=Promise.resolve(false);try{clearMemberMethods();out.textContent='';memberCutoff=null;memberFormation.disabled=true;if(!await session()||g!==generation||stopped||!authorized)return;status.textContent='公式情報取得中（出走表・展示・結果）';let fullArrived=false;const cardParams=new URLSearchParams({date:day.value.replaceAll('-',''),venue:venue.value,race:race.value,cardOnly:'1'});cardPending=!memberManual?(async()=>{try{const response=await fetch('/api/member/saved?'+cardParams,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])});if(!response.ok)return;const card=await response.json();if(fullArrived||g!==generation||stopped||!authorized||controller.signal.aborted||card?.ready!==true||card.cardOnly!==true||card.date!==day.value.replaceAll('-','')||Number(card.venue)!==Number(venue.value)||Number(card.race)!==Number(race.value)||card.racers?.length!==6)return;renderMemberRacers(card);document.getElementById('memberEvidence').textContent=(card.cardSource==='recovery'?'9時以降の補完出走表':'保存済み公式出走表')+'（暫定表示・公式更新中）';return true;}catch{}return false;})():Promise.resolve(false);const r=await fetch('/api/member/saved?'+new URLSearchParams({date:day.value.replaceAll('-',''),venue:venue.value,race:race.value,...(memberManual||{})}),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40000)])});if(g!==generation||stopped||!authorized)return;status.textContent='予想応答確認中（HTTP '+r.status+'）';if(memberAccessResponse(r.status))return;let d;try{d=await r.json();}catch{throw Error('member_response_invalid');}if(!d||typeof d!=='object'||Array.isArray(d))throw Error('member_response_invalid');if(!r.ok&&!d.reason)throw Error('HTTP '+r.status);if(g!==generation||stopped||!authorized)return;fullArrived=d.ready===true||d.racers?.length===6;if(!d.ready){if(d.racers?.length===6&&d.date===day.value.replaceAll('-','')&&Number(d.venue)===Number(venue.value)&&Number(d.race)===Number(race.value))renderMemberRacers(d);else await cardPending;}if(g!==generation||stopped||!authorized)return;memberCutoff=null;memberTick();if(stopped)return;if(!d.ready&&d.g2Comparison){if(d.date!==day.value.replaceAll('-','')||Number(d.venue)!==Number(venue.value)||Number(d.race)!==Number(race.value))throw Error('race_identity_mismatch');memberScenarioData=d;scenarioStatus.textContent=(d.g2BeforeReference||d.g2Comparison)?.scenarioOrders?.length===120?'着順を指定してください（保存済み情報）':'G2展開評価未取得';const host=document.getElementById('memberG2Methods');host.replaceChildren();axisSharedG2Cards(host,d);const p=d.g2Comparison;const valid=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);out.textContent='G2（朝イチ保存済み）：'+(p?.main?.length===10&&p?.upset?.length===10&&[...p.main,...p.upset].every(valid)&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===20?String.fromCharCode(10)+'本命 10点 '+p.main.map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'穴 10点 '+p.upset.map(x=>x.join('-')).join('、'):'10＋10 未取得')+String.fromCharCode(10)+'G2改：'+(d.g2BeforeReference?.main?.length===10&&d.g2BeforeReference?.upset?.length===10&&[...d.g2BeforeReference.main,...d.g2BeforeReference.upset].every(valid)&&new Set([...d.g2BeforeReference.main,...d.g2BeforeReference.upset].map(x=>x.join('-'))).size===20?(d.g2BeforeReference.frozenBefore?'締切前保存済み':'参考再計算')+String.fromCharCode(10)+'本命 10点 '+d.g2BeforeReference.main.map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'穴 10点 '+d.g2BeforeReference.upset.map(x=>x.join('-')).join('、'):'未取得');}if(d.reason==='manual_deadline_closed'){memberManual=null;memberCutoff=Date.now();memberFormation.disabled=true;memberFormationStatus.textContent='締切済み・手動設定不可';status.textContent='締切済みです。通常予想で振り返りできます。';return;}status.textContent=d.ready?(d.reviewOnly?(d.closed?'終了レース・参考再計算（実績集計対象外）':'公式情報による予想'):'保存済み情報'):({'official_timeout':'公式情報の取得がタイムアウトしました。再試行してください。','official_six_boat_stats_unverified':'公式出走表の6艇データを確認できません。開催日・開催場をご確認ください。','invalid_or_missing_morning_metrics':'公式勝率・モーター情報が不足しています。','prediction_model_unavailable':'評価点から予想を作成できません。','official_fetch_failed':'公式サイトとの通信に失敗しました。'}[d.reason]||'公式情報取得不可（'+String(d.reason||'未確認')+'）');if(d.ready){if(!Array.isArray(d.main)||!Array.isArray(d.upset)||![...d.main,...d.upset].every(x=>Array.isArray(x)&&x.length===3))throw Error('member_response_invalid');if(d.date!==day.value.replaceAll('-','')||Number(d.venue)!==Number(venue.value)||Number(d.race)!==Number(race.value))throw Error('race_identity_mismatch');memberCutoff=Date.parse(d.deadlineAt||'');if(d.closed===true)memberCutoff=Date.now();if(!Number.isFinite(memberCutoff))memberCutoff=null;memberFormation.disabled=day.value<day.max||!Number.isFinite(memberCutoff)||Date.now()>=memberCutoff;memberFormationStatus.textContent=d.manualApplied?(memberSD.every(Boolean)?'手動進入・S/D反映済み':'手動進入反映済み・S/D一部または未確認'):'未反映';memberScenarioScores=Array.isArray(d.scenarioScores)?d.scenarioScores:null;memberScenarioData=d;scenarioStatus.textContent=(d.g2BeforeReference||d.g2Comparison)?.scenarioOrders?.length===120?'着順を指定してください':'G2展開評価未取得';renderMemberRacers(d);renderMemberMethods(d);out.textContent='開催日 '+d.date+' / 締切 '+(d.deadlineAt?new Date(d.deadlineAt).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}):'未確認') +String.fromCharCode(10)+[['G2',d.g2Comparison],['G2改',d.g2BeforeReference]].map(([name,p])=>{const valid=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);return name+'：'+(p?.main?.length===10&&p?.upset?.length===10&&[...p.main,...p.upset].every(valid)&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===20?(p.referenceRecalculation?'参考再計算':'保存済み')+String.fromCharCode(10)+'本命 10点 '+p.main.map(x=>x.join('-')).join('、')+String.fromCharCode(10)+'穴 10点 '+p.upset.map(x=>x.join('-')).join('、'):'10＋10 未取得');}).join(String.fromCharCode(10))+String.fromCharCode(10)+'公式着順：'+(d.actual||'未確認')+String.fromCharCode(10)+(d.reviewOnly&&d.closed?'参考照合：':'結果：')+'方式別の結果は各比較欄で確認'+String.fromCharCode(10)+'公式三連単払戻金：'+(Number.isFinite(d.payout)?d.payout.toLocaleString('ja-JP')+'円':'未取得')+(d.exclusionReason?String.fromCharCode(10)+'除外理由：'+d.exclusionReason:'');}}catch(e){if(g===generation&&!stopped&&!controller.signal.aborted)await cardPending;if(g===generation&&!stopped)status.textContent=e?.name==='TimeoutError'?'予想取得がタイムアウトしました。再試行してください。':e?.message==='member_response_invalid'?'予想サーバーの応答形式を確認できません。画面を更新して再試行してください。':e?.message==='race_identity_mismatch'?'選択レースと取得情報が一致しません。再試行してください。' :/^HTTP [1-5][0-9]{2}$/.test(e?.message||'')?'予想API応答エラー（'+e.message+'）':e?.name==='TypeError'?'予想通信または画面処理エラー（TypeError）':e?.name==='ReferenceError'?'予想画面処理エラー（ReferenceError'+(/^[A-Za-z_$][A-Za-z0-9_$]* is not defined$/.test(e.message||'')?'：'+e.message.split(' ')[0]:'')+'）':'情報取得エラー（'+(['Error','AbortError','SyntaxError'].includes(e?.name)?e.name:'unknown')+'）。再試行してください。';}finally{if(memberPredictionController!==controller)return;memberPredictionController=null;if(g===generation&&!stopped&&!controller.signal.aborted)status.textContent+='（処理 '+((performance.now()-started)/1000).toFixed(1)+'秒）';controller.abort();loading=false;load.disabled=stopped||!authorized;memberFormation.disabled=stopped||!authorized||day.value<day.max||!Number.isFinite(memberCutoff)||Date.now()>=memberCutoff;if(memberManual&&memberFormationStatus.textContent==='反映確認中')memberFormationStatus.textContent='未反映・再試行してください';}};
day.onchange=venue.onchange=race.onchange=()=>{generation++;memberPredictionController?.abort();memberPredictionController=null;loading=false;load.disabled=stopped||!authorized;resetMemberFormation();memberFormation.disabled=true;scenarioChecks.flat().forEach(x=>x.checked=false);clearMemberMethods();out.textContent='';status.textContent='';};day.addEventListener('change',loadMemberVenueRates);day.addEventListener('change',loadMemberMorning);venue.addEventListener('change',()=>{renderMemberVenueRates();if(venue.value&&memberVenueRequestedDate!==day.value.replaceAll('-',''))void loadMemberVenueRates();});session().then(ok=>{if(ok&&!loading&&status.textContent==='利用権限確認中'){status.textContent='予想できます。開催場・レースを選択してください。';loadMemberVenueRates();loadMemberMorning();}});setInterval(session,30000);setInterval(memberTick,1000);setInterval(refreshMemberG2,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){memberTick();session();void refreshMemberG2();}});
</script></html>`;
 if(!adminCommon&&!preview)html=html.replace('<p class="member-note">公開版：<a style="color:#72c8ff" href="https://axis6.saumh-sau-288.workers.dev/">AXIS 6 公開版を開く</a></p>','');
 if(adminCommon&&!preview&&publicReadOnly){
  html=html.replace('<p id="expiry" role="status"></p>','<p id="expiry" role="status"></p><section id="memberAdminMenu" hidden><h2>管理者モード</h2><p>AXIS 6 共通画面。<a style="color:#72c8ff" href="/admin/access">利用者管理</a>（管理者専用）</p></section>');
 }else if(adminCommon&&!preview){
  html=html.replace('<p id="expiry" role="status"></p>','<p id="expiry" role="status"></p><section id="memberAdminMenu" hidden><h2>管理者メニュー</h2><p>共通画面・管理者モード（試験）</p><p>通常予想と利用者画面は共通です。研究・設定・保存操作は従来の管理者画面を使用してください。</p><p><a style="color:#72c8ff" href="/">管理者機能・研究・設定</a> ／ <a style="color:#72c8ff" href="/admin/access">利用者管理</a></p></section>');
 }
 if(preview){
  html=html.replace('</header>','</header><p style="color:#fbbf24">管理者専用・第三者画面の表示確認（実際の認証・予想は実行しません）</p><p><a style="color:#72c8ff" href="/admin/access">利用者管理へ戻る</a></p>').replace(/<script>[\s\S]*?<\/script>/,'<script>const v=document.getElementById("venue"),r=document.getElementById("race"),d=document.getElementById("day");d.value=d.max=new Date(Date.now()+9*3600000).toISOString().slice(0,10); r.disabled=true;v.onchange=()=>{r.value="";r.disabled=!v.value;};document.getElementById("trialRemaining").textContent="お試し残り時間 24:00:00（見本）";document.getElementById("load").onclick=()=>{document.getElementById("status").textContent="表示確認専用のため予想データは取得しません。";};</script>');
 }
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src "+(preview?"'none'":"'self'")+"; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});

}
// Read-only official-source fallback; never writes shared predictions or consumes unapproved archived inputs.
function axisMemberEntryDetails(g){
 const order=g?.entryOrder,valid=Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)&&['manual','official_exhibition'].includes(g.entrySource);
 const styles=valid&&Array.isArray(g.entryStyles)&&g.entryStyles.length===6&&g.entryStyles.every(x=>x===null||x==='S'||x==='D')?g.entryStyles:null;
 const idx=valid?order.indexOf(g.kado):-1;
 const linked=idx>=1&&idx<5&&order[idx+1]===g.kadoFollower&&['confirmed','provisional_course4'].includes(g.kadoBasis);
 return {entryOrder:valid?order:null,entrySource:valid?g.entrySource:null,entryStyles:styles,kado:linked?g.kado:null,kadoFollower:linked?g.kadoFollower:null,kadoBasis:linked?g.kadoBasis:null};
}
async function axisOfficialReview(date,venue,race,manual=null,env=null){
 let official=null,archivedCard=null,archivedCardCapturedAt=null,archivedCardSource=null;
 let archivedOfficial=false;
 // Approved official-only fields, not archived prediction inputs or external recent metrics. Manual formation still requires a fresh official deadline.
 if(!manual&&date<=jstDateFromUtc(new Date())&&env?.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'&&env.MORNING_KV){
  for(const [key,recovery] of [['morning:'+date,false],['morning-recovery:v1:'+date,true]])try{
   const state=JSON.parse(await env.MORNING_KV.get(key)||'null');
   if(state?.date!==date||!Array.isArray(state.records)||(recovery&&state.version!==1))continue;
   const matches=state.records.filter(x=>x?.venue===venue&&x?.race===race);
   if(matches.length>1)break;
   const row=matches[0];
   if(!validSavedMorningRecord(row,date)||!Number.isFinite(Date.parse(row?.capturedAt||''))||Date.parse(row.capturedAt)>Date.now()||(recovery&&(row.collectionPhase!=='outside_morning_window'||new Date(Date.parse(row.capturedAt)+9*3600000).getUTCHours()<9)))continue;
   const card=row?.raceCard,racers=card?.racers,stats=card?.statsByBoat;
   if(Array.isArray(racers)&&racers.length===6&&Array.isArray(stats)&&stats.length===6&&new Set(racers.map(x=>x.boat)).size===6&&new Set(stats.map(x=>x.boat)).size===6&&racers.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&/^\d{4}$/.test(String(x.racerId))&&typeof x.name==='string'&&x.name.trim())&&stats.every(x=>racers.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId)))){
    archivedCardCapturedAt=row.capturedAt;archivedCardSource=recovery?'recovery':'morning';
    archivedCard={verified:true,statsVerified:true,racers:racers.map(x=>({boat:x.boat,racerId:x.racerId,name:x.name})),statsByBoat:stats.map(x=>({boat:x.boat,racerId:x.racerId,nationwide:{winRate:x.nationwide?.winRate,secondPlaceRate:x.nationwide?.secondPlaceRate,thirdPlaceRate:x.nationwide?.thirdPlaceRate},local:{winRate:x.local?.winRate,secondPlaceRate:x.local?.secondPlaceRate,thirdPlaceRate:x.local?.thirdPlaceRate},motor:{secondPlaceRate:x.motor?.secondPlaceRate,thirdPlaceRate:x.motor?.thirdPlaceRate},averageST:x.averageST})),deadlineAt:row.deadlineAt};
    break;
   }
  }catch{}
 }
 let exhibition=null,start=null,weather=null;
 const readBefore=()=>(async()=>{try{
   const url=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');
   url.searchParams.set('rno',String(race));url.searchParams.set('jcd',String(venue).padStart(2,'0'));url.searchParams.set('hd',date);
   const response=await fetch(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(7000)});
   if(response.ok){const html=await response.text();if(html.length<=1000000){exhibition=extractOfficialExhibition(html);start=extractOfficialStartExhibition(html);weather=extractOfficialWeather(html);start=await enrichGamagoriStart(date,venue,race,start);}}
  }catch{}})();
 const beforePending=manual?null:readBefore();
 try{official=await fetchOfficialRacers(date,venue,race,{interactive:true,shortInteractive:!!archivedCard});}catch(error){console.warn('member_official_racers_failed',date,venue,race,String(error?.name||'Error'));if(!archivedCard)return {ready:false,reason:'official_fetch_failed'};}
 if((official?.verified!==true||official?.statsVerified!==true)&&archivedCard){official=archivedCard;archivedOfficial=true;}
 let base=buildMorningRaceInputs(date,venue,race,official);
 // A structurally verified live card may still lack required numeric metrics.
 // Retry the existing approved archive path, without mixing individual fields.
 if((!base.ready||!yellowScoresValid(base.rankedScores))&&!archivedOfficial&&archivedCard){
  const savedBase=buildMorningRaceInputs(date,venue,race,archivedCard);
  if(savedBase.ready&&yellowScoresValid(savedBase.rankedScores)){official=archivedCard;archivedOfficial=true;base=savedBase;}
 }
 if(!base.ready||!yellowScoresValid(base.rankedScores))return {ready:false,reason:official?.reason||base.reason||'official_scores_unverified'};
 const cutoff=Date.parse(base.deadlineAt||''),past=date<jstDateFromUtc(new Date());let closed=past||Number.isFinite(cutoff)&&Date.now()>=cutoff;
 let actual=null,payout=null,excluded=false,refundStatus='unknown';
 if(manual&&(!Number.isFinite(cutoff)||closed||date!==jstDateFromUtc(new Date())))return {ready:false,reason:'manual_deadline_closed'};
 // Independent official requests run concurrently. An unavailable optional source never blocks base scoring.
 await Promise.all([
  beforePending||readBefore(),
  (async()=>{if(!closed&&Number.isFinite(cutoff))return;
   if(env?.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.MORNING_KV)try{
    const archive=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null'),id=venue+':'+race,r=archive?.date===date?archive.records?.[id]:null,order=r?.finishOrder;
    if(archive?.date===date&&(archive.exclusions?.[id]||r?.refundStatus==='yes')){excluded=true;closed=true;refundStatus=r?.refundStatus||'unknown';return;}
    if(r?.date===date&&r.venue===venue&&r.race===race&&r.verified===true&&r.refundStatus==='none'&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){
     actual=order.slice(0,3).join('-');refundStatus='none';closed=true;const p=r.payouts?.length===1?r.payouts[0]:null;if(p?.combination===actual&&Number.isSafeInteger(p.yen)&&p.yen>0){payout=p.yen;return;}
    }
   }catch{}
   try{
    const url=new URL('https://www.boatrace.jp/owpc/pc/race/raceresult');url.searchParams.set('rno',String(race));url.searchParams.set('jcd',String(venue).padStart(2,'0'));url.searchParams.set('hd',date);
    const response=await fetch(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(7000)});
    if(response.ok){const html=await response.text();if(html.length<=1000000){const result=parseOfficialFinishOrder(html),settlement=axisOfficialSettlement(html);refundStatus=settlement.refundStatus;excluded=refundStatus==='yes'||result.reason==='official_nonfinish_excluded'&&!!result.excludedBoats?.length;closed=closed||result.verified===true||excluded;actual=result.verified===true?result.finishOrder.slice(0,3).join('-'):actual;const p=settlement.payouts?.length===1?settlement.payouts[0]:null;if(p&&Number.isSafeInteger(p.yen)&&p.yen>0&&(excluded||actual===p.combination))payout=p.yen;}}
   }catch{}
  })()
 ]);
 if(Array.isArray(exhibition?.rows)&&Array.isArray(official.racers)&&official.racers.length===6){const rows=exhibition.rows.filter(x=>official.racers.some(y=>y.boat===x.boat&&typeof x.name==='string'&&last50RacerNamesMatch(y.name,x.name)));exhibition={...exhibition,rows,verified:exhibition.verified===true&&rows.length===6,partialVerified:rows.some(x=>Number.isFinite(x.exhibitionTime))};}
 const row={...base,raceCard:{racers:official.racers,statsByBoat:official.statsByBoat}};
 const evidence={before:{exhibition,start,weather},recent:null};
 if(manual&&(!Number.isFinite(Date.parse(base.deadlineAt||''))||Date.now()>=Date.parse(base.deadlineAt)||date!==jstDateFromUtc(new Date())))return {ready:false,reason:'manual_deadline_closed'};
 const formation=manual||(yellowStartValid(start)?start:null);
 const models=yellowModels(row,evidence,formation),model=models[1];
 const picks=model&&rankServerYellowTrifectaCandidates(model.rankedScores,model.firstPlaceBonus,formation);
 if(!picks?.ready||picks.main?.length!==10||picks.upset?.length!==4)return {ready:false,reason:'prediction_model_unavailable'};
 const plus=rankResearchGPlus(row,evidence,manual);
 if(manual&&(closed||Date.now()>=cutoff))return {ready:false,reason:'manual_deadline_closed'};
 const pack=(p,rows,flags={})=>p?.main?.length===10&&p.upset?.length===4&&yellowScoresValid(rows)?{main:p.main,upset:p.upset,predictedOrder:p.predictedOrder||rows.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat),hit:actual&&!excluded?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null,...flags}:null;
 const flags={exhibition:model.exhibitionApplied===true,st:model.startApplied===true,course:!!formation,recentCount:0,manualApplied:!!manual};
 const localBase=row.localMorning?.rankedScores,localBasePicks=yellowScoresValid(localBase)?rankServerYellowTrifectaCandidates(localBase,0,null):null;
 const normal=pack(picks,model.rankedScores,flags);
 const metric=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
 const racers=official.statsByBoat.map(x=>{const racer=official.racers.find(y=>y.boat===x.boat),ex=exhibition?.rows?.find(y=>y.boat===x.boat),st=yellowStartValid(start)?start.rows.find(y=>y.boat===x.boat):null;return {boat:x.boat,name:typeof racer?.name==='string'?racer.name.slice(0,30):null,national:metric(x.nationwide?.winRate,10),local:metric(x.local?.winRate,10),nationalSecond:metric(x.nationwide?.secondPlaceRate,100),nationalThird:metric(x.nationwide?.thirdPlaceRate,100),localSecond:metric(x.local?.secondPlaceRate,100),localThird:metric(x.local?.thirdPlaceRate,100),motor:metric(x.motor?.secondPlaceRate,100),motorThird:metric(x.motor?.thirdPlaceRate,100),tilt:typeof ex?.tilt==='number'&&Number.isFinite(ex.tilt)&&ex.tilt>=-1&&ex.tilt<=3?ex.tilt:null,averageST:metric(x.averageST,.5),exhibitionTime:metric(ex?.exhibitionTime,20),exhibitionST:typeof st?.startTiming==='string'&&/^[FL]\.?\d{1,2}$/.test(st.startTiming)?st.startTiming:metric(st?.startTiming,1),course:st?.course??null,score:model.rankedScores.find(y=>y.boat===x.boat)?.score??null,morningScore:row.rankedScores.find(y=>y.boat===x.boat)?.score??null};}).sort((a,b)=>a.boat-b.boat);
 const morning=rankFrozenResearchG(row.rankedScores,'fixed_20261204_boat1_15_adj5_v2');
 let liveG2={};
 if(!closed&&date===jstDateFromUtc(new Date())&&Number.isFinite(cutoff)&&Date.now()<cutoff&&(!archivedOfficial||(!manual&&Number.isFinite(Date.parse(archivedCardCapturedAt||''))&&Date.parse(archivedCardCapturedAt)<cutoff&&Date.parse(archivedCardCapturedAt)<=Date.now()))){
  const capturedAt=new Date().toISOString(),interactiveRow={...row,capturedAt,collectionPhase:'interactive_reference',predictedOrder:row.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat)};
  const p=axisG2Projection(interactiveRow,date,null,null,true,false,false,true);
  if(p){const ref=x=>({...x,deadlineAt:row.deadlineAt,interactiveReference:true,referenceRecalculation:true,referenceInputSource:archivedOfficial?'verified_archived_card':'live_official_card',referenceInputCapturedAt:archivedOfficial?archivedCardCapturedAt:capturedAt,referenceArchiveSource:archivedOfficial?archivedCardSource:null,status:'upcoming',actual:null,hit:null,payout:null});liveG2.g2Comparison=ref(p);if(cutoff-Date.parse(capturedAt)<=900000){const b=axisG2Projection(interactiveRow,date,{date,venue,race,capturedAt,deadlineAt:row.deadlineAt,exhibition,start,weather},manual,true,false,false,true);if(b)liveG2.g2BeforeReference=ref(b);}}
 }
 return {ready:true,date,venue,race,...liveG2,racers,scenarioScores:models[0]?.rankedScores?.map(x=>({boat:x.boat,score:x.score}))||null,deadlineAt:Number.isFinite(cutoff)?base.deadlineAt:null,main:picks.main,upset:picks.upset,predictedOrder:normal.predictedOrder,reviewOnly:true,closed,morning:validFrozenResearchG(morning)?{...pack(morning,row.rankedScores,{exhibition:false,st:false,course:false,recentCount:0}),unsavedMorning:true}:null,normal,local:normal,localBase:pack(localBasePicks,localBase,{exhibition:false,st:false,course:false,recentCount:0}),plus:validResearchGPlus(plus)?pack(plus,plus.rankedScores,{exhibition:plus.exhibition,st:plus.st,course:plus.course,recentCount:plus.recentCount,referenceRecalculation:true,...axisMemberEntryDetails(plus)}):null,source:archivedOfficial?'保存済み公式出走表・未保存の参考再計算':'公式情報のみ・未保存の参考再計算',...flags,weather:weather?.verified===true,weatherValues:axisMemberWeatherValues(weather),actual,excluded,refundStatus,outcome:excluded?'excluded':actual?(normal.hit?.main||normal.hit?.upset?'hit':'miss'):'pending',payout};
}
async function axisMemberRecoveryRead(date,env){
 if(env?.AXIS_MEMBER_DATA_APPROVED!=='1'&&env?.AXIS_MEMBER_MORNING_APPROVED!=='1')return {status:'approval_pending',records:[]};
 if(!env?.MORNING_KV)return {status:'unavailable',records:[]};
 try{
  const [raw,originalRaw,resultRaw]=await Promise.all(['morning-recovery:v1:','morning:','result-archive:v1:'].map(k=>env.MORNING_KV.get(k+date)));
  if(!raw)return {status:'not_saved',records:[]};
  const state=JSON.parse(raw),original=JSON.parse(originalRaw||'null'),results=JSON.parse(resultRaw||'null');
  if(state?.date!==date||state.version!==1||!Array.isArray(state.records)||original&&original.date!==date||results&&results.date!==date)return {status:'unavailable',records:[]};
  const seen=new Set((original?.records||[]).filter(x=>validSavedMorningRecord(x,date)).map(x=>x.venue+':'+x.race)),records=[],now=Date.now();
  for(const row of state.records){
   if(!validSavedMorningRecord(row,date)||row.collectionPhase!=='outside_morning_window'||new Date(Date.parse(row.capturedAt)+9*3600000).getUTCHours()<9||Date.parse(row.capturedAt)>now||!validMorningNewPrediction(row))continue;
   const id=row.venue+':'+row.race;if(seen.has(id))continue;seen.add(id);
   const p=row.morningNew,r=results?.records?.[id],closed=now>=Date.parse(row.deadlineAt),excluded=closed&&(!!results?.exclusions?.[id]||r?.refundStatus==='yes');
   const hit=closed&&!excluded&&r?.refundStatus==='none'?savedMorningHit(row,p,r,now,true):null;
   const actual=hit?.actual??null,payout=actual&&r?.payouts?.length===1&&r.payouts[0].combination===actual&&Number.isSafeInteger(r.payouts[0].yen)&&r.payouts[0].yen>0?r.payouts[0].yen:null;
   records.push({venue:row.venue,race:row.race,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,predictedOrder:p.predictedOrder,main:p.main,upset:p.upset,status:excluded?'excluded':!closed?'upcoming':hit?(hit.main||hit.upset?'hit':'miss'):'pending',actual,payout});
  }
  return {status:'ok',records:records.sort((a,b)=>Date.parse(a.deadlineAt)-Date.parse(b.deadlineAt)||a.venue-b.venue||a.race-b.race)};
 }catch{return {status:'unavailable',records:[]};}
}
// Read only. Never create or recompute a missing before-deadline snapshot.
async function axisG2BeforeTenDisplay(kv,date,records,morningG2,now=Date.now()){
 const view={g2BeforeTenRows:[],g2BeforeTenTraceRows:[],g2BeforeTenCoverage:{status:'ok',eligible:0,missing:0,invalid:0,saved:0,traceSaved:0}};
 const c=view.g2BeforeTenCoverage;if(date>='20261214')c.unifiedSaved=0;
 if(date<'20261212'){c.status='not_applicable';return view;}
 const rows=new Map(records.map(r=>[r.venue+':'+r.race,r]));
 const candidates=morningG2.filter(p=>p.extensionVersion==='g2_order_20_v1'&&p.status!=='excluded'&&rows.has(p.venue+':'+p.race));
 c.eligible=candidates.length;
 try{
  for(let i=0;i<candidates.length;i+=100){
   const group=candidates.slice(i,i+100),keys=group.map(p=>'g2-before-frozen:v1:'+date+':'+p.venue+':'+p.race);
   const values=await kv.get(keys,'text');if(!values||typeof values.get!=='function')throw Error('bulk_read_unavailable');
   for(const [j,p] of group.entries()){
    const raw=values.get(keys[j]);if(raw==null){c.missing++;continue;}
    const row=rows.get(p.venue+':'+p.race);
    try{
     const snapshot=JSON.parse(raw),b=axisG2FrozenBefore(snapshot,row,date,p,now);
     // A rejected baseline does not invalidate independently verified TRACE evidence.
     if(!b)c.invalid++;
     if(b?.tenTrial){c.saved++;if(date>='20261214'&&axisG2UnifiedOrdersValid(b.tenTrial,b))c.unifiedSaved++;view.g2BeforeTenRows.push({...b,venue:p.venue,race:p.race,deadlineAt:p.deadlineAt,morningCategory:p.tenTrial?.category||null});}
     const t=snapshot.tracePrediction;
     if(t&&axisG2TracePredictionValid(t,row,date,{capturedAt:snapshot.beforeCapturedAt})){
      const bt=axisG2FrozenBefore({...snapshot,prediction:t},row,date,p,now,false,false,true);
      if(bt?.tenTrial?.version==='g2_ten_trace_sensitivity_v1'){c.traceSaved++;view.g2BeforeTenTraceRows.push({...bt,venue:p.venue,race:p.race,deadlineAt:p.deadlineAt,morningCategory:p.traceComparison?.tenTrial?.category||null});}
     }
    }catch{c.invalid++;}
   }
  }
 }catch{c.status='unavailable';view.g2BeforeTenRows=[];view.g2BeforeTenTraceRows=[];c.saved=0;c.traceSaved=0;if(date>='20261214')c.unifiedSaved=0;}
 return view;
}
async function axisG2MorningDisplaySelection(kv,date,morningG2,categories,boatOneRanking){
 const validTickets=a=>Array.isArray(a)&&a.length===10&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
 const g2Index=new Map(morningG2.map(p=>[p.venue+':'+p.race,p]));
 const asG2=p=>{const g=g2Index.get(p.venue+':'+p.race),ok=g?.extensionVersion==='g2_order_20_v1'&&validTickets(g.main)&&validTickets(g.upset)&&new Set([...g.main,...g.upset].map(t=>t.join('-'))).size===20;return {venue:p.venue,race:p.race,deadlineAt:g?.deadlineAt||p.deadlineAt||null,capturedAt:g?.capturedAt||null,order:g?.order||null,predictedOrder:ok?g.evaluationOrder:[],g2PredictedOrder:ok?g.predictedOrder:[],main:ok?g.main:[],upset:ok?g.upset:[],status:g?.status==='excluded'?'excluded':!ok?'pending':g.hit?(g.hit.main||g.hit.upset?'hit':'miss'):g.status==='upcoming'?'upcoming':'pending',actual:g?.actual||null,payout:g?.payout??null,...(g?.exclusionReason?{exclusionReason:g.exclusionReason}:{}),predictionMethod:'axis_g2_morning_m5_projection_v1',g2Saved:!!ok,...(ok&&g.tenTrial?{tenTrial:g.tenTrial}:{}),...(ok&&g.traceComparison?{traceComparison:g.traceComparison}:{}),...(ok&&axisG2SelectionMetricsValid(g.selectionMetrics)?{selectionMetrics:g.selectionMetrics}:{}),...(ok&&axisG2InverseMetricsValid(g.inverseSelectionMetrics)&&!g.motorPolicy&&!g.stPolicy?{inverseSelectionMetrics:g.inverseSelectionMetrics}:{}),...(g?.motorPolicy?{motorPolicy:g.motorPolicy,motorOmittedBoats:g.motorOmittedBoats}:{}),...(g?.stPolicy?{stPolicy:g.stPolicy,stOmittedBoats:g.stOmittedBoats}:{})};};
 const g2Rows=morningG2.map(asG2);let fixed=null,inverseFixed=null,traceFixed=null,unifiedFixed=null,unifiedStatus='not_saved';try{const snapshot=JSON.parse(await kv.get('g2-morning-selection:v1:'+date)||'null');fixed=axisG2ReadMorningSelection(snapshot,date,g2Rows);if(snapshot?.unifiedSelection){unifiedStatus='invalid';if(snapshot.date===date&&snapshot.version===1)unifiedFixed=axisG2UnifiedRead(snapshot.unifiedSelection,date,g2Rows,Date.parse(snapshot.savedAt));if(unifiedFixed)unifiedStatus='verified';}if(date>='20261212'&&fixed&&snapshot.inverseSelection?.savedAt===snapshot.savedAt)inverseFixed=axisG2ReadMorningSelection(snapshot.inverseSelection,date,axisG2InverseSelectionRows(g2Rows));if(date>='20261212'&&fixed&&snapshot.traceSelection?.savedAt===snapshot.savedAt&&g2Rows.some(p=>p.traceComparison))traceFixed=axisG2ReadMorningSelection(snapshot.traceSelection,date,axisG2TraceSelectionRows(g2Rows));}catch{if(!unifiedFixed)unifiedStatus='unavailable';}
 const selected=fixed||axisG2SelectMorning(g2Rows,date>='20261212');
 const fallbackRows=rows=>(rows||[]).map(asG2).filter(p=>p.g2Saved).slice(0,20);
 return {g2Categories:selected.eligible?selected.categories:Object.fromEntries(['main','upset','chaos'].map(k=>[k,fallbackRows(categories[k])])),g2BoatOne:selected.eligible?selected.boatOne:fallbackRows(boatOneRanking),g2SelectionMethod:selected.eligible?selected.method:'legacy_screening',g2SelectionEligible:selected.eligible,g2SelectionSavedAt:fixed?.savedAt||null,...(date>='20261214'?{g2UnifiedCoverage:{status:unifiedStatus,morningSaved:g2Rows.filter(p=>p.g2Saved&&axisG2UnifiedOrdersValid(p.tenTrial,p)).length,morningBaseline:g2Rows.filter(p=>p.g2Saved).length,eligible:unifiedFixed?.eligible??null}}:{}),...(unifiedFixed?{g2UnifiedSelection:unifiedFixed}:{}),...(traceFixed?{g2TraceSelection:{categories:traceFixed.categories,eligible:traceFixed.eligible,savedAt:traceFixed.savedAt}}:{}),...(inverseFixed?{g2InverseSelection:{categories:inverseFixed.categories,eligible:inverseFixed.eligible,savedAt:inverseFixed.savedAt}}:{}),g2TenTrialRows:g2Rows.filter(p=>p.g2Saved&&p.tenTrial),g2TenTraceTrialRows:g2Rows.filter(p=>p.g2Saved&&p.traceComparison?.tenTrial?.version==='g2_ten_trace_sensitivity_v1').map(p=>({...p,...p.traceComparison,venue:p.venue,race:p.race,deadlineAt:p.deadlineAt})),g2SavedCount:g2Rows.filter(p=>p.g2Saved).length,g2OrderOnlyCount:g2Rows.filter(p=>!p.g2Saved).length};
}
// Read-only, same-day supplement candidates. Never change the frozen morning selection.
// A single independent, complete supplement snapshot; no mutation of the morning cohort.
async function axisG2ReadSupplement(kv,date,view,now=Date.now()){
 const keys=['main','upset','chaos'],id=p=>p.venue+':'+p.race;
 const baseline=view?.g2Categories;
 if(!kv||!view?.g2SelectionSavedAt||!keys.every(k=>Array.isArray(baseline?.[k])))return null;
 const shortfall=Object.fromEntries(keys.map(k=>[k,Math.max(0,20-baseline[k].length)]));
 const raw=await kv.get('g2-supplement:v1:'+date);
 if(!raw)return null;
 const saved=JSON.parse(raw),at=Date.parse(saved.savedAt),baseAt=Date.parse(view.g2SelectionSavedAt);
 if(saved.version!==1||saved.date!==date||saved.morningSelectionSavedAt!==view.g2SelectionSavedAt||!Number.isFinite(at)||at>now||at<=baseAt||jstDateFromUtc(new Date(at))!==date||new Date(at+9*3600000).getUTCHours()<9||!keys.every(k=>Array.isArray(saved.categories?.[k])&&saved.categories[k].length===shortfall[k]))return null;
 const all=keys.flatMap(k=>saved.categories[k]),used=new Set(keys.flatMap(k=>baseline[k].map(id)));
 const triple=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 for(const p of all){
  const c=Date.parse(p.capturedAt),d=Date.parse(p.deadlineAt);
  if(!Number.isInteger(p.venue)||p.venue<1||p.venue>24||!Number.isInteger(p.race)||p.race<1||p.race>12||used.has(id(p))||!Number.isFinite(c)||!Number.isFinite(d)||c>at||at>=d||jstDateFromUtc(new Date(c))!==date||jstDateFromUtc(new Date(d))!==date||new Date(c+9*3600000).getUTCHours()<9||!triple(p.order)||p.main?.length!==10||p.upset?.length!==10||![...p.main,...p.upset].every(triple)||new Set([...p.main,...p.upset].map(t=>t.join('-'))).size!==20||!axisG2SelectionMetricsValid(p.selectionMetrics))return null;
  used.add(id(p));
 }
 if(!all.length)return null;
 return {status:'fixed_supplement',shortfall,categories:Object.fromEntries(keys.map(k=>[k,saved.categories[k].map(p=>({...p,status:Date.parse(p.deadlineAt)>now?'upcoming':'pending'}))])),savedAt:saved.savedAt,candidateCount:all.length};
}
async function freezeAxisG2Supplement(env,date,clock=()=>Date.now()){
 const kv=env?.MORNING_KV,now=clock(),hour=new Date(now+9*3600000).getUTCHours();
 if(!kv||jstDateFromUtc(new Date(now))!==date||hour<9||hour>20)return 'outside_window';
 const key='g2-supplement:v1:'+date;
 if(await kv.get(key))return 'exists';
 const state=JSON.parse(await kv.get('morning:'+date)||'null');
 if(state?.date!==date||!Array.isArray(state.records))return 'morning_unavailable';
 const rows=axisG2MorningRows(state.records,date,null,now);
 const view=await axisG2MorningDisplaySelection(kv,date,rows,{main:[],upset:[],chaos:[]},[]);
 if(!view.g2SelectionSavedAt)return 'morning_selection_unavailable';
 const result=await axisG2SupplementView(kv,date,view,now);
 if(result.status!=='reference_only')return result.status;
 const keys=['main','upset','chaos'],all=keys.flatMap(k=>result.categories[k]);
 if(!all.length||!keys.every(k=>result.categories[k].length===result.shortfall[k]))return 'candidate_shortfall';
 const at=clock();
 if(jstDateFromUtc(new Date(at))!==date||all.some(p=>Date.parse(p.capturedAt)>at||Date.parse(p.deadlineAt)<=at))return 'deadline_changed';
 if(await kv.get(key))return 'exists';
 if(all.some(p=>Date.parse(p.deadlineAt)<=clock()))return 'deadline_changed';
 await kv.put(key,JSON.stringify({version:1,date,morningSelectionSavedAt:view.g2SelectionSavedAt,savedAt:new Date(at).toISOString(),categories:result.categories}),{expirationTtl:31536000});
 return 'saved';
}
async function axisG2SupplementView(kv,date,view,now=Date.now()){
 const keys=['main','upset','chaos'],empty=()=>({main:[],upset:[],chaos:[]});
 const categories=view?.g2Categories,shortfall=Object.fromEntries(keys.map(k=>[k,Math.max(0,20-(categories?.[k]?.length||0))]));
 const output={status:'unavailable',shortfall,categories:empty(),candidateCount:0,referenceAt:new Date(now).toISOString()};
 if(!kv||!view?.g2SelectionSavedAt||!keys.every(k=>Array.isArray(categories?.[k])))return output;
 if(!keys.some(k=>shortfall[k]>0))return {...output,status:'not_needed'};
 try{const fixed=await axisG2ReadSupplement(kv,date,view,now);if(fixed)return fixed;}catch{return output;}
 if(date!==jstDateFromUtc(new Date(now))||new Date(now+9*3600000).getUTCHours()<9)return output;
 try{
  const [raw,originalRaw]=await Promise.all([kv.get('morning-recovery:v1:'+date),kv.get('morning:'+date)]);
  const archive=JSON.parse(raw||'null'),original=JSON.parse(originalRaw||'null');
  if(archive?.date!==date||archive.version!==1||!Array.isArray(archive.records)||original?.date!==date||!Array.isArray(original.records))return output;
  const id=x=>x.venue+':'+x.race,used=new Set(keys.flatMap(k=>categories[k].map(id))),originalIds=new Set(original.records.filter(x=>validSavedMorningRecord(x,date)).map(id)),counts=new Map();
  for(const row of archive.records)counts.set(id(row),(counts.get(id(row))||0)+1);
  const pool=[];
  for(const row of archive.records){
   const key=id(row),capture=Date.parse(row.capturedAt),end=Date.parse(row.deadlineAt);
   if(counts.get(key)!==1||used.has(key)||originalIds.has(key)||!validSavedMorningRecord(row,date)||row.collectionPhase!=='outside_morning_window'||!Number.isFinite(capture)||capture>now||new Date(capture+9*3600000).getUTCHours()<9||!Number.isFinite(end)||end<=now)continue;
   const p=axisG2Projection({...row,collectionPhase:'interactive_reference'},date,null,null,false,false,false,true);
   const triple=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
   if(!p||!axisG2SelectionMetricsValid(p.selectionMetrics)||!triple(p.order)||p.main?.length!==10||p.upset?.length!==10||![...p.main,...p.upset].every(triple)||new Set([...p.main,...p.upset].map(a=>a.join('-'))).size!==20)continue;
   pool.push({venue:row.venue,race:row.race,deadlineAt:row.deadlineAt,capturedAt:row.capturedAt,order:p.order,predictedOrder:p.evaluationOrder,g2PredictedOrder:p.predictedOrder,main:p.main,upset:p.upset,selectionMetrics:p.selectionMetrics,supplementReference:true,status:'upcoming'});
  }
  const score=(p,k)=>k==='chaos'?Math.max(0,1-p.selectionMetrics.main-p.selectionMetrics.upset):p.selectionMetrics[k];
  const ranked=Object.fromEntries(keys.map(k=>[k,pool.slice().sort((a,b)=>score(b,k)-score(a,k)||a.venue-b.venue||a.race-b.race)]));
  const picked=empty();
  for(let i=0;i<20;i++)for(const k of keys)if(picked[k].length<shortfall[k]){
   const p=ranked[k].find(x=>!used.has(id(x))&&Date.parse(x.deadlineAt)>Math.max(now,Date.now()));
   if(p){used.add(id(p));picked[k].push(p);}
  }
  return {...output,status:'reference_only',categories:picked,candidateCount:pool.length,referenceAt:new Date().toISOString()};
 }catch{return output;}
}
async function axisMemberMorning(request,env){
 const date=new URL(request.url).searchParams.get('date')||'',base=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!/^20[0-9]{6}$/.test(date)||!Number.isFinite(base)||new Date(base).toISOString().slice(0,10).replaceAll('-','')!==date||date>jstDateFromUtc(new Date()))return reply(request,{error:'Invalid date'},400);
 if(env.AXIS_MEMBER_DATA_APPROVED!=='1'&&env.AXIS_MEMBER_MORNING_APPROVED!=='1')return reply(request,{date,status:'approval_pending',categories:{}});
 try{
  const url=new URL('/api/morning/snapshot',request.url);url.searchParams.set('date',date);url.searchParams.set('memberCompact','1');
  const [res,recovery]=await Promise.all([workerHandler.fetch(new Request(url),env,axisAccessInternal),axisMemberRecoveryRead(date,env)]);
  if(!res.ok)return reply(request,{date,status:res.status===404?'not_saved':'unavailable',reason:'snapshot_http_'+res.status,categories:{},recovery});
  const d=await res.json();if(d.date!==date||!d.verifiedCategories)return reply(request,{date,status:'unavailable',categories:{}});
  const validTickets=a=>Array.isArray(a)&&a.length<=10&&a.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
  const categories={},candidateIndex=new Map();
  for(const x of Array.isArray(d.candidateLinks)?d.candidateLinks:[]){if(x?.categoryVerified!==true||x.originalRowVerified!==true)continue;const key=x.venue+':'+x.race;const list=candidateIndex.get(key)||[];list.push(x);candidateIndex.set(key,list);}
  for(const key of ['main','upset','chaos']){
   categories[key]=[];
   for(const p of (Array.isArray(d.verifiedCategories[key])?d.verifiedCategories[key]:[]).slice(0,20)){
    if(!Number.isInteger(p.venue)||p.venue<1||p.venue>24||!Number.isInteger(p.race)||p.race<1||p.race>12)continue;
    const q=d.raceStatuses?.[p.venue+':'+p.race],original=(candidateIndex.get(p.venue+':'+p.race)||[]).find(x=>x.venue===p.venue&&x.race===p.race&&x.linkedOriginal?.capturedAt===p.capturedAt&&x.linkedOriginal?.deadlineAt===p.deadlineAt)?.linkedOriginal,ticket=q?.predictionMethod==='morning_new_10_4'?original?.morningNew:original?.averageMorning;
    const verifiedTicket=ticket?.ready===true&&ticket.capturedAt===p.capturedAt&&validTickets(ticket.main)&&validTickets(ticket.upset)&&ticket.main.length===(q?.predictionMethod==='morning_new_10_4'?10:6)&&ticket.upset.length===(q?.predictionMethod==='morning_new_10_4'?4:6);
    const order=p.predictedOrder,rankVerified=Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)&&!!original&&morningRankingEvidenceMatches(p,original);
    categories[key].push({venue:p.venue,race:p.race,predictedOrder:rankVerified?order:[],deadlineAt:q?.deadlineAt||null,status:['excluded','upcoming','pending'].includes(q?.status)||verifiedTicket&&['hit','miss'].includes(q?.status)?q.status:'pending',actual:typeof q?.actual==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(q.actual)?q.actual:null,payout:Number.isSafeInteger(q?.payout)&&q.payout>0?q.payout:null,main:verifiedTicket?ticket.main:[],upset:verifiedTicket?ticket.upset:[]});
   }
  }
  if(d.researchSelection)categories.chaos=d.researchSelection.rows.map(p=>({venue:p.venue,race:p.race,predictedOrder:p.predictedOrder,deadlineAt:p.deadlineAt,status:p.status,actual:p.actual,payout:p.payout,main:p.main,upset:[],researchMass:p.researchMass,predictionMethod:p.predictionMethod}));
  const boatOneRanking=(Array.isArray(d.boatOneDisplay)?d.boatOneDisplay:[]).filter(p=>Number.isInteger(p.venue)&&p.venue>=1&&p.venue<=24&&Number.isInteger(p.race)&&p.race>=1&&p.race<=12);
  // Keep selection order and legacy API intact; provide separate G2-only display data.
  const morningG2=Array.isArray(d.morningG2)?d.morningG2:[];
  const g2View=d.g2MorningView||await axisG2MorningDisplaySelection(env.MORNING_KV,date,morningG2,categories,boatOneRanking);
  return reply(request,{date,status:'ok',categories,boatOneRanking,researchSelection:!!d.researchSelection,morningG2,...g2View,recovery});
 }catch(e){console.warn('member_morning_failed',date,String(e?.name||'Error'));return reply(request,{date,status:'unavailable',reason:'snapshot_read_failed',categories:{}},503);}
}
// Member-only aggregate: read verified predeadline official-only pairs, not the full research audit.
// Request-local shared reads only. No cross-request cache or stored-data mutation.
function axisMemberVenueArchiveReader(env,date){
 let pending;
 return ()=>pending??=(async()=>{
  const [m,r]=await Promise.all([env.MORNING_KV.get('morning:'+date),env.MORNING_KV.get('result-archive:v1:'+date)]);
  if(!m||!r)return null;
  const morning=JSON.parse(m),archive=JSON.parse(r);
  if(morning?.date!==date||archive?.date!==date||!Array.isArray(morning.records))return null;
  return {morning,archive};
 })();
}
async function axisMemberOfficialVenueDay(date,env,readArchive=axisMemberVenueArchiveReader(env,date)){
 const keys=['matched','main6Hits','mainHits','upsetHits','eitherHits'],empty=()=>Object.fromEntries(keys.map(k=>[k,0])),total=empty(),venues={};
 const kv=env.MORNING_KV;
 const shared=await readArchive();if(!shared)return null;
 const {morning,archive}=shared;
 const prefix='yellow-final:v2:'+date+':',rows=new Map(morning.records.filter(x=>validSavedMorningRecord(x,date)).map(x=>[x.venue+':'+x.race,x]));
 const seen=new Set();let cursor;
 do{
  const page=await kv.list({prefix,limit:1000,...(cursor?{cursor}:{})});
  const pairs=page.keys.filter(k=>/^\d{1,2}:\d{1,2}:pair$/.test(k.name.slice(prefix.length)));
  for(let i=0;i<pairs.length;i+=6)await Promise.all(pairs.slice(i,i+6).map(async k=>{
   const id=k.name.slice(prefix.length).slice(0,-5),base=rows.get(id),result=archive.records?.[id];
   if(seen.has(id)||!base||archive.exclusions?.[id]||result?.refundStatus==='yes')return;
   const finish=result?.finishOrder;
   // Reject records that cannot pass the existing final-result validator before reading the pair.
   if(result?.verified!==true||result.date!==date||result.venue!==base.venue||result.race!==base.race||!Array.isArray(finish)||finish.length!==6||new Set(finish).size!==6||!finish.every(b=>Number.isInteger(b)&&b>=1&&b<=6))return;
   seen.add(id);
   const raw=await kv.get(k.name);if(!raw)return;
   let pair;try{pair=JSON.parse(raw);}catch{return;}
   const g=summarizeFrozenGPair(pair,date,base.venue,base.race,result);
   if(g.status!=='matched')return;
   const right=pair.snapshots[1],official=right.researchGOfficial,saved=Date.parse(right.savedAt),deadline=Date.parse(right.deadlineAt);
   if(right.date!==date||right.venue!==base.venue||right.race!==base.race||right.morningCapturedAt!==base.capturedAt||right.deadlineAt!==base.deadlineAt||!(saved>=Date.parse(base.capturedAt)&&saved<deadline&&saved<=Date.now())||!validResearchGPlus(official)||official.comparisonVersion!=='official_only_gplus_v1'||official.externalRecentUsed!==false||official.recentCount!==0)return;
   const actual=result.finishOrder.slice(0,3).join('-'),hit=t=>t.some(x=>x.join('-')===actual),m=hit(official.main),u=hit(official.upset);
   const v=venues[base.venue]??=empty();
   for(const q of [total,v]){q.matched++;q.main6Hits+=+hit(official.main.slice(0,6));q.mainHits+=+m;q.upsetHits+=+u;q.eitherHits+=+(m||u);}
  }));
  if(page.list_complete)break;
  if(!page.cursor||page.cursor===cursor)throw Error('Incomplete venue index');
  cursor=page.cursor;
 }while(true);
 return {version:'official_only_gplus_v1',...total,venues};
}
// Separate descriptive G2 order verification; no prediction regeneration or writes.
async function axisMemberG2VenueDay(date,env,readArchive=axisMemberVenueArchiveReader(env,date)){
 const shared=await readArchive();if(!shared)return null;
 const {morning,archive}=shared;
 const empty=()=>({matched:0,exact:0,firstCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0}),nation=empty(),venues={};
 for(const p of axisG2MorningRows(morning.records,date,archive)){
  if(!['match','different'].includes(p.status)||!Number.isInteger(p.venue)||p.venue<1||p.venue>24)continue;
  const v=venues[p.venue]??=empty();
  for(const q of [nation,v]){q.matched++;q.exact+=+(p.status==='match');q.firstCorrect+=+(String(p.order[0])===p.actual.split('-')[0]);if(p.hit){q.ticketMatched++;q.mainHits+=+p.hit.main;q.upsetHits+=+p.hit.upset;q.eitherHits+=+(p.hit.main||p.hit.upset);}}
 }
 return {nation,venues};
}
// Independent archived morning G; use only the separately approved saved-data path.
async function axisMemberMorningGVenueDay(date,env,readArchive=axisMemberVenueArchiveReader(env,date)){
 if(env.AXIS_MEMBER_DATA_APPROVED!=='1')return null;
 const shared=await readArchive();if(!shared)return null;
 const {morning,archive}=shared;
 const empty=()=>({matched:0,exact:0,firstCorrect:0}),nation=empty(),venues={},counts=new Map(),now=Date.now();
 for(const row of morning.records){const id=row?.venue+':'+row?.race;counts.set(id,(counts.get(id)||0)+1);}
 const rows=morning.records.filter(row=>{const id=row?.venue+':'+row?.race;return counts.get(id)===1&&row?.collectionPhase==='morning_08'&&validSavedMorningRecord(row,date)&&Number.isInteger(row.venue)&&row.venue>=1&&row.venue<=24&&Number.isInteger(row.race)&&row.race>=1&&row.race<=12&&now>=Date.parse(row.deadlineAt)&&!archive.exclusions?.[id];});
 for(let i=0;i<rows.length;i+=6)await Promise.all(rows.slice(i,i+6).map(async row=>{
  const id=row.venue+':'+row.race,f=archive.records?.[id],order=f?.finishOrder;
  if(f?.date!==date||f.venue!==row.venue||f.race!==row.race||f.verified!==true||f.refundStatus!=='none'||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6))return;
  const raw=await env.MORNING_KV.get('research-g:v1:'+date+':'+id);if(!raw)return;
  let g;try{g=JSON.parse(raw);}catch{return;}
  const saved=Date.parse(g?.savedAt),deadline=Date.parse(row.deadlineAt);
  if(g?.date!==date||g.venue!==row.venue||g.race!==row.race||g.morningCapturedAt!==row.capturedAt||g.deadlineAt!==row.deadlineAt||!(saved>=Date.parse(row.capturedAt)&&saved<deadline&&saved<=now)||!validFrozenResearchG(g.prediction))return;
  const predicted=g.prediction.main[0],v=venues[row.venue]??=empty();
  for(const q of [nation,v]){q.matched++;q.exact+=+(predicted.join('-')===order.slice(0,3).join('-'));q.firstCorrect+=+(predicted[0]===order[0]);}
 }));
 return {nation,venues};
}
// G2 before-info retrospective order comparison; keep separate from frozen predictions.
async function axisMemberG2BeforeVenueDay(date,env,readArchive=axisMemberVenueArchiveReader(env,date)){
 if(env.AXIS_MEMBER_DATA_APPROVED!=='1'&&!(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'))return null;
 const [shared,b]=await Promise.all([readArchive(),env.MORNING_KV.get('before-archive:v1:'+date)]);
 if(!shared||!b)return null;
 const {morning,archive}=shared,before=JSON.parse(b);
 if(before?.date!==date)return null;
 const empty=()=>({matched:0,exact:0,morningExact:0,morningFirstCorrect:0,firstCorrect:0,morningSecondCorrect:0,secondCorrect:0,morningThirdCorrect:0,thirdCorrect:0,morningTopThreeCorrect:0,topThreeCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0,morningMainHits:0,morningUpsetHits:0,morningEitherHits:0,payoutMatched:0,mainReturn:0,upsetReturn:0,morningMainReturn:0,morningUpsetReturn:0}),nation=empty(),venues={},auditEmpty=()=>({eligible:0,missingBefore:0,invalidTime:0,rejectedProjection:0,accepted:0,duplicateRaces:0}),audit=auditEmpty(),auditVenues={},rows=new Map(morning.records.map(row=>[row.venue+':'+row.race,row]));
 const counts=new Map();for(const row of morning.records){if(!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12)continue;const id=row.venue+':'+row.race;counts.set(id,(counts.get(id)||0)+1);}
 for(const [id,n] of counts)if(n>1){const v=id.split(':')[0];audit.duplicateRaces++;(auditVenues[v]??=auditEmpty()).duplicateRaces++;}
 for(const p of axisG2MorningRows(morning.records,date,archive)){
  if(!['match','different'].includes(p.status)||!Number.isInteger(p.venue)||p.venue<1||p.venue>24||!Number.isInteger(p.race)||p.race<1||p.race>12)continue;
  const id=p.venue+':'+p.race,row=rows.get(id),e=before.records?.[id];
  const av=auditVenues[p.venue]??=auditEmpty();
  audit.eligible++;av.eligible++;
  if(!e){audit.missingBefore++;av.missingBefore++;continue;}
  if(!(Date.parse(e.capturedAt)>=Date.parse(row.capturedAt))||!(Date.parse(e.capturedAt)<Date.parse(row.deadlineAt))){audit.invalidTime++;av.invalidTime++;continue;}
  const revised=axisG2Projection(row,date,e);
  if(revised?.referenceRecalculation!==true||!Array.isArray(revised.order)||revised.order.length!==3){audit.rejectedProjection++;av.rejectedProjection++;continue;}
  audit.accepted++;av.accepted++;
  const v=venues[p.venue]??=empty();
  for(const q of [nation,v]){q.matched++;q.exact+=+(revised.order.join('-')===p.actual);q.morningExact+=+(p.status==='match');q.morningFirstCorrect+=+(String(p.order[0])===p.actual.split('-')[0]);q.firstCorrect+=+(String(revised.order[0])===p.actual.split('-')[0]);const actual=p.actual.split('-');q.morningSecondCorrect+=+(String(p.order[1])===actual[1]);q.secondCorrect+=+(String(revised.order[1])===actual[1]);q.morningThirdCorrect+=+(String(p.order[2])===actual[2]);q.thirdCorrect+=+(String(revised.order[2])===actual[2]);q.morningTopThreeCorrect+=+p.order.every(x=>actual.includes(String(x)));q.topThreeCorrect+=+revised.order.every(x=>actual.includes(String(x)));if(p.hit&&Array.isArray(revised.main)&&Array.isArray(revised.upset)&&revised.main.length===10&&revised.upset.length===10&&[...revised.main,...revised.upset].every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(y=>Number.isInteger(y)&&y>=1&&y<=6))&&new Set([...revised.main,...revised.upset].map(x=>x.join('-'))).size===20){const m=revised.main.some(x=>x.join('-')===p.actual),u=revised.upset.some(x=>x.join('-')===p.actual);q.ticketMatched++;q.mainHits+=+m;q.upsetHits+=+u;q.eitherHits+=+(m||u);q.morningMainHits+=+p.hit.main;q.morningUpsetHits+=+p.hit.upset;q.morningEitherHits+=+(p.hit.main||p.hit.upset);if(Number.isSafeInteger(p.payout)&&p.payout>0){q.payoutMatched++;q.mainReturn+=m?p.payout:0;q.upsetReturn+=u?p.payout:0;q.morningMainReturn+=p.hit.main?p.payout:0;q.morningUpsetReturn+=p.hit.upset?p.payout:0;}}}
 }
 return {nation,venues,audit,auditVenues};
}
// Saved G2 revised evidence: paired comparison on the same official-result cohort.
function axisG2FrozenTotals(){return {eligible:0,missing:0,invalid:0,matched:0,exact:0,morningExact:0,first:0,morningFirst:0,second:0,morningSecond:0,third:0,morningThird:0,mainHits:0,upsetHits:0,eitherHits:0,morningMainHits:0,morningUpsetHits:0,morningEitherHits:0,payoutMatched:0,mainReturn:0,upsetReturn:0,morningMainReturn:0,morningUpsetReturn:0};}
function axisG2AddTotals(dst,src){for(const k of Object.keys(dst))dst[k]+=src[k];}
// All three saved variants on an identical verified-result cohort.
function axisG2TrialTotals(){
 const model=()=>({exact:0,first:0,second:0,third:0,mainHits:0,upsetHits:0,eitherHits:0,mainReturn:0,upsetReturn:0});
 return {eligible:0,baselineUnavailable:0,weatherUnavailable:0,integratedUnavailable:0,matched:0,payoutMatched:0,baseline:model(),weather:model(),integrated:model()};
}
function axisG2AddTrialTotals(dst,src){
 for(const k of ['eligible','baselineUnavailable','weatherUnavailable','integratedUnavailable','matched','payoutMatched'])dst[k]+=src[k];
 for(const name of ['baseline','weather','integrated'])axisG2AddTotals(dst[name],src[name]);
}
function axisG2TrialComparison(snapshot,row,date,p,baseline){
 const q=axisG2TrialTotals();q.eligible=1;
 if(!baseline){q.baselineUnavailable=1;return q;}
 let weather=null,integrated=null;
 try{weather=axisG2FrozenBefore(snapshot,row,date,p,Date.now(),true);}catch{}
 try{integrated=axisG2FrozenBefore(snapshot,row,date,p,Date.now(),false,true);}catch{}
 q.weatherUnavailable=+!weather;q.integratedUnavailable=+!integrated;
 if(!weather||!integrated||!baseline.hit||!weather.hit||!integrated.hit)return q;
 q.matched=1;
 const actual=p.actual.split('-'),pay=Number.isSafeInteger(p.payout)&&p.payout>0?p.payout:null;
 q.payoutMatched=+(pay!==null);
 for(const [name,v] of [['baseline',baseline],['weather',weather],['integrated',integrated]]){
  const m=q[name];m.exact=+(v.order.join('-')===p.actual);
  for(const [j,k] of [[0,'first'],[1,'second'],[2,'third']])m[k]=+(String(v.order[j])===actual[j]);
  m.mainHits=+v.hit.main;m.upsetHits=+v.hit.upset;m.eitherHits=+(v.hit.main||v.hit.upset);
  if(pay!==null){m.mainReturn=m.mainHits*pay;m.upsetReturn=m.upsetHits*pay;}
 }
 return q;
}
// TRACE four-way comparison: identical settled races, frozen evidence only.
// Independent category results: missing forecasts and missing official payouts are not losses.
function axisG2TenCategoryTotals(){
 const bucket=()=>({matched:0,hits:0,payoutMatched:0,returnYen:0});
 return {eligible:0,unavailable:0,unselected:0,main:bucket(),upset:bucket(),chaos:bucket()};
}
function axisG2TenCategoryResult(p){
 const q=axisG2TenCategoryTotals();q.eligible=1;
 if(!p?.tenTrial){q.unavailable=1;return q;}
 const v=axisSharedG2TenVerdict(p);
 if(v==='unselected'){q.unselected=1;return q;}
 if(!['hit','miss'].includes(v)){q.unavailable=1;return q;}
 const b=q[p.tenTrial.category];b.matched=1;b.hits=+(v==='hit');
 if(Number.isSafeInteger(p.payout)&&p.payout>0){b.payoutMatched=1;b.returnYen=b.hits*p.payout;}
 return q;
}
function axisG2TenCategoryAdd(dst,src){
 for(const k of ['eligible','unavailable','unselected'])dst[k]+=src[k];
 for(const k of ['main','upset','chaos'])for(const n of Object.keys(dst[k]))dst[k][n]+=src[k][n];
}
function axisG2TenPairTotals(){
 const model=()=>({hits:0,returnYen:0,main:0,upset:0,chaos:0});
 const labels=['main','upset','chaos'];
 return {eligible:0,matched:0,payoutMatched:0,changed:0,left:model(),right:model(),transition:Object.fromEntries(labels.map(a=>[a,Object.fromEntries(labels.map(b=>[b,{matched:0,leftHits:0,rightHits:0}]))]))};
}
function axisG2TenPairCompare(a,b){
 const q=axisG2TenPairTotals();q.eligible=1;
 const av=axisSharedG2TenVerdict(a),bv=axisSharedG2TenVerdict(b);
 if(!['hit','miss'].includes(av)||!['hit','miss'].includes(bv)||a.actual!==b.actual)return q;
 q.matched=1;q.changed=+(a.tenTrial.category!==b.tenTrial.category);
 q.transition[a.tenTrial.category][b.tenTrial.category]={matched:1,leftHits:+(av==='hit'),rightHits:+(bv==='hit')};
 const pay=Number.isSafeInteger(a.payout)&&a.payout>0&&a.payout===b.payout?a.payout:null;
 q.payoutMatched=+(pay!==null);
 for(const [key,p,v] of [['left',a,av],['right',b,bv]]){q[key][p.tenTrial.category]=1;q[key].hits=+(v==='hit');if(pay!==null&&v==='hit')q[key].returnYen=pay;}
 return q;
}
function axisG2TenPairAdd(dst,src){
 for(const k of ['eligible','matched','payoutMatched','changed'])dst[k]+=src[k];
 for(const k of ['left','right'])for(const n of Object.keys(dst[k]))dst[k][n]+=src[k][n];
 for(const a of Object.keys(dst.transition))for(const b of Object.keys(dst.transition[a]))for(const k of ['matched','leftHits','rightHits'])dst.transition[a][b][k]+=src.transition[a][b][k];
}
function axisG2TraceTotals(){
 const model=()=>({exact:0,first:0,second:0,third:0,mainHits:0,upsetHits:0,eitherHits:0,mainReturn:0,upsetReturn:0});
 const labels=['main','upset','chaos'];
 return {categoryTen:{morning:axisG2TenCategoryTotals(),before:axisG2TenCategoryTotals(),morningTrace:axisG2TenCategoryTotals(),beforeTrace:axisG2TenCategoryTotals()},selectedTen:{morningBefore:axisG2TenPairTotals(),morningTrace:axisG2TenPairTotals(),beforeTrace:axisG2TenPairTotals(),traceBefore:axisG2TenPairTotals()},eligible:0,missingMorningTrace:0,missingBefore:0,missingBeforeTrace:0,matched:0,payoutMatched:0,transitionMatched:0,transitionChanged:0,transition:Object.fromEntries(labels.map(a=>[a,Object.fromEntries(labels.map(b=>[b,0]))])),morning:model(),before:model(),morningTrace:model(),beforeTrace:model()};
}
function axisG2TraceAddTotals(dst,src){
 for(const k of Object.keys(dst.categoryTen))axisG2TenCategoryAdd(dst.categoryTen[k],src.categoryTen[k]);
 for(const k of Object.keys(dst.selectedTen))axisG2TenPairAdd(dst.selectedTen[k],src.selectedTen[k]);
 for(const k of ['eligible','missingMorningTrace','missingBefore','missingBeforeTrace','matched','payoutMatched','transitionMatched','transitionChanged'])dst[k]+=src[k];
 for(const k of ['morning','before','morningTrace','beforeTrace'])axisG2AddTotals(dst[k],src[k]);
 for(const k of ['main','upset','chaos'])axisG2AddTotals(dst.transition[k],src.transition[k]);
}
function axisG2TraceComparison(snapshot,row,date,p,baseline,now=Date.now()){
 const q=axisG2TraceTotals();q.eligible=1;
 const mt=p.traceComparison;
 const verifiedMT=mt?.hit&&mt.traceTrial===true&&axisG2TracePredictionValid(row?.morningG2Trace,row,date)?mt:null;
 q.categoryTen.morning=axisG2TenCategoryResult(p);
 q.categoryTen.before=axisG2TenCategoryResult(baseline);
 q.categoryTen.morningTrace=axisG2TenCategoryResult(verifiedMT);
 q.categoryTen.beforeTrace=axisG2TenCategoryResult(null);
 q.selectedTen.morningBefore=axisG2TenPairCompare(p,baseline);
 q.selectedTen.morningTrace=axisG2TenPairCompare(p,verifiedMT);
 const t=snapshot?.tracePrediction;
 // Independent validated TRACE view must not depend on baseline before availability.
 const bt=verifiedMT&&t&&axisG2TracePredictionValid(t,row,date,{capturedAt:snapshot.beforeCapturedAt})&&axisG2FrozenBefore({...snapshot,prediction:t},row,date,p,now,false,false,true);
 q.categoryTen.beforeTrace=axisG2TenCategoryResult(bt);
 q.selectedTen.beforeTrace=axisG2TenPairCompare(baseline,bt);
 q.selectedTen.traceBefore=axisG2TenPairCompare(verifiedMT,bt);
 if(!verifiedMT){q.missingMorningTrace=1;return q;}
 if(!baseline?.hit){q.missingBefore=1;return q;}
 if(!bt?.hit){q.missingBeforeTrace=1;return q;}
 q.matched=1;
 const actual=p.actual.split('-'),pay=Number.isSafeInteger(p.payout)&&p.payout>0?p.payout:null;
 q.payoutMatched=+(pay!==null);
 for(const [key,x] of [['morning',p],['before',baseline],['morningTrace',mt],['beforeTrace',bt]]){
  const m=q[key];m.exact=+(x.order.join('-')===p.actual);
  for(const [j,k] of [[0,'first'],[1,'second'],[2,'third']])m[k]=+(String(x.order[j])===actual[j]);
  m.mainHits=+x.hit.main;m.upsetHits=+x.hit.upset;m.eitherHits=+(x.hit.main||x.hit.upset);
  if(pay!==null){m.mainReturn=m.mainHits*pay;m.upsetReturn=m.upsetHits*pay;}
 }
 // Descriptive relative-weight transition, not the nationwide fixed 20R category.
 // Compare raw group mass, with explicit tie order. Outside contains 100 orders.
 if(axisG2InverseMetricsValid(mt.traceInverseMetrics)&&axisG2InverseMetricsValid(t.traceInverseMetrics,true)){
  const cls=m=>[['main',m.main],['upset',m.upset],['chaos',Math.max(0,1-m.main-m.upset)]].sort((a,b)=>b[1]-a[1])[0][0];
  const a=cls(mt.traceInverseMetrics),b=cls(t.traceInverseMetrics);q.transitionMatched=1;q.transitionChanged=+(a!==b);q.transition[a][b]=1;
 }
 return q;
}
async function axisMemberG2FrozenVenueDay(date,env,readArchive=axisMemberVenueArchiveReader(env,date)){
 if(env.AXIS_MEMBER_DATA_APPROVED!=='1'&&!(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'))return null;
 if(date<'20261210')return null;
 const shared=await readArchive();if(!shared)return null;
 const {morning,archive}=shared,nation=axisG2FrozenTotals(),venues={},rows=new Map(morning.records.map(r=>[r.venue+':'+r.race,r]));
 const trials=date>='20261211'?{nation:axisG2TrialTotals(),venues:{}}:null;
 const trace=date>='20261212'?{nation:axisG2TraceTotals(),venues:{}}:null;
 const candidates=axisG2MorningRows(morning.records,date,archive).filter(p=>['match','different'].includes(p.status)&&p.hit&&Number.isInteger(p.venue)&&p.venue>=1&&p.venue<=24&&Number.isInteger(p.race)&&p.race>=1&&p.race<=12);
 const keys=candidates.map(p=>'g2-before-frozen:v1:'+date+':'+p.venue+':'+p.race),saved=new Map();
 for(let i=0;i<keys.length;i+=100){const group=keys.slice(i,i+100),values=await env.MORNING_KV.get(group,'text');if(!values||typeof values.get!=='function')throw Error('G2 frozen bulk read unavailable');for(const k of group)saved.set(k,values.get(k));}
 for(let i=0;i<candidates.length;i++){
  const p=candidates[i],v=venues[p.venue]??=axisG2FrozenTotals(),q=axisG2FrozenTotals();q.eligible=1;
  const raw=saved.get(keys[i]);let frozen=null,snapshot=null;const row=rows.get(p.venue+':'+p.race);
  if(raw==null)q.missing=1;else{try{snapshot=JSON.parse(raw);frozen=axisG2FrozenBefore(snapshot,row,date,p);}catch{}if(!frozen)q.invalid=1;}
  if(trials){const t=axisG2TrialComparison(snapshot,row,date,p,frozen);axisG2AddTrialTotals(trials.nation,t);axisG2AddTrialTotals(trials.venues[p.venue]??=axisG2TrialTotals(),t);}
  if(trace){const t=axisG2TraceComparison(snapshot,row,date,p,frozen);axisG2TraceAddTotals(trace.nation,t);axisG2TraceAddTotals(trace.venues[p.venue]??=axisG2TraceTotals(),t);}
  if(frozen){
   const actual=p.actual.split('-');q.matched=1;q.exact=+(frozen.order.join('-')===p.actual);q.morningExact=+(p.order.join('-')===p.actual);
   for(const [j,k,m] of [[0,'first','morningFirst'],[1,'second','morningSecond'],[2,'third','morningThird']]){q[k]=+(String(frozen.order[j])===actual[j]);q[m]=+(String(p.order[j])===actual[j]);}
   q.mainHits=+frozen.hit.main;q.upsetHits=+frozen.hit.upset;q.eitherHits=+(frozen.hit.main||frozen.hit.upset);q.morningMainHits=+p.hit.main;q.morningUpsetHits=+p.hit.upset;q.morningEitherHits=+(p.hit.main||p.hit.upset);
   if(Number.isSafeInteger(p.payout)&&p.payout>0){q.payoutMatched=1;q.mainReturn=q.mainHits*p.payout;q.upsetReturn=q.upsetHits*p.payout;q.morningMainReturn=q.morningMainHits*p.payout;q.morningUpsetReturn=q.morningUpsetHits*p.payout;}
  }
  axisG2AddTotals(nation,q);axisG2AddTotals(v,q);
 }
 return {nation,venues,...(trials?{trials}:{}),...(trace?{trace}:{})};
}
async function axisMemberVenueRates(request,env){
 const date=new URL(request.url).searchParams.get('date')||'',today=jstDateFromUtc(new Date());
 const base=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!/^20[0-9]{6}$/.test(date)||!Number.isFinite(base)||new Date(base).toISOString().slice(0,10).replaceAll('-','')!==date||date>today)return reply(request,{error:'Invalid date'},400);
 // Keep the existing source approval boundary. Never expose underlying research responses.
 if(env.AXIS_MEMBER_DATA_APPROVED!=='1'&&env.AXIS_MEMBER_MORNING_APPROVED!=='1')return reply(request,{date,status:'approval_pending',days:0,venues:{}});
 const keys=['matched','main6Hits','mainHits','upsetHits','eitherHits'],empty=()=>Object.fromEntries(keys.map(k=>[k,0])),nation=empty(),venues={};
 const valid=q=>q&&keys.every(k=>Number.isSafeInteger(q[k])&&q[k]>=0&&q[k]<=q.matched)&&q.main6Hits<=q.mainHits&&q.eitherHits===q.mainHits+q.upsetHits;
 let days=0,selectedDay=null;const g2={days:0,selectedDay:null,nation:{matched:0,exact:0,firstCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0},venues:{}};const morningG=env.AXIS_MEMBER_DATA_APPROVED==='1'?{days:0,selectedDay:null,nation:{matched:0,exact:0,firstCorrect:0},venues:{}}:null;const g2Before=(env.AXIS_MEMBER_DATA_APPROVED==='1'||(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'))?{days:0,selectedDay:null,nation:{matched:0,exact:0,morningExact:0,morningFirstCorrect:0,firstCorrect:0,morningSecondCorrect:0,secondCorrect:0,morningThirdCorrect:0,thirdCorrect:0,morningTopThreeCorrect:0,topThreeCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0,morningMainHits:0,morningUpsetHits:0,morningEitherHits:0,payoutMatched:0,mainReturn:0,upsetReturn:0,morningMainReturn:0,morningUpsetReturn:0},venues:{}}:null;
 const g2Frozen=g2Before?{days:0,selectedDay:null,nation:axisG2FrozenTotals(),venues:{}}:null;
 const g2Trials=g2Before?{days:0,selectedDay:null,nation:axisG2TrialTotals(),venues:{}}:null;
 const g2TraceRates=g2Before&&date>='20261212'?{days:0,selectedDay:null,nation:axisG2TraceTotals(),venues:{}}:null;
 await Promise.all([0,1,2,3].map(async n=>{
  const d=new Date(base-n*86400000).toISOString().slice(0,10).replaceAll('-','');
  const readArchive=axisMemberVenueArchiveReader(env,d);
   if(g2Frozen)try{const b=await axisMemberG2FrozenVenueDay(d,env,readArchive);if(b){if(n===0)g2Frozen.selectedDay=b;else{g2Frozen.days++;axisG2AddTotals(g2Frozen.nation,b.nation);for(const [v,q] of Object.entries(b.venues))axisG2AddTotals(g2Frozen.venues[v]??=axisG2FrozenTotals(),q);}if(g2TraceRates&&b.trace){if(n===0)g2TraceRates.selectedDay=b.trace;else{g2TraceRates.days++;axisG2TraceAddTotals(g2TraceRates.nation,b.trace.nation);for(const [v,q] of Object.entries(b.trace.venues))axisG2TraceAddTotals(g2TraceRates.venues[v]??=axisG2TraceTotals(),q);}}if(b.trials){if(n===0)g2Trials.selectedDay=b.trials;else{g2Trials.days++;axisG2AddTrialTotals(g2Trials.nation,b.trials.nation);for(const [v,q] of Object.entries(b.trials.venues))axisG2AddTrialTotals(g2Trials.venues[v]??=axisG2TrialTotals(),q);}}}}catch{}
  if(g2Before)try{const b=await axisMemberG2BeforeVenueDay(d,env,readArchive);if(b){if(n===0)g2Before.selectedDay=b;else{g2Before.days++;g2Before.audit??={};g2Before.auditVenues??={};for(const [k,n] of Object.entries(b.audit||{}))g2Before.audit[k]=(g2Before.audit[k]||0)+n;for(const [v,q] of Object.entries(b.auditVenues||{})){const dst=g2Before.auditVenues[v]??={};for(const [k,n] of Object.entries(q))dst[k]=(dst[k]||0)+n;}for(const k of Object.keys(g2Before.nation))g2Before.nation[k]+=b.nation[k];for(const [v,q] of Object.entries(b.venues)){const dst=g2Before.venues[v]??={matched:0,exact:0,morningExact:0,morningFirstCorrect:0,firstCorrect:0,morningSecondCorrect:0,secondCorrect:0,morningThirdCorrect:0,thirdCorrect:0,morningTopThreeCorrect:0,topThreeCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0,morningMainHits:0,morningUpsetHits:0,morningEitherHits:0,payoutMatched:0,mainReturn:0,upsetReturn:0,morningMainReturn:0,morningUpsetReturn:0};for(const k of Object.keys(dst))dst[k]+=q[k];}}}}catch{}
  if(morningG)try{const b=await axisMemberMorningGVenueDay(d,env,readArchive);if(b){if(n===0)morningG.selectedDay=b;else{morningG.days++;for(const k of ['matched','exact','firstCorrect'])morningG.nation[k]+=b.nation[k];for(const [v,q] of Object.entries(b.venues)){const dst=morningG.venues[v]??={matched:0,exact:0,firstCorrect:0};for(const k of ['matched','exact','firstCorrect'])dst[k]+=q[k];}}}}catch{}
  try{const b=await axisMemberG2VenueDay(d,env,readArchive);if(b){if(n===0)g2.selectedDay=b;else{g2.days++;for(const k of Object.keys(g2.nation))g2.nation[k]+=b.nation[k];for(const [v,q] of Object.entries(b.venues)){const dst=g2.venues[v]??={matched:0,exact:0,firstCorrect:0,ticketMatched:0,mainHits:0,upsetHits:0,eitherHits:0};for(const k of Object.keys(dst))dst[k]+=q[k];}}}}catch{}
  try{
   const a=await axisMemberOfficialVenueDay(d,env,readArchive),entries=Object.entries(a?.venues||{});
   if(a?.version!=='official_only_gplus_v1'||!valid(a)||!entries.every(([v,b])=>/^([1-9]|1[0-9]|2[0-4])$/.test(v)&&valid(b))||!keys.every(k=>entries.reduce((sum,[,b])=>sum+b[k],0)===a[k]))return;
   if(n===0){selectedDay={nation:Object.fromEntries(keys.map(k=>[k,a[k]])),venues:a.venues};return;}
   days++;
   for(const k of keys)nation[k]+=a[k];
   for(const [v,b] of entries){const dst=venues[v]??=empty();for(const k of keys)dst[k]+=b[k];}
  }catch{}
 }));
 const legacyAvailable=!!(days||selectedDay);
 const available=legacyAvailable||[g2,morningG,g2Before,g2Frozen].some(q=>q&&(q.days||q.selectedDay));
 return reply(request,{date,status:available?'ok':'unavailable',legacyAvailable,days,nation,venues,selectedDay,g2,morningG,g2Before,g2Frozen,g2Trials,...(g2TraceRates?{g2TraceRates}:{})});
}
function axisMemberWeatherValues(w){
 if(w?.verified!==true||!Number.isFinite(w.windSpeed)||w.windSpeed<0||w.windSpeed>60||!Number.isFinite(w.waveHeight)||w.waveHeight<0||w.waveHeight>500)return null;
 return {windSpeed:w.windSpeed,waveHeight:w.waveHeight,windDirection:w.windDirectionVerified===true&&typeof w.windDirection==='string'&&w.windDirection.trim()?w.windDirection.trim().slice(0,80):null};
}
function axisMemberSavedWeather(row,env,before){
 if(env?.AXIS_MEMBER_OFFICIAL_CARD_APPROVED!=='1'||!row||!before)return null;
 const capture=Date.parse(before.capturedAt),deadline=Date.parse(row.deadlineAt),morning=Date.parse(row.capturedAt);
 if(before.date!==row.date||before.venue!==row.venue||before.race!==row.race||Date.parse(before.deadlineAt)!==deadline||!(capture>=morning&&capture<deadline&&capture<=Date.now()&&deadline-capture<=900000))return null;
 return axisMemberWeatherValues(before.weather);
}
function axisMemberSavedRacers(row,env,before=null){
 if(env?.AXIS_MEMBER_OFFICIAL_CARD_APPROVED!=='1'||!row)return [];
 const card=row.raceCard,racers=card?.racers,stats=card?.statsByBoat;
 if(!Array.isArray(racers)||racers.length!==6||!Array.isArray(stats)||stats.length!==6||new Set(racers.map(x=>x?.boat)).size!==6||new Set(stats.map(x=>x?.boat)).size!==6||!racers.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&/^\d{4}$/.test(String(x.racerId))&&typeof x.name==='string'&&x.name.trim())||!stats.every(x=>racers.some(y=>x?.boat===y.boat&&String(x.racerId)===String(y.racerId))))return [];
 const metric=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
 const capture=Date.parse(before?.capturedAt||''),deadline=Date.parse(row.deadlineAt),morning=Date.parse(row.capturedAt);
 const timed=before?.date===row.date&&before.venue===row.venue&&before.race===row.race&&Date.parse(before.deadlineAt)===deadline&&Number.isFinite(capture)&&capture>=morning&&capture<deadline&&capture<=Date.now()&&deadline-capture<=900000;
 const ex=timed?before.exhibition:null,st=timed?before.start:null;
 const exOK=ex?.verified===true&&Array.isArray(ex.rows)&&ex.rows.length===6&&new Set(ex.rows.map(v=>v.boat)).size===6&&ex.rows.every(v=>racers.some(a=>a.boat===v.boat&&typeof v.name==='string'&&last50RacerNamesMatch(a.name,v.name))&&Number.isFinite(v.exhibitionTime)&&v.exhibitionTime>=5&&v.exhibitionTime<=9);
 const stOK=exOK&&yellowStartValid(st);
 const scores=yellowScoresValid(row.rankedScores)?row.rankedScores:null;
 const p=stOK?before.researchPrediction:null,pt=Date.parse(p?.capturedAt||'');
 const adjusted=scores&&p?.status==='provisional_not_calibrated'&&p.method==='morning_plus_verified_exhibition_start_v1'&&p.morningCapturedAt===row.capturedAt&&Number.isFinite(pt)&&pt>=morning&&pt<=capture&&pt<deadline&&deadline-pt<=900000&&(p.exhibitionApplied===true||p.startApplied===true)&&p.weatherApplied===false&&p.makulaboApplied===false&&yellowScoresValid(p.rankedScores)?p.rankedScores:null;
 return stats.map(x=>{const e=exOK?ex.rows.find(v=>v.boat===x.boat):null,t=stOK?st.rows.find(v=>v.boat===x.boat):null;return {boat:x.boat,name:racers.find(y=>y.boat===x.boat).name.slice(0,30),national:metric(x.nationwide?.winRate,10),local:metric(x.local?.winRate,10),nationalSecond:metric(x.nationwide?.secondPlaceRate,100),nationalThird:metric(x.nationwide?.thirdPlaceRate,100),localSecond:metric(x.local?.secondPlaceRate,100),localThird:metric(x.local?.thirdPlaceRate,100),motor:metric(x.motor?.secondPlaceRate,100),motorThird:metric(x.motor?.thirdPlaceRate,100),averageST:metric(x.averageST,.5),exhibitionTime:e?.exhibitionTime??null,exhibitionST:typeof t?.startTiming==='string'&&/^[FL]\.?\d{1,2}$/.test(t.startTiming)?t.startTiming:metric(t?.startTiming,1),course:t?.course??null,tilt:Number.isFinite(e?.tilt)&&e.tilt>=-2&&e.tilt<=3?e.tilt:null,score:scores?.find(v=>v.boat===x.boat)?.score??null,beforeScore:adjusted?.find(v=>v.boat===x.boat)?.score??null};}).sort((a,b)=>a.boat-b.boat);
}
// Approved, identity-checked card fallback. Recovery remains outside the morning G2 cohort.
async function axisMemberApprovedCard(env,date,venue,race){
 if(env?.AXIS_MEMBER_OFFICIAL_CARD_APPROVED!=='1'||!env.MORNING_KV)return null;
 for(const [key,recovery] of [['morning:'+date,false],['morning-recovery:v1:'+date,true]]){
  try{
   const state=JSON.parse(await env.MORNING_KV.get(key)||'null');
   if(state?.date!==date||!Array.isArray(state.records)||(recovery&&state.version!==1))continue;
   const rows=state.records.filter(x=>x?.venue===venue&&x?.race===race);
   if(rows.length>1)return null;
   if(rows.length!==1)continue;
   const row=rows[0];
   if(!validSavedMorningRecord(row,date)||Date.parse(row.capturedAt)>Date.now()||(recovery&&(row.collectionPhase!=='outside_morning_window'||new Date(Date.parse(row.capturedAt)+9*3600000).getUTCHours()<9)))continue;
   const racers=axisMemberSavedRacers(row,env).map(({score,beforeScore,...card})=>({...card,score:env.AXIS_MEMBER_DATA_APPROVED==='1'?score:null}));
   if(racers.length===6)return {date,venue,race,racers,deadlineAt:row.deadlineAt,racerScoreSource:'morning_saved',cardSource:recovery?'recovery':'morning'};
  }catch{}
 }
 return null;
}
async function axisMemberSaved(request,env){
 const u=new URL(request.url),today=jstDateFromUtc(new Date()),date=u.searchParams.get('date')||today,venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
 const dt=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!/^20[0-9]{6}$/.test(date)||!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10).replaceAll('-','')!==date||date>today||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid selection'},400);
 // Fail closed until a source review explicitly permits the stored input dataset.
 const boats=u.searchParams.get('boats'),styles=u.searchParams.get('styles');
 if(u.searchParams.get('g2Only')==='1'){
  if(boats!==null||styles!==null)return reply(request,{ready:false,reason:'invalid_selection'},400);
  if((env.AXIS_MEMBER_DATA_APPROVED!=='1'&&!(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1'))||!env.MORNING_KV)return reply(request,{ready:false,reason:'approval_pending'});
  try{
   const kv=env.MORNING_KV,[m,a,b,f]=await Promise.all([kv.get('morning:'+date),kv.get('result-archive:v1:'+date),kv.get('before-archive:v1:'+date),readAxisG2FrozenBefore(kv,date,venue,race)]);
   const data=axisSharedG2Data(JSON.parse(m||'null'),date,venue,race,JSON.parse(a||'null'),JSON.parse(b||'null'),null,f);
   return reply(request,{ready:!!data.g2Comparison,date,venue,race,...data});
  }catch{return reply(request,{ready:false,date,venue,race,reason:'g2_saved_unavailable'});}
 }
 if(u.searchParams.get('cardOnly')==='1'){
  if(boats!==null||styles!==null)return reply(request,{ready:false,reason:'invalid_selection'},400);
  if(env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED!=='1'||!env.MORNING_KV)return reply(request,{ready:false,reason:'approval_pending'});
  try{
   const card=await axisMemberApprovedCard(env,date,venue,race);
   return reply(request,card?{...card,ready:true,cardOnly:true}:{ready:false,date,venue,race,racers:[],cardOnly:true,reason:'saved_card_unavailable'});
  }catch{return reply(request,{ready:false,reason:'saved_card_unavailable'});}
 }
 let manual=null;
 if(boats!==null||styles!==null){manual=manualYellowFormation((boats||'').split('-').map(Number),(styles||'').split('').map(x=>x==='?'?null:x));if(!manual)return reply(request,{ready:false,reason:'invalid_manual_formation'},400);}
 const fallback=async()=>{try{
  // Morning G2 is already approved for the morning list. Read the same verified
  // saved record independently of live official review; never expose raw archive data.
  const g2Pending=env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.MORNING_KV?(async()=>{try{
   const [m,a]=await Promise.all([env.MORNING_KV.get('morning:'+date),env.MORNING_KV.get('result-archive:v1:'+date)]);
   const state=JSON.parse(m||'null'),archive=JSON.parse(a||'null');
   const morningData=axisSharedG2Data(state,date,venue,race,archive,null);
   if(!morningData.g2Comparison||env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED!=='1')return morningData;
   const [beforeRead,frozenRead]=await Promise.allSettled([env.MORNING_KV.get('before-archive:v1:'+date),manual?Promise.resolve(null):readAxisG2FrozenBefore(env.MORNING_KV,date,venue,race)]);
    let before=null;try{if(beforeRead.status==='fulfilled')before=JSON.parse(beforeRead.value||'null');}catch{}
    return axisSharedG2Data(state,date,venue,race,archive,before,manual,frozenRead.status==='fulfilled'?frozenRead.value:null);
  }catch{return null;}})():Promise.resolve(null);
  const [reviewResult,g2Result]=await Promise.allSettled([axisOfficialReview(date,venue,race,manual,env),g2Pending]);
  const review=reviewResult.status==='fulfilled'?reviewResult.value:null,g2Data=g2Result.status==='fulfilled'?g2Result.value:null;
  const result=review||{ready:false,reason:'official_inputs_unavailable'};
  if(manual&&(!result.ready||result.closed||!Number.isFinite(Date.parse(result.deadlineAt))||Date.now()>=Date.parse(result.deadlineAt)||result.manualApplied!==true)&&g2Data)g2Data.g2BeforeReference=null;
  const card=!result.ready&&!manual?await axisMemberApprovedCard(env,date,venue,race):null;
  return reply(request,card||g2Data?.g2Comparison?{...result,date,venue,race,...(card||{}),...(g2Data?.g2Comparison?g2Data:{})}:result);
 }catch(error){console.warn('member_official_review_failed',date,venue,race,String(error?.name||'Error'));return reply(request,{ready:false,reason:'official_inputs_unavailable'},503);}};
 if(manual||env.AXIS_MEMBER_DATA_APPROVED!=='1')return fallback();
 try{
  const state=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
  const m=(state?.records||[]).find(x=>x.venue===venue&&x.race===race&&validSavedMorningRecord(x,date));
  if(!m)return fallback();
  const f=JSON.parse(await env.MORNING_KV.get('research-g:v1:'+date+':'+venue+':'+race)||'null');
  if(f?.date!==date||f.venue!==venue||f.race!==race||f.morningCapturedAt!==m.capturedAt||f.deadlineAt!==m.deadlineAt||!(Date.parse(f.savedAt)>=Date.parse(m.capturedAt)&&Date.parse(f.savedAt)<Date.parse(m.deadlineAt)&&Date.parse(f.savedAt)<=Date.now())||!validFrozenResearchG(f.prediction))return fallback();
  const id=venue+':'+race;
  // Independent reads after frozen morning validation; optional read failures remain isolated.
  const [resultRead,pairRead,beforeRead,frozenRead]=await Promise.allSettled([
   env.MORNING_KV.get('result-archive:v1:'+date),
   env.MORNING_KV.get('yellow-final:v2:'+date+':'+id+':pair'),
   env.MORNING_KV.get('before-archive:v1:'+date),
    readAxisG2FrozenBefore(env.MORNING_KV,date,venue,race)
   ]);
  if(resultRead.status!=='fulfilled')throw resultRead.reason;
  const archive=JSON.parse(resultRead.value||'null'),r=archive?.date===date?archive.records?.[id]:null;
  const closed=Date.now()>=Date.parse(f.deadlineAt),excluded=closed&&archive?.date===date&&(Boolean(archive.exclusions?.[id])||r?.refundStatus==='yes');
  const valid=closed&&!excluded&&r?.verified===true&&r.date===date&&r.venue===venue&&r.race===race&&Array.isArray(r.finishOrder)&&r.finishOrder.length===6&&new Set(r.finishOrder).size===6&&r.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
  const actual=valid?r.finishOrder.slice(0,3).join('-'):null;
  const outcome=excluded?'excluded':actual?[...f.prediction.main,...f.prediction.upset].some(x=>x.join('-')===actual)?'hit':'miss':'pending';
  const settlement=closed?(excluded?(archive.exclusions?.[id]||r):r):null;
  const officialPayout=settlement?.payouts?.length===1?settlement.payouts[0]:null;
  const payout=officialPayout&&Number.isSafeInteger(officialPayout.yen)&&officialPayout.yen>0&&(!actual||officialPayout.combination===actual)?officialPayout.yen:null;
  // Only return archived methods with matching race identity and predeadline timestamps.
  const packMember=(p,rows)=>p?.main?.length===10&&p.upset?.length===4&&[...p.main,...p.upset].every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6))&&new Set([...p.main,...p.upset].map(t=>t.join('-'))).size===14?{main:p.main,upset:p.upset,predictedOrder:yellowScoresValid(rows)?rows.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat):null,hit:actual&&!excluded?{main:p.main.some(t=>t.join('-')===actual),upset:p.upset.some(t=>t.join('-')===actual)}:null}:null;
  let plus=null,normal=null,localBase=null;
  const local=m.localMorning?.rankedScores;
  if(yellowScoresValid(local)){const p=rankServerYellowTrifectaCandidates(local,0,null);localBase=packMember(p,local);if(localBase)localBase.referenceRecalculation=true;}
  try{
   if(pairRead.status!=='fulfilled')throw pairRead.reason;
   const pair=JSON.parse(pairRead.value||'null'),q=pair?.snapshots?.[1],saved=Date.parse(q?.savedAt);
   if(pair?.date===date&&pair.venue===venue&&pair.race===race&&q?.mode===1&&q.date===date&&q.venue===venue&&q.race===race&&q.morningCapturedAt===m.capturedAt&&q.deadlineAt===m.deadlineAt&&saved>=Date.parse(m.capturedAt)&&saved<Date.parse(m.deadlineAt)&&saved<=Date.now()){
    const g=q.researchGOfficial;
    if(validResearchGPlus(g)&&g.comparisonVersion==='official_only_gplus_v1'&&g.externalRecentUsed===false&&g.recentCount===0){plus=packMember(g,g.rankedScores);if(plus)Object.assign(plus,axisMemberEntryDetails(g));}
    normal=packMember(q.picks,q.rows);
   }
  }catch{}
  const frozen=frozenRead.status==='fulfilled'?frozenRead.value:null;
   let g2Data=axisSharedG2Data(state,date,venue,race,archive,null,null,frozen),savedBefore=null;
  try{if(beforeRead.status!=='fulfilled')throw beforeRead.reason;const beforeArchive=JSON.parse(beforeRead.value||'null');savedBefore=beforeArchive?.date===date?beforeArchive.records?.[id]:null;g2Data=axisSharedG2Data(state,date,venue,race,archive,beforeArchive,null,frozen);}catch{/* keep valid saved morning data */}
  const savedRacers=axisMemberSavedRacers(m,env,savedBefore);
 const replay=rankFrozenResearchG(m.rankedScores,f.prediction.version),verifiedOrder=replay&&JSON.stringify([replay.main,replay.upset])===JSON.stringify([f.prediction.main,f.prediction.upset])?replay.predictedOrder:null;
  return reply(request,{ready:true,date,venue,race,...g2Data,racers:savedRacers,weatherValues:savedRacers.length===6?axisMemberSavedWeather(m,env,savedBefore):null,racerScoreSource:'morning_saved',deadlineAt:f.deadlineAt,main:f.prediction.main,upset:f.prediction.upset,closed,excluded,morning:{main:f.prediction.main,upset:f.prediction.upset,predictedOrder:verifiedOrder,hit:actual&&!excluded?{main:f.prediction.main.some(x=>x.join('-')===actual),upset:f.prediction.upset.some(x=>x.join('-')===actual)}:null},normal,plus,localBase,actual,outcome,payout,exclusionReason:excluded?(settlement.refundStatus==='yes'?'返還':(settlement.boats||[]).map(x=>x.status).join('、')||'集計対象外'):null,refundStatus:settlement?.refundStatus||'unknown'});
 }catch(error){console.warn('member_saved_read_failed',date,venue,race,String(error?.name||'Error'));return fallback();}
}
const axisAccessKeys = new Map();
function axisAccessDecode(part){
 if(typeof part!=='string'||!part||!/^[A-Za-z0-9_-]+$/.test(part))throw Error('Invalid token encoding');
 return Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')),x=>x.charCodeAt(0));
}
function axisAccessList(value){return typeof value==='string'?new Set(value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)):new Set();}
function axisDirectoryStub(env){return env.AXIS_ACCESS_DIRECTORY.get(env.AXIS_ACCESS_DIRECTORY.idFromName('axis6-access-v1'));}
async function axisReadDirectory(env){
 const r=await axisDirectoryStub(env).fetch('https://axis-directory.internal/directory');
 if(!r.ok)throw Error('Directory unavailable');
 const data=await r.json();
 if(!Number.isSafeInteger(data.revision)||data.revision<0||!Array.isArray(data.entries)||!Array.isArray(data.audit)||!data.entries.every(x=>typeof x.email==='string'&&['allowed','blocked','trial','paid','requested'].includes(x.status))||new Set(data.entries.map(x=>x.email)).size!==data.entries.length)throw Error('Invalid directory');
 return data;
}
// Log only fixed diagnostic codes; never include JWTs, claims, headers or identity values.
function axisAuthReject(code){console.warn('AXIS_AUTH_REJECT',code);return {status:401};}
export async function axisAccessVerify(request,env){
 const issuer=env.AXIS_ACCESS_ISSUER,audience=env.AXIS_ACCESS_AUD;
 if(typeof issuer!=='string'||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||typeof audience!=='string'||!audience.trim())return {status:503};
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16384)return axisAuthReject('token_missing_or_oversize');
 let verificationStage='decode';
 try{
  const parts=token.split('.');if(parts.length!==3)return axisAuthReject('token_structure');
  const decode=p=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(axisAccessDecode(p)));
  const head=decode(parts[0]),claims=decode(parts[1]),now=Math.floor(Date.now()/1000);
  if(head.alg!=='RS256'||typeof head.kid!=='string'||!head.kid||head.crit!==undefined)return axisAuthReject('token_header');
  if(claims.iss!==issuer)return axisAuthReject('issuer_mismatch');
  const audienceMatches=typeof claims.aud==='string'?claims.aud===audience:Array.isArray(claims.aud)&&claims.aud.length>0&&claims.aud.every(a=>typeof a==='string')&&claims.aud.includes(audience);
  if(!audienceMatches)return axisAuthReject('audience_mismatch');
  if(!Number.isFinite(claims.exp)||claims.exp<=now)return axisAuthReject('expiration_invalid');
  if(!Number.isFinite(claims.iat)||claims.iat>now+30||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)))return axisAuthReject('issued_or_not_before_invalid');
  verificationStage='key_cache';
  let cached=axisAccessKeys.get(issuer);
  if(!cached||cached.until<=Date.now()){
   verificationStage='key_fetch';
   // Older Workers compatibility dates reject redirect:'error' before sending the request.
   // Manual mode plus strict HTTP 200 preserves fail-closed redirect handling.
   const res=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual',signal:AbortSignal.timeout(5000)});
   if(res.status!==200){console.warn('AXIS_AUTH_KEY_HTTP',res.status);return {status:503};}
   verificationStage='key_response';
   const data=await res.json();if(!Array.isArray(data.keys))return {status:503};
   cached={keys:data.keys,until:Date.now()+300000};axisAccessKeys.set(issuer,cached);
  }
  verificationStage='key_selection';
  const jwk=cached.keys.find(k=>k.kid===head.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
  if(!jwk)return axisAuthReject('signing_key_not_found');
  verificationStage='key_import';
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  verificationStage='signature_verify';
  const ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,axisAccessDecode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));
  if(!ok)return axisAuthReject('signature_invalid');
  verificationStage='identity';
  // Machine identities are independent of human administrators.
  if(typeof claims.common_name==='string'&&claims.sub===''&&!claims.email){
   const allowed=typeof env.AXIS_SERVICE_CLIENT_ID==='string'&&env.AXIS_SERVICE_CLIENT_ID.length>0&&claims.common_name===env.AXIS_SERVICE_CLIENT_ID;
   return allowed?{status:200,role:'service'}:{status:403};
  }
  const email=typeof claims.email==='string'?claims.email.trim().toLowerCase():'';
  // Only log identity shape after cryptographic verification, never identity values.
  if(env.AXIS_AUTH_DIAGNOSTIC==='1')console.log('AXIS_SIGNED_IDENTITY',JSON.stringify({emailPresent:!!email,emailValid:!!email&&email.length<=254&&email.includes('@'),subjectPresent:typeof claims.sub==='string'&&!!claims.sub,adminMatches:axisAccessList(env.AXIS_ADMIN_EMAILS).has(email)}));
  if(!email||email.length>254||!email.includes('@')||typeof claims.sub!=='string'||!claims.sub)return {status:403};
  // Explicit allowlists, checked on every external request. Never trust unsigned identity headers.
  
  const admins=axisAccessList(env.AXIS_ADMIN_EMAILS),users=axisAccessList(env.AXIS_USER_EMAILS),blocked=axisAccessList(env.AXIS_BLOCKED_EMAILS);
  if(!admins.size)return {status:503};
  if(blocked.has(email))return {status:403};
  if(admins.has(email))return {status:200,role:'admin',email};
  let entry=null;
  if(env.AXIS_ACCESS_DIRECTORY){
   try{const directory=await axisReadDirectory(env);entry=directory.entries.find(x=>x.email===email);}catch{return {status:503};}
  }else if(env.AXIS_DIRECTORY_REQUIRED==='1')return {status:503};
  if(entry?.status==='blocked')return {status:403};
  if(entry?.status==='requested'||(!entry&&!users.has(email)&&env.AXIS_PUBLIC_HOST_ONLY==='1'))return {status:200,role:'applicant',email,requested:entry?.status==='requested'};
  if(entry?.status==='paid'&&(!Number.isSafeInteger(entry.expiresAt)||entry.expiresAt<=Date.now()))return {status:403,reason:'paid_expired'};
  if(entry?.status==='trial'&&entry.expiresAt!==null&&(!Number.isSafeInteger(entry.expiresAt)||entry.expiresAt<=Date.now()))return {status:403,reason:'trial_expired'};
  if(entry&&['trial','paid','allowed'].includes(entry.status)&&(entry.requireTerms===true||env.AXIS_TERMS_REQUIRED==='1')&&entry.termsVersion!==AXIS_TERMS_VERSION)return {status:200,role:'member',email,consentRequired:true};
  if(entry?.status==='paid')return {status:200,role:'member',email,expiresAt:entry.expiresAt};
  if(entry?.status==='trial'){
   // Check the account deadline even when the browser cookie has been removed.
   if(entry.expiresAt!==null&&(!Number.isSafeInteger(entry.expiresAt)||entry.expiresAt<=Date.now()))return {status:403,reason:'trial_expired'};
   try{const cookie=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-axis-browser=([a-f0-9-]{36})(?:;|$)/i);if(!cookie)return {status:428,deviceSetup:true};const device=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cookie[1].toLowerCase()))),b=>b.toString(16).padStart(2,'0')).join('');const r=await axisDirectoryStub(env).fetch('https://axis-directory.internal/trial',{method:'POST',body:JSON.stringify({email,device})});if(r.status===403){const d=await r.json();return {status:403,reason:d.error==='Trial expired'?'trial_expired':d.error==='Administrator review required'?'review_required':'denied'};}if(!r.ok)return {status:503};const d=await r.json();if(!Number.isSafeInteger(d.expiresAt)||d.expiresAt<=Date.now())return {status:403,reason:'trial_expired'};return {status:200,role:'member',email,expiresAt:d.expiresAt};}catch{return {status:503};}
  }
  return entry?.status==='allowed'||users.has(email)?{status:200,role:'member',email}:{status:403};
 }catch(e){
  const kind=['TypeError','DataError','OperationError','NotSupportedError','InvalidAccessError','AbortError','TimeoutError','SyntaxError','Error'].includes(e?.name)?e.name:'Other';
  console.warn('AXIS_AUTH_EXCEPTION',JSON.stringify({stage:verificationStage,kind}));
  // A key-service outage is not proof of invalid user credentials. Still deny every protected request.
  if(verificationStage==='key_fetch'||verificationStage==='key_response')return {status:503};
  return axisAuthReject('verification_exception');
 }
}

const workerHandler = {
  async scheduled(event,env,ctx) {
    // Route using the scheduled UTC hour rather than the provider's cron-string formatting.
    const scheduledTime=event.scheduledTime;
    const hour=new Date(scheduledTime).getUTCHours();
    const mode=hour===23?'morning':hour>=15?'result':'before';
    ctx.waitUntil((async()=>{
      const date=jstDateFromUtc(new Date(scheduledTime-(mode==='result'?86400000:0)));
      const key='scheduler-health:v1:'+mode+':'+date;
      const status={date,mode,scheduledAt:new Date(scheduledTime).toISOString(),cron:event.cron||null,status:'started'};
      const report=async()=>{try{await env.MORNING_KV.put(key,JSON.stringify(status),{expirationTtl:2592000});}catch(e){console.error('scheduler_health_write_failed',mode,String(e));}};
      // The health archive records the latest completed attempt; start events stay in logs.
      // Avoid consuming a second KV write on every five-minute invocation.
      if(typeof console?.log==='function')console.log('scheduler_started',JSON.stringify(status));
      try{
        if(mode==='morning'){
          // Collect imminent races even during the morning scan; keep failures independent.
          const tasks=await Promise.allSettled([runScheduledMorning(env,scheduledTime),runScheduledBeforeArchive(env,scheduledTime)]);
          status.morningCollection=tasks[0].status==='fulfilled'?(tasks[0].value??{status:'unreported'}):{status:'failed'};
          status.beforeArchive=tasks[1].status==='fulfilled'?(tasks[1].value??{status:'unreported'}):{status:'failed'};
          const failed=tasks.filter(x=>x.status==='rejected');
          if(failed.length)throw Error(failed.map(x=>String(x.reason?.message||x.reason)).join('; '));
        }
        else if(mode==='result'){
          // Rotate historical archive dates at night without increasing the existing per-run request budget.
          const minute=new Date(scheduledTime).getUTCMinutes();
          const hourJst=(new Date(scheduledTime).getUTCHours()+9)%24;
          const daysAgo=minute===20?2:minute===40?3:(hourJst>=2&&hourJst<=5?hourJst+2:1);
          status.resultArchive=await runScheduledResultArchive(env,scheduledTime,false,null,daysAgo);
        }
        else {
          const shared={};
          if(axisG2MorningFreezeWindow(date,Date.now()))try{status.g2MorningSelection=await freezeAxisG2MorningSelection(env,date);}catch(e){status.g2MorningSelection='failed';console.warn('g2_morning_selection_failed',String(e?.name||'Error'));}
          status.beforeArchive=await runScheduledBeforeArchive(env,scheduledTime,shared);
          if(!['cooldown','access_denied'].includes(status.beforeArchive?.status))status.resultArchive=await runScheduledResultArchive(env,scheduledTime,true,shared);
          else status.resultArchive={status:'deferred',reason:status.beforeArchive.status};
          if(new Date(scheduledTime).getUTCMinutes()%15===0&&!['cooldown','access_denied'].includes(status.beforeArchive?.status)){
            try{status.morningRecovery=await runScheduledMorningRecovery(env,scheduledTime,shared);}catch(error){status.morningRecovery={status:'failed',error:String(error?.message||error).slice(0,160)};}
            try{status.g2Supplement=await freezeAxisG2Supplement(env,date);}catch(error){status.g2Supplement='failed';console.warn('g2_supplement_failed',String(error?.name||'Error'));}
          }
        }
        status.status='finished';
      }catch(error){status.status='failed';status.error=String(error?.message||error).slice(0,240);console.error('scheduler_failed',mode,status.error);throw error;}
      finally{status.finishedAt=new Date().toISOString();
        // Avoid another storage operation when the provider explicitly reports exhausted daily KV usage.
        // Do not infer quota exhaustion from generic timeouts, 429s, or temporary failures.
        const quotaExhausted=/10048|free usage limit|daily (?:read|write|operation|usage) limit/i.test(status.error||'');
        if(quotaExhausted)console.error('scheduler_health_quota_limited',mode,status.finishedAt);
        else await report();
      }
    })());
  },
  async fetch(request,env,context) {
    const yellowInternal=yellowInternalEnvironments.has(env);
    const u = new URL(request.url);
    // Only the explicitly named development host can opt out of access enforcement.
    const accessHost=u.hostname.toLowerCase();
    const previewHost=accessHost==='boat-score-2-preview.saumh-sau-288.workers.dev';
    const isolatedFixture=accessHost.endsWith('.invalid')&&env?.AXIS_DEPLOYMENT_MODE===undefined&&env?.AXIS_ACCESS_REQUIRED===undefined;
    const previewBypass=previewHost&&env?.AXIS_DEPLOYMENT_MODE==='preview'&&env?.AXIS_ACCESS_REQUIRED==='0';
    if(!yellowInternal&&context!==axisAccessInternal&&!previewBypass&&!isolatedFixture){
      if(env?.AXIS_ACCESS_REQUIRED!=='1'||!env?.AXIS_ACCESS_DIRECTORY||env.AXIS_DIRECTORY_REQUIRED!=='1')return reply(request,{error:'Access configuration unavailable'},503);
      const access=await axisAccessVerify(request,env);
      if(access.deviceSetup){const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Set-Cookie':'__Host-axis-browser='+crypto.randomUUID()+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=7776000'};if(request.method==='GET'&&['/','/index.html'].includes(u.pathname))return new Response(null,{status:303,headers:{...headers,Location:'/'}});return new Response(JSON.stringify({error:'Open the application first'}),{status:428,headers:{...headers,'Content-Type':'application/json'}});}
      if(['paid_expired','trial_expired'].includes(access.reason)&&request.method==='GET'&&['/','/index.html'].includes(u.pathname))return axisTermsPage(true,access.reason==='trial_expired');
      if(access.status!==200){
        if(request.method==='GET'&&['/','/index.html'].includes(u.pathname)){
          const message=access.reason==='trial_expired'?'24時間のお試し利用が終了しました。本登録をご希望の場合は管理者にご連絡ください。':access.reason==='review_required'?'利用履歴の確認が必要です。管理者の承認をお待ちください。':access.status===503?'認証情報を確認できません。時間をおいて再度お試しください。':'利用権限がありません。管理者にご確認ください。';
          return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6 利用案内</title><body style="background:#0b1424;color:#e5f0ff;font:1rem system-ui;padding:24px"><h1>AXIS 6</h1><h2>利用できません</h2><p>'+message+'</p><p><a style="color:#72c8ff" href="/">再確認</a></p></body></html>',{status:access.status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
        }
        return reply(request,{error:access.status===503?'Access configuration unavailable':access.status===403?'Access denied':'Authentication required',reason:access.reason??null},access.status);
      }
      // Public hostname exposes only explicitly allowed routes after role verification.
      if(env.AXIS_PUBLIC_HOST_ONLY==='1'){
        if(accessHost!=='axis6.saumh-sau-288.workers.dev'||env.AXIS_MEMBER_PILOT!=='1')return reply(request,{error:'Access configuration unavailable'},503);
        if(access.role==='admin'){
          // Official host: shared read-only administrator screen and explicit authenticated routes only.
          // Only the explicit legacy administrator GET allowlist may reach existing handlers.
          if(request.method==='GET'){
            if(['/','/index.html'].includes(u.pathname))return axisMemberPage(false,true,true);
            if(u.pathname==='/api/access/session')return reply(request,{authenticated:true,role:'admin',expiresAt:null,serverNow:Date.now()});
            if(u.pathname==='/api/member/saved')return axisMemberSaved(request,env);
            if(u.pathname==='/api/member/morning')return axisMemberMorning(request,env);
            if(u.pathname==='/api/member/venue-rates')return axisMemberVenueRates(request,env);
          }
          const directoryRoute=(request.method==='GET'&&['/admin/access','/api/access/users'].includes(u.pathname))||(request.method==='POST'&&u.pathname==='/api/access/users');
          const legacyAdminRoute=request.method==='GET'&&AXIS_PUBLIC_LEGACY_ADMIN_GET.includes(u.pathname)&&!u.searchParams.has('refreshDeadlines');
          if(!directoryRoute&&!legacyAdminRoute&&!(['GET','HEAD'].includes(request.method)&&['/axis6.webmanifest','/axis6-icon.svg','/robots.txt'].includes(u.pathname)))return reply(request,{error:'Public administrator scope denied'},403);
        }
        if(access.role==='service'){
          if(request.method!=='GET'||u.pathname!=='/api/version')return reply(request,{error:'Service scope denied'},403);
          return reply(request,{app:'AXIS 6',role:'service',scope:'public-pilot'});
        }
      }
      if(access.role==='applicant'){
        if(!env.AXIS_ACCESS_DIRECTORY||env.AXIS_PUBLIC_HOST_ONLY!=='1')return reply(request,{error:'Access denied'},403);
        if(env.AXIS_SELF_TRIAL_ENABLED==='1'){
          if(request.method==='GET'&&['/','/index.html'].includes(u.pathname))return axisTermsPage();
          if(request.method==='POST'&&u.pathname==='/api/access/consent'){
            const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
            if(!(origin===u.origin||((origin===null||origin==='null')&&site==='same-origin'))||site==='cross-site'||site==='same-site')return reply(request,{error:'Same origin required'},403);
            if(!(request.headers.get('Content-Type')||'').startsWith('application/x-www-form-urlencoded'))return reply(request,{error:'Form required'},415);
            const raw=await request.text();if(raw.length>2048)return reply(request,{error:'Payload too large'},413);
            const p=new URLSearchParams(raw);
            if(p.get('age')!=='yes'||p.get('terms')!=='yes'||p.get('privacy')!=='yes'||p.get('version')!==AXIS_TERMS_VERSION)return reply(request,{error:'Consent required'},400);
            try{
              const response=await axisDirectoryStub(env).fetch('https://axis-directory.internal/self-trial-consent',{method:'POST',body:JSON.stringify({email:access.email,version:AXIS_TERMS_VERSION})});
              if(!response.ok)return reply(request,{error:'Trial unavailable'},response.status===404?503:response.status);
              return new Response(null,{status:303,headers:{Location:'/', 'Cache-Control':'no-store'}});
            }catch{return reply(request,{error:'Trial unavailable'},503);}
          }
          return reply(request,{error:'Consent required'},403);
        }
        if(request.method==='GET'&&['/','/index.html'].includes(u.pathname))return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6 利用申請</title><body style="background:#0b1424;color:#e5f0ff;font:16px system-ui;max-width:640px;margin:auto;padding:20px"><h1>AXIS 6</h1><h2>24時間無料体験</h2><p>'+(access.requested?'利用申請を受け付けました。管理者の承認後、このページを再度開いてください。':'メール認証が完了しました。20歳以上の方は無料体験を申請できます。承認・規約同意後に利用時間が始まります。')+'</p>'+(access.requested?'<a style="color:#72c8ff" href="/">承認状況を確認</a>':'<form method="post" action="/api/access/apply"><p>認証済みメールアドレスを申請管理・連絡に使用します。</p><label><input type="checkbox" name="agree" value="yes" required>20歳以上であり、申請情報の利用に同意します</label><p><button style="padding:12px">無料体験を申請</button></p></form>')+'</body></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
        if(request.method==='POST'&&u.pathname==='/api/access/apply'&&request.headers.get('Origin')===u.origin&&(request.headers.get('Content-Type')||'').startsWith('application/x-www-form-urlencoded')){const body=await request.text();if(body.length>256||new URLSearchParams(body).get('agree')!=='yes')return reply(request,{error:'Consent required'},400);const response=await axisDirectoryStub(env).fetch('https://axis-directory.internal/apply',{method:'POST',body:JSON.stringify({email:access.email})});if(!response.ok)return reply(request,{error:'Application unavailable'},response.status);return new Response(null,{status:303,headers:{Location:'/', 'Cache-Control':'no-store'}});}
        return reply(request,{error:'Approval required'},403);
      }
      // The machine identity is limited to explicit, read-only diagnostic endpoints.
      if(access.role==='service'){
        const allowed=new Set(['/api/version','/api/morning/snapshot','/api/research/morning-records','/api/research/scheduler-health','/api/research/archive-quality','/api/research/result-archive','/api/research/before-audit','/api/research/before-observations','/api/research/yellow-daily-summary','/api/research/g-storage-audit','/api/research/white-yellow-paired','/api/research/morning-normal-paired','/api/research/three-method-paired']);
        if(request.method!=='GET'||!allowed.has(u.pathname)||u.searchParams.has('refreshDeadlines'))return reply(request,{error:'Service scope denied'},403);
        return workerHandler.fetch(request,env,axisAccessInternal);
      }
      if(access.consentRequired){
        if(request.method==='GET'&&['/','/index.html'].includes(u.pathname))return axisTermsPage();
        if(u.pathname==='/api/access/consent'&&request.method==='POST'){
          // Some browser form navigations omit Origin or serialize it as null.
          // Only accept that fallback with browser-controlled same-origin Fetch Metadata.
          const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
          const sameOrigin=origin===u.origin||((origin===null||origin==='null')&&site==='same-origin');
          if(!sameOrigin||site==='cross-site'||site==='same-site')return reply(request,{error:'Same origin required'},403);
          if(!(request.headers.get('Content-Type')||'').startsWith('application/x-www-form-urlencoded'))return reply(request,{error:'Form required'},415);
          const raw=await request.text();if(raw.length>2048)return reply(request,{error:'Payload too large'},413);
          const p=new URLSearchParams(raw);
          if(p.get('age')!=='yes'||p.get('terms')!=='yes'||p.get('privacy')!=='yes'||p.get('version')!==AXIS_TERMS_VERSION)return reply(request,{error:'Consent required'},400);
          const r=await axisDirectoryStub(env).fetch('https://axis-directory.internal/consent',{method:'POST',body:JSON.stringify({email:access.email,version:AXIS_TERMS_VERSION})});
          if(!r.ok)return reply(request,{error:'Consent not saved'},r.status);
          return new Response(null,{status:303,headers:{Location:'/', 'Cache-Control':'no-store'}});
        }
        return reply(request,{error:'Consent required'},403);
      }
      if(u.pathname==='/api/access/session'){
        if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
        return reply(request,{authenticated:true,role:access.role,expiresAt:access.expiresAt??null,serverNow:Date.now()});
      }
      if(u.pathname==='/admin/member-preview'){
        if(access.role!=='admin'||!previewHost||env.AXIS_PUBLIC_HOST_ONLY==='1')return reply(request,{error:'Administrator required'},403);
        if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
        return axisMemberPage(true);
      }
      if(u.pathname==='/api/access/users'||u.pathname==='/admin/access'){
        if(access.role!=='admin')return reply(request,{error:'Administrator required'},403);
        if(request.method==='POST'&&u.pathname==='/api/access/users'){
          if(request.headers.get('Origin')!==u.origin)return reply(request,{error:'Same origin required'},403);
          if(!env.AXIS_ACCESS_DIRECTORY)return reply(request,{error:'Directory unavailable'},503);
          if(!(request.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))return reply(request,{error:'JSON required'},415);
          let input;try{const raw=await request.text();if(raw.length>4096)return reply(request,{error:'Payload too large'},413);input=JSON.parse(raw);}catch{return reply(request,{error:'Invalid JSON'},400);}
          try{const result=await axisDirectoryStub(env).fetch('https://axis-directory.internal/directory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:input?.email,action:input?.action,revision:input?.revision,actor:access.email})});return reply(request,await result.json(),result.status);}catch{return reply(request,{error:'Directory unavailable'},503);}
        }
        if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
        const admins=axisAccessList(env.AXIS_ADMIN_EMAILS),members=axisAccessList(env.AXIS_USER_EMAILS),blocked=axisAccessList(env.AXIS_BLOCKED_EMAILS);
        if(u.pathname==='/api/access/users'){
          let directory={revision:0,entries:[]};
          if(env.AXIS_ACCESS_DIRECTORY){try{directory=await axisReadDirectory(env);}catch{return reply(request,{error:'Directory unavailable'},503);}}
          const entries=new Map(directory.entries.map(x=>[x.email,x]));
          const users=[...new Set([...admins,...members,...blocked,...entries.keys()])].sort().map(email=>({email,role:admins.has(email)?'admin':members.has(email)||entries.has(email)?'member':'unassigned',status:blocked.has(email)||(!admins.has(email)&&entries.get(email)?.status==='blocked')?'blocked':'allowed',requested:entries.get(email)?.status==='requested',trial:entries.get(email)?.status==='trial',plan:entries.get(email)?.plan??null,termsVersion:entries.get(email)?.termsVersion??null,termsAcceptedAt:entries.get(email)?.termsAcceptedAt??null,duplicateEmail:entries.get(email)?.duplicateEmail??null,expiresAt:entries.get(email)?.expiresAt??null,protected:admins.has(email)||blocked.has(email)}));
          return new Response(JSON.stringify({users,revision:directory.revision,readOnly:!env.AXIS_ACCESS_DIRECTORY}),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive'}});
        }
        const html=String.raw`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6 利用者管理</title><style>body{font-family:system-ui;background:#0b1424;color:#e5f0ff;max-width:720px;margin:auto;padding:16px}article,section{background:#17253b;padding:12px;border-radius:8px;margin:8px 0;overflow-wrap:anywhere}a{color:#72c8ff}button,input{font:inherit;padding:12px;max-width:100%;box-sizing:border-box;border-radius:8px}input{width:100%;margin:8px 0}button{margin:6px 6px 6px 0;background:#1768a6;color:white;border:0}button:disabled{opacity:.5}.blocked{color:#ff9999}.allowed{color:#a0e0b0}</style></head><body><h1>AXIS 6 利用者管理</h1><p><a href="/">アプリへ戻る</a></p><section><h2>紹介用URL</h2>${env.AXIS_PUBLIC_HOST_ONLY==='1'?'<p><a href="/">共通画面へ戻る</a></p>':'<p><a href="/admin/member-preview">第三者画面を確認（管理者専用）</a></p><p><a href="/app">共通画面を試す（管理者専用）</a></p>'}<p>登録したメールアドレスでのみ利用できます。重複利用防止のためブラウザ識別子と利用履歴を90日間照合します。認証前に第三者へ配布しないでください。</p><input id="inviteUrl" readonly aria-label="紹介用URL"><button id="copyInvite" type="button">URLコピー</button><button id="showInviteQr" type="button" disabled>QRコード表示</button><canvas id="inviteQr" width="328" height="328" hidden style="max-width:100%;height:auto;image-rendering:pixelated" aria-label="紹介用QRコード"></canvas><p id="inviteStatus" role="status"></p></section><section><label for="email">新規利用者のメールアドレス</label><input id="email" type="email" maxlength="254" autocomplete="off" disabled><button id="add" type="button" disabled>無料24時間お試し登録</button><p>初回認証・規約同意後に24時間の計測を開始します。期間利用の追加は下の利用者一覧から行います。</p></section><section aria-label="利用者検索"><h2>利用者検索・一覧</h2><label for="userSearch">メールアドレスで検索</label><input id="userSearch" type="search" maxlength="254" autocomplete="off" placeholder="メールアドレスの一部でも検索"><button id="runUserSearch" type="button">検索する</button><label for="userFilter">利用状態</label><select id="userFilter" style="display:block;width:100%;font:inherit;padding:12px;margin:8px 0;background:#17253b;color:#e5f0ff;border-radius:8px"><option value="all">すべて</option><option value="requested">承認待ち</option><option value="trial">無料お試し中</option><option value="pending">初回認証待ち</option><option value="expired">期限切れ（全期間）</option><option value="active">本登録・期間利用</option><option value="blocked">利用停止</option><option value="admin">管理者</option><option value="unassigned">未登録</option></select><button id="clearUserSearch" type="button">検索をクリア</button><p id="userCounts" aria-live="polite"></p><p id="userSearchResult" role="status" aria-live="polite"></p></section><button id="reload" type="button">再読み込み</button><p id="status" role="status" aria-live="polite"></p><div id="users"></div><script>
const status=document.getElementById('status'),host=document.getElementById('users'),emailInput=document.getElementById('email'),add=document.getElementById('add'),reload=document.getElementById('reload');let revision=null,readOnly=true,busy=false,allUsers=[];const searchInput=document.getElementById("userSearch"),stateFilter=document.getElementById("userFilter"),counts=document.getElementById("userCounts"),searchResult=document.getElementById("userSearchResult");
function userState(u,now){if(u.requested)return "requested";if(u.status==="blocked")return "blocked";if(u.role==="admin")return "admin";if(u.role!=="member")return "unassigned";if(!u.trial&&!u.plan)return "active";if(!Number.isFinite(u.expiresAt))return "pending";return u.expiresAt<=now?"expired":u.plan?"active":"trial";}
function matchingUsers(users,q,state,now){const query=String(q).trim().toLowerCase();return users.filter(u=>String(u.email).toLowerCase().includes(query)&&(state==="all"||userState(u,now)===state));}
function controls(){emailInput.disabled=add.disabled=busy||readOnly;reload.disabled=busy;for(const b of host.querySelectorAll('button'))b.disabled=busy||readOnly||b.dataset.needsPlan==='1';for(const r of host.querySelectorAll('input[type=radio]'))r.disabled=busy||readOnly;}
async function request(method,body){const r=await fetch('/api/access/users',{method,cache:'no-store',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});if(!(r.headers.get('content-type')||'').includes('application/json'))throw Error('HTTP '+r.status);const d=await r.json();if(!r.ok){const e=Error(d.error||'HTTP '+r.status);e.status=r.status;throw e;}return d;}
async function refresh(){const d=await request('GET');if(!Array.isArray(d.users)||!Number.isSafeInteger(d.revision)||typeof d.readOnly!=='boolean')throw Error('Invalid response');revision=d.revision;readOnly=d.readOnly;allUsers=d.users;renderUsers();status.textContent="取得済み "+allUsers.length+"件"+(readOnly?"（確認専用）":"");}
function renderUsers(){const now=Date.now(),visible=matchingUsers(allUsers,searchInput.value,stateFilter.value,now);const tally=k=>allUsers.filter(u=>userState(u,now)===k).length;counts.textContent="全 "+allUsers.length+"件 ／ 承認待ち "+tally("requested")+" ／ 試用中 "+tally("trial")+" ／ 初回待ち "+tally("pending")+" ／ 本登録 "+tally("active")+" ／ 停止 "+tally("blocked")+" ／ 期限切れ "+tally("expired");searchResult.textContent=visible.length+" / "+allUsers.length+"件"+(visible.length===0?"（該当なし）":"");host.replaceChildren();for(const u of visible){const row=document.createElement('article'),name=document.createElement('div'),label=document.createElement('p');name.textContent=u.email;label.textContent=(u.role==='admin'?'管理者':u.role==='member'?'一般利用者':'未登録')+' ／ '+(u.status==='blocked'?'利用停止':u.role==='admin'?'管理者権限':u.requested?'利用申請・承認待ち':u.trial?'無料お試し利用':u.plan?'本登録・期間利用 '+({day:'24時間',week:'7日間',month:'30日間'}[u.plan]||''):'本登録・無期限');if(u.trial||u.plan)label.textContent+=' ／ '+(u.expiresAt===null?'初回認証待ち':Date.now()>=u.expiresAt?'期限切れ':'期限 '+new Date(u.expiresAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}));label.className=u.status==='blocked'||((u.trial||u.plan)&&Number.isFinite(u.expiresAt)&&Date.now()>=u.expiresAt)?'blocked':'allowed';row.append(name,label);if(u.status!=='blocked'&&Number.isFinite(u.expiresAt)&&u.expiresAt>now){const left=document.createElement('p'),minutes=Math.ceil((u.expiresAt-now)/60000);left.textContent='残り 約'+Math.floor(minutes/60)+'時間'+minutes%60+'分（表示時点）';row.append(left);}if(u.termsAcceptedAt){const consent=document.createElement('p');consent.textContent='規約同意：'+new Date(u.termsAcceptedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' ／ '+u.termsVersion;row.append(consent);}if(u.duplicateEmail){const warning=document.createElement('p');warning.className='blocked';warning.textContent='同一ブラウザの過去利用：'+u.duplicateEmail+'（本人同一とは限りません）';row.append(warning);}if(!u.protected){const button=(text,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>change(u.email,action);row.append(b);};if(u.requested)button('無料24時間を承認','trial_terms');if(u.duplicateEmail&&u.trial)button('確認してお試し許可','approve_device');if(u.trial||u.plan||u.status==='blocked'){const field=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='本登録・期間延長（無料試用とは別）';field.append(legend);let selected='';const confirmButton=document.createElement('button');confirmButton.type='button';confirmButton.textContent='利用許可を確定';confirmButton.dataset.needsPlan='1';confirmButton.disabled=true;for(const [value,title] of [['day','1日間（24時間）'],['week','7日間'],['month','1ヶ月間（30日間）']]){const label=document.createElement('label'),radio=document.createElement('input');radio.type='radio';radio.name='period-'+u.email;radio.value=value;radio.style.width='auto';radio.addEventListener('change',()=>{selected=value;confirmButton.dataset.needsPlan='0';confirmButton.disabled=busy||readOnly;});label.append(radio,document.createTextNode(title));field.append(label,document.createElement('br'));}confirmButton.onclick=()=>{if(selected)change(u.email,selected);};field.append(confirmButton);row.append(field);}if(u.status!=='blocked')button('利用停止','block');}host.append(row);}controls();}
async function load(){if(busy)return;busy=true;readOnly=true;controls();status.textContent='確認中…';try{await refresh();}catch(e){allUsers=[];renderUsers();status.textContent='取得できません：'+e.message;}finally{busy=false;controls();}}
async function change(email,action){if(busy||readOnly||!Number.isSafeInteger(revision))return;email=email.trim().toLowerCase();if(!email||email.length>254)return;if(!confirm(email+' の'+(action==='block'?'利用を停止':(action==='trial'||action==='trial_terms')?'24時間お試し権限を発行':action==='approve_device'?'重複ブラウザのお試し利用を承認':action==='day'?'24時間の利用権限を付与':action==='week'?'7日間の利用権限を付与':action==='month'?'30日間の利用権限を付与':'無期限の本登録を許可')+'しますか？'))return;busy=true;controls();let saved=false;try{await request('POST',{email,action,revision});saved=true;emailInput.value='';searchInput.value=email;stateFilter.value='all';await refresh();status.textContent='保存しました。'+status.textContent;}catch(e){readOnly=true;allUsers=[];renderUsers();status.textContent=saved?'保存済みですが一覧を再取得できません。再読み込みしてください。':'操作を確認できません：'+e.message+'。再読み込みしてください。';}finally{busy=false;controls();}}
const inviteUrl=document.getElementById('inviteUrl');inviteUrl.value='https://axis6.saumh-sau-288.workers.dev/';const qrButton=document.getElementById('showInviteQr'),qrCanvas=document.getElementById('inviteQr');if(inviteUrl.value==='https://axis6.saumh-sau-288.workers.dev/'){qrButton.disabled=false;qrButton.onclick=()=>{const ctx=qrCanvas.getContext('2d');if(!ctx)return;const rows='0000000000000000000000000000000000000 0000000000000000000000000000000000000 0000000000000000000000000000000000000 0000000000000000000000000000000000000 0000111111101010000010011011111110000 0000100000101110100001100010000010000 0000101110100011110100110010111010000 0000101110101101111001100010111010000 0000101110100010001100010010111010000 0000100000100010011000111010000010000 0000111111101010101010101011111110000 0000000000001011000101111000000000000 0000101101110100001001011010010110000 0000101000011001101010011010100010000 0000000011110011110000000100101100000 0000101010010110110110011000000010000 0000000000110110010111110101011000000 0000000010010010011110111010001110000 0000110000100101101000010101001110000 0000010100001011001110100110000100000 0000010110101011001000011101110100000 0000011001011001000101101101011100000 0000101100110011011110101100101000000 0000000001001000111101000111101000000 0000010100111000111111001111111000000 0000000000001110000011101000111110000 0000111111101110101000111010110100000 0000100000101000011110001000110010000 0000101110100010000111001111101110000 0000101110101110010111111100110010000 0000101110101011001001100001001010000 0000100000100110011010011101110100000 0000111111101110011100111101000100000 0000000000000000000000000000000000000 0000000000000000000000000000000000000 0000000000000000000000000000000000000 0000000000000000000000000000000000000'.split(' ');qrCanvas.width=rows.length*8;qrCanvas.height=rows.length*8;ctx.fillStyle='#fff';ctx.fillRect(0,0,qrCanvas.width,qrCanvas.height);ctx.fillStyle='#000';rows.forEach((row,y)=>{for(let x=0;x<row.length;x++)if(row[x]==='1')ctx.fillRect(x*8,y*8,8,8);});qrCanvas.hidden=false;};}else{document.getElementById('inviteStatus').textContent='この公開URLのQRコードは未設定です。URLコピーをご利用ください。';}document.getElementById('copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText(inviteUrl.value);document.getElementById('inviteStatus').textContent='コピーしました';}catch{inviteUrl.select();document.getElementById('inviteStatus').textContent='URLを選択しました。手動でコピーしてください。';}};
add.onclick=()=>{if(emailInput.checkValidity()&&emailInput.value.trim())change(emailInput.value,'trial_terms');else emailInput.reportValidity();};reload.onclick=load;searchInput.oninput=renderUsers;stateFilter.onchange=renderUsers;document.getElementById('runUserSearch').onclick=()=>{renderUsers();searchResult.scrollIntoView({block:'center'});};searchInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();document.getElementById('runUserSearch').click();}};document.getElementById("clearUserSearch").onclick=()=>{searchInput.value="";stateFilter.value="all";renderUsers();};load();
</script></body></html>`;
        return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
      }
      // Manual updates affect shared records; restrict them and operational diagnostics to administrators.
      const adminOnlyPaths=new Set(['/api/research/race-review','/api/research/g-storage-audit','/tools/makulabo-screenshot','/api/makulabo/screenshot-review','/api/research/scheduler-health','/api/research/archive-inventory','/api/official/source-diagnostics','/api/research/replay-response','/api/research/replay-layout','/api/research/before-observations','/api/research/morning-records','/api/research/bonus-weather','/api/research/white-yellow-paired','/api/research/morning-normal-paired','/api/research/three-method-paired','/api/research/four-prediction-comparison','/api/research/before-prediction-comparison','/api/research/boat-one-outer','/api/research/before-audit','/api/research/archive-quality','/api/backtest/retrospective','/api/racers/test','/api/csv/race-card']);
      if(access.role!=='admin'&&(adminOnlyPaths.has(u.pathname)||(u.pathname==='/api/morning/race-predictions'&&request.method==='POST')))return reply(request,{error:'Administrator required'},403);
      // Ordinary users do not receive internal version, branch or build metadata.
      if(access.role==='member'&&u.pathname==='/api/version')return reply(request,{app:'AXIS 6'});
      if(access.role==='member'&&!['GET','HEAD','OPTIONS'].includes(request.method))return reply(request,{error:'Method not allowed'},405);
      // Shared entry /app uses the verified role; never dispatches to the legacy admin UI.
      if(u.pathname==='/app'){
        if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
        if(access.role==='admin'&&previewHost&&env.AXIS_PUBLIC_HOST_ONLY!=='1')return axisMemberPage(false,true);
        if(access.role==='member'&&env.AXIS_MEMBER_PILOT==='1')return axisMemberPage();
        return reply(request,{error:'Application scope denied'},403);
      }
      // Opt-in common UI for authenticated Preview administrators; legacy root stays available.
      if(access.role==='admin'&&previewHost&&env.AXIS_PUBLIC_HOST_ONLY!=='1'&&request.method==='GET'){
        if(u.pathname==='/admin/common')return axisMemberPage(false,true);
        if(u.pathname==='/api/member/saved')return axisMemberSaved(request,env);
        if(u.pathname==='/api/member/venue-rates')return axisMemberVenueRates(request,env);
        if(u.pathname==='/api/member/morning')return axisMemberMorning(request,env);
      }
      if(u.pathname==='/admin/common')return reply(request,{error:'Administrator required'},403);
      // Pilot member UI is separately enabled; administrators keep their existing application.
      if(access.role==='member'&&env.AXIS_MEMBER_PILOT==='1'){
        if(request.method==='GET'&&['/','/index.html'].includes(u.pathname))return axisMemberPage();
        if(request.method==='GET'&&u.pathname==='/api/member/saved')return axisMemberSaved(request,env);
        if(request.method==='GET'&&u.pathname==='/api/member/venue-rates')return axisMemberVenueRates(request,env);
        if(request.method==='GET'&&u.pathname==='/api/member/morning')return axisMemberMorning(request,env);
        if(!['/axis6.webmanifest','/axis6-icon.svg','/robots.txt'].includes(u.pathname))return reply(request,{error:'Member scope denied'},403);
      }
    }
    if (request.method === 'OPTIONS') return new Response(null, {status:204,headers:{...cors(request),'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
    
if(u.pathname==='/robots.txt'){
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 return new Response(request.method==='HEAD'?null:'User-agent: *\nDisallow: /\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
if(u.pathname==='/axis6.webmanifest'||u.pathname==='/axis6-icon.svg'){
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 const isIcon=u.pathname==='/axis6-icon.svg';
 const body=isIcon?"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 512 512\"><rect width=\"512\" height=\"512\" rx=\"100\" fill=\"#0b1424\"/><rect x=\"56\" y=\"56\" width=\"400\" height=\"400\" rx=\"80\" fill=\"#17253b\" stroke=\"#4590c8\" stroke-width=\"8\"/><path d=\"M100 368 L205 136 L310 368 M145 280 H263\" stroke=\"#72c8ff\" stroke-width=\"28\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M404 146 C310 146 290 238 290 300 C290 390 418 390 418 306 C418 236 337 230 299 280\" stroke=\"#e5f0ff\" stroke-width=\"22\" fill=\"none\" stroke-linecap=\"round\"/></svg>":"{\"id\":\"/\",\"name\":\"AXIS 6\",\"short_name\":\"AXIS 6\",\"lang\":\"ja\",\"start_url\":\"/\",\"scope\":\"/\",\"display\":\"standalone\",\"background_color\":\"#0b1424\",\"theme_color\":\"#0b1424\",\"icons\":[{\"src\":\"/axis6-icon.svg\",\"sizes\":\"any\",\"type\":\"image/svg+xml\",\"purpose\":\"any\"}]}";
 return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':isIcon?'image/svg+xml; charset=utf-8':'application/manifest+json; charset=utf-8','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
}
if(u.pathname==='/api/research/rank-audit-windows'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 try{return reply(request,await readRankAuditWindows(env,date));}
 catch(error){return reply(request,{date,status:'unavailable',reason:String(error.message||error).slice(0,100)},422);}
}
if(u.pathname==='/api/research/rank-audit'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('rank-audit:v1:'+date);
 if(!raw)return reply(request,{date,status:'not_available'},404);
 return reply(request,JSON.parse(raw));
}
if(u.pathname==='/api/research/before-observations'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('before-archive:v1:'+date);
 if(!raw)return reply(request,{date,status:'not_available',records:[]},404);
 const state=JSON.parse(raw);
 const records=[];
 const ids=new Set([...Object.keys(state.records||{}),...Object.keys(state.partialRecords||{})]);
 for(const id of ids){
  const [venue,race]=id.split(':').map(Number);
  if(id!==venue+':'+race||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)continue;
  const full=state.records?.[id],partial=state.partialRecords?.[id];
  for(const kind of ['exhibition','start','weather']){
   const options=[];
   if(full?.date===date&&full.venue===venue&&full.race===race)options.push({data:full[kind],capturedAt:full.capturedAt,deadlineAt:full.deadlineAt,source:full.source,origin:'complete'});
   if(partial?.[kind])options.push({...partial[kind],origin:'partial'});
   for(const x of options){
    const c=Date.parse(x.capturedAt),d=Date.parse(x.deadlineAt);
    if(x.data?.verified!==true||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||d-c>900000||jstDateFromUtc(new Date(c))!==date||jstDateFromUtc(new Date(d))!==date)continue;
    if(kind!=='weather'&&(!Array.isArray(x.data.rows)||x.data.rows.length!==6||new Set(x.data.rows.map(y=>y.boat)).size!==6||!x.data.rows.every(y=>Number.isInteger(y.boat)&&y.boat>=1&&y.boat<=6)))continue;
    records.push({date,venue,race,kind,origin:x.origin,capturedAt:x.capturedAt,deadlineAt:x.deadlineAt,source:x.source,data:x.data});
    break;
   }
  }
 }
 return reply(request,{date,status:'recorded',records,note:'Verified archived observations only; timing uses archived deadline, no imputation.'});
}
if(u.pathname==='/api/research/before-archive'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('before-archive:v1:'+date);
 if(!raw)return reply(request,{date,status:'not_available'},404);
 const state=JSON.parse(raw);
 return reply(request,{date,status:'recorded',updatedAt:state.updatedAt,verifiedCount:Object.keys(state.records||{}).length,attemptedCount:Object.keys(state.attempts||{}).length,discoveredDeadlineCount:Object.keys(state.deadlines||{}).length,partialCount:Object.keys(state.partialRecords||{}).length,lastScan:state.lastScan||null,discoveryFailures:state.discoveryFailures||{},failures:state.failures||{}});
}
// Read-only coverage diagnostics for archived observations; never estimate missing values.
// Read-only recovery cohort, separate from the original 08:00 selections.
if(u.pathname==='/api/research/morning-recovery'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 const day=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10).replace(/-/g,'')!==date)return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 try{
  const raw=await env.MORNING_KV.get('morning-recovery:v1:'+date);
  const totals={saved:0,matched:0,mainHits:0,upsetHits:0,eitherHits:0,misses:0,pending:0,invalid:0,eitherRate:null};
  if(!raw)return reply(request,{date,status:'not_available',records:[],totals});
  const state=JSON.parse(raw);
  if(state.date!==date||state.version!==1||!Array.isArray(state.records))throw Error('Recovery archive identity mismatch');
  const result=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null');
  if(result&&result.date!==date)throw Error('Result archive identity mismatch');
  const seen=new Set(),records=[],now=Date.now();
  for(const row of state.records){
   if(!validSavedMorningRecord(row,date)||row.collectionPhase!=='outside_morning_window'||new Date(Date.parse(row.capturedAt)+9*3600000).getUTCHours()<9||Date.parse(row.capturedAt)>now||!validMorningNewPrediction(row)){totals.invalid++;continue;}
   const id=row.venue+':'+row.race;
   if(seen.has(id)){totals.invalid++;continue;}seen.add(id);
   const p=row.morningNew,hit=savedMorningHit(row,p,result?.records?.[id],now,true);
   totals.saved++;
   if(hit){totals.matched++;totals.mainHits+=Number(hit.main);totals.upsetHits+=Number(hit.upset);totals.eitherHits+=Number(hit.main||hit.upset);totals.misses+=Number(!hit.main&&!hit.upset);}
   else totals.pending++;
   records.push({date,venue:row.venue,race:row.race,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,collectionPhase:row.collectionPhase,predictedOrder:p.predictedOrder,rankedScores:p.rankedScores,main:p.main,upset:p.upset,method:p.method,hit});
  }
  totals.eitherRate=totals.matched?Math.round(10000*totals.eitherHits/totals.matched)/100:null;
  return reply(request,{date,status:'recorded',updatedAt:state.updatedAt||null,records,totals,note:'Recovery cohort only; original morning selections excluded. Verified six-boat results only; individual refund and accident flags unavailable.'});
 }catch(error){console.error('morning_recovery_read_failed',date,String(error?.message||error));return reply(request,{date,status:'archive_read_failed'},503);}
}
if(u.pathname==='/api/research/morning-records'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('morning:'+date);
 if(!raw)return reply(request,{date,status:'not_available',records:[]},404);
 const state=JSON.parse(raw);
 const records=(Array.isArray(state.records)?state.records:[]).filter(x=>x?.date===date&&x.ready===true&&x.officialVerified===true&&x.statsVerified===true&&Number.isInteger(x.venue)&&x.venue>=1&&x.venue<=24&&Number.isInteger(x.race)&&x.race>=1&&x.race<=12).map(x=>({date,venue:x.venue,race:x.race,capturedAt:x.capturedAt||null,deadlineAt:x.deadlineAt||null,predictedOrder:x.predictedOrder||null,rankedScores:x.rankedScores||null,method:x.method||null,collectionPhase:x.collectionPhase||null,courseStats:x.courseStats||null,averageST:archivedAverageST(x,date),...(u.searchParams.get('ability')==='1'?{ability:archivedAbilityStats(x,date)}:{})}));
 if(u.searchParams.get('racerHistory')==='1'){
  const [result,before]=await Promise.all(['result-archive:v1:','before-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
  return reply(request,{status:result?'recorded':'result_archive_missing',...summarizeRacerHistory(date,state,result,before),note:'Verified identities and refund-free official results only. Exhibition course is not actual race course; missing fields are null.'});
 }
 if(u.searchParams.get('scoreBands')==='1'){
  const archive=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null');
  const labels=['under30','30to39','40to59','60plus'];
  const empty=()=>Object.fromEntries(labels.map(k=>[k,{boats:0,first:0,second:0,third:0}]));
  const models={},seen=new Set();let matched=0;
  for(const row of state.records||[]){
   if(!validSavedMorningRecord(row,date))continue;
   const id=row.venue+':'+row.race,result=archive?.records?.[id],finish=result?.finishOrder;
   if(seen.has(id)||archive?.date!==date||archive.exclusions?.[id]||result?.refundStatus==='yes'||result?.verified!==true||result.date!==date||result.venue!==row.venue||result.race!==row.race||Date.now()<Date.parse(row.deadlineAt)||!Array.isArray(finish)||finish.length!==6||new Set(finish).size!==6||!finish.every(b=>Number.isInteger(b)&&b>=1&&b<=6))continue;
   seen.add(id);matched++;
   const sources=[['legacy',row.rankedScores],['morningNew',validMorningNewPrediction(row)?row.morningNew.rankedScores:null]];
   for(const [method,scores] of sources){
    if(!yellowScoresValid(scores))continue;
    const m=models[method]??={races:0,overall:empty(),venues:{},boatNumbers:{},scoreRank:{},leaderGap:{},sixBoatBands:{}};
    m.races++;
    const v=m.venues[row.venue]??=empty();
    const ordered=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
    const gap=ordered[0].score-ordered[1].score,gapKey=gap<5?'under5':gap<10?'5to9':gap<15?'10to14':'15plus';
    const g=m.leaderGap[gapKey]??={races:0,leaderWins:0};g.races++;g.leaderWins+=Number(ordered[0].boat===finish[0]);
    const bandKey=x=>x.score<30?labels[0]:x.score<40?labels[1]:x.score<60?labels[2]:labels[3];
    const signature=ordered.map(bandKey).join('/');
    const pattern=m.sixBoatBands[signature]??={races:0,leaderWins:0};pattern.races++;pattern.leaderWins+=Number(ordered[0].boat===finish[0]);
    for(const x of scores){
     const band=x.score<30?labels[0]:x.score<40?labels[1]:x.score<60?labels[2]:labels[3];
     const b=m.boatNumbers[x.boat]??=empty(),place=finish.indexOf(x.boat);
     const rank=String(ordered.findIndex(y=>y.boat===x.boat)+1),rankBucket=m.scoreRank[rank]??=empty();
     for(const q of [m.overall[band],v[band],b[band],rankBucket[band]]){q.boats++;if(place===0)q.first++;if(place===1)q.second++;if(place===2)q.third++;}
    }
   }
  }
  const rate=b=>{for(const q of Object.values(b)){q.firstRate=q.boats?100*q.first/q.boats:null;q.secondRate=q.boats?100*q.second/q.boats:null;q.thirdRate=q.boats?100*q.third/q.boats:null;}};
  for(const m of Object.values(models)){rate(m.overall);Object.values(m.venues).forEach(rate);Object.values(m.boatNumbers).forEach(rate);Object.values(m.scoreRank).forEach(rate);for(const group of [m.leaderGap,m.sixBoatBands])for(const q of Object.values(group))q.leaderWinRate=100*q.leaderWins/q.races;}
  return reply(request,{date,status:archive?'recorded':'result_archive_missing',matched,models,note:'Archived pre-deadline scores only. Models separated; boat numbers are not verified courses. Exclusions and known refunds omitted.'});
 }
 return reply(request,{date,status:'recorded',records,note:'Original archived fields only; missing values are not backfilled.'});
}

if(u.pathname==='/api/research/race-review'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid request'},400);
 const id=venue+':'+race;
 const officialFallback=async()=>{try{const d=await axisOfficialReview(date,venue,race);return d?reply(request,d):reply(request,{ready:false,reason:'公式6艇の情報不足'},422);}catch{return reply(request,{ready:false,reason:'復習データの取得に失敗しました'},503);}};
 if(date>jstDateFromUtc(new Date()))return reply(request,{ready:false,reason:'未来のレースは復習できません'},409);
 if(u.searchParams.get('officialOnly')==='1')return officialFallback();
 try{
 const [state,archive,results,pair,recent]=await Promise.all(['morning:'+date,'before-archive:v1:'+date,'result-archive:v1:'+date,'yellow-final:v2:'+date+':'+id+':pair','recent50-evidence:v1:'+date+':'+id].map(async k=>JSON.parse(await env.MORNING_KV.get(k)||'null')));
 const stored=state?.records?.find(x=>x.venue===venue&&x.race===race&&validSavedMorningRecord(x,date));
 const pairBase=pair?.base;
 let row=stored||(pairBase?.venue===venue&&pairBase?.race===race&&validSavedMorningRecord(pairBase,date)?pairBase:null),source=row?'締切前保存基礎情報':'現在取得可能な公式成績';
 if(!row){
  const recovery=await env.MORNING_KV.get('morning-recovery:v1:'+date).then(raw=>JSON.parse(raw||'null')).catch(()=>null);
  const recovered=recovery?.date===date&&recovery.version===1&&Array.isArray(recovery.records)?recovery.records.find(x=>x?.venue===venue&&x.race===race&&x.collectionPhase==='outside_morning_window'&&validSavedMorningRecord(x,date)):null;
  if(recovered){row=recovered;source='締切前補完保存基礎情報';}
 }
 if(!row){
  if(date>jstDateFromUtc(new Date()))return reply(request,{ready:false,reason:'未来のレースは復習できません'},409);
  const official=await fetchOfficialRacers(date,venue,race,{interactive:true});
  const base=buildMorningRaceInputs(date,venue,race,official);
  if(!base.ready||!yellowScoresValid(base.rankedScores))return reply(request,{ready:false,reason:'公式6艇の基礎情報不足'},422);
  row={...base,capturedAt:new Date().toISOString(),raceCard:{racers:official.racers,statsByBoat:official.statsByBoat}};
 }
 const cutoff=Date.parse(row.deadlineAt);
 if(!Number.isFinite(cutoff)||Date.now()<cutoff){
  const fallback=await axisOfficialReview(date,venue,race);
  if(!fallback?.closed)return reply(request,{ready:false,reason:'締切後のレースのみ復習できます（締切未確認を含む）'},409);
  return reply(request,fallback);
 }
 const savedBefore=archive?.records?.[id];
 const before=savedBefore?.date===date&&savedBefore.venue===venue&&savedBefore.race===race?savedBefore:null;
 const pairOK=pair?.date===date&&pair.venue===venue&&pair.race===race&&pair.snapshots?.length===2&&pair.snapshots.every((p,i)=>p?.date===date&&p.venue===venue&&p.race===race&&p.mode===i&&p.morningCapturedAt===row.capturedAt&&p.deadlineAt===row.deadlineAt&&Date.parse(p.savedAt)>=Date.parse(row.capturedAt)&&Date.parse(p.savedAt)<cutoff);
 const evidence=yellowCollectEvidence(row,row.deadlineAt,pairOK?pair.evidence:null,before,archive?.partialRecords?.[id],[],recent?.date===date&&recent.venue===venue&&recent.race===race?recent:null,null);
 let manual=null;
 const boats=u.searchParams.get('boats'),styles=u.searchParams.get('styles');
 if(boats!==null||styles!==null){manual=manualYellowFormation((boats||'').split('-').map(Number),(styles||'').split(''));if(!manual)return reply(request,{ready:false,reason:'進入は6艇の重複なし、S/Dはスローからダッシュの順で入力してください'},400);}
 else if(pairOK&&pair.manual?.morningCapturedAt===row.capturedAt&&pair.manual.deadlineAt===row.deadlineAt&&Date.parse(pair.manual.savedAt)<cutoff)manual=manualYellowFormation(pair.manual.boats,pair.manual.styles);
 const formation=manual||(yellowStartValid(evidence.before?.start)?evidence.before.start:null);
 const models=yellowModels(row,evidence,formation);
 const normal=models[1],picks=normal&&rankServerYellowTrifectaCandidates(normal.rankedScores,normal.firstPlaceBonus,formation);
 const plus=rankResearchGPlus(row,evidence,manual);
 const result=results?.date===date?results.records?.[id]:null,excluded=results?.date===date&&(!!results.exclusions?.[id]||result?.refundStatus==='yes');
 const order=result?.finishOrder;
 const actual=!excluded&&result?.verified===true&&result.date===date&&result.venue===venue&&result.race===race&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?order.slice(0,3).join('-'):null;
 const settlement=results?.date===date?(results.exclusions?.[id]||result):null;
 const pay=settlement?.payouts?.length===1?settlement.payouts[0]:null;
 const payout=Number.isSafeInteger(pay?.yen)&&pay.yen>0&&(excluded||pay.combination===actual)?pay.yen:null;
 const pack=(p,rows)=>p?.main?.length===10&&p.upset?.length===4&&yellowScoresValid(rows)?{main:p.main,upset:p.upset,predictedOrder:rows.map(x=>x.boat),hit:actual?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null}:null;
 const localBase=row.localMorning?.rankedScores,localBasePicks=yellowScoresValid(localBase)?rankServerYellowTrifectaCandidates(localBase,0,null):null;
 const flags={exhibition:!!normal?.exhibitionApplied,st:!!normal?.startApplied,course:yellowStartValid(formation),recentCount:normal?.recentCount??0};
 const n=picks?.ready?{...pack(picks,normal.rankedScores),...flags}:null;
 const morning=rankFrozenResearchG(row.rankedScores,'fixed_20261204_boat1_15_adj5_v2');
 return reply(request,{ready:!!(n||validResearchGPlus(plus)),date,venue,race,source,reviewOnly:true,morning:validFrozenResearchG(morning)?{...pack(morning,row.rankedScores),unsavedMorning:true,exhibition:false,st:false,course:false,recentCount:0}:null,normal:n,local:n,localBase:localBasePicks?.ready?{...pack(localBasePicks,localBase),exhibition:false,st:false,course:false,recentCount:0}:null,plus:validResearchGPlus(plus)?{...pack(plus,plus.rankedScores),exhibition:plus.exhibition,st:plus.st,course:plus.course,recentCount:plus.recentCount}:null,...flags,weather:!!normal?.weatherAvailable,manual:!!manual,actual,payout,excluded:!!excluded});
 }catch{return officialFallback();}
}
if(u.pathname==='/api/morning/race-predictions'){
 // Official administrator GET reads existing KV snapshots only; no Durable Object or shared writes.
 const officialReadOnly=env?.AXIS_PUBLIC_HOST_ONLY==='1'&&request.method==='GET';
 // Reject cross-origin writes before opening a Durable Object or reading KV.
 if(request.method==='POST'&&request.headers.get('Origin')!==u.origin)return reply(request,{error:'同一サイトから操作してください'},403);
 // G2 refresh is authenticated by the existing outer route checks, but must never
 // enter YellowRaceLock: its GET path can retry pending legacy storage mirrors.
 if(!yellowInternal&&!officialReadOnly&&!(request.method==='GET'&&u.searchParams.get('g2Only')==='1')){
  const d=u.searchParams.get('date')||'',v=Number(u.searchParams.get('venue')),r=Number(u.searchParams.get('race'));
  if(!['GET','POST'].includes(request.method)||!/^20[0-9]{6}$/.test(d)||!Number.isInteger(v)||v<1||v>24||!Number.isInteger(r)||r<1||r>12)return reply(request,{error:'Invalid request'},400);
  if(!env?.YELLOW_RACE_LOCK)return reply(request,{error:'黄色欄の安全な保存先が未設定です'},503);
  try{return await env.YELLOW_RACE_LOCK.get(env.YELLOW_RACE_LOCK.idFromName(d+':'+v+':'+r)).fetch(request);}catch{return reply(request,{error:'黄色欄の保存処理に接続できません'},503);}
 }
 const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
 if(!['GET','POST'].includes(request.method)||!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid request'},400);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 // Lightweight legacy administrator refresh: same validated route and G2 projection, no writes.
 if(request.method==='GET'&&u.searchParams.get('g2Only')==='1'){
  try{
   const kv=env.MORNING_KV,[m,a,b,f]=await Promise.all([kv.get('morning:'+date),kv.get('result-archive:v1:'+date),kv.get('before-archive:v1:'+date),readAxisG2FrozenBefore(kv,date,venue,race)]);
   const g2=axisSharedG2Data(JSON.parse(m||'null'),date,venue,race,JSON.parse(a||'null'),JSON.parse(b||'null'),null,f);
   return reply(request,{date,venue,race,ready:!!g2.g2Comparison,...g2});
  }catch{return reply(request,{date,venue,race,ready:false,reason:'g2_saved_unavailable'},503);}
 }
 const state=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
 const row=(state?.records||[]).find(x=>x.venue===venue&&x.race===race&&validSavedMorningRecord(x,date));
 const beforeArchive=JSON.parse(await env.MORNING_KV.get('before-archive:v1:'+date)||'null');
 const before=beforeArchive?.records?.[venue+':'+race];
 const validBefore=before?.date===date&&before.venue===venue&&before.race===race&&Date.parse(before.capturedAt)<Date.parse(before.deadlineAt)&&Date.parse(before.deadlineAt)-Date.parse(before.capturedAt)<=900000;
 const verified=p=>validBefore&&p?.morningCapturedAt===row?.capturedAt&&p?.capturedAt===before.capturedAt?p:null;
 const evidence=JSON.parse(await env.MORNING_KV.get('recent50-evidence:v1:'+date+':'+venue+':'+race)||'null');
 const supplement=p=>{
 if(!p||!evidence||evidence.date!==date||evidence.venue!==venue||evidence.race!==race||evidence.morningCapturedAt!==row?.capturedAt||!(Date.parse(evidence.capturedAt)<Date.parse(before.deadlineAt)))return p;
 const rows=evidence.rows;
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x.boat)).size!==6||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.runs)&&x.runs>0&&x.runs<=50&&Array.isArray(x.counts)&&x.counts.length===6&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts.reduce((a,b)=>a+b,0)===x.runs))return p;
 const rankedScores=p.rankedScores.map(x=>({boat:x.boat,score:x.score+Math.round(rows.find(y=>y.boat===x.boat).counts[0]/rows.find(y=>y.boat===x.boat).runs*1000)/100})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const picks=rankTrifectaCandidates(rankedScores);
 return picks.ready?{...p,...picks,rankedScores,predictedOrder:rankedScores.map(x=>x.boat),makulaboApplied:true,makulaboCapturedAt:evidence.capturedAt}:p;
 };
 let beforeAverage=supplement(verified(before?.researchPrediction)),beforeLocal=supplement(verified(before?.localResearchPrediction));
 const finalKey='four-final:v1:'+date+':'+venue+':'+race;
 let finalStatus='not_saved';
 const frozen=JSON.parse(await env.MORNING_KV.get(finalKey)||'null');
 const cutoff=Date.parse(before?.deadlineAt||'');
 const validFrozen=frozen?.date===date&&frozen.venue===venue&&frozen.race===race&&frozen.morningCapturedAt===row?.capturedAt&&Date.parse(frozen.savedAt)<Date.parse(frozen.deadlineAt)&&frozen.deadlineAt===before?.deadlineAt&&frozen.average?.makulaboApplied===true&&frozen.local?.makulaboApplied===true;
 if(validFrozen){beforeAverage=frozen.average;beforeLocal=frozen.local;finalStatus='saved';}
 else if(!officialReadOnly&&!frozen&&beforeAverage?.makulaboApplied&&beforeLocal?.makulaboApplied&&Number.isFinite(cutoff)&&Date.now()<cutoff){
 const savedAt=new Date().toISOString();
 if(Date.parse(savedAt)<cutoff){
 try{await env.MORNING_KV.put(finalKey,JSON.stringify({date,venue,race,savedAt,deadlineAt:before.deadlineAt,morningCapturedAt:row.capturedAt,average:beforeAverage,local:beforeLocal}),{expirationTtl:31536000});finalStatus='saved';}catch{finalStatus='save_failed';}
 }
 }
 // Never reconstruct an enriched final prediction after the deadline.
 if(finalStatus!=='saved'&&Number.isFinite(cutoff)&&Date.now()>=cutoff){
 beforeAverage=verified(before?.researchPrediction);
 beforeLocal=verified(before?.localResearchPrediction);
 const fallback=JSON.parse(await env.MORNING_KV.get('four-fallback:v1:'+date+':'+venue+':'+race)||'null');
 if(fallback?.date===date&&fallback.venue===venue&&fallback.race===race&&fallback.morningCapturedAt===row?.capturedAt&&fallback.deadlineAt===before?.deadlineAt&&Date.parse(fallback.savedAt)<cutoff&&fallback.average&&fallback.local){beforeAverage=fallback.average;beforeLocal=fallback.local;finalStatus='fallback_saved';}
 }
 const localRates=(row?.raceCard?.statsByBoat||[]).flatMap(x=>{
 const raw=x.local?.winRate,n=x.nationwide?.winRate;
 if(raw==null||n==null||String(raw).trim()===''||String(n).trim()==='')return [];
 const local=Number(raw),national=Number(n);
 if(!Number.isFinite(local)||!Number.isFinite(national)||local<0||local>10||national<0||national>10)return [];
 return [{boat:x.boat,local:local===0?national:local,national,substituted:local===0}];
 });

 const manualKey='yellow-manual:v1:'+date+':'+venue+':'+race;
 const pairKey='yellow-final:v2:'+date+':'+venue+':'+race+':pair';
 const storedPair=JSON.parse(await env.MORNING_KV.get(pairKey)||'null');
 const fallback=storedPair?.base?.baseSource==='official_fallback'&&storedPair.base.venue===venue&&storedPair.base.race===race&&validSavedMorningRecord(storedPair.base,date)?storedPair.base:null;
 let yellowRow=fallback||row;
 if(!officialReadOnly&&!yellowRow&&request.method==='GET')yellowRow=await yellowFallbackBase(date,venue,race);
 const yellowDeadline=validBefore?before.deadlineAt:yellowRow?.deadlineAt||null;
 const yellowCutoff=Date.parse(yellowDeadline);
 const valid=(p,mode)=>p?.date===date&&p.venue===venue&&p.race===race&&p.mode===mode&&p.deadlineAt===yellowDeadline&&p.morningCapturedAt===yellowRow?.capturedAt&&Date.parse(p.savedAt)>=Date.parse(yellowRow?.capturedAt)&&Date.parse(p.savedAt)<yellowCutoff&&['yellow_10_4_kado_proxy_v2','yellow_10_4_kado_follow_v3','yellow_10_4_kado_follow_v4','yellow_10_4_kado_follow_v5','yellow_10_4_kado_follow_v6','yellow_10_4_kado_follow_v7','yellow_10_4_kado_follow_v8','yellow_10_4_kado_follow_v9'].includes(p.picks?.predictionVersion)&&p.picks.main?.length===10&&p.picks.upset?.length===4;
 const validManual=m=>m?.date===date&&m.venue===venue&&m.race===race&&m.deadlineAt===yellowDeadline&&m.morningCapturedAt===yellowRow?.capturedAt&&Date.parse(m.savedAt)<yellowCutoff&&manualYellowFormation(m.boats,m.styles);
 const pairValid=storedPair?.snapshots?.length===2&&storedPair.snapshots.every((p,i)=>valid(p,i)&&p.manualRevision===(storedPair.manual?.revision??null))&&(!storedPair.manual||validManual(storedPair.manual));
 let manual=pairValid?storedPair.manual:JSON.parse(await env.MORNING_KV.get(manualKey)||'null');
 if(!validManual(manual))manual=null;
 let snapshots=pairValid?storedPair.snapshots:await Promise.all([0,1].map(async mode=>{const p=JSON.parse(await env.MORNING_KV.get('yellow-final:v2:'+date+':'+venue+':'+race+':'+mode)||'null');return valid(p,mode)?p:null;}));
 if(!pairValid&&snapshots.every(Boolean)&&((snapshots[0].manualRevision??null)!==(snapshots[1].manualRevision??null)))snapshots=[null,null];
 const previousManual=manual;
 if(request.method==='POST'){
  if(request.headers.get('Origin')!==u.origin)return reply(request,{error:'同一サイトから操作してください'},403);
  if(!yellowRow||!Number.isFinite(yellowCutoff)||Date.now()>=yellowCutoff)return reply(request,{error:'締切済み、または締切・基礎情報未確認'},409);
  let input;try{input=await request.json();}catch{return reply(request,{error:'入力不正'},400);}
  if(!Object.prototype.hasOwnProperty.call(input||{},'expectedRevision')||input.expectedRevision!==(previousManual?.revision??null))return reply(request,{error:'他の画面で手動設定が更新されました。再読み込みして入力し直してください',code:'manual_revision_conflict'},409);
  if(!manualYellowFormation(input?.boats,input?.styles))return reply(request,{error:'6艇の進入・S/Dの並びを確認してください'},400);
  const savedAt=new Date().toISOString();
  if(Date.parse(savedAt)>=yellowCutoff)return reply(request,{error:'締切済み'},409);
  manual={date,venue,race,boats:input.boats,styles:input.styles,deadlineAt:yellowDeadline,morningCapturedAt:yellowRow.capturedAt,savedAt,revision:crypto.randomUUID()};
 }
 const yellowSaveStatuses=['not_saved','not_saved'];let yellowDrafts=[null,null],yellowEvidence=pairValid?storedPair.evidence??null:null;
 if(!officialReadOnly&&yellowRow&&Number.isFinite(yellowCutoff)&&Date.now()<yellowCutoff){
  const shared=await readSharedVerifiedBeforeinfo(env,date,venue,race);
  yellowEvidence=yellowCollectEvidence(yellowRow,yellowDeadline,pairValid?storedPair.evidence:null,validBefore?before:null,beforeArchive?.partialRecords?.[venue+':'+race],env.YELLOW_LIVE_EVIDENCE||[],evidence,shared);
  // Fetch directly only inside the same 15-minute evidence acceptance window. Outside it, a response would be discarded. No KV write or recursive Durable Object call.
  if(date===jstDateFromUtc(new Date())&&yellowCutoff-Date.now()<=900000&&yellowCutoff-Date.now()>1000&&(!yellowEvidence.before?.exhibition?.verified||!yellowStartValid(yellowEvidence.before?.start)||!yellowEvidence.before?.weather?.verified)&&claimYellowBeforeinfoAttempt(date,venue,race)){
   try{
    const url=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');url.search=new URLSearchParams({hd:date,jcd:String(venue).padStart(2,'0'),rno:String(race)}).toString();
    let html=null;
    for(const timeoutMs of [10000,15000]){
     if(Date.now()+1000>=yellowCutoff)break;
     try{
      const response=await fetch(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(Math.min(timeoutMs,yellowCutoff-Date.now()))});
      if(response.ok){html=await response.text();break;}
      if(![408,429,500,502,503,504].includes(response.status))break;
      if(response.status===429)break;
     }catch(error){if(!['TimeoutError','AbortError','TypeError'].includes(error?.name))break;}
    }
    if(html!==null){const capturedAt=new Date().toISOString();if(html.length<=1000000&&Date.parse(capturedAt)<yellowCutoff){
     const live={kind:'before',capturedAt,deadlineAt:yellowDeadline,exhibition:extractOfficialExhibition(html),start:extractOfficialStartExhibition(html),weather:extractOfficialWeather(html)};
     yellowEvidence=yellowCollectEvidence(yellowRow,yellowDeadline,yellowEvidence,null,null,[live],evidence,null);
    }}
   }catch{/* retain previously verified evidence */}
  }
  const observed=yellowEvidence.before?.start;
  const formation=manual?manualYellowFormation(manual.boats,manual.styles):yellowStartValid(observed)?{...observed,manual:false,rows:observed.rows.map(x=>({...x,startStyle:null,startStyleVerified:false}))}:{...manualYellowFormation([1,2,3,4,5,6],Array(6).fill(null)),manual:false,assumedCourse:true};
  const ordered=formation.rows.slice().sort((a,b)=>a.course-b.course);
  const startInfo={source:manual?'manual':yellowStartValid(observed)?'official':'provisional_frame_order',boats:ordered.map(x=>x.boat),styles:ordered.map(x=>x.startStyleVerified===true?x.startStyle:null),styleComplete:yellowStylesComplete(formation)};
  const models=yellowModels(yellowRow,yellowEvidence,formation),savedAt=new Date().toISOString();
  const researchCandidate=date>='20261202'&&row&&row.capturedAt===yellowRow.capturedAt&&Date.parse(row.deadlineAt)===yellowCutoff&&Date.parse(savedAt)<yellowCutoff?rankFrozenResearchG(row.rankedScores,date>='20261204'?'fixed_20261204_boat1_15_adj5_v2':undefined):null;
  const gPlusCandidate=researchCandidate?rankResearchGPlus(row,yellowEvidence,manual?formation:null):null;
  // Preserve an independently scored official-only predeadline comparison in the same atomic pair.
  const gOfficialCandidate=researchCandidate?rankResearchGPlus(row,{...yellowEvidence,recent:null},manual?formation:null):null;
  const next=[0,1].map(mode=>{
   let source=models[mode];if(!source)return null;
   const old=snapshots[mode],oldCount=old?.recentCount??(old?.recent?6:0);
   if(old&&(old.manualRevision??null)===(manual?.revision??null)&&yellowScoresValid(old.rows)&&((old.before&&!source.before)||oldCount>source.recentCount||(old.beforeComplete&&!source.beforeComplete)))source={...source,rankedScores:old.rows,before:old.before===true,recent:old.recent===true,recentCount:oldCount,beforeComplete:false,exhibitionApplied:old.exhibitionApplied===true,startApplied:old.startApplied===true,startBasis:old.startBasis??null,scoringVersion:old.scoringVersion??'legacy',weatherAvailable:old.weatherAvailable===true,localFallback:old.localFallback===true,nationalFallbackBoats:old.nationalFallbackBoats||[],legacyScoreRetained:true};
   const picks=rankServerYellowTrifectaCandidates(source.rankedScores,source.firstPlaceBonus,formation);
   const comparisonB=rankServerYellowTrifectaCandidates(source.rankedScores,source.firstPlaceBonus,formation,8);
   const comparisonF=rankServerYellowTrifectaCandidates(source.rankedScores,source.firstPlaceBonus,formation,8,2);
   const flags={sharedBaseVersion:yellowRow.morningNew?.sharedBaseVersion??null,beforeComplete:source.beforeComplete===true,exhibitionApplied:source.exhibitionApplied===true,startApplied:source.startApplied===true,startBasis:source.startBasis??null,scoringVersion:source.scoringVersion??'legacy',weatherAvailable:source.weatherAvailable===true,recentCount:source.recentCount,localFallback:source.localFallback===true,nationalFallbackBoats:source.nationalFallbackBoats||[],legacyScoreRetained:source.legacyScoreRetained===true};
   const signature=JSON.stringify({rows:source.rankedScores,bonus:source.firstPlaceBonus,before:source.before,recent:source.recent,flags,startInfo,manualRevision:manual?.revision??null});
   return picks.ready?{date,venue,race,mode,deadlineAt:yellowDeadline,morningCapturedAt:yellowRow.capturedAt,savedAt,picks,comparisonB:comparisonB.ready?{main:comparisonB.main,upset:comparisonB.upset,version:'boat_penalty8_v1'}:null,comparisonF:comparisonF.ready?{main:comparisonF.main,upset:comparisonF.upset,version:'boat_penalty8_rank4_gap3_boost2_v1'}:null,researchG:mode===0?researchCandidate:null,researchGPlus:mode===1&&validResearchGPlus(gPlusCandidate)?gPlusCandidate:null,researchGOfficial:mode===1&&validResearchGPlus(gOfficialCandidate)&&gOfficialCandidate.recentCount===0?{...gOfficialCandidate,comparisonVersion:'official_only_gplus_v1',externalRecentUsed:false}:null,rows:source.rankedScores,before:source.before===true,recent:source.recent===true,...flags,startInfo,signature,baseSource:yellowRow.baseSource||'morning_saved',manualRevision:manual?.revision??null,manualInput:manual?{boats:manual.boats,styles:manual.styles,savedAt:manual.savedAt}:null}:null;
  });
  const needsUpdate=request.method==='POST'||!pairValid||(researchCandidate&&!validFrozenResearchG(snapshots[0]?.researchG))||(validResearchGPlus(gPlusCandidate)&&JSON.stringify(gPlusCandidate)!==JSON.stringify(snapshots[1]?.researchGPlus))||(validResearchGPlus(gOfficialCandidate)&&JSON.stringify(next[1]?.researchGOfficial)!==JSON.stringify(snapshots[1]?.researchGOfficial))||next.some((p,i)=>p&&p.signature!==snapshots[i]?.signature)||snapshots.some(p=>p?.picks?.predictionVersion!=='yellow_10_4_kado_follow_v9'||p?.comparisonB?.version!=='boat_penalty8_v1'||(next.every(x=>x?.comparisonF)&&p?.comparisonF?.version!=='boat_penalty8_rank4_gap3_boost2_v1'));
  if(needsUpdate){
   if(next.every(Boolean)&&Date.parse(savedAt)>=Date.parse(yellowRow.capturedAt)&&Date.now()<yellowCutoff){
    try{await env.MORNING_KV.put(pairKey,JSON.stringify({date,venue,race,manual,snapshots:next,evidence:yellowEvidence,base:yellowRow.baseSource==='official_fallback'?yellowRow:null}),{expirationTtl:31536000});snapshots=next;}
    catch{manual=previousManual;yellowSaveStatuses.fill('save_failed');if(request.method==='POST')return reply(request,{error:'左右の一括保存失敗。以前の保存予想を維持しました'},503);yellowDrafts=next;}
   }else if(request.method==='POST')return reply(request,{error:'左右の予想に必要な6艇の基礎情報不足、または締切済み'},409);
   else if(Date.now()<yellowCutoff)yellowDrafts=next;
  }
 }else if(request.method==='POST')return reply(request,{error:'締切済み'},409);
  const resultArchive=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null');
 const resultId=venue+':'+race;
 const excludedResult=!!resultArchive?.exclusions?.[resultId]||resultArchive?.records?.[resultId]?.refundStatus==='yes';
 const resultRow=excludedResult?null:resultArchive?.records?.[resultId];
 const actual=resultRow?.verified===true&&resultRow.date===date&&resultRow.venue===venue&&resultRow.race===race&&Array.isArray(resultRow.finishOrder)&&resultRow.finishOrder.length===6&&new Set(resultRow.finishOrder).size===6&&resultRow.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?resultRow.finishOrder.slice(0,3).join('-'):null;

 const yellowSnapshots=snapshots.map((snapshot,i)=>{if(yellowSaveStatuses[i]!=='save_failed')yellowSaveStatuses[i]=snapshot?'saved':'not_saved';const hit=snapshot&&actual&&Date.now()>=yellowCutoff?{main:snapshot.picks.main.some(x=>x.join('-')===actual),upset:snapshot.picks.upset.some(x=>x.join('-')===actual)}:null;return snapshot?{...snapshot,hit}:null;});
 const gSnapshot=yellowSnapshots[0];
 const g=gSnapshot?.researchG;
 const gResultValid=Array.isArray(resultRow?.finishOrder)&&resultRow.finishOrder.length===6&&new Set(resultRow.finishOrder).size===6&&resultRow.finishOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 const yellowResearchG=validFrozenResearchG(g)&&date>='20261202'&&Date.parse(gSnapshot.savedAt)<yellowCutoff?{...g,savedAt:gSnapshot.savedAt,deadlineAt:yellowDeadline,hit:actual&&gResultValid&&Date.now()>=yellowCutoff?{main:g.main.some(x=>x.join('-')===actual),upset:g.upset.some(x=>x.join('-')===actual)}:null}:null;
 const gHit=p=>actual&&Date.now()>=yellowCutoff?{main:p.main.some(x=>x.join('-')===actual),upset:p.upset.some(x=>x.join('-')===actual)}:null;
 let whiteG=yellowResearchG;
 if(row&&date>='20261202'){
  const raw=await env.MORNING_KV.get('research-g:v1:'+date+':'+venue+':'+race);let record=null;try{record=JSON.parse(raw||'null');}catch{}
  if(record?.date===date&&record.venue===venue&&record.race===race&&record.morningCapturedAt===row.capturedAt&&record.deadlineAt===row.deadlineAt&&Date.parse(record.savedAt)>=Date.parse(row.capturedAt)&&Date.parse(record.savedAt)<Date.parse(row.deadlineAt)&&validFrozenResearchG(record.prediction))whiteG={...record.prediction,savedAt:record.savedAt,deadlineAt:record.deadlineAt,hit:actual&&Date.now()>=Date.parse(row.deadlineAt)?gHit(record.prediction):null};
 }
 const plusSnap=yellowSnapshots[1],storedPlus=plusSnap?.researchGPlus;
 const replayPlus=Date.now()>=yellowCutoff&&pairValid&&!validResearchGPlus(storedPlus)?historicalGPlus(row,storedPair):null;
 const yellowGPlus=validResearchGPlus(storedPlus)&&yellowResearchG?{...storedPlus,savedAt:plusSnap.savedAt,deadlineAt:yellowDeadline,hit:gHit(storedPlus),replay:false}:validResearchGPlus(replayPlus)?{...replayPlus,deadlineAt:yellowDeadline,hit:gHit(replayPlus),replay:true}:null;
 const settlementRow=resultArchive?.date===date?(resultArchive.exclusions?.[resultId]||resultArchive.records?.[resultId]):null;
 const settlementPayout=settlementRow?.payouts?.length===1?settlementRow.payouts[0]:null;
 const validPayout=Number.isSafeInteger(settlementPayout?.yen)&&settlementPayout.yen>0&&(excludedResult||settlementPayout.combination===actual)?settlementPayout.yen:null;
 if(yellowGPlus&&Date.now()>=yellowCutoff){yellowGPlus.excluded=!!excludedResult;yellowGPlus.actual=actual;yellowGPlus.payout=validPayout;yellowGPlus.exclusionReason=excludedResult?(settlementRow?.refundStatus==='yes'?'返還':'事故等') :null;}
 const gOrder=p=>{if(!p||!row||!yellowScoresValid(row.rankedScores))return null;const rebuilt=rankFrozenResearchG(row.rankedScores,p.version);if(JSON.stringify([rebuilt.main,rebuilt.upset])!==JSON.stringify([p.main,p.upset]))return null;const raw=new Map(row.rankedScores.map(x=>[x.boat,x.score])),revised=p.version==='fixed_20261204_boat1_15_adj5_v2';return row.rankedScores.map(x=>({boat:x.boat,score:x.score+(revised?(x.boat===1?15:raw.get(x.boat)-raw.get(x.boat-1)>=5?4:0):0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>x.boat);};
 if(whiteG)whiteG={...whiteG,predictedOrder:gOrder(whiteG)};
 const yellowFamily=savedFamilyPrediction(yellowSnapshots,date,venue,race,yellowDeadline,actual);
 const useNewMorning=validMorningNewPrediction(row);
 const morningHits=[savedMorningHit(row,useNewMorning?row.morningNew:row?.averageMorning,resultRow,Date.now(),useNewMorning),savedMorningHit(row,row?.localMorning,resultRow)];
 // Legacy administrator must prefer the same independently frozen G2 revised record as the shared page.
 const g2Frozen=date>='20261210'&&row?.morningG2?await readAxisG2FrozenBefore(env.MORNING_KV,date,venue,race):null;
 const g2Data=axisSharedG2Data(state,date,venue,race,resultArchive,beforeArchive,null,g2Frozen);
 return reply(request,{date,venue,race,officialReadOnly,...g2Data,localRates,deadlineAt:yellowDeadline,morningDeadlineAt:row?.deadlineAt??null,morningHits,average:row?.averageMorning||null,morningNew:useNewMorning?row.morningNew:null,local:row?.localMorning||null,beforeAverage,beforeLocal,finalStatus,yellowSnapshots,yellowDrafts,yellowSaveStatuses,yellowResearchG,whiteG,yellowGPlus,yellowFamily,yellowBaseCapturedAt:yellowRow?.capturedAt??null,yellowBaseSource:yellowRow?.baseSource??(yellowRow?'morning_saved':null),manualEntry:manual,yellowActual:actual,yellowStart:yellowEvidence?.before?.start??(validBefore&&before.start?.verified===true?before.start:null)});
}
if(u.pathname==='/api/research/bonus-weather'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 try{
  const [morning,before,results]=await Promise.all(['morning:','before-archive:v1:','result-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
  return reply(request,{status:'ok',...summarizeBonusWeatherResearch(date,morning,before,results)});
 }catch(e){return reply(request,{error:'Research read failed'},503);}
}
// Separate prospective comparison: identical morning base, identical ticket count, no retrospective generation.
if(u.pathname==='/api/research/morning-normal-paired'||u.pathname==='/api/research/three-method-paired'){
 const three=u.pathname==='/api/research/three-method-paired';
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const date=u.searchParams.get('date')||'',venueParam=u.searchParams.get('venue');
 const venue=venueParam===null?null:Number(venueParam);
 if(!/^20[0-9]{6}$/.test(date)||(venue!==null&&(!Number.isInteger(venue)||venue<1||venue>24)))return reply(request,{error:'Invalid parameters'},400);
 try{
  const [morning,result]=await Promise.all(['morning:','result-archive:v1:'].map(k=>env.MORNING_KV.get(k+date).then(x=>JSON.parse(x||'null'))));
  const bucket=()=>({matched:0,morningHits:0,normalHits:0,bothHit:0,morningOnly:0,normalOnly:0,bothMiss:0,payoutMatched:0,morningReturnYen:0,normalReturnYen:0,...(three?{gPlusHits:0,gPlusReturnYen:0,allThreeHit:0,gPlusOnly:0,noneHit:0,patterns:{}}:{})});
  const totals=bucket(),venues={},details=[],counts={legacy:0,missingNormal:0,invalid:0,excluded:0,pending:0,missingPayout:0,refundUnknown:0,noBefore:0,...(three?{missingGPlus:0,gPlusIncomplete:0}:{})};
  const venueDiagnostics={};
  const comparisonDiagnostics={matched:0,identicalTickets:0,identicalMain:0,overlapTickets:0,scoreCompared:0,scoreChanged:0,absoluteScoreDelta:0,exhibitionApplied:0,startApplied:0,courseVerified:0};
  const scoreShiftByVenue={},scoreShiftNational={};
  const recordShift=(target,delta,finish)=>{const key=delta>=2?'up2':delta>1e-9?'up':delta<=-2?'down2':delta< -1e-9?'down':'unchanged';const b=target[key]??={boats:0,first:0,second:0,third:0,outside:0};b.boats++;b[finish===1?'first':finish===2?'second':finish===3?'third':'outside']++;};
  const noteVenue=(venue,reason)=>{const d=venueDiagnostics[venue]??={morningRecords:0,matched:0};d[reason]=(d[reason]||0)+1;};
  const legacyReasons={missingPrediction:0,invalidPrediction:0,missingSharedBase:0,withFrozenEvidence:0};
  const captureSchemas={current:0,unmarked:0,other:0,validSharedBase:0};
  const rows=(morning?.date===date?morning.records||[]:[]).filter(row=>validSavedMorningRecord(row,date)&&(venue===null||row.venue===venue));
  for(const row of rows){
   const id=row.venue+':'+row.race,p=row.morningNew,end=Date.parse(row.deadlineAt);
   noteVenue(row.venue,'morningRecords');
   captureSchemas[row.morningCaptureSchema==='axis6-morning-frozen-20261205-v1'?'current':row.morningCaptureSchema==null?'unmarked':'other']++;
   if(validMorningNewPrediction(row)&&p.sharedBaseVersion==='morning_frozen_v1')captureSchemas.validSharedBase++;
   if(!validMorningNewPrediction(row)||p.sharedBaseVersion!=='morning_frozen_v1'){counts.legacy++;noteVenue(row.venue,'legacy'); const reason=!p?'missingPrediction':!validMorningNewPrediction(row)?'invalidPrediction':'missingSharedBase'; legacyReasons[reason]++; if(row.morningRecent?.version===1)legacyReasons.withFrozenEvidence++; continue;}
   if(Date.now()<end){counts.pending++;noteVenue(row.venue,'pending');continue;}
   const actualRow=result?.date===date?result.records?.[id]:null;
   if(result?.date===date&&(result.exclusions?.[id]||actualRow?.refundStatus==='yes')){counts.excluded++;noteVenue(row.venue,'excluded');continue;}
   if(actualRow?.verified!==true||actualRow.date!==date||actualRow.venue!==row.venue||actualRow.race!==row.race||!Array.isArray(actualRow.finishOrder)||actualRow.finishOrder.length!==6||new Set(actualRow.finishOrder).size!==6||!actualRow.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){counts.pending++;noteVenue(row.venue,'pending');continue;}
   if(actualRow.refundStatus!=='none'){counts.refundUnknown++;noteVenue(row.venue,'refundUnknown');continue;}
   const pair=JSON.parse(await env.MORNING_KV.get('yellow-final:v2:'+date+':'+id+':pair')||'null'),q=pair?.snapshots?.[1];
   if(!q){counts.missingNormal++;noteVenue(row.venue,'missingNormal');continue;}
   const valid=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
   if(q.date!==date||q.venue!==row.venue||q.race!==row.race||q.mode!==1||q.sharedBaseVersion!==p.sharedBaseVersion||q.morningCapturedAt!==row.capturedAt||q.deadlineAt!==row.deadlineAt||!(Date.parse(q.savedAt)>=Date.parse(row.capturedAt)&&Date.parse(q.savedAt)<end)||q.legacyScoreRetained||q.recentCount!==(p.recentCount||0)||!valid(q.picks?.main,10)||!valid(q.picks?.upset,4)||new Set([...q.picks.main,...q.picks.upset].map(t=>t.join('-'))).size!==14){counts.invalid++;noteVenue(row.venue,'invalid');continue;}
   if(q.before!==true){counts.noBefore++;noteVenue(row.venue,'noBefore');continue;}
   const g=q.researchGPlus;
   if(three&&!validResearchGPlus(g)){counts.missingGPlus++;noteVenue(row.venue,'missingGPlus');continue;}
   if(three&&(!(g.exhibition||g.course)||g.recentCount!==(p.recentCount||0))){counts.gPlusIncomplete++;noteVenue(row.venue,'gPlusIncomplete');continue;}
   const actual=actualRow.finishOrder.slice(0,3).join('-'),hit=x=>[...x.main,...x.upset].some(t=>t.join('-')===actual),l=hit(p),r=hit(q.picks),h=three?hit(g):false;
   const pay=actualRow.payouts?.length===1?actualRow.payouts[0]:null,yen=pay?.combination===actual&&Number.isSafeInteger(pay.yen)&&pay.yen>0?pay.yen:null;
   if(yen===null){counts.missingPayout++;noteVenue(row.venue,'missingPayout');}
   noteVenue(row.venue,'matched');
   const v=venues[row.venue]??=bucket();
   for(const b of [totals,v]){b.matched++;b.morningHits+=+l;b.normalHits+=+r;b[l?(r?'bothHit':'morningOnly'):(r?'normalOnly':'bothMiss')]++;if(three){b.gPlusHits+=+h;b.allThreeHit+=+(l&&r&&h);b.gPlusOnly+=+(!l&&!r&&h);b.noneHit+=+(!l&&!r&&!h);const pattern=[l,r,h].map(Number).join('');b.patterns[pattern]=(b.patterns[pattern]||0)+1;}if(yen!==null){b.payoutMatched++;b.morningReturnYen+=l?yen:0;b.normalReturnYen+=r?yen:0;if(three)b.gPlusReturnYen+=h?yen:0;}}
   const ticketSet=x=>new Set(x.map(t=>t.join('-'))),morningTickets=ticketSet([...p.main,...p.upset]),normalTickets=ticketSet([...q.picks.main,...q.picks.upset]),normalMain=ticketSet(q.picks.main);
   const overlap=[...morningTickets].filter(t=>normalTickets.has(t)).length,mainOverlap=p.main.filter(t=>normalMain.has(t.join('-'))).length;
   const scoreDelta=yellowScoresValid(p.rankedScores)&&yellowScoresValid(q.rows)?p.rankedScores.map(x=>({boat:x.boat,delta:q.rows.find(y=>y.boat===x.boat).score-x.score})):null;
   const d=comparisonDiagnostics;d.matched++;d.identicalTickets+=Number(overlap===14);d.identicalMain+=Number(mainOverlap===10);d.overlapTickets+=overlap;d.exhibitionApplied+=Number(q.exhibitionApplied===true);d.startApplied+=Number(q.startApplied===true);d.courseVerified+=Number(['official','manual'].includes(q.startInfo?.source));if(scoreDelta){d.scoreCompared++;d.scoreChanged+=Number(scoreDelta.some(x=>Math.abs(x.delta)>1e-9));d.absoluteScoreDelta+=scoreDelta.reduce((n,x)=>n+Math.abs(x.delta),0);}
   if(scoreDelta){const local=scoreShiftByVenue[row.venue]??={};for(const x of scoreDelta){const finish=actualRow.finishOrder.indexOf(x.boat)+1;recordShift(scoreShiftNational,x.delta,finish);recordShift(local,x.delta,finish);}}
   details.push({venue:row.venue,race:row.race,actual,morningHit:l,normalHit:r,overlapTickets:overlap,mainOverlap,scoreDelta,exhibitionApplied:q.exhibitionApplied===true,startApplied:q.startApplied===true,startBasis:q.startBasis??null,courseSource:q.startInfo?.source??null,minutesBeforeDeadline:(end-Date.parse(q.savedAt))/60000,payout:yen,morningCapturedAt:row.capturedAt,normalSavedAt:q.savedAt,recentCount:q.recentCount,beforeComplete:q.beforeComplete===true,...(three?{gPlusHit:h,gPlusVersion:g.version,gPlusExhibition:g.exhibition===true,gPlusCourse:g.course===true}: {})});
  }
  for(const b of [totals,...Object.values(venues)]){b.morningRate=b.matched?100*b.morningHits/b.matched:null;b.normalRate=b.matched?100*b.normalHits/b.matched:null;b.deltaPoints=b.matched?b.normalRate-b.morningRate:null;b.stakeYen=b.payoutMatched*1400;b.morningReturnRate=b.stakeYen?100*b.morningReturnYen/b.stakeYen:null;b.normalReturnRate=b.stakeYen?100*b.normalReturnYen/b.stakeYen:null;if(three){b.gPlusRate=b.matched?100*b.gPlusHits/b.matched:null;b.gPlusReturnRate=b.stakeYen?100*b.gPlusReturnYen/b.stakeYen:null;}}
  return reply(request,{status:'ok',date,venue,version:three?'three_method_saved_v1':'morning_frozen_v1',morningRecords:rows.length,totals,venues,counts,venueDiagnostics,legacyReasons,captureSchemas,scoreShift:{national:scoreShiftNational,venues:scoreShiftByVenue},comparisonDiagnostics:{...comparisonDiagnostics,ticketOverlapRate:comparisonDiagnostics.matched?100*comparisonDiagnostics.overlapTickets/(14*comparisonDiagnostics.matched):null,meanAbsoluteScoreDelta:comparisonDiagnostics.scoreCompared?comparisonDiagnostics.absoluteScoreDelta/(6*comparisonDiagnostics.scoreCompared):null},details,note:'Saved 10+4 tickets only; exclusions and unknown refund status omitted; return calculation uses payout-confirmed matched races only.'});
 }catch{return reply(request,{error:'Storage read failed'},503);}
}
if(u.pathname==='/api/research/white-yellow-paired'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 const totals=()=>({matched:0,mainHits:0,upsetHits:0,eitherHits:0});
 const report={date,left:totals(),right:totals(),bothHit:0,leftOnly:0,rightOnly:0,bothMiss:0,missingLeft:0,missingRight:0,missingResult:0,invalid:0,versions:{},leftMethods:{},details:[]};
 const validPicks=(p,a,b)=>p?.main?.length===a&&p?.upset?.length===b&&[...p.main,...p.upset].every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===a+b;
 const assess=(p,actual,t)=>{const main=p.main.some(x=>x.join('-')===actual),upset=p.upset.some(x=>x.join('-')===actual);t.matched++;t.mainHits+=Number(main);t.upsetHits+=Number(upset);t.eitherHits+=Number(main||upset);return main||upset;};
 try{
  const [morning,result]=await Promise.all(['morning:','result-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
  const rows=(morning?.records||[]).filter(x=>validSavedMorningRecord(x,date));
  await mapOfficialLimited(rows,12,async row=>{
   const id=row.venue+':'+row.race,deadline=Date.parse(row.deadlineAt),capture=Date.parse(row.capturedAt);
   const isNew=validMorningNewPrediction(row),leftMethod=isNew?'morning_new_10_4':'legacy_6_6',left=isNew?row.morningNew:row.averageMorning;
   if(!validPicks(left,isNew?10:6,isNew?4:6)||Date.parse(left.capturedAt)!==capture){report.missingLeft++;return;}
   const prefix='yellow-final:v2:'+date+':'+id+':';
   const pair=JSON.parse(await env.MORNING_KV.get(prefix+'pair')||'null');
   const right=pair?pair.snapshots?.[1]:JSON.parse(await env.MORNING_KV.get(prefix+'1')||'null');
   if(!right){report.missingRight++;return;}
   if(right.date!==date||right.venue!==row.venue||right.race!==row.race||right.mode!==1||Date.parse(right.deadlineAt)!==deadline||Date.parse(right.morningCapturedAt)!==capture||!(Date.parse(right.savedAt)>=capture&&Date.parse(right.savedAt)<deadline)||!validPicks(right.picks,10,4)){report.invalid++;return;}
   const actualRow=result?.records?.[id],order=actualRow?.finishOrder;
   if(actualRow?.verified!==true||actualRow.date!==date||actualRow.venue!==row.venue||actualRow.race!==row.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||Date.now()<deadline){report.missingResult++;return;}
   const actual=order.slice(0,3).join('-'),l=assess(left,actual,report.left),r=assess(right.picks,actual,report.right);
   report[l?(r?'bothHit':'leftOnly'):(r?'rightOnly':'bothMiss')]++;
   const version=String(right.picks.predictionVersion||'unknown');
   const v=report.versions[version]||(report.versions[version]={left:totals(),right:totals()});
   assess(left,actual,v.left);assess(right.picks,actual,v.right);
   const m=report.leftMethods[leftMethod]||(report.leftMethods[leftMethod]={left:totals(),right:totals(),bothHit:0,leftOnly:0,rightOnly:0,bothMiss:0});
   assess(left,actual,m.left);assess(right.picks,actual,m.right);m[l?(r?'bothHit':'leftOnly'):(r?'rightOnly':'bothMiss')]++;
   report.details.push({venue:row.venue,race:row.race,actual,leftHit:l,rightHit:r,leftMethod,version,savedAt:right.savedAt});
  });
  const rates=t=>{for(const k of ['main','upset','either'])t[k+'Rate']=t.matched?Math.round(t[k+'Hits']*10000/t.matched)/100:null;};
  rates(report.left);rates(report.right);for(const v of [...Object.values(report.versions),...Object.values(report.leftMethods)]){rates(v.left);rates(v.right);}
  report.details.sort((a,b)=>a.venue-b.venue||a.race-b.race);
  return reply(request,{...report,status:'ok',morningRecords:rows.length,note:'Paired original predeadline saved tickets; leftMethods separates old 6+6 and new 10+4; overall totals may mix methods. No retrospective regeneration. Verified six-boat finish only; refund and accident flags not independently available.'});
 }catch(e){return reply(request,{error:'Storage read failed'},503);}
}
if(u.pathname==='/api/research/g-storage-audit'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 if(env?.AXIS_ACCESS_REQUIRED!=='1')return reply(request,{error:'Authenticated deployment required'},403);
 const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue'));
 if(!/^20[0-9]{6}$/.test(date)||date<'20261202'||date>jstDateFromUtc(new Date())||!Number.isInteger(venue)||venue<1||venue>24)return reply(request,{error:'Invalid date or venue'},400);
 const day=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10).replace(/-/g,'')!==date)return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV||!env?.YELLOW_RACE_LOCK)return reply(request,{error:'Storage unavailable'},503);
 try{
  const morning=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
  if(morning&&morning.date!==date)return reply(request,{error:'Archive date mismatch'},503);
  const rows=[...new Map((morning?.records||[]).filter(row=>row?.venue===venue&&validSavedMorningRecord(row,date)).map(row=>[row.race,row])).values()];
  const allSlots=u.searchParams.get('scope')==='all_slots';
  const byRace=new Map(rows.map(row=>[row.race,row]));
  const scheduled=morning?.venues?.includes(venue)===true;
  const slots=allSlots?Array.from({length:12},(_,i)=>i+1):rows.map(row=>row.race);
  const now=Date.now(),records=[];
  for(const race of slots){
   const row=byRace.get(race)||null;
   const q=new URLSearchParams({date,venue:String(venue),race:String(race)});
   const stub=env.YELLOW_RACE_LOCK.get(env.YELLOW_RACE_LOCK.idFromName(date+':'+venue+':'+race));
   const response=await stub.fetch(new Request('https://yellow.internal/internal/research-g-audit?'+q));
   if(!response.ok)throw Error('Durable audit unavailable');
   const durable=await response.json();
   const read=async key=>{const raw=await env.MORNING_KV.get(key);try{return raw===null?null:JSON.parse(raw);}catch{return {invalid:true};}};
   const [g,pair]=await Promise.all([read('research-g:v1:'+date+':'+venue+':'+race),read('yellow-final:v2:'+date+':'+venue+':'+race+':pair')]);
   const classify=(record,kind)=>{if(!record)return 'absent';const p=kind==='pair'?record.snapshots?.[0]:record;if(!p||p.date!==date||p.venue!==venue||p.race!==race)return 'invalid';if(!validFrozenResearchG(kind==='pair'?p.researchG:p.prediction))return kind==='pair'&&!p.researchG?'noG':'invalid';const saved=Date.parse(p.savedAt);if(!row)return 'baseUnavailable';if(p.morningCapturedAt!==row.capturedAt||Date.parse(p.deadlineAt)!==Date.parse(row.deadlineAt))return 'baseMismatch';return Number.isFinite(saved)&&saved>=Date.parse(row.capturedAt)&&saved<Date.parse(row.deadlineAt)&&saved<=now?'saved':'invalid';};
   const pairPresence=p=>!p?'absent':Array.isArray(p.snapshots)&&p.snapshots.length===2&&p.snapshots.every((x,i)=>x?.date===date&&x.venue===venue&&x.race===race&&x.mode===i)?'present':'invalid';
   records.push({race,morningVerified:!!row,closed:row?now>=Date.parse(row.deadlineAt):null,yellowPairDurable:pairPresence(durable.pair),yellowPairKV:pairPresence(pair),independentDurable:classify(durable.independent,'independent'),independentKV:classify(g,'independent'),pairDurable:classify(durable.pair,'pair'),pairKV:classify(pair,'pair'),independentMirrorPending:durable.independentMirrorPending===true,pairMirrorPending:durable.pairMirrorPending===true});
  }
  return new Response(JSON.stringify({date,venue,status:'ok',scope:allSlots?'all_slots':'verified_morning_rows_only',scheduled,records,note:'Read-only archive presence and timestamp audit; no predictions generated or modified.'}),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
 }catch(error){console.warn('G_STORAGE_AUDIT_FAILED',error?.name||'Error');return reply(request,{error:'Storage read failed'},503);}
}
if (u.pathname === '/api/research/yellow-daily-summary') {
  if (request.method !== 'GET') {
    return reply(request, {error:'Method not allowed'},405);
  }
  if (!env?.MORNING_KV) {
    return reply(request, {error:'Storage unavailable'},503);
  }
  const date=u.searchParams.get('date')||'';
  if(!date)return reply(request,{status:'ready',storage:'MORNING_KV'});
  if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
  // Historical summaries are shared across users at the edge, never cache today's live coverage or errors.
  // Official administrator summaries must not enter a shared edge cache.
  const summaryCache=env.AXIS_PUBLIC_HOST_ONLY!=='1'&&date<jstDateFromUtc(new Date())?globalThis.caches?.default:null;
  const summaryCacheKey=new Request(u.origin+'/api/research/yellow-daily-summary?date='+date+'&cacheVersion=20261213-read-v19');
  if(summaryCache){try{const hit=await summaryCache.match(summaryCacheKey);if(hit){const cached=await hit.json();if(cached?.status==='ok'&&cached.date===date)return reply(request,cached);}}catch(error){console.warn('yellow_summary_cache_read_failed',String(error));}}
  const prefix='yellow-final:v2:'+date+':';
  const modes=[0,1].map(mode=>({mode,stored:0,read:0,valid:0,invalid:0,matched:0,unmatched:0,mainHits:0,upsetHits:0,eitherHits:0,misses:0,invalidPicks:0}));
  for(const m of modes)m.comparisonB={matched:0,mainHits:0,upsetHits:0,eitherHits:0,baselineHits:0,missing:0,invalid:0,bOnly:0,baselineOnly:0};
  const conditions=['both','beforeOnly','recentOnly','morning','unknown'];
  for(const m of modes)m.conditions=Object.fromEntries(conditions.map(k=>[k,{valid:0,matched:0,unmatched:0,invalidPicks:0,mainHits:0,upsetHits:0,eitherHits:0,misses:0}]));
  for(const m of modes)for(const c of [m,...Object.values(m.conditions)])c.mainPointComparison=Object.fromEntries([6,8,10].map(n=>[n,{hits:0,eitherHits:0}]));
  for(const m of modes){m.comparisonF={matched:0,mainHits:0,upsetHits:0,eitherHits:0,missing:0,invalid:0};m.confidenceGroups={};m.pairedABF={matched:0,methods:Object.fromEntries(['A','B','F'].map(k=>[k,{main6Hits:0,mainHits:0,upsetHits:0,eitherHits:0}]))};}
  let cursor,unknownKeys=0;
  const venuePerformance={version:'saved_venue_history_v1',venues:{}};
  const gBucket=()=>({stored:0,missing:0,invalid:0,unmatched:0,matched:0,gMain:0,gUpset:0,gHits:0,leftHits:0,rightHits:0,gOnlyLeft:0,leftOnly:0,gOnlyRight:0,rightOnly:0});
  const researchG={version:date>='20261204'?'fixed_20261204_boat1_15_adj5_v2':'fixed_20261202_gap5_10_4_v1',...gBucket(),venues:{},missAudit:newFrozenGMissAudit()};
  const overlapComparison={version:'equal_overlap_10_4_v4',three:{matched:0,methods:{},venues:{}},seven:{matched:0,methods:{},venues:{}},family:{matched:0,methods:{},venues:{},rule:'Left and right variants each require 2/3 agreement; each family and G has one vote; no fill.'},note:'Retrospective equal-vote comparison using predeadline archived picks only; same races per cohort. No live prediction changes.'};
  const gPlusAudit={version:'research_g_plus_v1',...newGPlusBucket(),unavailable:0,venues:{},conditions:{},savedVenueConditions:{},note:'Retrospective replay of predeadline evidence only; no saved prediction modified; experimental course proxy and kado bonus; weather not scored.'};
  const officialOnlyAudit={version:'official_only_gplus_v1',matched:0,main6Hits:0,mainHits:0,upsetHits:0,eitherHits:0,externalMainHits:0,externalEitherHits:0,paired:0,pairedOfficialEitherHits:0,unavailable:0,venues:{},note:'Saved predeadline comparisons only; no retrospective fill. External recent statistics omitted from official-only candidate.'};
  const recentOnlyAudit={matched:0,skipped:0,methods:Object.fromEntries([0,3,5,10].map(n=>[n,{main:0,upset:0,hit:0,gain:0,loss:0}])),note:'Paired retrospective replay, complete six-boat recent evidence only, fixed cap times first-place fraction; no live prediction changes.'};
  const gPairStatus=new Map(),gCoverageBucket=()=>({eligible:0,saved:0,noPair:0,noG:0,invalid:0,baseMismatch:0});
  const gCoverage={morningAvailable:false,open:gCoverageBucket(),closed:gCoverageBucket(),venues:{},manualSD:{pairs:0,complete:0,partial:0,unentered:0},note:'Exact morning race ID and capturedAt join against KV pair index; KV mirror may lag durable storage. No write or backfill.'};
  try{
    const resultArchive=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null');
    const excludedResult=id=>resultArchive?.date===date&&(!!resultArchive.exclusions?.[id]||resultArchive.records?.[id]?.refundStatus==='yes');
    const resultRecords=Object.fromEntries(Object.entries(resultArchive?.date===date?resultArchive.records||{}:{}).filter(([id])=>!excludedResult(id)));
    const gMorning=date>='20261202'?JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null'):null;
    const gRows=new Map((gMorning?.records||[]).filter(x=>validSavedMorningRecord(x,date)).map(x=>[x.venue+':'+x.race,x]));
    const officialResults={archivePresent:resultArchive!==null,records:Object.keys(resultRecords).length,verified:Object.values(resultRecords).filter(r=>r?.verified===true&&r.date===date&&Array.isArray(r.finishOrder)&&r.finishOrder.length>=3&&new Set(r.finishOrder.slice(0,3)).size===3&&r.finishOrder.slice(0,3).every(n=>Number.isInteger(n)&&n>=1&&n<=6)).length};
    // Reuse pair reads within this request, including across KV list pages.
    const pairReads=new Map();
    const readPair=key=>{if(!pairReads.has(key))pairReads.set(key,env.MORNING_KV.get(key));return pairReads.get(key);};
    do{
      const page=await env.MORNING_KV.list({prefix,limit:1000,...(cursor?{cursor}:{})});
      // Bound simultaneous KV operations; preserve every key and fail the entire summary on read errors.
      const kvReadBatchSize=6;
      for(let i=0;i<page.keys.length;i+=kvReadBatchSize){
        await Promise.all(page.keys.slice(i,i+kvReadBatchSize).map(async key=>{
          const parts=key.name.slice(prefix.length).split(':');
          const [venue,race,kind]=parts;
          if(parts.length!==3||!['0','1','pair'].includes(kind)){unknownKeys++;return;}
          if(kind!=='pair'&&await readPair(prefix+venue+':'+race+':pair'))return;
          const raw=kind==='pair'?await readPair(key.name):await env.MORNING_KV.get(key.name);
          let parsed;try{parsed=JSON.parse(raw||'null');}catch{parsed=null;}
          if(kind==='pair'&&date>='20261202'&&Number.isInteger(Number(venue))&&Number(venue)>=1&&Number(venue)<=24&&Number.isInteger(Number(race))&&Number(race)>=1&&Number(race)<=12){
           const g=summarizeFrozenGPair(parsed,date,Number(venue),Number(race),resultRecords[venue+':'+race]);
           const v=researchG.venues[venue]??=gBucket();
           gPairStatus.set(venue+':'+race,{status:g.status,capturedAt:parsed?.snapshots?.[0]?.morningCapturedAt,deadlineAt:parsed?.snapshots?.[0]?.deadlineAt});
           const manual=parsed?.manual,styles=manual?.styles;
           if(manual&&manual.date===date&&manual.venue===Number(venue)&&manual.race===Number(race)&&manual.revision===parsed?.snapshots?.[0]?.manualRevision&&Date.parse(manual.savedAt)<Date.parse(parsed?.snapshots?.[0]?.deadlineAt)&&manualYellowFormation(manual.boats,styles)){
            gCoverage.manualSD.pairs++;
            const count=styles.filter(Boolean).length;
            gCoverage.manualSD[count===6?'complete':count?'partial':'unentered']++;
           }
           if(g.status==='matched'&&resultArchive?.date===date&&!resultArchive.exclusions?.[venue+':'+race]){
            const [left,right]=parsed.snapshots;
            const actual=resultRecords[venue+':'+race].finishOrder.slice(0,3).join('-');
            auditGRecentOnly(gRows.get(venue+':'+race),parsed,actual,recentOnlyAudit);
            const official=right.researchGOfficial,external=right.researchGPlus;
            const baseRow=gRows.get(venue+':'+race),saved=Date.parse(right.savedAt),deadline=Date.parse(right.deadlineAt);
            if(baseRow&&right.date===date&&right.venue===Number(venue)&&right.race===Number(race)&&right.morningCapturedAt===baseRow.capturedAt&&right.deadlineAt===baseRow.deadlineAt&&saved>=Date.parse(baseRow.capturedAt)&&saved<deadline&&saved<=Date.now()&&validResearchGPlus(official)&&official.comparisonVersion==='official_only_gplus_v1'&&official.externalRecentUsed===false&&official.recentCount===0){
             const b=officialOnlyAudit.venues[venue]??={matched:0,main6Hits:0,mainHits:0,upsetHits:0,eitherHits:0,externalMainHits:0,externalEitherHits:0,paired:0,pairedOfficialEitherHits:0};
             const hit=t=>t.some(x=>x.join('-')===actual),m=hit(official.main),u=hit(official.upset);
             for(const q of [officialOnlyAudit,b]){
              q.matched++;q.main6Hits+=+hit(official.main.slice(0,6));q.mainHits+=+m;q.upsetHits+=+u;q.eitherHits+=+(m||u);
              if(validResearchGPlus(external)&&external.recentCount>0){q.paired++;q.pairedOfficialEitherHits+=+(m||u);q.externalMainHits+=+hit(external.main);q.externalEitherHits+=+(hit(external.main)||hit(external.upset));}
             }
            }else officialOnlyAudit.unavailable++;
            // Separate same-race, actually saved G and G+ evidence, stratified by input readiness.
            const storedResult=resultRecords[venue+':'+race],storedG=left.researchG,storedPlus=right.researchGPlus;
            if(storedResult?.verified===true&&storedResult.refundStatus==='none'&&baseRow&&validFrozenResearchG(storedG)&&storedG.version==='fixed_20261204_boat1_15_adj5_v2'&&validResearchGPlus(storedPlus)&&right.date===date&&right.venue===Number(venue)&&right.race===Number(race)&&right.morningCapturedAt===baseRow.capturedAt&&right.deadlineAt===baseRow.deadlineAt&&saved>=Date.parse(baseRow.capturedAt)&&saved<deadline&&saved<=Date.now()){
             const condition=storedPlus.exhibitionComplete&&storedPlus.stComplete&&storedPlus.course&&storedPlus.recentCount===6?'complete':storedPlus.exhibition||storedPlus.st||storedPlus.course||storedPlus.recentCount?'partial':'none';
             const slot=(gPlusAudit.savedVenueConditions[venue]??={})[condition]??={matched:0,gHits:0,plusHits:0};
             const hit=p=>[...p.main,...p.upset].some(t=>t.join('-')===actual);
             slot.matched++;slot.gHits+=+hit(storedG);slot.plusHits+=+hit(storedPlus);
            }
            const plus=historicalGPlus(gRows.get(venue+':'+race),parsed);
            if(validResearchGPlus(plus))addGPlusAudit(gPlusAudit,left.researchG,plus,actual,Number(venue));else gPlusAudit.unavailable++;
            const base={left:left.picks,right:right.picks,G:left.researchG};
            accumulateOverlapComparison(overlapComparison.three,base,actual,venue);
            if([left,right].every(p=>p.comparisonB?.version==='boat_penalty8_v1'&&p.comparisonF?.version==='boat_penalty8_rank4_gap3_boost2_v1')){
             const variants={...base,leftB:left.comparisonB,rightB:right.comparisonB,leftF:left.comparisonF,rightF:right.comparisonF};
             accumulateOverlapComparison(overlapComparison.seven,variants,actual,venue);
             accumulateFamilyOverlap(overlapComparison.family,variants,actual,venue);
            }
           }
           if(g.status==='matched')addFrozenGMissAudit(researchG.missAudit,parsed.snapshots[0].researchG,resultRecords[venue+':'+race].finishOrder,Number(venue),Number(race));
           for(const q of [researchG,v]){
            q.stored++;q[g.status]++;
            if(g.status==='matched'){
             const gh=g.g.main||g.g.upset,lh=g.left.main||g.left.upset,rh=g.right.main||g.right.upset;
             q.gMain+=Number(g.g.main);q.gUpset+=Number(g.g.upset);q.gHits+=Number(gh);q.leftHits+=Number(lh);q.rightHits+=Number(rh);
             q.gOnlyLeft+=Number(gh&&!lh);q.leftOnly+=Number(lh&&!gh);q.gOnlyRight+=Number(gh&&!rh);q.rightOnly+=Number(rh&&!gh);
            }
           }
          }
          const entries=kind==='pair'?[0,1].map(i=>[String(i),parsed?.snapshots?.[i]]):[[kind,parsed]];
          for(const [mode,p] of entries){
          const m=modes[Number(mode)];m.stored++;
          if(!p){m.invalid++;continue;}
          m.read++;
          const saved=Date.parse(p?.savedAt),deadline=Date.parse(p?.deadlineAt),morning=Date.parse(p?.morningCapturedAt);
          if(p?.date===date&&String(p.venue)===venue&&String(p.race)===race&&p.mode===Number(mode)&&saved>=morning&&saved<deadline&&['yellow_10_4_kado_proxy_v2','yellow_10_4_kado_follow_v3','yellow_10_4_kado_follow_v4','yellow_10_4_kado_follow_v5','yellow_10_4_kado_follow_v6','yellow_10_4_kado_follow_v7','yellow_10_4_kado_follow_v8','yellow_10_4_kado_follow_v9'].includes(p.picks?.predictionVersion)&&p.picks.main?.length===10&&p.picks.upset?.length===4){
            m.valid++;
            const k=typeof p.before!=='boolean'||typeof p.recent!=='boolean'?'unknown':p.before?(p.recent?'both':'beforeOnly'):(p.recent?'recentOnly':'morning');
            const c=m.conditions[k];c.valid++;
            const result=resultRecords[venue+':'+race];
            const order=result?.finishOrder;
            if(result?.verified===true&&result.date===date&&String(result.venue)===venue&&String(result.race)===race&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)&&Date.now()>=deadline){
              const validPick=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
              const picks=[...p.picks.main,...p.picks.upset];
              if(!picks.every(validPick)||new Set(picks.map(x=>x.join('-'))).size!==14){m.invalidPicks++;c.invalidPicks++;continue;}
              m.matched++;c.matched++;
              const actual=order.slice(0,3).join('-');
              const main=p.picks.main.some(x=>x.join('-')===actual),upset=p.picks.upset.some(x=>x.join('-')===actual);
              const q=m.comparisonB,v=p.comparisonB;
              if(!v)q.missing++;else if(v.version!=='boat_penalty8_v1'||!Array.isArray(v.main)||!Array.isArray(v.upset)||v.main.length!==10||v.upset.length!==4||![...v.main,...v.upset].every(validPick)||new Set([...v.main,...v.upset].map(x=>x.join('-'))).size!==14)q.invalid++;else{const bm=v.main.some(x=>x.join('-')===actual),bu=v.upset.some(x=>x.join('-')===actual),bh=bm||bu,ah=main||upset;q.matched++;q.mainHits+=Number(bm);q.upsetHits+=Number(bu);q.eitherHits+=Number(bh);q.baselineHits+=Number(ah);q.bOnly+=Number(bh&&!ah);q.baselineOnly+=Number(ah&&!bh);}
              const paired=[['A',p.picks],['B',p.comparisonB],['F',p.comparisonF]];
              if(p.comparisonB?.version==='boat_penalty8_v1'&&p.comparisonF?.version==='boat_penalty8_rank4_gap3_boost2_v1'&&paired.every(([,v])=>v?.main?.length===10&&v?.upset?.length===4&&[...v.main,...v.upset].every(validPick)&&new Set([...v.main,...v.upset].map(x=>x.join('-'))).size===14)){
                m.pairedABF.matched++;
                for(const [name,v] of paired){const q=m.pairedABF.methods[name],mh=v.main.some(x=>x.join('-')===actual),uh=v.upset.some(x=>x.join('-')===actual);q.main6Hits+=Number(v.main.slice(0,6).some(x=>x.join('-')===actual));q.mainHits+=Number(mh);q.upsetHits+=Number(uh);q.eitherHits+=Number(mh||uh);}
              }
              const scores=Array.isArray(p.rows)&&p.rows.length===6&&p.rows.every(x=>Number.isFinite(x?.score))?p.rows.map(x=>x.score).sort((a,b)=>b-a):null;
              const gap=scores?scores[0]-scores[1]:null;
              const group=k+'|'+(gap===null?'unknown':gap<=3?'0-3':gap<=5?'3-5':'>5');
              for(const [method,v,version] of [['A',p.picks,p.picks.predictionVersion],['B',p.comparisonB,'boat_penalty8_v1'],['F',p.comparisonF,'boat_penalty8_rank4_gap3_boost2_v1']]){
                const f=method==='F'?m.comparisonF:null;
                if(!v){if(f)f.missing++;continue;}
                if((method!=='A'&&v.version!==version)||!Array.isArray(v.main)||!Array.isArray(v.upset)||v.main.length!==10||v.upset.length!==4||![...v.main,...v.upset].every(validPick)||new Set([...v.main,...v.upset].map(x=>x.join('-'))).size!==14){if(f)f.invalid++;continue;}
                const mh=v.main.some(x=>x.join('-')===actual),uh=v.upset.some(x=>x.join('-')===actual);
                if(resultArchive?.date===date&&!resultArchive.exclusions?.[venue+':'+race])accumulateVenueHistory(venuePerformance.venues,Number(venue),(Number(mode)===0?'left':'right')+method,version,v,actual);
                const g=m.confidenceGroups[method+'|'+version+'|'+group]??={matched:0,mainHits:0,upsetHits:0,eitherHits:0};
                const gapBand=x=>x===null?'unknown':x<=3?'0-3':x<=5?'3-5':'>5';
                const firstCount=new Set(v.main.slice(0,6).map(x=>x[0])).size;
                m.pointFeatures??={};
                for(const feature of ['firstCount:'+firstCount,'gap12:'+gapBand(gap),'gap23:'+gapBand(scores?scores[1]-scores[2]:null),'gap34:'+gapBand(scores?scores[2]-scores[3]:null),'joint:firstCount='+firstCount+',gap12='+gapBand(gap),'venue:'+venue,'venue:'+venue+',firstCount='+firstCount+',gap12='+gapBand(gap)]){
                  const q=m.pointFeatures[method+'|'+version+'|'+k+'|'+feature]??={matched:0,pointHits:{3:0,4:0,6:0,8:0,10:0}};
                  q.matched++;for(const n of [3,4,6,8,10])q.pointHits[n]+=Number(v.main.slice(0,n).some(x=>x.join('-')===actual));
                }
                g.pointHits??=Object.fromEntries([3,4,6,8,10].map(n=>[n,0]));for(const n of [3,4,6,8,10])g.pointHits[n]+=Number(v.main.slice(0,n).some(x=>x.join('-')===actual));
                for(const q of f?[g,f]:[g]){q.matched++;q.mainHits+=Number(mh);q.upsetHits+=Number(uh);q.eitherHits+=Number(mh||uh);}
              }
              for(const n of [6,8,10]){
                const hit=p.picks.main.slice(0,n).some(x=>x.join('-')===actual);
                for(const group of [m,c]){const q=group.mainPointComparison[n];if(hit)q.hits++;if(hit||upset)q.eitherHits++;}
              }
              if(main){m.mainHits++;c.mainHits++;}
              if(upset){m.upsetHits++;c.upsetHits++;}
              if(main||upset){m.eitherHits++;c.eitherHits++;}else{m.misses++;c.misses++;}
            }else{m.unmatched++;c.unmatched++;}
          }else m.invalid++;
          }
        }));
      }
      if(page.list_complete)break;
      if(!page.cursor||page.cursor===cursor)throw new Error('Invalid KV cursor');
      cursor=page.cursor;
    }while(true);
    for(const m of modes.flatMap(m=>[m,...Object.values(m.conditions)])){
      m.evaluated=m.matched;
      const rate=n=>m.evaluated?Math.round(n*10000/m.evaluated)/100:null;
      for(const q of Object.values(m.mainPointComparison)){q.rate=rate(q.hits);q.eitherRate=rate(q.eitherHits);}
      m.mainRate=rate(m.mainHits);m.upsetRate=rate(m.upsetHits);m.eitherRate=rate(m.eitherHits);
    }
    for(const m of modes){const q=m.comparisonB;q.eitherRate=q.matched?100*q.eitherHits/q.matched:null;q.baselineRate=q.matched?100*q.baselineHits/q.matched:null;}
    for(const m of modes)for(const q of [m.comparisonF,...Object.values(m.confidenceGroups)]){q.mainRate=q.matched?100*q.mainHits/q.matched:null;q.upsetRate=q.matched?100*q.upsetHits/q.matched:null;q.eitherRate=q.matched?100*q.eitherHits/q.matched:null;if(q.pointHits)q.pointRates=Object.fromEntries(Object.entries(q.pointHits).map(([n,h])=>[n,q.matched?100*h/q.matched:null]));}
    for(const m of modes){const n=m.pairedABF.matched;for(const q of Object.values(m.pairedABF.methods)){q.main6Rate=n?100*q.main6Hits/n:null;q.mainRate=n?100*q.mainHits/n:null;q.upsetRate=n?100*q.upsetHits/n:null;q.eitherRate=n?100*q.eitherHits/n:null;}}
    if(date>='20261202'){
     const morning=gMorning;
     gCoverage.morningAvailable=Array.isArray(morning?.records);
     const independentBucket=()=>({eligible:0,saved:0,absent:0,invalid:0,matched:0,excluded:0,pending:0,misses:0,mainHits:0,upsetHits:0,eitherHits:0,main6Hits:0});
     const independent={open:independentBucket(),closed:independentBucket(),venues:{},missAudit:newFrozenGMissAudit(),note:'Independent original G records only; not merged into paired comparison.'};
     const seen=new Set(),now=Date.now();
     for(const row of Array.isArray(morning?.records)?morning.records:[]){
       if(!row||typeof row!=='object')continue;
      const id=row?.venue+':'+row?.race;
      if(seen.has(id)||!validSavedMorningRecord(row,date))continue;
      seen.add(id);
      const p=gPairStatus.get(id),phase=now>=Date.parse(row.deadlineAt)?'closed':'open';
      const v=gCoverage.venues[row.venue]??={open:gCoverageBucket(),closed:gCoverageBucket()};
      const status=!p?'noPair':p.status==='missing'?'noG':p.status==='invalid'?'invalid':p.capturedAt!==row.capturedAt||Date.parse(p.deadlineAt)!==Date.parse(row.deadlineAt)?'baseMismatch':'saved';
      for(const q of [gCoverage[phase],v[phase]]){q.eligible++;q[status]++;}
      const raw=await env.MORNING_KV.get('research-g:v1:'+date+':'+id);
      let record=null;try{record=raw?JSON.parse(raw):null;}catch{}
      const saved=Date.parse(record?.savedAt),deadline=Date.parse(row.deadlineAt);
      const valid=record?.date===date&&record.venue===row.venue&&record.race===row.race&&record.morningCapturedAt===row.capturedAt&&Date.parse(record.deadlineAt)===deadline&&saved>=Date.parse(row.capturedAt)&&saved<deadline&&saved<=now&&validFrozenResearchG(record.prediction);
      const iv=independent.venues[row.venue]??={open:independentBucket(),closed:independentBucket()};
      const result=resultRecords[id],order=result?.finishOrder;
      const matched=valid&&phase==='closed'&&result?.verified===true&&result.date===date&&result.venue===row.venue&&result.race===row.race&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
      const exclusion=resultArchive?.date===date?resultArchive.exclusions?.[id]:null;
      const excluded=valid&&phase==='closed'&&!matched&&(excludedResult(id)||(!result&&exclusion?.date===date&&exclusion.venue===row.venue&&exclusion.race===row.race&&Array.isArray(exclusion.boats)&&exclusion.boats.length>0&&exclusion.boats.length<=5&&new Set(exclusion.boats.map(x=>x?.boat)).size===exclusion.boats.length&&exclusion.boats.every(x=>Number.isInteger(x?.boat)&&x.boat>=1&&x.boat<=6&&/^(?:転|落|F|L|欠|失|妨|不|転覆|落水|フライング|出遅れ|欠場|失格|妨害失格)$/.test(x.status))));
      if(matched)addFrozenGMissAudit(independent.missAudit,record.prediction,order,row.venue,row.race);
      for(const q of [independent[phase],iv[phase]]){
       q.eligible++;q[valid?'saved':raw===null?'absent':'invalid']++;
       if(matched){const actual=order.slice(0,3).join('-'),main=record.prediction.main.some(x=>x.join('-')===actual),upset=record.prediction.upset.some(x=>x.join('-')===actual);q.matched++;q.main6Hits+=Number(record.prediction.main.slice(0,6).some(x=>x.join('-')===actual));q.mainHits+=Number(main);q.upsetHits+=Number(upset);q.eitherHits+=Number(main||upset);q.misses+=Number(!main&&!upset);}else if(excluded){q.excluded++;}else if(valid&&phase==='closed'){q.pending++;}
      }
     }
     if(independent.missAudit.matched!==independent.closed.matched||independent.missAudit.hit!==independent.closed.eitherHits)throw Error('Independent G audit reconciliation failed');
     researchG.independent=independent;
    }
    if(researchG.missAudit.matched!==researchG.matched||researchG.missAudit.hit!==researchG.gHits)throw Error('Paired G audit reconciliation failed');
    if(gPlusAudit.matched!==gPlusAudit.gMain+gPlusAudit.gUpset+(gPlusAudit.matched-gPlusAudit.gHits)||gPlusAudit.plusHits!==gPlusAudit.plusMain+gPlusAudit.plusUpset||gPlusAudit.plusHits-gPlusAudit.gHits!==gPlusAudit.plusOnly-gPlusAudit.gOnly)throw Error('G plus audit reconciliation failed');
    for(const k of ['matched','main6Hits','mainHits','upsetHits','eitherHits','externalMainHits','externalEitherHits','paired','pairedOfficialEitherHits'])if(Object.values(officialOnlyAudit.venues).reduce((n,v)=>n+v[k],0)!==officialOnlyAudit[k])throw Error('Official-only venue reconciliation failed');
    researchG.officialOnlyAudit=officialOnlyAudit;
    researchG.plusAudit=gPlusAudit;
    researchG.recentOnlyAudit=recentOnlyAudit;
    researchG.coverage=gCoverage;
    const summary={status:'ok',date,modes,unknownKeys,officialResults,researchG,overlapComparison,venuePerformance,provisional:true,exclusionPolicy:'verified six-boat finish only; archived refund and nonfinish exclusions omitted; legacy refund status may be unknown'};
    if(summaryCache){try{await summaryCache.put(summaryCacheKey,new Response(JSON.stringify(summary),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=900'}}));}catch(error){console.warn('yellow_summary_cache_write_failed',String(error));}}
    return reply(request,summary);
  }catch(error){console.error('yellow_daily_summary_failed',date,error?.name||'Error',String(error?.message||error));return reply(request,{error:'Storage read failed'},503);}
}
    if(u.pathname==='/api/research/four-prediction-comparison'){
 const date=u.searchParams.get('date')||'';
 if(request.method!=='GET'||!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid request'},400);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const [morning,before,result]=await Promise.all(['morning:','before-archive:v1:','result-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
 const names=['morningAverage','morningLocal','beforeAverage','beforeLocal'];
 const totals=Object.fromEntries(names.map(k=>[k,{main:0,upset:0,either:0}]));
 const groupTotals=Object.fromEntries(['complete','fallback'].map(g=>[g,Object.fromEntries(names.map(k=>[k,{main:0,upset:0,either:0}]))]));
 const ruleTotals=Object.fromEntries(['legacy','bonus18','ambiguous'].map(rule=>[rule,Object.fromEntries(names.map(k=>[k,{matched:0,main:0,upset:0,either:0}]))]));
 const overlapTotals={entries:0,unique:0,duplicates:0};
 const audit=summarizeBeforeArchive(date,before,result),matched=new Map(audit.records.map(x=>[x.venue+':'+x.race,x]));
 let count=0;
 const groups={complete:0,fallback:0},missingFinal={count:0},details=[];
 for(const m of morning?.records||[]){
 if(!validSavedMorningRecord(m,date))continue;
 const id=m.venue+':'+m.race,b=before?.records?.[id],actual=matched.get(id)?.finishOrder?.slice(0,3).join('-');
 if(!actual||!b||b.date!==date||Date.parse(b.capturedAt)>=Date.parse(b.deadlineAt)||Date.parse(b.capturedAt)<=Date.parse(m.capturedAt)||Date.parse(b.deadlineAt)-Date.parse(b.capturedAt)>900000)continue;
 const [full,fallback]=await Promise.all(['four-final:v1:','four-fallback:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date+':'+id)||'null')));
 const valid=f=>f?.date===date&&f.venue===m.venue&&f.race===m.race&&f.morningCapturedAt===m.capturedAt&&f.deadlineAt===b.deadlineAt&&Date.parse(f.savedAt)>=Date.parse(b.capturedAt)&&Date.parse(f.savedAt)<Date.parse(b.deadlineAt);
 const complete=valid(full)&&full.average?.makulaboApplied===true&&full.local?.makulaboApplied===true;
 const final=complete?full:valid(fallback)?fallback:null;
 if(!final){missingFinal.count++;continue;}
 const models=[m.averageMorning,m.localMorning,final.average,final.local];
 const rules=models.map((p,i)=>{if(!p||p.capturedAt!==(i<2?m.capturedAt:b.capturedAt)||(i>=2&&p.morningCapturedAt!==m.capturedAt))return null;const matches=[0,18].filter(bonus=>{const q=rankTrifectaCandidates(p.rankedScores,bonus);return q.ready&&JSON.stringify(q.main)===JSON.stringify(p.main)&&JSON.stringify(q.upset)===JSON.stringify(p.upset);});if(!matches.length||(p.firstPlaceBonus!==undefined&&!matches.includes(p.firstPlaceBonus)))return null;const bonus=p.firstPlaceBonus??(matches.length===1?matches[0]:null);return bonus===18?'bonus18':bonus===0?'legacy':'ambiguous';});
 if(rules.some(x=>!x))continue;
 count++;
 const group=complete?'complete':'fallback';groups[group]++;
 const sets=models.map(p=>new Set([...p.main,...p.upset].map(x=>x.join('-'))));
 const entries=models.reduce((n,p)=>n+p.main.length+p.upset.length,0),unique=new Set(sets.flatMap(x=>[...x])).size;
 const pairs=[];
 for(let a=0;a<sets.length;a++)for(let b=a+1;b<sets.length;b++)pairs.push({a:names[a],b:names[b],shared:[...sets[a]].filter(x=>sets[b].has(x)).length});
 overlapTotals.entries+=entries;overlapTotals.unique+=unique;overlapTotals.duplicates+=entries-unique;
 details.push({venue:m.venue,race:m.race,group,actual,rules:Object.fromEntries(names.map((n,i)=>[n,rules[i]])),savedAt:final.savedAt,overlap:{entries,unique,duplicates:entries-unique,pairs}});
 models.forEach((p,i)=>{const t=totals[names[i]],hit=a=>a.some(x=>x.join('-')===actual),main=hit(p.main),upset=hit(p.upset);const rt=ruleTotals[rules[i]][names[i]];rt.matched++;for(const target of [t,groupTotals[group][names[i]],rt]){target.main+=Number(main);target.upset+=Number(upset);target.either+=Number(main||upset);}});
 }
 for(const t of Object.values(totals))t.rates=Object.fromEntries(['main','upset','either'].map(k=>[k,count?t[k]/count:null]));
 for(const g of Object.keys(groups))for(const t of Object.values(groupTotals[g]))t.rates=Object.fromEntries(['main','upset','either'].map(k=>[k,groups[g]?t[k]/groups[g]:null]));
 for(const group of Object.values(ruleTotals))for(const t of Object.values(group))t.rates=Object.fromEntries(['main','upset','either'].map(k=>[k,t.matched?t[k]/t.matched:null]));
 return reply(request,{date,matched:count,totals,ruleTotals,groups,groupTotals,overlapTotals,missingFinal:missingFinal.count,details,note:'Paired comparison of stored predeadline snapshots; complete and fallback counts reported separately.'});
}
if(u.pathname==='/api/research/before-prediction-comparison'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const [morning,before,result]=await Promise.all(['morning:','before-archive:v1:','result-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
 const audit=summarizeBeforeArchive(date,before,result);
 const matched=new Map(audit.records.map(x=>[x.venue+':'+x.race,x]));
 const rows=[],totals={matched:0,morningMain:0,morningUpset:0,beforeMain:0,beforeUpset:0};
 for(const m of morning?.records||[]){
  if(!validSavedMorningRecord(m,date))continue;
  const id=m.venue+':'+m.race,b=before?.records?.[id],p=b?.researchPrediction;
  const valid=p?.status==='provisional_not_calibrated'&&p.morningCapturedAt===m.capturedAt&&p.capturedAt===b.capturedAt&&b.date===date&&b.venue===m.venue&&b.race===m.race&&Date.parse(b.capturedAt)>Date.parse(m.capturedAt)&&Date.parse(b.capturedAt)<Date.parse(b.deadlineAt)&&Date.parse(b.deadlineAt)-Date.parse(b.capturedAt)<=900000;
  const identifySaved=p=>{if(!p)return null;const matches=[0,18].filter(bonus=>{const q=rankTrifectaCandidates(p.rankedScores,bonus);return q.ready&&JSON.stringify(q.main)===JSON.stringify(p.main)&&JSON.stringify(q.upset)===JSON.stringify(p.upset);});if(p.firstPlaceBonus!==undefined&&!matches.includes(p.firstPlaceBonus))return null;return matches.length?{...p,ready:true,verifiedFirstPlaceBonus:p.firstPlaceBonus??(matches.length===1?matches[0]:null)}:null;};
  const baseline= m.averageMorning?.capturedAt===m.capturedAt?identifySaved(m.averageMorning):null,updated=valid?identifySaved(p):null;
  const ready=updated?.ready===true;
  const closed=Date.now()>=Date.parse(b?.deadlineAt||m.deadlineAt);
  const row={venue:m.venue,race:m.race,deadlineAt:b?.deadlineAt||m.deadlineAt,status:closed?'closed':ready?'updated':'morning_only',morning:baseline,before:ready?updated:null,weather:b?.weather||null};
  const actual=matched.get(id)?.finishOrder?.slice(0,3).join('-');
  if(actual&&ready&&baseline?.ready){
   const hit=picks=>picks.some(x=>x.join('-')===actual);
   row.hits={morningMain:hit(baseline.main),morningUpset:hit(baseline.upset),beforeMain:hit(updated.main),beforeUpset:hit(updated.upset)};
   totals.matched++;for(const k of Object.keys(row.hits))totals[k]+=Number(row.hits[k]);
  }
  rows.push(row);
 }
 return reply(request,{date,totals,rows,note:'Paired comparison of saved original tickets only; missing or inconsistent tickets excluded. verifiedFirstPlaceBonus null means ambiguous legacy/new identity. Weather is observation only.'});
}
if(u.pathname==='/api/research/scheduler-health'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const modes=['morning','before','result'];
 try{
  const raw=await Promise.all(modes.map(mode=>env.MORNING_KV.get('scheduler-health:v1:'+mode+':'+date)));
  return reply(request,{date,modes:Object.fromEntries(modes.map((mode,i)=>[mode,raw[i]?JSON.parse(raw[i]):null])),note:'Latest completed execution attempt for each mode; an in-progress invocation is not written to KV. Finished does not imply data collection succeeded.'});
 }catch(error){console.error('scheduler_health_read_failed',date,error?.name||'Error',String(error?.message||error));return reply(request,{date,status:'archive_read_failed',error:'Storage read failed'},503);}
}
if(u.pathname==='/api/research/boat-one-outer'){
 const date=u.searchParams.get('date')||'';
 if(request.method!=='GET'||!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid request'},400);
 if(!env?.MORNING_KV)return reply(request,{error:'Storage unavailable'},503);
 const [before,result]=await Promise.all(['before-archive:v1:','result-archive:v1:'].map(async k=>JSON.parse(await env.MORNING_KV.get(k+date)||'null')));
 const audit=summarizeBeforeArchive(date,before,result);
 return reply(request,{date,...summarizeBoatOneOuter(audit.records)});
}
if(u.pathname==='/api/research/morning-boat-one-audit'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 const parsed=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10).replace(/-/g,'')!==date)return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 try{
  const [m,f]=await Promise.all(['morning:','result-archive:v1:'].map(k=>env.MORNING_KV.get(k+date)));
  return reply(request,summarizeMorningBoatOne(date,JSON.parse(m||'null'),JSON.parse(f||'null')));
 }catch(e){return reply(request,{date,status:'archive_read_failed'},503);}
}
if(u.pathname==='/api/research/archive-inventory'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 const parsed=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10).replace(/-/g,'')!==date)return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const keys=['morning:','before-archive:v1:','result-archive:v1:'];
 try{
  const raw=await Promise.all(keys.map(k=>env.MORNING_KV.get(k+date)));
  const values=raw.map(x=>{if(!x)return null;const d=JSON.parse(x);if(d?.date!==date)throw Error('archive date mismatch');return d;});
  return reply(request,buildArchiveInventory(date,...values));
 }catch(e){return reply(request,{date,status:'archive_read_failed',error:String(e?.message||e).slice(0,120)},503);}
}
if(u.pathname==='/api/research/archive-quality'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const keys=['morning:','before-archive:v1:','result-archive:v1:','rank-audit:v1:','before-audit:v1:'];
 const raw=await Promise.all(keys.map(key=>env.MORNING_KV.get(key+date)));
 const data=raw.map(value=>{try{const x=JSON.parse(value||'null');return x?.date===date?x:null;}catch{return null;}});
 const [morning,before,result,rankAudit,beforeAudit]=data;
 const venues=new Set([morning,before,result].flatMap(x=>Array.isArray(x?.venues)?x.venues:[]).filter(v=>Number.isInteger(v)&&v>=1&&v<=24));
 const expected=venues.size?venues.size*12:null;
 const validId=x=>x?.date===date&&Number.isInteger(x.venue)&&x.venue>=1&&x.venue<=24&&Number.isInteger(x.race)&&x.race>=1&&x.race<=12;
 const count=rows=>new Set(rows.filter(validId).map(x=>x.venue+':'+x.race)).size;
 const values=x=>Object.values(x?.records||{});
 const m=Array.isArray(morning?.records)?morning.records:[],b=values(before),f=values(result);
 const verifiedFinish=x=>x?.verified===true&&Array.isArray(x.finishOrder)&&x.finishOrder.length===6&&new Set(x.finishOrder).size===6&&x.finishOrder.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 const validTime=x=>{const c=Date.parse(x?.capturedAt||''),d=Date.parse(x?.deadlineAt||'');return Number.isFinite(c)&&Number.isFinite(d)&&c<d;};
 return reply(request,{date,expected,expectedBasis:'scheduled venue slots; cancellations and unavailable races are not classified',archivesPresent:Object.fromEntries(keys.map((key,i)=>[key,!!data[i]])),morning:{unique:count(m),preDeadline:count(m.filter(validTime)),invalidOrDuplicate:m.length-count(m)},before:{unique:count(b),preDeadline:count(b.filter(validTime)),invalidOrDuplicate:b.length-count(b)},results:{verified:count(f.filter(verifiedFinish)),invalidOrDuplicate:f.length-count(f)},matched:{morning:rankAudit?.matched??null,before:beforeAudit?.matched??null},note:'Coverage diagnostics only; missing records are not losses. No model changes.'});
}
if(u.pathname==='/api/research/before-audit'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('before-audit:v1:'+date);
 if(!raw)return reply(request,{date,status:'not_available'},404);
 return reply(request,JSON.parse(raw));
}
if(u.pathname==='/api/research/result-archive'){
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'';
 if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid date'},400);
 if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured'},503);
 const raw=await env.MORNING_KV.get('result-archive:v1:'+date);
 if(!raw)return reply(request,{date,status:'not_available',verifiedCount:0},404);
 const state=JSON.parse(raw);
 return reply(request,{...state,note:'Verified six-boat finish orders only. Unverified races are not losses or proof of cancellation.'});
}

if (u.pathname === '/api/morning/snapshot') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid YYYYMMDD date'},400);
  if(!env?.MORNING_KV)return reply(request,{date,status:'not_configured',message:'Scheduled storage is not configured'},503);
  let saved,state;
  try{saved=await env.MORNING_KV.get('morning:'+date);if(saved)state=JSON.parse(saved);}catch(error){console.error('morning_snapshot_read_failed',date,String(error?.message||error));return reply(request,{date,status:'archive_read_failed',message:'保存データにアクセスできません。利用上限または一時的な障害の可能性があります。保存の有無は未確認です。'},503);}
  if(!saved)return reply(request,{date,status:'not_available',message:'No saved morning snapshot'},404);
  const records=Array.isArray(state.records)?state.records:[];
  const evidenceValid=row=>row?.collectionPhase!=='outside_morning_window'&&validSavedMorningRecord(row,date);
  const completion=verifiedMorningCompletion(state,date);
  const verifiedEvidence=records.filter(evidenceValid).length;
  // Use archived pre-deadline predictions for a read-only, independently verified view.
  // Retain legacy category lists unchanged in KV; never invent missing prediction evidence.
  const legacyCandidates=['main','upset','chaos'].flatMap(k=>Array.isArray(state.categories?.[k])?state.categories[k]:[]);
  const verifiedSourceRecords=records.filter(evidenceValid);
  const derivedCategories=buildVerifiedMorningCategories(verifiedSourceRecords,date);
  const derivedCandidates=['main','upset','chaos'].flatMap(k=>derivedCategories[k]);
  const legacyNeedsVerification=legacyCandidates.some(p=>!p?.capturedAt||!p?.deadlineAt||!Array.isArray(p.predictedOrder)||!Array.isArray(p.rankedScores));
  const rankedCandidates=legacyNeedsVerification?derivedCandidates:legacyCandidates;
  const validCandidate=x=>{const row=records.find(y=>y.venue===x?.venue&&y.race===x?.race);return !!(row&&evidenceValid(row)&&x.date===date&&x.capturedAt===row.capturedAt&&x.deadlineAt===row.deadlineAt&&morningRankingEvidenceMatches(x,row));};
  const verifiedCategories=Object.fromEntries(['main','upset','chaos'].map(k=>[k,(legacyNeedsVerification?derivedCategories[k]:(Array.isArray(state.categories?.[k])?state.categories[k]:[])).filter(validCandidate)]));
  const validCandidateCount=Object.values(verifiedCategories).reduce((n,rows)=>n+rows.length,0);
  // Read-only linkage for legacy lists. Identity alone is not prediction evidence.
  const candidateLinks=rankedCandidates.map(pick=>{
    const matches=records.filter(row=>row.date===date&&row.venue===pick.venue&&row.race===pick.race);
    const row=matches.length===1?matches[0]:null;
    const missing=['date','capturedAt','deadlineAt','predictedOrder','rankedScores'].filter(k=>pick[k]==null);
    const rankingSource=row?morningRankingSource(row,pick.rankingMethod):null;const mismatch=row?['date','capturedAt','deadlineAt','predictedOrder','rankedScores'].filter(k=>pick[k]!=null&&JSON.stringify(pick[k])!==JSON.stringify(k==='rankedScores'?rankingSource?.rankedScores?.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>({boat:x.boat,score:x.score})):k==='predictedOrder'?rankingSource?.predictedOrder:row[k])):[];
    return {date,venue:pick.venue,race:pick.race,category:pick.category??null,rankingMethod:pick.rankingMethod??'legacy',identityMatched:!!row,matchingRows:matches.length,missing,mismatch,originalRowVerified:!!row&&evidenceValid(row),originalTicketsPresent:!!row&&row.averageMorning?.ready===true&&row.averageMorning.capturedAt===row.capturedAt,linkedOriginal:row&&evidenceValid(row)&&rankingSource?{capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,predictedOrder:rankingSource.predictedOrder,rankedScores:rankingSource.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat).map(x=>({boat:x.boat,score:x.score})),averageMorning:row.averageMorning??null,localMorning:row.localMorning??null,morningNew:validMorningNewPrediction(row)?row.morningNew:null,linkType:'identity_only_not_category_evidence'}:null,categoryVerified:!!row&&validCandidate(pick)&&mismatch.length===0};
  });
  let resultArchive=null;try{resultArchive=JSON.parse(await env.MORNING_KV.get('result-archive:v1:'+date)||'null');}catch{}
  const researchSelection=axisResearchRaceSelection(verifiedSourceRecords,date,resultArchive);
  const morningG2=axisG2MorningRows(verifiedSourceRecords,date,resultArchive);
  const displayDeadlines={};
  const timetableVenues=[...new Set(rankedCandidates.map(x=>x.venue).filter(v=>Number.isInteger(v)&&v>=1&&v<=24))];
  const requestedVenue=Number(u.searchParams.get('deadlineVenue'));
  const refreshRequested=u.searchParams.get('refreshDeadlines')==='1';
  const scopedTimetableVenues=refreshRequested&&u.searchParams.get('scope')==='venue'&&timetableVenues.includes(requestedVenue)?[requestedVenue]:timetableVenues;
  await Promise.all((context===axisAccessInternal&&u.searchParams.get('memberCompact')==='1'&&!refreshRequested?[]:scopedTimetableVenues).map(async venue=>{
    const key='display-timetable:v1:'+date+':'+venue;
    try{
      const saved=JSON.parse(await env.MORNING_KV.get(key)||'null');
      if(saved?.date===date&&saved.venue===venue&&Array.isArray(saved.times)&&saved.times.length===12&&saved.times.every((t,i)=>Number.isFinite(Date.parse(t))&&jstDateFromUtc(new Date(t))===date&&(i===0||Date.parse(t)>Date.parse(saved.times[i-1]))))saved.times.forEach((t,i)=>{displayDeadlines[venue+':'+(i+1)]=t;});
    }catch{}
    if(u.searchParams.get('refreshDeadlines')!=='1'||requestedVenue!==venue)return;
    for(let attempt=0;attempt<2;attempt++)try{
      const source='https://www.boatrace.jp/owpc/pc/race/racelist?rno=1&jcd='+String(venue).padStart(2,'0')+'&hd='+date;
      const response=await fetch(source,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(15000)});
      if(!response.ok)continue;
      const html=await response.text();if(html.length>1000000)continue;
      const times=Array.from({length:12},(_,i)=>extractOfficialRaceDeadline(html,date,i+1));
      if(times.some(t=>!t)||times.some((t,i)=>i>0&&Date.parse(t)<=Date.parse(times[i-1])))continue;
      times.forEach((t,i)=>{displayDeadlines[venue+':'+(i+1)]=t;});
      try{await env.MORNING_KV.put(key,JSON.stringify({date,venue,times,source,checkedAt:new Date().toISOString()}),{expirationTtl:604800});}catch{}
      break;
    }catch{}
  }));
  const raceStatuses={};
  for(const pick of rankedCandidates){
    if(refreshRequested&&u.searchParams.get('scope')==='venue'&&timetableVenues.includes(requestedVenue)&&pick.venue!==requestedVenue)continue;
    const id=pick.venue+':'+pick.race,row=records.find(y=>y.venue===pick.venue&&y.race===pick.race);
    const deadline=Date.parse(row?.deadlineAt||'');
    const conflict=records.some(y=>y.venue===pick.venue&&y.race!==pick.race&&Number.isFinite(Date.parse(y.deadlineAt))&&(y.race-pick.race)*(Date.parse(y.deadlineAt)-deadline)<=0);
    const archivedDeadline=Number.isFinite(deadline)&&!conflict?row.deadlineAt:null;
    const deadlineAt=displayDeadlines[id]||archivedDeadline;
    const displayDeadline=Date.parse(deadlineAt||'');
    let status=deadlineAt&&Date.now()<displayDeadline?'upcoming':'pending';
    const result=resultArchive?.records?.[id],order=result?.finishOrder,useNew=validMorningNewPrediction(row),p=useNew?row.morningNew:row?.averageMorning;
    const savedTicketMatches=useNew?(!pick.morningNew||JSON.stringify(pick.morningNew)===JSON.stringify(p)):(!pick.averageMorning||JSON.stringify(pick.averageMorning)===JSON.stringify(p));
    const validPicks=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
    if(archivedDeadline&&deadlineAt===archivedDeadline&&Date.now()>=deadline&&validCandidate(pick)&&savedTicketMatches&&p?.ready===true&&p.capturedAt===row.capturedAt&&validPicks(p.main,useNew?10:6)&&validPicks(p.upset,useNew?4:6)&&result?.verified===true&&result.date===date&&result.venue===pick.venue&&result.race===pick.race&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)){
      status=[...p.main,...p.upset].some(t=>t.every((n,i)=>n===order[i]))?'hit':'miss';
    }
    const exclusion=resultArchive?.date===date?resultArchive.exclusions?.[id]:null;
    const closed=Number.isFinite(displayDeadline)&&Date.now()>=displayDeadline;
    const identity=x=>x?.date===date&&x.venue===pick.venue&&x.race===pick.race;
    const excluded=closed&&(identity(exclusion)||(identity(result)&&result.refundStatus==='yes'));
    if(excluded)status='excluded';
    const settlement=closed?(excluded?(identity(exclusion)?exclusion:result):(identity(result)&&result.verified===true?result:null)):null;
    const finish=settlement?.finishOrder;
    const actual=Array.isArray(finish)&&finish.length===6&&new Set(finish).size===6&&finish.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?finish.slice(0,3).join('-'):excluded?excludedDisplayOrder(settlement,date,pick.venue,pick.race):null;
    const officialPayout=settlement?.payouts?.length===1?settlement.payouts[0]:null;
    const payout=officialPayout&&Number.isSafeInteger(officialPayout.yen)&&officialPayout.yen>0&&(!actual||officialPayout.combination===actual)?officialPayout.yen:null;
    const exclusionReason=excluded?(settlement?.refundStatus==='yes'?'返還':(settlement?.boats||[]).map(x=>x.status).filter(Boolean).join('、')||'集計対象外'):null;
    raceStatuses[id]={deadlineAt,status,actual,payout,exclusionReason,predictionMethod:useNew?'morning_new_10_4':'legacy_6_6',deadlineSource:displayDeadlines[id]?'official_retrieved_schedule':archivedDeadline?'archived':'unverified',reason:status==='pending'?(!deadlineAt?'deadline_unverified':!validCandidate(pick)?'prediction_evidence_missing':!result?.verified?'result_pending':'comparison_unverified'):null};
  }

  // Read-only diagnostics; never repair historical evidence by inference.
  const diagnosticCounts={};
  const count=(key)=>{diagnosticCounts[key]=(diagnosticCounts[key]||0)+1;};
  for(const link of candidateLinks){
    if(link.categoryVerified)continue;
    if(!link.identityMatched)count('candidate_identity_missing_or_duplicate');
    if(!link.originalRowVerified)count('candidate_original_unverified');
    for(const key of link.missing)count('candidate_missing_'+key);
    for(const key of link.mismatch)count('candidate_mismatch_'+key);
  }
  for(const row of (Array.isArray(state.invalidMorningRecords)?state.invalidMorningRecords:[])){
    const c=Date.parse(row?.capturedAt||''),d=Date.parse(row?.deadlineAt||'');
    if(row?.quarantineReason)count('quarantine_'+row.quarantineReason);
    if(!Number.isFinite(c))count('quarantine_missing_capture');
    if(!Number.isFinite(d))count('quarantine_missing_deadline');
    if(Number.isFinite(c)&&Number.isFinite(d)&&c>=d)count('quarantine_late_capture');
    if(!Array.isArray(row?.predictedOrder)||row.predictedOrder.length!==6)count('quarantine_missing_order');
    if(!Array.isArray(row?.rankedScores)||row.rankedScores.length!==6)count('quarantine_missing_scores');
    if(row?.officialVerified!==true||row?.statsVerified!==true)count('quarantine_unverified_source');
    if(!validSavedMorningRecord(row,date))count('quarantine_invalid_record');
  }
  // Legacy candidates remain immutable. Report missing evidence separately from mismatches.
  const candidateEvidenceIssues={missingRecord:0,missingFields:0,mismatch:0};
  for(const pick of rankedCandidates){
    if(validCandidate(pick))continue;
    const row=records.find(y=>y.venue===pick?.venue&&y.race===pick?.race);
    if(!row)candidateEvidenceIssues.missingRecord++;
    else if(!pick.capturedAt||!pick.deadlineAt||!Array.isArray(pick.predictedOrder)||!Array.isArray(pick.rankedScores))candidateEvidenceIssues.missingFields++;
    else candidateEvidenceIssues.mismatch++;
  }

  let unifiedCoverage={status:'unavailable'};
  try{const recovery=JSON.parse(await env.MORNING_KV.get('morning-recovery:v1:'+date)||'null');unifiedCoverage=unifiedMorningCoverage(state,recovery,date);}catch(error){console.warn('unified_morning_coverage_failed',date,error?.name||'Error');}
  const boatOneAudit=summarizeMorningBoatOne(date,state,resultArchive);
  const boatOneDisplay=refreshRequested?[]:await boatOneSavedDisplay(date,boatOneAudit,resultArchive,env.MORNING_KV);
  const g2MorningView=refreshRequested?null:await axisG2MorningDisplaySelection(env.MORNING_KV,date,morningG2,{...verifiedCategories,...(researchSelection?{chaos:researchSelection.rows}: {})},boatOneDisplay);
  if(g2MorningView){const memberCompact=context===axisAccessInternal&&u.searchParams.get('memberCompact')==='1';const approved=!memberCompact||env.AXIS_MEMBER_DATA_APPROVED==='1'||(env.AXIS_MEMBER_MORNING_APPROVED==='1'&&env.AXIS_MEMBER_OFFICIAL_CARD_APPROVED==='1');Object.assign(g2MorningView,approved?await axisG2BeforeTenDisplay(env.MORNING_KV,date,verifiedSourceRecords,morningG2):{g2BeforeTenCoverage:{status:'approval_pending'}});if(approved)g2MorningView.g2Supplement=await axisG2SupplementView(env.MORNING_KV,date,g2MorningView);}
  return reply(request,{date,status:completion.status,completionAudit:completion,unifiedCoverage,collectionGaps:summarizeMorningCollectionGaps(state,date),evidence:{verifiedRecords:verifiedEvidence,unverifiedRecords:records.length-verifiedEvidence,quarantinedRecords:Array.isArray(state.invalidMorningRecords)?state.invalidMorningRecords.length:0,verifiedCandidates:validCandidateCount,unverifiedCandidates:rankedCandidates.length-validCandidateCount,candidateEvidenceIssues,diagnosticCounts,categoryEvidenceVersion:state.categoryEvidenceVersion||null,categoryViewSource:legacyNeedsVerification?'read_only_verified_archived_records':'saved_categories',legacyCandidateCount:legacyCandidates.length,categoryCandidateCounts:classifyDailyRaceCandidates(morningRankingRows(verifiedSourceRecords)).categoryCandidateCounts},updatedAt:state.updatedAt||null,venues:state.venues||[],
    completedVenues:completion.completedVenues,failedVenues:state.failedVenues||[],exhaustedVenues:state.exhaustedVenues||[],
    scheduleLastCheck:state.scheduleLastCheck||'unknown',
    verifiedRacesByVenue:completion.verifiedRacesByVenue,
    raceStatuses,researchSelection,morningG2,g2MorningView,candidateLinks,candidateLinkSummary:{total:candidateLinks.length,identityMatched:candidateLinks.filter(x=>x.identityMatched).length,originalTicketsPresent:candidateLinks.filter(x=>x.originalTicketsPresent).length,categoryVerified:candidateLinks.filter(x=>x.categoryVerified).length},categories:state.categories||{main:[],upset:[],chaos:[]},verifiedCategories,categoryCoverage:Object.fromEntries(Object.entries(verifiedCategories).map(([k,rows])=>[k,{verified:rows.length,target:20,shortfall:Math.max(0,20-rows.length)}])),boatOneRanking:Array.isArray(state.boatOneRanking)?state.boatOneRanking:[],boatOneRankedAt:state.boatOneRankedAt||null,boatOneAudit,boatOneDisplay,boatOneRankingMethod:'boat_one_score_margin_v1',boatOneRankingProbabilityVerified:false,eligible:(state.records||[]).length,
    provisional:true,method:'two_factor_morning_screening_unvalidated',modelVersion:'morning-rank-v1',retentionDays:365,calibrationStatus:'not_yet_calibrated',note:'Historical snapshots preserve baseline rankings; no automatic weight tuning until verified results are matched.'});
}

if (u.pathname === '/api/morning/venues') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  if(!/^20\d{6}$/.test(date))return reply(request,{error:'Invalid date; use YYYYMMDD'},400);
  // Each request verifies one venue only, so a slow official site cannot block all 24.
  const offset=Math.max(0,Math.min(23,Number(u.searchParams.get('offset')||0)||0));
  const venue=offset+1;
  let verified=false;
  try {
    const data=await fetchOfficialRacers(date,venue,1,{verificationOnly:true,fastVerification:true});
    verified=data?.verified===true;
  }catch{}
  return reply(request,{date,status:'partial_verified_race1_fallback',
    venues:verified?[venue]:[],venueCount:verified?1:0,
    nextOffset:offset<23?offset+1:null,checkedVenue:venue,
    completeScheduleVerified:false,forecastStatus:'not_generated',
    message:'公式1R出走表による逐次確認。未確認は非開催を意味しません。'});

}

// Connectivity-only diagnostics: do not treat HTTP success as verified race data.
if (u.pathname === '/api/official/source-diagnostics') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race')||1);
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)
    return reply(request,{error:'Invalid date, venue or race'},400);
  const urls=[
    ['pc_racelist','https://www.boatrace.jp/owpc/pc/race/racelist?rno='+race+'&jcd='+String(venue).padStart(2,'0')+'&hd='+date],
    ['pc_schedule','https://www.boatrace.jp/owpc/pc/race/index?hd='+date],
    ['sp_race','https://www.boatrace.jp/owsp/sp/race/index?hd='+date+'&jcd='+String(venue).padStart(2,'0')]
  ];
  const checks=[];
  for(const [source,url] of urls){
    const started=Date.now();
    try{
      const res=await fetch(url,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(4000)});
      const contentType=res.headers.get('content-type')||'';
      // Do not read the body; this endpoint tests reachability only.
      if(res.body)await res.body.cancel();
      checks.push({source,status:res.status,ok:res.ok,contentType:contentType.slice(0,90),elapsedMs:Date.now()-started});
    }catch(error){
      checks.push({source,ok:false,errorName:String(error?.name||'Error').slice(0,50),elapsedMs:Date.now()-started});
    }
  }
  return reply(request,{date,venue,race,checks,verified:false,note:'Connectivity diagnostics only. HTTP 200 does not verify six racers.'});
}
if (u.pathname === '/api/version') return reply(request,{app:'AXIS 6 preview',build:'20261202-axis6-access-branding-v23',sourceBranch:'fix-boat-score-2-syntax-20261115',features:['official-verified-venues','official-verified-races','six-racer-finish-rate-comparison','abort-obsolete-fetches','bounded-upstream-concurrency'],deployedAt:'not_reported'});

if (u.pathname === '/' || u.pathname === '/index.html') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const html = String.raw`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AXIS 6</title><meta name="theme-color" content="#0b1424"><meta name="application-name" content="AXIS 6"><link rel="manifest" href="/axis6.webmanifest"><link rel="icon" type="image/svg+xml" href="/axis6-icon.svg">
<style>body{font-family:system-ui,sans-serif;background:#0b1424;color:#e5f0ff;margin:0}main{max-width:720px;margin:auto;padding:18px}h1{font-size:1.65rem}section{background:#17253b;border-radius:14px;padding:18px;margin:14px 0;box-shadow:0 2px 9px #172a4212}label{display:block;margin:12px 0 4px;font-weight:600}input,select,button{font:inherit;padding:11px;border:1px solid #b6c4d3;border-radius:8px;max-width:100%;box-sizing:border-box}button{background:#1768a6;color:white;border:0;margin:12px 0;cursor:pointer}button:disabled{opacity:.5}a{color:#72c8ff}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}small{color:#a9bdd5}.warn{color:#a64a00}.table-hint{font-size:.85rem;color:#a9bdd5;margin:10px 0 4px}.comparison-scroll{display:block;width:100%;max-width:100%;box-sizing:border-box;overflow-x:scroll;overflow-y:hidden;touch-action:pan-x pan-y;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;border:1px solid #354760;border-radius:8px}.comparison-scroll #comparison{width:1800px!important;min-width:1800px!important;table-layout:auto}.comparison-controls{display:flex;gap:8px}.comparison-controls button{flex:1;margin:4px 0 8px;padding:10px;font-size:.9rem}.comparison-scroll th,.comparison-scroll td{white-space:nowrap;padding:9px 11px;border-bottom:1px solid #354760;text-align:left}.comparison-scroll th:first-child,.comparison-scroll td:first-child{position:sticky;left:0;background:#17253b;z-index:1;box-shadow:2px 0 3px #0b1424}.comparison-scroll th:first-child{z-index:2}.prediction-side-by-side{display:grid;grid-template-rows:auto;grid-auto-flow:column;grid-auto-columns:calc((100% - 8px)/2);gap:8px;align-items:start;max-width:100%;min-width:0;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x proximity;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}.prediction-side-by-side>.prediction-panel{scroll-snap-align:start;min-width:0}.prediction-side-by-side>#venueTraitsPanel{grid-column:auto}.prediction-side-by-side .prediction-panel h3{min-height:2.6em}.prediction-side-by-side #venueTraitsPanel h3{min-height:0}.prediction-panel [role=status]{min-width:0;overflow-wrap:anywhere}.prediction-side-by-side .prediction-compact{line-height:1.4}.prediction-side-by-side .prediction-panel:nth-child(3){border-color:#a18a46}.prediction-side-by-side .prediction-panel:nth-child(4){border-color:#a18a46}@media(max-width:759px){main{padding:8px}#racePanel{padding:10px}#previewTabs button{padding:7px 9px;margin:3px 0;font-size:12px}.prediction-panel{padding:7px 5px}}.prediction-side-by-side>.prediction-panel:nth-child(1){border-color:#4590c8}.prediction-side-by-side>.prediction-panel:nth-child(2){border-color:#4590c8}.prediction-side-by-side>#venueTraitsPanel{border-color:#64748b}.prediction-side-by-side #venueTraitsText{font-size:13px;line-height:1.6}.prediction-side-by-side #venueTraitsLink{display:block;font-size:12px;line-height:1.5;margin-top:10px}.prediction-panel{min-width:0;padding:7px 5px;border:1px solid #354760;border-radius:9px;box-sizing:border-box}.prediction-panel h3{font-size:clamp(12px,3.2vw,17px);line-height:1.3;margin:0 0 7px;overflow-wrap:anywhere}.prediction-panel pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:clamp(11px,2.9vw,15px);line-height:1.35;letter-spacing:-.025em}.prediction-panel details{font-size:12px;margin:0 0 6px}.prediction-panel details input,.prediction-panel details select{max-width:100%;box-sizing:border-box}.prediction-panel details button{font-size:12px;padding:6px}.prediction-panel .prediction-compact{font-variant-numeric:tabular-nums}.prediction-panel .prediction-full{margin-top:8px}@media(min-width:760px){main{max-width:960px}.prediction-side-by-side{gap:14px;grid-auto-columns:calc((100% - 14px)/2)}.prediction-panel{padding:14px}.prediction-panel pre{font-size:16px}}</style></head>
<body><main>${axisLegacyBrandHeader(true)}<p id="axisTrialTime" hidden role="status" style="color:#fbbf24"></p><script id="axisAccessClient">(function(){
const link=document.getElementById("axisAdminAccessLink"),out=document.getElementById("axisTrialTime"),main=document.querySelector("main");
let deadline=null,active=false,stopped=false,busy=false,notice=null,oldDisplay="",retryTimer=null,failures=0,verifiedRole=null;
function clearRetry(){if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null;}}
function restore(){if(!notice)return;notice.remove();notice=null;if(main)main.style.display=oldDisplay;}
function stop(message){if(stopped)return;stopped=true;clearRetry();restore();if(main){main.replaceChildren();const h=document.createElement("h1"),p=document.createElement("p"),a=document.createElement("a");h.textContent="AXIS 6 利用案内";p.textContent=message;a.href="/";a.textContent="利用権限を再確認";main.append(h,p,a);}}
function pause(){if(stopped)return;if(active&&!notice&&main){oldDisplay=main.style.display;main.style.display="none";notice=document.createElement("section");notice.setAttribute("role","status");notice.style.padding="24px";const h=document.createElement("h1"),p=document.createElement("p"),a=document.createElement("a");h.textContent="AXIS 6 認証再確認中";p.textContent="認証通信が一時的に不安定です。操作を停止し、自動で再確認しています。復旧しない場合は再読み込みしてください。";a.href="/";a.textContent="再読み込み・認証";notice.append(h,p,a);document.body.append(notice);}failures++;if(failures<=2&&retryTimer===null)retryTimer=setTimeout(()=>{retryTimer=null;void check();},failures*2000);}
function tick(){if(stopped||deadline===null)return;const ms=deadline-performance.now();if(ms<=0){stop("利用期限が終了しました。本登録は管理者へご相談ください。");return;}const seconds=Math.ceil(ms/1000),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;out.textContent="お試し残り時間 "+[h,m,s].map(v=>String(v).padStart(2,"0")).join(":");out.hidden=false;}
async function check(){if(busy||stopped)return;tick();if(stopped)return;busy=true;try{const r=await fetch("/api/access/session",{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000)});if(stopped)return;if(r.status===403){if(active)stop("利用権限がありません。利用期限・管理者設定をご確認ください。");return;}if(!r.ok||!(r.headers.get("content-type")||"").includes("application/json")){pause();return;}const d=await r.json();if(stopped)return;tick();if(stopped)return;if(d.authenticated!==true||!["admin","member"].includes(d.role)||(verifiedRole!==null&&verifiedRole!==d.role)){if(active)stop("利用権限がありません。");return;}if(d.expiresAt!==null&&(!Number.isSafeInteger(d.expiresAt)||!Number.isSafeInteger(d.serverNow))){pause();return;}deadline=d.expiresAt===null?null:performance.now()+Math.max(0,d.expiresAt-d.serverNow);tick();if(stopped)return;active=true;verifiedRole=d.role;failures=0;clearRetry();restore();link.hidden=d.role!=="admin";const common=document.getElementById("axisAdminCommonLink");if(common)common.hidden=d.role!=="admin"||location.hostname!=="boat-score-2-preview.saumh-sau-288.workers.dev";if(deadline===null)out.hidden=true;}catch{if(!stopped)pause();}finally{busy=false;}}
check();setInterval(tick,1000);setInterval(()=>{if(active||failures)check();},30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&(active||failures)){tick();check();}});})();</script><nav id="previewTabs" aria-label="表示切り替え" style="display:flex;gap:6px;flex-wrap:wrap;position:sticky;top:0;background:#0b1424;z-index:5"><button type="button" data-panel="racePanel" aria-pressed="true">レース・予想</button><button type="button" data-panel="makulaboPanel" aria-pressed="false" hidden style="display:none">画像取り込み</button><button type="button" data-panel="historyPanel" aria-pressed="false" hidden style="display:none">結果比較</button><button type="button" data-panel="morningRankingSection" aria-pressed="false">朝8時一覧</button><button type="button" data-panel="researchPanel" aria-pressed="false">研究資料</button></nav><section id="racePanel"><h2>開催場・レースをまとめて選択</h2><label for="day">開催日</label><input type="date" id="day"><button type="button" id="officialScheduleLink">選択日の公式開催一覧を確認</button><script>document.getElementById("officialScheduleLink").addEventListener("click",function(){const d=document.getElementById("day").value;if(d)window.open("https://www.boatrace.jp/owpc/pc/race/index?hd="+d.replace(/-/g,""),"_blank","noopener");});</script><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.55fr);gap:8px;align-items:start"><div style="min-width:0"><label for="venue">競艇場</label>${axisLegacyRaceSelect('venue')}</div>${axisLegacyVenueRatePanel(false)}</div><label for="race">レース</label>${axisLegacyRaceSelect('race')}<button id="load">選択したレースの公式データを取得</button><button id="predictSelected">このレースを予想（本命6点・穴6点）</button><details id="beforeinfoDetails"><summary>直前情報の公式照合（展示・ST・進入・風）</summary><p>公式照合できた値だけを表示します。未確認項目は予想に加点しません。</p><button type="button" id="checkBeforeinfo">選択レースの直前情報を確認</button></details><pre id="beforeinfoStatus" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere">直前情報：未取得。開催場・レースを選択してください。</pre><section id="manualEntryPanel" style="margin:12px 0;padding:8px;border:1px solid #64748b;border-radius:8px"><strong>進入・S/D手動設定</strong><p style="font-size:12px">横ドラッグ、または2艇をタップして交換。S/D未確認は未選択のまま保存できます。黄色欄左右に反映します。</p><div id="manualEntryGrid" style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px"></div><p id="manualEntryStatus"></p><button type="button" id="manualEntryReset">初期配置に戻す</button><button type="button" id="manualEntryApply">予想に反映</button><p id="manualEntrySaveStatus" role="status"></p></section><script>(function(){const grid=document.getElementById('manualEntryGrid'),status=document.getElementById('manualEntryStatus');let boats=[1,2,3,4,5,6],sd=[null,null,null,null,null,null],selected=-1;const colors=['#eee','#222','#dc2626','#2563eb','#eab308','#16a34a'];function reset(){boats=[1,2,3,4,5,6];sd=[null,null,null,null,null,null];selected=-1;render();}function render(){grid.replaceChildren();boats.forEach((boat,i)=>{const col=document.createElement('div');col.style.minWidth='0';const label=document.createElement('small');label.textContent=(i+1)+'コース';const b=document.createElement('button');b.type='button';b.dataset.entryIndex=String(i);b.textContent=boat;b.style.cssText='width:100%;padding:12px 0;touch-action:none;background:'+colors[boat-1]+';color:'+([1,5].includes(boat)?'#111':'#fff')+';outline:'+(selected===i?'3px solid #facc15':'none');let start=null;b.onpointerdown=e=>{start={x:e.clientX,y:e.clientY};b.setPointerCapture(e.pointerId);};b.onpointercancel=()=>{start=null;};b.onpointerup=e=>{if(!start||locked||busy)return;dirty=true;const moved=Math.abs(e.clientX-start.x)>12;start=null;if(moved){const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-entry-index]');if(target){const j=Number(target.dataset.entryIndex);const item=boats.splice(i,1)[0];boats.splice(j,0,item);}selected=-1;}else if(selected<0){selected=i;}else{[boats[i],boats[selected]]=[boats[selected],boats[i]];selected=-1;}render();};col.append(label,b);for(const v of ['S','D']){const t=document.createElement('button');t.type='button';t.textContent=v;t.style.cssText='width:100%;padding:6px 0;opacity:'+(sd[i]===v?'1':'.45');t.onclick=()=>{if(locked||busy)return;dirty=true;sd[i]=sd[i]===v?null:v;render();};col.append(t);}grid.append(col);});const styles=sd.map(v=>v==='S'||v==='D'?v:null);let kadoStatus='course_unverified';const verifiedStyles=styles.every(Boolean);   const possible=Array.from({length:7},(_,i)=>i).filter(n=>styles.every((v,i)=>v===null||v===(i<n?'S':'D')));   const boundaries=possible.filter(n=>n>0&&n<6).map(n=>n+1);   let kadoCourse=0;   if(!possible.length)kadoStatus='conflicting_styles';   else if(verifiedStyles){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'verified':'no_kado';}   else if(possible.length===1){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'inferred_partial':'inferred_no_kado';}   else if(boundaries.length){kadoCourse=boundaries.slice().sort((a,b)=>Math.abs(a-4)-Math.abs(b-4)||a-b)[0];kadoStatus=styles.some(Boolean)?'provisional_partial':'provisional_course4';}   else kadoStatus='inferred_no_kado';const k=kadoCourse-1;const labels={verified:'確定',inferred_partial:'一部入力から推定',provisional_partial:'一部入力・暫定',provisional_course4:'S/D未確認・4コース暫定'};status.textContent='進入 '+boats.join('-')+' ／ '+(kadoStatus==='conflicting_styles'?'S/Dの並びを確認':kadoCourse?'角艇 '+boats[k]+'号艇（'+kadoCourse+'コース・'+labels[kadoStatus]+'）'+(k<5?' ／ 外隣 '+boats[k+1]+'号艇':''):kadoStatus==='inferred_no_kado'?'角艇なし（推定）':'角艇なし');setLocked(locked);}const apply=document.getElementById('manualEntryApply'),saveStatus=document.getElementById('manualEntrySaveStatus'),resetButton=document.getElementById('manualEntryReset');
let generation=0,locked=true,deadline=NaN,dirty=false,busy=false,expectedRevision=null;
const key=()=>['day','venue','race'].map(id=>document.getElementById(id).value).join(':');
function params(){return new URLSearchParams({date:document.getElementById('day').value.replaceAll('-',''),venue:document.getElementById('venue').value,race:document.getElementById('race').value});}
function setLocked(value){locked=value;apply.disabled=value||busy;resetButton.disabled=value||busy;for(const b of grid.querySelectorAll('button'))b.disabled=value||busy;}
window.addEventListener('boat-score-manual-state',e=>{const d=e.detail;if(!d)return;const p=params();if(d.date!==p.get('date')||Number(d.venue)!==Number(p.get('venue'))||Number(d.race)!==Number(p.get('race')))return;deadline=Date.parse(d.deadlineAt);if(!dirty&&!busy)expectedRevision=d.manualEntry?.revision??null;if(!dirty&&!busy){if(d.manualEntry){boats=d.manualEntry.boats.slice();sd=d.manualEntry.styles.slice();selected=-1;render();saveStatus.textContent=d.manualEntry.styles.some(Boolean)?'保存済みの手動設定／手動S/D反映済み':'保存済みの手動設定／手動S/D未反映・4コース角固定';}else if(d.yellowStart?.verified===true&&Array.isArray(d.yellowStart.rows)&&d.yellowStart.rows.length===6&&new Set(d.yellowStart.rows.map(x=>x.boat)).size===6&&new Set(d.yellowStart.rows.map(x=>x.course)).size===6&&d.yellowStart.rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)){const rows=d.yellowStart.rows.slice().sort((a,b)=>a.course-b.course);boats=rows.map(x=>x.boat);sd=Array(6).fill(null);selected=-1;render();saveStatus.textContent='手動S/D未反映・4コース角固定（公式展示進入）';}}setLocked(!Number.isFinite(Date.parse(d.deadlineAt))||Date.now()>=Date.parse(d.deadlineAt));if(!dirty&&!busy&&!d.manualEntry&&!d.yellowStart?.verified)saveStatus.textContent='手動S/D未反映・4コース角固定（枠順仮定）';if(locked)saveStatus.textContent+=' ／ 締切済みまたは締切未確認';});
apply.onclick=async()=>{if(locked||busy||Date.now()>=deadline)return;const g=++generation,k=key();busy=true;setLocked(locked);saveStatus.textContent='保存・再計算中';try{if(location.hostname==='axis6.saumh-sau-288.workers.dev'){const p=params();p.set('boats',boats.join('-'));p.set('styles',sd.map(x=>x||'?').join(''));saveStatus.textContent='個別の参考再計算中（共有保存なし）';const response=await fetch('/api/member/saved?'+p,{cache:'no-store',signal:AbortSignal.timeout(40000)});const d=await response.json();if(g!==generation||k!==key())return;if(d.reason==='manual_deadline_closed'||Date.now()>=deadline){setLocked(true);saveStatus.textContent='締切済み・変更不可';return;}if(!response.ok||d.ready!==true||d.reviewOnly!==true||d.manualApplied!==true||d.date!==p.get('date')||Number(d.venue)!==Number(p.get('venue'))||Number(d.race)!==Number(p.get('race')))throw Error('個別再計算を確認できません');const format=m=>Array.isArray(m?.main)&&Array.isArray(m?.upset)?'本命 '+m.main.map(x=>x.join('-')).join('、')+' ／ 穴 '+m.upset.map(x=>x.join('-')).join('、'):'未確認';dirty=false;saveStatus.style.whiteSpace='pre-wrap';saveStatus.textContent=['個別参考再計算・共有保存なし','通常：'+format(d.normal),'G方式＋直前：'+format(d.plus)].join(String.fromCharCode(10));return;}const response=await fetch('/api/morning/race-predictions?'+params(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({boats,styles:sd,expectedRevision})});const d=await response.json();if(g!==generation||k!==key())return;if(!response.ok)throw Error(d.error||'HTTP '+response.status);const revision=d.manualEntry?.revision;const ok=typeof revision==='string'&&revision.length>0&&d.yellowSnapshots?.length===2&&d.yellowSnapshots.every((x,i)=>x?.mode===i&&x.manualRevision===revision&&x.picks?.main?.length===10&&x.picks?.upset?.length===4&&d.yellowSaveStatuses?.[i]==='saved');if(!ok)throw Error('左右の保存を確認できません。再取得してください');dirty=false;busy=false;window.dispatchEvent(new CustomEvent('boat-score-manual-state',{detail:d}));const descriptions=d.yellowSnapshots.map((x,i)=>{const p=x.picks;return (i===0?'左':'右')+'：'+(p.kadoBoat?p.kadoBoat+'号艇角'+(p.kadoFollower?'・外隣'+p.kadoFollower+'号艇':''):'角艇なし／未確認')+(['provisional_course4','provisional_partial','inferred_partial','inferred_no_kado'].includes(p.kadoStatus)?'（暫定・推定）':'')+'／連動候補 '+(p.kadoCandidates?.length??(p.kadoCandidate?1:0))+'件';});morningBlueGeneration++;await renderSavedMorningBlue();if(g===generation&&k===key())saveStatus.textContent='左右の黄色欄を保存・再計算しました。'+(d.manualEntry.styles.some(Boolean)?'手動S/D反映済み／':'手動S/D未反映・4コース角固定／')+descriptions.join(' ／ ');}catch(e){if(g===generation&&k===key())saveStatus.textContent='反映できません：'+e.message;}finally{if(g===generation&&k===key()){busy=false;setLocked(locked);}}};
resetButton.onclick=()=>{if(!locked&&!busy){dirty=true;reset();}};for(const id of ['day','venue','race'])document.getElementById(id)?.addEventListener('change',()=>{generation++;dirty=false;busy=false;deadline=NaN;expectedRevision=null;reset();saveStatus.textContent='締切確認待ち';setLocked(true);});render();setLocked(true);setInterval(()=>{if(Number.isFinite(deadline)&&Date.now()>=deadline&&!locked){setLocked(true);saveStatus.textContent='締切済み・変更不可';}},1000);})();</script><p id="predictStatus" role="status">競艇場とレースを選択してください。</p><details><summary>予想に使用した情報・注意事項</summary><p id="predictionInputNotice" role="status" style="font-size:.9rem;line-height:1.5;color:#cbd5e1">予想は公式6艇・勝率・モーター成績による暫定評価です。選択レースの予想では、公式確認済みの展示タイムと数値の展示STが6艇分そろった場合に限り、小幅な補正を行います。展示STのF・L表示は、公式の選手平均STを照合できた場合だけ代用し、代用した艇を明示します。進入・チルト・風・波・直近50走データは予想点数に未反映です。取得状況は予想結果の「直前情報の反映」で確認してください。</p></details><p style="font-size:12px;color:#cbd5e1;margin:6px 0">個別予想の青枠：開催場・直前情報の取得条件に合う過去比較の参考表示（少数実績）。白枠：判定保留。文字色と予想点数は従来どおり。</p><section id="fixedResearchGPanel" style="padding:12px;margin:14px 0;border:2px solid #ffffff;border-radius:8px"><h2 style="font-size:17px;margin:0 0 6px">G方式（本命10点・穴4点）</h2><small>朝の保存評価点・着順別35/50/50・3位と4位の差5点以内の3着補正。直前・近況データ・手動S/Dは既存の黄色欄で反映。過去の検証値53.6%は将来の保証ではありません。</small><pre id="fixedResearchGOutput" style="white-space:pre-wrap;overflow-wrap:anywhere;color:#facc15" role="status">選択レースの保存予想を確認してください。</pre><button type="button" onclick="showFixedGDailySummary()" style="min-height:40px">G方式・日別保存／的中集計</button><pre id="fixedGDailySummary" style="white-space:pre-wrap;overflow-wrap:anywhere" role="status">集計はボタンで取得します。</pre><button type="button" onclick="showFixedGThreeDays()" style="min-height:44px">G方式・過去3日間比較</button><pre id="fixedGThreeDays" style="white-space:pre-wrap;overflow-wrap:anywhere" role="status">選択日の前3日間を集計します。</pre></section><div class="prediction-side-by-side" aria-label="予想と開催場特性の比較"><div class="prediction-panel" hidden style="display:none!important" aria-hidden="true"><h3>朝イチ保存予想<br>本命10点＋穴4点</h3><pre id="predictCompact" class="prediction-compact" role="status">予想を実行してください。</pre><details class="prediction-full"><summary>取得状況・詳細</summary><pre id="predictOutput"></pre></details></div><div id="individualGPlusPanel" class="prediction-panel" style="border:2px solid #ffffff;border-radius:8px;overflow-wrap:anywhere"><h3>G方式＋直前<br>直前情報・進入・展開予測</h3><div id="blueResearchGPlus" role="status" style="white-space:pre-wrap;color:#facc15">締切前の保存予想を確認してください。</div><small>本命10点＋穴4点。手動進入・S/Dは上部の反映ボタンから適用。</small></div><div class="prediction-panel" hidden style="display:none!important" aria-hidden="true"><h3>通常予想<br>直前・進入・ST・近況補正</h3><pre id="combinedCompact" class="prediction-compact" role="status">近況データと直前情報の照合待ち</pre><details><summary>風・進入予測を手動変更</summary><small>確認できた値だけ入力。手入力は公式確認済みとは扱いません。</small><label for="trialWind">風向（スタート方向に対して）</label><select id="trialWind"><option value="">未確認</option><option value="head">向かい風</option><option value="tail">追い風</option><option value="cross">横風</option><option value="calm">無風</option></select><label for="trialWindSpeed">風速（m/s）</label><input id="trialWindSpeed" type="number" min="0" max="30" step="0.1" placeholder="未確認"><label for="trialEntry">進入予測（内から順に6艇）</label><input id="trialEntry" inputmode="numeric" placeholder="例：123456" maxlength="11"><button type="button" id="trialApply">変更を試算に反映</button><button type="button" id="trialClear">入力をクリア</button><p id="trialStatus" role="status">未入力。入力は選択中のレースだけに適用します。</p></details><details class="prediction-full"><summary>反映条件・詳細</summary><pre id="combinedPredictionOutput">公式6艇・展示タイム・展示ST・直近50走データを照合後に表示します。未確認の場合は保留します。</pre></details></div><div class="prediction-panel" hidden style="display:none!important" aria-hidden="true"><h3>当地勝率<br>基礎予想</h3><div id="localBasePrediction" role="status">予想を実行してください。</div></div><div class="prediction-panel" hidden style="display:none!important" aria-hidden="true"><h3>当地勝率<br>直前＋近況データ</h3><div id="localCombinedPrediction" role="status">予想を実行してください。</div></div><aside id="venueTraitsPanel" class="prediction-panel" style="overflow-wrap:anywhere"><h3>開催場特性（参考）</h3><small>予想点数には未反映</small><p id="venueTraitsText" style="white-space:pre-wrap;margin:6px 0" aria-live="polite">開催場を選択してください。</p><a id="venueTraitsLink" href="https://www.boatrace.jp/owpc/pc/extra/data/index.html" target="_blank" rel="noopener noreferrer">公式コース別入着率・水面図</a></aside></div><section id="axisG2ComparisonPanel" style="min-width:0;max-width:100%;margin:14px 0;padding:10px;border:1px solid #64748b;border-radius:8px"><h2 style="font-size:17px">G2系比較（研究用）</h2><p style="font-size:12px">左右にスワイプ。保存済みG2を表示し、未実装の方式は保留します。</p><div id="axisG2ComparisonOutput" role="region" aria-label="G2系4方式横スクロール比較" tabindex="0" style="display:flex;gap:8px;overflow-x:auto;max-width:100%;scroll-snap-type:x proximity;min-width:0"></div></section><section id="familyPredictionPanel" style="padding:12px;margin:14px 0;border:1px solid #64748b;border-radius:8px"><h2 style="font-size:17px;margin:0 0 6px">3系統の重複比較（研究）</h2><small>左・左B・左Fを1系統、右・右B・右Fを1系統、Gを1系統。左右は内部2方式以上一致。系統間2一致・3一致を比較し、単独候補の補充はしません。締切前保存済みの元予想から計算します。</small><pre id="familyPredictionOutput" style="white-space:pre-wrap;overflow-wrap:anywhere;color:#facc15" role="status">選択レースの保存予想を確認してください。</pre></section><section id="scenarioPredictionPanel" style="padding:12px;margin:14px 0;border:1px solid #64748b"><h2 style="font-size:18px;margin:0 0 6px">展開指定予想（独立試算）</h2><small>全国＋当地勝率・モーター・照合済み直前情報・直近50走データ。既存の予想とは別に表示します。</small><p style="font-size:13px;margin:8px 0">艇番をタップして複数選択。未選択の着順は指定なし。同じ艇を異なる着順の候補に含めても、実際の組み合わせでは重複させません。</p><fieldset id="scenarioFirst" style="min-width:0;margin:10px 0;padding:5px;border:1px solid #52647c;border-radius:8px"><legend>1着 <span id="scenarioFirstSummary" style="font-size:12px;color:#a9bdd5">指定なし</span></legend><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px"><button type="button" data-boat="1" aria-label="1着 1号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#fff;color:#111;font-weight:700">1<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="2" aria-label="1着 2号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#222;color:#fff;font-weight:700">2<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="3" aria-label="1着 3号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#dc2626;color:#fff;font-weight:700">3<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="4" aria-label="1着 4号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#2563eb;color:#fff;font-weight:700">4<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="5" aria-label="1着 5号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#eab308;color:#111;font-weight:700">5<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="6" aria-label="1着 6号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#16a34a;color:#fff;font-weight:700">6<span style="display:block;font-size:11px" aria-hidden="true">□</span></button></div></fieldset><fieldset id="scenarioSecond" style="min-width:0;margin:10px 0;padding:5px;border:1px solid #52647c;border-radius:8px"><legend>2着 <span id="scenarioSecondSummary" style="font-size:12px;color:#a9bdd5">指定なし</span></legend><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px"><button type="button" data-boat="1" aria-label="2着 1号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#fff;color:#111;font-weight:700">1<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="2" aria-label="2着 2号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#222;color:#fff;font-weight:700">2<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="3" aria-label="2着 3号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#dc2626;color:#fff;font-weight:700">3<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="4" aria-label="2着 4号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#2563eb;color:#fff;font-weight:700">4<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="5" aria-label="2着 5号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#eab308;color:#111;font-weight:700">5<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="6" aria-label="2着 6号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#16a34a;color:#fff;font-weight:700">6<span style="display:block;font-size:11px" aria-hidden="true">□</span></button></div></fieldset><fieldset id="scenarioThird" style="min-width:0;margin:10px 0;padding:5px;border:1px solid #52647c;border-radius:8px"><legend>3着 <span id="scenarioThirdSummary" style="font-size:12px;color:#a9bdd5">指定なし</span></legend><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px"><button type="button" data-boat="1" aria-label="3着 1号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#fff;color:#111;font-weight:700">1<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="2" aria-label="3着 2号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#222;color:#fff;font-weight:700">2<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="3" aria-label="3着 3号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#dc2626;color:#fff;font-weight:700">3<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="4" aria-label="3着 4号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#2563eb;color:#fff;font-weight:700">4<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="5" aria-label="3着 5号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#eab308;color:#111;font-weight:700">5<span style="display:block;font-size:11px" aria-hidden="true">□</span></button><button type="button" data-boat="6" aria-label="3着 6号艇" aria-pressed="false" style="margin:0;min-height:44px;padding:4px 0;border:2px solid #64748b;background:#16a34a;color:#fff;font-weight:700">6<span style="display:block;font-size:11px" aria-hidden="true">□</span></button></div></fieldset><p id="scenarioCombinationCount" role="status" style="font-size:13px">条件内 120通り（指定なし）</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="runScenarioPrediction">指定条件で予想</button><button type="button" id="clearScenarioPrediction" style="background:#354760">指定解除</button></div><p id="scenarioPredictionStatus" role="status">着順を1つ以上指定してください。</p><div id="scenarioPredictionOutput" style="white-space:pre-wrap;overflow-wrap:anywhere" aria-live="polite"></div><section style="padding:8px;border:1px solid #64748b;margin:12px 0"><h3 style="font-size:15px;margin:0 0 6px">1号艇1着固定：着順別・隣接ST研究（比較用）</h3><small>11/24・25の探索結果による仮配点。現行展開指定予想とは独立。改善効果は未確認。</small><div id="scenarioCourseTrialOutput" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:8px">1着を1号艇だけに指定して比較できます。</div></section><details style="margin:8px 0"><summary>選手別コース成績（公式・研究用）</summary><div id="scenarioOfficialCourseStats" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere">予想実行後に表示します。</div><small>1～3着それぞれの回数／通常完走数。展示進入が未確認なら枠番を仮のコースとして表示。既存予想点数には未反映です。</small><h4>選手別着順補正の独立研究方式</h4><pre id="officialPositionTrialOutput" style="white-space:pre-wrap;overflow-wrap:anywhere">1号艇1着固定で比較できます。</pre><small>同コース全選手の成績を20走相当の事前分布として使用する仮補正。改善効果は未確認です。</small></details><details style="margin:8px 0"><summary>展開指定予想の研究記録（端末保存）</summary><p id="scenarioArchiveStatus" role="status">予想実行時に自動記録します。</p><small>締切前の公式応答時刻と端末記録時刻を区別。記録はこのブラウザー内のみで、サーバー認証済み予想履歴ではありません。</small><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="scenarioArchiveList">選択日の記録確認</button><button type="button" id="scenarioArchiveExport">選択日のJSON保存</button><button type="button" id="scenarioArchiveAudit">公式結果と照合・集計</button></div><p id="scenarioAuditStatus" role="status"></p><pre id="scenarioAuditOutput" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre><pre id="scenarioArchiveOutput" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details><small>指定した展開が成立する確率は未算出。風・波は未反映。研究方式の進入は展示コースのみです。</small></section><section><h2>AXIS TRACE</h2><p>直近50走・成績傾向分析</p><p>開催日・競艇場・レースを選び、自動検索できます。空白の着順回数は0、49走は49走として照合します。</p><button type="button" id="searchMakulaboInBoatScore">TRACEデータ自動取得</button><p id="makulaboSearchStatus" role="status"></p><div id="makulaboSearchResult"></div><p id="axisManualImportEntry" hidden><a id="openMakulaboForRace" href="/tools/makulabo-screenshot">画像で確認・手動取り込み</a></p><details id="recent50SourceInfo"><summary>データ出典・利用情報</summary><p style="font-size:12px">AXIS TRACEは機能名称です。データ出典：外部提供データ。提供元との提携を示すものではありません。公式出走表との照合状況は取得結果をご確認ください。</p></details></section><details><summary>12方式の詳細（必要な場合のみ開く）</summary><p>各方式の検証用予想。未確認データの方式は保留します。</p><button type="button" id="predictTwelveMethods">12方法を表示</button><p id="twelveMethodStatus" role="status">開催日・場・レースを選び、ボタンを押してください。</p><pre id="twelveMethodOutput" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details><details id="recent50CompareTab"><summary>AXIS TRACE反映：前後の点数・買い目比較（試算）</summary><p>6艇照合済みの場合のみ、直近50走の1着率から最大10点を加算して比較します。通常予想は変更しません。</p><pre id="recent50CompareOutput">予想実行後に表示します。</pre></details><details><summary>近況データ着順別ヒートマップ比較（試算）</summary><pre id="positionHeatmapOutput">近況データ取得後に予想を実行してください。</pre></details><details><summary>開催場の一括照合（任意・詳細）</summary><p><button id="schedule">開催場の一括照合（任意）</button></p><p id="scheduleStatus" role="status">公式出走表を確認できたレースだけ選択できます。</p><div id="scheduleOutput"></div><small>一括照合は参考情報です。開催の有無・出走表はレース取得時に公式確認し、未確認の情報は補いません。</small></details><p id="status" role="status"></p><p class="table-hint">選手比較表：横に指で動かすか、下の「右へ」「左へ」を押してください。</p><div class="comparison-controls"><button type="button" id="comparisonLeft">◀ 左へ</button><button type="button" id="comparisonRight">右へ ▶</button></div><div class="comparison-scroll" role="region" aria-label="出走選手の公式成績比較表（左右スクロール可能）" tabindex="0"><table id="comparison" style="border-collapse:collapse;width:max-content;min-width:100%;font-size:.84rem"><thead><tr><th>艇</th><th>選手名</th><th>登録番号</th><th>全国勝率</th><th>当地勝率</th><th>全国2連対率</th><th>全国3連対率</th><th>当地2連対率</th><th>当地3連対率</th><th>モーター</th><th>モーター2連対率</th><th>モーター3連対率</th><th>平均ST</th><th>展示タイム</th><th>展示ST</th><th>進入</th><th>チルト</th><th>TRACE（直近50走）</th></tr></thead><tbody id="comparisonBody"><tr><td colspan="18">レースを選んで「公式データを確認」を押してください</td></tr></tbody></table></div><small>選手の全国・当地2連対率／3連対率、モーター2連対率／3連対率を復元しました。公式照合できた場合のみ表示します。1着率・2着率・3着率の個別値はこの取得元からは未取得です。平均STは公式から個別に照合できた場合のみ表示します。直近50走データは未確認です。</small><h3>選手の入賞率比較（公式照合済みのみ）</h3><div id="finishRateSummary" role="status">レースを選んで公式データを確認してください。</div><details><summary>公式データの取得結果・診断ログ</summary><pre id="output"></pre></details><h3>出走選手・診断ポイント</h3><div id="racerPoints" role="status">公式データ確認後に表示します。未確認項目は加点しません。</div></section>
<section id="makulaboPanel" hidden><h2>近況データ画像取り込み</h2><p id="makulaboFrameStatus" role="status">レースを選択してから画像取り込みを開いてください。</p><button type="button" id="loadMakulaboFrame">選択レースの取り込み画面を開く</button><iframe id="makulaboFrame" title="近況データ画像取り込み" style="width:100%;height:75vh;border:0" hidden></iframe></section>

<section id="morningRankingSection" hidden><h2>朝8時の全国レース予想ランキング</h2><p>当日の開催場を一斉評価した暫定ランキングです。既存3分類と1号艇1着期待度の各20レース（最大80表示枠）。候補不足時は確認できた件数のみ表示します。分類間の重複あり。</p><p id="morningRankingStatus" role="status">朝8時の保存予想を確認しています…</p><div id="morningLinks" aria-label="朝8時の全国ランキングからレースを選択"></div><details id="morningRecoveryPanel"><summary>9時以降の補完予想（朝8時とは別集計）</summary><label for="recoveryDate">開催日</label><input type="date" id="recoveryDate"><button type="button" id="loadMorningRecovery">補完予想を確認</button><p id="recoveryStatus" role="status">未取得</p><div id="recoveryRows"></div><small>保存済みの補完予想のみ表示。照合前は白。朝8時のランキングには加えません。</small></details><details><summary>1号艇1着期待度20件の実績（研究）</summary><button type="button" id="loadBoatOneAudit">保存済み公式結果と照合</button><pre id="boatOneAuditOutput" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre><small>前日分の公式結果が自動保存された後に集計可能。未確認・締切後の順位は分母外。実測率であり将来の勝率ではありません。</small></details><small>公式6艇と基礎成績による朝の暫定評価です。直前展示・風・進入・直近50走データを加味した確定予想ではありません。的中率は未検証です。</small></section>
<details id="researchPanel" style="margin:16px 0" hidden><summary>開発・研究資料</summary><small>開発版 20261126-official-position-trial-v1 · <a href="/api/version" target="_blank" rel="noopener">公開バージョンを確認</a></small><section id="dailyArchiveInventory" style="margin:14px 0;padding:12px;border:1px solid #64748b;border-radius:10px"><h2 style="font-size:18px;margin:0 0 8px">日別の自動保存管理</h2><small>アプリの自動保存（サーバーKV）のみ。GitHubの研究用事後保存とは別集計です。</small><label for="inventoryDate">開催日</label><input type="date" id="inventoryDate"><button type="button" id="loadInventory">保存状況を確認・更新</button><p id="inventoryNotice" role="status">日付を選択して確認してください。</p><div id="inventorySummary"></div><details><summary>不足・未確認レースと理由</summary><div id="inventoryMissing" style="font-size:13px;overflow-wrap:anywhere"></div></details><small>未確認は欠場・中止・返還と断定しません。締切前に保存した情報と事後取得を混ぜません。</small></section><section id="archiveResearchStatus" style="margin:14px 0;padding:12px;border:1px solid #64748b;border-radius:10px"><h2>自動収集・分析状況</h2><label for="archiveResearchDate">集計終了日</label><input type="date" id="archiveResearchDate"><button type="button" id="loadArchiveResearch">保存済み分析を確認</button><p id="archiveResearchNotice" role="status">未取得</p><pre id="archiveResearchOutput" style="white-space:pre-wrap;overflow-wrap:anywhere">必要なときだけ取得します。</pre><small>評価順位と確定着順の統計です。自動学習・評価方式変更は未実装です。</small></section><section id="exclusionResearchStatus" aria-label="過去データ除外検証の状況" style="border:1px solid #64748b;border-radius:12px;padding:14px;margin:14px 0">
<h2 style="margin:0 0 8px;font-size:18px">1着・2着除外の研究状況（2026/11/23確認）</h2>
<p style="margin:4px 0 10px">過去3日分のうち検証可能な275レースを分析。レース後に再計算した評価点による研究結果です。</p>
<table style="width:100%;border-collapse:collapse;font-size:13px"><caption style="text-align:left;margin-bottom:5px">11/19・11/21で候補を選び、11/22の結果で照合</caption>
<thead><tr><th style="text-align:left">研究候補</th><th>対象</th><th>除外失敗</th></tr></thead>
<tbody><tr><td>評価6位・6号艇</td><td>1着</td><td>0/32</td></tr>
<tr><td>評価6位・6号艇</td><td>2着以内</td><td>0/32</td></tr>
<tr><td>評価5位・6号艇</td><td>1着</td><td>0/18</td></tr>
<tr><td>評価5位・4号艇</td><td>1着</td><td>0/17</td></tr>
<tr><td>評価6位・5号艇</td><td>1着</td><td>0/22</td></tr></tbody></table>
<p style="font-size:12px;margin:10px 0 0"><strong>研究用・自動除外なし。</strong> 事前に保存した予想による的中率ではありません。検証日は1日で、将来の入着を保証しません。実際の買い目や12方式の点数は変更しません。</p>
</section>
<section><details><summary>開発用：朝8時の全国事前評価・保存結果</summary><h2>朝8時の全国事前評価</h2><p>当日開催場の公式日程を先に確認します。予想・ランキングはデータ確認が完了するまで表示しません。</p><button id="morningSaved">朝8時のサーバー保存結果</button><details><summary>朝8時の手動確認・再集計（開発用）</summary><button id="morningCheck">選択日の開催場を確認</button><button id="morningVenue">選択場の12Rを事前評価</button><button id="morningNational">全国の開催候補を集計</button></details><p id="morningStatus" role="status">未確認</p><pre id="morningOutput"></pre><small>本命20R・穴20R・大荒れ20R・1号艇1着期待度20R／朝の新方式は本命10点・穴4点、過去の保存分は旧方式6点・6点。朝は展示・ST・S/D・風・直近50走を使用しない暫定予想です。</small></details></section>
</details></main><script>
function __name(target,value){return Object.defineProperty(target,'name',{value,configurable:true});}
(function(){
 const input=document.getElementById('recoveryDate'),button=document.getElementById('loadMorningRecovery'),status=document.getElementById('recoveryStatus'),out=document.getElementById('recoveryRows');
 if(!input||!button||!status||!out)return;
 input.value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 let controller=null;
 input.addEventListener('change',()=>{if(controller)controller.abort();button.disabled=false;out.replaceChildren();status.textContent='未取得';});
 button.addEventListener('click',async()=>{
  if(controller)controller.abort();const current=new AbortController();controller=current;
  const date=input.value.replace(/-/g,'');if(!/^20[0-9]{6}$/.test(date)){status.textContent='開催日を選択してください';return;}
  button.disabled=true;out.replaceChildren();status.textContent='取得中…';
  try{
   const response=await fetch('/api/research/morning-recovery?date='+date,{signal:current.signal,cache:'no-store'});
   if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();if(current.signal.aborted||controller!==current)return;
   if(data.date!==date||!Array.isArray(data.records)||!data.totals)throw Error('応答形式不正');
   const t=data.totals;status.textContent='保存 '+t.saved+'件 / 照合 '+t.matched+'件 / 的中 '+t.eitherHits+'件 / ハズレ '+t.misses+'件 / 未照合 '+t.pending+'件 / 的中率 '+(t.eitherRate==null?'未確定':t.eitherRate+'%');
   const time=value=>Number.isFinite(Date.parse(value))?new Date(Date.parse(value)+9*3600000).toISOString().slice(11,16):'未確認';
   const picks=items=>Array.isArray(items)?items.map(x=>Array.isArray(x)?x.join('-'):'').join(' / '):'未保存';
   for(const row of data.records){
    const box=document.createElement('details');box.style.margin='8px 0';
    const title=document.createElement('summary'),hit=row.hit&&(row.hit.main||row.hit.upset);
    title.style.color=row.hit?(hit?'#86efac':'#fca5a5'):'#fff';
    title.textContent='場 '+row.venue+' / '+row.race+'R　締切 '+time(row.deadlineAt)+'　'+(row.hit?(hit?'的中🎯':'ハズレ'):'照合前');
    const body=document.createElement('p');body.style.whiteSpace='pre-line';
    body.textContent=['取得 '+time(row.capturedAt),'本命：'+picks(row.main),'穴：'+picks(row.upset),'予想順位：'+(Array.isArray(row.predictedOrder)?row.predictedOrder.join('-'):'未保存')].join(String.fromCharCode(10));
    box.append(title,body);out.append(box);
   }
  }catch(error){if(!current.signal.aborted&&controller===current)status.textContent='補完予想を取得できません（'+error.message+'）。保存件数・的中率は未確認です。';}
  finally{if(controller===current)button.disabled=false;}
 });
})();
// Switch existing DOM panels without resetting selection, data, or issuing requests.
(function bindAdminTabs(document){
 const tabs=document.getElementById('previewTabs');
 if(!tabs)return;
 const entries=Array.from(tabs.querySelectorAll('button[data-panel]')).map(button=>({button,panel:document.getElementById(button.dataset.panel)})).filter(entry=>entry.panel);
 tabs.addEventListener('click',event=>{
  const target=event.target.closest('button[data-panel]');
  const selected=entries.find(entry=>entry.button===target);
  if(!selected)return;
  for(const {button,panel} of entries){
   const active=button===target;
   button.setAttribute('aria-pressed',String(active));
   button.style.background=active?'#1768a6':'#354760';
   panel.hidden=!active;
  }
  if(target.dataset.panel==='researchPanel')selected.panel.open=true;
 });
})(document);
(function(){
 const button=document.getElementById('loadBoatOneAudit'),out=document.getElementById('boatOneAuditOutput'),day=document.getElementById('day');
 let seq=0,controller=null;
 day.addEventListener('change',()=>{seq++;controller?.abort();controller=null;button.disabled=false;out.textContent='';});
 button.addEventListener('click',async()=>{
  controller?.abort();controller=new AbortController();const token=++seq,signal=controller.signal,date=day.value.replace(/-/g,'');
  const active=()=>token===seq&&!signal.aborted&&day.value.replace(/-/g,'')===date;
  button.disabled=true;out.textContent='保存済みの順位と公式結果を照合中…';
  try{
   const res=await fetch('/api/research/morning-boat-one-audit?date='+date,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])}),d=await res.json();
   if(!active())return;if(!res.ok||d.date!==date)throw Error(d.status||'HTTP '+res.status);
   if(!d.rankingPresent){out.textContent='この日の1号艇ランキングは保存されていません。過去分は再作成しません。';return;}
   const rate=(n,x)=>x?n+'/'+x+' ('+(100*n/x).toFixed(1)+'%)':'結果未確認';
   const lines=[date+' 研究実績','保存順位時刻：'+(d.rankedAt||'未確認'),'候補 '+d.selected+'R／確定 '+d.matched+'R','1号艇1着 '+rate(d.wins,d.matched),'他の事前評価レース '+rate(d.other.wins,d.other.matched),'未確定 '+d.pending+'R／証拠不足 '+d.excluded+'R',''];
   for(const r of d.details)lines.push(r.rank+'位 '+(r.venue||'?')+'場 '+(r.race||'?')+'R '+(r.status==='win'?'1号艇1着':r.status==='loss'?'1号艇以外1着':r.status==='result_unverified'?'結果未確認':'時刻・証拠不足')+' ／ 実着順：'+(r.finishOrder?r.finishOrder.slice(0,3).join('-'):'未確認')+' ／ 払戻金：'+(Number.isSafeInteger(r.payout)?r.payout.toLocaleString('ja-JP')+'円':'未取得'));
   out.textContent=lines.join('\n');
  }catch(e){if(active())out.textContent='照合失敗：'+String(e.message||e).slice(0,100);}
  finally{if(token===seq){button.disabled=false;controller=null;}}
 });
})();
document.getElementById('checkBeforeinfo').onclick=async function(){
 const v=document.getElementById('venue').value,r=document.getElementById('race').value;
 const date=document.getElementById('day').value.replace(/-/g,'');
 const output=document.getElementById('beforeinfoStatus');
 if(!v||!r||!/^20\d{6}$/.test(date)){output.textContent='開催日・競艇場・レースを選択してください。';return;}
 const requestedKey=date+':'+v+':'+r;
 this.disabled=true;output.textContent='公式の直前情報を照合中…';
 try{
  const response=await fetch('/api/official/beforeinfo?date='+date+'&venue='+v+'&race='+r,{signal:AbortSignal.timeout(18000)});
  const d=await response.json();
  if(!response.ok)throw Error(d.reason||'HTTP '+response.status);
  if(requestedKey!==document.getElementById('day').value.replace(/-/g,'')+':'+document.getElementById('venue').value+':'+document.getElementById('race').value){output.textContent='選択レースが変わりました。新しいレースで再確認してください。';return;}
  const lines=['公式直前情報（未確認項目は予想点数に反映しません）',
   '展示タイム: '+(d.exhibitionVerified?'公式確認済み':'未確認'),
   '展示ST・進入: '+(d.startVerified?'公式確認済み':'未確認'),
   '風・波: '+(d.weatherVerified?'公式確認済み':'未確認'),
   '風向: '+(d.windDirectionVerified?'公式確認済み':'未確認')];
  const show=v=>v===null||v===undefined||v===''?'未確認':String(v);
  if(d.exhibitionVerified){
   const entries=Array.isArray(d.exhibitionByBoat)?d.exhibitionByBoat:[];
   for(const x of entries)lines.push(x.boat+'号艇：展示タイム '+show(x.exhibitionTime)+' / チルト '+show(x.tilt));
   if(entries.length!==6)lines.push('注意：展示データは6艇分そろっていません。');
  }
  if(d.startVerified){
   const entries=Array.isArray(d.startByCourse)?d.startByCourse:[];
   for(const x of entries)lines.push(show(x.boat)+'号艇：進入 '+show(x.course)+'コース / 展示ST '+show(x.startTiming)+' / S・D '+(x.startStyleVerified===true?show(x.startStyle):'未確認'));
   if(entries.length!==6)lines.push('注意：展示進入データは6艇分そろっていません。');
  }
  if(d.weatherVerified){
   const w=d.weather||{};
   lines.push('気象：風向 '+show(w.windDirection)+' / 風速 '+show(w.windSpeed)+' / 波高 '+show(w.waveHeight));
   lines.push('気象の詳細：'+JSON.stringify(w));
  }
  lines.push('※この確認画面は直前情報の表示用です。予想ボタンを押すと、公式照合済みの展示タイム・展示STを6艇分確認できた場合に限り小幅補正します。F・Lは公式平均STが確認できた艇だけ代用します。進入・チルト・風・波は点数に未反映です。');
  lines.push('照合したレース: '+date+' / '+v+'場 / '+r+'R');
  morningBlueGeneration++;void renderSavedMorningBlue();
  output.textContent=lines.join('\n');
 }catch(e){output.textContent='直前情報を確認できません: '+e.message+'。未確認の値は使用しません。';}
 finally{this.disabled=false;}
};
document.getElementById('comparisonLeft').addEventListener('click',()=>document.querySelector('.comparison-scroll').scrollBy({left:-300,behavior:'smooth'}));
document.getElementById('comparisonRight').addEventListener('click',()=>document.querySelector('.comparison-scroll').scrollBy({left:300,behavior:'smooth'}));
const names=['桐生','戸田','江戸川','平和島','多摩川','浜名湖','蒲郡','常滑','津','三国','びわこ','住之江','尼崎','鳴門','丸亀','児島','宮島','徳山','下関','若松','芦屋','福岡','唐津','大村'];
const day=document.getElementById('day'),venue=document.getElementById('venue'),race=document.getElementById('race');
const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);day.value=today;
(function(){
 const date=document.getElementById('inventoryDate'),button=document.getElementById('loadInventory'),notice=document.getElementById('inventoryNotice'),summary=document.getElementById('inventorySummary'),missing=document.getElementById('inventoryMissing');
 date.value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 let seq=0,controller=null;
 const names=['','桐生','戸田','江戸川','平和島','多摩川','浜名湖','蒲郡','常滑','津','三国','びわこ','住之江','尼崎','鳴門','丸亀','児島','宮島','徳山','下関','若松','芦屋','福岡','唐津','大村'];
 const reasons={morning_missing:'朝評価点なし',morning_evidence_missing:'朝順位・時刻の証拠不足',before_missing:'締切前直前情報なし',before_pending:'直前情報待ち',deadline_unknown:'締切時刻未確認',result_unconfirmed:'着順未確認',result_pending:'結果待ち',result_unconfirmed_deadline_unknown:'着順・締切未確認'};
 const jpTime=s=>s?new Date(s).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未保存';
 const line=(parent,t)=>{const p=document.createElement('p');p.style.margin='6px 0';p.textContent=t;parent.append(p);};
 function clear(){seq++;if(controller)controller.abort();button.disabled=false;summary.replaceChildren();missing.replaceChildren();notice.textContent='日付を選択して確認してください。';}
 date.addEventListener('change',clear);
 button.addEventListener('click',async()=>{
  if(!date.value)return;clear();const token=seq,selected=date.value.replace(/-/g,'');controller=new AbortController();const signal=controller.signal;button.disabled=true;notice.textContent='保存済み情報を確認中…';
  try{
   const res=await fetch('/api/research/archive-inventory?date='+selected,{signal,cache:'no-store'}),d=await res.json();
   if(signal.aborted||token!==seq)return;
   if(!res.ok||d.date!==selected||!d.counts||!Array.isArray(d.rows))throw Error('保存状況を取得できませんでした');
   const total=d.expected;notice.textContent=total===null?'開催予定・保存データをまだ確認できません。':'対象 '+d.venues.length+' 場・予定 '+total+' R（実開催確定数ではありません）';
   for(const [key,label] of [['morning','朝の評価点'],['morningTimed','締切前時刻付き評価点'],['morningOrder','締切前予想順位'],['before','締切前の完全直前情報'],['exhibition','締切前展示タイム'],['start','締切前展示ST'],['weather','締切前気象'],['partial','部分保存のみ'],['results','通常6艇の公式着順'],['complete','朝順位・直前・着順が揃ったレース']]){
    const v=d.counts[key]||0;line(summary,label+'：'+v+' / '+(total??'未確認')+' R');
    if(total>0){const bar=document.createElement('progress');bar.max=total;bar.value=v;bar.style.width='100%';bar.setAttribute('aria-label',label);summary.append(bar);}
   }
   line(summary,'最終更新（日本時間） 朝：'+jpTime(d.updatedAt?.morning)+' ／直前：'+jpTime(d.updatedAt?.before)+' ／着順：'+jpTime(d.updatedAt?.result));
   if(d.lastScan)line(summary,'直前収集：締切判明 '+d.lastScan.knownDeadlineCount+'／候補 '+d.lastScan.eligibleCount+'／期限切れ未保存 '+d.lastScan.expiredUnverified);
   const incomplete=d.rows.filter(x=>!x.flags.complete);line(missing,'不足・未確認：'+incomplete.length+' R（開催前・結果待ちを含む）');
   for(const x of incomplete){const p=document.createElement('p');p.style.cssText='margin:8px 0;padding:6px 0;border-bottom:1px solid #354760';p.textContent=(names[x.venue]||x.venue)+' '+x.race+'R：'+x.missing.map(k=>reasons[k]||k).join('／')+'。'+Object.entries(x.failures||{}).filter(([,v])=>v).map(([k,v])=>k+'：'+v+'（'+(x.attempts?.[k]||0)+'回）').join('／');missing.append(p);}
  }catch(e){if(!signal.aborted&&token===seq)notice.textContent='保存状況の取得失敗。再度確認してください。';}
  finally{if(token===seq)button.disabled=false;}
 });
})();
(function(){const date=document.getElementById('archiveResearchDate'),button=document.getElementById('loadArchiveResearch'),notice=document.getElementById('archiveResearchNotice'),out=document.getElementById('archiveResearchOutput');date.value=new Date(Date.now()+9*3600000-86400000).toISOString().slice(0,10);let seq=0,controller=null;
date.addEventListener('change',()=>{seq++;if(controller)controller.abort();button.disabled=false;notice.textContent='日付を変更しました。';out.textContent='未取得';});
button.addEventListener('click',async()=>{if(!date.value)return;const key=date.value.replace(/-/g,''),token=++seq;if(controller)controller.abort();controller=new AbortController();const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);button.disabled=true;notice.textContent='保存データを確認中…';out.textContent='';
const get=async path=>{try{const r=await fetch(path+'?date='+key,{signal});if(r.status===404)return {missing:true};if(!r.ok)throw Error('HTTP '+r.status);return await r.json();}catch(e){return {error:String(e.message||e)};}};
try{const [archive,audit,periods,morning,before]=await Promise.all(['/api/research/result-archive','/api/research/rank-audit','/api/research/rank-audit-windows','/api/morning/snapshot','/api/research/before-archive'].map(get));if(token!==seq)return;
const lines=['対象日：'+key,'【公式確定着順の保存】',archive.error?'取得失敗：'+archive.error:archive.missing?'保存記録なし':'保存済み '+archive.verifiedCount+' / '+archive.targetCount+'R（'+archive.status+'）','【評価順位と着順の照合】',audit.error?'取得失敗：'+audit.error:audit.missing?'保存記録なし':'照合 '+audit.matched+'R / 結果未取得 '+audit.missingResult+'R / 除外 '+audit.excluded+'件'];
const unavailable=x=>x.error?'取得失敗：'+x.error:x.missing?'保存記録なし':null;
lines.splice(1,0,'【朝の情報収集】',unavailable(morning)||('確認済み '+Object.values(morning.verifiedRacesByVenue||{}).reduce((a,b)=>a+b,0)+'R / 開催場 '+(morning.venues||[]).length+'場（'+morning.status+'）'),'【直前情報の収集】',unavailable(before)||('保存済み '+before.verifiedCount+'R / 試行 '+before.attemptedCount+'R'));
if(!unavailable(before)){lines.push('締切時刻の独立確認：'+(before.discoveredDeadlineCount||0)+'R');for(const [id,failure] of Object.entries(before.failures||{}))lines.push('直前未確認 '+id+'：'+(failure.reason||'unknown'));}
if(!unavailable(archive))for(const [id,reason] of Object.entries(archive.failures||{}))lines.push('着順未確認 '+id+'：'+reason);
const rate=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'未集計';
if(!audit.error&&!audit.missing)lines.push('評価1位の1着率：'+rate(audit.firstRankWinRate));
lines.push('【期間集計】');if(periods.error)lines.push('取得失敗：'+periods.error);else for(const w of periods.windows||[]){lines.push(w.days+'日：保存 '+w.availableDays+'/'+w.days+'日、照合 '+w.matched+'R、評価1位の1着率 '+rate(w.firstRankWinRate));if(w.days===30&&w.matched>0){lines.push('30日・競艇場別照合件数');for(const [v,item] of Object.entries(w.byVenue||{}))lines.push((names[Number(v)-1]||v+'場')+'：'+item.matched+'R');}}
lines.push('自動学習・評価方式変更：未実装');out.textContent=lines.join('\n');notice.textContent='保存記録の確認完了（欠損は不的中に含めません）';}finally{if(token===seq)button.disabled=false;}});
})();

venue.disabled=false;race.disabled=false;
const dateCode=()=>day.value.replaceAll('-','');
const makulaboLink=document.getElementById('openMakulaboForRace');
function syncMakulaboLink(){const params=new URLSearchParams();if(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day.value))params.set('date',dateCode());if(venue.value)params.set('venue',venue.value);if(race.value)params.set('race',race.value);makulaboLink.href='/tools/makulabo-screenshot?'+params.toString();}
for(const el of [day,venue,race])el.addEventListener('change',syncMakulaboLink);
syncMakulaboLink();
// Keep screenshot input and selected race intact when switching panels. Reload only on explicit action.
(function(){const frame=document.getElementById("makulaboFrame"),status=document.getElementById("makulaboFrameStatus"),button=document.getElementById("loadMakulaboFrame");let loadedKey="";const key=()=>day.value&&venue.value&&race.value?dateCode()+":"+venue.value+":"+race.value:"";function openFrame(){const next=key();if(!next){status.textContent="開催日・競艇場・レースを選択してください。";return;}if(loadedKey!==next){frame.src=makulaboLink.href;loadedKey=next;}frame.hidden=false;status.textContent="選択レース："+next+"。画像取り込み結果はこの画面内で確認してください。公式選手番号の照合後、手入力集計を比較表へ参考表示します。";}button.addEventListener("click",openFrame);makulaboLink.addEventListener("click",event=>{event.preventDefault();document.querySelector("#previewTabs button[data-panel=makulaboPanel]").click();openFrame();});for(const el of [day,venue,race])el.addEventListener("change",()=>{if(loadedKey!==key()){loadedKey='';frame.removeAttribute('src');frame.hidden=true;status.textContent="レースが変わりました。取り込み画面を開き直してください。";}});})();
let makulaboSearchToken=0,verifiedMakulabo=null,manualMakulabo=null;
window.addEventListener('message',event=>{const frame=document.getElementById('makulaboFrame'),m=event.data;if(event.origin!==location.origin||event.source!==frame.contentWindow||m?.type!=='boat-score-manual-review'||m.key!==dateCode()+':'+venue.value+':'+race.value)return;const rows=m.rows;if(!Array.isArray(rows)||rows.length!==6||rows.some(x=>!x)||new Set(rows.map(x=>x.boat)).size!==6||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.sampleSize)&&x.sampleSize>=1&&x.sampleSize<=50&&Array.isArray(x.finishCounts)&&x.finishCounts.length===6&&x.finishCounts.every(n=>Number.isInteger(n)&&n>=0)&&x.finishCounts.reduce((a,b)=>a+b,0)===x.sampleSize))return;manualMakulabo={key:m.key,rows};const n=syncVerifiedMakulaboComparison();document.getElementById('makulaboFrameStatus').textContent='公式選手番号照合済み・手入力集計を受信。比較表 '+n+'/6艇（自動取得優先、予想には未反映）。';});
let lastComparisonPrediction=null;
let trialConditions={key:null,wind:'',speed:null,entry:null};
function resetTrialConditions(){
 trialConditions={key:null,wind:'',speed:null,entry:null};
 document.getElementById('trialWind').value='';
 document.getElementById('trialWindSpeed').value='';
 document.getElementById('trialEntry').value='';
 document.getElementById('trialStatus').textContent='未入力。入力は選択中のレースだけに適用します。';
}
document.getElementById('trialApply').onclick=function(){
 const wind=document.getElementById('trialWind').value;
 const speedText=document.getElementById('trialWindSpeed').value.trim();
 const speed=speedText===''?null:Number(speedText);
 const entryText=document.getElementById('trialEntry').value.replace(/[\s,，\-ー→＞>]/g,'');
 const entry=entryText===''?null:entryText.split('').map(Number);
 const status=document.getElementById('trialStatus');
 if((speed!==null&&(!Number.isFinite(speed)||speed<0||speed>30))||
    (wind&&speed===null)||(speed!==null&&!wind)||
    (entry&& (entry.length!==6||entry.some(x=>!Number.isInteger(x)||x<1||x>6)||new Set(entry).size!==6))){
  status.textContent='入力を確認してください。風向と風速は両方入力、進入は1〜6を重複なく6艇入力します。';return;
 }
 trialConditions={key:dateCode()+':'+venue.value+':'+race.value,wind,speed,entry};
 status.textContent='手入力の条件を保存しました（選択レースのみ・未検証の試算）。';
 updateCombinedPredictionPanel();
};
document.getElementById('trialClear').onclick=function(){resetTrialConditions();updateCombinedPredictionPanel();};
function trialPicks(rows,bonus=0){
 const scores=new Map(rows.map(x=>[x.boat,x.score])),comb=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  if(a===b||a===c||b===c)continue;
  comb.push({boats:[a,b,c],strength:(scores.get(a)+(a===1?bonus:0))*.56+scores.get(b)*.29+scores.get(c)*.15});
 }
 comb.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
 const main=comb.slice(0,6).map(x=>x.boats),used=new Set(main.map(x=>x.join('-')));
 const firstPlaceOrder=[1,2,3,4,5,6].sort((a,b)=>(scores.get(b)+(b===1?bonus:0))-(scores.get(a)+(a===1?bonus:0))||a-b);
 const upset=comb.filter(x=>(bonus===18?x.boats[0]!==firstPlaceOrder[0]:x.boats[0]>=4)&&!used.has(x.boats.join('-'))).slice(0,6).map(x=>x.boats);
 return {main,upset,firstPlaceBonus:bonus,predictionVersion:bonus===18?'boat_one_first_bonus18_v1':'legacy_v1',firstPlaceOrder};
}
function rankYellowTrifectaCandidates(rows,bonus=0,start=null){
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x.boat)).size!==6||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return {main:[],upset:[],ready:false};
 const scores=new Map(rows.map(x=>[x.boat,x.score])),comb=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  if(a===b||a===c||b===c)continue;
  comb.push({boats:[a,b,c],strength:(scores.get(a)+(a===1?bonus:0))*.56+scores.get(b)*.29+scores.get(c)*.15});
 }
 // Experimental conditional placement adjustment; verified exhibition course only.
 const courseRows=start?.rows;
 if(start?.verified===true&&Array.isArray(courseRows)&&courseRows.length===6&&new Set(courseRows.map(x=>x.boat)).size===6&&new Set(courseRows.map(x=>x.course)).size===6&&courseRows.every(x=>scores.has(x.boat)&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)&&courseRows.some(x=>x.boat===1&&x.course===1)){
  const ordered=courseRows.slice().sort((a,b)=>a.course-b.course);
  const outer=rows.filter(x=>x.boat!==1).sort((a,b)=>b.score-a.score||a.boat-b.boat);
  const high=[[6,2,10],[5,5,16],[2,4,13],[3,3,20],[1,3,13]];
  const low=[[5,5,21],[6,2,15],[3,5,18],[0,1,11],[0,1,18]];
  const adjustment=(boat,pos)=>{
   const i=ordered.findIndex(x=>x.boat===boat);
   if(i<1)return 0;
   const higher=scores.get(boat)>scores.get(ordered[i-1].boat);
   const sample=(higher?high:low)[i-1];
   const rate=(sample[pos]+3)/(sample[2]+15);
   const top=outer[0].boat===boat&&outer[0].score>outer[1].score;
   return 4*(rate-.2)+(top?.5:0);
  };
  for(const x of comb)if(x.boats[0]===1)x.strength+=adjustment(x.boats[1],0)+adjustment(x.boats[2],1);
 }
 comb.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
 const main=comb.slice(0,10).map(x=>x.boats);
 const sr=start?.rows;
 let kadoCandidate=null,kadoAdded=false,kadoStatus='course_unverified';
 if(start?.verified===true&&Array.isArray(sr)&&sr.length===6&&new Set(sr.map(x=>x.boat)).size===6&&new Set(sr.map(x=>x.course)).size===6&&sr.every(x=>scores.has(x.boat)&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)){
  const ordered=sr.slice().sort((a,b)=>a.course-b.course);
  const styles=ordered.map(x=>x.startStyleVerified===true&&['S','D'].includes(x.startStyle)?x.startStyle:null);
  const verifiedStyles=styles.every(Boolean);
  const possible=Array.from({length:7},(_,i)=>i).filter(n=>styles.every((v,i)=>v===null||v===(i<n?'S':'D')));
  const boundaries=possible.filter(n=>n>0&&n<6).map(n=>n+1);
  let kadoCourse=0;
  if(!possible.length)kadoStatus='conflicting_styles';
  else if(verifiedStyles){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'verified':'no_kado';}
  else if(possible.length===1){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'inferred_partial':'inferred_no_kado';}
  else if(boundaries.length){kadoCourse=boundaries.slice().sort((a,b)=>Math.abs(a-4)-Math.abs(b-4)||a-b)[0];kadoStatus=styles.some(Boolean)?'provisional_partial':'provisional_course4';}
  else kadoStatus='inferred_no_kado';
  const kado=ordered.find(x=>x.course===kadoCourse)?.boat;
  const follower=ordered.find(x=>x.course===kadoCourse+1)?.boat;
  const inner=ordered.filter(x=>x.course<kadoCourse).map(x=>scores.get(x.boat));
  if(kado&&follower&&inner.length&&scores.get(kado)>=inner.reduce((a,b)=>a+b,0)/inner.length){
   const candidates=[0,1].map(position=>comb.find(x=>x.boats[position]===kado&&x.boats.indexOf(follower)>position)).filter(Boolean);
   kadoCandidate=candidates[0]?.boats||null;
   const protectedKeys=new Set(candidates.map(x=>x.boats.join('-')));
   for(const candidate of candidates){
    if(main.some(x=>x.join('-')===candidate.boats.join('-')))continue;
    const replace=main.map(x=>x.join('-')).findLastIndex(key=>!protectedKeys.has(key));
    if(replace>=0){main[replace]=candidate.boats;kadoAdded=true;}
   }
  }
 }
 const used=new Set(main.map(x=>x.join('-')));
 const firstPlaceOrder=[1,2,3,4,5,6].sort((a,b)=>(scores.get(b)+(b===1?bonus:0))-(scores.get(a)+(a===1?bonus:0))||a-b);
 const highestScore=Math.max(...scores.values());
 const upset=comb.filter(x=>scores.get(x.boats[0])<highestScore&&x.boats.slice(1).some(b=>scores.get(b)===highestScore)&&!used.has(x.boats.join('-'))).slice(0,4).map(x=>x.boats);
 return {main,upset,firstPlaceBonus:bonus,ready:main.length===10&&upset.length===4,predictionVersion:'yellow_10_4_kado_follow_v7',firstPlaceOrder,kadoCandidate,kadoAdded,kadoStatus};
}
function compactPredictionText(full){
 const t=String(full||'').trim();
 if(!t)return '予想を実行してください。';
 const main=t.match(/【本命(?:\s*6点)?】(?:\s*6点)?\s*\n([\s\S]*?)(?=\n\s*【(?:穴|取得状況|反映条件|手入力の試算条件)】|$)/);
 const upset=t.match(/【穴(?:\s*6点)?】(?:\s*6点)?\s*\n([\s\S]*?)(?=\n\s*【(?:取得状況|反映条件|手入力の試算条件)】|$)/);
 if(!main||!upset)return t.split('\n').slice(0,5).join('\n');
 const picks=v=>v.trim().split('\n').filter(x=>/^\s*\d+\.\s*[1-6]-[1-6]-[1-6]/.test(x)).slice(0,6).map(x=>x.replace(/^\s*\d+\.\s*/,'')).join('\n');
 const a=picks(main[1]),b=picks(upset[1]);
 return a&&b?(t.startsWith('【公式直前情報のみ（近況データ未取得）】')?'公式直前情報のみ／近況データ未取得\n\n':'')+'【本命6点】\n'+a+'\n\n【穴6点】\n'+b:t.split('\n').slice(0,5).join('\n');
}
function renderExperimental100PointPrediction(){
 const previous=document.getElementById('experimental100PointPrediction');if(previous)previous.remove();
 const current=lastComparisonPrediction,key=dateCode()+':'+venue.value+':'+race.value;
 if(!current||current.key!==key)return;
 const d=current.data,model=d.experimental;
 if(!model?.ready||!Array.isArray(model.rows)||model.rows.length!==6)return;
 const valid=rows=>Array.isArray(rows)&&rows.length===6&&rows.every(x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6));
 if(!valid(model.main)||!valid(model.upset))return;
 const source=verifiedMakulabo?.key===key?verifiedMakulabo.rows:[];
 const matched=Array.isArray(source)?source.filter(x=>x.verified!==false&&Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.runs)&&x.runs>0&&x.runs<=50&&Array.isArray(x.counts)&&x.counts.length===6&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts.reduce((a,b)=>a+b,0)===x.runs):[];
 const unique=new Map(matched.map(x=>[x.boat,x]));
 const complete=unique.size===6&&verifiedMakulabo?.partial!==true;
 // Partial source is shown as reference only. No one-sided scoring advantage.
 const bonus=new Map();
 if(complete){
  for(const x of unique.values())bonus.set(x.boat,5*(x.counts[0]+.5*x.counts[1]+.25*x.counts[2])/x.runs);
 }
 const rows=model.rows.map(x=>({...x,score:x.score+(bonus.get(x.boat)||0),components:{...x.components,last50:Number((bonus.get(x.boat)||0).toFixed(2))}}));
 // 1st/2nd/3rd suitability uses verified 2/3-place rates, not only a shared total score.
 const map=new Map(rows.map(x=>[x.boat,x]));
 const combinations=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let z=1;z<=6;z++){
  if(a===b||a===z||b===z)continue;
  const first=map.get(a),second=map.get(b),third=map.get(z);
  // Separate finishing-position suitability. The course arrays are experimental
  // shape priors, NOT claimed venue-specific observed probabilities.
  const courseByBoat=new Map((d.experimental?.rows||[]).map(x=>[x.boat,x.course]));
  const observedCourses=Array.isArray(d.experimental?.courses)?d.experimental.courses:null;
  const courseOf=boat=>observedCourses?.find(x=>x.boat===boat)?.course||null;
  const firstCourse=[1,.58,.43,.30,.18,.08],secondCourse=[.60,1,.90,.67,.46,.25],thirdCourse=[.44,.88,1,.94,.77,.48];
  const courseTerm=(boat,table)=>{const course=courseOf(boat);return Number.isInteger(course)&&course>=1&&course<=6?table[course-1]*8:0;};
  const secondSuitability=second.score*.25+(second.top2===null?0:second.top2*.075)+courseTerm(b,secondCourse);
  const thirdSuitability=third.score*.19+(third.top3===null?0:third.top3*.065)+courseTerm(z,thirdCourse);
  const firstSuitability=first.score*.56+courseTerm(a,firstCourse);
  combinations.push({boats:[a,b,z],strength:firstSuitability+secondSuitability+thirdSuitability});
 }
 combinations.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
 const main=combinations.slice(0,6).map(x=>x.boats),used=new Set(main.map(x=>x.join('-')));
 const upset=combinations.filter(x=>x.boats[0]>=4&&!used.has(x.boats.join('-'))).slice(0,6).map(x=>x.boats);
 const fmt=items=>items.map((x,i)=>(i+1)+'. '+x.join('-')).join('\\n');
 const components={ability:'選手能力',course:'進入',averageST:'平均ST',motor:'モーター',exhibition:'展示',last50:'50走'};
 const trial=document.createElement('details');trial.id='experimental100PointPrediction';trial.open=true;
 const head=document.createElement('summary');head.textContent='新100点評価・直前情報＋近況データ（試験予想）';
 const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
 pre.textContent='【本命6点】\\n'+fmt(main)+'\\n\\n【穴6点】\\n'+fmt(upset)+'\\n\\n【艇別評価と反映内訳】\\n'+rows.map(x=>x.boat+'号艇 '+x.score.toFixed(1)+'点（'+Object.entries(x.components).map(([k,v])=>(components[k]||k)+':'+Number(v).toFixed(1)).join(' / ')+'）').join('\\n')+
 '\\n\\n【取得・反映状況】\\n展示・展示ST：'+(model.missingInputs.includes('exhibitionTime')?'展示タイム未反映':'展示タイム反映')+' / '+(model.missingInputs.includes('exhibitionST')?'展示ST未反映':'展示ST反映')+'\\n進入：'+(model.missingInputs.includes('course')?'未確認・未反映':'公式6艇の進入を反映')+'\\n直近50走データ：'+(complete?'6艇照合済み・最大5点を反映':unique.size+'艇確認・6艇未完了のため予想点には未反映')+
 '\\n着順別評価：1着=勝ち切る力、2着=2連対率、3着=3連対率。進入が6艇確認済みなら着順別コース仮補正を適用。\\n未反映：'+model.missingInputs.filter(x=>x!=='last50').join('、')+'\\n※コース別補正は実測確率ではなく検証用の仮値。的中率未検証。50走はコース別ではない着順実績です。欠損を実測0とはみなしません。従来予想は変更しません。';
 trial.append(head,pre);document.getElementById('predictOutput')?.parentElement?.appendChild(trial);
}
var morningBlueGeneration=0;
let morningBluePending=null;
let selectedSavedRace=null;
const yellowHistoricalCache=new Map();
function loadSharedHistoricalSummary(d,force=false){
 const old=yellowHistoricalCache.get(d);if(!force&&old&&Date.now()-old.time<300000)return old.promise;
 const promise=fetch('/api/research/yellow-daily-summary?date='+d,{signal:AbortSignal.timeout(60000)}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();if(v.date!==d||v.status!=='ok'||!Array.isArray(v.modes))throw Error('summary');return v;}).catch(()=>{if(yellowHistoricalCache.get(d)?.promise===promise)yellowHistoricalCache.delete(d);return null;});
 yellowHistoricalCache.set(d,{time:Date.now(),promise});return promise;
 }

async function yellowHistoricalPointDisplay(snapshot,mode,el,generation,key){
 try{
 const date=snapshot.date;
 if(!/^\d{8}$/.test(date))return;
 const day=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(day.getTime()))return;
 const dates=[1,2,3].map(n=>new Date(day.getTime()-n*86400000).toISOString().slice(0,10).replace(/-/g,''));
 const summaries=await Promise.all(dates.map(d=>loadSharedHistoricalSummary(d)));
 if(generation!==morningBlueGeneration||key!==dateCode()+':'+venue.value+':'+race.value||!el.isConnected)return;
 const scores=snapshot.rows.map(x=>x.score).sort((a,b)=>b-a);
 if(scores.length!==6||!scores.every(Number.isFinite))return;
 const gap=scores[0]-scores[1],band=gap<=3?'0-3':gap<=5?'3-5':'>5';
 const evidence=typeof snapshot.before!=='boolean'||typeof snapshot.recent!=='boolean'?'unknown':snapshot.before?(snapshot.recent?'both':'beforeOnly'):(snapshot.recent?'recentOnly':'morning');
 const lines=['本命点数別・過去3日参考実績（穴除外）'];
 for(const [method,p,version] of [['A',snapshot.picks,snapshot.picks.predictionVersion],['B',snapshot.comparisonB,'boat_penalty8_v1'],['F',snapshot.comparisonF,'boat_penalty8_rank4_gap3_boost2_v1']]){
 if(!Array.isArray(p?.main)||p.main.length!==10)continue;
 const count=new Set(p.main.slice(0,6).map(x=>x[0])).size;
 const id=method+'|'+version+'|'+evidence+'|joint:firstCount='+count+',gap12='+band;
 let n=0,days=0;const ns=[3,4,6,8,10],hits=[0,0,0,0,0];
 for(const summary of summaries){const q=summary?.modes.find(m=>Number(m.mode)===mode)?.pointFeatures?.[id];if(!Number.isInteger(q?.matched)||q.matched<=0)continue;const h=ns.map(x=>q.pointHits?.[x]);if(h.some((x,i)=>!Number.isInteger(x)||x<0||x>q.matched||(i>0&&x<h[i-1])))continue;n+=q.matched;days++;h.forEach((x,i)=>hits[i]+=x);}
 lines.push(method+'方式：'+(n?ns.map((x,i)=>x+'点 '+(100*hits[i]/n).toFixed(1)+'%').join(' ／ ')+'（'+n+'R・'+days+'日）':'該当実績なし')+(n<30||days<2?'／検証中':'／過去実績・将来の保証なし'));
 }
 el.textContent=lines.join(String.fromCharCode(10));
 }catch{el.textContent='本命点数別・過去実績：取得できません／検証中';}
}
function formatFixedGVenueSummary(g){
 const names={"1":"桐生","2":"戸田","3":"江戸川","4":"平和島","5":"多摩川","6":"浜名湖","7":"蒲郡","8":"常滑","9":"津","10":"三国","11":"びわこ","12":"住之江","13":"尼崎","14":"鳴門","15":"丸亀","16":"児島","17":"宮島","18":"徳山","19":"下関","20":"若松","21":"芦屋","22":"福岡","23":"唐津","24":"大村"};
 const lines=['','【開催場別・G方式実績】'];
 const entries=Object.entries(g.venues||{}).filter(([id,v])=>Object.hasOwn(names,id)&&v?.open&&v?.closed).sort((a,b)=>Number(a[0])-Number(b[0]));
 if(!entries.length)return lines.concat('開催場別の保存データなし');
 const rate=(h,n)=>n?(100*h/n).toFixed(1)+'%':'照合なし';
 for(const [id,v] of entries){
  const o=v.open,c=v.closed,n=o.eligible+c.eligible,s=o.saved+c.saved;
  lines.push(names[id]+'　保存 '+s+'/'+n+'件');
  lines.push('  合計 '+c.eitherHits+'/'+c.matched+'件（'+rate(c.eitherHits,c.matched)+'）');
  lines.push('  本命 '+c.mainHits+'／穴 '+c.upsetHits+'／不的中 '+(c.misses??(c.matched-c.eitherHits))+'件');
  lines.push('  除外 '+(c.excluded??'未確認')+'／結果待ち '+(c.pending??'未確認')+'／締切前 '+o.eligible+'件');
 }
 return lines;
}
let fixedGDailyRequest=0;
async function showFixedGDailySummary(){
 const el=document.getElementById('fixedGDailySummary'),date=dateCode(),request=++fixedGDailyRequest;
 if(!el)return;
 el.textContent='日別集計取得中…';
 try{
  const res=await fetch('/api/research/yellow-daily-summary?date='+encodeURIComponent(date),{signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json(),g=data.researchG?.independent;
  if(request!==fixedGDailyRequest)return;
  if(date!==dateCode()){el.textContent='日付が変更されました。再取得してください。';return;}
  if(data.date!==date||data.status!=='ok'||!g?.open||!g?.closed){el.textContent=date+'：独立保存集計なし';return;}
  const o=g.open,c=g.closed,n=o.eligible+c.eligible,s=o.saved+c.saved;
  const rate=(hits,total)=>total?Number(100*hits/total).toFixed(1)+'%':'照合なし';
  el.textContent=[date+' G方式・独立保存（黄色欄左右比較とは別）','保存 '+s+'/'+n+'件（'+rate(s,n)+'）','未保存 '+(o.absent+c.absent)+'件／無効 '+(o.invalid+c.invalid)+'件','締切済 '+c.saved+'/'+c.eligible+'件／締切前 '+o.saved+'/'+o.eligible+'件','結果照合 '+c.matched+'件','事故等除外 '+(c.excluded??'未確認')+'件／結果待ち '+(c.pending??'未確認')+'件','不的中 '+(c.misses??(c.matched-c.eitherHits))+'件','本命 '+c.mainHits+'件（'+rate(c.mainHits,c.matched)+'）','穴 '+c.upsetHits+'件（'+rate(c.upsetHits,c.matched)+'）','合計 '+c.eitherHits+'件（'+rate(c.eitherHits,c.matched)+'）','過去実績・結果未照合は分母外',...formatFixedGVenueSummary(g)].join(String.fromCharCode(10));
 }catch{if(request===fixedGDailyRequest)el.textContent='日別集計取得失敗。再取得してください。';}
}
function formatFixedGThreeDays(rows){
 const names={"1":"桐生","2":"戸田","3":"江戸川","4":"平和島","5":"多摩川","6":"浜名湖","7":"蒲郡","8":"常滑","9":"津","10":"三国","11":"びわこ","12":"住之江","13":"尼崎","14":"鳴門","15":"丸亀","16":"児島","17":"宮島","18":"徳山","19":"下関","20":"若松","21":"芦屋","22":"福岡","23":"唐津","24":"大村"};
 const total={matched:0,gHits:0,leftHits:0,rightHits:0},ind={matched:0,mainHits:0,upsetHits:0,eitherHits:0},venues={};
 const rate=(h,n)=>n?h+'/'+n+'（'+(100*h/n).toFixed(1)+'%）':'照合なし';
 const valid=q=>q&&['matched','gHits','leftHits','rightHits'].every(k=>Number.isInteger(q[k])&&q[k]>=0&&q[k]<=q.matched);
 const validInd=q=>q&&['matched','mainHits','upsetHits','eitherHits'].every(k=>Number.isInteger(q[k])&&q[k]>=0&&q[k]<=q.matched)&&q.mainHits+q.upsetHits===q.eitherHits;
 const add=(a,q)=>{for(const k of Object.keys(a))a[k]+=q[k];};
 const pairText=q=>'共通 '+q.matched+'R／G '+rate(q.gHits,q.matched)+'／黄左 '+rate(q.leftHits,q.matched)+'／黄右 '+rate(q.rightHits,q.matched);
 const lines=['【過去3日間・同一レース比較】','選択日を含めない前3日間。黄色欄左右は各日の保存時の方式。'];
 let available=0,indDays=0,pairDays=0;
 for(const row of rows){
  const g=row.data?.researchG;
  lines.push('',row.date);
  if(!g||row.data.date!==row.date||row.data.status!=='ok'){lines.push('取得不可（集計外）');continue;}
  available++;
  if(valid(g)&&g.matched>0){
   const v=Object.entries(g.venues||{});
   if(v.every(([id,q])=>Object.hasOwn(names,id)&&valid(q))&&Object.keys(total).every(k=>v.reduce((s,[,q])=>s+q[k],0)===g[k])){
    add(total,g);pairDays++;
    for(const [id,q] of v){const t=venues[id]??={matched:0,gHits:0,leftHits:0,rightHits:0};add(t,q);}
    lines.push(pairText(g));
   }else lines.push('共通比較：集計整合性未確認');
  }else lines.push('共通比較：照合済み保存なし');
  const c=g.independent?.closed;
  if(validInd(c)&&c.matched>0){add(ind,c);indDays++;lines.push('G独立 '+rate(c.eitherHits,c.matched)+'／本命 '+rate(c.mainHits,c.matched)+'／穴 '+rate(c.upsetHits,c.matched));}
  else lines.push('G独立：照合済み保存なし');
 }
 lines.push('','【3日合算】','取得 '+available+'/3日／共通比較 '+pairDays+'日／G独立 '+indDays+'日',pairText(total),'G独立 '+rate(ind.eitherHits,ind.matched)+'／本命 '+rate(ind.mainHits,ind.matched)+'／穴 '+rate(ind.upsetHits,ind.matched),'','【開催場別・共通比較】');
 for(const [id,q] of Object.entries(venues).sort((a,b)=>Number(a[0])-Number(b[0])))if(q.matched)lines.push(names[id]+'：'+pairText(q));
 if(!total.matched)lines.push('共通比較できる開催場なし');
 lines.push('未照合・事故除外は分母外。日別率の平均ではなく件数合算。G独立と共通比較は別母集団。過去実績・将来の保証なし。');
 return lines.join(String.fromCharCode(10));
}
let fixedGThreeRequest=0,fixedGThreeController=null;
async function showFixedGThreeDays(){
 const el=document.getElementById('fixedGThreeDays'),date=dateCode(),request=++fixedGThreeRequest;
 if(!el)return;
 fixedGThreeController?.abort();
 const controller=new AbortController();fixedGThreeController=controller;
 const base=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(base.getTime())||base.toISOString().slice(0,10).replaceAll('-','')!==date){el.textContent='日付を選択してください。';return;}
 const dates=[3,2,1].map(n=>new Date(base.getTime()-n*86400000).toISOString().slice(0,10).replaceAll('-',''));
 el.textContent='過去3日間集計取得中…';
 const rows=[];
 for(const d of dates){
  if(controller.signal.aborted||request!==fixedGThreeRequest)return;
  try{
   const res=await fetch('/api/research/yellow-daily-summary?date='+encodeURIComponent(d),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});
   if(!res.ok)throw Error('HTTP '+res.status);
   rows.push({date:d,data:await res.json()});
  }catch{rows.push({date:d,data:null});}
 }
 if(request!==fixedGThreeRequest||controller.signal.aborted)return;
 if(date!==dateCode()){el.textContent='日付が変更されました。再取得してください。';return;}
 el.textContent=formatFixedGThreeDays(rows);
}
function renderSavedMorningBlue(){
 if(!day.value||!venue.value||!race.value||venue.disabled||race.disabled)return Promise.resolve();
 const key=dateCode()+':'+venue.value+':'+race.value;
 if(morningBluePending?.key===key&&morningBluePending.generation===morningBlueGeneration)return morningBluePending.promise;
 const generation=++morningBlueGeneration;
 if(morningBluePending)morningBluePending.controller.abort();
 const entry={key,generation,controller:new AbortController(),promise:null};
 entry.promise=renderSavedMorningBlueOnce(generation,key,entry.controller.signal).finally(()=>{if(morningBluePending===entry)morningBluePending=null;});
 morningBluePending=entry;
 return entry.promise;
}
${axisSharedRacerCell.toString()}
${axisSharedMorningRaceButton.toString()}
${axisSharedMorningRaceFrame.toString()}
${axisSharedMorningOrderText.toString()}
${axisSharedMorningActual.toString()}
${axisSharedMorningPayout.toString()}
${axisSharedMorningVerdict.toString()}
${axisSharedMorningDeadline.toString()}
${axisSharedMorningCategorySummary.toString()}
${axisSharedG2UnifiedSection.toString()}
${axisSharedG2CategoryStatus.toString()}
${axisSharedG2CategoryLabel.toString()}
${axisSharedG2CategoryVerdict.toString()}
${axisSharedG2CategorySummary.toString()}
${axisSharedG2DisplayOverall.toString()}
${axisSharedG2DisplayTickets.toString()}
${axisSharedG2InverseSection.toString()}
${axisSharedG2TenVerdict.toString()}
${axisSharedG2TenTrialSections.toString()}
${axisSharedG2BeforeTenSection.toString()}
${axisSharedG2SelectionLabel.toString()}
${axisSharedMorningG2Section.toString()}
${axisSharedG2MorningSelection.toString()}
${axisSharedG2VenueReference.toString()}
${axisSharedG2VenueOutline.toString()}
${axisIndividualFitFrame.toString()}
${axisIndividualG2Reference.toString()}
${axisSharedG2Cards.toString()}
function renderAxisG2Comparison(data=null){const host=document.getElementById("axisG2ComparisonOutput");if(!host)return;host.replaceChildren();axisSharedG2Cards(host,data);}
// Legacy screen uses the same authorized, read-only individual G2 route as the common screen.
function legacyInteractiveG2(data,expected,now){
 if(!data||data.date!==expected.date||Number(data.venue)!==Number(expected.venue)||Number(data.race)!==Number(expected.race)||data.closed===true)return null;
 const cutoff=Date.parse(data.deadlineAt||'');
 if(!Number.isFinite(cutoff)||now>=cutoff)return null;
 const triple=x=>Array.isArray(x)&&x.length===3&&new Set(x).size===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 const valid=p=>p?.interactiveReference===true&&p.referenceRecalculation===true&&p.frozenBefore!==true&&p.deadlineAt===data.deadlineAt&&p.actual===null&&p.hit===null&&p.payout===null&&triple(p.order)&&p.main?.length===10&&p.upset?.length===10&&[...p.main,...p.upset].every(triple)&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===20;
 if(!valid(data.g2Comparison))return null;
 return {g2Comparison:data.g2Comparison,g2BeforeReference:cutoff-now<=900000&&valid(data.g2BeforeReference)?data.g2BeforeReference:null};
}
async function loadLegacyInteractiveG2(generation,key,signal,saved,current){
 const date=dateCode(),v=venue.value,r=race.value,cutoff=Date.parse(current.deadlineAt||'');
 const same=()=>!signal.aborted&&generation===morningBlueGeneration&&selectedSavedRace===current&&key===dateCode()+':'+venue.value+':'+race.value;
 if(saved.g2Comparison||saved.manualEntry||date!==new Date(Date.now()+9*3600000).toISOString().slice(0,10).replaceAll('-','')||(Number.isFinite(cutoff)&&Date.now()>=cutoff)||!same())return;
 try{
  const res=await fetch('/api/member/saved?'+new URLSearchParams({date,venue:v,race:r}),{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])});
  if(!res.ok||!same())return;
  const d=await res.json(),p=legacyInteractiveG2(d,{date,venue:v,race:r},Date.now());
  if(!p||!same())return;
  current.g2ReferenceData={...saved,...p};current.g2DeadlineAt=p.g2Comparison.deadlineAt;renderAxisG2Comparison(current.g2ReferenceData);
 }catch{}
}
let legacyG2RefreshBusy=false;
async function refreshLegacyG2(){
 const current=selectedSavedRace,key=dateCode()+':'+venue.value+':'+race.value,date=dateCode(),v=venue.value,r=race.value,cutoff=Date.parse(current?.g2DeadlineAt||'');
 const eligible=()=>current===selectedSavedRace&&current?.generation===morningBlueGeneration&&!current?.manualEntry&&key===dateCode()+':'+venue.value+':'+race.value&&!document.hidden&&document.getElementById('racePanel')?.hidden===false&&!!document.getElementById('axisG2ComparisonOutput')&&!morningBluePending&&!current?.g2Frozen&&current?.key===key&&date===new Date(Date.now()+9*3600000).toISOString().slice(0,10).replaceAll('-','')&&Number.isFinite(cutoff)&&cutoff>Date.now()&&cutoff-Date.now()<=900000;
 if(legacyG2RefreshBusy||!eligible())return;
 const generation=morningBlueGeneration,reference=!!current.g2ReferenceData&&!current.g2ReferenceData.g2BeforeReference;
 if(reference&&Date.now()-(current.lastReferenceAt||0)<120000)return;
 if(reference)current.lastReferenceAt=Date.now();
 legacyG2RefreshBusy=true;
 try{
  const response=await fetch((reference?'/api/member/saved?':'/api/morning/race-predictions?')+new URLSearchParams({date,venue:v,race:r,...(reference?{}:{g2Only:'1'})}),{cache:'no-store',signal:AbortSignal.timeout(reference?40000:8000)});
  if(!response.ok||generation!==morningBlueGeneration||!eligible())return;
  const data=await response.json(),p=data?.g2BeforeReference;
  if(generation!==morningBlueGeneration||!eligible()||data.date!==date||Number(data.venue)!==Number(v)||Number(data.race)!==Number(r)||data.g2Comparison?.deadlineAt!==current.g2DeadlineAt )return;
  if(p?.frozenBefore===true){renderAxisG2Comparison(data);current.g2Frozen=true;return;}
  if(!reference)return;
  const checked=legacyInteractiveG2(data,{date,venue:v,race:r},Date.now());
  if(!checked?.g2BeforeReference)return;
  current.g2ReferenceData={...current.g2ReferenceData,...checked};renderAxisG2Comparison(current.g2ReferenceData);
 }catch{}finally{legacyG2RefreshBusy=false;}
}
setInterval(refreshLegacyG2,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshLegacyG2();});
function resetLegacyIndividualFit(){
 for(const id of ['fixedResearchGPanel','individualGPlusPanel'])axisIndividualFitFrame(document.getElementById(id),null,0);
}
async function renderLegacyIndividualFit(data,generation,key){
 const cutoff=Date.parse(data.deadlineAt||data.morningDeadlineAt||''),g=data.whiteG,p=data.yellowGPlus,dayCode=dateCode(),selected=Number(venue.value);
 const active=()=>generation===morningBlueGeneration&&key===dateCode()+':'+venue.value+':'+race.value&&Date.now()<cutoff;
 if(!Number.isFinite(cutoff)||!active()||data.manualEntry||g?.version!=='fixed_20261204_boat1_15_adj5_v2'||p?.version!=='research_g_plus_v1'||p.replay||p.entrySource==='manual'||g.main?.length!==10||g.upset?.length!==4||p.main?.length!==10||p.upset?.length!==4||![g.savedAt,p.savedAt].every(t=>Number.isFinite(Date.parse(t))&&Date.parse(t)<cutoff&&Date.parse(t)<=Date.now()))return;
 const condition=p.exhibitionComplete&&p.stComplete&&p.course&&p.recentCount===6?'complete':p.exhibition||p.st||p.course||p.recentCount?'partial':'none';
 if(condition==='none')return;
 const base=Date.parse(dayCode.slice(0,4)+'-'+dayCode.slice(4,6)+'-'+dayCode.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(base))return;
 const dates=[1,2,3].map(n=>new Date(base-n*86400000).toISOString().slice(0,10).replaceAll('-',''));
 const rows=await Promise.all(dates.map(d=>loadSharedHistoricalSummary(d)));
 if(!active())return;
 let n=0,gh=0,ph=0;for(const row of rows){const q=row?.researchG?.plusAudit?.savedVenueConditions?.[selected]?.[condition];if(!q||!['matched','gHits','plusHits'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0&&q[k]<=q.matched))continue;n+=q.matched;gh+=q.gHits;ph+=q.plusHits;}
 if(n<8||gh===ph)return;
 const panel=document.getElementById(gh>ph?'fixedResearchGPanel':'individualGPlusPanel');
 axisIndividualFitFrame(panel,'開催場・取得条件の参考適合（'+(condition==='complete'?'直前・近況完備':'一部反映')+'）：前3日・同一'+n+'R G '+gh+'／G＋ '+ph+' 的中（少数参考）',cutoff);
}
async function renderSavedMorningBlueOnce(generation,key,signal){
 resetLegacyIndividualFit();renderAxisG2Comparison();
 const gEl=document.getElementById('fixedResearchGOutput');if(gEl){gEl.style.color='#facc15';gEl.textContent='新研究方式の保存予想を確認中…';}
 const blueResearchEl=document.getElementById('blueResearchGPlus');if(blueResearchEl){blueResearchEl.style.color='#facc15';blueResearchEl.textContent='新研究G＋の保存予想を確認中…';}
 const familyEl=document.getElementById('familyPredictionOutput');if(familyEl)familyEl.remove();
 const targets=['predictCompact','localBasePrediction'].map(id=>document.getElementById(id));
 for(const el of targets)if(el)el.textContent='朝の保存予想を確認中…';
 const yellow=['combinedCompact','localCombinedPrediction'].map(id=>document.getElementById(id));
 for(const el of yellow)if(el)el.textContent='選択レースの保存予想を確認中…';
 try{
 const res=await fetch('/api/morning/race-predictions?'+new URLSearchParams({date:dateCode(),venue:venue.value,race:race.value}),{signal:AbortSignal.any([signal,AbortSignal.timeout(55000)])});
 if(!res.ok)throw Error('HTTP '+res.status);
 const data=await res.json();
 if(generation!==morningBlueGeneration||key!==dateCode()+':'+venue.value+':'+race.value)return;
 renderAxisG2Comparison(data);
 selectedSavedRace={key,generation,manualEntry:!!data.manualEntry,deadlineAt:data.deadlineAt||data.morningDeadlineAt||null,g2DeadlineAt:data.g2Comparison?.deadlineAt||null,g2Frozen:data.g2BeforeReference?.frozenBefore===true};
 if(!data.g2Comparison)void loadLegacyInteractiveG2(generation,key,signal,data,selectedSavedRace);
 window.dispatchEvent(new CustomEvent('boat-score-manual-state',{detail:data}));
 if(gEl){
  const g=data.yellowResearchG&&data.whiteG?.version===data.yellowResearchG.version&&JSON.stringify([data.whiteG.main,data.whiteG.upset])===JSON.stringify([data.yellowResearchG.main,data.yellowResearchG.upset])?{...data.yellowResearchG,predictedOrder:data.whiteG.predictedOrder}:data.yellowResearchG,closed=Number.isFinite(Date.parse(data.deadlineAt))&&Date.now()>=Date.parse(data.deadlineAt),nl=String.fromCharCode(10);
  if(['fixed_20261202_gap5_10_4_v1','fixed_20261204_boat1_15_adj5_v2'].includes(g?.version)&&g.main?.length===10&&g.upset?.length===4){
   gEl.style.color='#ffffff';
   gEl.textContent=(closed?'締切済／':'')+'締切前保存済み・朝の基礎評価点'+(g.version==='fixed_20261204_boat1_15_adj5_v2'?'／1号艇+15・隣接差5以上+4':'')+nl+'【本命10点】'+nl+g.main.map(x=>x.join('-')).join(nl)+nl+'【穴4点】'+nl+g.upset.map(x=>x.join('-')).join(nl)+nl+'予想順位：'+(Array.isArray(g.predictedOrder)&&g.predictedOrder.length===6?g.predictedOrder.join('-'):'未保存')+nl+'3着点差補正：'+(g.rank4Boost?'適用':'なし')+nl+'穴は最高評価順位1位が1着以外の研究条件'+(g.hit?nl+(g.hit.main?'🎯 本命':g.hit.upset?'🎯 穴':'ハズレ'):closed?nl+'結果照合待ち':'');
  }else gEl.textContent=closed?'締切前の新研究方式保存なし':'朝の保存評価点・締切前保存を確認できません';
 }

 const appendLocalRates=(el,order)=>{
 const rates=data.localRates||[];
 if(!el||!Array.isArray(order)||rates.length!==6)return;
 for(const boat of order){
 const rate=rates.find(x=>x.boat===boat);
 if(!rate)continue;
 const line=document.createElement('div');
 const delta=Math.round((rate.local-rate.national)*100);
 line.style.color=rate.substituted?'#ffffff':delta>=100?'#22c55e':delta<=-100?'#facc15':'#ffffff';
 line.textContent=boat+'号艇 当地 '+rate.local.toFixed(2)+(rate.substituted?'（全国代用）':'（全国比 '+(delta>0?'+':'')+(delta/100).toFixed(2)+'）');
 el.appendChild(line);
 }
 };
 for(const [i,base] of [data.average,data.local].entries()){
 const before=[data.beforeAverage,data.beforeLocal][i], source=before||base, el=yellow[i];
 if(!el)continue;el.style.whiteSpace='pre-wrap';
 const cutoff=Date.parse(data.deadlineAt),closed=Number.isFinite(cutoff)&&Date.now()>=cutoff;
 const savedSnapshot=data.yellowSnapshots?.[i];
 const draft=!closed?data.yellowDrafts?.[i]:null;
 const snapshot=draft||savedSnapshot,provisional=!!draft;
 const validSaved=snapshot?.date===dateCode()&&snapshot.venue===Number(venue.value)&&snapshot.race===Number(race.value)&&snapshot.mode===i&&snapshot.deadlineAt===data.deadlineAt&&snapshot.morningCapturedAt===(data.yellowBaseCapturedAt||base?.capturedAt)&&Date.parse(snapshot.savedAt)>=Date.parse(data.yellowBaseCapturedAt||base?.capturedAt)&&Date.parse(snapshot.savedAt)<cutoff&&['yellow_10_4_kado_proxy_v2','yellow_10_4_kado_follow_v3','yellow_10_4_kado_follow_v4','yellow_10_4_kado_follow_v5','yellow_10_4_kado_follow_v6','yellow_10_4_kado_follow_v7','yellow_10_4_kado_follow_v8','yellow_10_4_kado_follow_v9'].includes(snapshot.picks?.predictionVersion)&&snapshot.picks.main?.length===10&&snapshot.picks.upset?.length===4&&Array.isArray(snapshot.rows)&&snapshot.rows.length===6;
 if(!validSaved){el.style.color='#facc15';el.textContent=data.yellowSaveStatuses?.[i]==='save_failed'?'予想保存失敗／再取得してください':closed?'締切済／締切前の保存予想なし':!data.yellowBaseCapturedAt?'公式6艇の基礎評価点または締切未確認':'基礎情報確認中／予想未保存';continue;}
 const picks=snapshot.picks,displayRows=snapshot.rows,appliedRecent=snapshot.recent===true,appliedBefore=snapshot.before===true;
 if(provisional)el.setAttribute('data-save-state','unsaved');else el.removeAttribute('data-save-state');
 if(!provisional)try{localStorage.setItem('four-prediction-final:v4:'+key+':'+i,JSON.stringify(snapshot));}catch{}
 const recentCount=snapshot.recentCount??(appliedRecent?6:0),beforeComplete=snapshot.beforeComplete??appliedBefore;
 const styleComplete=snapshot.startInfo?.styleComplete??['verified','no_kado'].includes(picks.kadoStatus);
 const complete=beforeComplete&&recentCount===6&&styleComplete&&!snapshot.localFallback&&!provisional&&data.yellowSaveStatuses?.[i]!=='save_failed';
 el.style.color=complete?'#ffffff':'#facc15';
 el.textContent=(closed?'締切済／':'')+(provisional?'未保存の暫定予想／':'')+(beforeComplete?'直前情報取得済み':appliedBefore?'直前情報一部反映':'直前情報未取得・基礎予想')+'／近況データ '+recentCount+'/6艇'+(snapshot.baseSource==='official_fallback'?'／公式出走表から基礎評価':'')+(snapshot.localFallback?'／当地不足・全国等で代用'+(snapshot.nationalFallbackBoats?.length?'（'+snapshot.nationalFallbackBoats.join('・')+'号艇）':''):'')+(String.fromCharCode(10)+'【本命10点】'+String.fromCharCode(10))+picks.main.map(x=>x.join('-')).join(String.fromCharCode(10))+(String.fromCharCode(10)+'【穴4点】'+String.fromCharCode(10))+picks.upset.map(x=>x.join('-')).join(String.fromCharCode(10))+(String.fromCharCode(10)+'予想順位：')+displayRows.map(x=>x.boat).join('-')+(picks.firstPlaceBonus===18&&Array.isArray(picks.firstPlaceOrder)?String.fromCharCode(10)+'1着評価順位（1号艇＋18）：'+picks.firstPlaceOrder.join('-'):'');
 if(snapshot.startInfo){const si=snapshot.startInfo;el.textContent+=String.fromCharCode(10)+(si.source==='manual'?'手動進入':si.source==='official'?'公式展示進入':'進入未確認・枠順仮定')+'：'+si.boats.join('-')+' ／ S/D '+si.styles.map(x=>x||'?').join('');}
 else if(snapshot.manualInput)el.textContent+=String.fromCharCode(10)+'手動進入：'+snapshot.manualInput.boats.join('-')+' ／ S/D '+snapshot.manualInput.styles.map(x=>x||'?').join('');
 if(snapshot.exhibitionApplied!==undefined)el.textContent+=String.fromCharCode(10)+'展示タイム '+(snapshot.exhibitionApplied?'反映':'未反映')+' ／ ST '+(snapshot.startBasis==='averageST'?'平均STで補正':snapshot.startBasis==='exhibitionAndAverageST'?'展示・平均STで補正':snapshot.startBasis==='exhibitionST'?'展示STで補正':snapshot.startApplied?'反映（旧保存）':'未反映')+' ／ 風波 '+(snapshot.weatherAvailable?'取得済・点数未反映':'未取得');
 if(snapshot.legacyScoreRetained)el.textContent+=String.fromCharCode(10)+'保存済みの評価点を維持（元情報再照合待ち）';
 if(picks.tiedUpset)el.textContent+=String.fromCharCode(10)+'穴：最高評価同点艇の2・3着を含む';
 if(data.yellowSaveStatuses?.[i]==='save_failed')el.textContent+=String.fromCharCode(10)+'更新保存失敗／以前の保存予想を表示';
 if(closed&&snapshot.hit){const {main,upset}=snapshot.hit;el.textContent+=String.fromCharCode(10)+(main?'🎯 本命':upset?'🎯 穴':'不的中');}
 el.appendChild(document.createTextNode(String.fromCharCode(10)+(snapshot.startInfo?.source==='manual'&&snapshot.startInfo?.styles?.some(Boolean)?'手動S/D反映済み':'手動S/D未反映')));
 if(!snapshot.beforeComplete)el.appendChild(document.createTextNode(String.fromCharCode(10)+'直前未反映理由：締切前15分以内の公式照合済みデータ不足、または有効値不足'));
 if(picks.kadoStatus==='provisional_course4')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇暫定：4コース固定'));
 else if(picks.kadoStatus==='verified')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇：S/D反映済み'));
 else if(picks.kadoStatus==='inferred_partial')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇：部分S/Dから境界を推定'));
 else if(picks.kadoStatus==='provisional_partial')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇暫定：取得済みS/Dと矛盾しないコース'));
 else if(picks.kadoStatus==='conflicting_styles')el.appendChild(document.createTextNode(String.fromCharCode(10)+'S/Dの並び不整合・角艇判定保留'));
 else if(picks.kadoStatus==='inferred_no_kado')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇なし（部分S/Dから推定）'));
 else if(picks.kadoStatus==='no_kado')el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇：S/D確認済み・境界なし'));
 if(picks.kadoBoat)el.appendChild(document.createTextNode(' '+picks.kadoBoat+'号艇'+(picks.kadoFollower?' ／ 外隣 '+picks.kadoFollower+'号艇':'')));
 const linked=picks.kadoCandidates?.length?picks.kadoCandidates:picks.kadoCandidate?[picks.kadoCandidate]:[];
 if(linked.length)el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇連動候補：'+linked.map(x=>x.join('-')).join('、')));
 else if(picks.kadoBoat&&picks.kadoFollower)el.appendChild(document.createTextNode(String.fromCharCode(10)+'角艇連動：評価条件を満たさず追加なし'));
 const variants=document.createElement('details');
 const variantsTitle=document.createElement('summary');
 variantsTitle.textContent='同系統のB・F補正（研究用詳細）';
 variants.appendChild(variantsTitle);
 for(const [p,version,label] of [[snapshot.comparisonB,'boat_penalty8_v1','B方式・艇番別1着補正'],[snapshot.comparisonF,'boat_penalty8_rank4_gap3_boost2_v1','F方式・B＋4位艇3着補正']]){
  if(p?.version!==version||p.main?.length!==10||p.upset?.length!==4)continue;
  const detail=document.createElement('pre');
  detail.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0';
  const nl=String.fromCharCode(10);
  detail.textContent='【'+label+'】'+nl+'本命10点'+nl+p.main.map(x=>x.join('-')).join(nl)+nl+'穴4点'+nl+p.upset.map(x=>x.join('-')).join(nl);
  variants.appendChild(detail);
 }
 if(variants.children.length>1)el.appendChild(variants);
 const historical=document.createElement('div');
 const historicalButton=document.createElement('button');
 historicalButton.type='button';
 historicalButton.textContent='本命点数別・過去3日実績を確認';
 historicalButton.style.cssText='display:block;margin:6px 0;min-height:36px';
 historicalButton.onclick=async()=>{
  if(generation!==morningBlueGeneration||key!==dateCode()+':'+venue.value+':'+race.value)return;
  historicalButton.disabled=true;
  historical.textContent='本命点数別・過去実績：取得中…';
  try{await yellowHistoricalPointDisplay(snapshot,i,historical,generation,key);}finally{if(historicalButton.isConnected)historicalButton.disabled=false;}
 };
 el.append(historicalButton,historical);
 if(i===1)appendLocalRates(el,displayRows.map(x=>x.boat));
 }
 for(const [i,p] of [data.morningNew||data.average,data.local].entries()){
 const el=targets[i];if(!el)continue;el.style.whiteSpace='pre-wrap';
 el.textContent=p?.ready?'朝の保存予想 '+new Date(p.capturedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+(String.fromCharCode(10)+(i===0&&data.morningNew?'新方式／直前・S/D未取得・角艇暫定':'従来方式（保存当時）')+String.fromCharCode(10)+'【本命'+p.main.length+'点】'+String.fromCharCode(10))+p.main.map(x=>x.join('-')).join(String.fromCharCode(10))+(String.fromCharCode(10)+'【穴'+p.upset.length+'点】'+String.fromCharCode(10))+p.upset.map(x=>x.join('-')).join(String.fromCharCode(10))+(String.fromCharCode(10)+'予想順位：')+p.predictedOrder.join('-')+(p.firstPlaceBonus===18&&Array.isArray(p.firstPlaceOrder)?String.fromCharCode(10)+'1着評価順位（1号艇＋18）：'+p.firstPlaceOrder.join('-'):''):'朝の保存予想なし';
 const hit=data.morningHits?.[i];
 if(p?.ready&&hit)el.textContent+=String.fromCharCode(10)+(hit.main?'🎯 本命':hit.upset?'🎯 穴':'不的中');
 else if(p?.ready&&Number.isFinite(Date.parse(data.morningDeadlineAt))&&Date.now()>=Date.parse(data.morningDeadlineAt))el.textContent+=String.fromCharCode(10)+'締切済／結果照合待ち';
 if(i===1&&p?.ready)appendLocalRates(el,p.predictedOrder);
 }
 // Keep the legacy panels and their saved records accessible, but put G and G+ first.
 const nl=String.fromCharCode(10),closed=Number.isFinite(Date.parse(data.deadlineAt))&&Date.now()>=Date.parse(data.deadlineAt);
 const showG=(el,p,plus)=>{
  if(!el)return;
  el.replaceChildren();
  const complete=plus&&p?.exhibitionComplete&&p?.stComplete&&p?.course&&p?.recentCount===6;
  el.style.color=p&&(!plus||complete)&&!p.replay?'#ffffff':'#facc15';
  el.textContent=p?(p.replay?'過去検証用・締切前情報から再計算（保存予想ではありません）':closed?'締切前保存済み／締切済':'締切前保存済み')+nl+'【本命10点】'+nl+p.main.map(x=>x.join('-')).join(nl)+nl+'【穴4点】'+nl+p.upset.map(x=>x.join('-')).join(nl)+(plus?nl+'展示 '+(p.exhibition?'反映':'未取得')+'／ST '+(p.st?'反映':'未取得')+'／進入 '+(p.course?'反映':'未確認')+'／近況 '+p.recentCount+'/6艇'+nl+'角艇 '+(p.kado?p.kado+'号艇（'+(p.kadoBasis==='confirmed'?'確認':'暫定')+'）':'補正なし')+nl+'風波 '+(p.weatherAvailable?'取得済・点数未反映':'未取得'):'')+(p.hit?nl+(p.hit.main?'🎯 本命':p.hit.upset?'🎯 穴':'不的中'):closed?nl+'結果照合待ち':''):(closed?'締切前の保存予想なし':'保存予想の取得待ち');
  if(p){const order=Array.isArray(p.rankedScores)&&p.rankedScores.length===6?p.rankedScores.map(x=>x.boat):p.predictedOrder;el.textContent+=nl+'予想順位：'+(Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?order.join('-'):'未保存');}
 };
 if(blueResearchEl){
  showG(blueResearchEl,data.yellowGPlus,true);
  const p=data.yellowGPlus;
  if(p){const detail=document.createElement('div');detail.style.whiteSpace='pre-wrap';detail.textContent='進入予測：'+(p.entryOrder?.length===6?p.entryOrder.join('-')+(p.entrySource==='manual'?'（手動）':'（展示）'):'未保存・未確認')+nl+'S/D：'+(p.entryStyles?.length===6?p.entryStyles.map(x=>x||'?').join(''):'未確認')+nl+'展開：'+(p.kado&&p.kadoFollower?p.kado+'号艇の攻めに'+p.kadoFollower+'号艇が連動（研究補正）':p.kado?'角艇候補 '+p.kado+'号艇':'連動補正なし');if(closed)detail.textContent+=nl+(p.excluded?'集計対象外：'+p.exclusionReason:p.actual?'確定着順：'+p.actual:'結果照合待ち')+nl+'払戻金：'+(Number.isSafeInteger(p.payout)?p.payout.toLocaleString('ja-JP')+'円':'未取得');blueResearchEl.appendChild(detail);}
 }
 // New frozen morning records use the same local yellow model and ticket generator in both main panels. Historical G comparisons remain in their original panels for older records.
 if(data.morningNew?.sharedBaseVersion==='morning_frozen_v1'){
  const morningPanel=targets[0],normalPanel=yellow[0],localPanel=yellow[1];
  if(morningPanel){const previous=morningPanel.textContent;morningPanel.textContent='朝イチ保存予想（通常予想と共通の基礎方式）'+nl+previous;}
  if(normalPanel&&localPanel&&normalPanel!==localPanel){const old=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div');summary.textContent='従来の全国・当地平均方式';while(normalPanel.firstChild)content.appendChild(normalPanel.firstChild);old.append(summary,content);normalPanel.textContent='通常予想（朝イチ基礎＋直前情報）'+nl;normalPanel.style.color=localPanel.style.color;normalPanel.append(...Array.from(localPanel.childNodes).map(n=>n.cloneNode(true)),old);}
 }else{
  if(targets[0]&&!data.morningNew)targets[0].textContent='朝イチ新方式の締切前保存なし';
  if(yellow[0]&&!data.yellowSnapshots?.[0]&&!data.yellowDrafts?.[0])yellow[0].textContent='朝イチ＋直前情報の保存なし';
 }
 const rankRangePicks=i=>(Number.isFinite(Date.parse(data.deadlineAt))&&Date.now()<Date.parse(data.deadlineAt)?data.yellowDrafts?.[i]||data.yellowSnapshots?.[i]:data.yellowSnapshots?.[i])?.picks;
 const appendRankRange=(el,p)=>{
  if(!el)return;
  const ranks=p?.rank11to20;
  const valid=Array.isArray(ranks)&&ranks.length===10&&new Set(ranks.map(t=>Array.isArray(t)?t.join('-'):'')).size===10&&ranks.every(t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6));
  const block=document.createElement('div');
  block.style.cssText='white-space:pre-wrap;border-top:1px solid currentColor;margin-top:8px;padding-top:6px';
  block.textContent='【評価順位11～20位】'+nl+(valid?ranks.map((t,i)=>(i+11)+'位 '+t.join('-')).join(nl):'順位データ未保存');
  const grid=document.createElement('div'),left=document.createElement('div');
  grid.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:start';
  left.style.cssText='min-width:0;white-space:pre-wrap;overflow-wrap:anywhere';
  block.style.cssText='min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;border-left:1px solid currentColor;padding-left:8px';
  while(el.firstChild)left.appendChild(el.firstChild);
  grid.append(left,block);el.appendChild(grid);
 };
 if(data.morningNew?.sharedBaseVersion==='morning_frozen_v1'){
  appendRankRange(targets[0],data.morningNew);
  appendRankRange(yellow[0],rankRangePicks(1));
 }else{
  appendRankRange(targets[0],data.morningNew);
  appendRankRange(yellow[0],rankRangePicks(0));
 }
 if(gEl)showG(gEl,data.whiteG,false);
 appendRankRange(gEl,data.whiteG);
 appendRankRange(blueResearchEl,data.yellowGPlus);
 void renderLegacyIndividualFit(data,generation,key).catch(()=>{});

 }catch(e){if(generation===morningBlueGeneration&&key===dateCode()+':'+venue.value+':'+race.value)for(const el of [...targets,...yellow,gEl,blueResearchEl])if(el)el.textContent='選択レースの予想取得失敗／再取得してください';}
}
// Independent constrained ranking. The existing four prediction panels are not modified.
function enumerateScenarioOrders(fixed){
 if(!Array.isArray(fixed)||fixed.length!==3||!fixed.every(x=>Array.isArray(x)&&new Set(x).size===x.length&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6)))return null;
 const orders=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  const order=[a,b,c];
  if(new Set(order).size===3&&fixed.every((x,i)=>!x.length||x.includes(order[i])))orders.push(order);
 }
 return orders;
}
function rankScenarioCombinations(rows,fixed){
 const six=Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score));
 if(!six)return {ready:false,reason:'scores'};
 const orders=enumerateScenarioOrders(fixed);
 if(!orders)return {ready:false,reason:'invalid'};
 if(!fixed.some(x=>x.length)||!orders.length)return {ready:false,reason:'conditions'};
 const scores=new Map(rows.map(x=>[x.boat,x.score]));
 const combinations=orders.map(order=>({order,strength:scores.get(order[0])*.56+scores.get(order[1])*.29+scores.get(order[2])*.15}));
 combinations.sort((a,b)=>b.strength-a.strength||a.order.join('').localeCompare(b.order.join('')));
 const main=combinations.slice(0,6).map(x=>x.order);
 const used=new Set(main.map(x=>x.join('-')));
 const remaining=combinations.filter(x=>!used.has(x.order.join('-')));
 // Under a fixed inner winner the usual outer-winner definition cannot apply.
 // Prefer outer winners if allowed, then remaining ranked combinations.
 const alternatives=[...remaining.filter(x=>x.order[0]>=4),...remaining.filter(x=>x.order[0]<4)];
 return {ready:true,total:combinations.length,main,upset:alternatives.slice(0,6).map(x=>x.order)};
}
// Research-only conditional model. No changes to the original scenario scores or picks.
function rankInnerWinnerCourseTrial(base,fixed,evidence,recentRows,officialPositionAdjustments=null){
 if(!Array.isArray(fixed)||fixed[0]?.length!==1||fixed[0][0]!==1)return {ready:false,reason:'1号艇1着のみ固定すると比較できます。'};
 const check=rankScenarioCombinations(base,fixed);
 if(!check.ready)return {ready:false,reason:'評価点または指定条件が未確認。'};
 const starts=evidence?.start;
 const sixIds=a=>Array.isArray(a)&&a.length===6&&new Set(a.map(x=>x.boat)).size===6&&a.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6);
 if(!sixIds(starts)||new Set(starts.map(x=>x.course)).size!==6||!starts.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6))return {ready:false,reason:'展示進入6艇が未確認。'};
 if(starts.find(x=>x.boat===1)?.course!==1)return {ready:false,reason:'1号艇が展示1コースではないため今回の研究対象外。'};
 const byCourse=new Map(starts.map(x=>[x.course,x])),byBoat=new Map(starts.map(x=>[x.boat,x]));
 const numeric=starts.every(x=>typeof x.st==='number'&&Number.isFinite(x.st)&&x.st>=0&&x.st<=1);
 const ex=evidence?.exhibition,exOK=sixIds(ex)&&ex.every(x=>typeof x.time==='number'&&Number.isFinite(x.time)&&x.time>=5&&x.time<=9);
 const time=new Map(exOK?ex.map(x=>[x.boat,x.time]):[]);
 const recentOK=sixIds(recentRows)&&recentRows.every(x=>Number.isFinite(x.secondPoints)&&x.secondPoints>=0&&x.secondPoints<=10&&Number.isFinite(x.thirdPoints)&&x.thirdPoints>=0&&x.thirdPoints<=10);
 const recent=new Map(recentOK?recentRows.map(x=>[x.boat,x]):[]);
 const second=[0,0,53,43,38,20,14],third=[0,0,31,41,44,30,22];
 const podium=new Map(),signals=[];
 function signal(course,points,label){const boat=byCourse.get(course).boat;podium.set(boat,(podium.get(boat)||0)+points);signals.push({boat,course,points,label});}
 if(numeric){
  const st=c=>byCourse.get(c).st;
  if(Math.abs(st(2)-st(3))<=.05000001)signal(4,2,'2・3コース展示ST差0.05秒以内');
  if(exOK&&Math.max(st(1),st(2),st(3))-Math.min(st(1),st(2),st(3))<=.05000001&&time.get(byCourse.get(4).boat)<=Math.min(...[1,2,3].map(c=>time.get(byCourse.get(c).boat)))+.05000001)signal(4,1,'内3艇ST接近・4コース展示タイム条件');
  for(const c of [5,6])if(st(c)<=st(c-1)-.02999999)signal(c,2,'隣の内艇より展示STが0.03秒以上速い');
 }
 const map=new Map(base.map(x=>[x.boat,x.score]));
 const combos=enumerateScenarioOrders(fixed).map(order=>{
  const b=order[1],c=order[2],bc=byBoat.get(b).course,cc=byBoat.get(c).course;
  // Course counts from 168 conditional finishes (both days). Conservative trial
  // log adjustment; arbitrary weights, not learned or calibrated probabilities.
  const strength=.56*map.get(1)+.29*(map.get(b)+(recent.get(b)?.secondPoints||0))+.15*(map.get(c)+(recent.get(c)?.thirdPoints||0))
   +1.5*Math.log((second[bc]+1)/34)+1.5*Math.log((third[cc]+1)/34)+(podium.get(b)||0)+(podium.get(c)||0)+(officialPositionAdjustments?.get(b)?.second||0)+(officialPositionAdjustments?.get(c)?.third||0);
  return {order,strength};
 });
 combos.sort((a,b)=>b.strength-a.strength||a.order.join('').localeCompare(b.order.join('')));
 return {ready:true,main:combos.slice(0,6).map(x=>x.order),upset:combos.slice(6,12).map(x=>x.order),total:combos.length,signals,numeric,exOK,recentOK};
}
// Compare against the same course's pooled rate, not against a different course.
function rankOfficialPositionTrial(base,fixed,evidence,recent){
 const data=evidence?.courseStats,starts=evidence?.start;
 if(data?.ready!==true||data.courseBasis!=='verified_exhibition_course'||!Array.isArray(data.rows)||data.rows.length!==6||!Array.isArray(starts)||starts.length!==6||new Set(data.rows.map(x=>x.boat)).size!==6||new Set(data.rows.map(x=>x.racerId)).size!==6)return {ready:false,reason:'公式コース成績・展示進入の照合不足'};
 const adjustments=new Map();
 for(const row of data.rows){
  if(!starts.some(x=>x.boat===row.boat&&x.course===row.course)||row.status!=='available'||!Number.isInteger(row.normalFinishes)||row.normalFinishes<=0||row.priorStrength!==20||!Array.isArray(row.pooledRates)||!Array.isArray(row.smoothedRates)||row.pooledRates.length!==3||row.smoothedRates.length!==3||![...row.pooledRates,...row.smoothedRates].every(x=>Number.isFinite(x)&&x>0&&x<=1))return {ready:false,reason:'6艇の着順別成績・標本数が未確認'};
  // Tentative bounded log ratios; preserve original course and ST contributions.
  const points=i=>Math.max(-3,Math.min(3,3*Math.log(row.smoothedRates[i]/row.pooledRates[i])));
  adjustments.set(row.boat,{boat:row.boat,course:row.course,n:row.normalFinishes,second:points(1),third:points(2)});
 }
 const trial=rankInnerWinnerCourseTrial(base,fixed,evidence,recent,adjustments);
 return trial.ready?{...trial,method:'official_position_shrink20_log3_v1',adjustments:[...adjustments.values()]}:trial;
}
function buildScenarioResearchRecord(d,conditions,basePicks,trial,baseWithRecent,recent,recordedAt,officialTrial=null){
 const validTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const deadline=d.scenarioEvidence?.deadlineAt||null,generated=d.scenarioEvidence?.generatedAt||null;
 const jstDay=x=>new Date(Date.parse(x)+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 if(!/^20[0-9]{6}$/.test(d.date)||!Number.isInteger(Number(d.venue))||Number(d.venue)<1||Number(d.venue)>24||!Number.isInteger(Number(d.race))||Number(d.race)<1||Number(d.race)>12||!basePicks?.ready||!validTime(recordedAt))return null;
 const timeVerified=validTime(deadline)&&validTime(generated)&&jstDay(deadline)===d.date&&jstDay(generated)===d.date&&Date.parse(generated)<Date.parse(deadline);
 const clientConsistent=timeVerified&&Date.parse(recordedAt)>=Date.parse(generated)-5000&&Date.parse(recordedAt)<Date.parse(deadline);
 return {schema:1,date:d.date,venue:Number(d.venue),race:Number(d.race),conditions:conditions.map(x=>x.slice()),recordedAt,generatedAt:generated,deadlineAt:deadline,serverResponseBeforeDeadline:timeVerified,deviceTimeConsistent:clientConsistent,source:'device_record_not_server_attested',model:'scenario-course-trial-v1',baseMethod:d.method,baseScores:d.rankedScores,baseWithRecent,recent:recent||null,evidence:d.scenarioEvidence||null,adjustments:{exhibition:d.exhibitionAdjustmentApplied===true,start:d.startAdjustmentApplied===true,averageSTSubstitutions:d.averageSTSubstitutions||[]},baseline:basePicks,research:trial,officialPositionTrial:officialTrial};
}
// Compare only matched, pre-deadline device records; one snapshot per race.
function selectScenarioAuditRecords(records,date){
 const validTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const jstDay=x=>new Date(Date.parse(x)+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 const byRace=new Map(),excluded={otherConditions:0,invalid:0,researchUnavailable:0,duplicates:0};
 const validPicks=p=>p?.ready===true&&Array.isArray(p.main)&&Array.isArray(p.upset)&&p.main.length===6&&p.upset.length===6&&[...p.main,...p.upset].every(x=>Array.isArray(x)&&x.length===3&&x[0]===1&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===12;
 for(const r of records){
  if(r?.schema!==1||r.date!==date||r.model!=='scenario-course-trial-v1'||!Number.isInteger(r.venue)||r.venue<1||r.venue>24||!Number.isInteger(r.race)||r.race<1||r.race>12){excluded.invalid++;continue;}
  if(!Array.isArray(r.conditions)||r.conditions.length!==3||!r.conditions.every(Array.isArray)||r.conditions[0].length!==1||r.conditions[0][0]!==1||r.conditions[1].length||r.conditions[2].length){excluded.otherConditions++;continue;}
  if(!validTime(r.generatedAt)||!validTime(r.deadlineAt)||!validTime(r.recordedAt)||jstDay(r.generatedAt)!==date||jstDay(r.deadlineAt)!==date||Date.parse(r.generatedAt)>=Date.parse(r.deadlineAt)||Date.parse(r.recordedAt)<Date.parse(r.generatedAt)-5000||Date.parse(r.recordedAt)>=Date.parse(r.deadlineAt)||r.serverResponseBeforeDeadline!==true||r.deviceTimeConsistent!==true||!validPicks(r.baseline)){excluded.invalid++;continue;}
  const key=r.venue+':'+r.race,old=byRace.get(key);
  // Choose latest eligible record before looking at results, not best outcome.
  if(old)excluded.duplicates++;
  if(!old||Date.parse(r.generatedAt)>Date.parse(old.generatedAt)||(r.generatedAt===old.generatedAt&&r.recordedAt>old.recordedAt))byRace.set(key,r);
 }
 const paired=[];
 for(const r of byRace.values()){
  const starts=r.evidence?.start;
  if(!validPicks(r.research)||!Array.isArray(starts)||starts.length!==6||new Set(starts.map(x=>x.boat)).size!==6||new Set(starts.map(x=>x.course)).size!==6||!starts.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)||starts.find(x=>x.boat===1)?.course!==1){excluded.researchUnavailable++;continue;}
  paired.push(r);
 }
 return {records:paired.sort((a,b)=>a.venue-b.venue||a.race-b.race),excluded};
}
function summarizeScenarioAudit(records,results){
 const empty=()=>({main:0,total:0,secondTop:0,thirdTop:0,secondCover:0,thirdCover:0,course:Array.from({length:6},(_,i)=>({course:i+1,actual2:0,actual3:0,secondTop:0,thirdTop:0,secondCover:0,thirdCover:0}))});
 const overall={n:0,baseline:empty(),research:empty()},conditional={n:0,baseline:empty(),research:empty()},pending=[],details=[];
 const count=(group,record,actual)=>{
  group.n++;
  const course=new Map(record.evidence.start.map(x=>[x.boat,x.course]));
  for(const method of ['baseline','research']){
   const m=group[method],p=record[method],all=[...p.main,...p.upset],key=actual.join('-'),top=p.main[0];
   const h2=top[1]===actual[1],h3=top[2]===actual[2],c2=p.main.some(x=>x[1]===actual[1]),c3=p.main.some(x=>x[2]===actual[2]);
   m.main+=Number(p.main.some(x=>x.join('-')===key));m.total+=Number(all.some(x=>x.join('-')===key));
   m.secondTop+=Number(h2);m.thirdTop+=Number(h3);m.secondCover+=Number(c2);m.thirdCover+=Number(c3);
   const a=m.course[course.get(actual[1])-1],b=m.course[course.get(actual[2])-1];
   a.actual2++;a.secondTop+=Number(h2);a.secondCover+=Number(c2);b.actual3++;b.thirdTop+=Number(h3);b.thirdCover+=Number(c3);
  }
 };
 for(const r of records){
  const key=r.venue+':'+r.race,d=results.get(key),order=d?.finishOrder;
  if(d?.verified!==true||d.date!==r.date||Number(d.venue)!==r.venue||Number(d.race)!==r.race||!Array.isArray(order)||order.length!==6||new Set(order).size!==6||!order.every(b=>Number.isInteger(b)&&b>=1&&b<=6)){
   pending.push({venue:r.venue,race:r.race,reason:d?.reason||'official_result_unverified'});continue;
  }
  const actual=order.slice(0,3);count(overall,r,actual);if(actual[0]===1)count(conditional,r,actual);
  const compare=p=>({main:p.main.some(x=>x.join('-')===actual.join('-')),total:[...p.main,...p.upset].some(x=>x.join('-')===actual.join('-')),secondCover:p.main.some(x=>x[1]===actual[1]),thirdCover:p.main.some(x=>x[2]===actual[2])});
  details.push({venue:r.venue,race:r.race,actual,baseline:compare(r.baseline),research:compare(r.research)});
 }
 return {overall,conditional,pending,details};
}
(function(){
 const selectors=['scenarioFirst','scenarioSecond','scenarioThird'].map(id=>document.getElementById(id));
 const button=document.getElementById('runScenarioPrediction'),clear=document.getElementById('clearScenarioPrediction'),status=document.getElementById('scenarioPredictionStatus'),out=document.getElementById('scenarioPredictionOutput');
 const trialOut=document.getElementById('scenarioCourseTrialOutput'),courseOut=document.getElementById('scenarioOfficialCourseStats'),officialTrialOut=document.getElementById('officialPositionTrialOutput');
 function renderOfficialCourseStats(data){
  if(!data?.ready){courseOut.textContent='公式コース成績を確認できません：'+(data?.reason||'未取得');return;}
  const lines=['公式集計期間：'+data.periodStart+' ～ '+data.periodEnd,'進入：'+(data.courseBasis==='verified_exhibition_course'?'展示6艇確認済み':'枠番による仮定・進入未確認'),'取得 '+data.available+'/6艇',''];
  for(const x of data.rows){const rate=i=>x.rates?x.rates[i].toFixed(1)+'%（'+x.finishCounts[i]+'/'+x.normalFinishes+'）':'未算出';lines.push(x.boat+'号艇／'+x.course+'コース／登録 '+x.racerId+'：1着 '+rate(0)+'、2着 '+rate(1)+'、3着 '+rate(2)+'／進入 '+(x.entries??'不明')+'回'+(x.normalFinishes!==null&&x.normalFinishes<10?' ※通常完走10回未満':'') );}
  courseOut.textContent=lines.join('\\n');
 }
 const archiveStatus=document.getElementById('scenarioArchiveStatus'),archiveOutput=document.getElementById('scenarioArchiveOutput');
 const archivePrefix='boatScore2:scenario-research:v1:';
 function readArchive(){
  const date=dateCode(),records=[];
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k||!k.startsWith(archivePrefix+date+':'))continue;
   try{const r=JSON.parse(localStorage.getItem(k));if(r?.schema===1&&r.date===date)records.push(r);}catch{}
  }
  return records.sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt));
 }
 function saveArchive(d,conditions,picks,trial,scores,recent,officialTrial){
  try{
   const record=buildScenarioResearchRecord(d,conditions,picks,trial,scores,recent,new Date().toISOString(),officialTrial);
   if(!record)throw Error('記録形式不正');
   if(!record.serverResponseBeforeDeadline||!record.deviceTimeConsistent){archiveStatus.textContent='締切前時刻を確認できないため研究記録に保存しません。';return;}
   const key=archivePrefix+record.date+':'+record.venue+':'+record.race+':'+crypto.randomUUID();
   localStorage.setItem(key,JSON.stringify(record));
   archiveStatus.textContent='端末に自動記録済み：'+new Date(record.recordedAt).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo'})+'／'+readArchive().length+'件（選択日）';
  }catch(e){archiveStatus.textContent='端末保存失敗：'+String(e.message||e).slice(0,80);}
 }
 document.getElementById('scenarioArchiveList').addEventListener('click',()=>{
  try{
   const records=readArchive(),races=new Set(records.map(r=>r.venue+':'+r.race));
   archiveOutput.textContent='記録 '+records.length+'件／'+races.size+'レース\n'+records.map(r=>r.venue+'場 '+r.race+'R '+new Date(r.recordedAt).toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo'})+' 条件 '+r.conditions.map(x=>x.join('・')||'全艇').join('/')+'／研究 '+(r.research.ready?'あり':'保留')).join('\n');
  }catch(e){archiveOutput.textContent='記録読込失敗：'+String(e.message||e).slice(0,80);}
 });
 document.getElementById('scenarioArchiveExport').addEventListener('click',()=>{
  try{
   const records=readArchive();if(!records.length){archiveOutput.textContent='選択日の記録はありません。';return;}
   const url=URL.createObjectURL(new Blob([JSON.stringify({date:dateCode(),source:'device_record_not_server_attested',records},null,2)],{type:'application/json'})),link=document.createElement('a');
   link.href=url;link.download='boat-score-2-scenario-'+dateCode()+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   archiveOutput.textContent='JSON出力：'+records.length+'件。ブラウザーのダウンロードを確認してください。';
  }catch(e){archiveOutput.textContent='出力失敗：'+String(e.message||e).slice(0,80);}
 });
 const auditButton=document.getElementById('scenarioArchiveAudit'),auditStatus=document.getElementById('scenarioAuditStatus'),auditOutput=document.getElementById('scenarioAuditOutput');
 let auditGeneration=0,auditController=null;
 day.addEventListener('change',()=>{auditGeneration++;auditController?.abort();auditController=null;auditButton.disabled=false;auditStatus.textContent='';auditOutput.textContent='';});
 auditButton.addEventListener('click',async()=>{
  auditController?.abort();auditController=new AbortController();
  const signal=auditController.signal,token=++auditGeneration,date=dateCode(),active=()=>token===auditGeneration&&!signal.aborted&&dateCode()===date;
  auditButton.disabled=true;auditOutput.textContent='';auditStatus.textContent='保存予想を確認中…';
  try{
   const {records,excluded}=selectScenarioAuditRecords(readArchive(),date),results=new Map();
   const exclusion='対象：1着1号艇のみ固定・2/3着指定なし・両方式あり。各R最新1件。\n除外：別条件 '+excluded.otherConditions+'／時刻・形式 '+excluded.invalid+'／研究保留 '+excluded.researchUnavailable+'／重複記録 '+excluded.duplicates;
   if(!records.length){auditOutput.textContent=exclusion+'\n対象記録なし';auditStatus.textContent='照合対象なし';return;}
   for(let i=0;i<records.length;i+=3){
    if(!active())return;
    auditStatus.textContent='公式結果照合 '+i+'/'+records.length;
    await Promise.all(records.slice(i,i+3).map(async r=>{
     const k=r.venue+':'+r.race;
     try{
      const response=await fetch('/api/official/result?'+new URLSearchParams({date,venue:String(r.venue),race:String(r.race)}),{signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
      const d=await response.json();results.set(k,response.ok?d:{reason:'HTTP '+response.status});
     }catch(e){results.set(k,{reason:'公式結果取得失敗'});}
    }));
   }
   if(!active())return;
   const a=summarizeScenarioAudit(records,results);
   const validOfficial=p=>p?.ready===true&&p.method==='official_position_shrink20_log3_v1'&&Array.isArray(p.main)&&Array.isArray(p.upset)&&p.main.length===6&&p.upset.length===6&&[...p.main,...p.upset].every(x=>Array.isArray(x)&&x.length===3&&x[0]===1&&new Set(x).size===3&&x.every(b=>Number.isInteger(b)&&b>=1&&b<=6))&&new Set([...p.main,...p.upset].map(x=>x.join('-'))).size===12;
   const officialPair=summarizeScenarioAudit(records.filter(r=>validOfficial(r.officialPositionTrial)).map(r=>({...r,baseline:r.research,research:r.officialPositionTrial})),results);
   const rate=(x,n)=>n?x+'/'+n+' ('+(100*x/n).toFixed(1)+'%)':'対象なし';
   const lines=[exclusion,'端末保存記録（サーバー証明なし）・展示コースで集計','公式6艇確定 '+a.overall.n+'/'+records.length+'R、未確認 '+a.pending.length+'R（分母外）'];
   for(const [label,g] of [['全照合レース（1号艇が負けた場合も含む）',a.overall],['1号艇勝利レースのみ（条件付き分析）',a.conditional]]){
    lines.push('',label+' '+g.n+'R','従来 ／ 研究');
    for(const [name,k] of [['三連単 本命6点','main'],['三連単 全12点','total'],['2着 第1候補','secondTop'],['3着 第1候補','thirdTop'],['2着 6点内候補','secondCover'],['3着 6点内候補','thirdCover']])lines.push(name+'：'+rate(g.baseline[k],g.n)+' ／ '+rate(g.research[k],g.n));
   }
   lines.push('','1号艇勝利時の展示コース別：実入賞件数に対する候補カバー（従来／研究）');
   for(let i=1;i<6;i++){
    const b=a.conditional.baseline.course[i],r=a.conditional.research.course[i];
    lines.push((i+1)+'コース 2着 '+rate(b.secondCover,b.actual2)+' ／ '+rate(r.secondCover,r.actual2)+'、3着 '+rate(b.thirdCover,b.actual3)+' ／ '+rate(r.thirdCover,r.actual3));
   }
   lines.push('','選手別補正の独立比較（同一記録の現研究／選手別補正）');
   for(const [label,g] of [['全照合',officialPair.overall],['1号艇勝利限定',officialPair.conditional]]){
    lines.push(label+' '+g.n+'R');
    for(const [name,k] of [['本命6点','main'],['全12点','total'],['2着第1候補','secondTop'],['3着第1候補','thirdTop'],['2着6点内候補','secondCover'],['3着6点内候補','thirdCover']])lines.push(name+'：'+rate(g.baseline[k],g.n)+' ／ '+rate(g.research[k],g.n));
   }
   lines.push('','個別結果（本命／全12点）');
   const mark=x=>(x.main?'○':'×')+'/'+(x.total?'○':'×');
   for(const d of a.details)lines.push(d.venue+'場 '+d.race+'R '+d.actual.join('-')+' 従来 '+mark(d.baseline)+' 研究 '+mark(d.research)+'｜2着候補 '+(d.baseline.secondCover?'○':'×')+'/'+(d.research.secondCover?'○':'×')+' 3着候補 '+(d.baseline.thirdCover?'○':'×')+'/'+(d.research.thirdCover?'○':'×'));
   if(a.pending.length){lines.push('','未確認・非標準結果等（的中判定なし）');for(const d of a.pending)lines.push(d.venue+'場 '+d.race+'R '+d.reason);}
   auditOutput.textContent=lines.join('\n');auditStatus.textContent='照合終了 '+a.overall.n+'R／未確認 '+a.pending.length+'R';
  }catch(e){if(active())auditStatus.textContent='照合失敗：'+String(e.message||e).slice(0,100);}
  finally{if(token===auditGeneration){auditButton.disabled=false;auditController=null;}}
 });
 let generation=0,controller=null;
 const selected=()=>dateCode()+':'+venue.value+':'+race.value;
 const fixed=()=>selectors.map(x=>Array.from(x.querySelectorAll('button[aria-pressed="true"]')).map(b=>Number(b.dataset.boat)));
 const count=document.getElementById('scenarioCombinationCount');
 function toggleBoat(b,pressed){
  b.setAttribute('aria-pressed',String(pressed));
  b.style.borderColor=pressed?'#38bdf8':'#64748b';
  b.style.boxShadow=pressed?'0 0 0 1px #38bdf8':'none';
  b.querySelector('span').textContent=pressed?'✓':'□';
 }
 function refreshConditions(){
  const condition=fixed(),orders=enumerateScenarioOrders(condition);
  selectors.forEach((x,i)=>document.getElementById(x.id+'Summary').textContent=condition[i].length?condition[i].join('・')+'号艇':'指定なし');
  count.textContent='条件内 '+(orders?.length??0)+'通り'+(condition.every(x=>!x.length)?'（指定なし）':'');
  if(orders?.length===0)status.textContent='成立する組み合わせがありません。選択を変更してください。';
 }
 function invalidate(reset=false){
  generation++;if(controller)controller.abort();controller=null;button.disabled=false;
  if(reset)selectors.forEach(x=>x.querySelectorAll('button[data-boat]').forEach(b=>toggleBoat(b,false)));
  out.replaceChildren();out.style.color='';
  trialOut.textContent='1着を1号艇だけに指定して比較できます。';trialOut.style.color='';courseOut.textContent='予想実行後に表示します。';officialTrialOut.textContent='1号艇1着固定で比較できます。';officialTrialOut.style.color='';
  archiveStatus.textContent='予想実行時に自動記録します。';archiveOutput.textContent='';
  status.textContent='着順を1つ以上指定して、指定条件で予想を押してください。';
  refreshConditions();
 }
 selectors.forEach(x=>x.addEventListener('click',e=>{
  const b=e.target.closest('button[data-boat]');
  if(!b||!x.contains(b))return;
  toggleBoat(b,b.getAttribute('aria-pressed')!=='true');invalidate(false);
 }));
 [day,venue,race].forEach(x=>x.addEventListener('change',()=>invalidate(true)));
 clear.addEventListener('click',()=>invalidate(true));
 button.addEventListener('click',async()=>{
  invalidate(false);const condition=fixed();
  if(!condition.some(x=>x.length)){status.textContent='1着・2着・3着のいずれかを指定してください。';return;}
  if(!enumerateScenarioOrders(condition)?.length){status.textContent='成立する組み合わせがありません。選択を変更してください。';return;}
  if(!day.value||!venue.value||!race.value||venue.disabled||race.disabled){status.textContent='開催日・競艇場・レースを選択してください。';return;}
  const key=selected(),token=generation,date=dateCode(),v=venue.value,r=race.value;
  controller=new AbortController();const signal=controller.signal;
  const active=()=>token===generation&&!signal.aborted&&key===selected();
  button.disabled=true;status.textContent='指定レースの公式成績と直前情報を確認中…';
  try{
   const res=await fetch('/api/predict/selected-race?'+new URLSearchParams({date,venue:v,race:r,mode:'beforeinfo'}),{signal:AbortSignal.any([signal,AbortSignal.timeout(55000)])});
   const d=await res.json();
   if(!active())return;
   if(!res.ok||d.ready!==true||d.date!==date||Number(d.venue)!==Number(v)||Number(d.race)!==Number(r))throw Error('公式6艇の情報が未確認です');
   if(d.method!=='average_national_local_winrate70_motor30_unvalidated')throw Error('全国・当地勝率の6艇照合ができていません');
   const missingBefore=d.exhibitionAdjustmentApplied!==true||d.startAdjustmentApplied!==true;
   const recent=recent50SupplementForSelection();
   const scores=Array.isArray(d.rankedScores)?d.rankedScores.map(x=>({boat:x.boat,score:x.score+(recent?.find(y=>y.boat===x.boat)?.points??0)})):[];
   const picks=rankScenarioCombinations(scores,condition);
   if(!picks.ready)throw Error('6艇の評価点または指定条件が不正です');
   const label=condition.map((x,i)=>(i+1)+'着：'+(x.length?x.join('・')+'号艇':'指定なし')).join(' ／ ');
   const fmt=a=>a.length?a.map((x,i)=>(i+1)+'. '+x.join('-')).join('\n'):'該当なし';
   status.textContent=label+'（条件内 '+picks.total+'通り）';
   out.style.color=missingBefore||!recent?'#fbbf24':'';
   officialTrialOut.style.color=missingBefore?'#fbbf24':'';
   const trial=rankInnerWinnerCourseTrial(d.rankedScores,condition,d.scenarioEvidence,recent);
   const officialTrial=rankOfficialPositionTrial(d.rankedScores,condition,d.scenarioEvidence,recent);
   saveArchive(d,condition,picks,trial,scores,recent,officialTrial);
   officialTrialOut.textContent=officialTrial.ready?'【選手別補正研究】本命 '+officialTrial.main.length+'点\n'+fmt(officialTrial.main)+'\n別候補 '+officialTrial.upset.length+'点\n'+fmt(officialTrial.upset)+'\n\n2着／3着の仮補正点（通常完走数）\n'+officialTrial.adjustments.map(x=>x.boat+'号艇 '+x.second.toFixed(2)+'／'+x.third.toFixed(2)+'（'+x.n+'走）').join('\n'):officialTrial.reason;
   renderOfficialCourseStats(d.scenarioEvidence?.courseStats);
   trialOut.style.color=trial.ready&&(missingBefore||!trial.numeric||!trial.recentOK)?'#fbbf24':'';
   trialOut.textContent=trial.ready?'【研究方式 本命 '+trial.main.length+'点】\n'+fmt(trial.main)+'\n\n【別候補 '+trial.upset.length+'点】\n'+fmt(trial.upset)+'\n\n着順別コース傾向：反映（11/24・25の168R）\n近況データ：'+(trial.recentOK?'2着率・3着率を個別加点（全コース）':'未取得・加点なし')+'\n隣接ST：'+(trial.numeric?'数値6艇確認':'F/Lまたは数値不足・隣接補正なし')+'\n展示タイム：'+(trial.exOK?'6艇確認':'追加条件未確認')+'\n追加条件：'+(trial.signals.length?trial.signals.map(x=>x.boat+'号艇：'+x.label+'（+'+x.points+'仮点）').join('\n'):'該当なし')+'\n※展開仮説の比較試算。的中率改善は未検証。':trial.reason;
   out.textContent=(missingBefore?'【暫定予想：直前情報未確認・不足】\n':'')+'【本命 '+picks.main.length+'点】\n'+fmt(picks.main)+'\n\n【穴・条件内の別候補 '+picks.upset.length+'点】\n'+fmt(picks.upset)+'\n\n【反映状況】\n全国＋当地勝率：合算と同順位になる平均方式（当地0.00は全国で代用）\nモーター：反映\n展示タイム：'+(d.exhibitionAdjustmentApplied?'反映':'未反映')+'\n展示ST：'+(d.startAdjustmentApplied?'反映':'未反映')+'\n直近50走データ：'+(recent?'6艇照合済み・加点':'未取得・確認済み公式情報のみで試算')+'\n風・波・進入：未反映\n※穴は条件内の別候補で、オッズによる分類ではありません。指定条件の成立確率・的中率は未検証です。';
  }catch(e){if(active())status.textContent='予想保留：'+e.message;}
  finally{if(token===generation){button.disabled=false;controller=null;}}
 });
})();
function updateCombinedPredictionPanel(){
 void renderSavedMorningBlue();
 const out=document.getElementById('combinedPredictionOutput');
 if(!out)return;
 const current=lastComparisonPrediction;
 if(!current||current.key!==dateCode()+':'+venue.value+':'+race.value){
  out.textContent='選択したレースの予想を実行してください。';return;
 }
 const d=current.data,recent=recent50SupplementForSelection();
 if(d.exhibitionAdjustmentApplied!==true&&d.startAdjustmentApplied!==true){
  out.textContent='保留：公式展示タイム・展示STのどちらも評価点に反映できません。';return;
 }
 if(!recent){
  const base=d.rankedScores;
  if(!Array.isArray(base)||base.length!==6||new Set(base.map(x=>Number(x.boat))).size!==6||
    !base.every(x=>Number.isInteger(Number(x.boat))&&Number(x.boat)>=1&&Number(x.boat)<=6&&Number.isFinite(x.score))){
   out.textContent='保留：公式6艇の評価点を確認できません。';return;
  }
  const picks=trialPicks(base.map(x=>({boat:Number(x.boat),score:x.score})));
  const format=arr=>arr.map((x,i)=>(i+1)+'. '+x.join('-')).join('\n');
  out.textContent='【公式直前情報のみ（近況データ未取得）】\n【本命】6点\n'+format(picks.main)+'\n\n【穴】6点\n'+format(picks.upset)+
   '\n\n【反映条件】\n公式展示タイム：'+(d.exhibitionAdjustmentApplied===true?'反映済み':'未反映')+
   '\n公式展示ST：'+(d.startAdjustmentApplied===true?'反映済み':'未反映')+
   '\n直近50走データ：未取得・加点なし\n※公式出走表の基礎点と照合済み直前補正のみ使用。風・波・進入の手入力補正は適用していません。試算・的中率未検証。';
  return;
 }
 const comparison=document.getElementById('recent50CompareOutput').textContent;
 const main=comparison.match(/【本命6点】\n反映前：[^\n]*\n反映後：([^\n]*)/);
 const upset=comparison.match(/【穴6点】\n反映前：[^\n]*\n反映後：([^\n]*)/);
 if(!main||!upset){out.textContent='保留：6艇の評価点と買い目を照合できません。';return;}
 const active=trialConditions.key===current.key?trialConditions:null;
 if(active&&(active.entry||active.wind)){
  const base=d.rankedScores;
  if(!Array.isArray(base)||base.length!==6||new Set(base.map(x=>Number(x.boat))).size!==6||
    !base.every(x=>Number.isInteger(Number(x.boat))&&Number.isFinite(x.score))){
   out.textContent='保留：進入・風の再計算に必要な公式6艇の点数がありません。';return;
  }
  const rows=base.map(x=>{
   const boat=Number(x.boat),recentPoints=recent.find(y=>y.boat===boat).points;
   const course=active.entry?active.entry.indexOf(boat)+1:boat;
   // Small, uncalibrated scenario adjustments: never label these as verified probabilities.
   const entryPoints=active.entry?(3.5-course)*.7:0;
   const windPoints=active.wind==='head'&&active.speed!==null?(course>=4?1:-1)*Math.min(active.speed,10)*.12:
     active.wind==='tail'&&active.speed!==null?(course<=3?1:-1)*Math.min(active.speed,10)*.12:0;
   return {boat,score:x.score+recentPoints+entryPoints+windPoints};
  });
  const picks=trialPicks(rows);
  const format=arr=>arr.map((x,i)=>(i+1)+'. '+x.join('-')).join('\n');
  out.textContent='【本命】6点\n'+format(picks.main)+'\n\n【穴】6点\n'+format(picks.upset)+
   '\n\n【手入力の試算条件】\n進入予測：'+(active.entry?active.entry.join('-'):'未入力')+
   '\n風：'+(active.wind?({head:'向かい風',tail:'追い風',cross:'横風',calm:'無風'}[active.wind])+' '+active.speed+'m/s':'未入力')+
   '\n展示タイム：'+(d.exhibitionAdjustmentApplied===true?'反映済み':'未反映')+' ／ 展示ST：'+(d.startAdjustmentApplied===true?'反映済み':'未反映')+'\n直近50走データ：6艇照合済み'+
   '\n※風・進入の加点は仮の感度設定で実測検証前です。横風は方向別の補正をしません。風・進入の手入力は公式情報ではありません。';
  return;
 }
 const lines=value=>value.split('、').map((x,i)=>(i+1)+'. '+x).join('\n');
 out.textContent='【本命】6点\n'+lines(main[1])+'\n\n【穴】6点\n'+lines(upset[1])+
  '\n\n【反映条件】\n公式展示タイム：'+(d.exhibitionAdjustmentApplied===true?'反映済み':'未反映')+'\n公式展示ST：'+(d.startAdjustmentApplied===true?'反映済み':'未反映')+'\n直近50走データ：6艇照合済み（最大10点加算）'+
  '\n※進入・風・波は未反映。50走のコース別成績は未確認。検証用の試算であり、的中率は未検証です。';
}
function updateRecent50Compare(){
 const out=document.getElementById('recent50CompareOutput'),current=lastComparisonPrediction;
 if(!current||current.key!==dateCode()+':'+venue.value+':'+race.value){out.textContent='選択したレースの予想を実行してください。';updateCombinedPredictionPanel();return;}
 const recent=recent50SupplementForSelection(),d=current.data;
 if(!recent){out.textContent='照合済み6艇の50走がありません。「TRACEデータ自動取得」を実行してください。';updateCombinedPredictionPanel();return;}
 const base=d.rankedScores;
 if(!Array.isArray(base)||base.length!==6||new Set(base.map(x=>Number(x.boat))).size!==6||
  !base.every(x=>Number.isInteger(Number(x.boat))&&Number(x.boat)>=1&&Number(x.boat)<=6&&typeof x.score==='number'&&Number.isFinite(x.score))){
  out.textContent='公式の6艇分の基礎点数が不足しています。';updateCombinedPredictionPanel();return;
 }
 const before=base.map(x=>({boat:Number(x.boat),score:x.score}));
 const after=before.map(x=>({boat:x.boat,score:x.score+recent.find(y=>y.boat===x.boat).points}));
 const picks=rows=>{
  const scores=new Map(rows.map(x=>[x.boat,x.score])),comb=[];
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
   if(a===b||a===c||b===c)continue;
   comb.push({boats:[a,b,c],strength:scores.get(a)*0.56+scores.get(b)*0.29+scores.get(c)*0.15});
  }
  comb.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
  const main=comb.slice(0,6).map(x=>x.boats),used=new Set(main.map(x=>x.join('-')));
  return {main,upset:comb.filter(x=>x.boats[0]>=4&&!used.has(x.boats.join('-'))).slice(0,6).map(x=>x.boats)};
 };
 const a=picks(before),b=picks(after),fmt=arr=>arr.map(x=>x.join('-')).join('、');
 if(a.upset.length!==6||b.upset.length!==6){out.textContent='6点ずつの買い目を生成できません。';updateCombinedPredictionPanel();return;}
 out.textContent='【反映前 → 反映後】\n'+before.slice().sort((x,y)=>x.boat-y.boat).map(x=>{
  const m=recent.find(y=>y.boat===x.boat);
  return x.boat+'号艇 '+x.score.toFixed(2)+' → '+(x.score+m.points).toFixed(2)+'点（+'+m.points.toFixed(2)+'）';
 }).join('\n')+'\n\n【本命6点】\n反映前：'+fmt(a.main)+'\n反映後：'+fmt(b.main)+
 '\n\n【穴6点】\n反映前：'+fmt(a.upset)+'\n反映後：'+fmt(b.upset)+
 '\n\n※反映前は既存の直前補正を含む点数です。50走のコース別成績は未確認。最大10点の単純加算による未検証の試算で、通常予想は変更しません。';
 updateCombinedPredictionPanel();
}
function updatePositionHeatmap(){
 const out=document.getElementById('positionHeatmapOutput'),v=verifiedMakulabo,d=lastComparisonPrediction;
 const key=dateCode()+':'+venue.value+':'+race.value;
 if(!v||v.key!==key||!Array.isArray(v.rows)||v.rows.length!==6){out.textContent='照合済み6艇のデータがありません。';return;}
 if(!d||d.key!==key||!Array.isArray(d.data.rankedScores)){out.textContent='このレースの予想を実行してください。';return;}
 const rows=v.rows;
 if(new Set(rows.map(x=>Number(x.boat))).size!==6||!rows.every(x=>Number.isInteger(x.runs)&&x.runs>0&&x.runs<=50&&Array.isArray(x.counts)&&x.counts.length===6&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts.reduce((a,b)=>a+b,0)===x.runs)){out.textContent='着順回数の検証ができません。';return;}
 const scores=new Map(d.data.rankedScores.map(x=>[Number(x.boat),x.score]));
 if(scores.size!==6||![1,2,3,4,5,6].every(x=>typeof scores.get(x)==='number'&&Number.isFinite(scores.get(x)))){out.textContent='基礎点数が不足しています。';return;}
 const m=new Map(rows.map(x=>[Number(x.boat),x])),comb=[];
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  if(a===b||a===c||b===c)continue;
  const before=scores.get(a)*.56+scores.get(b)*.29+scores.get(c)*.15;
  const extra=10*(m.get(a).counts[0]/m.get(a).runs+m.get(b).counts[1]/m.get(b).runs+m.get(c).counts[2]/m.get(c).runs)/3;
  comb.push({label:a+'-'+b+'-'+c,first:a,before,after:before+extra});
 }
 const top=(k,filter)=>comb.filter(filter).sort((x,y)=>y[k]-x[k]||x.label.localeCompare(y.label)).slice(0,6).map(x=>x.label).join('、');
 out.textContent='【50走の着順回数】\n'+rows.slice().sort((a,b)=>a.boat-b.boat).map(x=>x.boat+'号艇 '+x.runs+'走：1着'+x.counts[0]+'／2着'+x.counts[1]+'／3着'+x.counts[2]).join('\n')+
 '\n\n【本命6点】\n反映前：'+top('before',()=>true)+'\n反映後：'+top('after',()=>true)+
 '\n\n【外枠1着・穴6点】\n反映前：'+top('before',x=>x.first>=4)+'\n反映後：'+top('after',x=>x.first>=4)+
 '\n\n※各着順の回数÷走数を着順別に最大10点加算する未検証の試算。外部提供元の「優位」指数そのものではありません。通常予想は変更しません。';
}
function recent50SupplementForSelection(){
 if(!verifiedMakulabo||verifiedMakulabo.key!==dateCode()+':'+venue.value+':'+race.value)return null;
 const rows=verifiedMakulabo.rows;
 if(verifiedMakulabo.partial===true||!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>Number(x.boat))).size!==6)return null;
 const values=rows.map(row=>{
  const counts=Array.isArray(row.counts)?row.counts.map(Number):null,runs=Number(row.runs);
  if(!Number.isInteger(Number(row.boat))||Number(row.boat)<1||Number(row.boat)>6||
     !Number.isInteger(runs)||runs<1||runs>50||!Array.isArray(counts)||counts.length!==6||
     !counts.every(n=>Number.isInteger(n)&&n>=0)||counts.reduce((a,b)=>a+b,0)!==runs)return null;
  return {boat:Number(row.boat),runs,winRate:counts[0]/runs*100,points:Math.round(counts[0]/runs*1000)/100,secondPoints:Math.round(counts[1]/runs*1000)/100,thirdPoints:Math.round(counts[2]/runs*1000)/100};
 });
 return values.every(Boolean)?values.sort((a,b)=>a.boat-b.boat):null;
}
function syncVerifiedMakulaboComparison(){
 const tbody=document.getElementById('comparisonBody');
 const key=dateCode()+':'+venue.value+':'+race.value;const automatic=verifiedMakulabo?.key===key?verifiedMakulabo.rows:[];const manual=manualMakulabo?.key===key?manualMakulabo.rows:[];
 let updated=0;
 const trs=Array.from(tbody.querySelectorAll('tr'));
 for(const tr of trs){
  const boat=Number((tr.cells[0]?.textContent||'').match(/^[1-6]/)?.[0]);
  const auto=automatic.find(x=>Number(x.boat)===boat);const input=manual.find(x=>x.boat===boat);const row=auto||(input?{runs:input.sampleSize,counts:input.finishCounts}:null);
  if(!row||tr.cells.length!==18||row.verified===false)continue;
  // The API has already checked all six official racer identities. Match by boat here;
  // presentation names can contain different spacing and glyph variants.
  if(!Number.isFinite(row.runs)||row.runs<1||!Array.isArray(row.counts)||row.counts.length!==6)continue;
  tr.cells[17].textContent=(auto?'':'手入力参考 / ')+row.runs+'走 / 1着 '+(row.counts[0]/row.runs*100).toFixed(1)+'% / 2連 '+((row.counts[0]+row.counts[1])/row.runs*100).toFixed(1)+'% / 3連 '+((row.counts[0]+row.counts[1]+row.counts[2])/row.runs*100).toFixed(1)+'%';
  updated++;
 }
 return updated;
}
document.getElementById('searchMakulaboInBoatScore').onclick=async function(){
 const date=dateCode(),v=venue.value,r=race.value;
 const status=document.getElementById('makulaboSearchStatus'),result=document.getElementById('makulaboSearchResult');
 if(!/^20[0-9]{6}$/.test(date)||!v||!r){status.textContent='日付・競艇場・レースを選択してください。';return;}
 const token=++makulaboSearchToken;this.disabled=true;result.replaceChildren();status.textContent='直近50走データを取得中…（近況データ取得後、公式6艇の照合に時間がかかる場合があります）';
 try{
  const response=await fetch('/api/makulabo/heatmap?'+new URLSearchParams({date,venue:v,race:r}),{signal:AbortSignal.timeout(65000)});
  const data=await response.json();
  if(token!==makulaboSearchToken||date!==dateCode()||v!==venue.value||r!==race.value)return;
  if(!response.ok||data.last50Verified!==true||!Array.isArray(data.last50ByBoat)||data.last50ByBoat.length!==6){
   const diagnostic=data.last50ParseDiagnostics; const parseDetail=diagnostic?' 表の診断: 全行'+diagnostic.tableRowCount+'・有効行'+diagnostic.validRowCount+'・艇番['+(diagnostic.boatsFound||[]).join(',')+']・名前文字数['+(diagnostic.nameLengths||[]).join(',')+']・除外行['+(diagnostic.rejectedRows||[]).map(x=>x.boat+'号艇 '+x.reason+' 走数原文:'+x.rawRuns+' 平均原文:'+x.rawAverage+' 異常値:'+(x.invalidCountCells||[]).map(y=>y.finish+'着='+y.value).join('/')+' 走数:'+x.runs+' 着順合計:'+x.countSum+' 平均:'+x.average+' 計算:'+x.calculatedAverage).join('、')+']。':''; const comparison=data.last50IdentityComparison; const mismatches=Array.isArray(comparison?.mismatches)?comparison.mismatches:[]; const detail=mismatches.length?' 不一致: '+mismatches.map(x=>x.boat+'号艇 公式「'+x.officialName+'」／近況データ「'+(x.parsedName??'該当なし')+'」').join('、'):''; status.textContent='直近50走データ：6艇照合未完了。確認済みの艇のみ表示します。未掲載の艇は未確認です。黄色欄への反映は保存予想の表示で確認してください。';
   if(parseDetail||detail){
    const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('p');
    summary.textContent='取得エラーの詳細を表示';body.textContent='判定：'+(data.last50ParseReason||data.reason||data.last50Reason||'データ不足')+'。'+parseDetail+detail;
    body.style.cssText='overflow-wrap:anywhere;white-space:pre-wrap';details.append(summary,body);result.appendChild(details);
   }
   // Show independently verified source rows without promoting partial data to prediction inputs.
   const partial=Array.isArray(data.last50PartialRows)?data.last50PartialRows.filter(row=>row.verified===true&&Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&Number.isInteger(row.runs)&&row.runs>0&&Array.isArray(row.counts)&&row.counts.length===6&&row.counts.every(n=>Number.isInteger(n)&&n>=0)&&row.counts.reduce((sum,n)=>sum+n,0)===row.runs):[];
   if(partial.length){
    verifiedMakulabo={key:date+':'+v+':'+r,rows:partial,partial:true};
    const reflected=syncVerifiedMakulaboComparison();renderExperimental100PointPrediction();
    morningBlueGeneration++;void renderSavedMorningBlue();
    const partialStatus=document.createElement('p');partialStatus.textContent='選手比較表へ反映：'+reflected+'/'+partial.length+'艇（確認済み行のみ）。6艇一括比較は未完了です。黄色欄の反映状況は別途確認してください。';result.appendChild(partialStatus);
    const title=document.createElement('h3');title.textContent='近況データ取得済みの艇（部分表示）';result.appendChild(title);
    const note=document.createElement('p');note.textContent='公式選手名と艇番が一致した行のみ表示します。未掲載の艇は未確認です。6艇一括比較と黄色欄の部分反映は区別し、黄色欄の保存状況を確認してください。';result.appendChild(note);
    const table=document.createElement('table'),head=document.createElement('tr');
    ['艇','選手','1着','2着','3着','4着','5着','6着','走数','平均'].forEach(label=>{const th=document.createElement('th');th.textContent=label;head.appendChild(th);});table.appendChild(head);
    const byBoat=new Map(partial.map(row=>[row.boat,row]));
    const official=Array.isArray(data.last50IdentityComparison?.official)?data.last50IdentityComparison.official:[];
    for(let boat=1;boat<=6;boat++){
     const row=byBoat.get(boat),tr=document.createElement('tr');
     const values=row?[boat,row.name,...row.counts,row.runs,row.average]:[boat,official.find(x=>x.boat===boat)?.name||'未確認',...Array(8).fill('未確認')];
     values.forEach(value=>{const td=document.createElement('td');td.textContent=String(value);tr.appendChild(td);});table.appendChild(tr);
    }
    const scroll=document.createElement('div');scroll.style.cssText='max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch';table.style.cssText='border-collapse:collapse;font-size:13px;white-space:nowrap';for(const cell of table.querySelectorAll('th,td'))cell.style.cssText='border:1px solid #64748b;padding:5px';scroll.appendChild(table);result.appendChild(scroll);
   }
   return;
  }
  const table=document.createElement('table'),head=document.createElement('tr');
  ['艇','選手','1着','2着','3着','4着','5着','6着','走数','平均'].forEach(t=>{const th=document.createElement('th');th.textContent=t;head.appendChild(th);});table.appendChild(head);
  data.last50ByBoat.slice().sort((a,b)=>a.boat-b.boat).forEach(row=>{
   const tr=document.createElement('tr');
   [row.boat,row.name,...row.counts,row.runs,row.average].forEach(value=>{const td=document.createElement('td');td.textContent=String(value);tr.appendChild(td);});table.appendChild(tr);
  });result.appendChild(table);
  const rateTable=document.createElement('table'),rateHead=document.createElement('tr');
  ['艇','1着率','2連対率','3連対率'].forEach(label=>{const th=document.createElement('th');th.textContent=label;rateHead.appendChild(th);});rateTable.appendChild(rateHead);
  data.last50ByBoat.slice().sort((a,b)=>a.boat-b.boat).forEach(row=>{
   const tr=document.createElement('tr');
   const vals=[row.boat,(row.counts[0]/row.runs*100).toFixed(1)+'%',((row.counts[0]+row.counts[1])/row.runs*100).toFixed(1)+'%',((row.counts[0]+row.counts[1]+row.counts[2])/row.runs*100).toFixed(1)+'%'];
   vals.forEach(v=>{const td=document.createElement('td');td.textContent=String(v);tr.appendChild(td);});rateTable.appendChild(tr);
  });
  const heading=document.createElement('h3');heading.textContent='直近50走データの入賞率';result.appendChild(heading);result.appendChild(rateTable);
  verifiedMakulabo={key:date+':'+v+':'+r,rows:data.last50ByBoat};
   morningBlueGeneration++;updateRecent50Compare();
  updatePositionHeatmap();
  const updated=syncVerifiedMakulaboComparison();renderExperimental100PointPrediction();
  status.textContent='近況データ6艇の取得・照合成功。選手比較表への反映：'+updated+'/6艇。'+(lastComparisonPrediction?.key===date+':'+v+':'+r?'右側の「公式直前情報＋近況データ（取得時）の予想」を再計算しました。公式直前情報が不足する場合は保留を表示します。':'続けて「このレースを予想」を押すと、取得済みの公式直前情報と組み合わせて右側に試算します。')+(updated===0?'比較表の行数：'+document.getElementById('comparisonBody').querySelectorAll('tr').length+'。表示中の艇番と取得データの照合を確認してください。':'');
 }catch(e){if(token===makulaboSearchToken)status.textContent='自動検索に失敗しました：'+(e.name==='TimeoutError'?'65秒以内に取得・公式照合が完了しませんでした':'通信エラー（'+String(e.message||e).slice(0,80)+'）');}
 finally{if(token===makulaboSearchToken)this.disabled=false;}
};
for(const el of [day,venue,race])el.addEventListener('change',()=>{makulaboSearchToken++;verifiedMakulabo=null;manualMakulabo=null;document.getElementById('makulaboSearchResult').replaceChildren();document.getElementById('makulaboSearchStatus').textContent='';document.getElementById('searchMakulaboInBoatScore').disabled=false;updateCombinedPredictionPanel();});

let scheduleRequest=0,scheduleController=null;
async function refreshRunningVenues(){
 const token=++scheduleRequest,st=document.getElementById('scheduleStatus'),out=document.getElementById('scheduleOutput');
 if(scheduleController)scheduleController.abort();scheduleController=new AbortController();const controller=scheduleController;
 const selected=venue.value;st.textContent='公式開催場を照合中（競艇場の切り替えはいつでも可能）…';out.textContent='';
 const verified=new Set(),errors=[];let offset=0;
 for(let page=0;page<24;page++){
  if(token!==scheduleRequest||controller.signal.aborted)return;
  try{
   const response=await Promise.race([
    fetch('/api/official/active-venues?date='+dateCode()+'&offset='+offset,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])}),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('client_watchdog_timeout')),10500))
   ]);
   if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();
   if(token!==scheduleRequest)return;
   for(const v of data.verifiedVenues||[])if(Number.isInteger(v)&&v>=1&&v<=24)verified.add(v);
   for(const check of data.checks||[])if(check.status!=='race1_entry_verified')errors.push(names[check.venue-1]+': '+(check.reason||'未確認'));
   offset=data.nextOffset;
  }catch(e){if(token!==scheduleRequest||controller.signal.aborted)return;errors.push(names[offset]+': '+String(e.message||e));offset++;}
  st.textContent='公式1R照合 '+Math.min(offset??24,24)+'/24場／確認済み '+verified.size+'場（未確認 '+errors.length+'場）';
  out.textContent='確認済み：'+([...verified].sort((a,b)=>a-b).map(v=>names[v-1]).join('、')||'なし')+'\\n未確認：'+errors.slice(-6).join('／');
  if(offset==null)break;
 }

 if(token!==scheduleRequest)return;
 // Official 1R checks are not proof that every other venue is closed.
 // Highlight verified venues without removing unverified choices.
 for(const option of venue.options){if(!option.value)continue;const code=Number(option.value);option.textContent=names[code-1]+(verified.has(code)?' ✓':'');}
 st.textContent='公式1R照合済み '+verified.size+'場'+(errors.length?'／一部取得失敗':'')+'。✓は確認済み、無印は未確認（非開催とは限りません）。';
 if(!verified.size)out.textContent+='\\n開催場の一括確認はできませんでした。競艇場は手動で選択できます。';
}
let raceDataRequest=0,raceDataController=null;
// Browser-only cache of verified race cards, scoped to exact date/venue/race. Never cache missing statistics.
const previewRaceCardCache=new Map();
function getPreviewRaceCard(key){const entry=previewRaceCardCache.get(key);if(!entry)return null;const now=Date.now(),deadline=Date.parse(entry.data?.deadlineAt||'');const today=new Date(now+9*3600000).toISOString().slice(0,10).replace(/-/g,'');if(now-entry.savedAt>=120000||now<entry.savedAt||(key.split(':')[0]===today&&(!Number.isFinite(deadline)||now>=deadline-15*60000))){previewRaceCardCache.delete(key);return null;}return entry;}
function savePreviewRaceCard(key,data){if(data?.source==='morning_saved')return;if(data?.racersVerified!==true||data?.statsVerified!==true||data.racersByBoat?.length!==6||data.statsByBoat?.length!==6||new Set(data.racersByBoat.map(x=>x.boat)).size!==6||!data.statsByBoat.every(x=>data.racersByBoat.some(r=>r.boat===x.boat&&String(r.racerId)===String(x.racerId))))return;if(previewRaceCardCache.size>=24)previewRaceCardCache.delete(previewRaceCardCache.keys().next().value);previewRaceCardCache.set(key,{savedAt:Date.now(),data});}
let previewCardPending=null;
function cancelPreviewCard(){if(previewCardPending){previewCardPending.controller.abort();previewCardPending=null;}}
function requestPreviewCard(key,urlBase){const cached=getPreviewRaceCard(key);if(cached)return Promise.resolve({data:cached.data,cached:true});if(previewCardPending?.key===key)return previewCardPending.promise;cancelPreviewCard();const controller=new AbortController();const entry={key,controller,promise:null};entry.promise=(async()=>{try{const response=await fetch('/api/official/racers-only'+urlBase,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(26000)])});if(!response.ok)throw Error('公式出走表 HTTP '+response.status);const data=await response.json();if(!controller.signal.aborted)savePreviewRaceCard(key,data);return {data,cached:false};}catch(error){return {error};}finally{if(previewCardPending===entry)previewCardPending=null;}})();previewCardPending=entry;return entry.promise;}
function prefetchSelectedCard(){if(!day.value||!venue.value||!race.value||venue.disabled||race.disabled)return;const key=dateCode()+':'+venue.value+':'+race.value;const params='?'+new URLSearchParams({date:dateCode(),venue:venue.value,race:race.value});void requestPreviewCard(key,params);}
function clearRaceDisplay(){resetLegacyIndividualFit();morningBlueGeneration++;if(morningBluePending){morningBluePending.controller.abort();morningBluePending=null;}for(const id of ['predictCompact','localBasePrediction','combinedCompact','localCombinedPrediction','blueResearchGPlus']){const el=document.getElementById(id);if(el){el.textContent='選択レースの保存予想を確認してください';el.style.color='';}}cancelPreviewCard();document.getElementById('beforeinfoStatus').textContent='直前情報：未取得。選択レースの公式情報を確認してください。';raceDataRequest++;if(raceDataController){raceDataController.abort();raceDataController=null;}document.getElementById('load').disabled=false;document.getElementById('comparisonBody').replaceChildren();document.getElementById('finishRateSummary').textContent='選択中のレースの公式データは未確認です';document.getElementById('racerPoints').textContent='レースを選んで公式データを確認してください';document.getElementById('output').textContent='';document.getElementById('status').textContent='';}
day.addEventListener('change',()=>{scheduleRequest++;if(scheduleController){scheduleController.abort();scheduleController=null;}document.getElementById('scheduleOutput').textContent='';if(venue.value)refreshVerifiedRaces();else resetRaceChoices();document.getElementById('scheduleStatus').textContent='日付を変更しました。選択日の公式レース一覧を再確認します。';});
race.addEventListener('change',()=>{clearRaceDisplay();prefetchSelectedCard();void renderSavedMorningBlue();});

// Race selection is independent of the official site's availability.
// Prediction endpoints still require verified official six-racer data.
async function refreshVerifiedRaces(){
 clearRaceDisplay();
 race.replaceChildren(new Option('レースを選択',''));
 if(!venue.value){race.disabled=true;return;}
 for(let n=1;n<=12;n++)race.add(new Option(n+'R',String(n)));
 race.disabled=false;
 document.getElementById('status').textContent='1〜12Rを選択できます。レース選択は開催・出走表の確認を意味しません。予想時に公式6艇の情報を照合し、未確認なら予想を保留します。';
}
function resetRaceChoices(){
 clearRaceDisplay();race.replaceChildren(new Option('レースを選択',''));
 race.disabled=true;
 document.getElementById('status').textContent='';
}
venue.addEventListener('change',()=>{if(!venue.value){resetRaceChoices();return;}refreshVerifiedRaces();});
function formatVenueRanking(data){
 if(!data||!data.categories||typeof data.categories!=='object')return null;
 const labels={main:'本命候補',upset:'穴候補',chaos:'大荒れ候補'};
 const lines=['【選択場の暫定分析】','対象日: '+String(data.date||'未確認')+' / 場コード: '+String(data.venue??'未確認'),
 '照合: '+String(data.scanned??'未確認')+'R / 評価可能: '+String(data.eligible??'未確認')+'R / 保留: '+String(data.held??'未確認')+'R',
 '※暫定スコアであり、的中確率ではありません。'];
 for(const key of ['main','upset','chaos']){
  const rows=Array.isArray(data.categories[key])?data.categories[key]:[];
  lines.push('', '【'+labels[key]+'】');
  if(!rows.length){lines.push('候補なし');continue;}
  rows.slice(0,20).forEach((x,i)=>{
   const n=Number(x.race);
   const score=Number(x.score);
   lines.push((i+1)+'位  '+(Number.isInteger(n)&&n>=1&&n<=12?n+'R':'レース未確認')+
    ' / 暫定スコア '+(Number.isFinite(score)?score.toFixed(2):'未確認')+
    ' / 予想順位 '+(Array.isArray(x.predictedOrder)&&x.predictedOrder.length===6&&new Set(x.predictedOrder).size===6&&x.predictedOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6)?x.predictedOrder.join('-'):'未確認'));
  });
 }
 return lines.join('\n');
}
async function show(url,statusId,outId,button){const status=document.getElementById(statusId),out=document.getElementById(outId);button.disabled=true;status.textContent='公式情報を確認中…';out.textContent='';try{const res=await fetch(url);const data=await res.json();if(!res.ok)throw Error(data.error||'HTTP '+res.status);status.textContent='取得完了（未確認項目は推測しません）';out.textContent=outId==='screenOutput'?(formatVenueRanking(data)||JSON.stringify(data,null,2)):JSON.stringify(data,null,2)}catch(e){status.textContent='取得できませんでした: '+e.message}finally{button.disabled=false}}
function adminMorningOrderText(order,size){return axisSharedMorningOrderText(order,size);}
function adminMorningActual(info){return axisSharedMorningActual(info);}
function adminMorningRowsLabel(order,info){return String.fromCharCode(10)+'評価点順：'+order+String.fromCharCode(10)+'実際の着順（1〜3着）：'+adminMorningActual(info);}
function adminBoatOneResultLabel(info){const nl=String.fromCharCode(10);return nl+'評価点順：'+adminMorningOrderText(info.predictedOrder,6)+nl+'G方式：'+axisSharedMorningVerdict(info.ticketStatus)+nl+'1号艇：'+(info.status==='win'?'1着':info.status==='loss'?'1着以外':info.status==='excluded'?'集計対象外':'未確認')+nl+'実着順：'+adminMorningActual(info)+nl+'払戻金：'+axisSharedMorningPayout(info.payout)+nl+'G本命10点：'+(info.main?.map(x=>x.join('-')).join('、')||'保存なし')+nl+'G穴4点：'+(info.upset?.map(x=>x.join('-')).join('、')||'保存なし');}
function morningSettlementLabel(info){return (info.status==='excluded'?'集計対象外'+(info.exclusionReason?'（'+info.exclusionReason+'）':''):info.status==='hit'?'的中 🎯':info.status==='miss'?'ハズレ':'')+(Number.isSafeInteger(info.payout)&&info.payout>0?'　払戻 '+info.payout.toLocaleString('ja-JP')+'円':'');}
const morningCacheKey=date=>'boat-score-morning-'+date;
let morningSavedController=null,morningDeadlineController=null;
let morningViewGeneration=0;
function restoreMorningSnapshot(){const out=document.getElementById('morningOutput'),st=document.getElementById('morningStatus');try{const raw=localStorage.getItem(morningCacheKey(dateCode()));if(!raw){out.textContent='';st.textContent='この日の保存済み集計はありません';return;}const data=JSON.parse(raw);if(data.date!==dateCode()||typeof data.text!=='string')throw Error('invalid');out.textContent=data.text;st.textContent='端末保存の事前評価：'+new Date(data.savedAt).toLocaleString('ja-JP')+'（'+(data.complete?'完了':'途中')+'・最新データではありません）';}catch(e){out.textContent='';st.textContent='保存結果を読み込めません';}}
document.getElementById('day').addEventListener('change',restoreMorningSnapshot);
restoreMorningSnapshot();
document.getElementById('morningSaved').onclick=async function(){const st=document.getElementById('morningStatus'),out=document.getElementById('morningOutput');if(morningDeadlineController){morningDeadlineController.abort();morningDeadlineController=null;}if(morningSavedController)morningSavedController.abort();if(nationalMorningController)nationalMorningController.abort();const controller=new AbortController(),requestedDate=dateCode(),generation=++morningViewGeneration;morningSavedController=controller;const active=()=>!controller.signal.aborted&&generation===morningViewGeneration&&requestedDate===dateCode();this.disabled=true;const listHost=document.getElementById('morningLinks');if(listHost.dataset.savedDate!==requestedDate)listHost.replaceChildren();let responseReceived=false;document.getElementById('morningRankingStatus').textContent='保存ランキング確認中…';st.textContent='サーバー保存結果を確認中…';try{const res=await fetch('/api/morning/snapshot?date='+requestedDate,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});if(!res.headers.get('content-type')?.includes('application/json'))throw Error('保存データにアクセスできません（HTTP '+res.status+'）。保存の有無は未確認です。');const d=await res.json();if(!active())return;if(!res.ok)throw Error(d.message||d.error||'HTTP '+res.status);if(d.date!==requestedDate)throw Error('保存日が一致しません');responseReceived=true;const coverage=d.unifiedCoverage?.status==='verified'?d.unifiedCoverage:null;const morningComplete=coverage?coverage.totals.expected>0&&coverage.totals.morning===coverage.totals.expected:d.status==='completed'&&d.evidence?.unverifiedRecords===0;const lines=['朝8時のサーバー保存結果','更新: '+(d.updatedAt||'未確認'),'状態: '+(morningComplete?'朝イチ完了':'朝イチ未完了'),'確認済み: '+(coverage?coverage.byVenue.filter(x=>x.morningComplete).length:d.completedVenues.length)+'場 / 対象: '+d.venues.length+'場','正常な朝イチ: '+(coverage?coverage.totals.morning:d.evidence?.verifiedRecords??'未確認')+'R','取得失敗: '+(d.failedVenues||[]).length+'場 / 再試行上限: '+(d.exhaustedVenues||[]).length+'場','公式日程: '+(d.scheduleLastCheck==='verified'?'取得確認済み':d.scheduleLastCheck==='reused_previous_verified_schedule'?'以前の確認済み日程を使用':'未確認'),'各場の取得済みレース数: '+Object.entries(d.verifiedRacesByVenue||{}).map(([v,n])=>v+'場 '+n+'/12R').join(' / '),'従来方式の集計概要（比較用）・朝G2の選定は下の専用欄','締切前の保存証拠：'+(d.evidence?.verifiedRecords??'未確認')+'R / 証拠不足：'+(d.evidence?.unverifiedRecords??'未確認')+'R'];if(coverage){lines.push('【統合取得状況】','朝イチ '+coverage.totals.morning+'R / 締切前復旧 '+coverage.totals.recovery+'R / 未取得 '+coverage.totals.missing+'R','合計 '+coverage.totals.covered+'/'+coverage.totals.expected+'R');for(const v of coverage.byVenue)lines.push((names[v.venue-1]||v.venue+'場')+'：朝 '+v.morning+'R / 復旧 '+v.recovery+'R / 未取得 '+v.missing+'R');}else lines.push('統合取得状況：未確認');for(const [key,label] of [['main','本命'],['upset','穴'],['chaos','大荒れ'],['boatOne','1号艇1着期待度（仮順位）']]){const rows=key==='boatOne'?(d.boatOneRanking||[]):key==='chaos'&&d.researchSelection?d.researchSelection.rows:(d.verifiedCategories?.[key]||[]);lines.push(label+' TOP '+rows.length+'：'+(rows.length?rows.map((x,i)=>(i+1)+'. '+(names[Number(x.venue)-1]||x.venue+'場')+' '+x.race+'R').join(' / '):'該当なし'));}out.textContent=lines.join('\n');const links=document.getElementById('morningLinks');links.replaceChildren();links.dataset.savedDate=requestedDate;const title=document.createElement('p');title.textContent='保存日：'+String(d.date).slice(0,4)+'/'+String(d.date).slice(4,6)+'/'+String(d.date).slice(6,8)+'　各レースを押すと予想画面へ移動します。';links.appendChild(title);const evidenceNotice=document.createElement('small');evidenceNotice.textContent='締切前の保存確認：'+(d.evidence?.verifiedCandidates??'未確認')+'件 ／ 証拠不足：'+(d.evidence?.unverifiedCandidates??'未確認')+'件。証拠不足は表示・的中率検証から除外します。';links.appendChild(evidenceNotice);links.append(axisSharedG2MorningSelection(d,names,async(p,button)=>{clearSelectedPrediction();const status=document.getElementById('predictStatus');venue.value=String(p.venue);status.textContent=button.textContent+' の公式レース一覧を確認しています…';await refreshVerifiedRaces();if(!active()||venue.value!==String(p.venue)||dateCode()!==requestedDate)return;if(!Array.from(race.options).some(o=>o.value===String(p.race))){status.textContent='公式確認できないため選択できません';return;}race.value=String(p.race);race.dispatchEvent(new Event('change'));document.querySelector('#previewTabs button[data-panel=racePanel]').click();document.getElementById('predictSelected').scrollIntoView({block:'center'});status.textContent='朝G2対象レース選択済み';}));const legacyHost=document.createElement('details'),legacyHead=document.createElement('summary');legacyHead.textContent='従来方式の朝ランキング（比較用）';legacyHost.append(legacyHead);links.append(legacyHost);for(const [key,label] of [['main','本命が来やすい予想'],['upset','本命以外が来そうな予想'],['chaos','荒れて予想しにくいレース'],['boatOne','1号艇1着期待度ランキング（研究用）']]){const rows=key==='boatOne'?(d.boatOneRanking||[]):key==='chaos'&&d.researchSelection?d.researchSelection.rows:(d.verifiedCategories?.[key]||[]);const section=document.createElement('section');section.style.cssText='margin:12px 0;padding:12px;border:1px solid #64748b;border-radius:10px';const heading=document.createElement('h3');heading.textContent=label+(key==='chaos'&&d.researchSelection?'（研究10通り）':'')+' TOP '+rows.length+' / 20';section.appendChild(heading);if(key==='chaos'&&d.researchSelection){const note=document.createElement('small');note.textContent='全開催保存レースから研究指標50%以上を順位付け（最大20R）。研究指標は的中確率ではありません。';section.appendChild(note);}else if(key!=='boatOne'&&rows.length<20){const note=document.createElement('small');const total=d.evidence?.categoryCandidateCounts?.[key];note.textContent='不足 '+(20-rows.length)+'件：'+(Number.isInteger(total)&&total<20?'分類条件に該当する候補が '+total+'件のみ':'検証済み候補が '+rows.length+'件のみ');section.appendChild(note);}if(key!=='boatOne')section.appendChild(axisSharedMorningCategorySummary(rows,item=>key==='chaos'&&d.researchSelection?item.status:d.raceStatuses?.[item.venue+':'+item.race]?.status,key==='chaos'&&!!d.researchSelection));if(key==='boatOne'){const note=document.createElement('small');note.textContent='1号艇と他艇最高評価点との差で順位付け。勝率の実測・確率ではありません。締切前の保存済み6艇評価のみ。';section.appendChild(note);}if(!rows.length){const empty=document.createElement('p');empty.textContent='公式確認済みの対象レースがありません';section.appendChild(empty);}legacyHost.appendChild(section);for(const [rankIndex,item] of rows.entries()){try{const v=Number(item.venue),r=Number(item.race);if(!Number.isInteger(v)||v<1||v>24||!Number.isInteger(r)||r<1||r>12)continue;const b=axisSharedMorningRaceButton(rankIndex,names[v-1]||v+'場',r);b.textContent+=(key==='boatOne'&&Number.isFinite(item.score)?' ／ 評価差 '+(item.score>=0?'+':'')+item.score.toFixed(2):'');if(key==='chaos'&&d.researchSelection)b.style.padding='10px';b.dataset.morningOrder=adminMorningOrderText(item.predictedOrder,6);if(key==='chaos'&&d.researchSelection){const time=axisSharedMorningDeadline(item.deadlineAt);b.textContent+='　締切 '+time+'　'+(morningSettlementLabel(item)|| (item.status==='upcoming'?'締切前':'確認待ち'))+String.fromCharCode(10)+'評価点順（6艇）：'+adminMorningOrderText(item.predictedOrder,6)+String.fromCharCode(10)+'研究10通り：'+(Array.isArray(item.main)?item.main.filter(Array.isArray).map(t=>t.join('-')).join('、'):'未確認')+String.fromCharCode(10)+'実着順：'+axisSharedMorningActual(item)+String.fromCharCode(10)+'払戻金：'+axisSharedMorningPayout(item.payout);}else if(key!=='boatOne'){b.dataset.morningRace=v+':'+r;b.dataset.morningLabel=b.textContent;const info=d.raceStatuses?.[v+':'+r]||{};const styles={upcoming:['#fff','#172233','締切前'],pending:['#fde047','#292524','確認待ち'],hit:['#166534','#fff','的中 🎯'],miss:['#991b1b','#fff','ハズレ']};const style=styles[info.status]||styles.pending;const time=axisSharedMorningDeadline(info.deadlineAt);const reasonLabels={deadline_unverified:'締切未確認',prediction_evidence_missing:'予想保存不足',result_pending:'結果待ち',comparison_unverified:'照合未確認'};b.textContent+='　'+time+'　'+morningSettlementLabel(info)+adminMorningRowsLabel(b.dataset.morningOrder,info);b.style.padding='7px 9px';}else{const time=axisSharedMorningDeadline(item.deadlineAt,'締切未確認');b.textContent+='　'+time;b.dataset.boatOneRank=String(rankIndex+1);b.dataset.boatOneRace=v+':'+r;b.dataset.boatOneLabel=b.textContent;b.textContent+=adminBoatOneResultLabel(d.boatOneDisplay?.find(x=>x.rank===rankIndex+1&&x.venue===v&&x.race===r)||{});b.style.padding='7px 9px';}b.onclick=async()=>{clearSelectedPrediction();const status=document.getElementById('predictStatus');day.value=String(item.date).slice(0,4)+'-'+String(item.date).slice(4,6)+'-'+String(item.date).slice(6,8);venue.value=String(v);status.textContent=b.textContent+' の公式レース一覧を確認しています…';await refreshVerifiedRaces();if(venue.value!==String(v)||dateCode()!==String(item.date))return;const choice=Array.from(race.options).find(o=>o.value===String(r));if(!choice){status.textContent=b.textContent+' は現在公式確認できないため、予想対象に選択できません。';return;}race.value=String(r);race.dispatchEvent(new Event('change'));document.querySelector('#previewTabs button[data-panel=racePanel]').click();status.textContent='選択済み：'+b.textContent+'。予想ボタンを押してください。';document.getElementById('predictSelected').scrollIntoView({behavior:'smooth',block:'center'});};section.appendChild(b);}catch(error){const fallback=document.createElement('p');fallback.textContent=(names[Number(item?.venue)-1]||'開催場未確認')+' '+(item?.race||'?')+'R：詳細表示未確認';section.appendChild(fallback);console.warn('morning_row_render_failed',error?.name||'Error');}}}links.append(axisSharedMorningG2Section(d,names));const deadlineController=new AbortController();morningDeadlineController=deadlineController;Promise.resolve().then(async()=>{const venues=[...new Set([...links.querySelectorAll('button[data-morning-race]')].map(b=>Number(b.dataset.morningRace.split(':')[0])))];const statuses={};for(let i=0;i<venues.length;i+=3){if(!active()||deadlineController.signal.aborted)break;await Promise.allSettled(venues.slice(i,i+3).map(async v=>{const res=await fetch('/api/morning/snapshot?date='+requestedDate+'&refreshDeadlines=1&scope=venue&deadlineVenue='+v,{signal:AbortSignal.any([deadlineController.signal,AbortSignal.timeout(40000)])});if(!res.ok)return;const data=await res.json();for(const [id,info] of Object.entries(data.raceStatuses||{}))if(id.startsWith(v+':'))statuses[id]=info;}));}return {ok:true,json:async()=>({date:requestedDate,raceStatuses:statuses})};}).then(res=>{if(!res.ok)throw Error('HTTP '+res.status);return res.json();}).then(fresh=>{if(!active()||deadlineController.signal.aborted||fresh.date!==requestedDate)return;for(const button of links.querySelectorAll('button[data-morning-race]')){const info=fresh.raceStatuses?.[button.dataset.morningRace];if(!info)continue;const styles={upcoming:['#fff','#172233','締切前'],pending:['#fde047','#292524','確認待ち'],hit:['#166534','#fff','的中 🎯'],miss:['#991b1b','#fff','ハズレ']};const style=styles[info.status]||styles.pending;const reasons={deadline_unverified:'締切未確認',prediction_evidence_missing:'予想保存不足',result_pending:'結果待ち',comparison_unverified:'照合未確認'};const time=axisSharedMorningDeadline(info.deadlineAt);button.textContent=button.dataset.morningLabel+'　'+time+'　'+morningSettlementLabel(info)+adminMorningRowsLabel(button.dataset.morningOrder,info);}}).catch(()=>{}).finally(()=>{if(morningDeadlineController===deadlineController)morningDeadlineController=null;});st.textContent=morningComplete?'朝イチ保存完了':coverage&&coverage.totals.expected>0&&coverage.totals.missing===0?'統合取得完了（朝イチ不足あり）':'朝イチ保存途中・未確認';document.getElementById('morningRankingStatus').textContent='保存日：'+d.date+' ／ '+st.textContent+' ／ 朝イチ '+(coverage?coverage.totals.morning:d.evidence?.verifiedRecords??'未確認')+'R'+(coverage?' ／ 復旧 '+coverage.totals.recovery+'R':'');}catch(e){if(!active())return;const message=(responseReceived?'一覧表示の一部を確認できません：':'保存ランキングを取得できません：')+e.message;st.textContent=message;document.getElementById('morningRankingStatus').textContent=message;if(listHost.dataset.savedDate!==requestedDate)listHost.replaceChildren();}finally{if(morningSavedController===controller){morningSavedController=null;this.disabled=false;}}};
// Show the server's saved morning ranking automatically; never trigger expensive recalculation on page load.
queueMicrotask(()=>document.getElementById('morningSaved').click());
day.addEventListener('change',()=>{if(morningDeadlineController){morningDeadlineController.abort();morningDeadlineController=null;}if(morningSavedController)morningSavedController.abort();if(nationalMorningController)nationalMorningController.abort();const b=document.getElementById('morningSaved');b.disabled=false;b.click();});
let nationalMorningController=null;
document.getElementById('morningNational').onclick=async function(){
 const button=this,st=document.getElementById('morningStatus'),out=document.getElementById('morningOutput');
 if(nationalMorningController){nationalMorningController.abort();return;}
 const controller=new AbortController(),requestedDate=dateCode(),generation=++morningViewGeneration;nationalMorningController=controller;if(morningDeadlineController){morningDeadlineController.abort();morningDeadlineController=null;}if(morningSavedController)morningSavedController.abort();const active=()=>generation===morningViewGeneration&&requestedDate===dateCode();
 button.textContent='全国集計を中止';out.textContent='';st.textContent='開催場候補を確認中…';
 const grouped={main:[],upset:[],chaos:[]},failures=[],results=[];
 const labels={main:'本命',upset:'穴',chaos:'大荒れ'};
 const render=()=>{if(!active())return;const lines=['全国事前評価（暫定・未検証）','取得成功 '+results.length+'場／取得失敗 '+failures.length+'場'];
 for(const key of ['main','upset','chaos']){const top=grouped[key].slice().sort((a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race).slice(0,20);
 lines.push(labels[key]+' TOP '+top.length+'：'+(top.length?top.map((x,j)=>(j+1)+'. '+(names[Number(x.venue)-1]||x.venue+'場')+' '+x.race+'R').join(' / '):'確認できた候補なし'));}
 if(failures.length)lines.push('未取得: '+failures.join('、'));out.textContent=lines.join('\n');try{localStorage.setItem(morningCacheKey(requestedDate),JSON.stringify({date:requestedDate,savedAt:new Date().toISOString(),complete:false,text:out.textContent}));}catch(e){} };
 try{
 const found=new Set();let offset=0,partial=false;
 do{
  const response=await fetch('/api/morning/venues?date='+requestedDate+'&offset='+offset,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(13000)])});
  const schedule=await response.json();if(!active())return;if(!response.ok)throw Error(schedule.message||'開催場候補を確認できません');
  for(const v of schedule.venues||[])found.add(v);
  partial=schedule.status==='partial_verified_race1_fallback';
  offset=partial&&schedule.nextOffset!=null?schedule.nextOffset:null;
  st.textContent='公式1R確認 '+(offset==null?24:offset)+'/24場／確認済み '+found.size+'場';
 }while(offset!=null&&!controller.signal.aborted);
 const venues=[...found];if(!venues.length)throw Error('確認できた開催場はありません。未確認の場が非開催とは限りません。');
 let next=0,done=0;
 const worker=async()=>{while(next<venues.length&&!controller.signal.aborted){
 const v=venues[next++];
 try{const res=await fetch('/api/daily/verified-venue-screen?date='+requestedDate+'&venue='+v,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(90000)])});
 const d=await res.json();if(!active())return;if(!res.ok)throw Error(d.error||'HTTP '+res.status);
 results.push(d);for(const key of ['main','upset','chaos'])for(const item of d.categories?.[key]||[])grouped[key].push(item);
 }catch(e){if(controller.signal.aborted)return;failures.push(v+'場: '+e.message);}
 if(!active())return;done++;st.textContent='全国照合 '+done+'/'+venues.length+'場（成功 '+results.length+'場）';render();
 }};
 await Promise.all(Array.from({length:Math.min(3,venues.length)},()=>worker()));
 if(!active())return;if(controller.signal.aborted){st.textContent='集計を中止しました。取得済みの結果のみ表示';}
 else st.textContent='手動の全国候補集計終了（端末に保存・朝8時のサーバー保存予想とは別）';
 render();try{localStorage.setItem(morningCacheKey(requestedDate),JSON.stringify({date:requestedDate,savedAt:new Date().toISOString(),complete:!controller.signal.aborted&&failures.length===0,text:out.textContent}));}catch(e){}
 }catch(e){if(active())st.textContent=controller.signal.aborted?'集計を中止しました':'全国集計できません: '+e.message;}
 finally{if(nationalMorningController===controller){nationalMorningController=null;button.textContent='全国の開催候補を集計';}}
};
document.getElementById('morningVenue').onclick=async function(){const st=document.getElementById('morningStatus'),out=document.getElementById('morningOutput');if(!venue.value){st.textContent='先に競艇場を選択してください';return;}const requestedDate=dateCode(),requestedVenue=venue.value,generation=++morningViewGeneration;const active=()=>generation===morningViewGeneration&&requestedDate===dateCode()&&requestedVenue===venue.value;if(morningDeadlineController){morningDeadlineController.abort();morningDeadlineController=null;}if(morningSavedController)morningSavedController.abort();if(nationalMorningController)nationalMorningController.abort();this.disabled=true;st.textContent='選択場の12レースを公式照合中（時間がかかる場合があります）…';out.textContent='';try{const res=await fetch('/api/daily/verified-venue-screen?date='+requestedDate+'&venue='+encodeURIComponent(requestedVenue),{signal:AbortSignal.timeout(110000)});const d=await res.json();if(!active())return;if(!res.ok)throw Error(d.error||'HTTP '+res.status);st.textContent='照合 '+(d.scanned||0)+'R／評価可能 '+(d.eligible||0)+'R／未確認 '+(d.held||0)+'R';const labels={main:'本命候補',upset:'穴候補',chaos:'大荒れ候補'};let lines=['事前評価（未検証の暫定方式・朝8時の保存結果ではありません）'];for(const key of ['main','upset','chaos']){const rows=d.categories?.[key]||[];lines.push(labels[key]+': '+(rows.length?rows.map(x=>x.race+'R').join('、'):'評価可能な候補なし'));}for(const rec of d.records||[]){if(!rec.ready)continue;const picks=rec.picks||{};lines.push(rec.race+'R 買い目候補（検証前） '+JSON.stringify(picks));}out.textContent=lines.join('\n');}catch(e){if(active())st.textContent='事前評価できません: '+e.message;}finally{this.disabled=false;}};
document.getElementById('morningCheck').onclick=async function(){const st=document.getElementById('morningStatus'),out=document.getElementById('morningOutput');const requestedDate=dateCode(),generation=++morningViewGeneration;const active=()=>generation===morningViewGeneration&&requestedDate===dateCode();if(morningDeadlineController){morningDeadlineController.abort();morningDeadlineController=null;}if(morningSavedController)morningSavedController.abort();if(nationalMorningController)nationalMorningController.abort();st.textContent='公式日程を照合中…';out.textContent='';this.disabled=true;try{const res=await fetch('/api/morning/venues?date='+requestedDate,{signal:AbortSignal.timeout(15000)});const data=await res.json();if(!active())return;if(!res.ok)throw Error(data.message||data.error||'HTTP '+res.status);st.textContent='開催候補 '+data.venueCount+'場／予想は未作成';out.textContent='場コード: '+data.venues.join('、')+'\n'+data.message;}catch(e){if(active())st.textContent='開催場を確認できません: '+e.message;}finally{this.disabled=false}};
document.getElementById('schedule').onclick=refreshRunningVenues;
let selectedPredictionController=null;
let twelvePredictionController=null;
function resetPredictionPanels(){
 lastComparisonPrediction=null;
 document.getElementById('experimental100PointPrediction')?.remove();
 document.getElementById('predictOutput').textContent='';
 document.getElementById('recent50CompareOutput').textContent='選択レースの予想を実行してください。';
 document.getElementById('positionHeatmapOutput').textContent='選択レースの予想を実行してください。';
 updateCombinedPredictionPanel();
}
function clearSelectedPrediction(){
 resetLegacyIndividualFit();renderAxisG2Comparison();
 if(twelvePredictionController){twelvePredictionController.abort();twelvePredictionController=null;}
 document.getElementById('predictTwelveMethods').disabled=false;
 document.getElementById('twelveMethodOutput').textContent='';
 document.getElementById('twelveMethodStatus').textContent='選択レースの12方式予想を実行してください。';
 resetTrialConditions();
 resetPredictionPanels();
 if(selectedPredictionController){selectedPredictionController.abort();selectedPredictionController=null;}
 const button=document.getElementById('predictSelected');
 button.disabled=false;
 document.getElementById('predictOutput').textContent='';document.getElementById('combinedPredictionOutput').textContent='予想を実行してください。近況データ未取得でも、照合済み公式直前情報があれば表示します。';
 document.getElementById('predictStatus').textContent='選択内容が変更されました。新しいレースで予想を実行してください。';
}
day.addEventListener('change',clearSelectedPrediction);
venue.addEventListener('change',clearSelectedPrediction);
function updateVenueTraits(){
 const out=document.getElementById('venueTraitsText'),link=document.getElementById('venueTraitsLink');
 if(!out||!link)return;
 const v=Number(venue.value);
 if(!Number.isInteger(v)||v<1||v>24){out.textContent='開催場を選択してください。';link.href='https://www.boatrace.jp/owpc/pc/extra/data/index.html';return;}
 const traits={1:'冬季は赤城おろしの強風が吹くことがある。',2:'水面幅が狭く、1コースの1着率は比較的低い。',3:'河川水面で潮位の変化の影響を受ける。',4:'まくりが効く水面として公式ガイドで紹介。',11:'まくりが効く水面として公式ガイドで紹介。',12:'インが強い傾向として公式ガイドで紹介。',22:'第1ターンマーク付近にうねりが生じることがある。',24:'インが強い傾向として公式ガイドで紹介。'};
 out.textContent=names[v-1]+'\n'+(traits[v]||'個別の水面特性は未登録。公式データでご確認ください。')+'\n※一般的な参考情報です。当日の条件や着順を示すものではありません。';
 link.href='https://www.boatrace.jp/owpc/pc/data/stadium?jcd='+String(v).padStart(2,'0');
}
venue.addEventListener('change',updateVenueTraits);
updateVenueTraits();
function updateGVenueRates(){
 const data={"1":[34,13,15,4,5],"2":[24,2,5,1,3],"3":[30,4,10,5,7],"5":[30,7,9,3,4],"6":[56,18,28,5,9],"7":[44,17,23,3,5],"8":[12,6,9,0,1],"11":[22,8,8,3,3],"12":[32,12,19,2,3],"13":[45,20,28,5,7],"14":[44,16,19,3,5],"15":[20,8,8,2,3],"17":[34,14,17,3,3],"18":[22,9,12,3,4],"19":[59,23,25,3,4],"20":[43,15,22,5,6],"21":[32,15,19,1,1],"23":[35,11,14,4,6],"24":[34,8,16,2,5]},nation=[652,226,306,57,84];
 const selected=Number(venue.value),row=data[selected],title=document.getElementById('gVenueTitle'),out=document.getElementById('gVenueValues'),sample=document.getElementById('gVenueSample');
 if(!title||!out||!sample)return;
 title.textContent=selected>=1&&selected<=24?names[selected-1]+' G方式的中率':'G方式・開催場別的中率';
 out.replaceChildren();
 ['本命6点','本命10点','穴6点','穴10点'].forEach((label,i)=>{
  const cell=document.createElement('div'),name=document.createElement('span'),value=document.createElement('strong');
  name.textContent=label;name.style.display='block';name.style.fontSize='11px';value.style.cssText='display:block;font-size:15px;font-variant-numeric:tabular-nums';
  if(row){const rate=100*row[i+1]/row[0],delta=rate-100*nation[i+1]/nation[0];value.textContent=rate.toFixed(1)+'%';value.style.color=delta>3?'#86efac':delta< -3?'#facc15':'#ffffff';value.title='全国平均 '+(100*nation[i+1]/nation[0]).toFixed(1)+'%';}else{value.textContent='—';value.style.color='#a9bdd5';}
  cell.append(name,value);out.append(cell);
 });
 sample.textContent=row?'対象 '+row[0]+'R'+(row[0]<30?'（参考値）':''):selected?'集計データなし':'開催場を選択してください';
}
venue.addEventListener('change',updateGVenueRates);
updateGVenueRates();
${axisRenderSharedVenueRates.toString()}
let gVenueCommonGeneration=0,gVenueCommonPending=null,gVenueCommonCache=null;
async function loadGVenueCommon(force=false){
 const box=document.getElementById('gVenueCommon'),selected=venue.value,date=dateCode(),token=++gVenueCommonGeneration;
 if(!box)return;
 if(gVenueCommonPending&&(force||gVenueCommonPending.date!==date)){gVenueCommonPending.controller.abort();gVenueCommonPending=null;}
 if(!selected||!/^20[0-9]{6}$/.test(date)){axisRenderSharedVenueRates(box,null,selected);return;}
 if(!force&&gVenueCommonCache?.date===date&&performance.now()-gVenueCommonCache.time<30000){axisRenderSharedVenueRates(box,gVenueCommonCache.data,selected);return;}
 if(force)gVenueCommonCache=null;
 axisRenderSharedVenueRates(box,null,selected);
 if(!gVenueCommonPending){
  const controller=new AbortController(),entry={date,controller,promise:null};
  entry.promise=(async()=>{const response=await fetch('/api/member/venue-rates?'+new URLSearchParams({date}),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});if(!response.ok)throw Error('unavailable');const data=await response.json();if(!data||data.date!==date)throw Error('invalid_response');if(!controller.signal.aborted&&data.status==='ok')gVenueCommonCache={date,data,time:performance.now()};return data;})();
  gVenueCommonPending=entry;
  const clear=()=>{if(gVenueCommonPending===entry)gVenueCommonPending=null;};entry.promise.then(clear,clear);
 }
 try{const data=await gVenueCommonPending.promise;if(token===gVenueCommonGeneration&&selected===venue.value&&date===dateCode())axisRenderSharedVenueRates(box,data,selected);}
 catch(e){if(token===gVenueCommonGeneration)axisRenderSharedVenueRates(box,{status:e?.name==='TimeoutError'?'timeout':'unavailable'},selected);}
}
venue.addEventListener('change',()=>void loadGVenueCommon());
day.addEventListener('change',()=>{gVenueCommonCache=null;void loadGVenueCommon();});
document.getElementById('gVenueLiveRefresh')?.addEventListener('click',()=>void loadGVenueCommon(true));
let gVenueLiveGeneration=0;
function renderGVenueLive(rows,selected){
 const keys=['matched','main6Hits','mainHits','upsetHits'],nation=Object.fromEntries(keys.map(k=>[k,0])),local={...nation};
 let days=0;
 const valid=q=>q&&keys.every(k=>Number.isSafeInteger(q[k])&&q[k]>=0&&q[k]<=q.matched)&&q.main6Hits<=q.mainHits&&q.mainHits+q.upsetHits<=q.matched;
 for(const row of rows){
  const g=row?.researchG?.independent,c=g?.closed,entries=Object.entries(g?.venues||{});
  if(!valid(c)||!entries.every(([id,v])=>Number.isInteger(Number(id))&&Number(id)>=1&&Number(id)<=24&&valid(v.closed))||!keys.every(k=>entries.reduce((sum,[,v])=>sum+v.closed[k],0)===c[k]))continue;
  days++;
  for(const k of keys){nation[k]+=c[k];local[k]+=g.venues?.[selected]?.closed?.[k]||0;}
 }
 const out=document.getElementById('gVenueLive');out.replaceChildren();
 if(!local.matched){out.textContent='照合済み実績なし（取得 '+days+'/3日）';return;}
 for(const [k,label] of [['main6Hits','本命6点'],['mainHits','本命10点'],['upsetHits','穴4点']]){
  const el=document.createElement('div'),rate=100*local[k]/local.matched,avg=100*nation[k]/nation.matched,delta=rate-avg;
  el.textContent=label+' '+rate.toFixed(1)+'%';el.style.color=delta>3?'#86efac':delta< -3?'#facc15':'#ffffff';out.append(el);
 }
 const note=document.createElement('small');note.textContent='照合 '+local.matched+'R・取得 '+days+'/3日'+(local.matched<30?'（参考値）':'');out.append(note);
}
function renderGVenueOfficial(rows,selected){
 const out=document.getElementById('gVenueOfficial');if(!out)return;
 const keys=['matched','main6Hits','mainHits','upsetHits','eitherHits','paired','pairedOfficialEitherHits','externalEitherHits'];
 const nation=Object.fromEntries(keys.map(k=>[k,0])),local={...nation};let days=0;
 const valid=q=>q&&keys.every(k=>Number.isSafeInteger(q[k])&&q[k]>=0&&q[k]<=q.matched)&&q.main6Hits<=q.mainHits&&q.eitherHits===q.mainHits+q.upsetHits&&q.pairedOfficialEitherHits<=q.paired&&q.externalEitherHits<=q.paired&&q.pairedOfficialEitherHits<=q.eitherHits;
 for(const row of rows){
  const a=row?.researchG?.officialOnlyAudit,entries=Object.entries(a?.venues||{});
  if(a?.version!=='official_only_gplus_v1'||!valid(a)||!entries.every(([v,b])=>/^([1-9]|1[0-9]|2[0-4])$/.test(v)&&valid(b))||!keys.every(k=>entries.reduce((n,[,b])=>n+b[k],0)===a[k]))continue;
  days++;
  for(const k of keys){nation[k]+=a[k];local[k]+=a.venues?.[selected]?.[k]||0;}
 }
 out.replaceChildren();
 if(!local.matched){out.textContent='照合済み実績なし（取得 '+days+'/3日）';return;}
 for(const [k,label] of [['main6Hits','本命6点'],['mainHits','本命10点'],['upsetHits','穴4点'],['eitherHits','合計14点']]){
  const el=document.createElement('div'),rate=100*local[k]/local.matched,delta=rate-100*nation[k]/nation.matched;
  el.textContent=label+' '+rate.toFixed(1)+'%';el.style.color=delta>3?'#86efac':delta< -3?'#facc15':'#ffffff';out.append(el);
 }
 const n=document.createElement('small');n.textContent='照合 '+local.matched+'R・取得 '+days+'/3日'+(local.matched<30?'（参考値）':'');out.append(n);
 if(local.paired){
  const p=document.createElement('div');p.textContent='同一'+local.paired+'R：統計なし '+(100*local.pairedOfficialEitherHits/local.paired).toFixed(1)+'%／あり '+(100*local.externalEitherHits/local.paired).toFixed(1)+'%'+(local.paired<30?'（参考値）':'');out.append(p);
 }
}
async function loadGVenueLive(force=false){
 const selected=Number(venue.value),date=dateCode(),generation=++gVenueLiveGeneration,out=document.getElementById('gVenueLive');
 if(!out)return;
 const officialOut=document.getElementById('gVenueOfficial');
 if(!Number.isInteger(selected)||selected<1||selected>24||!/^20[0-9]{6}$/.test(date)){out.textContent='開催場を選択してください';if(officialOut)officialOut.textContent=out.textContent;return;}
 out.textContent='実績確認中…';if(officialOut)officialOut.textContent=out.textContent;
 const base=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T00:00:00Z');
 if(!Number.isFinite(base)){out.textContent='開催日を確認してください';if(officialOut)officialOut.textContent=out.textContent;return;}
 const dates=[1,2,3].map(n=>new Date(base-n*86400000).toISOString().slice(0,10).replace(/-/g,''));
 const rows=await Promise.all(dates.map(d=>loadSharedHistoricalSummary(d,force)));
 if(generation===gVenueLiveGeneration&&date===dateCode()&&selected===Number(venue.value)){renderGVenueLive(rows,selected);renderGVenueOfficial(rows,selected);}
}
venue.addEventListener('change',()=>void loadGVenueLive());
day.addEventListener('change',()=>void loadGVenueLive());
document.getElementById('gVenueLiveRefresh')?.addEventListener('click',()=>void loadGVenueLive(true));



race.addEventListener('change',clearSelectedPrediction);
document.getElementById('predictTwelveMethods').onclick=async function(){
 const status=document.getElementById('twelveMethodStatus'),out=document.getElementById('twelveMethodOutput');
 if(!day.value||!venue.value||!race.value){status.textContent='開催日・競艇場・レースを選択してください。';return;}
 if(twelvePredictionController)twelvePredictionController.abort();const controller=new AbortController(),date=dateCode(),v=venue.value,r=race.value;twelvePredictionController=controller;const active=()=>!controller.signal.aborted&&twelvePredictionController===controller&&date===dateCode()&&v===venue.value&&r===race.value;
 this.disabled=true;status.textContent='公式成績・進入・展示情報を確認しています…';out.textContent='';
 try{const params=new URLSearchParams({date,venue:v,race:r});const response=await fetch('/api/predict/independent-methods?'+params,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])});const data=await response.json();if(!active())return;if(!response.ok)throw Error(data.error||data.reason||'HTTP '+response.status);
 if(!data.ready){status.textContent='入力不足で表示を保留しました：'+(data.reason||'公式情報未確認');return;}
 const labels={'favorite-1':'本命1 能力順','favorite-2':'本命2 平均ST順','favorite-3':'本命3 コース補正','favorite-4':'本命4 モーター順','favorite-5':'本命5 展示タイム順','favorite-6':'本命6 直近50走データ順','upset-1':'穴1 能力首位を2着','upset-2':'穴2 能力首位を3着','upset-3':'穴3 能力首位を外す','upset-4':'穴4 外コース1着','upset-5':'穴5 モーター逆転','upset-6':'穴6 展示タイム逆転'};
 out.textContent=Object.entries(data.methods||{}).map(([id,item])=>labels[id]+'：'+(item.status==='predicted'?item.trifecta.join('-'):'保留（'+(item.reason||'必要情報不足')+'）')).join('\n')+'\n\n方式版：'+data.version+'\n公式成績 '+(data.inputStatus.officialStats?'確認済':'未確認')+' / 進入 '+(data.inputStatus.entryCourses?'確認済':'未確認')+' / 展示 '+(data.inputStatus.exhibition?'確認済':'未確認')+' / 直近50走データ 未取得\n'+data.note;
 status.textContent='12方法の結果を表示しました。保留方法は必要データがありません。';
 }catch(error){if(active())status.textContent='12方法を表示できませんでした：'+error.message;}finally{if(twelvePredictionController===controller){twelvePredictionController=null;this.disabled=false;}}
};
function raceReviewDue(date,today,deadline,now){return date<today||(date===today&&Number.isFinite(Date.parse(deadline||''))&&now>=Date.parse(deadline));}
async function renderReviewInExistingPanels(date,v,r,signal,officialOnly=false){
 const active=()=>!signal.aborted&&date===dateCode()&&v===venue.value&&r===race.value;
 try{
 const res=await fetch('/api/research/race-review?'+new URLSearchParams({date,venue:v,race:r,...(officialOnly?{officialOnly:'1'}:{})}),{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(65000)])});
 if(!res.ok)return false;
 const d=await res.json();
 if(!active()||!d.ready||d.reviewOnly!==true||d.date!==date||d.venue!==Number(v)||d.race!==Number(r))return false;
 const nl=String.fromCharCode(10);
 const valid=p=>p&&Array.isArray(p.main)&&p.main.length===10&&Array.isArray(p.upset)&&p.upset.length===4&&Array.isArray(p.predictedOrder)&&p.predictedOrder.length===6&&new Set(p.predictedOrder).size===6&&p.predictedOrder.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
 let displayed=0;
 for(const [id,p] of [['combinedCompact',d.normal],['blueResearchGPlus',d.plus],['localCombinedPrediction',d.local],['localBasePrediction',d.localBase],['predictCompact',d.morning]]){
  const el=document.getElementById(id);if(!el||!valid(p))continue;
  el.querySelector('[data-race-review]')?.remove();
  if(id==='predictCompact'&&el.textContent.includes('締切前保存済み'))continue;
  const block=document.createElement('div');block.dataset.raceReview='1';block.style.cssText='white-space:pre-wrap;color:#facc15';
  block.textContent=[p.unsavedMorning?'朝イチ方式（未保存）':'未保存の予想','【本命10点】',...p.main.map(x=>x.join('-')),'【穴4点】',...p.upset.map(x=>x.join('-')),'予想順位：'+p.predictedOrder.join('-'),'展示 '+(p.exhibition?'反映':'未反映')+'／ST '+(p.st?'反映':'未反映')+'／進入 '+(p.course?'確認・展開計算に使用':'未反映')+'／近況 '+(p.recentCount??0)+'/6艇','確定着順：'+(d.actual||'未確認'),d.excluded?'集計対象外（事故等）':p.hit?(p.hit.main?'🎯 的中（本命）':p.hit.upset?'🎯 的中（穴）':'ハズレ'):'結果未確認','払戻金：'+(Number.isSafeInteger(d.payout)?d.payout.toLocaleString('ja-JP')+'円':'未取得')].join(nl);
  const saved=el.textContent.includes('締切前保存済み');
  if(!saved)el.textContent='';
  el.appendChild(block);displayed++;
 }
 const status=document.getElementById('beforeinfoStatus');
 if(displayed&&status){const label='予想点への直前情報反映：展示 '+(d.normal?.exhibition?'反映済み':'未反映')+'／ST '+(d.normal?.st?'反映済み':'未反映')+'／進入 '+(d.plus?.course?'G＋展開に使用':'未確認');const lines=status.textContent.split(nl);const at=lines.findIndex(x=>x.startsWith('予想点への直前情報反映：'));if(at>=0)lines[at]=label;else lines.push(label);status.textContent=lines.join(nl);}
 return displayed>=4;
 }catch{return false;}
}
document.getElementById('predictSelected').onclick=async function(){
 const st=document.getElementById('predictStatus'),out=document.getElementById('predictOutput');
 if(!day.value||!venue.value||!race.value){st.textContent='開催日・競艇場・レースを選択してください';return;}
 if(selectedPredictionController)selectedPredictionController.abort();
 const controller=new AbortController();selectedPredictionController=controller;resetPredictionPanels();this.disabled=true;out.textContent='';st.textContent='選択レースの公式6艇・勝率・モーター成績を照合中…';
 const date=dateCode(),v=venue.value,r=race.value;
 try{
 const key=date+':'+v+':'+r,today=new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 const active=()=>!controller.signal.aborted&&date===dateCode()&&v===venue.value&&r===race.value;
 const knownDeadline=()=>selectedSavedRace?.key===key?selectedSavedRace.deadlineAt:null;
 const review=async(officialOnly=false)=>{if(!officialOnly)try{await renderSavedMorningBlue();}catch{}if(!active())return false;if(!await renderReviewInExistingPanels(date,v,r,controller.signal,officialOnly))return false;st.textContent='選択レースの予想を表示しました';return true;};
 // Today's open races retain the original fast path. Only confirmed closed races or past dates use review.
 if(raceReviewDue(date,today,knownDeadline(),Date.now())&&await review())return;
 if(!active())return;
 const res=await fetch('/api/predict/selected-race?date='+date+'&venue='+v+'&race='+r+'&mode=beforeinfo',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(55000)])});
 const d=await res.json();if(controller.signal.aborted||date!==dateCode()||v!==venue.value||r!==race.value)return;
 if(date<=today&&(!d.ready||!res.ok)&&!knownDeadline()&&morningBluePending?.key===key)await morningBluePending.promise;
 if(!active())return;
 if((raceReviewDue(date,today,d.scenarioEvidence?.deadlineAt||knownDeadline(),Date.now())||date===today&&!Number.isFinite(Date.parse(d.scenarioEvidence?.deadlineAt||knownDeadline()||'')))&&await review())return;
 if(!active())return;
 if(date<=today&&(date<today||raceReviewDue(date,today,d.scenarioEvidence?.deadlineAt||knownDeadline(),Date.now())||!Number.isFinite(Date.parse(d.scenarioEvidence?.deadlineAt||knownDeadline()||'')))){if(await review(true))return;if(!active())return;st.textContent='予想を表示できませんでした。公式情報を再確認してください。';return;}
 if(!res.ok)throw Error(d.error||'HTTP '+res.status);
 if(!d.ready){st.textContent='データ不足のため予想を保留: '+(d.reason||'確認できません');out.textContent='未確認情報を推測で補いません。';return;}
 const validPicks=rows=>Array.isArray(rows)&&rows.length===6&&rows.every(x=>Array.isArray(x)&&x.length===3&&x.every(n=>Number.isInteger(n)&&n>=1&&n<=6)&&new Set(x).size===3)&&new Set(rows.map(x=>x.join('-'))).size===6;
 if(!validPicks(d.main)||!validPicks(d.upset)){st.textContent='買い目の形式を検証できないため表示を保留しました';out.textContent='三連単6点ずつの艇番・重複を確認できません。';return;}
 const fmt=rows=>Array.isArray(rows)?rows.map((x,i)=>(i+1)+'. '+(Array.isArray(x)?x.join('-'):'形式未確認')).join('\n'):'取得できません';
 const inputNames={local:'当地勝率',placeRates:'全国2連対率・3連対率',last50:'直近50走データ',course:'進入・コース',exhibition:'展示タイム',start:'展示ST',weather:'風・波'};
 const missing=Array.isArray(d.missingInputs)?d.missingInputs.map(x=>inputNames[x]||x):[];
 const exhibitionNote=d.exhibitionAdjustmentApplied===true?'公式6艇の展示タイムを確認し、予想点数に小幅反映しました。':'展示タイムの予想反映なし（'+(d.exhibitionVerification||'未確認')+'）。';
 const startReason={official_average_st_unverified:'展示STのF・Lに代用する公式平均STを確認できないため、ST補正は行いません。',non_numeric_start_timing:'展示STにF・Lなどが含まれるため、数値STの一括補正は行いません（本番の失格扱いではありません）。',six_verified_start_rows_required:'展示STを6艇分確認できないため補正なし。',invalid_start_course_rows:'展示ST・進入の艇番照合ができないため補正なし。',not_requested:'直前情報の取得は未実施。'};
 const startNote=d.startAdjustmentApplied===true?'公式6艇の展示STを確認し、数値STを予想点数に小幅反映しました。進入は確認のみで点数には未反映です。':(startReason[d.startVerification]||'展示STの予想反映なし（'+(d.startVerification||'未確認')+'）。');
 const stSubstitutions=Array.isArray(d.averageSTSubstitutions)?d.averageSTSubstitutions:[];
 const stSubstitutionNote=stSubstitutions.length?'\n公式平均STで代用：'+stSubstitutions.map(x=>x.boat+'号艇 '+x.original+' → '+x.averageST.toFixed(2)).join('、'):'';
 lastComparisonPrediction={key:date+':'+v+':'+r,data:d};
  morningBlueGeneration++; // Refresh after newly fetched official evidence, not after DOM mutations.
  updateRecent50Compare();
  updatePositionHeatmap();
  const recent50=recent50SupplementForSelection();
 const recent50Note=recent50?'【直近50走データ・参考加点（最大10点、買い目未反映）】\n'+recent50.map(x=>x.boat+'号艇 '+x.runs+'走 / 1着率 '+x.winRate.toFixed(1)+'% / '+x.points.toFixed(2)+'点').join('\n'):'【直近50走データ】\nこのレースの照合済みデータはありません。参考加点は未算出です。';
 const recent50Comparison=recent50?(()=>{
  const sorted=[...recent50].sort((a,b)=>b.points-a.points||a.boat-b.boat);
  const firstChoice=Array.isArray(d.main)&&d.main.length?String(d.main[0]).split(/[^1-6]+/).filter(Boolean)[0]:null;
  return '【従来予想と直近50走の比較（検証用・買い目変更なし）】\n'
   +'直近50走の1着率順位：'+sorted.map(x=>x.boat+'号艇('+x.winRate.toFixed(1)+'%)').join(' ＞ ')+'\n'
   +'従来本命1点目の1着艇：'+(firstChoice?firstChoice+'号艇':'未確認')+'\n'
   +(firstChoice&&Number(firstChoice)!==sorted[0].boat?'※従来予想の軸と50走の首位が異なります。要検証。':'※50走は参考指標であり、コース別成績を確認するまで自動補正しません。')
   +'\n※50走の1着率はコース別の1着率ではありません。';
 })():'【直近50走との比較】\n照合済み6艇がないため比較を保留します。';
 const base=d.basePrediction;
 const comparison=base&&validPicks(base.main)&&validPicks(base.upset)?'【同じ時点の基礎予想との比較】\n本命6点：'+(JSON.stringify(base.main)===JSON.stringify(d.main)?'変化なし':'変化あり')+'\n穴6点：'+(JSON.stringify(base.upset)===JSON.stringify(d.upset)?'変化なし':'変化あり')+'\n※朝8時保存分との比較ではありません。':'基礎予想との比較は未確認です。';
 out.textContent=names[Number(v)-1]+' '+r+'R（'+date+'）\n\n【本命 6点】\n'+fmt(d.main)+'\n\n【穴 6点】\n'+fmt(d.upset)+'\n\n【取得状況】\n展示タイム：'+(d.exhibitionAdjustmentApplied===true?'反映済み':'未反映')+' ／ 展示ST：'+(d.startAdjustmentApplied===true?'反映済み':'未反映')+'\n直近50走データ：'+(recent50?'6艇照合済み（右側で別試算）':'未取得')+'\n※暫定予想。未確認情報を補完していません。';
 renderExperimental100PointPrediction();
 st.textContent='選択レースの暫定予想を表示しました（的中保証なし）';
 }catch(e){if(!controller.signal.aborted)st.textContent='予想を取得できません: '+e.message;}
 finally{if(selectedPredictionController===controller){selectedPredictionController=null;this.disabled=false;}}
};
document.getElementById('load').onclick=async function(){const notice=document.getElementById('status');notice.textContent='読み込み操作を受け付けました。入力を確認中…';if(!day.value||!venue.value||venue.disabled||race.disabled||!race.value){notice.textContent='開催日・競艇場・レース番号を選択してください。';return;}if(raceDataController)raceDataController.abort();const token=++raceDataRequest,controller=new AbortController(),selectedDate=dateCode(),selectedVenue=venue.value,selectedRace=race.value;raceDataController=controller;const b=this,p=document.getElementById('racerPoints'),tbody=document.getElementById('comparisonBody'),finish=document.getElementById('finishRateSummary');p.textContent='選手・モーター情報を確認中…';finish.textContent='公式データを照合中…';tbody.textContent='';b.disabled=true;let d={};const urlBase='?date='+selectedDate+'&venue='+selectedVenue+'&race='+selectedRace;const loadStarted=performance.now();const beforeTask=fetch('/api/official/beforeinfo'+urlBase,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(32000)])}).then(response=>({response,elapsed:performance.now()-loadStarted}),error=>({error,elapsed:performance.now()-loadStarted}));try{
 const cacheKey=selectedDate+':'+selectedVenue+':'+selectedRace;const card=await requestPreviewCard(cacheKey,urlBase);if(card.error)throw card.error;const cachedCard=card.cached;d=card.data;
 if(d.racersVerified!==true)throw Error('公式出走表を確認できません：'+(d.diagnostics?.reason||'未確認'));
 if(token!==raceDataRequest||selectedDate!==dateCode()||selectedVenue!==venue.value||selectedRace!==race.value)return;document.getElementById('status').textContent='出走表取得 '+((performance.now()-loadStarted)/1000).toFixed(2)+'秒。 '+(cachedCard?'2分以内の取得済み公式出走表を再表示。直前情報は別途確認中。 ':'')+(d.racersVerified===true?(d.statsVerified===true?'公式出走表・6艇成績取得成功':'公式出走表取得成功／6艇成績は未確認'):'公式出走表を確認できません：'+(d.officialReason||d.reason||JSON.stringify(d.missingInputs||[])||'理由不明'));document.getElementById('output').textContent='【平均ST解析診断（艇番・元データ・結果）】\n'+JSON.stringify(d.diagnostics?.averageSTParseDiagnostics||d.averageSTParseDiagnostics||[],null,2)+'\n\n【公式取得結果の全体】\n'+JSON.stringify(d,null,2)}catch(err){if(token!==raceDataRequest)return;document.getElementById('status').textContent='取得できませんでした: '+err.message;d={}}finally{if(raceDataController===controller){b.disabled=false}}if(token!==raceDataRequest)return;const racers=d.racersVerified===true&&Array.isArray(d.racersByBoat)?d.racersByBoat:[],stats=d.statsVerified===true&&Array.isArray(d.statsByBoat)?d.statsByBoat:[],ex=d.exhibitionVerified===true&&Array.isArray(d.exhibitionByBoat)?d.exhibitionByBoat:[],starts=d.startVerified===true&&Array.isArray(d.startByCourse)?d.startByCourse:[];const fmt=v=>v===null||v===undefined||v===''?'未確認':String(v);for(let i=1;i<=6;i++){const x=racers.find(v=>v.boat===i),t=stats.find(v=>v.boat===i),e=ex.find(v=>v.boat===i),st=starts.find(v=>v.boat===i);const pct=v=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(2)+'%':'未確認';const values=[i+'号艇',fmt(x?.name),fmt(x?.racerId),fmt(t?.nationwide?.winRate),fmt(t?.local?.winRate),pct(t?.nationwide?.secondPlaceRate),pct(t?.nationwide?.thirdPlaceRate),pct(t?.local?.secondPlaceRate),pct(t?.local?.thirdPlaceRate),fmt(t?.motor?.number),pct(t?.motor?.secondPlaceRate),pct(t?.motor?.thirdPlaceRate),typeof t?.averageST==='number'&&Number.isFinite(t.averageST)?t.averageST.toFixed(2):'未確認',fmt(e?.exhibitionTime),fmt(st?.startTiming),fmt(st?.course),fmt(e?.tilt),'未確認'];const tr=document.createElement('tr');values.forEach((v,j)=>{const td=axisSharedRacerCell(v,j===0?i:null);td.style.borderBottom='1px solid #d7e0ea';td.style.padding='8px 6px';td.style.whiteSpace='nowrap';if(j===4){const n=Number(t?.nationwide?.winRate),l=Number(t?.local?.winRate);const diff=Math.round((l-n)*100);td.style.color=Number.isFinite(n)&&Number.isFinite(l)&&n>0&&l>0?(diff>=100?'#22c55e':diff<=-100?'#facc15':'#ffffff'):'#ffffff';}tr.appendChild(td)});tbody.appendChild(tr)}// Refresh the official beforeinfo independently of the racer/stats fetch.
// Keep verified Makulabo cells and never turn a missing measurement into a real zero.
(async()=>{
 const status=document.getElementById('beforeinfoStatus');
 status.textContent='出走表とは別に取得中です。確認でき次第、直前情報を追加します…';
 try{
  const completeBefore=d.exhibitionVerified===true&&d.exhibitionByBoat?.length===6&&d.startVerified===true&&d.startByCourse?.length===6&&d.weatherVerified===true&&d.windDirectionVerified===true;const response=completeBefore?new Response(JSON.stringify(d),{headers:{'Content-Type':'application/json'}}):(await beforeTask).response;if(!response)throw (await beforeTask).error||Error('公式直前情報の取得に失敗');
  if(!response.ok){let detail='';try{const failure=await response.json();detail=failure.reason||failure.error||failure.diagnostics?.name||'';}catch{}throw Error('HTTP '+response.status+(detail?' / '+detail:''));}
  const fresh=await response.json();
  if(token!==raceDataRequest||selectedDate!==dateCode()||selectedVenue!==venue.value||selectedRace!==race.value)return;
  const normalizeName=name=>String(name||'').replace(/\s/g,'');
  const exRows=fresh.exhibitionVerified===true&&Array.isArray(fresh.exhibitionByBoat)&&racers.length===6&&fresh.exhibitionByBoat.length===6&&fresh.exhibitionByBoat.every(row=>racers.some(r=>r.boat===row.boat&&normalizeName(r.name)===normalizeName(row.name)))?fresh.exhibitionByBoat:[];
  const stRows=fresh.startVerified===true&&Array.isArray(fresh.startByCourse)&&racers.length===6&&fresh.startByCourse.length===6&&new Set(fresh.startByCourse.map(row=>row.course)).size===6&&fresh.startByCourse.every(row=>racers.some(r=>r.boat===row.boat))?fresh.startByCourse:[];
  const diagnostic=document.getElementById('racerPoints').querySelector('p');if(diagnostic)diagnostic.textContent='公式選手情報: '+(d.racersVerified===true?'照合済':'未確認')+' / 勝率・モーター: '+(d.statsVerified===true?'照合済':'未確認')+' / 展示: '+(exRows.length===6?'照合済':'未確認')+' / ST・進入: '+(stRows.length===6?'照合済':'未確認');
  let updated=0;
  const fmtBefore=v=>v===null||v===undefined||v===''?'未確認':String(v);
  for(let boat=1;boat<=6;boat++){
   const tr=tbody.rows[boat-1];if(!tr||tr.cells.length<18)continue;
   const ex=exRows.find(x=>Number(x.boat)===boat),st=stRows.find(x=>Number(x.boat)===boat);
   if(ex){tr.cells[13].textContent=fmtBefore(ex.exhibitionTime);tr.cells[16].textContent=fmtBefore(ex.tilt);updated++;}
   if(st){tr.cells[14].textContent=fmtBefore(st.startTiming);tr.cells[15].textContent=fmtBefore(st.course);updated++;}
  }
  const summary=['公式直前情報を再照合：展示 '+exRows.length+'/6艇、展示ST・進入 '+stRows.length+'/6艇','比較表に反映したデータ：'+updated+'項目（艇単位）','予想点への直前情報反映：未確認（比較表への表示更新は予想の再計算ではありません）','取得元：'+(fresh.source==='verified_recent_cache'?'公式照合済みキャッシュ':'BOAT RACE公式直前情報')];
  const weather=fresh.weather||{};
  const captured=fresh.capturedAt?new Date(fresh.capturedAt):null;
  summary.push('取得日時：'+(captured&&Number.isFinite(captured.getTime())?captured.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST':'未確認'));
  summary.push('風向：'+(fresh.windDirectionVerified===true?fmtBefore(weather.windDirection):'未確認')+' / 風速：'+(fresh.weatherVerified===true&&Number.isFinite(weather.windSpeed)?weather.windSpeed+'m/s':'未確認')+' / 波高：'+(fresh.weatherVerified===true&&Number.isFinite(weather.waveHeight)?weather.waveHeight+'cm':'未確認'));
  if(exRows.length!==6||stRows.length!==6)summary.push('不足分は未確認として表示します。0は実測値として補いません。');
  if(fresh.diagnostics?.beforeinfoReason)summary.push('取得診断：'+fresh.diagnostics.beforeinfoReason);
  summary.push('直前情報の通信時間：'+((await beforeTask).elapsed/1000).toFixed(2)+'秒 / ボタン操作から表示まで：'+((performance.now()-loadStarted)/1000).toFixed(2)+'秒');
  if(token===raceDataRequest){status.textContent=summary.join(String.fromCharCode(10));status.style.whiteSpace='pre-wrap';morningBlueGeneration++;void renderSavedMorningBlue();}
 }catch(error){
  if(token===raceDataRequest)status.textContent='直前情報の再取得に失敗：'+String(error.message||error)+'。展示ST・展示タイム・進入の最新値は未確認です。出走表・近況データの表示は維持しています。予想点に直前情報が反映されたとは扱いません。';
 }finally{if(raceDataController===controller)raceDataController=null;}
})();
const makulaboUpdated=syncVerifiedMakulaboComparison();if(verifiedMakulabo&&makulaboUpdated>0)document.getElementById('makulaboSearchStatus').textContent='直近50走データを選手比較表に反映：'+makulaboUpdated+'/6艇。黄色欄の予想反映状況は各予想の取得・保存表示を確認してください。';if(d.statsVerified===true&&stats.length===6&&racers.length===6){const table=document.createElement('table');table.style.cssText='border-collapse:collapse;width:100%;font-size:.9rem';const head=document.createElement('tr');['艇・選手','全国2連対率','全国3連対率','当地2連対率','当地3連対率'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border-bottom:1px solid #aaa;text-align:left;padding:7px';head.appendChild(th)});table.appendChild(head);for(let i=1;i<=6;i++){const t=stats.find(v=>v.boat===i),x=racers.find(v=>v.boat===i),tr=document.createElement('tr');[i+' '+(x?.name||'未確認'),t?.nationwide?.secondPlaceRate,t?.nationwide?.thirdPlaceRate,t?.local?.secondPlaceRate,t?.local?.thirdPlaceRate].forEach((v,j)=>{const td=document.createElement('td');td.textContent=j===0?v:(typeof v==='number'&&Number.isFinite(v)?v.toFixed(2)+'%':'未確認');td.style.cssText='border-bottom:1px solid #ddd;padding:7px';tr.appendChild(td)});table.appendChild(tr)}finish.replaceChildren(table)}else{finish.textContent='公式の6艇分の入賞率を照合できていません。推測値は表示しません。'}p.replaceChildren();const note=document.createElement('p');note.textContent='公式選手情報: '+(d.racersVerified===true?'照合済':'未確認')+' / 勝率・モーター: '+(d.statsVerified===true?'照合済':'未確認')+' / 展示: '+(d.exhibitionVerified===true?'照合済':'未確認')+' / ST・進入: '+(d.startVerified===true?'照合済':'未確認');p.appendChild(note);if(d.statsVerified===true&&stats.length===6&&racers.length===6){const rows=stats.map(t=>{const metric=v=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v);const win=metric(t?.nationwide?.winRate),motor=metric(t?.motor?.secondPlaceRate);return {boat:t.boat,name:racers.find(x=>x.boat===t.boat)?.name||'',win,motor,valid:Number.isFinite(win)&&win>=0&&win<=10&&Number.isFinite(motor)&&motor>=0&&motor<=100};});if(rows.every(x=>x.valid)){
// Diagnostic ranking mirrors buildMorningRaceInputs: 70/30, or 50/20/30 with verified local rates.
const ranked=stats.map(t=>({boat:t.boat,win:Number(t.nationwide.winRate),motor:Number(t.motor.secondPlaceRate),local:t.local?.winRate==null?NaN:Number(t.local.winRate),top2:t.nationwide?.secondPlaceRate==null?NaN:Number(t.nationwide.secondPlaceRate),top3:t.nationwide?.thirdPlaceRate==null?NaN:Number(t.nationwide.thirdPlaceRate)}));
const localOK=ranked.every(t=>Number.isFinite(t.local)&&t.local>=0&&t.local<=10);
const placesOK=ranked.every(t=>Number.isFinite(t.top2)&&t.top2>=0&&t.top2<=100&&Number.isFinite(t.top3)&&t.top3>=t.top2&&t.top3<=100);
const rank=key=>new Map(ranked.slice().sort((a,b)=>b[key]-a[key]||a.boat-b.boat).map((t,i)=>[t.boat,6-i]));
const wr=rank('win'),mr=rank('motor'),lr=localOK?rank('local'):null,pr2=placesOK?rank('top2'):null,pr3=placesOK?rank('top3'):null;
const scores=ranked.map(t=>({boat:t.boat,score:(localOK?5*wr.get(t.boat)+2*lr.get(t.boat)+3*mr.get(t.boat):7*wr.get(t.boat)+3*mr.get(t.boat))+(placesOK?(pr2.get(t.boat)+pr3.get(t.boat))/100:0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat);
const summary=document.createElement('p');summary.textContent='個別予想と同じ順位評価（暫定）：'+(localOK?'全国50%・当地20%・モーター30%':'全国70%・モーター30%（当地未確認）')+'。全国2連対率・3連対率の補助評価：'+(placesOK?'反映':'未反映')+'。点数は勝率や的中確率ではありません。';p.appendChild(summary);
const rankingTable=document.createElement('table');rankingTable.style.cssText='width:100%;border-collapse:collapse;font-size:.9rem;table-layout:fixed';
const rankingHead=document.createElement('tr');['順位','艇・選手','評価点'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='padding:6px;border-bottom:1px solid #aaa;overflow-wrap:anywhere';rankingHead.appendChild(th)});rankingTable.appendChild(rankingHead);
scores.forEach((t,i)=>{const tr=document.createElement('tr');[String(i+1),t.boat+' '+(racers.find(x=>x.boat===t.boat)?.name||''),t.score.toFixed(2)].forEach(v=>{const td=document.createElement('td');td.textContent=v;td.style.cssText='padding:6px;border-bottom:1px solid #666;text-align:center;overflow-wrap:anywhere';tr.appendChild(td)});rankingTable.appendChild(tr)});p.appendChild(rankingTable);
const comparison=document.createElement('table');comparison.style.cssText='width:100%;border-collapse:collapse;font-size:.85rem';
const ch=document.createElement('tr');['順位','全国・当地平均','当地勝率のみ'].forEach(v=>{const th=document.createElement('th');th.textContent=v;ch.appendChild(th)});comparison.appendChild(ch);
const validRate=v=>Number.isFinite(v)&&v>0&&v<=10;
const avgOK=ranked.every(t=>validRate(t.win)&&(validRate(t.local)||t.local===0));
const localOnlyOK=ranked.every(t=>validRate(t.win)&&(validRate(t.local)||t.local===0));
const avgOrder=avgOK?ranked.map(t=>({...t,value:(t.win+(t.local===0?t.win:t.local))/2})).sort((a,b)=>b.value-a.value||a.boat-b.boat):[];
const localOrder=localOnlyOK?ranked.map(t=>({...t,value:t.local===0?t.win:t.local,substituted:t.local===0})).sort((a,b)=>b.value-a.value||a.boat-b.boat):[];
const desc=t=>t?t.boat+' '+(racers.find(x=>x.boat===t.boat)?.name||'')+' '+t.value.toFixed(2)+(t.substituted?'（全国代用）':''):'保留';
for(let i=0;i<6;i++){const tr=document.createElement('tr');[String(i+1),desc(avgOrder[i]),desc(localOrder[i])].forEach((v,j)=>{const td=document.createElement('td');td.textContent=v;td.style.cssText='padding:5px;border-bottom:1px solid #666';if(j===1)td.style.color='#ffffff';if(j===2){const t=localOrder[i];const diff=t&&validRate(t.win)&&validRate(t.local)?Math.round((t.local-t.win)*100):null;td.style.color=diff===null?'#ffffff':diff>=100?'#22c55e':diff<=-100?'#facc15':'#ffffff';}tr.appendChild(td)});comparison.appendChild(tr)}
const comparisonNote=document.createElement('p');comparisonNote.textContent='勝率だけの比較順位（買い目とは別）。平均方式は当地0.00を全国で代用。当地のみ方式も当地0.00は全国で代用し、未取得なら保留。同値は艇番順。';p.appendChild(comparisonNote);p.appendChild(comparison);

const heading=document.createElement('p');heading.textContent='参考用の旧60/40評価（個別予想の順位計算とは別・未検証）';p.appendChild(heading);const table=document.createElement('table');table.style.cssText='width:100%;border-collapse:collapse;font-size:.9rem';const tr=document.createElement('tr');['艇・選手','勝率点 / 60','モーター点 / 40','合計 / 100'].forEach(x=>{const th=document.createElement('th');th.textContent=x;th.style.cssText='padding:6px;border-bottom:1px solid #aaa';tr.appendChild(th)});table.appendChild(tr);for(const x of rows.sort((a,b)=>a.boat-b.boat)){const winScore=Math.round(x.win*6*10)/10,motorScore=Math.round(x.motor*.4*10)/10;const tr=document.createElement('tr');[x.boat+' '+x.name,winScore.toFixed(1),motorScore.toFixed(1),(winScore+motorScore).toFixed(1)].forEach(v=>{const td=document.createElement('td');td.textContent=v;td.style.cssText='padding:7px;border-bottom:1px solid #666;text-align:center';tr.appendChild(td)});table.appendChild(tr)}p.appendChild(table);
// Compare an alternative 70-point racer/local model without overwriting the baseline.
const localRows=stats.map(t=>({boat:t.boat,name:racers.find(x=>x.boat===t.boat)?.name||'',
 national:t.nationwide?.winRate==null?NaN:Number(t.nationwide.winRate),local:t.local?.winRate==null?NaN:Number(t.local.winRate),
 motor:t.motor?.secondPlaceRate==null?NaN:Number(t.motor.secondPlaceRate)}));
if(localRows.length===6&&localRows.every(x=>Number.isFinite(x.national)&&x.national>=0&&x.national<=10&&Number.isFinite(x.local)&&x.local>=0&&x.local<=10&&Number.isFinite(x.motor)&&x.motor>=0&&x.motor<=100)){
 const heading2=document.createElement('p');heading2.textContent='比較用：選手・当地70点モデル（全国40＋当地30＋モーター30）';p.appendChild(heading2);
 const table2=document.createElement('table');table2.style.cssText='width:100%;border-collapse:collapse;font-size:.85rem';
 const head2=document.createElement('tr');['艇・選手','全国 /40','当地 /30','モーター /30','合計 /100'].forEach(v=>{const th=document.createElement('th');th.textContent=v;th.style.padding='6px';head2.appendChild(th)});table2.appendChild(head2);
 for(const x of localRows.sort((a,b)=>a.boat-b.boat)){const parts=[x.national*4,x.local*3,x.motor*.3].map(v=>Math.round(v*10)/10);
 const tr=document.createElement('tr');[x.boat+' '+x.name,...parts.map(v=>v.toFixed(1)),(parts.reduce((a,b)=>a+b,0)).toFixed(1)].forEach(v=>{const td=document.createElement('td');td.textContent=v;td.style.cssText='padding:7px;border-bottom:1px solid #666;text-align:center';tr.appendChild(td)});table2.appendChild(tr)}
 p.appendChild(table2);const msg=document.createElement('p');msg.textContent='比較用の仮配点です。全国・当地の勝率が公式確認できた場合のみ表示。モーター30点は直前情報が未取得のための暫定配分で、展示等を取得できたら再検討します。予想の買い目は従来方式のままです。';p.appendChild(msg);
}else{const msg=document.createElement('p');msg.textContent='全国40点＋当地30点の比較モデルは、公式の当地勝率など6艇分が確認できないため保留します。';p.appendChild(msg)}
const caution=document.createElement('p');caution.textContent='暫定点は全国勝率60点＋モーター2連対率40点の単純換算です。展示・ST・進入・風・直近50走データは未反映。的中確率ではありません。';p.appendChild(caution)}else{const warn=document.createElement('p');warn.textContent='評価に必要な数値が不足しているため点数は表示しません。';p.appendChild(warn)}}else{const warn=document.createElement('p');warn.textContent='公式6艇の勝率・モーター情報が揃うまで評価点を保留します。';p.appendChild(warn)}}

</script></body></html>`;
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}

if (u.pathname === '/api/official/schedule') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid YYYYMMDD date'},400);
  const source='https://www.boatrace.jp/owpc/pc/race/index?hd='+date;
  try{
    const upstream=await fetch(source,{signal:AbortSignal.timeout(12000)});
    if(!upstream.ok)return reply(request,{date,verified:false,venues:[],reason:'Official schedule unavailable',source});
    const html=await upstream.text();
    const requestedMonth=String(Number(date.slice(4,6)));
    const requestedDay=String(Number(date.slice(6,8)));
    const headingPattern=new RegExp(requestedMonth+'月\\s*'+requestedDay+'日のレース情報');
    if(!headingPattern.test(html))return reply(request,{date,verified:false,venues:[],source,reason:'Official page date heading does not match requested date'});
    const links=[...html.matchAll(/href=["']([^"']*\/owpc\/pc\/race\/racelist[^"']*)["']/gi)];
    const codes=new Set();
    for(const match of links){try{const link=new URL(match[1].replace(/&amp;/g,'&'),'https://www.boatrace.jp');const code=Number(link.searchParams.get('jcd'));if(code>=1&&code<=24&&(!link.searchParams.get('hd')||link.searchParams.get('hd')===date))codes.add(code)}catch{}}
    const venues=[...codes].sort((a,b)=>a-b);
    return reply(request,{date,verified:false,venues,source,reason:'Venue links are diagnostic candidates only; not a verified complete schedule',linkCount:links.length});
  }catch{return reply(request,{date,verified:false,venues:[],source,reason:'Official schedule request failed'})}
}

if (u.pathname === '/api/official/verify-one-venue') {
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24)return reply(request,{error:'Invalid date or venue'},400);
  try{
    const official=await fetchOfficialRacers(date,venue,1,{verificationOnly:true});
    return reply(request,{date,venue,verified:official.verified===true,reason:official.reason||null});
  }catch(error){return reply(request,{date,venue,verified:false,reason:String(error?.message||error).slice(0,120)});}
}
if (u.pathname === '/api/official/active-venues') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid YYYYMMDD date'},400);
  const offset=Number(u.searchParams.get('offset')||0);
  if(!Number.isInteger(offset)||offset<0||offset>=24)return reply(request,{error:'Invalid offset; use 0..23'},400);
  const venue=offset+1;
  let check;
  try{
    const official=await fetchOfficialRacers(date,venue,1,{verificationOnly:true,fastVerification:true});
    check={venue,status:official.verified===true?'race1_entry_verified':'unverified',reason:official.verified===true?null:(official.reason||'official_rows_unverified')};
  }catch(error){
    check={venue,status:'unverified',reason:error?.name==='TimeoutError'?'official_timeout':String(error?.message||'official_request_failed').slice(0,100)};
  }
  return reply(request,{date,verifiedVenues:check.status==='race1_entry_verified'?[venue]:[],checks:[check],offset,
    nextOffset:offset<23?offset+1:null,scanComplete:offset===23,completeScheduleVerified:false,
    note:'Unverified is not proof of non-operation.'});

}

if (u.pathname === '/api/official/verified-races') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24)
    return reply(request,{error:'Invalid date or venue'},400);
  const requestedRace=u.searchParams.get('race');
  if(requestedRace!==null&&(!/^(?:[1-9]|1[0-2])$/.test(requestedRace)))return reply(request,{error:'Invalid race'},400);
  const races=requestedRace!==null?[Number(requestedRace)]:Array.from({length:12},(_,i)=>i+1);
  return reply(request,await getVerifiedList('races:'+date+':'+venue+':'+(requestedRace||'all'),async()=>{const checks=await mapOfficialLimited(races,requestedRace!==null?1:3,async race=>{
    try{
      const started=Date.now();
      const official=await fetchOfficialRacers(date,venue,race,{verificationOnly:true,fastVerification:true});
      return {race,verified:official.verified===true,reason:official.verified===true?null:(official.reason||'official_rows_unverified'),elapsedMs:Date.now()-started,diagnostic:official.diagnostic||null};
    }catch(error){return {race,verified:false,reason:error?.name==='TimeoutError'?'official_timeout':String(error?.message||'official_fetch_failed').slice(0,90)};}
  });
  return {date,venue,verifiedRaces:checks.filter(x=>x.verified).map(x=>x.race),
    checks,completeScheduleVerified:false,
    note:'Only verified six-boat official entry lists are selectable. Unverified does not mean cancelled.'};}));
}

if (u.pathname === '/api/predict/independent-methods') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)
    return reply(request,{error:'Invalid date, venue or race'},400);
  let official;
  try{official=await fetchOfficialRacers(date,venue,race);}
  catch(error){return reply(request,{ready:false,reason:'official_fetch_failed',detail:String(error?.message||error).slice(0,100)},502);}
  if(official?.verified!==true||official?.statsVerified!==true||official.statsByBoat?.length!==6)
    return reply(request,{ready:false,reason:'official_six_boat_stats_unverified',methods:{}});
  const beforeUrl=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');
  beforeUrl.searchParams.set('rno',String(race));beforeUrl.searchParams.set('jcd',String(venue).padStart(2,'0'));beforeUrl.searchParams.set('hd',date);
  let start={verified:false,rows:[]},exhibition={verified:false,rows:[]};
  try{const response=await fetch(beforeUrl.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(12000)});
    if(response.ok){const html=await response.text();if(html.length<=1000000){start=extractOfficialStartExhibition(html);exhibition=extractOfficialExhibition(html);}}
  }catch{}
  const starts=new Map((start.verified?start.rows:[]).map(row=>[row.boat,row]));
  const exhibitions=new Map((exhibition.verified?exhibition.rows:[]).map(row=>[row.boat,row]));
  const number=value=>value===null||value===undefined||String(value).trim()===''?NaN:Number(value);
  const racers=official.statsByBoat.map(row=>({boat:row.boat,course:starts.get(row.boat)?.course,
    nationalRate:number(row.nationwide?.winRate),localRate:number(row.local?.winRate),
    averageST:number(row.averageST),motor2Rate:number(row.motor?.secondPlaceRate),
    exhibitionTime:exhibitions.get(row.boat)?.exhibitionTime,last50CoursePodiumRate:NaN}));
  let generated;
  try{generated=generateTwelveIndependentMethods({racers});}
  catch(error){return reply(request,{ready:false,reason:'invalid_six_boat_snapshot',methods:{},detail:String(error?.message||error)});}
  const methods=Object.fromEntries(Object.entries(generated.methods).map(([id,value])=>[id,{...value,
    trifecta:value.status==='predicted'?value.trifecta:null}]));
  return reply(request,{ready:true,date,venue,race,version:generated.version,methods,
    inputStatus:{officialStats:true,entryCourses:start.verified,averageST:racers.every(x=>Number.isFinite(x.averageST)),exhibition:exhibition.verified,last50:false},
    note:'Independent research methods. Missing features abstain. No probability or hit rate is implied.'});
}

if (u.pathname === '/api/predict/selected-race') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)
    return reply(request,{error:'Invalid date, venue or race'},400);
  let official;
  try{official=await fetchOfficialRacers(date,venue,race);}
  catch(e){return reply(request,{date,venue,race,ready:false,main:[],upset:[],reason:'official_fetch_failed',detail:String(e?.message||e).slice(0,120)});}
  // Retry only incomplete official statistics once. The second response must
  // independently pass all six-boat and racer-ID checks before it is used.
  let officialStatsRetry='not_needed';
  if(official?.verified!==true||official?.statsVerified!==true){
    officialStatsRetry='attempted';
    try{
      const retry=await fetchOfficialRacers(date,venue,race,{fastVerification:true});
      if(retry?.verified===true&&retry?.statsVerified===true){
        official=retry;officialStatsRetry='verified';
      }else officialStatsRetry=retry?.reason||'six_boat_stats_still_unverified';
    }catch(error){officialStatsRetry='retry_fetch_failed';}
  }
  const inputs=buildMorningRaceInputs(date,venue,race,official);
  if(!inputs.ready)return reply(request,{date,venue,race,ready:false,main:[],upset:[],reason:inputs.reason||'verified_inputs_missing',
    officialStatsRetry,missingInputs:inputs.missingInputs||[],officialVerified:official?.verified===true,statsVerified:official?.statsVerified===true});
  // Morning batch remains unchanged. Only an explicitly requested selected-race
  // prediction checks beforeinfo; transport failure falls back to the base model.
  const useBeforeinfo=u.searchParams.get('mode')==='beforeinfo';
  let exhibition={verified:false,rows:[]},startExhibition={verified:false,rows:[]},beforeinfoReason='not_requested';
  if(useBeforeinfo){
    const cached=getVerifiedBeforeinfo(date,venue,race)||await readSharedVerifiedBeforeinfo(env,date,venue,race);
    if(cached){exhibition=cached.exhibition;startExhibition=cached.start;beforeinfoReason='verified_recent_cache';}
    // A partial cache must not prevent fetching the missing official component.
    if(!cached||exhibition.verified!==true||startExhibition.verified!==true){
    const url=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');
    url.searchParams.set('rno',String(race));
    url.searchParams.set('jcd',String(venue).padStart(2,'0'));
    url.searchParams.set('hd',date);
    // Allow slower official responses while retrying a transport timeout once,
    // but never retry invalid/partial race data or invent missing values.
    for(const timeoutMs of [9000,9000]){
      try{
        const response=await fetch(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(timeoutMs)});
        if(response.ok){
          const html=await response.text();
          if(html.length<=1000000){
            const fetchedExhibition=extractOfficialExhibition(html);
            const fetchedStart=await enrichGamagoriStart(date,venue,race,extractOfficialStartExhibition(html));
            exhibition=mergeBeforeinfoExhibition(exhibition,fetchedExhibition);
            if(fetchedStart.verified===true)startExhibition=fetchedStart;
            saveVerifiedBeforeinfo(date,venue,race,exhibition,startExhibition);
            await writeSharedVerifiedBeforeinfo(env,date,venue,race,exhibition,startExhibition);
            beforeinfoReason=exhibition.verified===true&&startExhibition.verified===true?'six_boats_verified':
              (exhibition.verified===true||startExhibition.verified===true?'partial_six_boats_verified':'beforeinfo_unverified');
          }else beforeinfoReason='beforeinfo_response_too_large';
        }else beforeinfoReason='beforeinfo_http_'+response.status;
        break;
      }catch(error){
        const timedOut=error?.name==='TimeoutError'||error?.name==='AbortError';
        beforeinfoReason=timedOut?'beforeinfo_timeout':'beforeinfo_fetch_failed';
        if(!timedOut)break;
      }
    }
    }
  }
  const adjustment=useBeforeinfo?applyVerifiedExhibitionAdjustment(inputs.rankedScores,exhibition):
    {applied:false,rankedScores:inputs.rankedScores};
  const startAdjustment=useBeforeinfo?applyVerifiedStartAdjustment(adjustment.rankedScores,startExhibition,official.statsVerified===true?official.statsByBoat:[]):
    {applied:false,rankedScores:adjustment.rankedScores,reason:'not_requested'};
  // Experimental 100-point model, separate from the existing production picks.
  // No guessed values: unavailable inputs receive no points and are reported.
  const experimental=(()=>{
    const stats=official.statsByBoat;
    const exMap=new Map((exhibition.verified===true?exhibition.rows:[]).map(x=>[x.boat,x]));
    const stMap=new Map((startExhibition.verified===true?startExhibition.rows:[]).map(x=>[x.boat,x]));
    const metric=(value,min,max)=>{const n=value===null||value===undefined||String(value).trim()===''?NaN:Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:null};
    const values=stats.map(x=>({boat:x.boat,win:metric(x.nationwide?.winRate,0,10),local:metric(x.local?.winRate,0,10),avgST:metric(x.averageST,0,0.5),motor:metric(x.motor?.secondPlaceRate,0,100),top2:metric(x.nationwide?.secondPlaceRate,0,100),top3:metric(x.nationwide?.thirdPlaceRate,0,100),course:stMap.get(x.boat)?.course,exTime:exMap.get(x.boat)?.exhibitionTime,exST:stMap.get(x.boat)?.startTiming}));
    const rank=(key,ascending=false)=>{const rows=values.filter(x=>typeof x[key]==='number'&&Number.isFinite(x[key])).sort((a,b)=>(ascending?a[key]-b[key]:b[key]-a[key])||a.boat-b.boat);return rows.length===6?new Map(rows.map((x,i)=>[x.boat,(6-i)/6])):null};
    const win=rank('win'),motor=rank('motor'),avgST=rank('avgST',true),exTime=rank('exTime',true),exST=rank('exST',true);
    const courses=startExhibition.verified===true&&new Set(values.map(x=>x.course)).size===6&&values.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6);
    const courseWeights=[1,.72,.52,.39,.27,.18]; // heuristic, not calibrated probabilities
    const rows=values.map(x=>{
      const winBase=x.win===null?0:25*(win?.get(x.boat)||0);
      const localBonus=x.local===null||x.local===0?0:Math.min(2.5,x.local/10*2.5);
      const ability=Math.min(25,winBase+localBonus);
      const course=courses?25*courseWeights[x.course-1]:0;
      const st=avgST?20*avgST.get(x.boat):0;
      const motorScore=motor?15*motor.get(x.boat):0;
      const exhibition=(exTime?7*exTime.get(x.boat):0)+(exST?3*exST.get(x.boat):0);
      const score=ability+course+st+motorScore+exhibition;
      return {boat:x.boat,score:Number(score.toFixed(3)),top2:x.top2,top3:x.top3,components:{ability:Number(ability.toFixed(2)),course:Number(course.toFixed(2)),averageST:Number(st.toFixed(2)),motor:Number(motorScore.toFixed(2)),exhibition:Number(exhibition.toFixed(2)),last50:0}};
    });
    const map=new Map(rows.map(x=>[x.boat,x]));
    const combinations=[];
    for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let d=1;d<=6;d++){
      if(a===b||a===d||b===d)continue;
      const first=map.get(a),second=map.get(b),third=map.get(d);
      const strength=first.score*.54+second.score*.28+third.score*.18+
        (second.top2===null?0:second.top2*.035)+(third.top3===null?0:third.top3*.025);
      combinations.push({boats:[a,b,d],strength});
    }
    combinations.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
    const main=combinations.slice(0,6).map(x=>x.boats);
    const used=new Set(main.map(x=>x.join('-')));
    const upset=combinations.filter(x=>x.boats[0]>=4&&!used.has(x.boats.join('-'))).slice(0,6).map(x=>x.boats);
    const missing=[...(!courses?['course']:[]),...(!avgST?['averageST']:[]),...(!exTime?['exhibitionTime']:[]),...(!exST?['exhibitionST']:[]),'last50','currentMeet','wind'];
    return {ready:true,main,upset,rows,courses:courses?values.map(x=>({boat:x.boat,course:x.course})):[],missingInputs:missing,model:'experimental_100_point_v2_position_suitability_unvalidated',note:'仮配点。コース別選手実績・今節成績・風・50走は未反映。欠損項目は0点であり能力0を意味しません。的中率未検証。'};
  })();
  // Independent local-win-rate model; do not mutate official data or existing picks.
  const localPrediction=(()=>{
    const rate=v=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v);
    const rates=official.statsByBoat.map(x=>({boat:x.boat,national:rate(x.nationwide?.winRate),local:rate(x.local?.winRate)}));
    if(!rates.every(x=>Number.isFinite(x.national)&&x.national>=0&&x.national<=10&&Number.isFinite(x.local)&&x.local>=0&&x.local<=10))
      return {ready:false,reason:'local_win_rates_unverified'};
    const values=rates.map(x=>({...x,value:x.local===0?x.national:x.local,substituted:x.local===0}));
    const byBoat=new Map(values.map(x=>[x.boat,x.value]));
    const localOfficial={...official,statsByBoat:official.statsByBoat.map(x=>({...x,nationwide:{...x.nationwide,winRate:byBoat.get(x.boat)},local:{...x.local,winRate:byBoat.get(x.boat)}}))};
    const base=buildMorningRaceInputs(date,venue,race,localOfficial);
    if(!base.ready)return {ready:false,reason:base.reason};
    const ex=useBeforeinfo?applyVerifiedExhibitionAdjustment(base.rankedScores,exhibition):{applied:false,rankedScores:base.rankedScores};
    const st=useBeforeinfo?applyVerifiedStartAdjustment(ex.rankedScores,startExhibition,official.statsVerified===true?official.statsByBoat:[]):{applied:false,rankedScores:ex.rankedScores};
    return {ready:true,rates:values,baseScores:base.rankedScores,basePicks:rankTrifectaCandidates(base.rankedScores),adjustedScores:st.rankedScores,exhibitionApplied:ex.applied,startApplied:st.applied,method:'local_winrate70_motor30_unvalidated'};
  })();
  const basePicks=rankTrifectaCandidates(inputs.rankedScores);
  const picks=rankTrifectaCandidates(startAdjustment.rankedScores);
  const missingInputs=inputs.missingInputs.filter(x=>
    !(x==='exhibition'&&adjustment.applied)&&!(x==='start'&&startAdjustment.applied));
  return reply(request,{date,venue,race,ready:picks.ready,main:picks.main,upset:picks.upset,
    rankedScores:startAdjustment.rankedScores,experimental,localPrediction,
    scenarioEvidence:{generatedAt:new Date().toISOString(),deadlineAt:inputs.deadlineAt||null,courseStats:matchOfficialCourseStats(officialCourseData,date,official,startExhibition),start:startExhibition.verified===true?startExhibition.rows.map(x=>({boat:x.boat,course:x.course,st:x.startTiming})):[],exhibition:exhibition.verified===true?exhibition.rows.map(x=>({boat:x.boat,time:x.exhibitionTime})):[]},
    method:inputs.method,combinationMethod:picks.method,officialStatsRetry,
    basePrediction:{main:basePicks.main,upset:basePicks.upset},
    predictionChanged:JSON.stringify(basePicks.main)!==JSON.stringify(picks.main)||JSON.stringify(basePicks.upset)!==JSON.stringify(picks.upset),
    predictionMode:startAdjustment.applied?'verified_start_adjusted':(adjustment.applied?'verified_exhibition_adjusted':'base_stats_only'),
    startAdjustmentApplied:startAdjustment.applied,startVerification:startAdjustment.reason||'six_numeric_start_rows_verified',
    averageSTSubstitutions:startAdjustment.averageSTSubstitutions||[],
    startCoursesVerified:startExhibition.verified===true,
    exhibitionAdjustmentApplied:adjustment.applied,exhibitionVerification:beforeinfoReason,
    placeRateTieBreakVerified:inputs.placeRateTieBreakVerified===true,missingInputs,
    verified:'official_six_boat_entries_and_available_verified_metrics_only',
    note:'Provisional base statistics model. Verified exhibition time and numeric start-exhibition timing receive small unvalidated adjustments only when all six rows are confirmed. Course is observed but not scored; wind and last50 are excluded. Not a calibrated probability.'});
}

if (u.pathname === '/api/daily/verified-venue-screen') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  const venue=Number(u.searchParams.get('venue'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24)
    return reply(request,{error:'Invalid YYYYMMDD date or venue 1-24'},400);
  const first=await fetchOfficialRacers(date,venue,1);
  if(first.verified!==true)return reply(request,{date,venue,verified:false,eligible:0,
    categories:{main:[],upset:[],chaos:[]},records:[],
    reason:'official_race1_unverified',scheduleVerified:false});
  const records=await scanVenueMorning(date,venue,first);
  const eligible=records.filter(x=>x.ready===true);
  const categories=classifyDailyRaceCandidates(eligible);
  return reply(request,{date,venue,verified:true,verification:'official_1R_six_boat_entry',
    scanned:12,eligible:eligible.length,held:12-eligible.length,categories,
    records:records.map((x,i)=>({race:i+1,ready:x.ready,
      reason:x.reason||null,missingInputs:x.missingInputs||[],
      picks:x.ready?rankTrifectaCandidates(x.rankedScores):null})),
    scheduleVerified:false,asOf:'request_time_not_0800_snapshot',
    note:'One venue only. Provisional heuristic; missing data is not fabricated. No scheduled run or historical validation.'});
}

if (u.pathname === '/api/daily/national-screen') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'';
  if(!/^20[0-9]{6}$/.test(date))return reply(request,{error:'Invalid YYYYMMDD date'},400);
  // Never infer an official nationwide schedule from incomplete venue links.
  // Explicit venue selection makes the scope auditable and avoids labeling absent data as closed.
  const raw=u.searchParams.get('venues')||'';
  const tokens=raw.split(',').map(x=>x.trim());
  if(tokens.some(x=>!/^([1-9]|1[0-9]|2[0-4])$/.test(x)))
    return reply(request,{error:'Invalid venue codes; use comma-separated integers 1-24'},400);
  const venues=[...new Set(tokens.map(Number))];
  if(!venues.length||venues.length>24||venues.some(v=>!Number.isInteger(v)||v<1||v>24))
    return reply(request,{error:'Provide verified venue codes as comma-separated venues=1,2,... (1-24)'},400);
  const records=[];
  for(const venue of venues) records.push(...await scanVenueMorning(date,venue));
  const eligible=records.filter(x=>x.ready===true);
  const categories=classifyDailyRaceCandidates(eligible);
  const picksByRace=eligible.map(x=>({venue:x.venue,race:x.race,
    picks:rankTrifectaCandidates(x.rankedScores)}));
  return reply(request,{date,venuesRequested:venues,scanned:records.length,
    eligible:eligible.length,held:records.length-eligible.length,categories,
    picksByRace,officialScheduleVerified:false,nationwideComplete:false,
    asOf:'request_time_not_0800_snapshot',
    notice:'On-demand screening of explicitly supplied venues only. Not an automatic 08:00 nationwide run. Rankings and trifectas are unvalidated heuristic candidates; missing last50, course, exhibition, start and weather.'});
}

if (u.pathname === '/api/daily/venue-screen') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue'));
  if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24)
    return reply(request,{error:'Invalid date or venue'},400);
  const records=await scanVenueMorning(date,venue);
  const eligible=records.filter(x=>x.ready===true);
  const classification=classifyDailyRaceCandidates(eligible);
  return reply(request,{date,venue,scanned:12,eligible:eligible.length,held:12-eligible.length,
    categories:classification,records:records.map((x,i)=>{const picks=x.ready?rankTrifectaCandidates(x.rankedScores):null;return {race:i+1,ready:x.ready,reason:x.reason||null,officialVerified:x.officialVerified===true,missingInputs:x.missingInputs||[],picks:picks?.ready?{main:picks.main,upset:picks.upset,method:picks.method}:null};}),
    asOf:'request_time_not_0800_snapshot',officialScheduleVerified:false,
    notice:'This is an on-demand venue screening, not an 08:00 nationwide snapshot. No result is a validated probability.'});
}

if (u.pathname === '/api/backtest/retrospective') {
 if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
 const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
 if(!/^20\d{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)
  return reply(request,{error:'Invalid parameters'},400);
 const resultUrl='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+race+'&jcd='+String(venue).padStart(2,'0')+'&hd='+date;
 // Historical official metrics may have changed since race time. Never label these as an archived 08:00 forecast.
 const [official,resultResponse]=await Promise.all([
  fetchOfficialRacers(date,venue,race),
  fetch(resultUrl,{signal:AbortSignal.timeout(12000)}).catch(()=>null)
 ]);
 const model=buildMorningRaceInputs(date,venue,race,official);
 const result=resultResponse?.ok?parseOfficialFinishOrder(await resultResponse.text()):{verified:false,reason:'result_fetch_failed',finishOrder:[]};
 if(model.ready!==true||result.verified!==true)
  return reply(request,{date,venue,race,status:'held',modelReady:model.ready===true,modelReason:model.reason||null,resultVerified:result.verified===true,resultReason:result.reason||null,method:'retrospective_non_point_in_time',notMorningSnapshot:true});
 const ranked=model.rankedScores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 const combinations=[];
 const byBoat=new Map(ranked.map(x=>[x.boat,x.score]));
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  if(a===b||a===c||b===c)continue;
  combinations.push({pick:a+'-'+b+'-'+c,score:byBoat.get(a)*.56+byBoat.get(b)*.29+byBoat.get(c)*.15,first:a});
 }
 combinations.sort((a,b)=>b.score-a.score||a.pick.localeCompare(b.pick));
 const main=combinations.slice(0,6).map(x=>x.pick);
 const upset=combinations.filter(x=>x.first>=4).slice(0,6).map(x=>x.pick);
 const actual=result.finishOrder.slice(0,3).join('-');
 return reply(request,{date,venue,race,status:'compared',method:'retrospective_non_point_in_time',notMorningSnapshot:true,
  warning:'Official stats may not represent the pre-race historical snapshot. No Makulabo or exhibition input is used. This is a diagnostic reconstruction, not a validated hit rate.',
  modelVersion:model.method,actual,main,upset,mainHit:main.includes(actual),upsetHit:upset.includes(actual),rankedScores:ranked,resultVerified:true});
}

if (u.pathname === '/api/official/result') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=u.searchParams.get('venue')||'',race=u.searchParams.get('race')||'';
  if(!/^20[0-9]{6}$/.test(date)||!/^[0-9]{1,2}$/.test(venue)||!/^[0-9]{1,2}$/.test(race)||Number(venue)<1||Number(venue)>24||Number(race)<1||Number(race)>12)return reply(request,{error:'Invalid parameters'},400);
  const source='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+Number(race)+'&jcd='+venue.padStart(2,'0')+'&hd='+date;
  try{
    const upstream=await fetch(source,{signal:AbortSignal.timeout(12000)});
    if(!upstream.ok)return reply(request,{verified:false,finishOrder:[],reason:'official_result_http_error',source,upstreamStatus:upstream.status});
    const html=await upstream.text();
    const parsed=parseOfficialFinishOrder(html);
    return reply(request,{...parsed,date,venue:Number(venue),race:Number(race),source,diagnostics:{upstreamStatus:upstream.status,htmlBytes:html.length,tableCount:(html.match(/<table\b/gi)||[]).length,hasResultHeading:/着順|レース結果|着/.test(html)},dataReadyForPrediction:false});
  }catch{return reply(request,{verified:false,finishOrder:[],reason:'official_result_fetch_failed',source})}
}

if (u.pathname === '/api/racers/test') {
  return reply(request, {
    status: 'ok',
    racers: extractRacerData('')
  });
}

if (u.pathname === '/tools/makulabo-screenshot') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const html=String.raw`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AXIS 6 | 画像確認</title><style>body{font-family:system-ui,sans-serif;max-width:650px;margin:20px auto;padding:0 14px;color:#172033}label{display:block;margin:12px 0}input{font-size:16px;max-width:100%;padding:8px}input[type=number]{width:68px}img{max-width:100%;max-height:55vh;object-fit:contain}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:5px}button{font-size:16px;padding:10px;margin:8px 4px 8px 0;max-width:100%;white-space:normal;overflow-wrap:anywhere}input,select{box-sizing:border-box;max-width:100%}pre{font-size:13px;line-height:1.55}small{color:#555}</style></head>
<body><h1>AXIS 6：近況データ画像確認</h1>
<p>画像はこの端末内で表示します。自動OCRは未実装です。画像はサーバーへ送信しません。</p>
<label>スクリーンショットを選択 <input id="photo" type="file" accept="image/*"></label>
<div><button id="zoomOut" type="button">縮小 −</button><button id="zoomIn" type="button">拡大 ＋</button><button id="zoomReset" type="button">元に戻す</button></div><div id="imageViewport" style="overflow:auto;max-height:60vh;touch-action:pan-x pan-y"><img id="zoomPreview" alt="拡大画像" hidden style="max-width:none;width:100%;height:auto"></div>
<p style="font-size:14px;color:#475569">① 日付・競艇場・レース番号を選択 → ② CSV取得 → ③ 公式照合・50走比較。未確認データは予想点に反映しません。</p><label>日付（YYYYMMDD） <input id="date" inputmode="numeric" maxlength="8" placeholder="20261114"></label>
<label>競艇場 <select id="venue" style="font-size:16px;padding:10px;max-width:100%"><option value="">競艇場を選択</option><option value="1">桐生</option><option value="2">戸田</option><option value="3">江戸川</option><option value="4">平和島</option><option value="5">多摩川</option><option value="6">浜名湖</option><option value="7">蒲郡</option><option value="8">常滑</option><option value="9">津</option><option value="10">三国</option><option value="11">びわこ</option><option value="12">住之江</option><option value="13">尼崎</option><option value="14">鳴門</option><option value="15">丸亀</option><option value="16">児島</option><option value="17">宮島</option><option value="18">徳山</option><option value="19">下関</option><option value="20">若松</option><option value="21">芦屋</option><option value="22">福岡</option><option value="23">唐津</option><option value="24">大村</option></select></label>
<label>レース番号（1〜12） <input id="race" type="number" min="1" max="12"></label>
<button id="checkSchedule" type="button">公式開催一覧の候補を確認</button><p id="scheduleStatus" role="status">開催一覧は未照合です</p><button id="checkAllVenues" type="button">全国24場の公式1R出走表を確認</button><label style="display:block"><input id="showConfirmedOnly" type="checkbox"> 公式1R確認済みの場だけ表示（未確認の場は非開催とは限りません）</label><p id="allVenuesStatus" role="status">未確認</p><button id="checkVenue" type="button">選択した競艇場の開催情報を確認</button><p id="venueStatus" role="status">未確認（開催・非開催は未判定）</p><button id="checkRaceData" type="button">選択レースの公式データ充足状況を確認</button><p id="raceDataStatus" role="status">未確認</p><div id="last50Comparison" aria-live="polite"></div><button id="fillRacers" type="button">公式出走表から登録番号を入力</button><p id="fillStatus" role="status"></p><p>画像を見ながら走数・1〜6着回数を入力してください。6艇すべて必要です。</p><button id="set50" type="button">6艇の走数を50にする</button><p id="countStatus" role="status"></p>
<a id="officialRaceLink" href="https://www.boatrace.jp/owpc/pc/race/racelist" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 0">公式出走表を直接開く</a><div><button id="loadCsvCard" type="button">7.7方式：出走表CSVを取得・比較</button></div><button id="fillCsvRacerIds" type="button" disabled>照合済み登録番号を6艇に入力</button><p id="csvFillStatus" role="status">CSV取得・公式照合後に利用できます。</p><pre id="csvCardResult" style="white-space:pre-wrap;overflow-wrap:anywhere" role="status">CSV未取得（非公式データ）</pre><div id="csvComparison" aria-label="6艇の事前比較" style="overflow-x:auto"></div><button id="loadBeforeInfo" type="button">公式直前情報を取得</button><pre id="beforeInfoResult" style="white-space:pre-wrap;overflow-wrap:anywhere" role="status">直前情報は未取得です。</pre><div id="beforeInfoTable" style="overflow-x:auto"></div><div id="dataCoverageSummary" role="status" style="font-size:13px;line-height:1.7;padding:8px 0">事前CSV：未取得 / 直前情報：未取得</div><pre id="evaluationChange" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px">事前CSVと公式直前情報を両方取得すると、項目別の変化を確認できます。</pre><div id="evidenceMatrix" style="overflow-x:auto"></div><section id="historicalReview" style="margin:14px 0;padding:10px;border:1px solid #cbd5e1;border-radius:8px"><strong>過去レース検証（手動着順入力）</strong><p style="font-size:13px">公式結果を確認してから1〜3着の艇番を入力してください。結果の自動取得や統計的有意性の検証は未実装です。</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="finish1" type="number" min="1" max="6" placeholder="1着艇番" style="width:85px"><input id="finish2" type="number" min="1" max="6" placeholder="2着艇番" style="width:85px"><input id="finish3" type="number" min="1" max="6" placeholder="3着艇番" style="width:85px"><button id="reviewResult" type="button">条件と着順を照合</button></div><pre id="reviewOutput" style="white-space:pre-wrap;font-size:13px">結果未入力</pre><button id="fetchOfficialFinish" type="button">公式確定着順を取得</button><span id="finishFetchStatus" role="status" style="font-size:13px">未取得</span><button id="scanOfficialResults" type="button">選択日の同場12Rを取得診断</button><pre id="scanOfficialOutput" style="white-space:pre-wrap;font-size:12px">一括診断は未実行です。</pre><label>確認できたレースを選択 <select id="verifiedRaceChoice"><option value="">診断後に選択できます</option></select></label><button id="openVerifiedRace" type="button" disabled>選択レースの詳細を確認</button><button id="loadSelectedRaceEvidence" type="button">選択レースの3種類のデータをまとめて取得</button><button id="reviewSelectedEvidence" type="button">取得済みデータで条件と着順を照合</button><pre id="loadSelectedRaceEvidenceStatus" style="white-space:pre-wrap;font-size:12px">事前CSV・公式直前情報・公式結果を個別に取得することもできます。</pre><details><summary>公式結果の取得診断</summary><pre id="finishDiagnostics" style="white-space:pre-wrap;font-size:12px">未実行</pre></details><button id="saveReview" type="button" disabled>この検証を一時集計に追加</button><button id="exportReviews" type="button">公式照合済み検証をCSV保存</button><label style="font-size:13px">保存したCSVを読み込んで参考集計 <input id="importReviews" type="file" accept=".csv,text/csv"></label><pre id="importReviewStatus" style="white-space:pre-wrap;font-size:12px">CSV未読込。インポート内容は公式再照合されません。</pre><button id="clearReviews" type="button">一時集計を消去</button><pre id="reviewAggregate" style="white-space:pre-wrap;font-size:13px">集計0レース（この画面を閉じると消えます）</pre></section><div id="rows" style="display:grid;gap:14px"></div>
<button id="check" type="button">公式出走表と照合する</button><pre id="result" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>
<small>選手番号が一致しても画像内の数字自体は未検証です。直近50走の取得成功や予想可能を意味しません。</small>
<details id="dailyRanking" style="margin:24px 0;padding:12px;border:1px solid #cbd5e1;border-radius:12px" aria-label="朝8時の全国レース分析"><summary style="font-weight:700;cursor:pointer;padding:8px">朝8:00 全国レース分析（未実装・開く）</summary>
<h2>朝8:00 全国レース分析ランキング</h2>
<p>本命寄り・穴候補・本命崩れの大荒れ候補を各最大20R表示する予定です。未確認のレースを順位に入れません。</p>
<p id="dailyRankingDate" role="status">対象日：確認中</p>
<div style="display:flex;gap:8px;flex-wrap:wrap">
<button type="button" data-ranking="main">本命 最大20R</button>
<button type="button" data-ranking="upset">穴 最大20R</button>
<button type="button" data-ranking="chaos">大荒れ 最大20R</button>
</div>
<p id="dailyRankingStatus" role="status">朝8時の全国一括分析は未実装です。検証済みのランキングはありません。</p>
<ol id="dailyRankingList"></ol>
<small>朝の事前評価と締切10分前の直前評価は別に保存する予定です。的中確率や回収率は未検証です。</small>
</details>
<script>
const rows=document.getElementById('rows');
// Preselect the exact race from AXIS 6; do not claim Makulabo data was imported.
const selectedFromMain=new URLSearchParams(location.search);
const selectedDate=selectedFromMain.get('date')||'',selectedVenue=selectedFromMain.get('venue')||'',selectedRace=selectedFromMain.get('race')||'';
if(/^20[0-9]{6}$/.test(selectedDate))document.getElementById('date').value=selectedDate;
if(/^(?:[1-9]|1[0-9]|2[0-4])$/.test(selectedVenue))document.getElementById('venue').value=selectedVenue;
if(/^(?:[1-9]|1[0-2])$/.test(selectedRace))document.getElementById('race').value=selectedRace;

function updateOfficialRaceLink(){
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value),link=document.getElementById('officialRaceLink');
 const valid=/^20[0-9]{6}$/.test(date)&&Number.isInteger(venue)&&venue>=1&&venue<=24&&Number.isInteger(race)&&race>=1&&race<=12;
 link.hidden=!valid;
 if(valid)link.href='https://www.boatrace.jp/owpc/pc/race/racelist?hd='+date+'&jcd='+String(venue).padStart(2,'0')+'&rno='+race;
}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',updateOfficialRaceLink);
updateOfficialRaceLink();
let coverageCsv=null,coverageBefore=null;
let priorSnapshot=null,officialSnapshot=null;
let priorSnapshotKey=null,officialSnapshotKey=null;
function invalidatePendingReview(){pendingReview=null;const save=document.getElementById('saveReview');if(save)save.disabled=true}
function currentDataKey(){return document.getElementById('date').value.trim()+'-'+document.getElementById('venue').value+'-'+document.getElementById('race').value}
let scanVersion=0;
function resetResultScan(){scanVersion++;document.getElementById('scanOfficialResults').disabled=false;document.getElementById('scanOfficialOutput').textContent='レース・日付・場の変更により診断をリセットしました。';document.getElementById('verifiedRaceChoice').replaceChildren(new Option('診断後に選択できます',''));document.getElementById('openVerifiedRace').disabled=true}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',resetResultScan);
document.getElementById('openVerifiedRace').addEventListener('click',()=>{const choice=document.getElementById('verifiedRaceChoice'),race=choice.value;if(!/^(?:[1-9]|1[0-2])$/.test(race))return;const select=document.getElementById('race');select.value=race;select.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('scanOfficialOutput').textContent='選択した'+race+'Rに切り替えました。事前CSV・直前情報・公式結果は再取得してください。'});
let evidenceLoadVersion=0;
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',()=>{evidenceLoadVersion++;document.getElementById('loadSelectedRaceEvidence').disabled=false;document.getElementById('loadSelectedRaceEvidenceStatus').textContent='条件が変更されました。まとめて取得を再実行してください。'});
document.getElementById('loadSelectedRaceEvidence').addEventListener('click',async()=>{
 const button=document.getElementById('loadSelectedRaceEvidence'),out=document.getElementById('loadSelectedRaceEvidenceStatus');
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value);
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12){out.textContent='日付・競艇場・レース番号を確認してください。';return}
 const version=++evidenceLoadVersion;button.disabled=true;
 const jobs=[['事前CSV','loadCsvCard','csvCardResult'],['公式直前情報','loadBeforeInfo','beforeInfoResult'],['公式確定着順','fetchOfficialFinish','finishFetchStatus']];
 out.textContent='3種類の取得を開始しました。公式サイトの応答に時間がかかる場合があります。';
 try{
  for(let i=0;i<jobs.length;i++){
   if(version!==evidenceLoadVersion)return;
   const [name,id,statusId]=jobs[i];document.getElementById(id).click();
   const start=Date.now();let last='';
   while(Date.now()-start<45000){
    if(version!==evidenceLoadVersion)return;
    await new Promise(resolve=>setTimeout(resolve,400));
    last=document.getElementById(statusId).textContent||'';
    if(id==='loadCsvCard'&&(/取得項目|照合できませんでした|取得失敗|エラー|失敗/.test(last)))break;
    if(id==='loadBeforeInfo'&&(/取得失敗|未取得|確認済|取得でき|エラー|失敗|展示|風/.test(last)&&!/確認中/.test(last)))break;
    if(id==='fetchOfficialFinish'&&(/確認済|未確認|取得失敗|エラー|失敗/.test(last)&&!/取得中/.test(last)))break;
   }
   out.textContent=(i+1)+'/3 '+name+'の取得を実行しました。\\n'+(last||'応答待ち・取得状況は各欄を確認してください。')+'\n※データが揃わない場合は分析を保留します。';
  }
  if(version===evidenceLoadVersion){const key=currentDataKey(),csvOk=priorSnapshotKey===key&&priorSnapshot?.officialVerified===true,exOk=officialSnapshotKey===key&&officialSnapshot?.exhibitionVerified===true,stOk=officialSnapshotKey===key&&officialSnapshot?.startVerified===true,resultOk=verifiedFinish?.key===key&&Array.isArray(verifiedFinish.places)&&verifiedFinish.places.length===3;const complete=csvOk&&exOk&&stOk&&resultOk;out.textContent+='\\n【取得後の照合判定】\\nCSV登録番号：'+(csvOk?'公式6艇一致':'未確認')+'\\n展示6艇：'+(exOk?'確認済':'未確認')+'\\n進入6艇：'+(stOk?'確認済':'未確認')+'\\n公式確定着順：'+(resultOk?'確認済':'未確認')+'\n'+(complete?'4条件が揃いました。「条件と着順を照合」を押して検証を進めてください。':'不足データがあるため、検証登録は保留してください。')+'\n※直近50走データは別途未確認です。';}
 }finally{if(version===evidenceLoadVersion)button.disabled=false}
});
document.getElementById('reviewSelectedEvidence').addEventListener('click',()=>{
 const key=currentDataKey(),out=document.getElementById('loadSelectedRaceEvidenceStatus');
 if(priorSnapshotKey!==key||officialSnapshotKey!==key||priorSnapshot?.officialVerified!==true||officialSnapshot?.exhibitionVerified!==true||officialSnapshot?.startVerified!==true||verifiedFinish?.key!==key){out.textContent='検証保留：同一レースの公式登録番号6艇、展示6艇、進入6艇、公式確定着順を確認してください。';return}
 document.getElementById('reviewResult').click();
 const ready=pendingReview?.key===key&&pendingReview.officialResultVerified===true;
 out.textContent=ready?'条件別の照合が成立しました。下の検証結果を確認し、問題なければ「この検証を一時集計に追加」を押してください。':'条件別の照合を実行しましたが、検証は未成立です。下の検証結果に表示された不足・不整合を確認してください。';
});
document.getElementById('scanOfficialResults').addEventListener('click',async()=>{
 const version=++scanVersion,button=document.getElementById('scanOfficialResults'),out=document.getElementById('scanOfficialOutput');
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value);
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24){out.textContent='日付・競艇場を確認してください。';return}
 button.disabled=true;const rows=[],reasons={},confirmed=[];const choice=document.getElementById('verifiedRaceChoice'),open=document.getElementById('openVerifiedRace');choice.replaceChildren(new Option('診断中…',''));open.disabled=true;let verified=0,failed=0;out.textContent='公式結果の取得診断中（0/12）';
 try{
  for(let race=1;race<=12;race++){
   if(version!==scanVersion)return;
   try{
    const response=await fetch('/api/official/result?date='+date+'&venue='+venue+'&race='+race);
    const data=await response.json();if(version!==scanVersion)return;
    const order=Array.isArray(data.finishOrder)?data.finishOrder.map(Number):[];
    const valid=response.ok&&data.verified===true&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
    if(valid){verified++;confirmed.push({race,order:order.slice(0,3)});rows.push(race+'R：確認済 '+order.slice(0,3).join('-'))}
    else{failed++;const reason=String(data.reason||'HTTP '+response.status);reasons[reason]=(reasons[reason]||0)+1;rows.push(race+'R：未確認 '+reason)}
   }catch(err){if(version!==scanVersion)return;failed++;reasons.fetch_or_parse_error=(reasons.fetch_or_parse_error||0)+1;rows.push(race+'R：取得失敗 '+String(err.message||err))}
   out.textContent='選択日・同場の結果取得診断 '+race+'/12\\n確認済：'+verified+' / 未確認：'+failed+'\n'+rows.join('\\n');
  }
  if(version===scanVersion){choice.replaceChildren(new Option(confirmed.length?'確認済みレースを選択':'確認済みレースなし',''));for(const item of confirmed)choice.add(new Option(item.race+'R：'+item.order.join('-'),String(item.race)));open.disabled=confirmed.length===0;}
  if(version===scanVersion)out.textContent+='\\n【診断集計】\\n確認済：'+verified+'/12\\n未確認：'+failed+'/12\\n失敗理由：'+(Object.entries(reasons).map(([k,v])=>k+' '+v+'件').join('、')||'なし')+'\n※取得状況の診断です。予想データとの照合や的中率の検証ではありません。';
 }finally{if(version===scanVersion)button.disabled=false}
});
let finishFetchVersion=0;let verifiedFinish=null;
function currentReviewKey(){return document.getElementById('date').value.trim()+'-'+document.getElementById('venue').value+'-'+document.getElementById('race').value}
for(const id of ['finish1','finish2','finish3'])document.getElementById(id).addEventListener('input',()=>{verifiedFinish=null;pendingReview=null;document.getElementById('saveReview').disabled=true;document.getElementById('finishFetchStatus').textContent='着順が編集されたため公式照合状態を解除しました。'});
function resetFinishFetch(){verifiedFinish=null;finishFetchVersion++;document.getElementById('finishFetchStatus').textContent='未取得';document.getElementById('finishDiagnostics').textContent='レース変更により診断をリセットしました。'}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',resetFinishFetch);
document.getElementById('fetchOfficialFinish').addEventListener('click',async()=>{
 verifiedFinish=null;pendingReview=null;document.getElementById('saveReview').disabled=true;
 const version=++finishFetchVersion,status=document.getElementById('finishFetchStatus'),diagnostics=document.getElementById('finishDiagnostics');diagnostics.textContent='取得中…';
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value);
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12){status.textContent='日付・場・レース番号を確認してください';return}
 status.textContent='公式結果を確認中…';
 try{
  const res=await fetch('/api/official/result?date='+date+'&venue='+venue+'&race='+race);
  const d=await res.json();if(version!==finishFetchVersion)return;
  diagnostics.textContent='API応答：HTTP '+res.status+'\\n照合：'+(d.verified===true?'成功':'未確認')+'\\n理由：'+String(d.reason||'なし')+'\\n公式ページHTTP：'+String(d.diagnostics?.upstreamStatus??d.upstreamStatus??'不明')+'\\nHTML文字数：'+String(d.diagnostics?.htmlBytes??'不明')+'\\nテーブル数：'+String(d.diagnostics?.tableCount??'不明')+'\\n結果見出し検出：'+String(d.diagnostics?.hasResultHeading??'不明')+'\\n候補テーブル：'+String(d.parserDiagnostics?.candidateTables??'不明')+' / 読取行数：'+String(d.parserDiagnostics?.parsedRows??'不明')+' / 数字以外の着順：'+String(d.parserDiagnostics?.nonNumericRanks??'不明')+'\n※公式ページの構造変更・未公開・通信失敗を区別するための診断です。';
  const order=Array.isArray(d.finishOrder)?d.finishOrder.map(x=>Number(x)):[];
  if(!res.ok||d.verified!==true||order.length!==6||order.some(x=>!Number.isInteger(x)||x<1||x>6)||new Set(order).size!==6){status.textContent='公式確定着順を照合できません：'+String(d.reason||'未確認');return}
  ['finish1','finish2','finish3'].forEach((id,i)=>{document.getElementById(id).value=String(order[i])});
  verifiedFinish={key:currentReviewKey(),places:order.slice(0,3)};
  pendingReview=null;document.getElementById('saveReview').disabled=true;
  status.textContent='公式結果の着順 '+order.slice(0,3).join('-')+' を入力しました。「条件と着順を照合」で確認してください。';
 }catch(e){if(version===finishFetchVersion){status.textContent='公式結果の取得失敗：'+String(e.message||e);diagnostics.textContent='通信・JSON解析エラー：'+String(e.message||e)}}
});
const reviewRecords=new Map();let pendingReview=null;
function updateReviewAggregate(){
 const out=document.getElementById('reviewAggregate'),records=[...reviewRecords.values()].filter(r=>r.officialResultVerified===true);
 if(!records.length){out.textContent='公式結果照合済みの集計0レース（この画面を閉じると消えます）';return}
 const groups=[['事前3指標の最高値が2項目以上',x=>x.leaderCount>=2],['展示タイム最短',x=>x.fastest],['展示進入変動',x=>x.courseChange]];
 const lines=groups.map(([label,test])=>{let total=0,top3=0,first=0,raceCount=0,raceFirst=0,raceTop3=0;for(const r of records){const eligible=r.observations.filter(test);if(eligible.length){raceCount++;if(eligible.some(x=>r.places[0]===x.boat))raceFirst++;if(eligible.some(x=>r.places.includes(x.boat)))raceTop3++}for(const x of eligible){total++;if(r.places.includes(x.boat))top3++;if(r.places[0]===x.boat)first++}}return label+'：該当 '+raceCount+'レース / 1着該当 '+raceFirst+'レース / 3着以内該当 '+raceTop3+'レース（艇別：'+total+'艇、1着'+first+'艇、3着以内'+top3+'艇）'});
 out.textContent='公式確定着順を取得済みの一時集計：'+records.length+'レース / 30レース目標まで残り '+Math.max(0,30-records.length)+'レース（重複レースは上書き）\\n'+lines.join('\\n')+'\n※公式結果APIで照合した着順のみ集計。該当艇の件数であり的中率・予測精度ではありません。';
}
document.getElementById('saveReview').addEventListener('click',()=>{
 if(!pendingReview||pendingReview.officialResultVerified!==true)return;
 reviewRecords.set(pendingReview.key,pendingReview);pendingReview=null;document.getElementById('saveReview').disabled=true;updateReviewAggregate();
});
document.getElementById('exportReviews').addEventListener('click',()=>{
 const records=[...reviewRecords.values()].filter(r=>r.officialResultVerified===true);
 if(!records.length){document.getElementById('reviewAggregate').textContent='保存できる公式照合済みの検証はありません。';return}
 const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['race_key','finish_1','finish_2','finish_3','boat','pre_leader_count','fastest_exhibition','exhibition_course_change','official_finish_verified']];
 for(const r of records)for(const x of r.observations)rows.push([r.key,...r.places,x.boat,x.leaderCount,x.fastest?'1':'0',x.courseChange?'1':'0','1']);
 const csv='\\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\\r\\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='boat-score-2-verified-review.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
});
document.getElementById('importReviews').addEventListener('change',async()=>{
 const input=document.getElementById('importReviews'),out=document.getElementById('importReviewStatus'),file=input.files?.[0];
 if(!file)return;
 if(file.size>1024*1024){out.textContent='1MBを超えるCSVは読み込めません。';input.value='';return}
 try{
  const raw=(await file.text()).replace(/^\\uFEFF/,'');
  const parseLine=line=>{const cells=[];let field='',quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){field+='"';i++}else quoted=!quoted}else if(c===','&&!quoted){cells.push(field);field=''}else field+=c}if(quoted)throw Error('引用符が閉じていません');cells.push(field);return cells};
  const lines=raw.split(/\\r?\\n/).filter(x=>x.trim());if(lines.length<2||lines.length>3001)throw Error('行数が不正です');
  const expected=['race_key','finish_1','finish_2','finish_3','boat','pre_leader_count','fastest_exhibition','exhibition_course_change','official_finish_verified'];
  if(parseLine(lines[0]).join('|')!==expected.join('|'))throw Error('AXIS 6のCSV列構成と一致しません');
  const records=new Map();
  for(const line of lines.slice(1)){
   const c=parseLine(line);if(c.length!==9)throw Error('列数が一致しません');
   const [key,f1,f2,f3,boat,count,fast,change,verified]=c;
   if(!/^20[0-9]{6}-(?:[1-9]|1[0-9]|2[0-4])-(?:[1-9]|1[0-2])$/.test(key))throw Error('レース識別子が不正です');
   const places=[f1,f2,f3].map(Number),b=Number(boat),n=Number(count);
   if(places.some(x=>!Number.isInteger(x)||x<1||x>6)||new Set(places).size!==3||!Number.isInteger(b)||b<1||b>6||!Number.isInteger(n)||n<0||n>3||!['0','1'].includes(fast)||!['0','1'].includes(change)||verified!=='1')throw Error('値が不正です');
   if(!records.has(key))records.set(key,{places,observations:[]});const rec=records.get(key);
   if(rec.places.join('-')!==places.join('-')||rec.observations.some(x=>x.boat===b))throw Error('重複・不整合データがあります');
   rec.observations.push({boat:b,leaderCount:n,fastest:fast==='1',courseChange:change==='1'});
  }
  if([...records.values()].some(r=>r.observations.length!==6||new Set(r.observations.map(x=>x.boat)).size!==6))throw Error('6艇分揃っていないレースがあります');
  const groups=[['事前3項目で2項目以上最高',x=>x.leaderCount>=2],['展示最短',x=>x.fastest],['展示進入変動',x=>x.courseChange]];
  const linesOut=groups.map(([label,test])=>{let hits=0,first=0,top3=0,raceCount=0,raceFirst=0,raceTop3=0;for(const r of records.values()){const eligible=r.observations.filter(test);if(eligible.length){raceCount++;if(eligible.some(x=>r.places[0]===x.boat))raceFirst++;if(eligible.some(x=>r.places.includes(x.boat)))raceTop3++}for(const x of eligible){hits++;if(r.places[0]===x.boat)first++;if(r.places.includes(x.boat))top3++}}return label+'：該当 '+raceCount+'レース / 1着該当 '+raceFirst+'レース / 3着以内該当 '+raceTop3+'レース（艇別 '+hits+'艇）'});
  out.textContent='CSV参考集計：'+records.size+'レース / 30レース目標まで残り '+Math.max(0,30-records.size)+'レース\\n'+linesOut.join('\\n')+'\n※CSV内の公式照合済みフラグは自己申告値です。今回の読み込みで公式サイトへの再照合は行っていません。現行の公式確認済み集計には混ぜません。';
 }catch(e){out.textContent='CSV読込失敗：'+String(e.message||e)}finally{input.value=''}
});
document.getElementById('clearReviews').addEventListener('click',()=>{reviewRecords.clear();pendingReview=null;document.getElementById('saveReview').disabled=true;updateReviewAggregate()});
function resetHistoricalReview(){pendingReview=null;document.getElementById('saveReview').disabled=true;for(const id of ['finish1','finish2','finish3'])document.getElementById(id).value='';document.getElementById('reviewOutput').textContent='レース変更・データ更新のため照合結果を消去しました。'}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',resetHistoricalReview);
document.getElementById('reviewResult').addEventListener('click',()=>{
 pendingReview=null;document.getElementById('saveReview').disabled=true;
 const out=document.getElementById('reviewOutput');const places=['finish1','finish2','finish3'].map(id=>{const v=document.getElementById(id).value.trim();return v===''?NaN:Number(v)});
 if(places.some(n=>!Number.isInteger(n)||n<1||n>6)||new Set(places).size!==3){out.textContent='1〜3着に異なる艇番（1〜6）を入力してください。';return}
 if(!priorSnapshot||!officialSnapshot||priorSnapshotKey!==currentDataKey()||officialSnapshotKey!==currentDataKey()||priorSnapshot.officialVerified!==true||officialSnapshot.exhibitionVerified!==true||officialSnapshot.startVerified!==true){out.textContent='同一レースの事前CSV登録番号照合と公式展示・進入の6艇確認が必要です。';return}
 if(!verifiedFinish||verifiedFinish.key!==currentReviewKey()||!verifiedFinish.places.every((x,i)=>x===places[i])){out.textContent='公式結果の着順を取得・照合してください。手入力結果は一時集計に追加できません。';return}
 const boats=priorSnapshot.boats,ex=officialSnapshot.exhibitionByBoat,starts=officialSnapshot.startByCourse,keys=['nationalWinRate','localWinRate','motorPlaceRate'];
 const num=v=>v===null||v===undefined||String(v).trim()===''?null:Number(v);
 if(boats.length!==6||ex.length!==6||starts.length!==6||!boats.every(b=>keys.every(k=>num(b[k])!==null&&Number.isFinite(num(b[k]))))){out.textContent='比較指標が不足しています。';return}
 const boatNumbers=boats.map(b=>Number(b.boat)),exNumbers=ex.map(e=>Number(e.boat)),startNumbers=starts.map(t=>Number(t.boat)),courses=starts.map(t=>Number(t.course)),times=ex.map(e=>Number(e.exhibitionTime));
 const six=[1,2,3,4,5,6];
 if(![boatNumbers,exNumbers,startNumbers,courses].every(a=>a.length===6&&new Set(a).size===6&&six.every(n=>a.includes(n)))||!times.every(t=>Number.isFinite(t)&&t>0)){out.textContent='6艇の艇番・展示進入コース・展示タイムが完全に照合できないため、検証を保留します。';return}
 const max=keys.map(k=>Math.max(...boats.map(b=>num(b[k]))));const min=Math.min(...times);
 const observations=boats.map(b=>{const e=ex.find(x=>Number(x.boat)===Number(b.boat)),t=starts.find(x=>Number(x.boat)===Number(b.boat));return {boat:Number(b.boat),leaderCount:keys.filter((k,i)=>num(b[k])===max[i]).length,fastest:e?Number(e.exhibitionTime)===min:false,courseChange:t?Number(t.course)!==Number(b.boat):false}});
 const key=currentReviewKey();const officialResultVerified=verifiedFinish?.key===key&&verifiedFinish.places.every((x,i)=>x===places[i]);
 pendingReview={key,places,observations,officialResultVerified};document.getElementById('saveReview').disabled=!officialResultVerified;
 out.textContent=(officialResultVerified?'公式結果取得済みの着順：':'手入力の着順（公式未照合・集計不可）：')+places.join('-')+'\n'+observations.map(x=>x.boat+'号艇：'+(places.includes(x.boat)?places.indexOf(x.boat)+1+'着':'3着以内なし')+' / 事前最高値 '+x.leaderCount+'/3 / 展示最短 '+(x.fastest?'該当':'非該当')+' / 進入変動 '+(x.courseChange?'該当':'非該当')).join('\\n')+'\n※単一レースの観察です。予測精度や的中率を示すものではありません。';
});
function renderEvidenceMatrix(){
 const host=document.getElementById('evidenceMatrix');if(!host)return;host.replaceChildren();
 if(!priorSnapshot||!officialSnapshot||priorSnapshotKey!==currentDataKey()||officialSnapshotKey!==currentDataKey()||priorSnapshot.officialVerified!==true||officialSnapshot.exhibitionVerified!==true||officialSnapshot.startVerified!==true)return;
 const boats=priorSnapshot.boats,ex=officialSnapshot.exhibitionByBoat,starts=officialSnapshot.startByCourse;
 if(!Array.isArray(boats)||boats.length!==6||!Array.isArray(ex)||ex.length!==6||!Array.isArray(starts)||starts.length!==6)return;
 const keys=['nationalWinRate','localWinRate','motorPlaceRate'];
 const numeric=v=>v===null||v===undefined||String(v).trim()===''?null:Number(v);
 if(!boats.every(b=>keys.every(k=>numeric(b[k])!==null&&Number.isFinite(numeric(b[k])))))return;
 const maxima=keys.map(k=>Math.max(...boats.map(b=>numeric(b[k]))));
 const times=ex.map(e=>Number(e.exhibitionTime));if(!times.every(t=>Number.isFinite(t)&&t>0))return;
 const shortest=Math.min(...times);
 const title=document.createElement('p');title.textContent='6艇の条件照合表（参考情報・予想判定ではありません）';host.appendChild(title);
 const table=document.createElement('table');table.style.cssText='border-collapse:collapse;min-width:410px;width:100%;font-size:12px';
 const header=document.createElement('tr');['艇','事前3項目の最高値','展示最短','展示進入変動'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border-bottom:1px solid #94a3b8;padding:8px 4px;text-align:center';header.appendChild(th)});table.appendChild(header);
 for(const b of boats){const e=ex.find(x=>Number(x.boat)===Number(b.boat)),t=starts.find(x=>Number(x.boat)===Number(b.boat));if(!e||!t)continue;
  const count=keys.filter((k,i)=>numeric(b[k])===maxima[i]).length;
  const tr=document.createElement('tr');[b.boat+'号艇',count+'/3',Number(e.exhibitionTime)===shortest?'該当':'—',Number(t.course)!==Number(b.boat)?'該当':'—'].forEach(v=>{const td=document.createElement('td');td.textContent=String(v);td.style.cssText='padding:8px 4px;text-align:center;border-bottom:1px solid #e2e8f0';tr.appendChild(td)});table.appendChild(tr)
 }host.appendChild(table);
 const note=document.createElement('p');note.style.fontSize='12px';note.textContent='事前CSV数値は非公式で、最高値の項目数は予想スコアではありません。直近50走データ・オッズ・本番進入は未反映。';host.appendChild(note);
}
function updateRaceChange(){
 renderEvidenceMatrix();
 const box=document.getElementById('evaluationChange');if(!box)return;
 if(!priorSnapshot||!officialSnapshot||priorSnapshotKey!==currentDataKey()||officialSnapshotKey!==currentDataKey()){box.textContent='同じ日付・競艇場・レースの事前CSVと公式直前情報を両方取得してください。';return}
 if(priorSnapshot.officialVerified!==true){box.textContent='CSVの6艇登録番号が公式と一致していないため、事前数値と直前情報の艇別照合を保留します。';return}
 const ex=officialSnapshot.exhibitionVerified?officialSnapshot.exhibitionByBoat:[];
 const st=officialSnapshot.startVerified?officialSnapshot.startByCourse:[];
 if(ex.length!==6||st.length!==6){box.textContent='公式直前情報の6艇照合が未完了のため、比較を保留します。';return}
 const parts=priorSnapshot.boats.map(b=>{
  const e=ex.find(x=>Number(x.boat)===Number(b.boat));const t=st.find(x=>Number(x.boat)===Number(b.boat));
  return b.boat+'号艇：全国勝率 '+(b.nationalWinRate||'未取得')+' / 当地勝率 '+(b.localWinRate||'未取得')+' / モーター2連対率 '+(b.motorPlaceRate||'未取得')+' → 展示 '+(e?.exhibitionTime??'未確認')+' / 進入 '+(t?.course??'未確認')+' / ST '+(t?.startTiming??'未確認');
 });
 const observations=[];
 if(ex.length===6){
  const valid=ex.every(x=>Number.isFinite(Number(x.exhibitionTime))&&Number(x.exhibitionTime)>0);
  if(valid){const min=Math.min(...ex.map(x=>Number(x.exhibitionTime)));observations.push('展示タイム最短：'+ex.filter(x=>Number(x.exhibitionTime)===min).map(x=>x.boat+'号艇').join('・')+'（'+min+'秒）。最短でも1着を保証しません。')}
 }
 if(st.length===6){
  const changes=st.filter(x=>Number(x.boat)!==Number(x.course));
  observations.push(changes.length?'枠番と展示進入コースが異なる艇：'+changes.map(x=>x.boat+'号艇→'+x.course+'コース').join('、'):'展示進入は全艇が枠番と同じです。');
  observations.push('展示STは本番のSTとは異なります。');
 }

 const evidence=[];
 if(priorSnapshot.officialVerified===true&&ex.length===6&&st.length===6){
  const keys=['nationalWinRate','localWinRate','motorPlaceRate'];
  const number=v=>v===null||v===undefined||String(v).trim()===''?null:Number(v);
  if(priorSnapshot.boats.every(b=>keys.every(k=>number(b[k])!==null&&Number.isFinite(number(b[k]))))){
   const maxima=keys.map(k=>Math.max(...priorSnapshot.boats.map(b=>number(b[k]))));
   const shortest=Math.min(...ex.map(e=>Number(e.exhibitionTime)));
   for(const b of priorSnapshot.boats){
    const e=ex.find(x=>Number(x.boat)===Number(b.boat)),t=st.find(x=>Number(x.boat)===Number(b.boat));if(!e||!t)continue;
    const count=keys.filter((k,i)=>number(b[k])===maxima[i]).length,flags=[];
    if(count>=2)flags.push('事前3指標のうち'+count+'項目で最高値');
    if(Number(e.exhibitionTime)===shortest)flags.push('展示最短');
    if(Number(t.course)!==Number(b.boat))flags.push('展示進入変動');
    if(flags.length)evidence.push(b.boat+'号艇：'+flags.join('、'));
   }
  }else evidence.push('事前指標不足：比較保留');
 }else evidence.push('公式登録番号・展示・進入の照合不足：比較保留');
 box.textContent='事前→直前の項目別照合（優劣や買い目は未判定）\\n'+parts.join('\\n')+'\\n【直前の観察】\\n'+(observations.length?observations.join('\\n'):'照合できた観察項目なし')+'\n※事前CSV数値は非公式。展示進入は本番進入の確定情報ではありません。直近50走データ・オッズは未反映。';
 box.textContent+='\\n【候補検討材料（未採点）】\\n'+(evidence.length?evidence.join('、'):'該当なし')+'\\n本命・逆転・穴の判定は保留。';
}

function updateCoverageSummary(){
 const csv=coverageCsv?('CSV '+coverageCsv.populatedFields+'/'+coverageCsv.totalFields+'項目・登録番号'+(coverageCsv.officialVerified?'公式6艇一致':'未照合')):'未取得';
 const before=coverageBefore?('展示'+(coverageBefore.exhibitionVerified?'確認':'不足')+' / ST・進入'+(coverageBefore.startVerified?'確認':'不足')+' / 気象'+(coverageBefore.weatherVerified?'確認':'不足')):'未取得';
 document.getElementById('dataCoverageSummary').textContent='事前データ：'+csv+' / 直前データ：'+before+'。直近50走は別途確認が必要です。';
}
let beforeInfoVersion=0;
function resetBeforeInfo(){invalidatePendingReview();officialSnapshotKey=null;officialSnapshot=null;updateRaceChange();coverageBefore=null;updateCoverageSummary();beforeInfoVersion++;document.getElementById('beforeInfoTable').replaceChildren();document.getElementById('beforeInfoResult').textContent='レース変更後は直前情報を再取得してください。'}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',resetBeforeInfo);
document.getElementById('loadBeforeInfo').addEventListener('click',async()=>{
 const version=++beforeInfoVersion,out=document.getElementById('beforeInfoResult');
 invalidatePendingReview();officialSnapshotKey=null;officialSnapshot=null;coverageBefore=null;updateRaceChange();updateCoverageSummary();document.getElementById('beforeInfoTable').replaceChildren();
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value);
 if(!/^20[0-9]{6}$/.test(date)||venue<1||venue>24||race<1||race>12){out.textContent='日付・競艇場・レース番号を指定してください';return}
 out.textContent='公式直前情報を確認中…（公式サイトが遅い場合があります）';
 try{
  const res=await fetch('/api/official/race-data?date='+date+'&venue='+venue+'&race='+race);
  const d=await res.json();if(version!==beforeInfoVersion)return;
  if(!res.ok){out.textContent='取得失敗：'+String(d.error||res.status);return}
  officialSnapshot=d;officialSnapshotKey=currentDataKey();updateRaceChange();
  coverageBefore={exhibitionVerified:d.exhibitionVerified===true,startVerified:d.startVerified===true,weatherVerified:d.weatherVerified===true};updateCoverageSummary();
  const holder=document.getElementById('beforeInfoTable');holder.replaceChildren();
  const exhibition=d.exhibitionVerified&&Array.isArray(d.exhibitionByBoat)?d.exhibitionByBoat:[];
  const starts=d.startVerified&&Array.isArray(d.startByCourse)?d.startByCourse:[];
  if(exhibition.length===6||starts.length===6){
   const table=document.createElement('table');table.style.cssText='border-collapse:collapse;width:100%;min-width:350px;font-size:13px';
   const header=document.createElement('tr');['艇','展示タイム','チルト','進入コース','展示ST'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='padding:7px 4px;border-bottom:1px solid #94a3b8';header.appendChild(th)});table.appendChild(header);
   for(let boat=1;boat<=6;boat++){
    const ex=exhibition.find(x=>x.boat===boat),st=starts.find(x=>x.boat===boat),tr=document.createElement('tr');
    [boat,ex?.exhibitionTime??'未確認',ex?.tilt??'未確認',st?.course??'未確認',st?.startTiming??'未確認'].forEach(v=>{const td=document.createElement('td');td.textContent=String(v);td.style.cssText='padding:7px 4px;border-bottom:1px solid #e2e8f0;text-align:center';tr.appendChild(td)});table.appendChild(tr)
   }
   holder.appendChild(table);
  }
  if(d.weatherVerified&&d.weather){const p=document.createElement('p');p.style.fontSize='13px';p.textContent='公式水面気象：風速 '+(d.weather.windSpeed??'未確認')+'m / 風向 '+(d.windDirectionVerified?d.weather.windDirection:'未確認')+' / 波高 '+(d.weather.waveHeight??'未確認')+'cm';holder.appendChild(p)}
  if(!holder.children.length){const p=document.createElement('p');p.textContent='表示可能な公式直前データはありません。未確認値を補完しません。';holder.appendChild(p)}
  const missing=Array.isArray(d.missingInputs)?d.missingInputs.join('、'):'詳細不明';
  out.textContent='公式直前情報の取得状況\n'+
   '出走表：'+(d.racersVerified?'確認済み':'未確認')+'\n'+
   '展示・ST・気象など：'+(d.dataReadyForPrediction?'全条件確認済み':'不足あり')+'\n'+
   '不足項目：'+missing+'\n'+
   '公式照合が完了しない項目は評価に採用しません。'+'\n'+
   '診断：直前HTML='+String(d.diagnostics?.beforeinfoResponseLength??'未取得')+'文字 / 展示候補='+String(d.diagnostics?.exhibitionCandidateCount??0)+'艇 / ST候補='+String(d.diagnostics?.startCandidateCount??0)+'艇 / 取得理由='+String(d.diagnostics?.beforeinfoReason??'不明')+' / 気象='+String(d.diagnostics?.weatherParserReason??'未特定');
 }catch(e){if(version===beforeInfoVersion)out.textContent='公式直前情報の取得失敗：'+String(e.message||e)}
});
let csvCardVersion=0;
let verifiedCsvIds=null;
document.getElementById('fillCsvRacerIds').addEventListener('click',()=>{
 if(!verifiedCsvIds||verifiedCsvIds.version!==csvCardVersion)return;
 const targets=Array.from({length:6},(_,i)=>document.querySelector('#rows input[data-boat="'+(i+1)+'"][data-index="0"]'));
 if(targets.some(x=>!x)){document.getElementById('csvFillStatus').textContent='入力欄が見つかりません';return}
 if(targets.some((x,i)=>x.value.trim()&&x.value.trim()!==verifiedCsvIds.ids[i])){document.getElementById('csvFillStatus').textContent='既存の登録番号と異なります。上書きしません。';return}
 targets.forEach((x,i)=>{x.value=verifiedCsvIds.ids[i];x.dispatchEvent(new Event('input',{bubbles:true}))});
 document.getElementById('csvFillStatus').textContent='公式と一致した登録番号6艇分を入力しました。50走の着順回数は未入力です。';
});
function clearCsvCard(){invalidatePendingReview();priorSnapshotKey=null;priorSnapshot=null;updateRaceChange();coverageCsv=null;updateCoverageSummary();document.getElementById('csvComparison').replaceChildren();csvCardVersion++;verifiedCsvIds=null;document.getElementById('fillCsvRacerIds').disabled=true;document.getElementById('csvFillStatus').textContent='レース変更後は再照合が必要です。';document.getElementById('csvCardResult').textContent='レース条件が変わりました。CSVを再取得してください。'}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',clearCsvCard);
document.getElementById('loadCsvCard').addEventListener('click',async()=>{
 invalidatePendingReview();priorSnapshotKey=null;priorSnapshot=null;updateRaceChange();
 const version=++csvCardVersion,out=document.getElementById('csvCardResult');
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value);
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12){out.textContent='日付・競艇場・レース番号を選択してください';return}
 out.textContent='非公式CSVを取得中…';
 try{
  const response=await fetch('/api/csv/race-card?date='+encodeURIComponent(date)+'&venue='+venue+'&race='+race);
  const data=await response.json();if(version!==csvCardVersion)return;
  if(!response.ok||!data.verified||!Array.isArray(data.boats)||data.boats.length!==6){out.textContent='CSV照合できませんでした：'+String(data.reason||data.error||response.status);return}
  verifiedCsvIds=null;document.getElementById('fillCsvRacerIds').disabled=true;
  const ids=data.boats.map(b=>String(b.racerId||'').trim());
  if(data.officialVerified===true&&ids.every(x=>/^[0-9]{4}$/.test(x))&&new Set(ids).size===6){verifiedCsvIds={ids,version};document.getElementById('fillCsvRacerIds').disabled=false;document.getElementById('csvFillStatus').textContent='公式と一致した登録番号を入力できます。'}
  else document.getElementById('csvFillStatus').textContent='公式照合が未完了のため登録番号は自動入力しません。';
  priorSnapshot=data;priorSnapshotKey=currentDataKey();updateRaceChange();
  coverageCsv={populatedFields:data.populatedFields,totalFields:data.totalFields,officialVerified:data.officialVerified===true};updateCoverageSummary();
  const comparison=document.getElementById('csvComparison');comparison.replaceChildren();
  const validNumber=x=>{const n=Number(x);return String(x??'').trim()!==''&&Number.isFinite(n)?n:null};
  const metrics=[['全国勝率','nationalWinRate'],['当地勝率','localWinRate'],['モーター2連対率','motorPlaceRate']];
  const table=document.createElement('table');table.style.cssText='border-collapse:collapse;width:100%;min-width:360px;font-size:13px';
  const head=document.createElement('tr');['艇','選手名',...metrics.map(x=>x[0])].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border-bottom:1px solid #94a3b8;padding:8px 4px;text-align:left';head.appendChild(th)});table.appendChild(head);
  for(const b of data.boats){const tr=document.createElement('tr');const cells=[b.boat,b.name||'未取得',...metrics.map(x=>b[x[1]]||'—')];cells.forEach((value,i)=>{const td=document.createElement('td');td.textContent=String(value);td.style.cssText='border-bottom:1px solid #e2e8f0;padding:8px 4px';if(i>=2){const nums=data.boats.map(row=>validNumber(row[metrics[i-2][1]])).filter(x=>x!==null);if(nums.length===6&&validNumber(value)===Math.max(...nums))td.style.fontWeight='bold'}tr.appendChild(td)});table.appendChild(tr)}
  const status=document.createElement('p');status.style.cssText='font-size:13px;line-height:1.6';
  const coverage=metrics.map(([label,key])=>label+' '+data.boats.filter(b=>validNumber(b[key])!==null).length+'/6艇').join(' / ');
  status.textContent='データ確認：'+(data.officialVerified?'選手登録番号6艇一致':'選手登録番号の公式照合未完了')+'。取得状況：'+coverage+'。不足：展示タイム、展示ST、進入、風向・風速、波高、直近50走データ。CSV数値は公式未照合。';
  const provisional=document.createElement('section');provisional.style.cssText='border-top:1px solid #cbd5e1;padding:10px 0';
  const title=document.createElement('strong');title.textContent='事前評価（試作・判定保留）';provisional.appendChild(title);
  const info=document.createElement('p');info.style.cssText='font-size:13px;line-height:1.6';
  const rates=data.boats.map(b=>({boat:b.boat,rate:validNumber(b.nationalWinRate)}));
  if(rates.every(b=>b.rate!==null)&&rates.length===6){
   const sorted=rates.slice().sort((a,b)=>b.rate-a.rate);
   info.textContent='全国勝率の単純順位：'+sorted.map(x=>x.boat+'号艇 '+x.rate.toFixed(2)).join(' / ')+'。本命・逆転・穴の判定は保留。枠順、進入、展示、直近50走、オッズの確認が必要です。';
  }else info.textContent='全国勝率の不足により参考順位も表示できません。';
  provisional.appendChild(info);
  const multi=document.createElement('p');multi.style.cssText='font-size:13px;line-height:1.6';
  const keys=[['全国勝率','nationalWinRate'],['当地勝率','localWinRate'],['モーター2連対率','motorPlaceRate']];
  const ranks=keys.map(([label,key])=>{
   const values=data.boats.map(b=>({boat:b.boat,value:validNumber(b[key])}));
   if(values.length!==6||values.some(x=>x.value===null))return label+'：未評価（不足）';
   const max=Math.max(...values.map(x=>x.value));
   return label+'の上位：'+values.filter(x=>x.value===max).map(x=>x.boat+'号艇').join('・')+'（'+max+'）';
  });
  multi.textContent='項目別比較（重み付けなし）：'+ranks.join(' / ')+'。異なる指標を合算して順位を決めることはしません。';
  provisional.appendChild(multi);

  const note=document.createElement('p');note.textContent='太字は各項目の最大値（同率を含む）。非公式CSVの単純比較であり、本命・穴の判定や的中確率ではありません。展示・ST・風・直近50走は未反映。';note.style.cssText='font-size:13px;color:#475569';comparison.append(status,table,provisional,note);
  const headings=['艇','選手名','全国勝率','当地勝率','モーター2連対率'];
  out.textContent='非公式CSV（予想点に未反映）\n'+
   '取得項目：'+data.populatedFields+'/'+data.totalFields+'（空欄は未取得）\n'+
   '公式登録番号照合：'+(data.officialVerified?'6艇一致':data.verificationStatus==='csv_racer_ids_missing'?'CSVに登録番号が不足':data.verificationStatus==='official_unavailable'?'公式情報を取得できません':data.verificationStatus==='racer_ids_mismatch'?'登録番号が一致しません':'未確認')+'\n'+
   (data.officialFailureReason?'公式照合失敗理由：'+data.officialFailureReason+'\n':'')+headings.join(' / ')+'\n'+data.boats.map(b=>[b.boat,b.name||'未取得',b.nationalWinRate||'未取得',b.localWinRate||'未取得',b.motorPlaceRate||'未取得'].join(' / ')).join('\n');
 }catch(e){if(version===csvCardVersion)out.textContent='CSV取得エラー：'+String(e.message||e)}
});
const japanDateParts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
const japanToday=japanDateParts.year+japanDateParts.month+japanDateParts.day;
document.getElementById('date').value=japanToday;
updateOfficialRaceLink();
document.getElementById('dailyRankingDate').textContent='対象日：'+japanToday+'（日本時間）';
document.querySelectorAll('[data-ranking]').forEach(button=>button.addEventListener('click',()=>{
 const names={main:'本命寄り',upset:'穴候補',chaos:'本命崩れ・大荒れ候補'};
 document.getElementById('dailyRankingList').replaceChildren();
 document.getElementById('dailyRankingStatus').textContent=names[button.dataset.ranking]+'：検証済みの朝8時分析データはまだありません。架空の順位は表示しません。';
}));

for(let boat=1;boat<=6;boat++){const card=document.createElement('fieldset');card.style.cssText='border:1px solid #cbd5e1;border-radius:12px;padding:12px;min-width:0';const heading=document.createElement('legend');heading.textContent=boat+'号艇';heading.style.fontWeight='bold';card.appendChild(heading);const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';for(let i=0;i<8;i++){const label=document.createElement('label');label.style.cssText='margin:0;min-width:0';const name=i===0?'登録番号':i===1?'走数':(i-1)+'着';label.textContent=name+' ';const input=document.createElement('input');input.setAttribute('aria-label',boat+'号艇 '+name);input.dataset.boat=String(boat);input.dataset.index=String(i);input.type=i===0?'text':'number';input.inputMode='numeric';input.required=true;input.style.cssText='box-sizing:border-box;width:100%;min-width:0';if(i===0)input.maxLength=4;else{input.min='0';input.max='50'}label.appendChild(input);grid.appendChild(label)}card.appendChild(grid);rows.appendChild(card)}
const venueSelector=document.getElementById('venue');
function filterConfirmedVenues(){
 const only=document.getElementById('showConfirmedOnly').checked;
 for(const option of venueSelector.options){if(!option.value)continue;const hide=only&&!option.textContent.includes('（公式1R確認済）');option.hidden=hide;option.disabled=hide}
 if(only&&venueSelector.selectedOptions[0]?.disabled){venueSelector.value='';clearOfficialRacerAutofill()}
}
document.getElementById('showConfirmedOnly').addEventListener('change',filterConfirmedVenues);
let venueCheckVersion=0;
let racerFillVersion=0;
let raceDataCheckVersion=0;
function clearOfficialRacerAutofill(){
 raceDataCheckVersion++;
 document.getElementById('raceDataStatus').textContent='レース条件が変わりました。再確認してください';
 document.getElementById('last50Comparison').replaceChildren();
 // Never carry prior race's manually entered finish counts into another race.
 for(const input of rows.querySelectorAll('input[data-index]:not([data-index="0"])'))input.value='';
 document.getElementById('countStatus').textContent='レース条件が変わったため、前レースの走数・着順回数を消去しました。';
 document.getElementById('result').textContent='前レースの照合結果は無効です。新しいレースで再照合してください。';
 racerFillVersion++;
 for(let boat=1;boat<=6;boat++){
  const input=rows.querySelector('input[data-boat="'+boat+'"][data-index="0"]');
  if(input&&input.dataset.officialAutofilled==='true'){input.value='';delete input.dataset.officialAutofilled}
 }
 document.getElementById('fillStatus').textContent='レース条件が変わりました。公式登録番号を再取得してください';
}
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('change',clearOfficialRacerAutofill);
rows.addEventListener('input',event=>{const input=event.target;if(input.matches('input[data-index="0"]')){racerFillVersion++;delete input.dataset.officialAutofilled}});
document.getElementById('date').addEventListener('input',()=>{
 raceDataCheckVersion++;
 document.getElementById('raceDataStatus').textContent='日付が変更されました。再確認してください';
 document.getElementById('last50Comparison').replaceChildren();
 venueCheckVersion++;
 const selector=document.getElementById('venue');
 for(const option of selector.options){option.textContent=option.textContent.replace(/ （公式1R確認済）$/,'')}
 document.getElementById('allVenuesStatus').textContent='日付が変更されました。24場を再確認してください';
 document.getElementById('scheduleStatus').textContent='日付が変更されました。開催一覧の候補を再確認してください';
 document.getElementById('venueStatus').textContent='日付が変更されました。開催情報は未確認です';
 document.getElementById('fillStatus').textContent='';
 filterConfirmedVenues();
});
document.getElementById('checkAllVenues').addEventListener('click',async()=>{
 const status=document.getElementById('allVenuesStatus');
 const date=document.getElementById('date').value.trim();
 if(!/^20[0-9]{6}$/.test(date)){status.textContent='日付を確認してください';return}
 const selector=document.getElementById('venue');
 const options=[...selector.options].filter(o=>o.value);
 options.forEach(o=>{o.disabled=false;o.textContent=o.textContent.replace(/ （公式1R確認済）$/,'')});
 filterConfirmedVenues();
 const button=document.getElementById('checkAllVenues');button.disabled=true;
 const currentCheck=++venueCheckVersion;
 try{
 status.textContent='24場の公式1Rを照合中…（未確認の場は選択可能のまま）';
 let confirmed=0,unknown=0;
 for(let offset=0;offset<options.length;offset+=4){
  const batch=options.slice(offset,offset+4);
  const results=await Promise.all(batch.map(async option=>{
   try{const response=await fetch('/api/official/racers?'+new URLSearchParams({date,venue:option.value,race:'1'}),{signal:AbortSignal.timeout(12000)});
    const data=await response.json();return response.ok&&data.racersByBoatVerified===true}catch{return false}
  }));
  if(currentCheck!==venueCheckVersion)return;
  results.forEach((verified,i)=>{if(verified){confirmed++;batch[i].textContent+=' （公式1R確認済）'}else unknown++});
  filterConfirmedVenues();
  status.textContent='確認中：'+Math.min(offset+4,24)+'/24場、公式1R確認済 '+confirmed+'場、未確認 '+unknown+'場';
 }
 status.textContent='公式1R確認済 '+confirmed+'場／未確認 '+unknown+'場。未確認は非開催を意味しません。';
 }catch{status.textContent='一括確認で予期しないエラーが発生しました。開催状況は未確定です。'}finally{button.disabled=false}
});
document.getElementById('checkSchedule').addEventListener('click',async()=>{
 const status=document.getElementById('scheduleStatus');
 const date=document.getElementById('date').value.trim();
 if(!/^20[0-9]{6}$/.test(date)){status.textContent='日付を確認してください';return}
 const button=document.getElementById('checkSchedule');button.disabled=true;
 try{
  status.textContent='公式開催一覧を確認中…';
  const response=await fetch('/api/official/schedule?'+new URLSearchParams({date}),{signal:AbortSignal.timeout(12000)});
  const data=await response.json();
  if(date!==document.getElementById('date').value.trim())return;
  if(!response.ok){status.textContent='開催一覧の取得に失敗しました';return}
  const codes=Array.isArray(data.venues)?data.venues:[];
  const names=codes.map(code=>[...document.getElementById('venue').options].find(o=>o.value===String(code))?.textContent).filter(Boolean);
  status.textContent='公式リンクから抽出した候補 '+names.length+'場：'+(names.join('、')||'なし')+'。未検証のため、開催確定や選択制限には使用しません';
 }catch{if(date===document.getElementById('date').value.trim())status.textContent='開催一覧の通信エラーです。開催・非開催は未判定です'}finally{button.disabled=false}
});
document.getElementById('checkVenue').addEventListener('click',async()=>{
 const status=document.getElementById('venueStatus');
 const date=document.getElementById('date').value.trim(),venue=document.getElementById('venue').value.trim();
 if(!/^20[0-9]{6}$/.test(date)||!/^([1-9]|1[0-9]|2[0-4])$/.test(venue)){status.textContent='日付と競艇場を選択してください';return}
 status.textContent='公式1R出走表を確認中…';
 const checkVersion=venueCheckVersion;
 try{
  const response=await fetch('/api/official/racers?'+new URLSearchParams({date,venue,race:'1'}),{signal:AbortSignal.timeout(12000)});
  const data=await response.json();
  if(checkVersion!==venueCheckVersion||date!==document.getElementById('date').value.trim()||venue!==document.getElementById('venue').value.trim())return;
  status.textContent=response.ok&&data.racersByBoatVerified===true?'公式1R出走表を確認できました（開催確認の参考情報）':'公式1R出走表を確認できません。非開催とは断定できません';
 }catch{if(checkVersion===venueCheckVersion&&date===document.getElementById('date').value.trim()&&venue===document.getElementById('venue').value.trim())status.textContent='通信エラー：開催・非開催は未判定です'}
});
document.getElementById('checkRaceData').addEventListener('click',async()=>{
 const status=document.getElementById('raceDataStatus');
 const date=document.getElementById('date').value.trim(),venue=document.getElementById('venue').value.trim(),race=document.getElementById('race').value.trim();
 if(!/^20[0-9]{6}$/.test(date)||!/^([1-9]|1[0-9]|2[0-4])$/.test(venue)||!/^([1-9]|1[0-2])$/.test(race)){status.textContent='日付・競艇場・レース番号を確認してください';return}
 const checkVersion=++raceDataCheckVersion;
 const button=document.getElementById('checkRaceData');button.disabled=true;
 document.getElementById('last50Comparison').replaceChildren();
 status.textContent='公式出走表・展示・スタート・気象を照合中…';
 try{
  const params=new URLSearchParams({date,venue,race});
  const [response,makulaboResponse]=await Promise.all([
   fetch('/api/official/race-data?'+params,{signal:AbortSignal.timeout(20000)}),
   fetch('/api/makulabo/heatmap?'+params,{signal:AbortSignal.timeout(12000)}).catch(()=>null)
  ]);
  const data=await response.json();
  const makulabo=makulaboResponse?.ok?await makulaboResponse.json():null;
  if(checkVersion!==raceDataCheckVersion||date!==document.getElementById('date').value.trim()||venue!==document.getElementById('venue').value.trim()||race!==document.getElementById('race').value.trim())return;
  if(!response.ok){status.textContent='公式データの取得に失敗しました';return}
  const checks=[['選手',data.racersVerified],['勝率・モーター',data.statsVerified],['展示',data.exhibitionVerified],['ST・進入',data.startVerified],['風速・波',data.weatherVerified],['風向',data.windDirectionVerified],['直近50走データ',makulabo?.last50Verified],['近況データヒートマップ',makulabo?.heatmapReadyForAnalysis]];
  status.textContent=checks.map(([name,ok])=>name+'：'+(ok===true?'確認済':'未確認')).join(' ／ ')+'。'+(data.dataReadyForPrediction===true&&makulabo?.last50Verified===true?'データ準備完了':'不足項目があるため予想は保留');
  const comparison=document.getElementById('last50Comparison');comparison.replaceChildren();
  const missingLabels={racers:'選手情報',stats:'勝率・モーター',exhibition:'展示情報',start:'進入・展示ST',weather:'風速・波高',windDirection:'風向'};
  const missing=Array.isArray(data.missingInputs)?data.missingInputs.filter(key=>Object.hasOwn(missingLabels,key)):[];
  const missingLine=document.createElement('p');
  missingLine.textContent='公式データの不足項目：'+(missing.length?missing.map(key=>missingLabels[key]).join('、'):'なし（取得項目の照合結果）');
  comparison.appendChild(missingLine);
  const makulaboLine=document.createElement('p');
  const makulaboIssues=[];
  if(!makulaboResponse?.ok)makulaboIssues.push('取得できませんでした（通信または取得先の制限）');
  else if(makulabo?.status==='unavailable'){
   const reasons={access_restricted_or_login_required:'ログイン・会員登録が必要な可能性',heatmap_requires_client_side_rendering:'ページ内で追加読み込みが必要',heatmap_not_present_in_response:'取得ページにヒートマップが見つかりません'};
   makulaboIssues.push(reasons[makulabo.reason]||'取得ページを確認できません');
  }
  else if(makulabo?.status!=='unavailable'){
   if(makulabo?.last50Verified!==true)makulaboIssues.push('直近50走の確認ができません');
   if(makulabo?.heatmapReadyForAnalysis!==true)makulaboIssues.push('ヒートマップの確認ができません');
  }
  makulaboLine.textContent='近況データの不足項目：'+(makulaboIssues.length?makulaboIssues.join('、'):'なし（取得項目の照合結果）');
  comparison.appendChild(makulaboLine);
  const weatherHeading=document.createElement('h3');weatherHeading.textContent='水面気象・確認状況';comparison.appendChild(weatherHeading);
  const weatherLine=document.createElement('p');
  const w=data.weatherVerified===true?data.weather:null;
  weatherLine.textContent='風速：'+(w&&Number.isFinite(w.windSpeed)?w.windSpeed+'m/s':'未確認')+' ／ 波高：'+(w&&Number.isFinite(w.waveHeight)?w.waveHeight+'cm':'未確認')+' ／ 風向：'+(data.windDirectionVerified===true&&w?.windDirection?w.windDirection:'未確認');
  comparison.appendChild(weatherLine);
  const weatherCaution=document.createElement('p');
  const weatherAlerts=[];
  if(w&&Number.isFinite(w.windSpeed)&&w.windSpeed>=5)weatherAlerts.push('風速5m/s以上');
  if(w&&Number.isFinite(w.waveHeight)&&w.waveHeight>=5)weatherAlerts.push('波高5cm以上');
  if(weatherAlerts.length)weatherCaution.textContent='水面状況の注意：'+weatherAlerts.join('・')+'。これは確認済み数値に基づく表示で、艇ごとの有利不利や着順を推定するものではありません。';
  else if(!w)weatherCaution.textContent='水面状況は未確認です。風や波の条件を推測で補いません。';
  else weatherCaution.textContent='風速・波高の確認値を表示しています。水面条件だけで着順を推定しません。';
  comparison.appendChild(weatherCaution);
  const weatherNote=document.createElement('p');weatherNote.textContent='風・波は現在の5指標比較点に加点していません。風向は公式データから確認できるまで未確認と表示します。';comparison.appendChild(weatherNote);
  if(data.racersVerified===true&&Array.isArray(data.racersByBoat)&&data.racersByBoat.length===6){
   const heading=document.createElement('h3');heading.textContent='公式データ・6艇比較';comparison.appendChild(heading);
   const wrap=document.createElement('div');wrap.style.cssText='max-width:100%;overflow-x:auto';
   const table=document.createElement('table');table.style.cssText='border-collapse:collapse;font-size:13px;white-space:nowrap';
   const header=document.createElement('tr');['艇','選手','全国勝率','当地勝率','モーター2連率','展示タイム','チルト','進入','展示ST'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border:1px solid #cbd5e1;padding:5px';header.appendChild(th)});table.appendChild(header);
   const statMap=new Map((data.statsVerified===true?data.statsByBoat:[]).map(x=>[x.boat,x]));
   const exhibitionMap=new Map((data.exhibitionVerified===true?data.exhibitionByBoat:[]).map(x=>[x.boat,x]));
   const startMap=new Map((data.startVerified===true?data.startByCourse:[]).map(x=>[x.boat,x]));
   const show=value=>value===null||value===undefined?'未確認':String(value);
   data.racersByBoat.slice().sort((a,b)=>a.boat-b.boat).forEach(racer=>{
    const stat=statMap.get(racer.boat),exhibition=exhibitionMap.get(racer.boat),start=startMap.get(racer.boat);
    const values=[racer.boat,racer.name,stat?.nationwide?.winRate,stat?.local?.winRate,stat?.motor?.secondPlaceRate===undefined?null:stat.motor.secondPlaceRate+'%',exhibition?.exhibitionTime,exhibition?.tilt,start?.course,start?.startTiming];
    const tr=document.createElement('tr');values.forEach(value=>{const td=document.createElement('td');td.textContent=show(value);td.style.cssText='border:1px solid #cbd5e1;padding:5px;text-align:center';tr.appendChild(td)});table.appendChild(tr);
   });
   wrap.appendChild(table);comparison.appendChild(wrap);
   const note=document.createElement('p');note.textContent='確認済みの公式データのみ表示。展示STは本番のSTではありません。未確認項目は予想に利用しません。';comparison.appendChild(note);
  }
  if(makulabo?.last50Verified!==true){
   const partial=Array.isArray(makulabo?.last50PartialRows)?makulabo.last50PartialRows.filter(row=>row.verified===true&&Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&Number.isInteger(row.runs)&&row.runs>0&&Array.isArray(row.counts)&&row.counts.length===6&&row.counts.every(n=>Number.isInteger(n)&&n>=0)&&row.counts.reduce((sum,n)=>sum+n,0)===row.runs):[];
   const warning=document.createElement('p');warning.textContent=partial.length?'直近50走データ：'+partial.length+'艇の公式選手名照合済みデータを参考比較として表示します。未掲載の艇は未確認。6艇照合未完了のため30点評価・予想点には反映しません。':'直近50走データが未確認のため、50走比較と30点評価は表示できません。';comparison.appendChild(warning);
   if(partial.length){
    const heading=document.createElement('h3');heading.textContent='直近50走データ・取得済み艇の参考比較';comparison.appendChild(heading);
    const wrap=document.createElement('div');wrap.style.cssText='max-width:100%;overflow-x:auto';
    const table=document.createElement('table');table.style.cssText='border-collapse:collapse;font-size:13px;white-space:nowrap';
    const head=document.createElement('tr');['艇','選手','走数','1着率','3連対率','平均着順','確認'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border:1px solid #cbd5e1;padding:5px';head.appendChild(th)});table.appendChild(head);
    const byBoat=new Map(partial.map(row=>[row.boat,row]));
    const official=Array.isArray(makulabo?.last50IdentityComparison?.official)?makulabo.last50IdentityComparison.official:[];
    for(let boat=1;boat<=6;boat++){
     const row=byBoat.get(boat),tr=document.createElement('tr');
     const values=row?[boat,row.name,row.runs,(100*row.counts[0]/row.runs).toFixed(1)+'%',(100*(row.counts[0]+row.counts[1]+row.counts[2])/row.runs).toFixed(1)+'%',Number.isFinite(row.average)?row.average.toFixed(2):'未確認','公式名照合済']: [boat,official.find(r=>r.boat===boat)?.name||'未確認','未確認','未確認','未確認','未確認','未掲載'];
     values.forEach(value=>{const td=document.createElement('td');td.style.cssText='border:1px solid #cbd5e1;padding:5px';td.textContent=String(value);tr.appendChild(td)});table.appendChild(tr);
    }
    wrap.appendChild(table);comparison.appendChild(wrap);
   }
  }
  if(makulabo?.last50Verified===true&&!(makulabo?.last50Verified===true&&Array.isArray(makulabo.last50ByBoat)&&makulabo.last50ByBoat.length===6&&makulabo.last50ByBoat.every(row=>Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&Number.isInteger(row.runs)&&row.runs>0&&Array.isArray(row.counts)&&row.counts.length===6&&row.counts.every(n=>Number.isInteger(n)&&n>=0)&&row.counts.reduce((sum,n)=>sum+n,0)===row.runs)&&new Set(makulabo.last50ByBoat.map(row=>row.boat)).size===6)){const warning=document.createElement('p');warning.textContent='直近50走データの集計が不整合です。艇番・走数・着順合計を再確認してください。比較点は表示しません。';comparison.appendChild(warning)}
  if(makulabo?.last50Verified===true&&Array.isArray(makulabo.last50ByBoat)&&makulabo.last50ByBoat.length===6&&makulabo.last50ByBoat.every(row=>Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&Number.isInteger(row.runs)&&row.runs>0&&Array.isArray(row.counts)&&row.counts.length===6&&row.counts.every(n=>Number.isInteger(n)&&n>=0)&&row.counts.reduce((sum,n)=>sum+n,0)===row.runs)&&new Set(makulabo.last50ByBoat.map(row=>row.boat)).size===6){
   const heading=document.createElement('h3');heading.textContent='直近50走データ・枠別比較';comparison.appendChild(heading);
   const note=document.createElement('p');note.textContent='公式選手名と照合済みの集計値です。1着率と3連対率は直近走数を分母に計算した参考値です。予想評価点にはまだ変換していません。';comparison.appendChild(note);
   const scroll=document.createElement('div');scroll.style.cssText='max-width:100%;overflow-x:auto';
   const table=document.createElement('table');table.style.cssText='border-collapse:collapse;font-size:13px;white-space:nowrap';
   const header=document.createElement('tr');['艇','選手','1着','2着','3着','4着','5着','6着','走数','平均','1着率','3連対率'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border:1px solid #cbd5e1;padding:4px';header.appendChild(th)});table.appendChild(header);
   const summary=document.createElement('p');
   const sortedByFirst=makulabo.last50ByBoat.slice().sort((a,b)=>(b.counts[0]/b.runs)-(a.counts[0]/a.runs)||a.boat-b.boat);
   const sortedByTop3=makulabo.last50ByBoat.slice().sort((a,b)=>((b.counts[0]+b.counts[1]+b.counts[2])/b.runs)-((a.counts[0]+a.counts[1]+a.counts[2])/a.runs)||a.boat-b.boat);
   summary.textContent='参考比較（直近走数ベース）：1着率トップ '+sortedByFirst[0].boat+'号艇 ／ 3連対率トップ '+sortedByTop3[0].boat+'号艇。枠・相手関係・展示・風などを反映した予想順位ではありません。';
   comparison.appendChild(summary);
   const officialReady=data.racersVerified===true&&data.statsVerified===true&&data.exhibitionVerified===true&&data.startVerified===true&&Array.isArray(data.statsByBoat)&&data.statsByBoat.length===6&&Array.isArray(data.exhibitionByBoat)&&data.exhibitionByBoat.length===6&&Array.isArray(data.startByCourse)&&data.startByCourse.length===6;
   if(!officialReady){const warning=document.createElement('p');warning.textContent='5指標比較は未表示：公式の出走表・勝率とモーター・展示・進入/STのいずれかが未確認です。';comparison.appendChild(warning)}
   const uniqueSix=rows=>Array.isArray(rows)&&rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6);
   const racerMatch=officialReady&&uniqueSix(data.racersByBoat)&&uniqueSix(data.statsByBoat)&&uniqueSix(data.exhibitionByBoat)&&uniqueSix(data.startByCourse)&&data.racersByBoat.every(racer=>data.statsByBoat.some(stat=>stat.boat===racer.boat&&String(stat.racerId)===String(racer.racerId)))&&new Set(data.startByCourse.map(row=>row.course)).size===6&&data.startByCourse.every(row=>Number.isInteger(row.course)&&row.course>=1&&row.course<=6);
   if(officialReady&&!racerMatch){const warning=document.createElement('p');warning.textContent='5指標比較は未表示：公式データの艇番・選手ID・進入の対応を確認できません。';comparison.appendChild(warning)}
   if(racerMatch){
    const stats=new Map(data.statsByBoat.map(x=>[x.boat,x]));
    const exhibitions=new Map(data.exhibitionByBoat.map(x=>[x.boat,x]));
    const starts=new Map(data.startByCourse.map(x=>[x.boat,x]));
    const complete=makulabo.last50ByBoat.every(row=>{
     const stat=stats.get(row.boat),ex=exhibitions.get(row.boat),st=starts.get(row.boat);
     return stat&&ex&&st&&Number.isFinite(stat.nationwide?.winRate)&&stat.nationwide.winRate>=0&&stat.nationwide.winRate<=10&&Number.isFinite(stat.motor?.secondPlaceRate)&&stat.motor.secondPlaceRate>=0&&stat.motor.secondPlaceRate<=100&&Number.isFinite(ex.exhibitionTime)&&ex.exhibitionTime>=5&&ex.exhibitionTime<=9&&Number.isInteger(st.course)&&typeof st.startTiming==='number'&&Number.isFinite(st.startTiming)&&st.startTiming>=0&&st.startTiming<=1;
    });
    if(!complete){const warning=document.createElement('p');warning.textContent='5指標比較は未表示：公式データの数値・進入・展示STが6艇分そろっていません。未確認値を0点扱いしません。';comparison.appendChild(warning)}
    if(complete){
     const rows=makulabo.last50ByBoat.map(row=>({
      boat:row.boat,
      course:starts.get(row.boat).course,
      sampleRuns:row.runs,
      win:stats.get(row.boat).nationwide.winRate,
      motor:stats.get(row.boat).motor.secondPlaceRate,
      time:exhibitions.get(row.boat).exhibitionTime,
      st:starts.get(row.boat).startTiming,
      top3:(row.counts[0]+row.counts[1]+row.counts[2])/row.runs*100
     }));
     const rank=(key,ascending=false)=>{
      const ordered=rows.slice().sort((a,b)=>(ascending?a[key]-b[key]:b[key]-a[key])||a.boat-b.boat);
      const points=new Map();
      for(let i=0;i<ordered.length;){
       let end=i+1;
       while(end<ordered.length&&ordered[end][key]===ordered[i][key])end++;
       const averagePoints=( (6-i)+(6-(end-1)) )/2;
       for(let j=i;j<end;j++)points.set(ordered[j].boat,averagePoints);
       i=end;
      }
      return points;
     };
     const factors=[['win',false],['motor',false],['time',true],['st',true],['top3',false]].map(([key,ascending])=>rank(key,ascending));
     const totals=rows.map(row=>({boat:row.boat,total:factors.reduce((sum,map)=>sum+map.get(row.boat),0)})).sort((a,b)=>b.total-a.total||a.boat-b.boat);
     const rankingLine=document.createElement('p');
     rankingLine.textContent='暫定比較順位：'+totals.map(row=>String(1+totals.filter(other=>other.total>row.total).length)+'位 '+String(row.boat)+'号艇 '+String(row.total)+'点').join(' ／ ');
     comparison.appendChild(rankingLine);
     const movedCourses=rows.filter(row=>row.boat!==row.course).sort((a,b)=>a.boat-b.boat);
     const courseNotice=document.createElement('p');
     courseNotice.textContent=movedCourses.length?'展示進入の枠なり変更：'+movedCourses.map(row=>String(row.boat)+'号艇→'+String(row.course)+'コース').join('、')+'。展示進入と本番進入は異なる可能性があります。':'展示進入は枠なり（1〜6コース）。本番進入は未確認です。';
     comparison.appendChild(courseNotice);
     const sampleNotice=document.createElement('p');
     const shortSamples=rows.filter(row=>row.sampleRuns<50).sort((a,b)=>a.boat-b.boat);
     sampleNotice.textContent=shortSamples.length?'直近50走に満たない艇：'+shortSamples.map(row=>String(row.boat)+'号艇 '+String(row.sampleRuns)+'走').join('、')+'。走数が少ない成績の解釈には注意が必要です。':'直近走数：全艇50走を確認。';
     comparison.appendChild(sampleNotice);
     const scenario=document.createElement('p');
     const reliableSamples=rows.every(row=>row.sampleRuns>=30);
     const stableCourses=rows.every(row=>row.boat===row.course);
     const weatherKnown=data.weatherVerified===true&&data.windDirectionVerified===true;
     if(!reliableSamples||!stableCourses||!weatherKnown){
      const reasons=[];
      if(!reliableSamples)reasons.push('直近走数30走未満の艇あり');
      if(!stableCourses)reasons.push('展示進入変更あり');
      if(!weatherKnown)reasons.push('風向・風速・波高の確認不足');
      scenario.textContent='本命・逆転・穴の候補判定：保留（'+reasons.join('、')+'）。5指標順位は参考表示のみです。';
     }else{
      const top=totals.filter(row=>row.total===totals[0].total);
      const outer=totals.filter(row=>row.boat>=4);
      const strongestOuter=outer.length?outer[0]:null;
      scenario.textContent='仮説の検討対象：5指標首位 '+top.map(row=>String(row.boat)+'号艇').join('・')+' ／ 外枠比較首位 '+(strongestOuter?String(strongestOuter.boat)+'号艇':'該当なし')+'。本命・逆転・穴の着順予測ではありません。';
     }
     comparison.appendChild(scenario);
     const candidatesLine=document.createElement('p');
     const candidateGate=officialReady&&makulabo.last50Verified===true&&reliableSamples&&stableCourses&&weatherKnown;
     const candidateScores=totals.map(row=>({boat:row.boat,score:row.total}));
     const candidates=candidateGate?rankTrifectaCandidates(candidateScores):{ready:false};
     candidatesLine.textContent=candidates.ready?
      '試験的な三連単候補（未検証の5指標順位モデル）：本命6点 '+candidates.main.map(x=>x.join('-')).join('、')+' ／ 最高1着評価艇以外の穴6点 '+candidates.upset.map(x=>x.join('-')).join('、')+'。的中確率や期待回収率は算出していません。':
      '三連単の本命6点・穴6点：保留（公式6艇情報、直近50走データ、展示・進入・風の検証が必要）。';
     comparison.appendChild(candidatesLine);
     const audit=document.createElement('p');
     const orderedBoats=totals.map(row=>String(row.boat)+'号艇='+String(row.total)+'点').join('、');
     audit.textContent='過去レース照合用記録：日付 '+date+'／場コード '+venue+'／'+race+'R／5指標 '+orderedBoats+'／候補 '+scenario.textContent+'／確定着順 未照合';
     comparison.appendChild(audit);
     const auditNote=document.createElement('p');
     auditNote.textContent='この記録は画面表示のみで保存されません。下のボタンで確定着順を事後照合できますが、分析データの取得時刻・オッズ・締切前時点の保存がないため、過去予想の的中率として集計できません。';
     comparison.appendChild(auditNote);
     const snapshotButton=document.createElement('button');
     snapshotButton.type='button';
     snapshotButton.textContent='分析時点を端末に記録';
     const snapshotStatus=document.createElement('p');
     snapshotStatus.textContent='未保存（保存時刻は端末時計に依存します）';
     snapshotButton.addEventListener('click',()=>{
      const record={schema:1,recordedAt:new Date().toISOString(),date,venue,race,rankedScores:totals.map(row=>({boat:row.boat,score:row.total})),scenario:scenario.textContent,officialVerified:officialReady,makulaboVerified:makulabo.last50Verified===true,weatherVerified:data.weatherVerified===true};
      try{
       const key='boatScore2:snapshot:'+date+':'+venue+':'+race;
       if(localStorage.getItem(key)){snapshotStatus.textContent='既存の記録があります。上書きを避けるため保存しませんでした。';return}
       localStorage.setItem(key,JSON.stringify(record));
       snapshotStatus.textContent='端末内に記録：'+record.recordedAt+'（UTC）。端末時計の時刻であり、締切前を第三者が証明する記録ではありません。';
      }catch{snapshotStatus.textContent='保存できませんでした。ブラウザーの保存設定・容量を確認してください。'}
     });
     comparison.appendChild(snapshotButton);
     comparison.appendChild(snapshotStatus);
     const listButton=document.createElement('button');
     listButton.type='button';
     listButton.textContent='端末に保存した分析記録を一覧表示';
     const listStatus=document.createElement('p');
     listStatus.textContent='未表示';
     listButton.addEventListener('click',()=>{
      try{
       const records=[];
       for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key||!key.startsWith('boatScore2:snapshot:'))continue;
        try{
         const row=JSON.parse(localStorage.getItem(key));
         if(row&&row.schema===1&&/^20[0-9]{6}$/.test(String(row.date))&&Number(row.venue)>=1&&Number(row.venue)<=24&&Number(row.race)>=1&&Number(row.race)<=12&&Array.isArray(row.rankedScores)&&row.rankedScores.length===6)records.push(row);
        }catch{}
       }
       records.sort((a,b)=>String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')));
       listStatus.textContent=records.length?'保存済み '+records.length+'件（直近30件を表示）：'+records.slice(0,30).map(row=>String(row.date)+'／場'+String(row.venue)+'／'+String(row.race)+'R／保存 '+String(row.recordedAt||'時刻不明')).join(' ｜ '):'保存済みの有効な分析記録はありません。';
      }catch{listStatus.textContent='端末の保存記録を読み取れませんでした。'}
     });
     comparison.appendChild(listButton);
     comparison.appendChild(listStatus);
     const batchButton=document.createElement('button');
     batchButton.type='button';
     batchButton.textContent='保存済み最大30レースを公式結果と参考照合';
     const batchStatus=document.createElement('p');
     batchStatus.textContent='未照合（通信が発生します）';
     batchButton.addEventListener('click',async()=>{
      batchButton.disabled=true;
      let checked=0,matched=0,unmatched=0,held=0,outerChecked=0,outerMatched=0,tiedChecked=0,tiedMatched=0;
      const detailRows=[];
      try{
       const records=[];
       for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key||!key.startsWith('boatScore2:snapshot:'))continue;
        try{
         const row=JSON.parse(localStorage.getItem(key));
         if(row&&row.schema===1&&/^20[0-9]{6}$/.test(String(row.date))&&Number.isInteger(Number(row.venue))&&Number(row.venue)>=1&&Number(row.venue)<=24&&Number.isInteger(Number(row.race))&&Number(row.race)>=1&&Number(row.race)<=12)records.push(row);
        }catch{}
       }
       records.sort((a,b)=>String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')));
       const selected=records.slice(0,30);
       if(!selected.length){batchStatus.textContent='保存済み記録がありません。先に分析時点を端末に記録してください。';return}
       for(const row of selected){
        batchStatus.textContent='参考照合中：'+String(checked+held+1)+'／'+selected.length+'件';
        const scores=row.rankedScores;
        if(!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))){held++;detailRows.push(String(row.date)+' 場'+String(row.venue)+' '+String(row.race)+'R：保留（保存点数が不正）');continue}
        try{
         const response=await fetch('/api/official/result?'+new URLSearchParams({date:row.date,venue:row.venue,race:row.race}),{signal:AbortSignal.timeout(12000)});
         if(!response.ok){held++;detailRows.push(String(row.date)+' 場'+String(row.venue)+' '+String(row.race)+'R：保留（公式取得失敗）');continue}
         const result=await response.json();
         if(result.podiumVerified!==true||!Array.isArray(result.podium)||result.podium.length!==3||new Set(result.podium).size!==3||!result.podium.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){held++;detailRows.push(String(row.date)+' 場'+String(row.venue)+' '+String(row.race)+'R：保留（公式着順未確認）');continue}
         const best=Math.max(...scores.map(x=>x.score));
         const leaders=scores.filter(x=>x.score===best).map(x=>x.boat);
         const hit=leaders.includes(result.podium[0]);
         checked++;
         if(hit)matched++;else unmatched++;
         if(leaders.length>1){tiedChecked++;if(hit)tiedMatched++}
         detailRows.push(String(row.date)+' 場'+String(row.venue)+' '+String(row.race)+'R：'+(hit?'一致':'不一致')+'／首位'+leaders.join(',')+'号艇／確定'+result.podium.join('-'));
         if(leaders.length===1&&leaders[0]>=4){outerChecked++;if(hit)outerMatched++}
        }catch{held++;detailRows.push(String(row.date)+' 場'+String(row.venue)+' '+String(row.race)+'R：保留（通信エラー）')}
       }
       batchStatus.textContent='参考照合：対象'+selected.length+'件／判定'+checked+'件／一致'+matched+'件／不一致'+unmatched+'件／保留'+held+'件。首位艇1着一致率 '+(checked?(matched/checked*100).toFixed(1)+'%':'算出不可')+'（同点首位を含む）。同点首位 '+tiedChecked+'件／一致'+tiedMatched+'件。外枠単独首位 '+outerChecked+'件／一致'+outerMatched+'件'+(outerChecked?'／'+(outerMatched/outerChecked*100).toFixed(1)+'%':'')+'。端末時計・保存時刻は第三者未検証のため、正式な事前予想的中率ではありません。 レース別結果：'+(detailRows.length?detailRows.join(' ｜ '):'なし');
      }catch{batchStatus.textContent='端末の保存記録を読み取れませんでした。'}
      finally{batchButton.disabled=false}
     });
     comparison.appendChild(batchButton);
     comparison.appendChild(batchStatus);
     const resultButton=document.createElement('button');
     resultButton.type='button';
     resultButton.textContent='このレースの公式確定着順と照合';
     const resultStatus=document.createElement('p');
     resultStatus.textContent='未照合（ボタンを押すまで確定着順は取得しません）';
     resultButton.addEventListener('click',async()=>{
      resultButton.disabled=true;
      resultStatus.textContent='公式確定着順を取得中…';
      try{
       const response=await fetch('/api/official/result?'+new URLSearchParams({date,venue,race}),{signal:AbortSignal.timeout(12000)});
       const result=await response.json();
       if(!response.ok||result.podiumVerified!==true||!Array.isArray(result.podium)||result.podium.length!==3||new Set(result.podium).size!==3||!result.podium.every(x=>Number.isInteger(x)&&x>=1&&x<=6)){
        resultStatus.textContent='確定着順を照合できません：'+String(result.reason||result.error||'取得失敗')+'。未確認結果を採用しません。';
        return;
       }
       const winner=result.podium[0];
       let saved=null;
       try{
        const raw=localStorage.getItem('boatScore2:snapshot:'+date+':'+venue+':'+race);
        if(raw)saved=JSON.parse(raw);
       }catch{}
       const validSnapshot=saved&&saved.schema===1&&saved.date===date&&String(saved.venue)===String(venue)&&String(saved.race)===String(race)&&Array.isArray(saved.rankedScores)&&saved.rankedScores.length===6&&new Set(saved.rankedScores.map(row=>row.boat)).size===6&&saved.rankedScores.every(row=>Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&Number.isFinite(row.score));
       if(!validSnapshot){
        resultStatus.textContent='公式確定着順：'+result.podium.join('-')+' ／ 保存済み分析がないため一致判定は保留。現在の再計算値を過去の予想として扱いません。';
        return;
       }
       const topScore=Math.max(...saved.rankedScores.map(row=>row.score));
       const topBoats=saved.rankedScores.filter(row=>row.score===topScore).map(row=>row.boat);
       const matched=topBoats.includes(winner);
       resultStatus.textContent='公式確定着順：'+result.podium.join('-')+' ／ 保存時点の5指標首位艇の1着一致：'+(matched?'一致':'不一致')+'（首位同点 '+topBoats.length+'艇、端末保存 '+String(saved.recordedAt||'時刻不明')+'）。端末時計と保存内容は第三者検証されておらず、事前予想の的中率としては未検証です。';
      }catch{resultStatus.textContent='通信エラー：確定着順は未照合です。'}
      finally{resultButton.disabled=false}
     });
     comparison.appendChild(resultButton);
     comparison.appendChild(resultStatus);
     const heading=document.createElement('h3');heading.textContent='実験的な5指標比較（予想ではありません）';comparison.appendChild(heading);
     const note=document.createElement('p');note.textContent='暫定比較順位は同点なら同順位です（表示順のみ艇番順）。着順予測・買い目ではありません。全国勝率・モーター2連率・展示タイム・展示ST・直近3連対率を各6〜1点の順位点で合計（最大30点）。同値は同点順位の平均点を付与。展示進入と直近走数は参考表示のみで加点しません。枠有利、進入変動、風、波、オッズ、相手関係は未反映。的中率や回収率の検証前につき買い目には使わないでください。';comparison.appendChild(note);
     const scoreScroll=document.createElement('div');scoreScroll.style.cssText='max-width:100%;overflow-x:auto';
     const table=document.createElement('table');table.style.cssText='border-collapse:collapse;font-size:13px;white-space:nowrap';
     const header=document.createElement('tr');['艇','展示進入','直近走数','全国勝率点','モーター点','展示点','展示ST点','直近3連対点','合計（30点満点）'].forEach(label=>{const th=document.createElement('th');th.textContent=label;th.style.cssText='border:1px solid #cbd5e1;padding:5px';header.appendChild(th)});table.appendChild(header);
     rows.slice().sort((a,b)=>a.boat-b.boat).forEach(row=>{
      const tr=document.createElement('tr');[row.boat,row.course,row.sampleRuns,...factors.map(map=>map.get(row.boat)),factors.reduce((sum,map)=>sum+map.get(row.boat),0)].forEach(value=>{const td=document.createElement('td');td.textContent=String(value);td.style.cssText='border:1px solid #cbd5e1;padding:5px;text-align:center';tr.appendChild(td)});table.appendChild(tr);
     });scoreScroll.appendChild(table);comparison.appendChild(scoreScroll);
    }
   }
   makulabo.last50ByBoat.slice().sort((a,b)=>a.boat-b.boat).forEach(row=>{const tr=document.createElement('tr');[row.boat,row.name,...row.counts,row.runs,row.average,(row.counts[0]/row.runs*100).toFixed(1)+'%',((row.counts[0]+row.counts[1]+row.counts[2])/row.runs*100).toFixed(1)+'%'].forEach(value=>{const td=document.createElement('td');td.textContent=String(value);td.style.cssText='border:1px solid #cbd5e1;padding:4px;text-align:center';tr.appendChild(td)});table.appendChild(tr)});scroll.appendChild(table);comparison.appendChild(scroll);
  }
 }catch{if(checkVersion===raceDataCheckVersion&&date===document.getElementById('date').value.trim()&&venue===document.getElementById('venue').value.trim()&&race===document.getElementById('race').value.trim())status.textContent='通信エラー：データの充足状況は未確認です'}finally{button.disabled=false}
});
document.getElementById('fillRacers').addEventListener('click',async()=>{
 const status=document.getElementById('fillStatus');
 status.textContent='公式出走表を確認中…';
 const date=document.getElementById('date').value.trim(),venue=document.getElementById('venue').value.trim(),race=document.getElementById('race').value.trim();
 const fillVersion=++racerFillVersion;
 if(!/^20[0-9]{6}$/.test(date)||!/^([1-9]|1[0-9]|2[0-4])$/.test(venue)||!/^([1-9]|1[0-2])$/.test(race)){status.textContent='日付・競艇場・レース番号を確認してください';return}
 try{
  const params=new URLSearchParams({date,venue,race});
  const response=await fetch('/api/official/racers?'+params,{signal:AbortSignal.timeout(12000)});
  const payload=await response.json();
  if(fillVersion!==racerFillVersion||date!==document.getElementById('date').value.trim()||venue!==document.getElementById('venue').value.trim()||race!==document.getElementById('race').value.trim())return;
  const racers=payload.racersByBoat;
  if(!response.ok||payload.racersByBoatVerified!==true||!Array.isArray(racers)||racers.length!==6||
    racers.some((r,i)=>r.boat!==i+1||!/^[0-9]{4}$/.test(r.racerId))){
    status.textContent='公式選手番号を確認できませんでした。手入力で確認してください';return
  }
  racers.forEach((r,i)=>{const input=rows.querySelector('input[data-boat="'+(i+1)+'"][data-index="0"]');input.value=r.racerId;input.dataset.officialAutofilled='true'});
  status.textContent='公式の6艇分の登録番号を入力しました。画像と照合してください';
 }catch{if(fillVersion===racerFillVersion)status.textContent='通信に失敗しました。後で再試行してください'}
});
document.getElementById('set50').addEventListener('click',()=>{
 for(let boat=1;boat<=6;boat++){rows.querySelector('input[data-boat="'+boat+'"][data-index="1"]').value='50'}
 document.getElementById('countStatus').textContent='走数を50に設定しました。画像の対象期間が50走であることを確認してください';
});
rows.addEventListener('input',event=>{
 const input=event.target;if(!input.matches('input[data-boat]'))return;
 const boat=input.getAttribute('data-boat'),fields=[...rows.querySelectorAll('input[data-boat="'+boat+'"]')];
 const status=document.getElementById('countStatus');
 if(fields.slice(1).some(x=>x.value.trim()==='')){status.textContent=boat+'号艇：着順回数を入力中';return}
 const count=fields.slice(2).reduce((sum,x)=>sum+Number(x.value),0);
 const total=Number(fields[1].value);
 status.textContent=boat+'号艇：着順合計 '+count+' / '+total+'走'+(count===total?'（一致）':'（不一致）');
});
let zoom=1;
const zoomPreview=document.getElementById('zoomPreview');
const viewport=document.getElementById('imageViewport');
function applyZoom(){zoomPreview.style.width=(zoom*100)+'%'}
document.getElementById('zoomIn').addEventListener('click',()=>{zoom=Math.min(4,Math.round((zoom+0.25)*100)/100);applyZoom()});
document.getElementById('zoomOut').addEventListener('click',()=>{zoom=Math.max(1,Math.round((zoom-0.25)*100)/100);applyZoom()});
document.getElementById('zoomReset').addEventListener('click',()=>{zoom=1;applyZoom();viewport.scrollTo(0,0)});
let objectUrl;
document.getElementById('photo').addEventListener('change',e=>{if(objectUrl)URL.revokeObjectURL(objectUrl);const file=e.target.files?.[0];if(file&&file.type.startsWith('image/')){objectUrl=URL.createObjectURL(file);zoomPreview.src=objectUrl;zoomPreview.hidden=false;zoom=1;applyZoom()}else{zoomPreview.hidden=true;zoomPreview.removeAttribute('src')}});
let screenshotReviewVersion=0;
for(const id of ['date','venue','race'])document.getElementById(id).addEventListener('input',()=>{screenshotReviewVersion++;});
rows.addEventListener('input',()=>{screenshotReviewVersion++;document.getElementById('result').textContent='入力値が変更されました。再照合してください。';});
document.getElementById('photo').addEventListener('change',()=>{screenshotReviewVersion++;document.getElementById('result').textContent='画像が変更されました。入力値を確認して再照合してください。';});
document.getElementById('check').addEventListener('click',async()=>{
 const currentReview=++screenshotReviewVersion;
 const out=document.getElementById('result');out.textContent='照合中…';
 try{
 const date=document.getElementById('date').value.trim(),venue=Number(document.getElementById('venue').value),race=Number(document.getElementById('race').value);
 const data=Array.from({length:6},(_,i)=>{const fields=[...rows.querySelectorAll('input[data-boat="'+(i+1)+'"]')];return {boat:i+1,racerId:fields[0].value.trim(),sampleSize:Number(fields[1].value),finishCounts:fields.slice(2).map(x=>Number(x.value))}});
 if(!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)throw Error('日付・競艇場・レース番号を確認してください');
 if(data.some(r=>!/^[0-9]{4}$/.test(r.racerId))||[...rows.querySelectorAll('input')].some(x=>!x.value.trim()))throw Error('入力漏れがあります');
 if(new Set(data.map(r=>r.racerId)).size!==6)throw Error('選手登録番号が重複しています。6艇を確認してください');
 if(data.some(r=>r.sampleSize<1||r.sampleSize>50||r.finishCounts.some(n=>!Number.isInteger(n)||n<0||n>50)||r.finishCounts.reduce((a,b)=>a+b,0)!==r.sampleSize))throw Error('着順回数の合計と走数が一致しません。各艇の入力を確認してください');
 const response=await fetch('/api/makulabo/screenshot-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,venue,race,rows:data})});
 const result=await response.json();
 if(currentReview!==screenshotReviewVersion||date!==document.getElementById('date').value.trim()||venue!==Number(document.getElementById('venue').value)||race!==Number(document.getElementById('race').value))return;
 if(result.identityVerified===true&&Array.isArray(result.rows)&&result.rows.length===6){
  if(window.parent!==window)window.parent.postMessage({type:'boat-score-manual-review',key:date+':'+venue+':'+race,rows:result.rows},location.origin);
  const complete50=result.rows.filter(row=>row.sampleSize===50).length;
  const firstOrder=result.rows.slice().sort((a,b)=>(b.finishCounts[0]/b.sampleSize)-(a.finishCounts[0]/a.sampleSize)).map(row=>row.boat+'号艇').join(' → ');
  const rates=result.rows.map(row=>row.finishCounts[0]/row.sampleSize*100);
  const spread=(Math.max(...rates)-Math.min(...rates)).toFixed(1);
  out.textContent='対象：'+date+' / '+venue+'場 / '+race+'R\n'+
    '公式選手番号：6艇一致。画像を見て手入力した未検証の集計です。予想点には反映しません。\n'+
    '50走分入力：'+complete50+'/6艇（50走未満はその走数を分母に計算）\n'+
    '参考・1着率順：'+firstOrder+'（サンプル数が異なる場合は単純比較に注意）\n'+
    '参考・1着率の最大差：'+spread+'ポイント（的中確率や予想優位性を示す値ではありません）\n'+
    '艇  走数  1着  2着  3着  4着  5着  6着  1着率  3連対率\n'+
    result.rows.map(row=>{
      const first=(row.finishCounts[0]/row.sampleSize*100).toFixed(1)+'%';
      const top3=(row.finishCounts.slice(0,3).reduce((a,b)=>a+b,0)/row.sampleSize*100).toFixed(1)+'%';
      return [row.boat+'号艇',row.sampleSize,...row.finishCounts,first,top3].join('  ');
    }).join('\n');
 }else out.textContent=result.error||'公式選手番号との一致を確認できませんでした。データは採用されません。';
 }catch(error){if(currentReview===screenshotReviewVersion)out.textContent=String(error.message||error)}
});
</script></body></html>`;
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'none'; img-src blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"}});
}
if (u.pathname === '/api/csv/race-card') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
  if(!/^20\d{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid race selection'},400);
  const source='https://boatracecsv.github.io/data/programs/race_cards/'+date.slice(0,4)+'/'+date.slice(4,6)+'/'+date.slice(6,8)+'.csv';
  try{
    const response=await fetch(source,{signal:AbortSignal.timeout(12000)});
    if(!response.ok)return reply(request,{verified:false,sourceType:'unofficial_csv',reason:'csv_http_'+response.status},502);
    const raw=(await response.text()).replace(/^\uFEFF/,'');if(raw.length>2500000)return reply(request,{verified:false,reason:'csv_too_large'},502);
    const lines=[];let row=[],cell='',quoted=false;
    for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(quoted&&raw[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(c===','&&!quoted){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&raw[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v!==''))lines.push(row);row=[];cell=''}else cell+=c}
    if(cell||row.length){row.push(cell);lines.push(row)}
    const headers=(lines.shift()||[]).map(x=>x.trim());
    const pick=(obj,keys)=>{for(const k of keys)if(obj[k]!==undefined&&String(obj[k]).trim()!=='')return String(obj[k]).trim();return ''};
    const digits=x=>String(x).replace(/[^0-9]/g,'');
    const record=lines.slice(0,3000).map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]||'']))).find(obj=>{
      const day=digits(pick(obj,['レース日','開催日','日付','年月日','date','race_date']));
      const place=digits(pick(obj,['レース場コード','レース場','場コード','場','venue']));
      const round=digits(pick(obj,['レース回','レース番号','race','rno']));
      return (day===date||(day.length===6&&'20'+day===date))&&Number(place)===venue&&Number(round)===race;
    });
    if(!record)return reply(request,{verified:false,sourceType:'unofficial_csv',source,reason:'race_not_matched',dataReadyForPrediction:false});
    const boats=Array.from({length:6},(_,i)=>{const n=i+1;const field=names=>pick(record,names.flatMap(k=>['艇'+n+'_'+k,n+'号艇_'+k,'艇'+n+k]));return {boat:n,racerId:field(['登録番号','選手登録番号','登番']),name:field(['選手名','氏名']),nationalWinRate:field(['全国勝率']),localWinRate:field(['当地勝率']),motorPlaceRate:field(['モーター2連対率','モーター２連対率'])}});

    const csvIdsComplete=boats.every(b=>/^\d{4}$/.test(b.racerId))&&new Set(boats.map(b=>b.racerId)).size===6;
    const official=csvIdsComplete?await fetchOfficialRacers(date,venue,race,{verificationOnly:true}):{verified:false,racers:[]};
    const officialVerified=csvIdsComplete&&official.verified===true&&boats.every((b,i)=>Number(b.boat)===Number(official.racers[i]?.boat)&&b.racerId===official.racers[i]?.racerId);
    const verificationStatus=!csvIdsComplete?'csv_racer_ids_missing':!official.verified?'official_unavailable':officialVerified?'racer_ids_matched':'racer_ids_mismatch';
    const officialFailureReason=!official.verified&&csvIdsComplete?String(official.reason||'official_parse_unverified').slice(0,80):null;
    const populatedFields=boats.reduce((sum,b)=>sum+['name','nationalWinRate','localWinRate','motorPlaceRate'].filter(k=>String(b[k]||'').trim()!=='').length,0);
    return reply(request,{verified:true,sourceType:'unofficial_csv',officialVerified,verificationStatus,officialFailureReason,dataReadyForPrediction:false,date,venue,race,source,boats,populatedFields,totalFields:24,missingFields:24-populatedFields});
  }catch(error){return reply(request,{verified:false,sourceType:'unofficial_csv',reason:'csv_fetch_error',detail:String(error?.message||error).slice(0,120)},502)}
}
if (u.pathname === '/api/makulabo/screenshot-review') {
  if(request.method!=='POST')return reply(request,{error:'Method not allowed'},405);
  const type=request.headers.get('content-type')||'';
  if(!type.toLowerCase().startsWith('application/json'))return reply(request,{error:'JSON required'},415);
  let input;
  try{
    const raw=await request.text();
    if(raw.length>16000)return reply(request,{error:'Payload too large'},413);
    input=JSON.parse(raw);
  }catch{return reply(request,{error:'Invalid JSON'},400)}
  const date=input?.date,venue=input?.venue,race=input?.race,rows=input?.rows;
  if(typeof date!=='string'||!/^20\d{6}$/.test(date)||
    !Number.isInteger(venue)||venue<1||venue>24||
    !Number.isInteger(race)||race<1||race>12||
    !Array.isArray(rows)||rows.length!==6)
    return reply(request,{error:'Expected date, venue, race and exactly six reviewed rows'},400);
  const valid=rows.every(row=>row&&Number.isInteger(row.boat)&&row.boat>=1&&row.boat<=6&&
    typeof row.racerId==='string'&&/^\d{4}$/.test(row.racerId)&&
    Number.isInteger(row.sampleSize)&&row.sampleSize>=1&&row.sampleSize<=50&&
    Array.isArray(row.finishCounts)&&row.finishCounts.length===6&&
    row.finishCounts.every(n=>Number.isInteger(n)&&n>=0&&n<=50)&&
    row.finishCounts.reduce((a,b)=>a+b,0)===row.sampleSize);
  if(!valid||new Set(rows.map(r=>r.boat)).size!==6||
    new Set(rows.map(r=>r.racerId)).size!==6)
    return reply(request,{error:'Invalid boat/racer IDs or finish counts'},400);
  const normalized=rows.map(row=>({
    boat:row.boat,racerId:row.racerId,sampleSize:row.sampleSize,
    finishCounts:[...row.finishCounts]
  })).sort((a,b)=>a.boat-b.boat);
  const official=await fetchOfficialRacers(date,venue,race);
  const identityVerified=official.verified===true&&normalized.every((row,i)=>
    row.boat===official.racers[i].boat&&row.racerId===official.racers[i].racerId);
  return reply(request,{
    status:identityVerified?'official_identity_matched':'awaiting_official_identity_match',
    source:'manually_reviewed_screenshot',date,venue,race,
    rows:identityVerified?normalized:[],
    identityVerified,makulaboLast50Verified:false,dataReadyForPrediction:false,
    note:identityVerified
      ?'Official racer IDs matched; screenshot values remain manually transcribed and unverified'
      :'Official racer IDs unavailable or mismatched; screenshot values withheld'
  });
}
if (u.pathname === '/api/official/racers-only') {
 const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
 if(!/^20\d{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid parameters'},400);
 let result=null,source='official_live';
 if(env?.MORNING_KV&&date===jstDateFromUtc(new Date())&&u.searchParams.get('refresh')!=='1'){
  try{const state=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');const row=state?.records?.find(x=>x.date===date&&x.venue===venue&&x.race===race&&x.ready===true);const c=row?.raceCard,deadline=Date.parse(row?.deadlineAt||''),capture=Date.parse(row?.capturedAt||'');
   if(Number.isFinite(deadline)&&Number.isFinite(capture)&&capture<deadline&&Date.now()<deadline-15*60000&&c?.racers?.length===6&&c?.statsByBoat?.length===6&&new Set(c.racers.map(x=>x.boat)).size===6&&c.racers.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&x.racerId)&&c.statsByBoat.every(x=>c.racers.some(y=>y.boat===x.boat&&String(y.racerId)===String(x.racerId)))&&new Set(c.statsByBoat.map(x=>x.boat)).size===6){result={verified:true,statsVerified:true,racers:c.racers,statsByBoat:c.statsByBoat,deadlineAt:row.deadlineAt};source='morning_saved';}
  }catch{}
 }
 if(!result)result=await fetchOfficialRacers(date,venue,race,{interactive:true,forceRefresh:true});
 return reply(request,{date,venue,race,source,deadlineAt:result.deadlineAt||null,racersVerified:result.verified===true,statsVerified:result.statsVerified===true,racersByBoat:result.verified?result.racers:[],statsByBoat:result.statsVerified?result.statsByBoat:[],diagnostics:{reason:result.reason||null,htmlLength:result.htmlLength||null,averageSTParseDiagnostics:result.averageSTParseDiagnostics||[]}});
}
if (u.pathname === '/api/official/race-data') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=u.searchParams.get('venue')||'',race=u.searchParams.get('race')||'';
  if(!/^20\d{6}$/.test(date)||!/^\d{1,2}$/.test(venue)||!/^\d{1,2}$/.test(race)||
    Number(venue)<1||Number(venue)>24||Number(race)<1||Number(race)>12)
    return reply(request,{error:'Invalid parameters'},400);
  const beforeUrl=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');
  beforeUrl.searchParams.set('rno',String(Number(race)));
  beforeUrl.searchParams.set('jcd',String(venue).padStart(2,'0'));
  beforeUrl.searchParams.set('hd',date);
  let beforeFailureReason=null;
  const requestStarted=Date.now();
  let racerElapsedMs=null,beforeElapsedMs=null,beforeAttempts=0;
  const beforeAttemptDetails=[];
  const racerStarted=Date.now();
  const [official,before]=await Promise.all([
    fetchOfficialRacers(date,venue,race).catch(e=>({verified:false,statsVerified:false,racers:[],statsByBoat:[],reason:'official_fetch_error:'+String(e?.message||e).slice(0,100)})).finally(()=>{racerElapsedMs=Date.now()-racerStarted;}),
    (async()=>{
      const started=Date.now();
      try{
      for(let attempt=1;attempt<=2;attempt++){
        beforeAttempts=attempt;
        const attemptStarted=Date.now();
        let outcome='unknown';
        try{
          const res=await fetch(beforeUrl.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(attempt===1?10000:15000)});
          if(!res.ok){outcome='http_'+res.status;beforeFailureReason='official_beforeinfo_http_'+res.status;return null;}
          const contentType=res.headers.get('content-type')||'';
          if(contentType&&!/text\/html|application\/xhtml\+xml/i.test(contentType)){outcome='invalid_content_type';beforeFailureReason='official_beforeinfo_content_type';return null;}
          const html=await res.text();
          if(html.length>1000000){outcome='too_large';beforeFailureReason='official_beforeinfo_too_large';return null;}
          beforeFailureReason=null;
          outcome='html_received';
          return html;
        }catch(e){
          const timeout=e?.name==='TimeoutError'||e?.name==='AbortError';
          beforeFailureReason=(timeout?'official_beforeinfo_timeout':'official_beforeinfo_fetch_failed')+'_attempt_'+attempt;
          outcome=timeout?'timeout':'transport_error';
          if(!timeout||attempt===2)return null;
        }finally{beforeAttemptDetails.push({attempt,elapsedMs:Date.now()-attemptStarted,outcome});}
      }
      return null;
      }finally{beforeElapsedMs=Date.now()-started;}
    })()
  ]);
  const exhibition=before?extractOfficialExhibition(before):{verified:false,rows:[]};
  const start=before?await enrichGamagoriStart(date,venue,race,extractOfficialStartExhibition(before)):{verified:false,rows:[]};
  const weather=before?extractOfficialWeather(before):{verified:false,reason:'beforeinfo_unavailable'};
  const normalize=name=>String(name||'').replace(/\s/g,'');
  const exhibitionMatches=official.verified&&exhibition.verified&&
    exhibition.rows.every((row,i)=>row.boat===official.racers[i].boat&&normalize(row.name)===normalize(official.racers[i].name));
  const startMatches=official.verified&&start.verified&&start.rows.every(row=>official.racers.some(r=>r.boat===row.boat)) && new Set(start.rows.map(row=>row.course)).size===6;
  const partialExhibitionRows=official.verified&&(exhibition.verified||exhibition.partialVerified)?exhibition.rows.filter(x=>official.racers.some(y=>y.boat===x.boat&&normalize(x.name)===normalize(y.name))):[];
  if(exhibitionMatches||partialExhibitionRows.length||startMatches){
    const verifiedExhibition=exhibitionMatches?exhibition:{verified:false,partialVerified:partialExhibitionRows.some(x=>Number.isFinite(x.exhibitionTime)),rows:partialExhibitionRows};
    const verifiedStart=startMatches?start:{verified:false,rows:[]};
    saveVerifiedBeforeinfo(date,venue,race,verifiedExhibition,verifiedStart,weather);
    await writeSharedVerifiedBeforeinfo(env,date,venue,race,verifiedExhibition,verifiedStart,weather);
  }
  const complete=official.verified&&official.statsVerified&&exhibitionMatches&&startMatches&&weather.verified;
  const missingInputs=[];
  if(!official.verified)missingInputs.push('racers');
  if(official.statsVerified!==true)missingInputs.push('stats');
  if(!exhibitionMatches)missingInputs.push('exhibition');
  if(!startMatches)missingInputs.push('start');
  if(weather.verified!==true)missingInputs.push('weather');
  if(weather.windDirectionVerified!==true)missingInputs.push('windDirection');
  return reply(request,{
    status:complete?'official_sources_verified':'partial',missingInputs,capturedAt:new Date().toISOString(),source:'official_race_data',
    diagnostics:{timing:{racerElapsedMs,beforeElapsedMs,beforeAttempts,beforeAttemptDetails,totalElapsedMs:Date.now()-requestStarted},officialRacersReason:official.verified?null:(official.reason||'official_racer_rows_not_verified'),officialRacerCandidateCount:official.officialBoatRowCandidates??null,officialResponseLength:official.htmlLength??null,officialStatsReason:official.statsVerified?null:'official_stats_not_verified',averageSTParseDiagnostics:official.averageSTParseDiagnostics||[],beforeinfoReason:beforeFailureReason||(before?(exhibition.verified&&start.verified&&weather.verified?'beforeinfo_verified':'beforeinfo_parsing_not_verified'):'beforeinfo_unavailable'),beforeinfoResponseLength:before?.length??null,exhibitionCandidateCount:exhibition.candidateCount??0,startCandidateCount:start.candidateCount??0,exhibitionParserVerified:exhibition.verified===true,startParserVerified:start.verified===true,weatherParserReason:weather.reason??null,windIconEvidence:weather.windIconEvidence||[],windDirectionMarkup:weather.windDirectionMarkup||null,windIconCode:weather.windIconCode??null,windArrowDegrees:weather.windArrowDegrees??null,windArrowVerified:false,selectedDate:date,selectedVenue:Number(venue),selectedRace:Number(race)},
    racersVerified:official.verified,statsVerified:official.statsVerified===true,
    exhibitionVerified:exhibitionMatches,startVerified:startMatches,weatherVerified:weather.verified===true,
    racersByBoat:official.verified?official.racers:[],
    statsByBoat:official.statsVerified?official.statsByBoat:[],
    exhibitionByBoat:exhibitionMatches?exhibition.rows:[],
    startByCourse:startMatches?start.rows:[],weather,
    makulaboLast50Verified:false,windDirectionVerified:weather.windDirectionVerified===true,
    dataReadyForPrediction:false
  });
}
if (u.pathname === '/api/research/replay-response') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
  if(!/^20\d{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid parameters'},400);
  const source='https://livebb.jlc.ne.jp/bb_top/sp_bb/streamer/streamer.php?tenji=1&jo='+String(venue).padStart(2,'0')+'&race='+String(race).padStart(2,'0')+'&date='+date;
  try{
    const res=await fetch(source,{redirect:'manual',signal:AbortSignal.timeout(15000)});
    const type=res.headers.get('content-type')||'';
    let responseKind='unknown';
    if(res.status>=300&&res.status<400)responseKind='redirect';
    else if(/video|mpegurl/i.test(type))responseKind='media';
    else if(/text|json/i.test(type)){
      const reader=res.body?.getReader();
      if(reader){
        const decoder=new TextDecoder();let body='',bytes=0,complete=false;
        try{while(bytes<65536){const chunk=await reader.read();if(chunk.done){complete=true;break;}const part=chunk.value.subarray(0,65536-bytes);bytes+=part.length;body+=decoder.decode(part,{stream:true});}body+=decoder.decode();}finally{await reader.cancel();}
        body=body.trim();
        responseKind=/^https?:\/\//i.test(body)?'url':!body?'empty':/\.m3u8/i.test(body)?'hls_reference':/\.mp4/i.test(body)?'mp4_reference':'other_text';
        const title=(body.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]||'').slice(0,160);
        const visible=body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+/gi,'[URL]').replace(/\s+/g,' ').trim();
        const frames=[...body.matchAll(/<iframe\b[^>]*>/gi)].slice(0,8).map(m=>{const raw=m[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);if(!raw)return {hasSrc:false};try{const dest=new URL((raw[1]||raw[2]||raw[3]).replace(/&amp;/g,'&'),source);return {hasSrc:true,protocol:dest.protocol,host:dest.hostname,path:dest.pathname,queryKeys:[...dest.searchParams.keys()]};}catch{return {hasSrc:true,invalid:true};}});
        let player=null;
        if(u.searchParams.get('player')==='1'){
          const match=[...body.matchAll(/<iframe\b[^>]*>/gi)].map(m=>m[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)).filter(Boolean);
          for(const raw of match){
            let dest;try{dest=new URL((raw[1]||raw[2]||raw[3]).replace(/&amp;/g,'&'),source);}catch{continue;}
            if(dest.origin!=='https://front.player.boatrace-cdn.jp'||dest.pathname!=='/player/vod'||dest.username||dest.password)continue;
            const p=await fetch(dest.href,{redirect:'manual',signal:AbortSignal.timeout(10000)});
            const ct=p.headers.get('content-type')||'';
            player={http:p.status,contentType:ct,inspected:false};
            if(p.ok&&/text\/html/i.test(ct)&&p.body){
              const rd=p.body.getReader();let html='',n=0;const dec=new TextDecoder();
              try{while(n<65536){const c=await rd.read();if(c.done)break;const v=c.value.subarray(0,65536-n);n+=v.length;html+=dec.decode(v,{stream:true});}html+=dec.decode();}finally{await rd.cancel();}
              player={...player,inspected:true,bytes:n,videoTag:/<video\b/i.test(html),scriptCount:[...html.matchAll(/<script\b/gi)].length,scriptSources:[...html.matchAll(/<script\b[^>]*>/gi)].slice(0,20).map(m=>{const raw=m[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);if(!raw)return {inline:true};try{const x=new URL(raw[1]||raw[2]||raw[3],dest.href);return {host:x.hostname,path:x.pathname,sameOrigin:x.origin===dest.origin};}catch{return {invalid:true};}}),hlsMention:/\.m3u8/i.test(html),mp4Mention:/\.mp4/i.test(html),title:(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]||'').slice(0,100)};
              if(u.searchParams.get('scripts')==='1'){
                player.scriptDiagnostics=[];
                for(const path of ['/js/vod.js','/js/player.js','/js/config/config.js']){
                  if(!player.scriptSources.some(x=>x.sameOrigin&&x.path===path))continue;
                  try{
                    const js=await fetch(dest.origin+path,{redirect:'manual',signal:AbortSignal.timeout(5000)});
                    const info={path,http:js.status,contentType:js.headers.get('content-type')||''};
                    if(js.ok&&js.body&&/javascript|ecmascript|text\/plain/i.test(info.contentType)){
                      const rd=js.body.getReader();let content='',bytes=0;const dec=new TextDecoder();
                      try{while(bytes<131072){const c=await rd.read();if(c.done)break;const v=c.value.subarray(0,131072-bytes);bytes+=v.length;content+=dec.decode(v,{stream:true});}content+=dec.decode();}finally{await rd.cancel();}
                      Object.assign(info,{bytes,hlsMention:/\.m3u8|\bhls\b/i.test(content),mp4Mention:/\.mp4/i.test(content),dashMention:/\.mpd|mpeg-dash/i.test(content),drmMention:/widevine|fairplay|playready|\bdrm\b/i.test(content),playerLibrary:/streaks/i.test(content),usesFetch:/\bfetch\s*\(/i.test(content),usesAjax:/\bajax\s*\(|XMLHttpRequest/i.test(content),usesPlayerSetup:/\b(?:setup|initialize|init|load)\s*\(/i.test(content),usesMediaSource:/\bMediaSource\b/i.test(content)});
                      if(path==='/js/vod.js'){
                        info.fetchCalls=[...content.matchAll(/\bfetch\s*\(\s*([^,\n)]{1,240})/g)].slice(0,12).map(m=>{
                          const arg=m[1].trim(), literal=arg.match(/^(['"])([^'"]+)\1$/);
                          if(!literal)return {kind:'dynamic'};
                          try{const x=new URL(literal[2],dest.origin);return {kind:'literal',host:x.hostname,path:x.pathname,queryKeys:[...x.searchParams.keys()]};}catch{return {kind:'unresolved'};}
                        });
                        info.dynamicRequestAnalysis=[...content.matchAll(/\bfetch\s*\(\s*([A-Za-z_$][\w$]*)\s*[,)]/g)].slice(0,12).map(m=>{
                          const name=m[1];
                          const definitions=[...content.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]{1,500})/g)].filter(d=>d[1]===name).slice(0,8).map(d=>({template:d[2].includes(String.fromCharCode(96)),concatenation:d[2].includes('+'),urlConstructor:/\b(?:URL|URLSearchParams)\s*\(/.test(d[2]),functionCall:/\w+\s*\(/.test(d[2])}));
                          const assignments=[...content.matchAll(/(?:^|[;,({}\s])([A-Za-z_$][\w$]*)\s*=(?!=|>)\s*([^;,\n]{1,500})/g)].filter(d=>d[1]===name).slice(0,8).map(d=>({template:d[2].includes(String.fromCharCode(96)),concatenation:d[2].includes('+'),urlConstructor:/\b(?:URL|URLSearchParams)\s*\(/.test(d[2]),functionCall:/\w+\s*\(/.test(d[2])}));
                          const templates=[...content.matchAll(/(?:^|[;,({}\s])([A-Za-z_$][\w$]*)\s*=\s*\x60([^\x60]{0,2000})\x60/g)].filter(d=>d[1]===name).slice(0,8).map(d=>({interpolationCount:[...d[2].matchAll(/\$\{[^}]*\}/g)].length,absoluteHttps:/^https:\/\//i.test(d[2]),relativePath:/^\//.test(d[2]),hasQuery:d[2].includes('?'),pathVariableCount:[...d[2].split('?')[0].matchAll(/\$\{[^}]*\}/g)].length,pathExpressionKinds:[...d[2].split('?')[0].matchAll(/\$\{([^}]*)\}/g)].map(x=>/^[\w$]+$/.test(x[1].trim())?'identifier':/^[\w$]+(?:\.[\w$]+)+$/.test(x[1].trim())?'property':/\(/.test(x[1])?'call':'other'),queryExpressionKinds:[...d[2].split('?').slice(1).join('?').matchAll(/\$\{([^}]*)\}/g)].map(x=>/^[\w$]+$/.test(x[1].trim())?'identifier':/\(/.test(x[1])?'call':'other'),queryVariableCount:[...(d[2].split('?').slice(1).join('?')).matchAll(/\$\{[^}]*\}/g)].length,fixedPath:/^\/[A-Za-z0-9_./-]+\?/.test(d[2])?d[2].split('?')[0]:null,queryKeys:[...d[2].matchAll(/[?&]([A-Za-z][A-Za-z0-9_-]{0,63})=/g)].map(x=>x[1]).slice(0,16)}));
                          const publicFields=['stadium','raceDate','raceNumber','raceType','service'];
                          const fieldReferences=publicFields.filter(k=>new RegExp('\\b'+k+'\\b').test(content));
                          const templateVars=[...new Set([...content.matchAll(/(?:^|[;,({}\s])([A-Za-z_$][\w$]*)\s*=\s*\x60([^\x60]{0,2000})\x60/g)].filter(d=>d[1]===name).flatMap(d=>[...d[2].matchAll(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g)].map(x=>x[1])))];
                          const variableMetadata=templateVars.map(v=>{
                            const candidates=[...content.matchAll(/(?:^|[;,({}\s])([A-Za-z_$][\w$]*)\s*=(?!=|>)\s*([^;,\n]{1,500})/g)].filter(d=>d[1]===v);
                            const fields=publicFields.filter(k=>candidates.some(d=>new RegExp('\\b'+k+'\\b').test(d[2])));
                            const indirectFields=publicFields.filter(k=>candidates.some(d=>[...d[2].matchAll(/\b[A-Za-z_$][\w$]*\b/g)].some(t=>[...content.matchAll(/(?:^|[;,({}\s])([A-Za-z_$][\w$]*)\s*=(?!=|>)\s*([^;,\n]{1,500})/g)].some(a=>a[1]===t[0]&&new RegExp('\\b'+k+'\\b').test(a[2])))));
                            return {identifier:v,assignmentCount:candidates.length,publicFieldCandidates:fields,indirectPublicFieldCandidates:indirectFields,assignmentKinds:candidates.map(d=>/\b(?:URLSearchParams|URL)\b/.test(d[2])?'url_object':/\(/.test(d[2])?'call':/^[\w$]+$/.test(d[2].trim())?'alias':'other'),assignmentCallNames:candidates.map(d=>{const calls=[...d[2].matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]);return calls.slice(0,4);})};
                          });
                          return {identifier:name,definitions,assignments,templates,publicFieldReferences:fieldReferences,variableMetadata};
                        });
                        info.playbackFlow={jsonReader:/\.json\s*\(/.test(content),asyncAwait:/\bawait\s+/.test(content),awaitFetch:/\bawait\s+fetch\s*\(/.test(content),awaitJson:/\bawait\s+[\w$.]+\.json\s*\(/.test(content),promiseChain:/\.then\s*\(/.test(content),playerSetup:/\.\s*(?:setup|load|setSource|setMedia|play)\s*\(/i.test(content),mediaFieldNames:['sources','source','file','url','playlist','media','video','contentId'].filter(k=>new RegExp('\\b'+k+'\\b','i').test(content))};
                        info.responseReaders={json:/\.json\s*\(/.test(content),text:/\.text\s*\(/.test(content),blob:/\.blob\s*\(/.test(content),arrayBuffer:/\.arrayBuffer\s*\(/.test(content)};
                      }
                    }else await js.body?.cancel();
                    player.scriptDiagnostics.push(info);
                  }catch{player.scriptDiagnostics.push({path,error:'unavailable'});}
                }
              }
            }else await p.body?.cancel();
            break;
          }
        }
        const signals={videoTag:/<video\b/i.test(body),iframe:/<iframe\b/i.test(body),script:/<script\b/i.test(body),hls:/\.m3u8/i.test(body),mp4:/\.mp4/i.test(body)};
        return reply(request,{status:'diagnostic',upstreamStatus:res.status,contentType:type,responseKind,bytes,complete,title,visibleText:responseKind==='other_text'?visible.slice(0,300):'',signals,frames,player,videoFetched:false});
      }
    }
    else await res.body?.cancel();
    if(responseKind==='media'||responseKind==='redirect')await res.body?.cancel();
    return reply(request,{status:'diagnostic',upstreamStatus:res.status,contentType:type,responseKind,videoFetched:false});
  }catch(e){return reply(request,{status:'unavailable',reason:String(e?.message||e).slice(0,160)},502);}
}
if (u.pathname === '/api/research/replay-layout') {
  if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
  const venue=Number(u.searchParams.get('venue'));
  if(!Number.isInteger(venue)||venue<1||venue>24)return reply(request,{error:'Invalid venue'},400);
  const source='https://livebb.jlc.ne.jp/bb_top/sp_bb/tvod_'+String(venue).padStart(2,'0')+'.php';
  try{
    const res=await fetch(source,{signal:AbortSignal.timeout(15000)});
    if(!res.ok)return reply(request,{status:'unavailable',upstreamStatus:res.status,source},502);
    const html=await res.text();
    if(html.length>1000000)return reply(request,{error:'Response too large'},502);
    const scripts=[...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].map(m=>m[0].slice(0,1500)).slice(0,20);
    const controls=[...html.matchAll(/<(?:a|button|input|img|form|div|span|li)\b[^>]*>/gi)].map(m=>m[0]).filter(t=>/onclick|onchange|tvod|replay|\.mp4|\.m3u8|action=|\bparam\s*=|stream_a/i.test(t)).slice(0,80).map(t=>t.slice(0,500));
    return reply(request,{status:'diagnostic',source,scripts,controls,videoFetched:false});
  }catch(e){return reply(request,{status:'unavailable',source,reason:String(e?.message||e).slice(0,160)},502);}
}
if (u.pathname === '/api/official/beforeinfo') {
  if (request.method !== 'GET') return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'',venue=u.searchParams.get('venue')||'',race=u.searchParams.get('race')||'';
  if(!/^20\d{6}$/.test(date)||!/^\d{1,2}$/.test(venue)||!/^\d{1,2}$/.test(race)||
     Number(venue)<1||Number(venue)>24||Number(race)<1||Number(race)>12)
    return reply(request,{error:'Invalid parameters'},400);
  // Reuse the same race's recently verified exhibition and start data.
  // Reuse verified speed/wave and six-boat data even if compass direction is unknown.
  // Explicit refresh bypasses this short-lived cache.
  const cached=getVerifiedBeforeinfo(date,venue,race)||await readSharedVerifiedBeforeinfo(env,date,venue,race);
  if(u.searchParams.get('startLayout')!=='1'&&u.searchParams.get('refresh')!=='1'&&cached?.exhibition?.verified===true&&cached?.start?.verified===true&&cached?.weather?.verified===true){
    return reply(request,{status:'verified',source:'verified_recent_cache',capturedAt:new Date(cached.savedAt).toISOString(),
      exhibitionVerified:cached.exhibition.verified===true,startVerified:cached.start.verified===true,weatherVerified:true,windDirectionVerified:cached.weather.windDirectionVerified===true,
      exhibitionByBoat:cached.exhibition.rows,startByCourse:cached.start.rows,
      combinedByBoat:combineExhibitionRows(cached.exhibition,cached.start),
      weather:cached.weather,dataReadyForPrediction:false});
  }
  const url=new URL('https://www.boatrace.jp/owpc/pc/race/beforeinfo');
  url.searchParams.set('rno',String(Number(race)));
  url.searchParams.set('jcd',String(venue).padStart(2,'0'));
  url.searchParams.set('hd',date);
  try {
    // Retry only transport failures and transient upstream 5xx responses.
    // Never use unverified data as a substitute for a failed official response.
    let res;
    for (const timeoutMs of [10000, 15000]) {
      try {
        res=await fetch(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(timeoutMs)});
        if(res.ok || res.status<500)break;
      } catch(error) {
        if(timeoutMs===15000)throw error;
      }
    }
    if(!res.ok)return reply(request,{status:'unavailable',reason:'upstream_http_'+res.status,dataReadyForPrediction:false},502);
    const html=await res.text();
    if(html.length>1000000)return reply(request,{status:'unavailable',reason:'response_too_large',dataReadyForPrediction:false},502);
    if(u.searchParams.get('startLayout')==='1'){
      const table=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]).find(t=>/スタート展示/.test(t));
      const layoutRows=table?[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>({text:m[1].replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim(),tags:[...m[1].matchAll(/<(?:td|div|span|img)\b[^>]*>/gi)].map(t=>t[0]).slice(0,30)})).slice(0,12):[];
      return reply(request,{status:table?'diagnostic':'table_not_found',layoutRows,styleVerified:false});
    }
    const capturedAt=new Date().toISOString();
    const exhibition=extractOfficialExhibition(html);
    const start=await enrichGamagoriStart(date,venue,race,extractOfficialStartExhibition(html));
    const weather=extractOfficialWeather(html);
    saveVerifiedBeforeinfo(date,venue,race,exhibition,start,weather);
    await writeSharedVerifiedBeforeinfo(env,date,venue,race,exhibition,start,weather);
    return reply(request,{
      status:exhibition.verified&&start.verified?'verified':'partial',
      source:'official_beforeinfo',capturedAt,
      exhibitionVerified:exhibition.verified,startVerified:start.verified,
      weatherVerified:weather.verified===true,windDirectionVerified:weather.windDirectionVerified===true,
      exhibitionByBoat:exhibition.rows,startByCourse:start.rows,
      combinedByBoat:combineExhibitionRows(exhibition,start),
      weather, dataReadyForPrediction:false
    });
  } catch(e) {
    return reply(request,{status:'unavailable',reason:'upstream_fetch_failed',diagnostics:{message:String(e?.message||e).slice(0,160),name:String(e?.name||'unknown')},dataReadyForPrediction:false},502);
  }
}
if (u.pathname === '/api/official/racers') {
  if (request.method !== 'GET') return reply(request,{error:'Method not allowed'},405);
  const date=u.searchParams.get('date')||'', venue=u.searchParams.get('venue')||'', race=u.searchParams.get('race')||'';
  if (!/^20\d{6}$/.test(date) || !/^\d{1,2}$/.test(venue) || !/^\d{1,2}$/.test(race) ||
      Number(venue)<1 || Number(venue)>24 || Number(race)<1 || Number(race)>12)
    return reply(request,{error:'Invalid parameters'},400);
  const official=await fetchOfficialRacers(date,venue,race);
  return reply(request,{
    status:official.verified?'verified':'unavailable',
    source:'BOAT RACE official racelist',
    racersByBoat:official.verified?official.racers:[],
    racersByBoatVerified:official.verified,
    statsByBoat:official.statsVerified?official.statsByBoat:[],
    statsVerified:official.statsVerified===true,
    candidateCount:official.officialBoatRowCandidates||0,
    dataReadyForPrediction:false,
    reason:official.verified?'Other required inputs are not yet verified':'Official six-boat identity verification failed'
  });
}
if (u.pathname === '/api/test') return reply(request,{status:'ok',message:'AXIS 6 API connected'});
    if (u.pathname !== '/api/makulabo/heatmap') return reply(request,{error:'Not found'},404);
    if (request.method !== 'GET') return reply(request,{error:'Method not allowed'},405);
    const date = u.searchParams.get('date')||'', venue=u.searchParams.get('venue')||'', race=u.searchParams.get('race')||'';
    if (!/^20\d{6}$/.test(date) || !/^\d{1,2}$/.test(venue) || !/^\d{1,2}$/.test(race) || Number(venue)<1 || Number(venue)>24 || Number(race)<1 || Number(race)>12) return reply(request,{error:'Invalid parameters'},400);
    const source = `https://makulabo-jp.com/data/${venue.padStart(2,'0')}/${Number(race)}/heatmap?hd=${date}`;
    try {
      const res = await fetch(source,{headers:{Accept:'text/html,application/xhtml+xml'},redirect:'follow',signal:AbortSignal.timeout(9000)});
if (!res.ok) return reply(request,{status:'unavailable',reason:'upstream_http_error',upstreamStatus:res.status,source,last50Verified:false,heatmapReadyForAnalysis:false,dataReadyForPrediction:false},502);
      const type=res.headers.get('content-type')||'';
      if (!/text\/html|text\/plain|application\/json/i.test(type)) return reply(request,{status:'unavailable',reason:'unexpected_content_type',type,source,last50Verified:false,heatmapReadyForAnalysis:false,dataReadyForPrediction:false},502);
      const html=await res.text();
const htmlLength = html.length;
      const plainText = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
      const hasHeatmapHeading = /枠番別ヒートマップ/.test(plainText);
      const accessRestricted = /ログイン|会員登録|有料会員|新規登録/.test(plainText) && !hasHeatmapHeading;
      if (accessRestricted) return reply(request,{status:'unavailable',reason:'access_restricted_or_login_required',source, dataReadyForPrediction:false, last50Verified:false});
      if (/ヒートマップ\s*読み込み中/.test(plainText) && !/<table\b/i.test(html)) return reply(request,{status:'unavailable',reason:'heatmap_requires_client_side_rendering',source,htmlLength,dataReadyForPrediction:false,last50Verified:false,last50ByBoat:[]});
      if (!hasHeatmapHeading) return reply(request,{status:'unavailable',reason:'heatmap_not_present_in_response',source,htmlLength,dataReadyForPrediction:false,last50Verified:false});
      if (html.length>1_000_000) return reply(request,{error:'Response too large'},502);
     const officialRacers = await fetchOfficialRacers(date, venue, race);
     const parsedLast50 = parseLast50Heatmap(html);
     const verifiedRows = parsedLast50.verified && officialRacers.verified
       ? officialRacers.racers.map(racer=>{
           const row=parsedLast50.rows.find(x=>x.boat===racer.boat&&last50RacerNamesMatch(racer.name,x.name));
           return {boat:racer.boat,name:racer.name,counts:row?.counts??null,runs:row?.runs??null,verified:!!row};
         })
       : verifyHeatmapBoats(html, officialRacers);
     const last50MatchesOfficial = parsedLast50.verified && officialRacers.verified &&
       parsedLast50.rows.every(row => officialRacers.racers.some(r => r.boat === row.boat && last50RacerNamesMatch(r.name,row.name))) &&
       officialRacers.racers.every(r => parsedLast50.rows.some(row=>row.boat===r.boat&&last50RacerNamesMatch(r.name,row.name))) &&
       new Set(parsedLast50.rows.map(row=>normalizeLast50RacerName(row.name))).size===6 &&
       new Set(officialRacers.racers.map(row=>normalizeLast50RacerName(row.name))).size===6;
     const allSixVerified = verifiedRows.length === 6 &&
       verifiedRows.every(row => row.verified === true) &&
       new Set(verifiedRows.map(row => row.boat)).size === 6;
// Official host TRACE acquisition is display-only until a separate storage path is approved.
const traceDisplayOnly=env?.AXIS_PUBLIC_HOST_ONLY==='1';
let recentArchiveStatus=traceDisplayOnly?'display_only':'not_verified';
if(!traceDisplayOnly&&officialRacers.verified===true&&env?.YELLOW_RACE_LOCK){
 const verifiedPartial=parsedLast50.rows.filter(x=>parsedLast50.rows.filter(y=>y.boat===x.boat).length===1&&officialRacers.racers.some(y=>y.boat===x.boat&&last50RacerNamesMatch(y.name,x.name)));
 if(verifiedPartial.length)await sendYellowEvidence(env,date,venue,race,'recent',{capturedAt:new Date().toISOString(),rows:verifiedPartial});
}
if(!traceDisplayOnly&&last50MatchesOfficial&&allSixVerified&&env?.MORNING_KV){
 try{
 const v=Number(venue),rr=Number(race),id=v+':'+rr;
 const morning=JSON.parse(await env.MORNING_KV.get('morning:'+date)||'null');
 const base=(morning?.records||[]).find(m=>m.venue===v&&m.race===rr&&validSavedMorningRecord(m,date));
 const deadline=Date.parse(officialRacers.deadlineAt||base?.deadlineAt||'');
 const rows=parsedLast50.rows;
 const valid=rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&rows.every(x=>Number.isInteger(x.runs)&&x.runs>=1&&x.runs<=50&&Array.isArray(x.counts)&&x.counts.length===6&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts.reduce((a,b)=>a+b,0)===x.runs);
 if(base&&valid&&Number.isFinite(deadline)&&Date.now()<deadline){
 const key='recent50-evidence:v1:'+date+':'+id;
 const old=JSON.parse(await env.MORNING_KV.get(key)||'null');
 const capturedAt=new Date().toISOString();
 if(!old&&Date.parse(capturedAt)<deadline){
 await env.MORNING_KV.put(key,JSON.stringify({date,venue:v,race:rr,capturedAt,deadlineAt:new Date(deadline).toISOString(),morningCapturedAt:base.capturedAt,rows:rows.map(x=>({boat:x.boat,name:x.name,runs:x.runs,counts:x.counts})),source}),{expirationTtl:31536000});
 recentArchiveStatus='saved';
 }else recentArchiveStatus=old?'already_saved':'closed';
 }else recentArchiveStatus='missing_base_or_closed';
 }catch(e){recentArchiveStatus='save_failed';}
}
return reply(request,{
  status:'fetched',
  source,
  recentArchiveStatus,
  
...inspectBoatData(html),
boatLinks: extractBoatLinks(html),
racerInfo: inspectRacerInfo(html),
racerNameCandidates: extractRacerNames(html),

racersByBoat: allSixVerified ? verifiedRows : [],
racersByBoatVerified: allSixVerified,
dataReadyForPrediction: false,
heatmapReadyForAnalysis: allSixVerified,
dataQualityReason: !allSixVerified ? 'Six uniquely matched, verified boat rows are required' : !last50MatchesOfficial ? 'Heatmap matched, but last-50 table is not verified' : 'Heatmap and last-50 matched; exhibition, ST, wind, motor and other required prediction inputs remain unverified',
last50IdentityComparison: {
  officialVerified: officialRacers.verified === true,
  parsedTableVerified: parsedLast50.verified === true,
  official: (officialRacers.racers || []).map(r=>({boat:r.boat,name:r.name})),
  parsed: (parsedLast50.rows || []).map(r=>({boat:r.boat,name:r.name,runs:r.runs})),
  mismatches: (officialRacers.racers || []).filter(r=>!parsedLast50.rows.some(row=>row.boat===r.boat&&last50RacerNamesMatch(r.name,row.name))).map(r=>({boat:r.boat,officialName:r.name,parsedName:parsedLast50.rows.find(row=>row.boat===r.boat)?.name??null}))
},
last50Inspection: inspectLast50(html),
last50ByBoat: last50MatchesOfficial ? parsedLast50.rows : [],
last50PartialRows: officialRacers.verified ? parsedLast50.rows.filter(row=>officialRacers.racers.some(r=>r.boat===row.boat&&last50RacerNamesMatch(r.name,row.name))).map(row=>({...row,verified:true})):[],
last50MissingBoats: officialRacers.verified ? officialRacers.racers.filter(r=>!parsedLast50.rows.some(row=>row.boat===r.boat&&last50RacerNamesMatch(r.name,row.name))).map(r=>({boat:r.boat,name:r.name,status:'unpublished_or_unverified'})):[],
last50Verified: last50MatchesOfficial,
last50Status: last50MatchesOfficial ? 'officially_matched' : 'not_verified',
last50ParseReason: !officialRacers.verified ? 'official_six_boats_not_verified' : parsedLast50.verified ? 'last50_official_identity_mismatch' : parsedLast50.reason,
last50ParseDiagnostics: parsedLast50.diagnostics??null,
last50Reason: last50MatchesOfficial ? null : !officialRacers.verified ? '公式6艇の照合に失敗' : !parsedLast50.verified ? '直近50走データ表の解析に失敗' : '公式6艇と近況データの選手・艇番が不一致',


embeddedDataInspection: inspectEmbeddedData(html),

heatmapInspection: inspectHeatmapData(html),

heatmapNumbers:
inspectHeatmapNumbers(html),

heatmapRows:
extractHeatmapRows(html),
heatmapBoatVerification: verifiedRows,

officialRacersInspection:
  officialRacers,


});
    } catch(e) {return reply(request,{status:'unavailable',reason:'upstream_fetch_failed',last50Verified:false,heatmapReadyForAnalysis:false,dataReadyForPrediction:false},502);}
  }
};
// All requests for one race share a single Durable Object, including scheduled GET updates.
// Durable storage is authoritative; the KV copy remains the existing daily-summary index.
// Separate access directory; no race archive or KV dependency.
export class AxisAccessDirectory {
 constructor(state,env){this.state=state;this.env=env;}
 async fetch(request){
  const path=new URL(request.url).pathname;
  const storage=this.state.storage;
  if(path==='/directory'&&request.method==='GET'){
   const data=await storage.get('directory:v1');
   return Response.json(data||{revision:0,entries:[],audit:[]},{headers:{'Cache-Control':'no-store'}});
  }
  if(path==='/apply'&&request.method==='POST'){
   let email;try{({email}=await request.json());}catch{return Response.json({error:'Invalid request'},{status:400});}
   if(typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email!==email.trim().toLowerCase()||axisAccessList(this.env.AXIS_ADMIN_EMAILS).has(email)||axisAccessList(this.env.AXIS_BLOCKED_EMAILS).has(email))return Response.json({error:'Invalid account'},{status:403});
   const result=await storage.transaction(async txn=>{
    const data=await txn.get('directory:v1')||{revision:0,entries:[],audit:[]};
    const previous=data.entries.find(x=>x.email===email);
    if(previous)return previous.status==='requested'?200:409;
    if(data.entries.length>=1000||data.entries.filter(x=>x.status==='requested').length>=100)return 409;
    data.entries.push({email,status:'requested',requestedAt:new Date().toISOString(),requireTerms:true});data.revision++;
    await txn.put('directory:v1',data);return 200;
   });return Response.json({ok:result===200},{status:result,headers:{'Cache-Control':'no-store'}});
  }
  if(path==='/self-trial-consent'&&request.method==='POST'){
   let p;try{p=await request.json();}catch{return Response.json({error:'Invalid request'},{status:400});}
   const email=p?.email;
   if(p?.version!==AXIS_TERMS_VERSION||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email!==email.trim().toLowerCase()||axisAccessList(this.env.AXIS_ADMIN_EMAILS).has(email)||axisAccessList(this.env.AXIS_BLOCKED_EMAILS).has(email))return Response.json({error:'Invalid account or consent'},{status:403});
   const result=await storage.transaction(async txn=>{
    const data=await txn.get('directory:v1')||{revision:0,entries:[],audit:[]},previous=data.entries.find(x=>x.email===email);
    // Only new or pending applicants may self-enroll. Never renew an existing trial or reactivate a blocked account.
    if(previous&&previous.status!=='requested')return previous.status==='trial'&&previous.termsVersion===AXIS_TERMS_VERSION&&previous.expiresAt===null?200:409;
    if(!previous&&data.entries.length>=1000)return 409;
    const now=new Date().toISOString(),entry={email,status:'trial',expiresAt:null,startedAt:null,requireTerms:true,termsVersion:AXIS_TERMS_VERSION,termsAcceptedAt:now,ageConfirmed:true,privacyAcceptedAt:now,selfTrial:true};
    if(previous){entry.requestedAt=previous.requestedAt;data.entries[data.entries.indexOf(previous)]=entry;}else data.entries.push(entry);
    data.revision++;await txn.put('directory:v1',data);return 200;
   });return Response.json({ok:result===200},{status:result,headers:{'Cache-Control':'no-store'}});
  }
  if(path==='/consent'&&request.method==='POST'){
   let p;try{p=await request.json();}catch{return Response.json({error:'Invalid request'},{status:400});}
   if(p.version!==AXIS_TERMS_VERSION)return Response.json({error:'Invalid version'},{status:400});
   const result=await storage.transaction(async txn=>{
    const data=await txn.get('directory:v1'),entry=data?.entries.find(x=>x.email===p.email);
    if(!entry||!['trial','paid','allowed'].includes(entry.status))return 403;
    if(entry.termsVersion===AXIS_TERMS_VERSION)return 200;
    entry.termsVersion=AXIS_TERMS_VERSION;entry.termsAcceptedAt=new Date().toISOString();entry.ageConfirmed=true;entry.privacyAcceptedAt=entry.termsAcceptedAt;
    data.revision++;await txn.put('directory:v1',data);return 200;
   });return Response.json({ok:result===200},{status:result});
  }
  if(path==='/trial'&&request.method==='POST'){
   let email,device;try{({email,device}=await request.json());}catch{return Response.json({error:'Invalid request'},{status:400});}
   const result=await storage.transaction(async txn=>{
    const data=await txn.get('directory:v1');const entry=data?.entries.find(x=>x.email===email);
    if(entry?.status!=='trial')return {status:403,body:{error:'Access denied'}};
    const now=Date.now();
    if(entry.expiresAt!==null&&(!Number.isSafeInteger(entry.expiresAt)||entry.expiresAt<=now))return {status:403,body:{error:'Trial expired'}};
    if(typeof device!=='string'||!/^[a-f0-9]{64}$/.test(device))return {status:400,body:{error:'Browser identifier required'}};
    const history=(data.trialDevices||[]).filter(x=>Number.isFinite(x.at)&&x.at>now-90*86400000);
    const other=history.find(x=>x.device===device&&x.email!==email);
    if(other&&entry.approvedDevice!==device){if(entry.pendingDevice!==device){entry.pendingDevice=device;entry.duplicateEmail=other.email;data.revision++;await txn.put('directory:v1',data);}return {status:403,body:{error:'Administrator review required'}};}
    const unseen=!history.some(x=>x.device===device&&x.email===email);
    if(entry.expiresAt===null||unseen){if(entry.expiresAt===null){entry.expiresAt=now+86400000;entry.startedAt=now;}if(unseen){if(history.length>=5000)return {status:503,body:{error:'Trial history capacity reached'}};history.push({device,email,at:now});}data.trialDevices=history;data.revision++;await txn.put('directory:v1',data);}
    if(!Number.isSafeInteger(entry.expiresAt)||entry.expiresAt<=now)return {status:403,body:{error:'Trial expired'}};
    return {status:200,body:{expiresAt:entry.expiresAt}};
   });return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}});
  }
  if(path!=='/directory'||request.method!=='POST')return Response.json({error:'Not found'},{status:404});
  let input;
  try{const raw=await request.text();if(raw.length>4096)return Response.json({error:'Payload too large'},{status:413});input=JSON.parse(raw);}catch{return Response.json({error:'Invalid JSON'},{status:400});}
  const validEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value===value.trim().toLowerCase();
  const {email,actor,action,revision}=input||{};
  const admins=axisAccessList(this.env.AXIS_ADMIN_EMAILS),blocked=axisAccessList(this.env.AXIS_BLOCKED_EMAILS);
  if(!validEmail(actor)||!admins.has(actor)||blocked.has(actor))return Response.json({error:'Administrator required'},{status:403});
  if(!validEmail(email)||admins.has(email)||blocked.has(email)||!['allow','block','trial','trial_terms','approve_device','day','week','month'].includes(action)||!Number.isSafeInteger(revision)||revision<0)return Response.json({error:'Invalid or protected account'},{status:400});
  const result=await storage.transaction(async txn=>{
   const data=await txn.get('directory:v1')||{revision:0,entries:[],audit:[]};
   if(data.revision!==revision)return {status:409,body:{error:'Directory changed; reload',revision:data.revision}};
   const entries=data.entries.filter(x=>x.email!==email);
   if(entries.length>=1000)return {status:409,body:{error:'Directory capacity reached'}};
   const previous=data.entries.find(x=>x.email===email);
   if((action==='trial'||action==='trial_terms')&&previous?.status==='trial'&&(!Number.isSafeInteger(previous.expiresAt)||previous.expiresAt>Date.now()))return {status:409,body:{error:'Active trial already issued'}};
   if(action==='approve_device'&&(previous?.status!=='trial'||!previous.pendingDevice))return {status:409,body:{error:'No pending browser review'}};
   if((action==='trial_terms'||action==='trial')&&previous&&!(action==='trial_terms'&&previous.status==='requested'))return {status:409,body:{error:'Existing account; free trial not reissued'}};
   if(Object.hasOwn(AXIS_PLANS,action)&&(!previous||previous.status==='requested'))return {status:409,body:{error:'Register trial first'}};
   const now=Date.now();
   entries.push(AXIS_PLANS[action]?{...previous,email,status:'paid',plan:action,requireTerms:true,expiresAt:Math.max(now,Number.isSafeInteger(previous.expiresAt)?previous.expiresAt:now)+AXIS_PLANS[action].days*86400000}:action==='trial_terms'?{email,status:'trial',expiresAt:null,startedAt:null,requireTerms:true}:action==='approve_device'?{...previous,approvedDevice:previous.pendingDevice,pendingDevice:null,duplicateEmail:null}:action==='trial'?{email,status:'trial',expiresAt:null,startedAt:null}:{...previous,email,status:action==='allow'?'allowed':'blocked',...(action==='allow'?{plan:null,expiresAt:null}:{})});
   const next={revision:data.revision+1,entries,trialDevices:data.trialDevices||[],audit:[...data.audit,{actor,email,action,at:new Date().toISOString(),...(AXIS_PLANS[action]?{plan:action,expiresAt:entries[entries.length-1].expiresAt,confirmation:'admin_manual'}:{})}].slice(-500)};
   await txn.put('directory:v1',next);
   return {status:200,body:{revision:next.revision,entry:entries[entries.length-1]}};
  });
  return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}});
 }
}
export class YellowRaceLock {
 constructor(state,env){this.state=state;this.env=env;this.tail=Promise.resolve();}
 fetch(request){
  const task=this.tail.then(()=>this.handle(request));
  this.tail=task.catch(()=>{});
  return task;
 }
 async handle(request){
  const u=new URL(request.url),date=u.searchParams.get('date')||'',venue=Number(u.searchParams.get('venue')),race=Number(u.searchParams.get('race'));
  if(!['/api/morning/race-predictions','/internal/yellow-evidence','/internal/research-g-save','/internal/research-g-audit'].includes(u.pathname)||!/^20[0-9]{6}$/.test(date)||!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return reply(request,{error:'Invalid race'},400);
  if(u.pathname==='/internal/research-g-audit'){
   if(request.method!=='GET')return reply(request,{error:'Method not allowed'},405);
   const storage=this.state.storage;
   const independent=await storage.get('independentResearchG')??null;
   const raw=await storage.get('pair');let pair=null;
   if(raw!==undefined&&raw!==null){try{pair=JSON.parse(raw);}catch{pair={invalid:true};}}
   return reply(request,{independent,pair,independentMirrorPending:!!(await storage.get('independentResearchGMirrorPending')),pairMirrorPending:!!(await storage.get('mirrorPending'))});
  }
  if(u.pathname==='/internal/research-g-save'){
   if(request.method!=='POST')return reply(request,{error:'Method not allowed'},405);
   const row=await request.json(),storage=this.state.storage,kv=this.env.MORNING_KV;
   if(!kv||date<'20261202'||row?.venue!==venue||row?.race!==race||!validSavedMorningRecord(row,date))return reply(request,{error:'Invalid base'},400);
   const key='research-g:v1:'+date+':'+venue+':'+race,deadline=Date.parse(row.deadlineAt);
   let record=await storage.get('independentResearchG');
   if(!record){
    if(Date.now()>=deadline)return reply(request,{status:'closed'});
    const prediction=rankFrozenResearchG(row.rankedScores,date>='20261204'?'fixed_20261204_boat1_15_adj5_v2':undefined);
    if(!validFrozenResearchG(prediction))return reply(request,{status:'invalid_prediction'});
    const savedAt=new Date().toISOString();
    if(Date.parse(savedAt)>=deadline)return reply(request,{status:'closed'});
    record={date,venue,race,morningCapturedAt:row.capturedAt,deadlineAt:row.deadlineAt,savedAt,prediction};
    await storage.put({independentResearchG:record,independentResearchGMirrorPending:true});
   }
   if(record.date!==date||record.venue!==venue||record.race!==race||record.morningCapturedAt!==row.capturedAt||record.deadlineAt!==row.deadlineAt)return reply(request,{status:'base_mismatch'},409);
   if(await storage.get('independentResearchGMirrorPending')){
    // Preserve the durable prediction and avoid repeated KV writes during throttling.
    const retryAt=Number(await storage.get('independentResearchGMirrorRetryAt'))||0;
    if(Date.now()<retryAt)return reply(request,{status:'mirror_pending',retryAt});
    try{await kv.put(key,JSON.stringify(record),{expirationTtl:31536000});await storage.delete('independentResearchGMirrorPending');await storage.delete('independentResearchGMirrorRetryAt');}
    catch(error){const retryAt=Date.now()+15*60000;await storage.put('independentResearchGMirrorRetryAt',retryAt);console.error('research_g_mirror_failed',key,String(error));return reply(request,{status:'mirror_pending',retryAt});}
    return reply(request,{status:'saved'});
   }
   return reply(request,{status:'already_saved'});
  }
  if(u.pathname==='/internal/yellow-evidence'){
   if(request.method!=='POST')return reply(request,{error:'Method not allowed'},405);
   const event=await request.json(),t=Date.parse(event?.capturedAt);
   if(!['before','recent'].includes(event?.kind)||!Number.isFinite(t)||t>Date.now()||Date.now()-t>180000||date!==new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,''))return reply(request,{error:'Invalid evidence'},400);
   const stored=await this.state.storage.get('pair'),known=stored?JSON.parse(stored):null;
   if(known?.snapshots?.length&&Date.now()>=Date.parse(known.snapshots[0].deadlineAt))return reply(request,{status:'closed'});
   const events=await this.state.storage.get('liveEvidence')||[];
   await this.state.storage.put('liveEvidence',[...events.filter(x=>x.kind!==event.kind),...[...events.filter(x=>x.kind===event.kind),event].slice(-8)]);
   return reply(request,{status:'received'});
  }
  const key='yellow-final:v2:'+date+':'+venue+':'+race+':pair',kv=this.env.MORNING_KV,storage=this.state.storage;
  if(!kv)return reply(request,{error:'Storage unavailable'},503);
  let current=await storage.get('pair');
  if(current===undefined){current=await kv.get(key);if(current!==null)await storage.put('pair',current);}
  const mirror=await storage.get('mirrorPending');
  let mirrorRetryAt=Number(await storage.get('mirrorRetryAt'))||0;
  const deferMirror=async()=>{mirrorRetryAt=Date.now()+15*60000;await storage.put('mirrorRetryAt',mirrorRetryAt);};
  if(mirror&&Date.now()>=mirrorRetryAt){try{await kv.put(key,mirror,{expirationTtl:31536000});await storage.delete('mirrorPending');await storage.delete('mirrorRetryAt');mirrorRetryAt=0;}catch{await deferMirror();}}
  const proxy={
   get:async(k,...args)=>k===key?current:kv.get(k,...args),
   put:async(k,value,options)=>{
    if(k!==key)return kv.put(k,value,options);
    const pair=JSON.parse(value);
    if(!pair.snapshots?.every(p=>Date.now()<Date.parse(p.deadlineAt)))throw Error('deadline reached');
    // Commit the pair and pending index together in one durable transaction.
    await storage.put({pair:value,mirrorPending:value});current=value;
    if(Date.now()>=mirrorRetryAt){try{await kv.put(k,value,options);await storage.delete('mirrorPending');await storage.delete('mirrorRetryAt');mirrorRetryAt=0;}catch{await deferMirror();}}
   },
   list:(...args)=>kv.list(...args)
  };
  const internalEnv={...this.env,MORNING_KV:proxy,YELLOW_LIVE_EVIDENCE:await storage.get('liveEvidence')||[]};
  yellowInternalEnvironments.add(internalEnv);
  return workerHandler.fetch(request,internalEnv);
 }
}
// Strict result-table extraction. Unknown layouts remain unverified.
function axisSettlementShape(html){
 const clean=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,' ').trim().normalize('NFKC');
 const out={length:html.length,tables:0,trifectaRows:[],refundRows:[],refundLabel:/返還/.test(html)};
 const shape=v=>clean(v).replace(/[0-9]+/g,'#').replace(/[^#¥円,\s\-−–―ー、・なし無し返還艇番三連単]/gu,'?').slice(0,60);
 for(const table of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
  out.tables++;
  for(const row of table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>x[1]);
   const label=clean(cells[0]||'');
   if(/^(?:3連単|三連単)$/.test(label)&&out.trifectaRows.length<3)out.trifectaRows.push(cells.slice(0,5).map(shape));
   if(/返還/.test(label)&&out.refundRows.length<3)out.refundRows.push(cells.slice(0,5).map(shape));
  }
 }
 return out;
}
export function axisOfficialSettlement(html){
 const clean=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&yen;|&#165;|&#xA5;/gi,'¥').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,' ').trim().normalize('NFKC');
 const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(x=>x[0]);
 const payouts=[];let refundStatus='unknown';
 let explicitEmptyRefund=false,ambiguousRefund=false;
 for(const table of tables){
  let refundHeader=false;
  for(const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>clean(x[1]));
   if(cells[0]==='3連単'||cells[0]==='三連単'){
    const combo=cells[1]?.match(/^([1-6])\s*[-−－–―ー]\s*([1-6])\s*[-−－–―ー]\s*([1-6])$/)||cells[1]?.match(/^([1-6])\s+([1-6])\s+([1-6])$/);
    const amount=cells[2]?.match(/^(?:¥\s*([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)|([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)\s*円)$/);
    if(combo&&new Set(combo.slice(1)).size===3&&amount){
     const yen=Number((amount[1]||amount[2]).replace(/,/g,''));if(Number.isSafeInteger(yen)&&yen>0)payouts.push({combination:combo.slice(1).join('-'),yen});
    }
   }
   const label=['返還','返還艇','返還艇番'].includes(cells[0]);
   const v=label&&cells.length===2?cells[1]:refundHeader&&cells.length===1?cells[0]:null;
   refundHeader=label&&cells.length===1;
   if(v==='')explicitEmptyRefund=true;
   else if(v!==null&&!/^(?:なし|無し|返還なし|[-―—－]|[1-6](?:[\s,、・]+[1-6])*)$/.test(v))ambiguousRefund=true;
   if(v!==null){
    if(/^(?:なし|無し|返還なし|[-―—－])$/.test(v)&&refundStatus!=='yes')refundStatus='none';
    else if(/^[1-6](?:[\s,、・]+[1-6])*$/.test(v))refundStatus='yes';
   }
  }
 }
 // Explicit official result remark, not the generic refund table heading.
 const resultText=clean(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,''));
 if(/〖\s*返還艇あり\s*〗/.test(resultText))refundStatus='yes';
 // A blank refund cell is evidence only together with a complete verified result and matching payout.
 if(refundStatus==='unknown'&&explicitEmptyRefund&&!ambiguousRefund&&payouts.length===1){
  const finish=parseOfficialFinishOrder(html);
  if(finish.verified===true&&finish.finishOrder.length===6&&finish.finishOrder.slice(0,3).join('-')===payouts[0].combination)refundStatus='none';
 }
 return {payouts:payouts.length===1?payouts:[],refundStatus};
}


export default workerHandler;
function workerFetchForArchive(request,env){return workerHandler.fetch(request,env,axisAccessInternal);}
// AXIS 6 データ解析機能
function inspectBoatData(html) {
  return {
    htmlLength: html.length,
    title: html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || null
  };
}
function extractBoatLinks(html) {
  const links = [...html.matchAll(/href=["']([^"']+)["']/gi)]
    .map(m => m[1])
    .filter(link => /race|player|data/i.test(link));
  return [...new Set(links)].slice(0, 30);
}

function inspectRacerInfo(html) {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  return {
    hasRacerInfo: /選手名|登録番号|全国勝率|当地勝率/.test(text),
    hasMotorInfo: /モーター|2連対率/.test(text),
    hasExhibitionInfo: /展示タイム|展示情報/.test(text),
    textSample: text.slice(0, 500)
  };
}

// AXIS 6 データ解析機能
function analyzeBoatScore(data) {
  return {
    racerInfo: data.hasRacerInfo ?? false,
    motorInfo: data.hasMotorInfo ?? false,
    exhibitionInfo: data.hasExhibitionInfo ?? false,
    dataReady:
      data.hasRacerInfo === true &&
      data.hasMotorInfo === true &&
      data.hasExhibitionInfo === true
  };
}

function calculateCourseWinRates(races) {
  const result = [];

  for (let course = 1; course <= 6; course++) {
    const records = races.filter(
      r => Number(r.course) === course
    );
    const starts = records.length;
    const wins = records.filter(
      r => Number(r.rank) === 1
    ).length;

    result.push({
      course,
      starts,
      wins,
      winRate: starts > 0
        ? Number((wins / starts * 100).toFixed(1))
        : null
    });
  }

  return result;
}
  
// コース別勝率を計算するためのテスト
function testCourseWinRates() {
  const races = [
    { course: 1, rank: 1 },
    { course: 1, rank: 2 },
    { course: 2, rank: 1 },
    { course: 2, rank: 3 }
  ];

  return calculateCourseWinRates(races);
}


// AXIS 6 選手データ抽出テスト
function extractRacerData(html) {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  
const names = extractHeatmapRows(html)
  .map(row => row.name)
  .filter(Boolean);


  return names.map((name, index) => ({
    boat: null,
    name,
    found: text.includes(name)
  }));
}



function extractRacerNames(html) {
  const section = html.match(
    /枠番別ヒートマップ[\s\S]{0,30000}/
  );

  if (!section) return [];

  const text = section[0]
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  const names = [...text.matchAll(
    /(?:^|\s)([一-龯々]{1,4}[ぁ-んァ-ヶ一-龯々]{1,5})(?=\s|$)/g
  )].map(m => m[1]);

  const excluded = /^(優位|総合|選手|準備中|出走表|利用規約|問い合わせ|平均|全国|当地|枠番|結果|直近|展示|勝率|集計|順位|全場|着順|走数)$/;

  return [...new Set(
    names.filter(name => !excluded.test(name))
  )].slice(0, 30);
}


function inspectEmbeddedData(html) {
  const keywords = [
    "heatmap",
    "last50",
    "raceData"
  ];

  return {
    checks: keywords.map(word => ({
      keyword: word,
      found: html.includes(word)
    })),
    jsonScripts: (
      html.match(/<script[^>]*type=["']application\/json["'][^>]*>/gi) || []
    ).length
  };
}


function inspectLast50(html) {
  const text = html.replace(/<[^>]*>/g, " ");
  return {
    hasLast50: /直近50走|過去50走|最近50走/.test(text),
    hasHeatmap: /ヒートマップ/.test(text),
    hasCourseStats: /コース別|コース成績/.test(text)
  };
}


function inspectHeatmapData(html) {
  const names = extractHeatmapRows(html)
  .map(row => row.name)
  .filter(Boolean);
  return {
    htmlLength: html.length,
    racerNames: names.map(name => ({
      name,
      found: html.includes(name)
    })),
    hasHeatmapTable: /枠番別ヒートマップ/.test(html),
    hasHeatmapData: /35.{0,30}8.{0,30}2/.test(html)
  };
}
function inspectHeatmapNumbers(html) {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  const pos = text.indexOf("枠番別ヒートマップ");

  return {
    found: pos >= 0,
    sample: pos >= 0
      ? text.slice(pos, pos + 1500)
      : null
  };
}

function extractHeatmapRows(html) {
  const tableRows = [...html.matchAll(
  /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
)].map(m => m[0]);
const heatmapTableRows = tableRows.filter(row =>
  /枠番|着|平均|<td\b/i.test(row)
);
const parsedTableRows = heatmapTableRows.map(row => {
  const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    .map(m => m[1]
  .replace(/<[^>]*>/g, "")
  .replace(/&nbsp;|&#160;|&#xA0;/gi, "")
  .replace(/\u00a0/g, "")
  .trim()
);
  return cells.map(cell => cell === "" || /^(?:&nbsp;|&#160;)+$/.test(cell) ? "0" : cell);
});
const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
.replace(/<td\b[^>]*>\s*(?:&nbsp;|&#160;|\u00a0|\s)*<\/td>/gi, "<td>0</td>")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  const start = text.indexOf("枠番別ヒートマップ");
  if (start < 0) return [];

  const names = extractRacerNames(html)
  .filter(name => text.indexOf(name, start) >= 0)
  .slice(0, 6);

  return names.map(name => {

const row = parsedTableRows.find(cells =>
  cells.some(cell =>
    cell.replace(/\s/g, "") === name.replace(/\s/g, "")
  )
);

const boat = row ? Number(row[0]) : null;
const tableCounts = row && row.length >= 8
  ? row.slice(2, 8).map(v => /^\\d+$/.test(v) ? Number(v) : null)
  : null;

const validBoat = Number.isInteger(boat) && boat >= 1 && boat <= 6 ? boat : null;


    const pos = text.indexOf(
  name,
  Math.max(start, text.indexOf("枠番別ヒートマップ", start) + 10)
);
    if (pos < 0) {
      return { name, counts: null, verified: false };
    } 

    const raw = text.slice(pos + name.length, pos + name.length + 300);
    const match = raw.match(
  /^\s*((?:\d{1,2}\s+){6})(\d{1,2})\s+(\d+\.\d{2})(?=\s|$)/
);

    if (!match && !tableCounts) {
  return { name, counts: null, verified: false };
}

    const counts = tableCounts ?? (
  match ? match[1].trim().split(/\s+/).map(Number) : null
);
    const runs = counts ? counts.reduce((a, b) => a + b, 0) : 0;

    if (!counts || counts.length !== 6 || counts.some(n => !Number.isInteger(n) || n < 0)) {
      return { name, counts: null, verified: false };
    }

    return {
      boat: validBoat,
      name,
      counts,
      runs,
      average: runs > 0 ? counts.reduce((sum, n, i) => sum + n * (i + 1), 0) / runs : null,
      verified: false
    };
  });
}


// Parse the published six-row heatmap table without guessing blank cells.
async function scanVenueMorning(date,venue,firstOfficial=null) {
  const records=[];
  for(let start=1;start<=12;start+=3){
    const batch=await Promise.all([start,start+1,start+2].map(async race=>{
      const official=race===1&&firstOfficial?firstOfficial:await fetchOfficialRacers(date,venue,race);
      return buildMorningRaceInputs(date,venue,race,official);
    }));
    records.push(...batch);
  }
  return records;
}

// Accept a cutoff only when an official race-list label and one unambiguous JST time exist.
function extractOfficialRaceDeadline(html,date,race) {
  if(!/^20[0-9]{6}$/.test(String(date))||typeof html!=='string'||!Number.isInteger(race)||race<1||race>12)return null;
  const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ');
  const plain=x=>x.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim();
  const found=[];
  for(const table of clean.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
    const rows=[...table[0].matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)].map(r=>[...r[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>plain(c[1])));
    for(let i=1;i<rows.length;i++){
      const header=rows[i-1],times=rows[i];
      if(header.length!==13||times.length!==13||header[0]!=='レース'||!/^締切(?:予定)?(?:時刻|時間)?$/.test(times[0])||!header.slice(1).every((v,j)=>v===String(j+1)+'R'))continue;
      // A missing time in another race must not invalidate a verified target race.
      // Reject unknown nonblank cells and conflicting chronological evidence.
      const timePattern=/^(?:[01]?\d|2[0-3]):[0-5]\d$/;
      const missingPattern=/^(?:|[-―—－]+|未定)$/;
      if(!times.slice(1).every(v=>timePattern.test(v)||missingPattern.test(v)))continue;
      const minutes=times.slice(1).map(v=>{if(!timePattern.test(v))return null;const [h,m]=v.split(':').map(Number);return h*60+m;});
      const known=minutes.filter(v=>v!==null);
      if(known.length<2||known.some((v,j)=>j>0&&v<=known[j-1])||minutes[race-1]===null)continue;
      found.push(minutes[race-1]);
    }
  }
  if(!found.length||new Set(found).size!==1)return null;
  const utc=Date.UTC(Number(date.slice(0,4)),Number(date.slice(4,6))-1,Number(date.slice(6,8)),0,found[0]-540);
  return new Date(utc+9*3600000).toISOString().slice(0,10).replace(/-/g,'')===date?new Date(utc).toISOString():null;
}

function buildMorningRaceInputs(date,venue,race,official) {
  if(!/^20[0-9]{6}$/.test(String(date))||!Number.isInteger(venue)||venue<1||venue>24||
    !Number.isInteger(race)||race<1||race>12||
    official?.verified!==true||official?.statsVerified!==true||
    !Array.isArray(official.statsByBoat)||official.statsByBoat.length!==6)
    return {ready:false,reason:'official_six_boat_stats_unverified'};
  const stats=official.statsByBoat;
  const boats=stats.map(x=>x.boat);
  if(new Set(boats).size!==6||!boats.every(x=>Number.isInteger(x)&&x>=1&&x<=6))
    return {ready:false,reason:'invalid_boat_identity'};
  const scoreRows=stats.map(x=>{
    const parseVerifiedMetric=value=>value===null||value===undefined||String(value).trim()===''?NaN:Number(value);
    const win=parseVerifiedMetric(x.nationwide?.winRate);
    const motor=parseVerifiedMetric(x.motor?.secondPlaceRate);
    const local=parseVerifiedMetric(x.local?.winRate);
    const top2=parseVerifiedMetric(x.nationwide?.secondPlaceRate);
    const top3=parseVerifiedMetric(x.nationwide?.thirdPlaceRate);
    return {boat:x.boat,win,motor,local,top2,top3};
  });
  if(!scoreRows.every(x=>Number.isFinite(x.win)&&x.win>=0&&x.win<=10&&Number.isFinite(x.motor)&&x.motor>=0&&x.motor<=100))
    return {ready:false,reason:'invalid_or_missing_morning_metrics'};
  const ranks=(key)=>new Map(scoreRows.slice().sort((a,b)=>b[key]-a[key]||a.boat-b.boat)
    .map((x,i)=>[x.boat,6-i]));
  const winRanks=ranks('win'),motorRanks=ranks('motor');
  const localVerified=scoreRows.every(x=>Number.isFinite(x.local)&&x.local>=0&&x.local<=10);
  // A verified local win rate of 0.00 means use the national rate as fallback,
  // never penalize the racer by averaging against a zero sample.
  const localUsable=x=>Number.isFinite(x.local)&&x.local>0&&x.local<=10;
  const nationalFallbackBoats=scoreRows.filter(x=>!localUsable(x)).map(x=>x.boat);
  const effectiveLocal=x=>localUsable(x)?x.local:x.win;
  const averageWinRates=new Map(scoreRows.map(x=>[x.boat,(x.win+effectiveLocal(x))/2]));
  const averageRanks=new Map(scoreRows.slice().sort((a,b)=>averageWinRates.get(b.boat)-averageWinRates.get(a.boat)||a.boat-b.boat).map((x,i)=>[x.boat,6-i]));
  const placesVerified=scoreRows.every(x=>Number.isFinite(x.top2)&&x.top2>=0&&x.top2<=100&&Number.isFinite(x.top3)&&x.top3>=x.top2&&x.top3<=100);
  const top2Ranks=placesVerified?ranks('top2'):null,top3Ranks=placesVerified?ranks('top3'):null;
  const localRanks=new Map(scoreRows.slice().sort((a,b)=>effectiveLocal(b)-effectiveLocal(a)||a.boat-b.boat).map((x,i)=>[x.boat,6-i]));
  const localScores=localRanks?scoreRows.map(x=>({boat:x.boat,score:7*localRanks.get(x.boat)+3*motorRanks.get(x.boat)+(placesVerified?(top2Ranks.get(x.boat)+top3Ranks.get(x.boat))/100:0)})).sort((a,b)=>b.score-a.score||a.boat-b.boat):null;
  const localMorning=localScores?{...rankTrifectaCandidates(localScores),method:'local_winrate70_motor30_unvalidated',rankedScores:localScores,predictedOrder:localScores.map(x=>x.boat),nationalFallbackBoats}:null;
  return {ready:true,date,venue,race,officialVerified:true,statsVerified:true,deadlineAt:official.deadlineAt||null,localMorning,
    rankedScores:scoreRows.map(x=>({boat:x.boat,score:(7*averageRanks.get(x.boat)+3*motorRanks.get(x.boat))+(placesVerified?(top2Ranks.get(x.boat)+top3Ranks.get(x.boat))/100:0)})),
    method:nationalFallbackBoats.length===6?'national_winrate70_motor30_screening_unvalidated':'average_national_local_winrate70_motor30_unvalidated',nationalFallbackBoats,placeRateTieBreakVerified:placesVerified,missingInputs:[...(!localVerified?['local']:[]),...(!placesVerified?['placeRates']:[]),'last50','course','exhibition','start','weather']};
}

// Independent screening for boat 1 winning. Scores are relative indices, not probabilities.
function rankMorningBoatOne(races,date){
 const found=new Map();
 for(const row of Array.isArray(races)?races:[]){
  if(row?.collectionPhase==='outside_morning_window')continue;
  const scores=row?.rankedScores,capture=Date.parse(row?.capturedAt||''),deadline=Date.parse(row?.deadlineAt||'');
  if(row?.date!==date||row.ready!==true||row.officialVerified!==true||row.statsVerified!==true||!Number.isInteger(row.venue)||row.venue<1||row.venue>24||!Number.isInteger(row.race)||row.race<1||row.race>12||!Number.isFinite(capture)||!Number.isFinite(deadline)||capture>=deadline||!Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||!scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))continue;
  const ordered=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
  if(JSON.stringify(row.predictedOrder)!==JSON.stringify(ordered.map(x=>x.boat)))continue;
  const jstDay=x=>new Date(x+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
  if(jstDay(capture)!==date||jstDay(deadline)!==date)continue;
  const one=scores.find(x=>x.boat===1).score,other=Math.max(...scores.filter(x=>x.boat!==1).map(x=>x.score)),key=row.venue+':'+row.race;
  if(found.has(key))continue;
  found.set(key,{date,venue:row.venue,race:row.race,boatOneScore:one,nearestRivalScore:other,score:one-other,capturedAt:row.capturedAt,deadlineAt:row.deadlineAt,predictedOrder:ordered.map(x=>x.boat),rankedScores:ordered.map(x=>({boat:x.boat,score:x.score})),method:'boat_one_score_margin_v1',verifiedProbability:false});
 }
 return [...found.values()].sort((a,b)=>b.score-a.score||b.boatOneScore-a.boatOneScore||a.venue-b.venue||a.race-b.race).slice(0,20);
}
// Audit the actual saved ranking, never recreate missing historical selections.
function summarizeMorningBoatOne(date,morning,result){
 const summary={date,method:'boat_one_score_margin_v1',rankedAt:morning?.boatOneRankedAt||null,rankingPresent:false,selected:0,matched:0,wins:0,losses:0,pending:0,excluded:0,winRate:null,other:{eligible:0,matched:0,wins:0,winRate:null},details:[]};
 if(morning?.date!==date||!Array.isArray(morning.boatOneRanking))return {...summary,status:'ranking_not_saved'};
 summary.rankingPresent=true;
 const jstDay=t=>new Date(t+9*3600000).toISOString().slice(0,10).replace(/-/g,'');
 const validId=x=>x?.date===date&&Number.isInteger(x.venue)&&x.venue>=1&&x.venue<=24&&Number.isInteger(x.race)&&x.race>=1&&x.race<=12;
 const time=Date.parse(morning.boatOneRankedAt||'');
 const validTime=Number.isFinite(time)&&jstDay(time)===date;
 const evidence=new Map();
 for(const row of Array.isArray(morning.records)?morning.records:[]){
  if(!validId(row))continue;
  const verified=rankMorningBoatOne([row],date)[0];
  if(verified)evidence.set(row.venue+':'+row.race,verified);
 }
 const results=result?.date===date?result.records||{}:{};
 function finish(key,row){
  const f=results[key],order=f?.finishOrder;
  return !result?.exclusions?.[key]&&f?.refundStatus!=='yes'&&validId(f)&&f.venue===row.venue&&f.race===row.race&&f.verified===true&&Array.isArray(order)&&order.length===6&&new Set(order).size===6&&order.every(n=>Number.isInteger(n)&&n>=1&&n<=6)?order:null;
 }
 const chosen=new Set();
 for(const [i,row] of morning.boatOneRanking.entries()){
  summary.selected++;
  const key=row?.venue+':'+row?.race,original=evidence.get(key);
  const duplicate=chosen.has(key);chosen.add(key);
  const detail={rank:i+1,venue:row?.venue,race:row?.race,score:row?.score??null};
  if(i>=20||duplicate||!validId(row)||!original||row.method!=='boat_one_score_margin_v1'||row.verifiedProbability!==false||row.score!==original.score||row.capturedAt!==original.capturedAt||row.deadlineAt!==original.deadlineAt||JSON.stringify(row.predictedOrder)!==JSON.stringify(original.predictedOrder)||!validTime||time<Date.parse(original.capturedAt)||time>=Date.parse(original.deadlineAt)){
   summary.excluded++;summary.details.push({...detail,status:'ranking_time_or_evidence_unverified'});continue;
  }
  Object.assign(detail,{predictedOrder:original.predictedOrder,capturedAt:original.capturedAt,deadlineAt:original.deadlineAt});
  if(result?.date===date&&(result.exclusions?.[key]||results[key]?.refundStatus==='yes')){summary.excluded++;summary.details.push({...detail,status:'result_excluded'});continue;}
  const order=finish(key,row);
  if(!order){summary.pending++;summary.details.push({...detail,status:'result_unverified'});continue;}
  summary.matched++;if(order[0]===1)summary.wins++;else summary.losses++;
  const officialPayout=results[key]?.payouts?.length===1?results[key].payouts[0]:null;
   const payout=Number.isSafeInteger(officialPayout?.yen)&&officialPayout.yen>0&&officialPayout.combination===order.slice(0,3).join('-')?officialPayout.yen:null;
   summary.details.push({...detail,status:order[0]===1?'win':'loss',finishOrder:order,payout});
 }
 for(const [key,row] of evidence){
  if(chosen.has(key)||!validTime||time<Date.parse(row.capturedAt)||time>=Date.parse(row.deadlineAt))continue;
  summary.other.eligible++;const order=finish(key,row);
  if(order){summary.other.matched++;if(order[0]===1)summary.other.wins++;}
 }
 summary.winRate=summary.matched?summary.wins/summary.matched:null;
 summary.other.winRate=summary.other.matched?summary.other.wins/summary.other.matched:null;
 return {...summary,status:summary.selected?'available':'no_candidates',note:'Saved ranking and verified normal six-boat results only; missing or late evidence excluded, not losses. Observed rate is not a forecast probability.'};
}
// Read-only display of actual frozen G tickets; do not construct historical predictions after results.
async function boatOneSavedDisplay(date,audit,result,kv){
 const rows=(audit?.details||[]).slice(0,20),out=[];
 for(let i=0;i<rows.length;i+=6)out.push(...await Promise.all(rows.slice(i,i+6).map(async a=>{
  const verified=a.status==='win'||a.status==='loss',e=a.status==='result_excluded'&&result?.date===date?(result.exclusions?.[a.venue+':'+a.race]||result.records?.[a.venue+':'+a.race]):null,actual=verified?a.finishOrder.slice(0,3).join('-'):excludedDisplayOrder(e,date,a.venue,a.race);
  const p={rank:a.rank,venue:a.venue,race:a.race,deadlineAt:a.deadlineAt||null,predictedOrder:a.predictedOrder||[],status:verified?a.status:a.status==='result_excluded'?'excluded':'pending',actual,payout:verified&&Number.isSafeInteger(a.payout)?a.payout:null,main:[],upset:[],ticketStatus:a.status==='result_excluded'?'excluded':'pending'};
  if(!a.capturedAt||!a.deadlineAt||!kv)return p;
  try{
   const g=JSON.parse(await kv.get('research-g:v1:'+date+':'+a.venue+':'+a.race)||'null');
   if(g?.date!==date||g.venue!==a.venue||g.race!==a.race||g.morningCapturedAt!==a.capturedAt||g.deadlineAt!==a.deadlineAt||!(Date.parse(g.savedAt)>=Date.parse(a.capturedAt)&&Date.parse(g.savedAt)<Date.parse(a.deadlineAt)&&Date.parse(g.savedAt)<=Date.now())||!validFrozenResearchG(g.prediction))return p;
   p.main=g.prediction.main;p.upset=g.prediction.upset;
   if(verified&&result?.date===date&&result.records?.[a.venue+':'+a.race]?.refundStatus==='none'&&Date.now()>=Date.parse(a.deadlineAt))p.ticketStatus=p.main.some(t=>t.join('-')===actual)||p.upset.some(t=>t.join('-')===actual)?'hit':'miss';
   else if(p.ticketStatus!=='excluded'&&Date.now()<Date.parse(a.deadlineAt))p.ticketStatus='upcoming';
  }catch{}
  return p;
 })));
 return out;
}
function classifyDailyRaceCandidates(races) {
  if(!Array.isArray(races))return {main:[],upset:[],chaos:[],held:0};
  const categories={main:[],upset:[],chaos:[]};
  let held=0;
  const seen=new Set();
  for(const race of races){
    const key=String(race?.date)+':'+String(race?.venue)+':'+String(race?.race);
    const scores=race?.rankedScores;
    if(seen.has(key))continue;
    seen.add(key);
    if(!/^20[0-9]{6}$/.test(String(race?.date))||!Number.isInteger(race?.venue)||race.venue<1||race.venue>24||
      !Number.isInteger(race?.race)||race.race<1||race.race>12||
      race?.officialVerified!==true||race?.statsVerified!==true||
      !Array.isArray(scores)||scores.length!==6||new Set(scores.map(x=>x.boat)).size!==6||
      !scores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))){
      held++;continue;
    }
    const ordered=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
    const lead=ordered[0].score-ordered[1].score;
    const spread=ordered[0].score-ordered[5].score;
    const outer=Math.max(...ordered.filter(x=>x.boat>=4).map(x=>x.score));
    const inner=Math.max(...ordered.filter(x=>x.boat<=3).map(x=>x.score));
    // Persist the actual six-boat order before any result is known; never reconstruct later.
    // Morning-only, immutable candidate metrics. Retain the actual scoring input for
    // future audit of whether INNER racers were genuinely high scoring.
    // Do not reconstruct these metrics retrospectively from revised race pages.
    const innerRanked=ordered.filter(x=>x.boat<=3);
    const innerTopTwoCount=ordered.slice(0,2).filter(x=>x.boat<=3).length;
    const item={date:race.date,venue:race.venue,race:race.race,lead,spread,outerGap:outer-inner,...(race.rankingMethod?{rankingMethod:race.rankingMethod}:{}),
      capturedAt:race.capturedAt||null,
      deadlineAt:race.deadlineAt||null,
      rankedScores:ordered.map(x=>({boat:x.boat,score:x.score})),
      innerTopTwoCount,innerTopThreeCount:ordered.slice(0,3).filter(x=>x.boat<=3).length,
      innerTopScore:inner,outerTopScore:outer,
      innerTopTwoBoats:ordered.slice(0,2).filter(x=>x.boat<=3).map(x=>x.boat),
      status:'provisional_not_calibrated',predictedOrder:ordered.map(x=>x.boat)};
    const category=lead>=3&&ordered[0].boat<=3?'main':outer>=inner?'upset':'chaos';
    categories[category].push({...item,category,score:category==='main'?lead:category==='upset'?outer-inner:-spread});
  }
  for(const category of Object.keys(categories))
    categories[category].sort((a,b)=>b.score-a.score||a.venue-b.venue||a.race-b.race);
  return {main:categories.main.slice(0,20),upset:categories.upset.slice(0,20),chaos:categories.chaos.slice(0,20),held,categoryCandidateCounts:Object.fromEntries(Object.entries(categories).map(([k,rows])=>[k,rows.length])),
    method:'unvalidated_two_factor_screening',verifiedProbability:false};
}

function summarizeHistoricalOuterFollow(results) {
  if(!Array.isArray(results))return {verifiedRaces:0,eligibleRaces:0,followRaces:0,rate:null,ready:false};
  let verifiedRaces=0,eligibleRaces=0,followRaces=0;
  for(const result of results){
    const podium=result?.podium;
    if(result?.podiumVerified!==true||!Array.isArray(podium)||podium.length!==3||
      new Set(podium).size!==3||!podium.every(x=>Number.isInteger(x)&&x>=1&&x<=6))continue;
    verifiedRaces++;
    const winner=podium[0];
    if(winner>=6)continue;
    eligibleRaces++;
    if(podium[1]>winner||podium[2]>winner)followRaces++;
  }
  return {verifiedRaces,eligibleRaces,followRaces,rate:eligibleRaces?followRaces/eligibleRaces:null,
    ready:eligibleRaces>=30,definition:'winner_lower_boat_number_than_second_or_third'};
}

// Conservative, bounded beforeinfo adjustment. Only complete, six-boat verified exhibition
// records can affect the ranking; never infer unavailable measurements.
function applyVerifiedExhibitionAdjustment(baseScores, exhibition) {
  if(!Array.isArray(baseScores)||baseScores.length!==6||
     !baseScores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||
     new Set(baseScores.map(x=>x.boat)).size!==6||
     (exhibition?.verified!==true&&exhibition?.partialVerified!==true)||!Array.isArray(exhibition.rows))
    return {applied:false,rankedScores:baseScores,reason:'verified_exhibition_required'};
  const rows=exhibition.rows;
  const valid=baseScores.flatMap(x=>{
    const matches=rows.filter(y=>y?.boat===x.boat);
    return matches.length===1&&Number.isFinite(matches[0].exhibitionTime)&&matches[0].exhibitionTime>=5&&matches[0].exhibitionTime<=9?matches:[];
  });
  const excludedBoats=baseScores.filter(x=>!valid.some(y=>y.boat===x.boat)).map(x=>x.boat);
  if(valid.length<2)return {applied:false,rankedScores:baseScores,excludedBoats,reason:'insufficient_valid_exhibition_times'};
  const sorted=valid.slice().sort((a,b)=>a.exhibitionTime-b.exhibitionTime||a.boat-b.boat);
  const ranks=new Map(sorted.map((x,i)=>[x.boat,sorted.length-i]));
  return {applied:true,excludedBoats,rankedScores:baseScores.map(x=>({...x,score:x.score+(ranks.has(x.boat)?(ranks.get(x.boat)-(sorted.length+1)/2)*0.6:0)})),
    reason:null,method:'verified_exhibition_time_partial_rank_v2_unvalidated'};
}

// Start-exhibition timing and course are applied only when all six boats are
// uniquely verified. F/L starts are retained as observations, never scored as
// numerical timing. No course advantage is assumed without backtesting.
function applyVerifiedStartAdjustment(baseScores,start,verifiedStats=[]){
  if(!Array.isArray(baseScores)||baseScores.length!==6||
     !baseScores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score))||
     new Set(baseScores.map(x=>x.boat)).size!==6)
    return {applied:false,rankedScores:baseScores,reason:'six_verified_scores_required',averageSTSubstitutions:[]};
  const candidates=start?.verified===true&&Array.isArray(start.rows)?start.rows:[];
  const rows=baseScores.map(x=>{
    const matches=candidates.filter(y=>y?.boat===x.boat);
    return {boat:x.boat,startTiming:matches.length===1?matches[0].startTiming:null};
  });
  const stats=new Map(Array.isArray(verifiedStats)?verifiedStats.map(x=>[x.boat,x]):[]);
  const substitutions=[];
  const timed=[];
  const excludedBoats=[];
  for(const row of rows){
    let timing=row.startTiming;
    const avg=stats.get(row.boat)?.averageST;
    const validAvg=typeof avg==='number'&&Number.isFinite(avg)&&avg>=0&&avg<=0.5;
    const validTiming=typeof timing==='number'&&Number.isFinite(timing)&&timing>=0&&timing<=1;
    if(validAvg&&(!validTiming||timing>avg)){
      substitutions.push({boat:row.boat,original:timing,averageST:avg,reason:validTiming?'exhibition_slower_than_average':'invalid_or_missing_exhibition_st'});
      timing=avg;
    }else if(!validTiming){
      excludedBoats.push(row.boat);continue;
    }
    timed.push({boat:row.boat,timing});
  }
  if(timed.length<2)return {applied:false,rankedScores:baseScores,reason:'insufficient_valid_start_timings',averageSTSubstitutions:substitutions,excludedBoats};
  const sorted=timed.sort((a,b)=>a.timing-b.timing||a.boat-b.boat);
  const rank=new Map(sorted.map(x=>{const tied=sorted.map((y,i)=>y.timing===x.timing?sorted.length-i:null).filter(v=>v!==null);return [x.boat,tied.reduce((a,b)=>a+b,0)/tied.length];}));
  return {applied:true,excludedBoats,rankedScores:baseScores.map(x=>({...x,score:x.score+(rank.has(x.boat)?(rank.get(x.boat)-(sorted.length+1)/2)*0.3:0)})),
    reason:null,averageSTSubstitutions:substitutions,method:'verified_faster_exhibition_or_average_st_v2_unvalidated'};
}

function rankServerYellowTrifectaCandidates(rows,bonus=0,start=null,boatPenalty=0,rank4Boost=0){
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x.boat)).size!==6||!rows.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))return {main:[],upset:[],ready:false};
 const scores=new Map(rows.map(x=>[x.boat,x.score])),comb=[];
 const orderedScores=rows.slice().sort((x,y)=>y.score-x.score||x.boat-y.boat),rank4Boat=orderedScores[2].score-orderedScores[3].score<=3?orderedScores[3].boat:null;
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
  if(a===b||a===c||b===c)continue;
  comb.push({boats:[a,b,c],strength:(scores.get(a)+(a===1?bonus:0))*.56+scores.get(b)*.29+scores.get(c)*.15-boatPenalty*(a===6?2:a===5?1:0)+(c===rank4Boat?rank4Boost:0)});
 }
 // Experimental conditional placement adjustment; verified exhibition course only.
 const courseRows=start?.rows;
 if(!start?.assumedCourse&&start?.verified===true&&Array.isArray(courseRows)&&courseRows.length===6&&new Set(courseRows.map(x=>x.boat)).size===6&&new Set(courseRows.map(x=>x.course)).size===6&&courseRows.every(x=>scores.has(x.boat)&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)&&courseRows.some(x=>x.boat===1&&x.course===1)){
  const ordered=courseRows.slice().sort((a,b)=>a.course-b.course);
  const outer=rows.filter(x=>x.boat!==1).sort((a,b)=>b.score-a.score||a.boat-b.boat);
  const high=[[6,2,10],[5,5,16],[2,4,13],[3,3,20],[1,3,13]];
  const low=[[5,5,21],[6,2,15],[3,5,18],[0,1,11],[0,1,18]];
  const adjustment=(boat,pos)=>{
   const i=ordered.findIndex(x=>x.boat===boat);
   if(i<1)return 0;
   const higher=scores.get(boat)>scores.get(ordered[i-1].boat);
   const sample=(higher?high:low)[i-1];
   const rate=(sample[pos]+3)/(sample[2]+15);
   const top=outer[0].boat===boat&&outer[0].score>outer[1].score;
   return 4*(rate-.2)+(top?.5:0);
  };
  for(const x of comb)if(x.boats[0]===1)x.strength+=adjustment(x.boats[1],0)+adjustment(x.boats[2],1);
 }
 comb.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
 const main=comb.slice(0,10).map(x=>x.boats);
 const sr=start?.rows;
 let kadoCandidate=null,kadoAdded=false,kadoStatus='course_unverified',kadoBoat=null,kadoFollower=null,kadoCandidates=[];
 if(start?.verified===true&&Array.isArray(sr)&&sr.length===6&&new Set(sr.map(x=>x.boat)).size===6&&new Set(sr.map(x=>x.course)).size===6&&sr.every(x=>scores.has(x.boat)&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6)){
  const ordered=sr.slice().sort((a,b)=>a.course-b.course);
  const styles=ordered.map(x=>x.startStyleVerified===true&&['S','D'].includes(x.startStyle)?x.startStyle:null);
  const verifiedStyles=styles.every(Boolean);
  const possible=Array.from({length:7},(_,i)=>i).filter(n=>styles.every((v,i)=>v===null||v===(i<n?'S':'D')));
  const boundaries=possible.filter(n=>n>0&&n<6).map(n=>n+1);
  let kadoCourse=0;
  if(!possible.length)kadoStatus='conflicting_styles';
  else if(verifiedStyles){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'verified':'no_kado';}
  else if(possible.length===1){kadoCourse=boundaries[0]||0;kadoStatus=kadoCourse?'inferred_partial':'inferred_no_kado';}
  else if(boundaries.length){kadoCourse=boundaries.slice().sort((a,b)=>Math.abs(a-4)-Math.abs(b-4)||a-b)[0];kadoStatus=styles.some(Boolean)?'provisional_partial':'provisional_course4';}
  else kadoStatus='inferred_no_kado';
  const kado=ordered.find(x=>x.course===kadoCourse)?.boat;
  const follower=kadoCourse?ordered.find(x=>x.course===kadoCourse+1)?.boat:null;
  kadoBoat=kado??null;kadoFollower=follower??null;
  const inner=ordered.filter(x=>x.course<kadoCourse).map(x=>scores.get(x.boat));
  if(kado&&follower&&inner.length&&scores.get(kado)>=inner.reduce((a,b)=>a+b,0)/inner.length){
   const candidates=[0,1].map(position=>comb.find(x=>x.boats[position]===kado&&x.boats.indexOf(follower)>position)).filter(Boolean);
   kadoCandidate=candidates[0]?.boats||null;kadoCandidates=candidates.map(x=>x.boats);
   const protectedKeys=new Set(candidates.map(x=>x.boats.join('-')));
   for(const candidate of candidates){
    if(main.some(x=>x.join('-')===candidate.boats.join('-')))continue;
    const replace=main.map(x=>x.join('-')).findLastIndex(key=>!protectedKeys.has(key));
    if(replace>=0){main[replace]=candidate.boats;kadoAdded=true;}
   }
  }
 }
 const used=new Set(main.map(x=>x.join('-')));
 const firstPlaceOrder=[1,2,3,4,5,6].sort((a,b)=>(scores.get(b)+(b===1?bonus:0))-(scores.get(a)+(a===1?bonus:0))||a-b);
 const highestScore=Math.max(...scores.values());
 const upset=comb.filter(x=>scores.get(x.boats[0])<highestScore&&x.boats.slice(1).some(b=>scores.get(b)===highestScore)&&!used.has(x.boats.join('-'))).slice(0,4).map(x=>x.boats);
 let tiedUpset=false;
 if(upset.length<4&&rows.filter(x=>x.score===highestScore).length>1){
  const all=new Set([...main,...upset].map(x=>x.join('-')));
  for(const x of comb){if(upset.length>=4)break;if(all.has(x.boats.join('-'))||!x.boats.slice(1).some(b=>scores.get(b)===highestScore))continue;upset.push(x.boats);all.add(x.boats.join('-'));tiedUpset=true;}
 }
 return {main,upset,rank11to20:comb.slice(10,20).map(x=>x.boats),firstPlaceBonus:bonus,ready:main.length===10&&upset.length===4,predictionVersion:'yellow_10_4_kado_follow_v9',firstPlaceOrder,kadoCandidate,kadoAdded,kadoStatus,kadoBoat,kadoFollower,kadoCandidates,tiedUpset};
}


function rankTrifectaCandidates(rankedScores, bonus=18) {
  if(!Array.isArray(rankedScores)||rankedScores.length!==6||new Set(rankedScores.map(x=>x.boat)).size!==6||
    !rankedScores.every(x=>Number.isInteger(x.boat)&&x.boat>=1&&x.boat<=6&&Number.isFinite(x.score)))
    return {ready:false,main:[],upset:[],reason:'six_verified_scores_required'};
  const scores=new Map(rankedScores.map(x=>[x.boat,x.score]));
  const combinations=[];
  for(let first=1;first<=6;first++)for(let second=1;second<=6;second++)for(let third=1;third<=6;third++){
    if(first===second||first===third||second===third)continue;
    const strength=(scores.get(first)+(first===1?bonus:0))*0.56+scores.get(second)*0.29+scores.get(third)*0.15;
    combinations.push({boats:[first,second,third],strength});
  }
  const ordered=combinations.sort((a,b)=>b.strength-a.strength||a.boats.join('').localeCompare(b.boats.join('')));
  const main=ordered.slice(0,6).map(x=>x.boats);
  const used=new Set(main.map(x=>x.join('-')));
  const top=[1,2,3,4,5,6].sort((a,b)=>(scores.get(b)+(b===1?bonus:0))-(scores.get(a)+(a===1?bonus:0))||a-b)[0];
  const upset=ordered.filter(x=>(bonus===0?x.boats[0]>=4:x.boats[0]!==top)&&!used.has(x.boats.join('-'))).slice(0,6).map(x=>x.boats);
  return {ready:main.length===6&&upset.length===6,main,upset,reason:null,method:bonus===0?'two_factor_heuristic_unvalidated':'boat_one_first_bonus18_v1',firstPlaceBonus:bonus,predictionVersion:bonus===0?'legacy_v1':'boat_one_first_bonus18_v1',firstPlaceOrder:[1,2,3,4,5,6].sort((a,b)=>(scores.get(b)+(b===1?bonus:0))-(scores.get(a)+(a===1?bonus:0))||a-b)};
}


function parseOfficialResultIdentities(html,order){
 const clean=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim();
 const candidates=[];
 for(const [table] of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>clean(x[1])));
  const h=rows.findIndex(x=>x.some(v=>v==='着'||v==='着順')&&x.some(v=>v==='枠'||v==='艇番')&&x.some(v=>['ボートレーサー','選手','選手名','登録番号','登番'].includes(v)));
  if(h<0)continue;
  const headers=rows[h],rank=headers.findIndex(v=>v==='着'||v==='着順'),boat=headers.findIndex(v=>v==='枠'||v==='艇番'),id=headers.findIndex(v=>['ボートレーサー','選手','選手名','登録番号','登番'].includes(v));
  const entries=rows.slice(h+1).filter(x=>/^[1-6]$/.test(x[boat])).map(x=>({boat:Number(x[boat]),rank:Number(x[rank]),racerId:(x[id]||'').match(/^(\d{4})(?:\s|$)/)?.[1]??null}));
  if(entries.length===6&&new Set(entries.map(x=>x.boat)).size===6&&new Set(entries.map(x=>x.racerId)).size===6&&entries.every(x=>x.racerId&&Number.isInteger(x.rank)&&order[x.rank-1]===x.boat))candidates.push(entries.map(({boat,racerId})=>({boat,racerId})).sort((a,b)=>a.boat-b.boat));
 }
 return candidates.length===1?candidates[0]:null;
}
function parseOfficialRaceTraits(html,winner){
 const clean=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim();
 const methods=['逃げ','差し','まくり','まくり差し','抜き','恵まれ'];
 const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]);
 const candidates=[];
 for(const table of tables){
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>clean(m[1]));
  if(!rows.some(x=>x==='スタート情報'))continue;
  const entries=[];let method=null,invalid=false;
  for(const text of rows){
   if(text==='スタート情報'||!text)continue;
   const m=text.match(/^([1-6])\s+(\.\d{2}|0\.\d{2})(?:\s+(逃げ|差し|まくり|まくり差し|抜き|恵まれ))?$/);
   if(!m){invalid=true;break;}
   const boat=Number(m[1]),st=Number(m[2]);if(m[3]){if(boat!==winner||method){invalid=true;break;}method=m[3];}
   entries.push({boat,course:entries.length+1,st});
  }
  if(!invalid&&entries.length===6&&new Set(entries.map(x=>x.boat)).size===6)candidates.push({entries,method});
 }
 const methodCandidates=[];
 // Accept explicitly labelled result tables with a separate heading or header cell.
 for(const table of tables){
  const header=table.match(/<th\b[^>]*>([\s\S]*?)<\/th>/i);
  if(!header||clean(header[1])!=='スタート情報')continue;
  const cells=[...table.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>clean(m[1]));
  const entries=[];let method=null;
  for(const cell of cells){
   const m=cell.match(/^([1-6])\s+(\.\d{2}|0\.\d{2})(?:\s+(逃げ|差し|まくり|まくり差し|抜き|恵まれ))?$/);
   if(!m)continue;
   if(m[3]&&Number(m[1])!==winner){entries.length=0;break;}
   if(m[3])method=m[3];
   entries.push({boat:Number(m[1]),course:entries.length+1,st:Number(m[2])});
  }
  if(entries.length===6&&new Set(entries.map(x=>x.boat)).size===6)candidates.push({entries,method});
 }
 for(const table of tables){const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>clean(m[1]));for(let i=0;i<rows.length-1;i++)if(rows[i]==='決まり手'&&methods.includes(rows[i+1]))methodCandidates.push(rows[i+1]);}
 const distinct=[...new Map(candidates.map(x=>[JSON.stringify(x.entries),x])).values()];
 const entry=distinct.length===1?distinct[0]:null;
 for(const table of tables){
  const cells=[...table.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>clean(m[1]));
  for(let i=0;i<cells.length-1;i++)if(cells[i]==='決まり手'&&methods.includes(cells[i+1]))methodCandidates.push(cells[i+1]);
 }
 const known=[...new Set([...methodCandidates,...(entry?.method?[entry.method]:[])])];
 return {verified:!!entry,rows:entry?.entries??[],kimarite:known.length===1?known[0]:null};
}
// Display only; excluded results remain excluded from all aggregates.
function excludedDisplayOrder(row,date,venue,race){
 if(row?.date!==date||row.venue!==venue||row.race!==race)return null;
 const valid=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
 const full=row.finishOrder;
 if(Array.isArray(full)&&full.length===6&&new Set(full).size===6&&full.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return full.slice(0,3).join('-');
 if(valid(row.displayPodium))return row.displayPodium.join('-');
 const p=row.payouts?.length===1?row.payouts[0]:null;
 const a=typeof p?.combination==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(p.combination)?p.combination.split('-').map(Number):null;
 return valid(a)&&Number.isSafeInteger(p.yen)&&p.yen>0?a.join('-'):null;
}
function parseOfficialFinishOrder(html) {
  const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]);
  const clean=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,' ').trim().normalize('NFKC');
  const diagnostics={candidateTables:0,parsedRows:0,nonNumericRanks:0};
  for(const table of tables){
    const trs=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>m[1]);
    const rows=trs.map(tr=>[...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>clean(m[1]))).filter(c=>c.length>=2);
    const headers=rows.find(c=>c.some(x=>x==='着'||x==='着順')&&c.some(x=>x==='枠'||x==='艇番'));
    if(!headers)continue;
    diagnostics.candidateTables++;
    const rankIndex=headers.findIndex(x=>x==='着'||x==='着順'),boatIndex=headers.findIndex(x=>x==='枠'||x==='艇番');
    const found=rows.slice(rows.indexOf(headers)+1).map(c=>({rank:c[rankIndex],boat:c[boatIndex]})).filter(x=>/^[1-6]$/.test(x.boat));
    diagnostics.parsedRows=Math.max(diagnostics.parsedRows,found.length);
    diagnostics.nonNumericRanks=Math.max(diagnostics.nonNumericRanks,found.filter(x=>!/^[1-6]$/.test(x.rank)).length);
    const numeric=found.filter(x=>/^[1-6]$/.test(x.rank)).map(x=>({rank:Number(x.rank),boat:Number(x.boat)}));
    const ranks=new Set(numeric.map(x=>x.rank)),boats=new Set(numeric.map(x=>x.boat));
    const nonFinish=found.filter(x=>!/^[1-6]$/.test(x.rank));
    const recognized=/^(?:転|落|F|L|欠|失|妨|不|転覆|落水|フライング|出遅れ|欠場|失格|妨害失格)$/;
    if(found.length===6&&new Set(found.map(x=>x.boat)).size===6&&nonFinish.length>0&&numeric.length>0&&ranks.size===numeric.length&&numeric.every(x=>x.rank<=numeric.length)&&nonFinish.every(x=>recognized.test(x.rank))){
      return {verified:false,finishOrder:[],podiumVerified:false,podium:[],displayPodium:numeric.length>=3?numeric.slice().sort((a,b)=>a.rank-b.rank).slice(0,3).map(x=>x.boat):null,reason:'official_nonfinish_excluded',excludedBoats:nonFinish.map(x=>({boat:Number(x.boat),status:x.rank})),parserDiagnostics:diagnostics};
    }
    if(found.length!==6||numeric.length!==6||ranks.size!==6||boats.size!==6)continue;
    numeric.sort((x,y)=>x.rank-y.rank);
    return {verified:true,finishOrder:numeric.map(x=>x.boat),podiumVerified:true,podium:numeric.slice(0,3).map(x=>x.boat),reason:null,parserDiagnostics:diagnostics};
  }
  return {verified:false,finishOrder:[],podiumVerified:false,podium:[],reason:diagnostics.candidateTables?'result_rows_incomplete_or_nonstandard':'result_table_missing',parserDiagnostics:diagnostics};
}

// Normalize harmless typography differences only; never infer a racer from a partial name.
function normalizeLast50RacerName(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\s\u00a0\u200b-\u200d\u3000・･]/g, '')
    .replace(/(?:&nbsp;|&#160;|&#xA0;)/gi, '');
}
function last50RacerNamesMatch(officialName, heatmapName) {
  const official = normalizeLast50RacerName(officialName);
  const heatmap = normalizeLast50RacerName(heatmapName);
  // Makulabo can shorten a given name by one character (e.g. 船岡洋一郎 -> 船岡洋一).
  // Accept a four-character or longer prefix within the SAME numbered boat; retain existing 3-to-4 matching.
  return !!official && !!heatmap && (official === heatmap || (heatmap.length >= 4 && official.startsWith(heatmap)) || (heatmap.length === 3 && official.length === 4 && official.startsWith(heatmap)));
}
function parseLast50Heatmap(html) {
  const section = html.split(/枠番別ヒートマップ/)[1];
  if (!section) return {verified:false,rows:[],reason:'heading_missing'};
  const table = section.match(/<table\b[^>]*>[\s\S]*?<\/table>/i);
  if (!table) return {verified:false,rows:[],reason:'table_missing'};
  const rejectedRows = [];
  const rows = [...table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => {
    const cells = [...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
      .map(c => c[1].replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').trim());
    if (cells.length < 10 || !/^[1-6]$/.test(cells[0])) return null;
    const counts = cells.slice(2,8).map(v => (v === '' || /^[—–－−-]$/.test(v)) ? 0 : (/^\d+$/.test(v) ? Number(v) : NaN));
    const runs = /^\d+$/.test(cells[8]) ? Number(cells[8]) : NaN;
    const avg = Number(cells[9]);
    const weighted = counts.reduce((sum,n,i) => sum + n*(i+1),0);
    const countSum=counts.reduce((a,b)=>a+b,0);
    const reason=!cells[1]?'missing_name':!counts.every(Number.isInteger)?'invalid_finish_counts':!Number.isInteger(runs)||runs<1||runs>50?'invalid_run_count':countSum!==runs?'run_count_mismatch':!Number.isFinite(avg)?'invalid_average':Math.abs(weighted/runs-avg)>0.011?'average_mismatch':null;
    if(reason){rejectedRows.push({boat:Number(cells[0]),reason,rawRuns:cells[8].slice(0,30),rawAverage:cells[9].slice(0,30),runs:Number.isFinite(runs)?runs:null,countSum:Number.isFinite(countSum)?countSum:null,average:Number.isFinite(avg)?avg:null,calculatedAverage:runs>0&&Number.isFinite(weighted)?Number((weighted/runs).toFixed(3)):null,invalidCountCells:cells.slice(2,8).map((value,index)=>({finish:index+1,value})).filter(x=>x.value!==''&&!/^\d+$/.test(x.value)).map(x=>({finish:x.finish,value:x.value.slice(0,20)}))});return null;}
    return {boat:Number(cells[0]),name:cells[1],counts,runs,average:avg};
  }).filter(Boolean);
  const verified = rows.length===6 && new Set(rows.map(r=>r.boat)).size===6 &&
    new Set(rows.map(r=>normalizeLast50RacerName(r.name))).size===6;
  return {verified,rows,reason:verified?null:'incomplete_or_inconsistent_table',diagnostics:{tableRowCount:[...table[0].matchAll(/<tr\b/gi)].length,validRowCount:rows.length,boatsFound:rows.map(r=>r.boat),nameLengths:rows.map(r=>normalizeLast50RacerName(r.name).length),rejectedRows}};
}

function verifyHeatmapBoats(html, officialRacers) {
  const rows = extractHeatmapRows(html);
  if (!officialRacers?.verified) return [];

  return officialRacers.racers.map(racer => {
    const normalize = name =>
      String(name ?? "").replace(/\s/g, "");

    const row = rows.find(
      r => normalize(r.name) === normalize(racer.name)
    );

    return {
      boat: racer.boat,
      name: racer.name,
      counts: row?.counts ?? null,
      verified: !!row &&
row.boat === racer.boat &&
        rows.filter(candidate => String(candidate.name).replace(/\s/g, "") === normalize(racer.name)).length === 1 &&
        Array.isArray(row.counts) &&
        row.counts.length === 6 &&
row.counts.every(n => Number.isInteger(n) && n >= 0) &&
row.counts.reduce((sum, n) => sum + n, 0) === row.runs
    };
  });
}


function extractOfficialWeather(html) {
  const plain=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
  const section=plain.match(/水面気象情報([\s\S]{0,350})/);
  if(!section)return {verified:false,reason:'weather_section_missing'};
  const text=section[1];
  const number=(label,unit)=>{
    const m=text.match(new RegExp(label+'\\s*([+-]?\\d+(?:\\.\\d+)?)\\s*'+unit));
    return m?Number(m[1]):null;
  };
  const windSpeed=number('風速','m'),waveHeight=number('波高','cm');
  const airTemperature=number('気温','℃'),waterTemperature=number('水温','℃');
  const directionMatch=text.match(/風向\s*[:：]?\s*(北北東|東北東|東南東|南南東|南南西|西南西|西北西|北北西|北東|南東|南西|北西|北|東|南|西|無風)(?=\s|風速|波高|[、,。]|$)/);
  // Some official weather pages expose direction as image alt/title rather than text.
  // Accept only an explicit cardinal direction in the weather section; never infer from an icon.
  const weatherHtml=html.match(/水面気象情報[\s\S]{0,6000}/)?.[0]||'';
  const cardinal='北北東|東北東|東南東|南南東|南南西|西南西|西北西|北北西|北東|南東|南西|北西|北|東|南|西|無風';
  const imageLabels=[...weatherHtml.matchAll(/<(?:img|span)\b[^>]*>/gi)]
    .flatMap(m=>[...m[0].matchAll(/(?:alt|title|aria-label)\s*=\s*["']([^"']+)["']/gi)].map(a=>a[1]));
  const imageDirections=imageLabels.flatMap(label=>{
    const match=label.match(new RegExp('(?:風向\\s*[:：]?\\s*)?('+cardinal+')(?:の風|風向)?$'));
    return match?[match[1]]:[];
  });
  const windDirection=directionMatch?directionMatch[1]:(new Set(imageDirections).size===1?imageDirections[0]:null);
  // Record only wind-related markup identifiers, not arbitrary upstream HTML.
  const windIconEvidence=[...weatherHtml.matchAll(/<(?:div|span|i|img)\b[^>]*>/gi)]
    .flatMap(m=>[...m[0].matchAll(/\b(?:class|src|data-direction|data-wind-direction)\s*=\s*["']([^"']+)["']/gi)]
      .map(x=>x[1]).filter(x=>/wind|direction/i.test(x)))
    .map(x=>x.slice(0,160)).filter((x,i,a)=>a.indexOf(x)===i).slice(0,12);
  // Inspect the weather direction element and its immediate descendants without
  // logging the full upstream page. This is diagnostic evidence, not a direction.
  const windDirectionMarkup=(()=>{
    const at=weatherHtml.search(/class\s*=\s*["'][^"']*\bis-windDirection\b[^"']*["']/i);
    if(at<0)return null;
    const start=weatherHtml.lastIndexOf('<',at);
    if(start<0)return null;
    return weatherHtml.slice(start,start+550).replace(/\s+/g,' ').slice(0,550);
  })();
  const windIconCodes=[...new Set([...(windDirectionMarkup||'').matchAll(/\bis-wind(\d{1,2})\b/g)].map(m=>Number(m[1])))];
  const windIconCode=windIconCodes.length===1?windIconCodes[0]:null;
  // Screen-relative arrow rotation; not a geographic wind bearing.
  const windArrowDegrees=Number.isInteger(windIconCode)&&windIconCode>=1&&windIconCode<=16?(windIconCode-1)*22.5:null;
  const directionNearby=text.match(/風向[\s\S]{0,75}/);
  const directionDiagnostic=windDirection?null:(directionNearby?'wind_direction_label_without_cardinal_text':'wind_direction_label_absent_or_icon_only');
  const verified=windSpeed!==null&&windSpeed>=0&&windSpeed<=60&&
    waveHeight!==null&&waveHeight>=0&&waveHeight<=500;
  return {verified,windSpeed:verified?windSpeed:null,waveHeight:verified?waveHeight:null,
    airTemperature:airTemperature!==null&&airTemperature>=-30&&airTemperature<=50?airTemperature:null,
    waterTemperature:waterTemperature!==null&&waterTemperature>=-5&&waterTemperature<=45?waterTemperature:null,
    windDirection:verified?windDirection:null,windDirectionVerified:verified&&windDirection!==null,windIconEvidence,windDirectionMarkup,windIconCode,windArrowDegrees,windArrowVerified:false,reason:directionDiagnostic};
}

function extractOfficialStartExhibition(html) {
  const table=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)]
    .map(m=>m[0]).find(t=>/スタート展示/.test(t));
  if (!table) return {verified:false,rows:[],candidateCount:0};
  const candidates=[];
  for(const [,row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const text=row.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
    const match=text.match(/^([1-6])\s+(?:(S|D|スロー|ダッシュ)\s+)?([FfLl]?\s*\.?\d{1,2})$/);
    if(!match) continue;
    const boat=Number(match[1]),stText=match[3].replace(/\s/g,'');
    const st=stText.startsWith('F')||stText.startsWith('L') ? stText.toUpperCase() : Number(stText);
    if(typeof st==='number' && (st<0 || st>1)) continue;
    const style=match[2]==='S'||match[2]==='スロー'?'S':match[2]==='D'||match[2]==='ダッシュ'?'D':null;
    candidates.push({boat,course:candidates.length+1,startTiming:st,startStyle:style,startStyleVerified:style!==null});
  }
  const verified=candidates.length===6 && new Set(candidates.map(x=>x.boat)).size===6;
  return {verified,rows:verified?candidates:[],candidateCount:candidates.length};
}

function extractGamagoriStartExhibition(html){
  const rows=[];
  for(const [,row] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1].replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').trim().normalize('NFKC'));
    if(cells.length!==7||! /^[1-6]$/.test(cells[0])||! /^[1-6]$/.test(cells[1])||! /^[SD]$/.test(cells[4])||! /^[FL]?\.\d{2}$/.test(cells[6]))continue;
    rows.push({course:Number(cells[0]),boat:Number(cells[1]),startTiming:/^[FL]/.test(cells[6])?cells[6]:Number(cells[6]),startStyle:cells[4],startStyleVerified:true});
  }
  const verified=rows.length===6&&new Set(rows.map(x=>x.boat)).size===6&&new Set(rows.map(x=>x.course)).size===6;
  return {verified,rows:verified?rows.sort((a,b)=>a.course-b.course):[],candidateCount:rows.length};
}
async function enrichGamagoriStart(date,venue,race,start){
  if(Number(venue)!==7||!/^20\d{6}$/.test(date)||!Number.isInteger(Number(race))||Number(race)<1||Number(race)>12||!start?.verified||start.rows.every(x=>x.startStyleVerified))return start;
  const source='https://www.gamagori-kyotei.com/asp/gamagori/sp/kyogi/kyogihtml/recomend/recomend'+date+'07'+String(race).padStart(2,'0')+'.htm';
  try{
    const response=await fetch(source,{signal:AbortSignal.timeout(4000)});
    if(!response.ok)return start;
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength>1000000)return start;
    const parsed=extractGamagoriStartExhibition(new TextDecoder('shift_jis').decode(bytes));
    if(!parsed.verified||!start.rows.every(x=>parsed.rows.some(y=>y.boat===x.boat&&y.course===x.course&&y.startTiming===x.startTiming)))return start;
    return {...start,rows:start.rows.map(x=>({...x,startStyle:parsed.rows.find(y=>y.boat===x.boat).startStyle,startStyleVerified:true,startStyleSource:source}))};
  }catch{return start;}
}
function combineExhibitionRows(exhibition,start){
  return Array.from({length:6},(_,i)=>{
    const boat=i+1;
    const e=exhibition?.rows?.find(x=>x.boat===boat);
    const t=start?.verified===true?start.rows.find(x=>x.boat===boat):null;
    return {boat,name:e?.name??null,exhibitionCourse:t?.course??null,exhibitionST:t?.startTiming??null,exhibitionTime:e?.exhibitionTime??null,tilt:e?.tilt??null,startStyle:t?.startStyleVerified===true?t.startStyle:null,startStyleVerified:t?.startStyleVerified===true};
  });
}
function extractOfficialExhibition(html) {
  const table=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)]
    .map(m=>m[0]).find(t=>/展示\s*タイム/.test(t.replace(/<[^>]*>/g,' ')) && /チルト/.test(t));
  if (!table) return {verified:false,rows:[]};
  const rows=[];
  for (const [,row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(m=>m[1].replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim());
    if(cells.length<6 || !/^[1-6]$/.test(cells[0])) continue;
    const boat=Number(cells[0]),name=cells[2];
    const time=/^\d\.\d{2}$/.test(cells[4])?Number(cells[4]):null;
    const tilt=/^-?\d+(?:\.\d+)?$/.test(cells[5])?Number(cells[5]):null;
    if(!name) continue;
    rows.push({boat,name,exhibitionTime:time!==null&&time>=5&&time<=9?time:null,tilt:tilt!==null&&tilt>=-2&&tilt<=3?tilt:null});
  }
  const unique=rows.filter(x=>rows.filter(y=>y.boat===x.boat).length===1).sort((a,b)=>a.boat-b.boat);
  const verified=unique.length===6&&unique.every(x=>x.exhibitionTime!==null&&x.tilt!==null);
  return {verified,partialVerified:unique.some(x=>x.exhibitionTime!==null),rows:unique,candidateCount:unique.length};
}

function extractOfficialBoatStats(html) {
  const results = [];
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  for (const [, row] of rows) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());
    if (cells.length < 8) continue;
    const boat = /^[１-６]$/.test(cells[0]) ? cells[0].charCodeAt(0)-'１'.charCodeAt(0)+1 : (/^[1-6]$/.test(cells[0]) ? Number(cells[0]) : null);
    if (!boat) continue;
    const ids=[...new Set([...row.matchAll(/toban=(\d{4})/g)].map(m=>m[1]))];
    if (ids.length !== 1 || !cells[2].includes(ids[0])) continue;
    const triple = value => {
      const m=value.match(/^(\d{1,2}\.\d{2})\s+(\d{1,3}\.\d{2})\s+(\d{1,3}\.\d{2})$/);
      if (!m) return null;
      const numbers=m.slice(1).map(Number);
      return numbers[0]<=10 && numbers[1]<=100 && numbers[2]<=100 ?
        {winRate:numbers[0],secondPlaceRate:numbers[1],thirdPlaceRate:numbers[2]} : null;
    };
    const equipment=value=>{
      const m=value.match(/^(\d{1,3})\s+(\d{1,3}\.\d{2})\s+(\d{1,3}\.\d{2})$/);
      if (!m || Number(m[2])>100 || Number(m[3])>100) return null;
      return {number:Number(m[1]),secondPlaceRate:Number(m[2]),thirdPlaceRate:Number(m[3])};
    };
    const nationwide=triple(cells[4]), local=triple(cells[5]), motor=equipment(cells[6]), hull=equipment(cells[7]);
    if (!nationwide || !local || !motor || !hull) continue;
    // Official racelist commonly shows F/L counts and average ST in one
    // column without a repeated "平均ST" label on each racer row.
    // Accept only an explicit label OR a tightly structured F/L + ST cell.
    // Never take a free-floating decimal from the racer name or win-rate cells.
    const stCell=cells[3].normalize('NFKC').replace(/\s+/g,' ').trim();
    const labelled=[...stCell.matchAll(/平均\s*S\s*T\s*[:：]?\s*(0?\.\d{2})/gi)];
    // HTML text extraction can collapse adjacent F/L and ST elements into
    // "F0L00.14". Anchor the full cell and require both F and L counts.
    const compact=stCell.replace(/\s+/g,'');
    const structured=compact.match(/^(?:F\d{1,2}L\d{1,2}|L\d{1,2}F\d{1,2})(0?\.\d{2})$/i);
    const extracted=labelled.length===1?labelled[0][1]:(labelled.length===0&&structured?structured[1]:null);
    const averageST=extracted!==null&&Number(extracted)>=0&&Number(extracted)<=0.5?
      Number(extracted):null;
    results.push({boat,racerId:ids[0],nationwide,local,motor,hull,averageST,averageSTParseDiagnostic:averageST===null?stCell.slice(0,100):null});
  }
  const verified=results.length===6 && new Set(results.map(x=>x.boat)).size===6 &&
    new Set(results.map(x=>x.racerId)).size===6;
  return {verified,rows:verified?results.sort((a,b)=>a.boat-b.boat):[],candidateCount:results.length};
}

function extractOfficialBoatRows(html) {
  // The official site repeats the same racer profile link within each
  // four-row boat group. Deduplicate IDs, never infer boats by link order.
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const candidates = [];
  for (const [, row] of rows) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
    if (cells.length < 2) continue;
    const first = cells[0].replace(/<[^>]*>/g, ' ').replace(/\s+/g, '').trim();
    const boat = /^[１-６]$/.test(first) ? first.charCodeAt(0) - '１'.charCodeAt(0) + 1 :
      (/^[1-6]$/.test(first) ? Number(first) : null);
    if (!boat) continue;
    const links = [...row.matchAll(/<a\b[^>]*href=["']([^"']*racersearch\/profile[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    const ids = [...new Set(links.map(link => {
      try { return new URL(link[1], 'https://www.boatrace.jp').searchParams.get('toban'); }
      catch { return null; }
    }).filter(id => /^\d{4}$/.test(id || '')))];
    if (ids.length !== 1) continue;
    const racerId = ids[0];
    const cellText = cells[2]?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || '';
    const embeddedId = new RegExp('(?:^|\\s)' + racerId + '(?:\\s|/)').test(cellText);
    const profileName = links.map(link => link[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).find(Boolean);
    const name = embeddedId
      ? cellText.replace(new RegExp('^.*?' + racerId + '\\s*/\\s*[A-Z][12]?\\s*'), '')
        .split(/\s+(?:北海道|青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|東京|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜|静岡|愛知|三重|滋賀|京都|大阪|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄)\s*[/／]/)[0].trim()
      : (cells.length === 2 ? profileName : '');
    if (!name || (embeddedId && name === cellText)) continue;
    candidates.push({boat, racerId, name});
  }
  const verified = candidates.length === 6 &&
    new Set(candidates.map(r => r.boat)).size === 6 &&
    new Set(candidates.map(r => r.racerId)).size === 6;
  return {verified, racers: verified ? candidates.sort((a,b) => a.boat-b.boat) : [],
    candidateCount: candidates.length};
}

// Per-isolate cache: only fully verified official six-boat statistics.
const verifiedRacersCache=new Map();
function verifiedRacersCacheKey(date,venue,race){return String(date)+':'+Number(venue)+':'+Number(race);}
function getCachedVerifiedRacers(date,venue,race){
 const key=verifiedRacersCacheKey(date,venue,race),entry=verifiedRacersCache.get(key);
 if(!entry)return null;
 const now=Date.now(),deadline=Date.parse(entry.data?.deadlineAt||'');
 if(now-entry.savedAt>120000||now<entry.savedAt||(String(date)===jstDateFromUtc(new Date(now))&&(!Number.isFinite(deadline)||now>=deadline-15*60000))){verifiedRacersCache.delete(key);return null;}
 return entry.data;
}
function saveCachedVerifiedRacers(date,venue,race,data){
 if(data?.verified!==true||data?.statsVerified!==true||data.racers?.length!==6||data.statsByBoat?.length!==6)return;
 if(verifiedRacersCache.size>=30)verifiedRacersCache.delete(verifiedRacersCache.keys().next().value);
 verifiedRacersCache.set(verifiedRacersCacheKey(date,venue,race),{savedAt:Date.now(),data});
}
async function fetchOfficialRacers(date, venue, race, options={}) {
  if(options.forceRefresh)verifiedRacersCache.delete(verifiedRacersCacheKey(date,venue,race));
  const cached=options.forceRefresh?null:getCachedVerifiedRacers(date,venue,race);
  if(cached)return cached;
  // Reuse completed verified data only, never an in-flight promise from another Worker request.
  return fetchOfficialRacersUncached(date,venue,race,options);
}
async function fetchOfficialRacersUncached(date,venue,race,options={}){
  const url = new URL(
    "https://www.boatrace.jp/owpc/pc/race/racelist"
  );

  url.searchParams.set("rno", String(Number(race)));
  url.searchParams.set("jcd", String(venue).padStart(2, "0"));
  url.searchParams.set("hd", String(date));

  try {
    // Official pages can respond slowly from Workers. Retry only transport failures;
    // never treat a timeout or an unverified response as valid racer data.
    let response;
    let lastTransportError;
    for (const timeoutMs of (options.interactive && options.shortInteractive ? [6000] : options.interactive ? [6000, 12000] : options.fastVerification ? [4500, 4500] : [10000, 18000])) {
      try {
        response = await fetch(url.toString(), {
          headers: {Accept: 'text/html,application/xhtml+xml'},
          signal: AbortSignal.timeout(timeoutMs)
        });
        // Interactive review retries temporary upstream gateway failures once.
        // Never retry access denials or rate-limit responses.
        if(options.interactive&&!options.shortInteractive&&[502,503,504].includes(response.status)&&timeoutMs===6000){
          try{await response.body?.cancel();}catch{}
          response=undefined;
          continue;
        }
        break;
      } catch (error) {
        lastTransportError = error;
        if (error?.name !== 'TimeoutError' && error?.name !== 'AbortError' && !(options.interactive&&error?.name==='TypeError')) throw error;
      }
    }
    if (!response) throw lastTransportError || new Error('official_transport_failed');

    if (!response.ok) {
      return { verified: false, statsVerified: false, statsByBoat: [], racers: [],
        reason: 'official_http_'+response.status,retryAfter:response.headers.get('Retry-After') };
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType))
      return {verified:false,statsVerified:false,statsByBoat:[],racers:[],reason:'official_unexpected_content_type'};
    const declaredSize = Number(response.headers.get('content-length'));
    if(Number.isFinite(declaredSize)&&declaredSize>1000000)
      return {verified:false,statsVerified:false,statsByBoat:[],racers:[],reason:'official_response_too_large'};
    const html = await response.text();
    if(html.length>1000000)
      return {verified:false,statsVerified:false,statsByBoat:[],racers:[],reason:'official_response_too_large'};
const officialRows = extractOfficialBoatRows(html);
const officialStats = extractOfficialBoatStats(html);
const statsMatch = officialRows.verified && officialStats.verified && officialStats.rows.length===6 && officialRows.racers.length===6 && officialStats.rows.every((stat,i)=>stat.boat===officialRows.racers[i].boat && stat.racerId===officialRows.racers[i].racerId);
    const result={
      verified: officialRows.verified,
      statsVerified: statsMatch,
      deadlineAt:extractOfficialRaceDeadline(html,date,race),
      statsByBoat: statsMatch ? officialStats.rows : [],
      averageSTParseDiagnostics:statsMatch?officialStats.rows.map(x=>({boat:x.boat,rawCell:x.averageSTParseDiagnostic,parsed:x.averageST})):[],
      officialBoatRowCandidates: officialRows.candidateCount,
      racers: officialRows.racers,
      htmlLength: html.length,
    };
    saveCachedVerifiedRacers(date,venue,race,result);
    return result;
  } catch (error) {
    return {
      verified: false, statsVerified: false, statsByBoat: [], racers: [],
      reason: error?.name === 'TimeoutError' || error?.name === 'AbortError'
        ? 'official_timeout' : 'official_fetch_failed',
      diagnostic: {stage:'official_racelist_fetch',errorName:String(error?.name||'unknown').slice(0,40)}
    };
  }
}
