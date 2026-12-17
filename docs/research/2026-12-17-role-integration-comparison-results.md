# 2026-12-17 role integration comparison: exploratory results
Research only; promotionAllowed=false. Code ea3db6951ffa3eb75001d38d2a552d998c8bbc34; run 50036578427 success, isolated validation 50036578346 success. Artifact 17106667073 downloaded and parsed. Same complete cases 957, train through Dec10 541, Dec11–14 192, Dec15–17 224. All payouts, ten distinct triples. Prior explored dates, not untouched. Archive nonfinish/refund exclusions and payout match applied, independent result confirmation pending. Boat number proxy for course. Do not compare to prior high-payout-only hit rates or nine-method saved aggregate directly.

| mode | middle hits/192 | late hits/224 |
|---|---:|---:|
| base |91|101|
| first |89|99|
| second |85|102|
| third |85|101|
| all |84|97|
| allNoFirst |84|98|
| allNoSecond |88|103|
| allNoThird |89|101|
| allLayout |89|104|
| allVenue |86|102|

All-layout log loss 4.07808/4.06237 vs base 4.18255/4.17713, all-layout first marginal top1 107/136 vs base 100/125, third 42/44 vs 32/45. Layout paired gains/losses 9/11 and 12/9. Full integration gains/losses 5/12 and 7/11. No stable ten-order improvement established. Three-boat set coverage for base/all/layout 124/128/132 middle, 135/139/143 late; exact-order misses among included sets base/all/layout 33/44/43 middle, 34/42/39 late. Distinguish set inclusion from ordering.

## Layout partition audit from artifact
n/base/all/layout/venue; middle then late. Missing group means zero observations, not zero success rate.
P1 1/0/1/1/1; absent
P2 7/3/2/2/2; 6/1/1/2/1
P3 7/4/1/1/1; absent
P4 22/7/7/7/7; 30/12/13/13/14
P5 4/1/1/1/1; 6/2/1/1/1
P6 27/16/15/15/15; 36/13/13/14/13
P7 11/7/7/7/7; 7/3/3/3/3
P8 31/16/12/14/13; 44/25/24/24/24
P9 25/15/15/15/14; 24/16/16/18/17
P10 17/8/6/8/8; 29/9/9/9/10
P11 10/6/7/8/7; 23/12/10/10/11
P12 30/8/10/10/10; 19/8/7/10/8
All-layout vs base daily Dec15 32/30 of 74, Dec16 36/33 of 76, Dec17 36/38 of 74. No subgroup selection or venue routing on these results. P1/P3 absent late, many groups sparse. The 12 group IDs here use national win rate >=6, not older rank-pattern IDs.
## Decision
Keep base as comparator, retain all-layout as exploratory comparator; no universal integration or coefficient promotion. Next compare order-vs-set calibration and coverage using already frozen research protocol without outcome-dependent changes. Need independent new dates, original timing evidence, nonfinish corroboration, and saved nine-method per-race comparable evidence. The Dec18–31 frozen descriptive protocol is separate, do not treat it as a prediction validation. No runtime/KV/deployment changes.
