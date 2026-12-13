# 2026-12-13 G2 ten-ticket outcome audit follow-up

Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49118311192 (jobs 151093587125 and 151093586772). Read-only analysis of verified stored morning rows, no production or preview model changes.

Discovery 2026-12-11/12: 122 rows (48 >=3000 yen); temporal comparison 2026-12-13: 160 rows (60 >=3000 yen). Earlier dates lack matching G2 data; these are not all races. Comparison is exploratory, not a prospective holdout since Dec 13 had already been observed at summary level. Vessel number is not verified actual course. No motor, grade, actual entry, before-race exhibition or weather fields in source rows.

## Pre-race condition counts
Each cell n/high/main/upset. No threshold adopted.

| condition | discovery | comparison |
|---|---|---|
| oneNational6 | 51/13/34/3 | 62/19/36/7 |
| oneTopGap10 | 16/4/10/1 | 29/7/16/2 |
| oneTopStrong | 17/4/10/2 | 33/7/21/3 |
| oneRank4plus | 42/21/16/8 | 44/19/19/8 |
| outerTop2 | 14/9/6/3 | 22/10/12/3 |
| outer2InTop3 | 49/22/24/8 | 50/22/23/6 |
| oneNationalBelow5 | 33/16/10/7 | 55/23/25/12 |

## Common venue counts
| venue code | discovery n/high/main/upset | comparison n/high/main/upset |
|---|---|---|
| 6 | 11/5/5/1 | 12/4/5/2 |
| 9 | 12/5/5/0 | 12/5/6/2 |
| 11 | 9/5/4/2 | 12/4/6/4 |
| 13 | 8/1/4/1 | 10/3/7/1 |
| 17 | 18/8/11/3 | 12/5/5/1 |
| 18 | 9/3/5/3 | 10/7/3/1 |
| 19 | 11/3/3/4 | 11/2/8/1 |
| 20 | 6/2/4/0 | 10/3/8/1 |
| 21 | 7/2/3/0 | 12/3/8/1 |
| 23 | 8/4/3/0 | 1/0/1/0 |

## Retrospective finish rank distribution
High payout 108: boat 1 first 34, top three 79; rank 1 first 25. Low payout 174: boat 1 first 135. High payout rank pattern repeatability exploratory check: frequency top ten in discovery with lexicographic tie break; no live prediction or adoption. Discovery high matching 20/48; comparison high matching 7/60; all-race matching 30/122 and 29/160. Existing G2 upset high matches 7/48 and 6/60. Small samples and arbitrary tie break; not proof of generalization.

Next: obtain verified earlier snapshots if available, pre-register feature tests and compare on independent subsequent dates. Separate race selection, outcome distribution, and G2/G2改. Missing features remain missing. Do not edit worker or deploy.
