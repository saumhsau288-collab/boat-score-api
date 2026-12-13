# Venue research phase 10 — missing average ST selection coverage, 2026-12-14 JST
Research only. Sources: historical frozen endpoint rows from jobs 151240546334 and 151240546606, run 49164430865; current-day preflight run 49177405708/job151282003100. Same 282 past morning races (Dec11–13), not new data. Historical groups use all-six average ST positive and <=0.5 from ability evidence; not exhibition ST or a verified runtime missing-policy tag. No causal comparison, no motor inference, no prediction change.

## Historical endpoint coverage
Cells N/main/upset/either/high>=3000/verified before pairs.
|Period|Complete average ST|Missing >=1|Unknown ability array|
|---|---|---|---|
|all|228/102/34/136/96/119|54/36/5/41/12/0|0/0/0/0/0/0|
|early|108/49/14/63/45/22|14/9/2/11/3/0|0/0/0/0/0/0|
|late|120/53/20/73/51/97|40/27/3/30/9/0|0/0/0/0/0/0|
Missing boats by venue: {"6":{"n":9,"boats":9,"missing1":0,"oneMissing":9,"moreMissing":0},"8":{"n":3,"boats":3,"missing1":0,"oneMissing":3,"moreMissing":0},"9":{"n":7,"boats":7,"missing1":0,"oneMissing":7,"moreMissing":0},"11":{"n":1,"boats":1,"missing1":0,"oneMissing":1,"moreMissing":0},"12":{"n":2,"boats":2,"missing1":0,"oneMissing":2,"moreMissing":0},"13":{"n":1,"boats":1,"missing1":0,"oneMissing":1,"moreMissing":0},"15":{"n":2,"boats":2,"missing1":0,"oneMissing":2,"moreMissing":0},"16":{"n":2,"boats":2,"missing1":0,"oneMissing":2,"moreMissing":0},"17":{"n":8,"boats":9,"missing1":0,"oneMissing":7,"moreMissing":1},"18":{"n":6,"boats":6,"missing1":0,"oneMissing":6,"moreMissing":0},"19":{"n":6,"boats":6,"missing1":0,"oneMissing":6,"moreMissing":0},"20":{"n":2,"boats":2,"missing1":0,"oneMissing":2,"moreMissing":0},"21":{"n":5,"boats":5,"missing1":0,"oneMissing":5,"moreMissing":0}}
Do not infer model quality from complete/missing group hit-rate differences. The paired 119-race all-six cohort necessarily excludes these missing average ST rows; its results cannot establish performance on missing-ST races.

## Today morning progress at 08:14 JST, not final
{"date":"20261214","byVenue":{"2":{"baseline":12,"newOrders":10,"motorOmitted":0,"stOmitted":2,"otherMissing":0},"3":{"baseline":12,"newOrders":12,"motorOmitted":0,"stOmitted":0,"otherMissing":0},"8":{"baseline":12,"newOrders":9,"motorOmitted":0,"stOmitted":3,"otherMissing":0},"11":{"baseline":12,"newOrders":11,"motorOmitted":0,"stOmitted":1,"otherMissing":0}},"baseline":48,"newOrders":42,"motorOmitted":0,"stOmitted":6,"otherMissing":0}
New orders 42/48; six baseline rows tagged ST omitted; no motor omission in this snapshot. This is not an overall daily collection denominator. Fixed selection not yet saved at 08:14; expected 09:00–09:14 freeze. Do not promote missing-ST rows by inventing average ST. Distinguish absent average ST from missing/non-numeric exhibition ST. Current baseline omission policy can still preserve a valid baseline. Separate comparisons on identical frozen pool, and report excluded/unknown rows.

## Decision
Preserve today's deployed worker and fixed comparison. Next run of authorized service audit should report exact archived ST coverage and distinguish no baseline from baseline only, with original timestamp gate. No raw KV fallback following 401. Motor and grade remain unavailable via existing endpoint. No prospective model approval.
