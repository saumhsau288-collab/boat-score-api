# AXIS6 research review: frozen outcome diagnostics — 2026-12-14 JST

Read-only log reanalysis, not a new prediction or coefficient update. Source jobs [Dec13](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49119236859/job/151096482981) and [Dec11–12](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49119236859/job/151096483273). Exactly 282 unique race date/venue/race identities, 119 paired before snapshots; overlapping with previous review, not additional samples. Model deployment 6307146f has passed the mock KV freeze regression; live Dec14 capture not yet verified. No live worker or archive changes.

## Outcome strata
O is at least two BOAT numbers 4–6 in archived ability top three and no boat 1 there. Inner is boat1 national/local >=6 and average ST <=.15, only if all three fields finite; missing separate. Category is the source row's existing category field, NOT an assertion of fixed 20-race membership. Dates Dec11–12 vs Dec13 are retrospective, not a genuine prospective holdout. Amounts are observed payout sums for hits, not a profitability forecast. Each endpoint has ten combinations; sums and maxima show dependence on exceptional results. Only positive integer payouts counted.

|period|stratum|N|>=3000|main hit|upset hit|neither|payout N|main return yen|upset return yen|main largest single|upset largest single|
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|discovery|all|122|48|58|16|48|122|99510|232880|7150|125780|
|discovery|O|21|13|9|4|8|21|22730|146400|6280|125780|
|discovery|notO|101|35|49|12|40|101|76780|86480|7150|60470|
|discovery|inner|28|5|22|2|4|28|31770|62960|3060|60470|
|discovery|notInner|92|43|35|13|44|92|66520|168710|7150|125780|
|discovery|innerMissing|2|0|1|1|0|2|1220|1210|1220|1210|
|discovery|main|34|7|23|3|8|34|34840|7420|7150|2810|
|discovery|upset|36|14|15|5|16|36|33480|13600|6280|3980|
|discovery|chaos|36|19|15|6|15|36|26550|149190|3410|125780|
|later|all|160|60|80|23|57|160|112280|109140|9020|20040|
|later|O|27|12|11|4|12|27|20720|8370|5660|2940|
|later|notO|133|48|69|19|45|133|91560|100770|9020|20040|
|later|inner|24|6|17|1|6|24|20520|2540|3300|2540|
|later|notInner|125|48|57|22|46|125|70900|106600|5660|20040|
|later|innerMissing|11|6|6|0|5|11|20860|0|9020|0|
|later|main|17|2|13|2|2|17|16120|4470|3300|2540|
|later|upset|19|5|10|4|5|19|11480|4790|2530|1510|
|later|chaos|20|11|8|4|8|20|22910|27190|9020|20040|
|all|all|282|108|138|39|105|282|211790|342020|9020|125780|
|all|O|48|25|20|8|20|48|43450|154770|6280|125780|
|all|notO|234|83|118|31|85|234|168340|187250|9020|60470|
|all|inner|52|11|39|3|10|52|52290|65500|3300|60470|
|all|notInner|217|91|92|35|90|217|137420|275310|7150|125780|
|all|innerMissing|13|6|7|1|5|13|22080|1210|9020|1210|
|all|main|51|9|36|5|10|51|50960|11890|7150|2810|
|all|upset|55|19|25|9|21|55|44960|18390|6280|3980|
|all|chaos|56|30|23|10|23|56|49460|176380|9020|125780|

## Where the ten-order prediction fails
Prefix availability from the archived diagnostics, not actual race dynamics. First = actual winner never appears first; second = winner present, actual first+second pair absent; third = first two present, exact triple absent. Counts use ALL races in the payout stratum, not only misses. Main and upset are separate endpoints.

|period|endpoint|payout stratum|first missing|second missing|third missing|exact|
|---|---|---|---:|---:|---:|---:|
|discovery|main|high|32|5|4|7|
|discovery|main|low|12|4|7|51|
|discovery|upset|high|24|10|7|7|
|discovery|upset|low|58|2|5|9|
|later|main|high|40|9|3|8|
|later|main|low|17|6|5|72|
|later|upset|high|34|10|10|6|
|later|upset|low|79|2|2|17|
|all|main|high|72|14|7|15|
|all|main|low|29|10|12|123|
|all|upset|high|58|20|17|13|
|all|upset|low|137|4|7|26|

## Next prospective comparison (freeze before results)
- Keep 12/14 deployed method unchanged. Compare old/new orders on same race and fixed category; report selection differences separately from order differences. Use existing AXIS_UNIFIED_COMPARISON including beforeArms; note old/new selection cohorts are not the entire day and the baseline is restricted to common eligible rows.
- Compare first/first-two/exact coverage for main/upset/chaos 10 in new and old orders if archived tickets available; keep combined20 separate, chaos research old outside10 vs new outside10 distinct from UI chaos upset10.
- O and inner as predeclared descriptive strata, not live rules. Motor missingness, exhibition ST, actual course and grade must not be imputed from results. Verify later independent dates and report full denominator. Compare payout sums only on verified payout subset; denominator ten *100 yen per race, never use all matched races when payout missing. Report max-payout sensitivity; no tuning on today's evaluation.
- First assess full eligible candidate pool and fixed selected cohort coverage; confirm timestamp, exclusions, refund status, and missing before snapshots. If no valid freeze, report unavailable rather than regenerate.
- No automatic promotion; no production or preview change in this research step.
