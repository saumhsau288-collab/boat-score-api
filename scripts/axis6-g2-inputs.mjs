// AXIS 6 G2/G2改 research input contract, v1. Read-only, no outcome inputs.
const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=6);
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const time=v=>typeof v==='string'?Date.parse(v):NaN;
const jst=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','');
const same=(a,b)=>a?.date===b.date&&a.venue===b.venue&&a.race===b.race;
export function g2Inputs(m,b,now=Date.now()){
 const c=time(m?.capturedAt),d=time(m?.deadlineAt),scores=m?.rankedScores;
 if(!m||!/^20\d{6}$/.test(m.date)||!Number.isInteger(m.venue)||m.venue<1||m.venue>24||!Number.isInteger(m.race)||m.race<1||m.race>12||m.ready!==true||m.officialVerified!==true||m.statsVerified!==true||m.collectionPhase==='outside_morning_window'||!Number.isFinite(c)||!Number.isFinite(d)||c>=d||c>now||jst(c)!==m.date||jst(d)!==m.date||new Date(c+32400000).getUTCHours()!==8||!six(scores?.map(x=>x.boat))||!scores.every(x=>Number.isFinite(x.score)))return {status:'invalid_morning'};
 const ranked=scores.slice().sort((a,b)=>b.score-a.score||a.boat-b.boat);
 if(JSON.stringify(m.predictedOrder)!==JSON.stringify(ranked.map(x=>x.boat)))return {status:'invalid_morning_order'};
 const stats=m.raceCard?.statsByBoat,statsOK=six(stats?.map(x=>x.boat)),av=new Map(statsOK?stats.map(x=>[x.boat,num(x.averageST,0,.5)&&x.averageST>0?x.averageST:null]):[]);
 const score=new Map(scores.map(x=>[x.boat,x.score]));
 const base={date:m.date,venue:m.venue,race:m.race,capturedAt:m.capturedAt,deadlineAt:m.deadlineAt,courseSource:'boat_number_proxy',boats:ranked.map(x=>({boat:x.boat,score:x.score,scoreRank:1+scores.filter(y=>y.score>x.score).length,averageST:av.get(x.boat)??null,innerScoreGap:x.boat>1?x.score-score.get(x.boat-1):null,outerScoreGap:x.boat<6?x.score-score.get(x.boat+1):null})),scoreGap:ranked[0].score-ranked[1].score,scoreSpread:ranked[0].score-ranked[5].score};
 const bt=time(b?.capturedAt);
 if(!same(b,m)||b.deadlineAt!==m.deadlineAt||!Number.isFinite(bt)||bt<c||bt>=d||bt>now||d-bt>900000)return {status:'morning_only',g2:base,g2kai:null};
 const sr=b.start?.rows,er=b.exhibition?.rows,w=b.weather;
 const courseOK=b.start?.verified===true&&six(sr?.map(x=>x.boat))&&six(sr?.map(x=>x.course));
 const exhibitionOK=b.exhibition?.verified===true&&six(er?.map(x=>x.boat))&&er.every(x=>num(x.exhibitionTime,5,9));
 const weatherOK=w?.verified===true&&num(w.windSpeed,0,60)&&num(w.waveHeight,0,500);
 const byCourse=courseOK?sr.slice().sort((a,b)=>a.course-b.course):[];
 const styleOK=courseOK&&byCourse.every(x=>x.startStyleVerified===true&&['S','D'].includes(x.startStyle));
 const boundary=styleOK?byCourse.findIndex(x=>x.startStyle==='D'):-1;
 const kado=boundary>0&&byCourse.slice(0,boundary).every(x=>x.startStyle==='S')&&byCourse.slice(boundary).every(x=>x.startStyle==='D')?byCourse[boundary].boat:null;
 const directST=x=>num(x,0,.5)?x:null;
 const effectiveST=x=>{const v=directST(x.startTiming),avg=av.get(x.boat);return v===null?(typeof x.startTiming==='string'&&/^[FL]\.?\d{1,2}$/.test(x.startTiming)?avg??null:null):v;};
 const boats=base.boats.map(x=>{
  const p=byCourse.find(y=>y.boat===x.boat),inner=p?byCourse.filter(y=>y.course<p.course&&y.course>=p.course-(p.course>=4?2:1)):[],st=p?effectiveST(p):null;
  return {...x,course:p?.course??null,startStyle:p?.startStyleVerified===true?p.startStyle:null,exhibitionST:p?directST(p.startTiming):null,exhibitionSTEffective:st,stSource:p&&directST(p.startTiming)!==null?'exhibition':st!==null?'average_substitution':'missing',exhibitionTime:exhibitionOK?er.find(y=>y.boat===x.boat).exhibitionTime:null,innerComparisons:inner.map(y=>({boat:y.boat,scoreGap:x.score-score.get(y.boat),stAdvantage:st!==null&&effectiveST(y)!==null?effectiveST(y)-st:null})),kado:x.boat===kado,followsKado:kado!==null&&p?.course===byCourse.find(y=>y.boat===kado).course+1};
 });
 return {status:'before_available',g2:base,g2kai:{...base,capturedAt:b.capturedAt,morningCapturedAt:m.capturedAt,courseSource:courseOK?'verified_exhibition':'unavailable',boats,quality:{courseOK,exhibitionOK,weatherOK,styleOK,averageSTComplete:base.boats.every(x=>x.averageST!==null),exhibitionSTComplete:boats.every(x=>x.exhibitionSTEffective!==null)},weather:weatherOK?{windSpeed:w.windSpeed,waveHeight:w.waveHeight,windDirection:w.windDirectionVerified===true?w.windDirection??null:null}:null}};
}
