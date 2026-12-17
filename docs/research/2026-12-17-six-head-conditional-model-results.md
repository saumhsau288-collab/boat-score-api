# Six-head conditional model audit, 2026-12-17
Research only; promotionAllowed=false. Commit 14592959a261a200e6a6f5409187a97b74b5a2a9, run 50040733696 job 154261914302 success, isolated validation 50040733517 success. Actual aggregate log read. Train 541 through Dec10 (winning boat counts 333,78,57,35,31,7), middle 192 Dec11–14, late 225 Dec15–17. Complete 958, test 417, reused exploratory dates. All payouts, 10 distinct exact orders. Head-specific models use fixed pooling n/(n+100) and preserve original first-place marginal.
| model | middle hits | late hits | total | actual first included in 10 | actual first included but order wrong |
|---|---:|---:|---:|---:|---:|
| base |91|101|192|361|169|
| allLayout |89|104|193|346|153|
| baseSetLayoutOrder |92|107|199|349|150|
| headSpecificLayout |93|109|202|353|151|
| headSpecificCrossed |93|108|201|359|158|
Actual winning course counts 247,58,54,34,19,5; corresponding base hits 157,21,7,5,2,0; headSpecificLayout hits 171,17,7,4,3,0; headSpecificCrossed hits 168,17,9,4,3,0. Outcome strata descriptive only. Most of the gain remains associated with course1; no head-specific routing justified. Actual entry is not a model feature. Sparse outer head training and independent new-date verification remain limitations.
Next: fixed common predeadline grouping based on base model marginal head, national win-rate rank (not stored evaluation score rank), average ST relative to inner neighbor, national top2/top3 ranks and motor2 rank, layout and venue. Payout bands are retrospective labels only. No subgroup coefficient or selection thresholds tuned to results; paired counts and coverage. No worker, KV, deployment or existing prediction changes.