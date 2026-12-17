# Corrected finish relationship audit — 2026-12-17
Research only; promotionAllowed=false. Fix f42d6a9fd99ddce7ea81ccb194b2716ef2afa93f; corrected run 50033902397, all four jobs successful; isolated validation 50033902700 successful. Same previously studied 3841 and 405 complete races. No new holdout.

## Corrected partition checks
For inner/split/outer placement respectively, parent n = sum of gapStatus subgroups = sum of margin subgroups:
Earlier 924/2337/537 (3798 eligible, 43 boundary ties); later 89/254/59 (402 eligible, 3 ties). All six checks passed from corrected log counts. Previous /near keys in original run must not be reused.

## Corrected placement counts
Entries n / boat1 first / boat1 second / boat1 third; earlier then later.
| Group | Earlier | Later |
|---|---|---|
| inner gap |321/199/60/24|36/24/4/3|
| inner near gap |603/405/89/40|53/38/7/1|
| split gap |864/460/139/88|91/52/13/8|
| split near gap |1473/853/240/146|163/83/31/17|
| outer gap |200/86/32/16|14/7/2/3|
| outer near gap |337/173/46/39|45/25/9/1|
| inner margin behind |334/172/75/28|37/17/7/3|
| split margin behind |1444/681/255/171|152/67/30/18|
| outer margin behind |485/224/73/51|53/29/9/4|

## Venue coverage
Earlier 24 venues; later 17 venues with observations. Examples n/boat1 wins: code02 225/82 and 10/3; code13 241/156 and 10/6; code14 168/84 and 21/9; code24 200/128 and 23/18. Descriptive only; heterogeneous roster strength and small later samples preclude isolated venue effect. Complete venue breakdown in corrected job artifact, no rankings or changes to prediction rules. No inference from outcome strata to pre-race selection.

## Limits and next gate
Independent new dates, original pre-race program capture provenance and independent refund absence remain unverified. Boat number proxies actual course. No app or scoring changes. Preserve all results and use a separate research cohort before any promotion.
