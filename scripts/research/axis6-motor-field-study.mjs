// Research only. No network, predictions, or application writes.
// Input: JSON array, one verified race per date/venue/race.
// rankedScores = original morning [{boat,score}]; boats = retrospective official [{boat,motor2}].
// finish and payout are outcome labels only. No actual ST/course in explanatory features.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const perm=a=>Array.isArray(a)&&a.length===6&&[...a].sort((x,y)=>x-y).every((x,i)=>x===i+1);
export function study(rows){
  if(!Array.isArray(rows))throw Error('expected array');
  const seen=new Set(), duplicates=new Set(), excluded={identity:0,duplicate:0,score:0,motor:0,outcome:0};
  const key=r=>[r?.date,r?.venue,r?.race].join(':');
  for(const r of rows){const k=key(r);if(seen.has(k))duplicates.add(k);seen.add(k);}
  const groups=new Map(), positionGroups=new Map(), baselineGroups=new Map(), controlledGroups=new Map(), missingnessGroups=new Map();
  let valid=0;
  for(const r of rows){
    if(!/^202612(?:0[3-9]|1[0-2])$/.test(r?.date)||!Number.isInteger(r.venue)||r.venue<1||r.venue>24||!Number.isInteger(r.race)||r.race<1||r.race>12||r.archiveRefundVerified!==true){excluded.identity++;continue;}
    if(duplicates.has(key(r))){excluded.duplicate++;continue;}
    const s=r.rankedScores,b=r.boats;
    if(!Array.isArray(s)||!perm(s.map(x=>x?.boat))||!s.every(x=>Number.isFinite(x.score))){excluded.score++;continue;}
    const motorValid=Array.isArray(b)&&perm(b.map(x=>x?.boat))&&b.every(x=>Number.isFinite(x.motor2)&&x.motor2>0&&x.motor2<=100);
    const outcomeValid=perm(r.finish)&&Number.isInteger(r.payout)&&r.payout>0;
    // Audit exclusion bias without imputing motor values or admitting incomplete rows to motor models.
    if(outcomeValid){
      const period=r.date<='20261208'?'early_03_08':'late_09_12';
      const coverage=motorValid?'complete':'incomplete';
      const top=[...s].sort((a,b)=>b.score-a.score||a.boat-b.boat)[0].boat;
      for(const [scope,category] of [['period','all'],['venue',String(r.venue)],['date',r.date]]){
        const k=[period,scope,category,coverage].join('|');
        const g=missingnessGroups.get(k)||{period,scope,category,coverage,n:0,topScoreNotFirst:0,payout10000Plus:0,boatOneFirst:0};
        g.n++;g.topScoreNotFirst+=Number(r.finish[0]!==top);g.payout10000Plus+=Number(r.payout>=10000);g.boatOneFirst+=Number(r.finish[0]===1);missingnessGroups.set(k,g);
      }
    }
    if(!motorValid){excluded.motor++;continue;}
    if(!outcomeValid){excluded.outcome++;continue;}
    valid++;
    const sorted=[...s].sort((a,b)=>b.score-a.score||a.boat-b.boat);
    const top=sorted[0].boat;
    const byBoat=new Map(b.map(x=>[x.boat,x.motor2]));
    const topMotor=byBoat.get(top);
    const bestOther=Math.max(...b.filter(x=>x.boat!==top).map(x=>x.motor2));
    const gap=bestOther-topMotor;
    const band=gap<0?'top_motor_stronger':gap===0?'equal':gap<10?'other_advantage_0_to_10':'other_advantage_10_plus';
    const period=r.date<='20261208'?'early_03_08':'late_09_12';
    // Boat number is not actual course. Tied strongest rivals remain explicit.
    const rivals=b.filter(x=>x.boat!==top&&x.motor2===bestOther);
    const side=rivals.every(x=>x.boat>top)?'outer':rivals.every(x=>x.boat<top)?'inner':'both';
    const position=top===1?'boat_1':'boat_2_to_6';
    const scoreGap=sorted[0].score-sorted[1].score;
    // worker.js rankTrifectaCandidates default firstPlaceOrder reference, not G2.
    // Retrospective reconstruction, not proof of stored first-place picks.
    const firstPlaceReference=[...s].sort((a,b)=>(b.score+(b.boat===1?18:0))-(a.score+(a.boat===1?18:0))||a.boat-b.boat)[0].boat;
    for(const venue of ['all',String(r.venue)]){
      const k=[period,venue].join('|');
      const g=baselineGroups.get(k)||{period,venue,n:0,scoreTopBoat1:0,scoreTopWins:0,boat1Wins:0,legacyFirstPlaceReferenceWins:0,legacyFirstPlaceReferenceBoat1:0,scoreTopWinsWhenNotBoat1:0,boat1WinsWhenScoreTopNotBoat1:0,topScoreTie:0,winnerScoreRank:[0,0,0,0,0,0]};
      g.n++;g.scoreTopBoat1+=Number(top===1);g.scoreTopWins+=Number(r.finish[0]===top);g.boat1Wins+=Number(r.finish[0]===1);g.topScoreTie+=Number(scoreGap===0);g.legacyFirstPlaceReferenceWins+=Number(r.finish[0]===firstPlaceReference);g.legacyFirstPlaceReferenceBoat1+=Number(firstPlaceReference===1);
      if(top!==1){g.scoreTopWinsWhenNotBoat1+=Number(r.finish[0]===top);g.boat1WinsWhenScoreTopNotBoat1+=Number(r.finish[0]===1);}
      g.winnerScoreRank[sorted.findIndex(x=>x.boat===r.finish[0])]++;baselineGroups.set(k,g);
    }
    // Control the ability-top boat exactly; boat 1 and 6 have no two-sided comparison.
    if(top>=2&&top<=5&&side!=='both'&&gap>0&&gap<10){
      for(const venue of ['all',String(r.venue)]){
        const k=[period,venue,top,side].join('|');
        const g=controlledGroups.get(k)||{period,venue,topBoat:top,side,n:0,topScoreNotFirst:0,payout10000Plus:0,boatOneFirst:0};
        g.n++;g.topScoreNotFirst+=Number(r.finish[0]!==top);g.payout10000Plus+=Number(r.payout>=10000);g.boatOneFirst+=Number(r.finish[0]===1);controlledGroups.set(k,g);
      }
    }
    const scoreBand=scoreGap<5?'score_gap_under_5':'score_gap_5_plus';
    // Separate marginal cross-tabs; avoid sparse high-dimensional searches.
    for(const [dimension,category] of [['top_boat',position],['rival_side',side],['score_gap',scoreBand]]){
      const k=[period,dimension,category,band].join('|');
      const g=positionGroups.get(k)||{period,dimension,category,band,n:0,topScoreNotFirst:0,payout10000Plus:0};
      g.n++;g.topScoreNotFirst+=Number(r.finish[0]!==top);g.payout10000Plus+=Number(r.payout>=10000);positionGroups.set(k,g);
    }
    for(const venue of ['all',String(r.venue)]){
      const k=[period,venue,band].join('|');
      const g=groups.get(k)||{period,venue,band,n:0,topScoreNotFirst:0,payout10000Plus:0};
      g.n++;g.topScoreNotFirst+=Number(r.finish[0]!==top);g.payout10000Plus+=Number(r.payout>=10000);groups.set(k,g);
    }
  }
  const rates=g=>({...g,smallSample:g.n<30,topScoreNotFirstRate:g.topScoreNotFirst/g.n,payout10000PlusRate:g.payout10000Plus/g.n});
  const controlled=[...controlledGroups.values()].map(rates);
  const contrasts=[];
  for(const a of controlled.filter(g=>g.side==='inner')){
    const b=controlledGroups.get([a.period,a.venue,a.topBoat,'outer'].join('|'));
    if(!b)continue;
    contrasts.push({period:a.period,venue:a.venue,topBoat:a.topBoat,innerN:a.n,outerN:b.n,smallSample:a.n<30||b.n<30,payoutRateDifference:a.payout10000Plus/a.n-b.payout10000Plus/b.n,notFirstRateDifference:a.topScoreNotFirst/a.n-b.topScoreNotFirst/b.n,boatOneWinDifference:a.boatOneFirst/a.n-b.boatOneFirst/b.n});
  }
  return {input:rows.length,valid,excluded,missingnessGroups:[...missingnessGroups.values()].map(rates),controlledGroups:controlled,controlledContrasts:contrasts,baselineGroups:[...baselineGroups.values()].map(g=>({...g,smallSample:g.n<30,scoreTopWinRate:g.scoreTopWins/g.n,boat1WinRate:g.boat1Wins/g.n,legacyFirstPlaceReferenceWinRate:g.legacyFirstPlaceReferenceWins/g.n})),positionGroups:[...positionGroups.values()].map(rates),groups:[...groups.values()].sort((a,b)=>a.period.localeCompare(b.period)||a.venue.localeCompare(b.venue)||a.band.localeCompare(b.band)).map(g=>({...g,smallSample:g.n<30,topScoreNotFirstRate:g.topScoreNotFirst/g.n,payout10000PlusRate:g.payout10000Plus/g.n})),limits:'Retrospective official motor values; no proof of original capture. Descriptive comparison only; no coefficients or application changes. Fixed chronological split; small samples flagged. Position and score-gap strata are exploratory and use boat numbers, not actual courses. No causal attribution. Baseline uses archived ability score, not G2 predictions; +18 first-place reference is a reconstruction of the current legacy default, not a verified historical pick.'};
}
export function selfTest(){
  const base={date:'20261203',venue:1,race:1,archiveRefundVerified:true,rankedScores:Array.from({length:6},(_,i)=>({boat:i+1,score:60-i})),boats:Array.from({length:6},(_,i)=>({boat:i+1,motor2:30+i*3})),finish:[2,1,3,4,5,6],payout:10000};
  const missing={...base,race:2,boats:base.boats.map(x=>x.boat===1?{...x,motor2:0}:x)};
  const dup={...base,race:3};
  const x=study([base,missing,dup,dup,{...base,date:'20261209'}]);
  if(x.valid!==2||x.excluded.motor!==1||x.excluded.duplicate!==2||x.groups.length!==4||!x.groups.every(g=>g.topScoreNotFirstRate===1&&g.payout10000PlusRate===1&&g.smallSample))throw Error('self-test failed');
  if(x.positionGroups.length!==6||!x.positionGroups.every(g=>g.n===1&&g.topScoreNotFirstRate===1&&g.smallSample))throw Error('position cross-tab failed');
  if(x.baselineGroups.length!==4||!x.baselineGroups.every(g=>g.n===1&&g.scoreTopBoat1===1&&g.scoreTopWins===0&&g.boat1Wins===0&&g.winnerScoreRank[1]===1&&g.legacyFirstPlaceReferenceBoat1===1&&g.legacyFirstPlaceReferenceWins===0))throw Error('baseline cross-tab failed');
  const incomplete=x.missingnessGroups.find(g=>g.scope==='period'&&g.coverage==='incomplete');
  if(!incomplete||incomplete.n!==1||incomplete.payout10000Plus!==1||x.missingnessGroups.filter(g=>g.scope==='period').reduce((n,g)=>n+g.n,0)!==3)throw Error('missingness audit failed');
  const mid={...base,rankedScores:base.rankedScores.map(y=>({...y,score:y.boat===3?100:y.score})),boats:base.boats.map(y=>({...y,motor2:y.boat===2?35:30}))};
  const other={...mid,race:4,boats:mid.boats.map(y=>({...y,motor2:y.boat===4?35:30})),payout:1000};
  const comparison=study([mid,other]);
  if(comparison.controlledContrasts.length!==2||!comparison.controlledContrasts.every(g=>g.topBoat===3&&g.payoutRateDifference===1&&g.smallSample))throw Error('controlled comparison failed');
  const tied=study([{...base,rankedScores:base.rankedScores.map(y=>({...y,score:y.boat===3?100:y.score})),boats:base.boats.map(y=>({...y,motor2:[1,6].includes(y.boat)?50:30}))}]);
  if(!tied.positionGroups.some(g=>g.dimension==='rival_side'&&g.category==='both')||!tied.positionGroups.some(g=>g.dimension==='score_gap'&&g.category==='score_gap_5_plus'))throw Error('tie/score gap strata failed');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]==='--self-test'){selfTest();console.log('self-test passed');}
  else if(process.argv[2])console.log(JSON.stringify(study(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
  else throw Error('usage: node axis6-motor-field-study.mjs INPUT.json | --self-test');
}
