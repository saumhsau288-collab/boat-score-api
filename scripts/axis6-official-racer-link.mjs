import assert from 'node:assert/strict';
export function linkOfficialPlayers(players,official,raceDate,{availableFrom,actualCourses={}}={}){
 const date=String(raceDate).replaceAll('-','');
 const ready=String(availableFrom??'').replaceAll('-','');
 const valid=/^\d{8}$/.test(date)&&/^\d{8}$/.test(ready)&&date>=ready;
 const counts={matched:0,missing:0,unavailable:0};
 const rows=Object.values(players??{}).map(p=>{
  const id=String(p.racerId??'').trim();
  const r=/^\d{4}$/.test(id)?official[id]:null;
  if(!r){counts.missing++;return {...p,official:null};}
  if(!valid||!/^\d{8}$/.test(String(r.end))||String(r.end)>=date){counts.unavailable++;return {...p,official:null};}
  counts.matched++;
  const course=actualCourses[p.boat]??p.boat;
  const c=r.courses?.find(x=>x.course===course);
  const usable=c&&c.n>=10&&[c.top1,c.top2,c.top3].every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&c.top1<=c.top2&&c.top2<=c.top3;
  return {...p,official:{ability:r.ability,win:r.win,st:r.st,course,courseSource:actualCourses[p.boat]!=null?'known':'boat_proxy',sample:c?.n??0,first:usable?c.top1:null,second:usable?c.top2-c.top1:null,third:usable?c.top3-c.top2:null,top2:usable?c.top2:null,top3:usable?c.top3:null,courseST:usable?c.st:null}};
 });
 return {rows,counts};
}
export function selfTest(){
 const official={'4001':{end:'20261031',ability:50,win:6,st:.15,courses:[{course:1,n:20,top1:50,top2:70,top3:85,st:.14}]}};
 const players=[{boat:1,racerId:'4001'},{boat:2,racerId:'4002'}];
 const a=linkOfficialPlayers(players,official,'20261222',{availableFrom:'20261222'});
 assert.deepEqual(a.counts,{matched:1,missing:1,unavailable:0});
 assert.equal(a.rows[0].official.second,20);
 assert.equal(a.rows[0].official.third,15);
 assert.equal(linkOfficialPlayers(players,official,'20261221',{availableFrom:'20261222'}).counts.unavailable,1);
 assert.equal(linkOfficialPlayers(players,official,'20261222').counts.unavailable,1);
 console.log('AXIS_OFFICIAL_LINK_FIXTURE passed');
}
if(process.argv.includes('--self-test'))selfTest();
