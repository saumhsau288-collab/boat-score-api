# AXIS6 research — venue and paired prefix stability, 2026-12-14 JST

Research-only reanalysis of immutable saved forecasts, no model, worker, archive or deployment change. Sources: [Dec13](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865/job/151240546334), [Dec11–12](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865/job/151240546606). 282 unique morning outcomes; subset 119 frozen G2/G2-kai pairs (22 Dec12,97 Dec13), joined 714 unique-position rows (six boats per race; finish-order consistency verified). Same sample as previous study, not additional races or a prospective holdout. G2/G2-kai here mean existing pre-Dec14 saved methods, not today's new unified orders. No prediction of future returns.

Prefix stage 0=winner absent, 1=winner present but first-two pair absent, 2=pair present but exact triple absent, 3=exact. Combined stage is maximum across main and upset ticket sets; no combining fragments across tickets. Counts, not calibrated probabilities. Conditions use exhibition course, not actual course, except outcome labels. OuterScoreST: any exhibition course 4–6 with score rank <=3 and average ST rank <=2. OuterExST: any outer exhibition course with exhibition rank <=2 and average ST rank <=2. Course1Slow: course 1 average ST rank >=3. Wind >=3 m/s. AllNumeric: all six exhibition ST values numeric; other includes missing/non-numeric. Motor and grade unavailable in these paired rows.

## Race-level contrasts
|Stratum|N|G2/G2-kai main|G2/G2-kai upset|G2/G2-kai combined20|Old only/new only|Prefix improved/worse/tied|G2; G2-kai prefix stages 0/1/2/3|
|---|---:|---:|---:|---:|---:|---:|---|
|all|119|55/53|18/21|73/74|5/6|12/15/92|12/20/14/73; 15/20/10/74|
|high|52|8/6|5/10|13/16|2/5|11/10/31|12/17/10/13; 14/15/7/16|
|low|67|47/47|13/11|60/58|3/1|1/5/61|0/3/4/60; 1/5/3/58|
|day12|22|13/12|2/3|15/15|2/2|5/3/14|2/4/1/15; 2/2/3/15|
|day13|97|42/41|16/18|58/59|3/4|7/12/78|10/16/13/58; 13/18/7/59|
|outerScoreST|72|32/31|10/12|42/43|3/4|6/11/55|7/12/11/42; 10/14/5/43|
|outerScoreSTNo|47|23/22|8/9|31/31|2/2|6/4/37|5/8/3/31; 5/6/5/31|
|outerExST|39|21/21|4/5|25/26|1/2|3/5/31|2/7/5/25; 5/6/2/26|
|outerExSTNo|80|34/32|14/16|48/48|4/4|9/10/61|10/13/9/48; 10/14/8/48|
|course1Slow|58|22/19|13/16|35/35|2/2|3/7/48|6/11/6/35; 8/11/4/35|
|course1Fast|61|33/34|5/5|38/39|3/4|9/8/44|6/9/8/38; 7/9/6/39|
|allNumeric|45|17/18|8/8|25/26|1/2|6/6/33|5/10/5/25; 6/9/4/26|
|notAllNumeric|74|38/35|10/13|48/48|4/4|6/9/59|7/10/9/48; 9/11/6/48|
|windGE3|27|18/14|2/4|20/18|3/1|3/5/19|2/3/2/20; 1/7/1/18|
|windLT3|92|37/39|16/17|53/56|2/5|9/10/73|10/17/12/53; 14/13/9/56|

## Venue sample
|Stratum|N|G2/G2-kai main|G2/G2-kai upset|G2/G2-kai combined20|Old only/new only|Prefix improved/worse/tied|G2; G2-kai prefix stages 0/1/2/3|
|---|---:|---:|---:|---:|---:|---:|---|
|6|14|5/3|1/2|6/5|1/0|3/4/7|3/2/3/6; 2/4/3/5|
|8|9|3/3|0/1|3/4|0/1|2/0/7|1/5/0/3; 0/5/0/4|
|11|11|5/4|4/5|9/9|0/0|0/1/10|0/2/0/9; 1/1/0/9|
|12|9|1/2|4/4|5/6|0/1|1/1/7|2/1/1/5; 2/1/0/6|
|13|9|6/6|1/2|7/8|0/1|1/0/8|0/1/1/7; 0/1/0/8|
|15|10|4/2|2/2|6/4|2/0|0/3/7|0/3/1/6; 2/3/1/4|
|17|16|9/9|1/1|10/10|0/0|2/2/12|1/3/2/10; 1/2/3/10|
|18|8|4/3|1/0|5/3|2/0|0/3/5|2/0/1/5; 3/2/0/3|
|19|10|5/7|1/2|6/9|0/3|3/0/7|1/2/1/6; 1/0/0/9|
|20|5|4/4|1/1|5/5|0/0|0/0/5|0/0/0/5; 0/0/0/5|
|21|6|4/4|0/0|4/4|0/0|0/0/6|0/1/1/4; 0/1/1/4|
|22|11|4/5|2/1|6/6|0/0|0/1/10|2/0/3/6; 3/0/2/6|
|23|1|1/1|0/0|1/1|0/0|0/0/1|0/0/0/1; 0/0/0/1|

