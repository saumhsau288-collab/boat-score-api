# Venue and payout stratification of all-six position audit — 2026-12-14 JST
Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865 (jobs 151240546334 and 151240546606). Joined 714 all-six rows and 119 unique paired endpoint rows by date/venue/race. 22 races Dec 12, 97 Dec 13. Exhibition course, not boat number or actual race course; 26 boat-level differences between exhibition and actual course. All counts descriptive, same two dates as previous analysis, not independent validation. No predictor, deployment or archive changes.
## Venue denominators
Outer exhibition course >=4. Condition = score rank <=3 and average ST competition rank <=2. Counts top3/N.
|Venue code|All|Condition|Other|
|---|---:|---:|---:|
|6|17/42|6/9|11/33|
|8|11/27|4/7|7/20|
|11|8/33|4/8|4/25|
|12|11/27|5/8|6/19|
|13|6/27|2/3|4/24|
|15|8/30|6/9|2/21|
|17|14/48|4/10|10/38|
|18|8/24|1/5|7/19|
|19|9/30|3/5|6/25|
|20|6/15|2/3|4/12|
|21|6/18|2/5|4/13|
|22|9/33|3/9|6/24|
|23|1/3|0/0|1/3|
## Payout strata
52 races >=3000 yen, 67 below. Outer top3/N high vs low: all 61/156 vs 53/201; score+ST 19/37 vs 23/44; avg ST top2 28/57 vs 28/75; exhibition time top2 21/53 vs 13/50; inner exhibition course neighbor avg ST advantage >=.03 11/26 vs 15/46. Race-level high payouts with at least one outer score+ST candidate 32/72 vs without 20/47. Thus strong outer placement association is not itself a high-payout classifier.
## Same-race ten-order diagnostics
|Stratum|N|High payout|Morning main|Morning upset|Before main|Before upset|Winner outside exhibition course 1|
|---|---:|---:|---:|---:|---:|---:|---:|
|All|119|52|55|18|53|21|47|
|High|52|52|8|5|6|10|34|
|Low|67|0|47|13|47|11|13|
|Exhibition course 1 avg ST rank >=3|58|28|22|13|19|16|30|
|Exhibition course 1 avg ST rank <=2|61|24|33|5|34|5|17|
|Course 1 avg ST >=3 and score >=4 (ranks)|26|14|12|3|10|5|13|
|Course 1 avg ST <=2 and score <=3 (ranks)|54|20|30|3|31|3|14|
Outside exhibition course 1 does not necessarily mean outside actual race course 1. Payout is outcome only, never predeadline selection input. Date imbalance and sparse venue samples preclude coefficient changes. Motor/grade data unavailable here. Blue-frame outcome audit 49164099555 had zero current-day records before morning collection. Next: independent dates, venue-shrunk comparison and verified archived motor/grade evidence; keep G/G+ and G2/G2-before distinct.
