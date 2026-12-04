import assert from 'node:assert/strict';
// Manual formation is user input, not verified official exhibition or actual race entry.
export function summarizeManualFormation(index){
 const groups=new Map(),coverage={resolved:0,unlinked:0,notManual:0,invalid:0,partial:0,complete:0,completeNoKado:0,eligible:0,excluded:0,unresolved:0};
 const six=a=>Array.isArray(a)&&a.length===6&&new Set(a).size===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6);
 const day=t=>new Date(t+32400000).toISOString().slice(0,10).replace(/-/g,'');
 for(const v of Object.values(index.venues))for(const s of Object.values(v.races)){
  if(s.exclusion){coverage.excluded++;continue;}
  if(s.result?.verified!==true||!six(s.result.finishOrder)){coverage.unresolved++;continue;}
  coverage.resolved++;
  const [l,r]=s.savedPredictions?.yellow??[];
  if(!l||!r){coverage.unlinked++;continue;}
  if(!l.manualRevision&&!r.manualRevision&&!l.manualInput&&!r.manualInput){coverage.notManual++;continue;}
  const m=l.manualInput,styles=m?.styles,boats=m?.boats;
  const t=Date.parse(m?.savedAt),d=Date.parse(l.deadlineAt),a=Date.parse(l.savedAt),b=Date.parse(r.savedAt);
  const consistent=[l,r].every((p,i)=>p.date===index.date&&p.venue===s.venue&&p.race===s.race&&p.mode===i&&p.manualRevision===l.manualRevision&&Date.parse(p.deadlineAt)===d&&p.startInfo?.source==='manual'&&JSON.stringify(p.startInfo.boats)===JSON.stringify(boats)&&JSON.stringify(p.startInfo.styles)===JSON.stringify(styles)&&JSON.stringify(p.manualInput?.boats)===JSON.stringify(boats)&&JSON.stringify(p.manualInput?.styles)===JSON.stringify(styles)&&Date.parse(p.manualInput?.savedAt)===t);
  if(!consistent||typeof l.manualRevision!=='string'||!l.manualRevision||!six(boats)||!Array.isArray(styles)||styles.length!==6||!styles.every(x=>x===null||x==='S'||x==='D')||!/^S*D*$/.test(styles.filter(Boolean).join(''))||![t,d,a,b].every(Number.isFinite)||!(t<=a&&t<=b&&a<d&&b<d)||[t,d,a,b].some(x=>day(x)!==index.date)){coverage.invalid++;continue;}
  if(styles.includes(null)){coverage.partial++;continue;}
  coverage.complete++;
  const k=styles.indexOf('D');
  if(k<1){coverage.completeNoKado++;continue;}
  coverage.eligible++;
  const rank=s.result.finishOrder.indexOf(boats[k]),f=k<5?s.result.finishOrder.indexOf(boats[k+1]):null;
  for(const venue of [0,v.venue]){
   const key=venue+':'+(k+1);
   if(!groups.has(key))groups.set(key,{venue,type:'manual_input_kado',course:k+1,n:0,first:0,top2:0,top3:0,followerN:0,followerTop3:0,top2WithFollower:0});
   const g=groups.get(key);g.n++;g.first+=+(rank===0);g.top2+=+(rank<2);g.top3+=+(rank<3);
   if(f!==null){g.followerN++;g.followerTop3+=+(f<3);g.top2WithFollower+=+(rank<2&&f<3&&rank<f);}
  }
 }
 return {coverage,rows:[...groups.values()],scope:'linked_predeadline_yellow_manual_input_not_official_exhibition_or_actual_entry'};
}
if(process.argv.includes('--self-test')){
 const date='20261204',id={date,venue:21,race:1},boats=[1,2,4,3,5,6],styles=['S','S','S','D','D','D'],savedAt='2026-12-04T00:50:00Z';
 const l={...id,savedAt,deadlineAt:'2026-12-04T01:00:00Z',manualRevision:'fixture',manualInput:{boats,styles,savedAt},startInfo:{source:'manual',boats,styles},mode:0};
 const s={...id,result:{verified:true,finishOrder:[3,5,1,2,4,6]},savedPredictions:{yellow:[l,{...l,mode:1}]}};
 const run=()=>summarizeManualFormation({date,venues:{21:{venue:21,races:{1:s}}}});
 assert.equal(run().coverage.eligible,1);assert.equal(run().rows[0].top2WithFollower,1);
 s.savedPredictions.yellow[1].manualRevision='mismatch';assert.equal(run().coverage.invalid,1);
 s.savedPredictions.yellow[1]={...l,mode:1,savedAt:l.deadlineAt};assert.equal(run().coverage.invalid,1);
 console.log('AXIS_MANUAL_FORMATION_FIXTURE passed');
}
