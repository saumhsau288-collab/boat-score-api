// Read-only adapter for the saved-category audit loop.
export function normalizeSavedRace({category,pred,row,settlement,payoutScore,agreement,venueFit}){
 if(!['main','single','combined'].includes(category))throw Error('Unknown category');
 if(!row||!Array.isArray(pred?.orders)||pred.orders.length!==10)throw Error('Missing saved prediction');
 const orders=pred.orders.map(t=>t.join('-'));
 if(new Set(orders).size!==10)throw Error('Duplicate tickets');
 const boats=(row.raceCard?.statsByBoat??[]).map(b=>({course:b.boat,ability:b.nationwide?.winRate}));
 return {category,eligible:true,orders,boats,payoutScore,agreement,venueFit,
 verified:settlement.status==='settled',refundStatus:settlement.status==='excluded'?'excluded':'none',
 excluded:settlement.status==='excluded',result:settlement.actual?.join('-'),payout:settlement.payout};
}