## Chronological repeatability
|Stratum|N|G2/G2-kai main|G2/G2-kai upset|G2/G2-kai combined20|Old only/new only|Prefix improved/worse/tied|G2; G2-kai prefix stages 0/1/2/3|
|---|---:|---:|---:|---:|---:|---:|---|
|outerScoreST 20261212|14|9/9|1/2|10/11|0/1|2/1/11|1/2/1/10; 1/1/1/11|
|outerScoreST 20261213|58|23/22|9/10|32/32|3/3|4/10/44|6/10/10/32; 9/13/4/32|
|outerScoreSTNo 20261212|8|4/3|1/1|5/4|2/1|3/2/3|1/2/0/5; 1/1/2/4|
|outerScoreSTNo 20261213|39|19/19|7/8|26/27|0/1|3/2/34|4/6/3/26; 4/5/3/27|
|outerExST 20261212|6|5/4|0/1|5/5|0/0|0/0/6|0/0/1/5; 0/0/1/5|
|outerExST 20261213|33|16/17|4/4|20/21|1/2|3/5/25|2/7/4/20; 5/6/1/21|
|outerExSTNo 20261212|16|8/8|2/2|10/10|2/2|5/3/8|2/4/0/10; 2/2/2/10|
|outerExSTNo 20261213|64|26/24|12/14|38/38|2/2|4/7/53|8/9/9/38; 8/12/6/38|
|course1Slow 20261212|6|4/3|0/1|4/4|0/0|0/1/5|0/1/1/4; 1/0/1/4|
|course1Slow 20261213|52|18/16|13/15|31/31|2/2|3/6/43|6/10/5/31; 7/11/3/31|
|course1Fast 20261212|16|9/9|2/2|11/11|2/2|5/2/9|2/3/0/11; 1/2/2/11|
|course1Fast 20261213|45|24/25|3/3|27/28|1/2|4/6/35|4/6/8/27; 6/7/4/28|
|windGE3 20261212|8|5/3|0/1|5/4|1/0|2/2/4|2/1/0/5; 1/2/1/4|
|windGE3 20261213|19|13/11|2/3|15/14|2/1|1/3/15|0/2/2/15; 0/5/0/14|
|windLT3 20261212|14|8/9|2/2|10/11|1/2|3/1/10|0/3/1/10; 1/0/2/11|
|windLT3 20261213|78|29/30|14/15|43/45|1/3|6/9/63|10/14/11/43; 13/13/7/45|

## Venue by date (N, G2 combined hits, G2-kai combined hits)
- 6: 20261212 7/3/2; 20261213 7/3/3
- 8: 20261212 0/0/0; 20261213 9/3/4
- 11: 20261212 0/0/0; 20261213 11/9/9
- 12: 20261212 0/0/0; 20261213 9/5/6
- 13: 20261212 0/0/0; 20261213 9/7/8
- 15: 20261212 0/0/0; 20261213 10/6/4
- 17: 20261212 9/8/8; 20261213 7/2/2
- 18: 20261212 3/3/2; 20261213 5/2/1
- 19: 20261212 3/1/3; 20261213 7/5/6
- 20: 20261212 0/0/0; 20261213 5/5/5
- 21: 20261212 0/0/0; 20261213 6/4/4
- 22: 20261212 0/0/0; 20261213 11/6/6
- 23: 20261212 0/0/0; 20261213 1/1/1

## Leave one venue out, combined20 delta
|Removed venue|N|G2-kai minus G2 hits|Old only|New only|
|---|---:|---:|---:|---:|
|6|105|2|4|6|
|8|110|0|5|5|
|11|108|1|5|6|
|12|110|0|5|5|
|13|110|0|5|5|
|15|109|3|3|6|
|17|103|1|5|6|
|18|111|3|3|6|
|19|109|-2|5|3|
|20|114|1|5|6|
|21|113|1|5|6|
|22|108|1|5|6|
|23|118|1|5|6|

## Next gate
- Small venue/date cells cannot establish venue-specific method superiority; freeze present coefficients and test independent dates. No cross-venue threshold or promotion from this sample.
- Keep paired prefix coverage separate from exact three-order outcome; better prefix need not mean higher exact accuracy. Use current read-only audit's diagnostics for Dec14 unified vs legacy.
- Motor and grade need original predeadline archived provenance; do not join retrospective values as if originally captured or infer grade from class. The archived motor study has aggregate rows only; cannot reconstruct this joint model from them. Check feature completeness before testing interactions, report coverage and missingness by venue/day.
- Earlier today: validation 49170188137 and read-only workflow 49170188149 succeeded; fixture runs do not verify Dec14 live data. No current-day outcome claims. Preserve comparison conditions for 21:00.
