# Parallel conditional role audit — 2026-12-17
Research only; promotionAllowed=false. Workflow commit ee4e136d219c2abcba70d6eea3b62627a942d086, run 50030447507 all five jobs successful; isolated validation 50030447324 successful. Same 3841 complete races from 4143 joined, Nov14–Dec13, not a new holdout. Frozen historical prior Sep15–Nov13 (8488 races).

## Counts
Each entry: top1 / topK / mean negative log likelihood. K=2 for individual diagnostics, 10 for full ordered distributions. Second and third diagnostics condition on observed earlier finish solely for analysis. Joint computes all 120 orders without observed earlier finish.
| method | first | second | third | joint |
|---|---|---|---|---|
| boatPrior | 2201/2732/1.311327 | 1377/2380/1.475376 | 1348/2360/1.348108 | 311/1651/4.134812 |
| ability | 2201/2917/1.247267 | 1479/2494/1.408274 | 1511/2605/1.283789 | 351/1858/3.939329 |
| roleFeatures | 2201/2921/1.244002 | 1493/2495/1.404775 | 1520/2614/1.279864 | 341/1859/3.928641 |
| venueRole | 2201/2915/1.244097 | 1475/2490/1.415426 | 1493/2581/1.288114 | 328/1829/3.947637 |

Joint top10 counts Nov n2194: 921,1051,1053,1032; Dec n1647: 730,807,806,797. Added role features net +1 versus ability, top1 -10; log loss slightly improved. Venue prior net -30 versus roleFeatures. First top1 same count (2201) for all variants; code uses fixed boat prior multiplied by bounded exponentiated rank terms. Identical counts do not alone prove identical per-race selections. No paired uncertainty intervals in this run. Do not tune or promote from this reused cohort.

## Decision
Role separation is still a research hypothesis; additive features do not demonstrate material incremental top10 improvement. Venue adjustment is not supported in aggregate with this fixed shrinkage, not a rejection of all venue effects. Next use independent dates and explicit input provenance, investigate prior dominance and calibration as descriptive diagnostics; preserve all methods and baseline. Refund absence and original pre-race program capture unverified. No payout or live accuracy claims; no runtime changes.
