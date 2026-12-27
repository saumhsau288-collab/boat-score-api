// Read-only provisional fallback for closed shadow races whose archive result is missing.
import fs from 'node:fs/promises';
export async function fillDirectResults({forecast,inputs,result,date,now}){
 const ids=new Map();
 for(const m of Object.values(forecast.selected))for(const orders of Object.values(m.orders))for(const p of orders){
  const [,v,r]=p.raceId.split(':'),key=Number(v)+':'+Number(r);
  if(Date.parse(p.deadlineAt)+120000<=now&&!result.records?.[key]&&!result.exclusions?.[key])ids.set(key,p);
 }
 const report={requested:ids.size,verified:0,reasons:{}};
 if(!ids.size)return report;
 const file=new URL('../.axis6-shadow-parser-'+process.pid+'.mjs',import.meta.url);
 const src=await fs.readFile(new URL('../worker.js',import.meta.url),'utf8');
 await fs.writeFile(file,src+'\nexport {parseOfficialFinishOrder,parseOfficialResultIdentities};',{flag:'wx'});
 const reason=s=>report.reasons[s]=(report.reasons[s]||0)+1;
 try{
  const w=await import(file);
  result.records??={};
  for(const [key,p] of ids){
   const [,v,r]=p.raceId.split(':'),venue=Number(v),race=Number(r),input=inputs.get(p.raceId);
   try{
    const source='https://www.boatrace.jp/owpc/pc/race/raceresult?rno='+race+'&jcd='+String(venue).padStart(2,'0')+'&hd='+date;
    const response=await fetch(source,{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(18000)});
    if(!response.ok){reason('http_'+response.status);continue;}
    const html=await response.text();if(html.length>1000000){reason('oversize');continue;}
    const f=w.parseOfficialFinishOrder(html),settlement=w.axisOfficialSettlement(html);
    if(f.verified!==true||settlement.refundStatus!=='none'){reason('unverified_or_refund');continue;}
    const identities=w.parseOfficialResultIdentities(html,f.finishOrder);
    if(!Array.isArray(identities)||identities.length!==6||!identities.every(x=>input.players.find(y=>y.boat===x.boat)?.id===x.racerId)){reason('identity_unverified');continue;}
    const payout=settlement.payouts?.length===1?settlement.payouts[0]:null;
    if(payout?.combination!==f.finishOrder.slice(0,3).join('-')||!Number.isSafeInteger(payout?.yen)||payout.yen<=0){reason('payout_unverified');continue;}
    result.records[key]={date,venue,race,verified:true,finishOrder:f.finishOrder,...settlement,source,racerIdentities:identities,provisionalDirect:true,capturedAt:new Date().toISOString()};
    report.verified++;
   }catch(e){reason('official_fetch_or_parse_failed');}
  }
 }finally{await fs.unlink(file);}
 return report;
}
