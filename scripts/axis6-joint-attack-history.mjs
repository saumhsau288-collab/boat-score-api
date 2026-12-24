// Build attack history only from verified prior-day archives.
export function axisJointAttackHistory(days,date){
 if(!/^\d{8}$/.test(date)||!Array.isArray(days))return null;
 const prior={},seen=new Set();
 for(const {date:day,state,archive} of days){
  if(!/^\d{8}$/.test(day)||day>=date||seen.has(day))return null;
  seen.add(day);
  if(!Array.isArray(state?.records)||!archive)continue;
  for(const [id,a] of Object.entries(archive.records||{})){
   if(archive.exclusions?.[id]||a.verified!==true||a.refundStatus!=='none'||!Array.isArray(a.finishOrder)||a.finishOrder.length!==6||new Set(a.finishOrder).size!==6)continue;
   const method=a.raceTraits?.kimarite,ids=a.racerIdentities,course=a.raceTraits?.rows;
   if(!method||!Array.isArray(ids)||ids.length!==6||new Set(ids.map(x=>String(x.racerId))).size!==6||!ids.every(x=>/^\d{4}$/.test(String(x.racerId)))||a.raceTraits?.verified!==true||!Array.isArray(course)||course.length!==6||new Set(course.map(x=>x.course)).size!==6)continue;
   for(const x of ids){
    const c=course.find(y=>y.boat===x.boat)?.course,p=a.finishOrder.indexOf(x.boat);
    if(!Number.isInteger(c)||c<1||c>6||p<0)continue;
    const b=prior[String(x.racerId)]??={courses:{}},t=b.courses[c]??={n:0,makuri:0,makurizashi:0};
    t.n++;
    if(p===0&&method==='まくり')t.makuri++;
    if(p===0&&method==='まくり差し')t.makurizashi++;
   }
  }
 }
 return Object.keys(prior).length?prior:null;
}
