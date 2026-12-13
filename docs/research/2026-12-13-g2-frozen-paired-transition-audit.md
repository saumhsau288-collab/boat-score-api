# Frozen G2 paired outcome audit — 2026-12-13
Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49119005652; both jobs and artifact uploads succeeded. 119 same-race pairs of 282 verified morning outcomes. Only 12/12 (22) and 12/13 (97), before list unavailable 12/11. This before list requires validated tenTrial, so absence does not prove missing frozen snapshot.

| Cohort | N | Both hit | G2 miss / before hit | G2 hit / before miss | Both miss |
|---|---:|---:|---:|---:|---:|
| All |119|68|6|5|40|
| >=3000 |52|11|5|2|34|
| <3000 |67|57|1|3|6|

First mismatch stage (1st/2nd/3rd/exact): all morning 12/20/14/73, before 15/20/10/74; high morning 12/17/10/13, before 14/15/7/16. High transitions matrix rows morning stage, columns before stage: [[7,3,1,1],[4,9,2,2],[2,2,4,2],[1,1,0,11]]. Descriptive only, no causal attribution. Venue codes with changed exact totals: 6: 6/14 to 5/14; 18:5/8 to 3/8; 19:6/10 to 9/10; 8:3/9 to 4/9; 12:5/9 to 6/9; 13:7/9 to 8/9; 15:6/10 to 4/10. Sparse, not enough for venue deployment. No motor/ST omission flags on paired rows; actual motor percentages not returned by archivedAbilityStats. /api/research/before-observations provides independently verified archived exhibition/start/weather; must match date, race, deadline and capture time for exact snapshot association. No change to production, worker or model.
