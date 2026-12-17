# Six-head stratified audit (2026-12-17)
Research only; promotionAllowed=false. Commit 210cb2674c5ee683c93b8a25d48a5c6648bcdcff, run 50039529551 job 154257772817 and isolated run 50039529222 success. Read actual logs. Complete 958, train 541 through Dec10, middle 192, late 225. Reused dates, 417 test races, 10 exact orders, all payouts. Actual winning boat strata are retrospective only.
| actual winner boat | n | base | layoutSetBaseOrder | baseSetLayoutOrder | allLayout |
|---|---:|---:|---:|---:|---:|
| 1 |245|156|156|165|167|
| 2 |57|20|19|18|16|
| 3 |56|6|5|6|5|
| 4 |33|5|3|5|2|
| 5 |16|3|5|4|3|
| 6 |10|2|1|1|0|
| all |417|192|189|199|193|
Non-1 winner n172: base36, crossed baseSetLayoutOrder34, allLayout26. Overall gain of crossed model comes from boat1 +9 and non1 -2. Do not infer a prospective head-routing rule from outcome groups.
For base vs baseSetLayoutOrder: actual winner represented in selected ten 361 vs349; absent 56 vs68; present but exact order missed 169 vs150. Conditional actual-head top10 317 vs318 (diagnostic given the known winner, not an achievable ten-ticket hit rate). Predicted marginal winner correct 225 vs231. Six head rankings each contain 20 possible orders; no 60-order union comparison. Small boat5/6 samples, no coefficient or head promotion.
Next: use verified archived actual course permutations solely for retrospective regrouping, measure missingness and changed entry, compare actual winning course with boat proxy on same matched subset, summarize conditional 2nd/3rd course distributions. Do not use actual entry as a pre-race feature. Preserve source, exclusions, and ten-order global comparisons. Independent new dates and predeadline entry evidence remain necessary. No runtime, KV or deployment changes.