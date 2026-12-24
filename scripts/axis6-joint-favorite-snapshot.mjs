import {axisJointFavoriteSelect,axisJointFavoriteFusionA} from './axis6-joint-favorite-integration.mjs';
const version='axis6_joint_favorite_snapshot_v1';
export function axisJointFavoriteSnapshot(records,date,at,history,layoutOf,primaryOf){
 if(history?.version!=='axis6_joint_prior_v1'||history.date!==date||!history.prior||!Number.isFinite(at)||history.coverage<1)return null;
 const local=new Date(at+32400000);
 if(local.toISOString().slice(0,10).replace(/-/g,'')!==date||(local.getUTCHours()!==9||local.getUTCMinutes()>=15))return null;
 const rows=axisJointFavoriteSelect(records,date,at,history.prior,layoutOf,primaryOf,3);
 return {version,date,savedAt:new Date(at).toISOString(),history,rows};
}
export function axisJointFavoriteSnapshotRead(saved,records,date,now,layoutOf,primaryOf){
 if(saved?.version!==version||saved.date!==date||!Number.isFinite(now)||!Array.isArray(saved.rows))return null;
 const at=Date.parse(saved.savedAt);
 if(!Number.isFinite(at)||at>now)return null;
 const expected=axisJointFavoriteSnapshot(records,date,at,saved.history,layoutOf,primaryOf);
 if(!expected||JSON.stringify(expected)!==JSON.stringify(saved))return null;
 return saved;
}

 // Separate version for the audited fusion A trial. Legacy snapshots remain unchanged.
 const fusionVersion='axis6_joint_favorite_snapshot_fusion_a_v2';
 export function axisJointFavoriteFusionSnapshot(records,date,at,history,layoutOf,primaryOf){
  const base=axisJointFavoriteSnapshot(records,date,at,history,layoutOf,primaryOf);
  if(!base)return null;
  return {...base,version:fusionVersion,rows:axisJointFavoriteFusionA(records,date,at,history.prior,layoutOf,primaryOf),frozenRecords:JSON.parse(JSON.stringify(records))};
 }
 export function axisJointFavoriteFusionSnapshotRead(saved,records,date,now,layoutOf,primaryOf){
  if(saved?.version!==fusionVersion||saved.date!==date||!Number.isFinite(now)||!Array.isArray(saved.rows))return null;
  const at=Date.parse(saved.savedAt);
  if(!Number.isFinite(at)||at>now)return null;
  const frozen=Object.hasOwn(saved,'frozenRecords');
  if(frozen&&!Array.isArray(saved.frozenRecords))return null;
  const expected=axisJointFavoriteFusionSnapshot(frozen?saved.frozenRecords:records,date,at,saved.history,layoutOf,primaryOf);
  if(expected&&!frozen)delete expected.frozenRecords;
  return expected&&JSON.stringify(expected)===JSON.stringify(saved)?saved:null;
 }
