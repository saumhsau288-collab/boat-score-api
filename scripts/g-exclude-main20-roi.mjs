// Read-only historical audit helpers. No live storage or deployment access.
// Inputs: already verified results, exact saved morning exclusions, G main picks.
export function summarizeGReplay(rows, excludedKeys) {
  const bucket=()=>({n:0,hit6:0,hit10:0,payoutN:0,paid6:0,paid10:0});
  const total=bucket(),venues={},days={},seen=new Set();
  let excluded=0;
  for(const r of rows){
    const key=r.date+':'+r.venue+':'+r.race;
    if(seen.has(key))throw Error('Duplicate race '+key);
    seen.add(key);
    if(excludedKeys.has(key)){excluded++;continue;}
    const valid=t=>Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(b=>Number.isInteger(b)&&b>=1&&b<=6);
    if(!valid(r.actual)||!Array.isArray(r.main)||r.main.length!==10||!r.main.every(valid)||new Set(r.main.map(t=>t.join('-'))).size!==10)throw Error('Invalid race '+key);
    const i=r.main.findIndex(t=>t.join('-')===r.actual.join('-'));
    const h6=i>=0&&i<6,h10=i>=0;
    const payoutOK=Number.isSafeInteger(r.payout)&&r.payout>=100;
    for(const b of [total,venues[r.venue]??=bucket(),days[r.date]??=bucket()]){
      b.n++;b.hit6+=+h6;b.hit10+=+h10;
      if(payoutOK){b.payoutN++;b.paid6+=h6?r.payout:0;b.paid10+=h10?r.payout:0;}
    }
  }
  for(const b of [total,...Object.values(venues),...Object.values(days)]){
    for(const points of [6,10]){
      const cost=b.payoutN*points*100,paid=b['paid'+points];
      b['rate'+points]=b.n?100*b['hit'+points]/b.n:null;
      b['cost'+points]=cost;b['roi'+points]=cost?100*paid/cost:null;b['net'+points]=paid-cost;
    }
    b.payoutMissing=b.n-b.payoutN;
  }
  return {total,venues,days,excluded};
}
// Data fetching, exact archived main-20 selection validation and official payout
// verification must be connected separately before any real-world audit.
