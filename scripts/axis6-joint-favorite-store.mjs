import {axisJointPriorFromKV} from './axis6-joint-prior-kv.mjs';
import {axisJointFavoriteSnapshot,axisJointFavoriteSnapshotRead,axisJointFavoriteFusionSnapshot,axisJointFavoriteFusionSnapshotRead} from './axis6-joint-favorite-snapshot.mjs';
const key=date=>'axis-joint-favorite:v1:'+date;
export async function readJointFavorite(kv,records,date,now,layoutOf,primaryOf){
 const raw=await kv.get(key(date));
 return raw?axisJointFavoriteSnapshotRead(JSON.parse(raw),records,date,now,layoutOf,primaryOf):null;
}
// Invoke only from the existing serialized morning freeze job.
// KV is not a transactional lock; do not invoke concurrently.
export async function freezeJointFavorite(kv,records,date,layoutOf,primaryOf,clock=Date.now){
 const old=await kv.get(key(date));
 if(old)return axisJointFavoriteSnapshotRead(JSON.parse(old),records,date,clock(),layoutOf,primaryOf);
 const history=await axisJointPriorFromKV(kv,date);
 const at=clock(),saved=axisJointFavoriteSnapshot(records,date,at,history,layoutOf,primaryOf);
 if(!saved)return null;
 const raw=JSON.stringify(saved);
 if(new TextEncoder().encode(raw).length>24*1024*1024)throw Error('joint snapshot too large');
 if(await kv.get(key(date)))return readJointFavorite(kv,records,date,clock(),layoutOf,primaryOf);
 const now=clock();
 if(saved.rows.some(r=>Date.parse(r.deadlineAt)<=now+120000)||(new Date(now+32400000).getUTCHours()!==9||new Date(now+32400000).getUTCMinutes()>=15||new Date(now+32400000).toISOString().slice(0,10).replace(/-/g,'')!==date))return null;
 await kv.put(key(date),raw,{expirationTtl:31536000});
 return saved;
}

// Separate KV namespace; never overwrite the legacy trial.
const fusionKey=date=>'axis-joint-favorite:fusion-a:v2:'+date;
export async function readJointFavoriteFusion(kv,records,date,now,layoutOf,primaryOf){
 const raw=await kv.get(fusionKey(date));
 return raw?axisJointFavoriteFusionSnapshotRead(JSON.parse(raw),records,date,now,layoutOf,primaryOf):null;
}
// Invoke only from the existing serialized morning freeze job.
// KV is not a transactional lock; do not invoke concurrently.
export async function freezeJointFavoriteFusion(kv,records,date,layoutOf,primaryOf,clock=Date.now){
 const old=await kv.get(fusionKey(date));
 if(old)return axisJointFavoriteFusionSnapshotRead(JSON.parse(old),records,date,clock(),layoutOf,primaryOf);
 const history=await axisJointPriorFromKV(kv,date);
 // Missing collection is not a completed zero-selection day; allow the next scheduled attempt.
 if(!Array.isArray(records)||records.length===0)return null;
 const at=clock(),saved=axisJointFavoriteFusionSnapshot(records,date,at,history,layoutOf,primaryOf);
 if(!saved)return null;
 const raw=JSON.stringify(saved);
 if(new TextEncoder().encode(raw).length>24*1024*1024)throw Error('joint snapshot too large');
 if(await kv.get(fusionKey(date)))return readJointFavoriteFusion(kv,records,date,clock(),layoutOf,primaryOf);
 const now=clock();
 if(saved.rows.some(r=>Date.parse(r.deadlineAt)<=now+120000)||(new Date(now+32400000).getUTCHours()!==9||new Date(now+32400000).getUTCMinutes()>=15||new Date(now+32400000).toISOString().slice(0,10).replace(/-/g,'')!==date))return null;
 await kv.put(fusionKey(date),raw,{expirationTtl:31536000});
 return saved;
}
