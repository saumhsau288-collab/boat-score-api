// Research-only integration; source worker commit 13cf30b. No production imports.
function unifiedResearchModule(){
  const VERSION='axis6_unified_selection_order_shadow_v1';
  const kinds=['main','upset','chaos'];
  const key=x=>x.join('-');
  const id=x=>`${x.venue}:${x.race}`;
  const perm=(x,n)=>Array.isArray(x)&&x.length===n&&new Set(x).size===n&&x.every(v=>Number.isInteger(v)&&v>=1&&v<=6);
  const list=x=>Array.isArray(x)&&x.length===10&&x.every(t=>perm(t,3));
  const validMass=x=>Number.isFinite(x)&&x>=0&&x<=1;
  const time=x=>typeof x==='string'?Date.parse(x):NaN;
  const jstDate=x=>new Date(x+32400000).toISOString().slice(0,10).replaceAll('-','');
  const jstHour=x=>new Date(x+32400000).getUTCHours();
  const validId=x=>Number.isInteger(x?.venue)&&x.venue>=1&&x.venue<=24&&Number.isInteger(x.race)&&x.race>=1&&x.race<=12;
  const dateOK=x=>typeof x==='string'&&/^\d{8}$/.test(x)&&x>='20261214';
  // Input is the validated output of worker.js axisG2MorningRows, or
  // axisG2FrozenBefore joined to that same morning row (venue/race/deadlineAt).
  // Never use a post-race recalculation or unvalidated API response.
  function normalize(row,date,phase,asOf){
    if(!dateOK(date)||!validId(row)||!Number.isFinite(asOf)||!['morning','before'].includes(phase))return null;
    const mt=time(row.capturedAt),end=time(row.deadlineAt);
    if(![mt,end].every(Number.isFinite)||jstDate(mt)!==date||jstHour(mt)!==8||jstDate(end)!==date||mt>end||!(mt<=asOf&&asOf<end))return null;
    let cap=mt;
    if(phase==='before'){
      cap=time(row.beforeCapturedAt);const saved=time(row.savedAt);
      if(row.frozenBefore!==true||row.method!=='axis_g2_before_m5_reference_v1'||row.referenceRecalculation!==false||![cap,saved].every(Number.isFinite)||!(mt<=cap&&cap<=saved&&saved<=asOf&&end-cap<=900000))return null;
    }
    if(row.extensionVersion!=='g2_order_20_v1'||row.manualCourseApplied||row.weatherTrial||row.integratedTrial||row.traceTrial||row.motorPolicy||row.stPolicy)return null;
    const t=row.tenTrial,m=row.selectionMetrics;
    if(t?.version!=='g2_ten_selection_trial_v1'||t.phase!==phase||time(t.capturedAt)!==cap||!(t.category===null||kinds.includes(t.category))||
      !list(row.main)||!list(row.upset)||!list(t.chaos)||!perm(row.order,3)||key(row.main[0])!==key(row.order)||!row.upset.every(x=>x[0]!==row.order[0])||
      new Set([...row.main,...row.upset,...t.chaos].map(key)).size!==30||
      !Array.isArray(t.scores)||t.scores.length!==3||!t.scores.every(validMass)||
      !Array.isArray(t.mass)||t.mass.length!==3||!t.mass.every(validMass)||t.mass.reduce((a,b)=>a+b,0)>1+1e-12||
      m?.version!=='g2_relative_weights_v1'||![m.main,m.upset,m.chaos,m.boatOne].every(validMass)||m.main+m.upset>1+1e-12)return null;
    const orders=Object.fromEntries(kinds.map((k,i)=>[k,[row.main,row.upset,t.chaos][i].map(x=>x.slice())]));
    return {version:VERSION,date,venue:row.venue,race:row.race,phase,method:phase==='morning'?'G2':'G2改',capturedAt:row.capturedAt,phaseCapturedAt:t.capturedAt,deadlineAt:row.deadlineAt,asOf:new Date(asOf).toISOString(),individualCategory:t.category,
      orders,scores:Object.fromEntries(kinds.map((k,i)=>[k,t.scores[i]])),mass:Object.fromEntries(kinds.map((k,i)=>[k,t.mass[i]])),
      legacyScores:{main:m.main,upset:m.upset,chaos:Math.max(0,1-m.main-m.upset)},displayKind:{main:'main',upset:'upset',chaos:'upset'}};
  }
  // Same common eligible pool for both arms; rank only within each category,
  // never compare raw scores across categories. Existing round-robin quota.
  function selectDaily(rows,date,asOf,limit=20){
    if(!Array.isArray(rows)||!Number.isInteger(limit)||limit<1||limit>20||!Number.isFinite(asOf)||!dateOK(date)||jstDate(asOf)!==date||jstHour(asOf)!==9||new Date(asOf+32400000).getUTCMinutes()>=15)throw Error('invalid morning freeze');
    const counts=new Map();for(const row of rows){if(validId(row))counts.set(id(row),(counts.get(id(row))||0)+1);}
    const eligible=rows.filter(x=>validId(x)&&counts.get(id(x))===1).map(x=>normalize(x,date,'morning',asOf)).filter(Boolean);
    function assign(field){
      const ranked=Object.fromEntries(kinds.map(k=>[k,eligible.slice().sort((a,b)=>b[field][k]-a[field][k]||a.venue-b.venue||a.race-b.race)])),used=new Set();
      const categories=Object.fromEntries(kinds.map(k=>[k,[]]));
      for(let i=0;i<limit;i++)for(const k of kinds){const x=ranked[k].find(v=>!used.has(id(v)));if(x){used.add(id(x));categories[k].push({...x,category:k,selectedBy:field,selectionScore:x[field][k]});}}
      return {categories,shortfall:Object.fromEntries(kinds.map(k=>[k,limit-categories[k].length]))};
    }
    return {version:VERSION,date,asOf:new Date(asOf).toISOString(),received:rows.length,eligible:eligible.length,rejected:rows.length-eligible.length,baseline:assign('legacyScores'),unified:assign('scores')};
  }
  // The morning category stays fixed in the paired comparison; revised
  // individual classification is reported separately and does not rewrite it.
  function pair(morning,beforeRow,asOf){
    if(morning?.version!==VERSION||morning.phase!=='morning'||!kinds.includes(morning.category)||!validId(beforeRow)||id(morning)!==id(beforeRow)||beforeRow.deadlineAt!==morning.deadlineAt||beforeRow.capturedAt!==morning.capturedAt||asOf<time(morning.asOf))return null;
    const before=normalize(beforeRow,morning.date,'before',asOf);
    if(!before)return null;
    return {morning,before:{...before,category:morning.category},categoryChanged:before.individualCategory!==morning.category};
  }
  // Verified official result must be supplied separately, after deadline.
  // 20-ticket mark, category display 10, experimental outside10, and
  // payout>=3000 are four distinct endpoints.
  function settle(p,result,asOf){
    if(p?.version!==VERSION||!kinds.includes(p.category)||!validId(result)||id(p)!==id(result)||p.date!==result.date||!Number.isFinite(asOf)||asOf<time(p.deadlineAt))return {status:'pending'};
    if(result.excluded===true||result.refundStatus==='yes')return {status:'excluded'};
    if(result.verified!==true||result.refundStatus!=='none'||!perm(result.finishOrder,6))return {status:'pending'};
    const actual=key(result.finishOrder.slice(0,3)),hit=k=>p.orders[k].some(x=>key(x)===actual);
    const main=hit('main'),upset=hit('upset'),outside10=hit('chaos'),combined20=main||upset;
    const pay=result.payouts?.length===1?result.payouts[0]:null,payout=pay?.combination===actual&&Number.isSafeInteger(pay.yen)&&pay.yen>0?pay.yen:null;
    return {status:'verified',actual,payout,highPayout:payout===null?null:payout>=3000,main,upset,combined20,outside20:!combined20,outside10,display10:p.category==='main'?main:upset,research10:p.category==='chaos'?outside10:p.category==='main'?main:upset};
  }
  return {VERSION,normalize,selectDaily,pair,settle};
}
export const {VERSION,normalize,selectDaily,pair,settle}=unifiedResearchModule();
