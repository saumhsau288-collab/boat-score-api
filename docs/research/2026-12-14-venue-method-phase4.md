# Venue-specific research phase 4 — selection calibration and motor coverage, 2026-12-14 JST
Research only; no app, worker, archive, or deployment changes. Sources: strict morning_08 coverage log jobs 150888396081 and 150889578896 (1095 unique race records, Dec3–12), motor aggregate audit [49115243812](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49115243812), job151083931287. Existing overlapping cohorts, not independent new data. Motor values are retrospective official program values and exhibition information, not proof of original capture. No grade verification. The motor aggregate is a different schema and cannot be joined to individual saved forecasts. No fabricated joint rows.

## Chronological race-level calibration
Train Dec3–8 712, test Dec9–12 383. Outcome label payout >=3000, not an input. O = at least 2 BOAT NUMBERS 4–6 in archived top3 and boat1 absent. Not actual/exhibition course. Compare national constant, national O-stratum rate, venue-only rate shrunk to national, and venue-by-O rate shrunk to corresponding national O stratum. Fixed 30 pseudo-observations for both venue variants, not optimized on test. Unknown venue/stratum automatically falls back to corresponding national rate. Only historical pre-race score ranks and venue used. This is calibration of a payout outcome, not a forecast of ticket accuracy or recommendation. No selection quota or new ticket forecasts created. Earlier dates already examined, so not prospective.
Train: {"all":{"n":712,"h":299},"o":{"n":194,"h":94},"not":{"n":518,"h":205}}. Test: {"n":383,"h":143}.
|Model|N|Observed high|Expected high|Brier loss|Log loss|
|---|---:|---:|---:|---:|---:|
|national|383|143|160.8385|0.2361|0.6652|
|national_O|383|143|157.4330|0.2303|0.6533|
|venue|383|143|157.4640|0.2391|0.6714|
|venue_O|383|143|155.6124|0.2327|0.6583|
Lower losses better. No thresholds adopted.
## Venue coverage
|Venue|Train n/high|Test n/high|Train O n/high|Test O n/high|National O test loss|Venue O test loss|
|---|---|---|---|---|---:|---:|
|1|0/0|0/0|0/0|0/0|—|—|
|2|0/0|10/5|0/0|3/2|0.6908|0.6908|
|3|12/5|0/0|3/1|0/0|—|—|
|4|0/0|0/0|0/0|0/0|—|—|
|5|12/4|11/1|4/2|3/1|0.5527|0.5170|
|6|12/6|11/5|4/4|4/3|0.6554|0.6268|
|7|24/11|23/5|8/2|4/0|0.6234|0.6392|
|8|57/28|12/3|20/13|3/2|0.5891|0.5840|
|9|0/0|34/16|0/0|4/2|0.7004|0.7004|
|10|35/11|35/16|13/6|7/5|0.6774|0.6869|
|11|56/26|10/5|15/8|0/0|0.7154|0.7059|
|12|32/16|0/0|12/7|0/0|—|—|
|13|12/6|35/4|2/1|5/2|0.5542|0.5859|
|14|35/19|12/3|13/5|5/2|0.6156|0.6852|
|15|43/18|10/6|7/5|1/1|0.7374|0.7410|
|16|0/0|22/9|0/0|1/1|0.6677|0.6677|
|17|57/21|35/15|11/5|7/6|0.6550|0.6515|
|18|66/25|9/3|20/9|2/1|0.6400|0.6311|
|19|41/16|38/12|8/2|7/4|0.6287|0.6401|
|20|34/14|23/11|5/4|5/3|0.6936|0.6950|
|21|32/9|22/8|9/3|2/1|0.6557|0.6524|
|22|54/23|8/5|15/6|0/0|0.7683|0.7478|
|23|44/17|23/11|8/2|3/2|0.6955|0.6988|
|24|54/24|0/0|17/9|0/0|—|—|
## Motor and exhibition group audit
M = motor2 >=40% AND exhibition top2. Other = all other cells. Inner/outer are source boat-number groups, not actual course. Periods early Dec3–8, late Dec9–12. Aggregate data only. First, combined second/third and top3 counts, no separate second/third inference. Require >=10 M and >=10 other boats in BOTH periods for an exploratory contrast; not independent boats or a sufficient statistical sample. No stage coefficient from these aggregates.
National source reconciliation: {"early_03_08":{"inner":{"M":{"n":213,"first":85,"secondThird":78,"top3":163},"other":{"n":1815,"first":488,"secondThird":695,"top3":1183}},"outer":{"M":{"n":137,"first":6,"secondThird":60,"top3":66},"other":{"n":1891,"first":97,"secondThird":519,"top3":616}}},"late_09_12":{"inner":{"M":{"n":88,"first":37,"secondThird":34,"top3":71},"other":{"n":875,"first":244,"secondThird":326,"top3":570}},"outer":{"M":{"n":72,"first":7,"secondThird":15,"top3":22},"other":{"n":891,"first":33,"secondThird":267,"top3":300}}}}
|Venue|Side|Early M n/first/2–3/top3|Early other|Late M|Late other|Early differences first/2–3/top3 (pp)|Late differences|Both periods >=10/arm|
|---|---|---|---|---|---|---|---|---|
|5|inner|4/0/2/2|32/9/10/19|1/0/1/1|32/9/12/21|-28.1/18.8/-9.4|-28.1/62.5/34.4|no|
|6|inner|6/3/1/4|24/4/7/11|4/1/1/2|29/9/11/20|33.3/-12.5/20.8|-6.0/-12.9/-19.0|no|
|6|outer|6/1/2/3|24/2/10/12|3/0/0/0|30/1/10/11|8.3/-8.3/0.0|-3.3/-33.3/-36.7|no|
|7|inner|5/3/2/5|67/18/27/45|10/8/1/9|59/14/25/39|33.1/-0.3/32.8|56.3/-32.4/23.9|no|
|7|outer|6/1/2/3|66/2/17/19|2/0/0/0|67/1/20/21|13.6/7.6/21.2|-1.5/-29.9/-31.3|no|
|8|inner|34/14/14/28|137/30/49/79|3/3/0/3|33/9/12/21|19.3/5.4/24.7|72.7/-36.4/36.4|no|
|8|outer|20/1/13/14|151/12/38/50|5/0/2/2|31/0/10/10|-2.9/39.8/36.9|0.0/7.7/7.7|no|
|10|inner|6/1/3/4|99/27/42/69|5/1/4/5|100/27/34/61|-10.6/7.6/-3.0|-7.0/46.0/39.0|no|
|10|outer|5/1/3/4|100/6/22/28|6/3/0/3|99/4/32/36|14.0/38.0/52.0|46.0/-32.3/13.6|no|
|11|inner|21/7/7/14|147/40/54/94|1/0/0/0|29/6/12/18|6.1/-3.4/2.7|-20.7/-41.4/-62.1|no|
|11|outer|13/0/6/6|155/9/45/54|1/0/1/1|29/4/7/11|-5.8/17.1/11.3|-13.8/75.9/62.1|no|
|13|inner|4/1/1/2|32/9/14/23|10/3/4/7|95/27/34/61|-3.1/-18.8/-21.9|1.6/4.2/5.8|no|
|13|outer|3/0/1/1|33/2/8/10|12/1/3/4|93/4/29/33|-6.1/9.1/3.0|4.0/-6.2/-2.2|no|
|14|inner|5/2/1/3|100/25/35/60|1/0/1/1|35/12/17/29|15.0/-15.0/0.0|-34.3/51.4/17.1|no|
|15|inner|9/5/3/8|120/29/46/75|1/0/0/0|29/6/10/16|31.4/-5.0/26.4|-20.7/-34.5/-55.2|no|
|15|outer|6/0/2/2|123/9/35/44|1/0/0/0|29/4/10/14|-7.3/4.9/-2.4|-13.8/-34.5/-48.3|no|
|17|inner|18/10/4/14|153/41/55/96|10/3/6/9|95/29/39/68|28.8/-13.7/15.0|-0.5/18.9/18.4|yes|
|17|outer|14/1/6/7|157/5/49/54|9/1/1/2|96/2/24/26|4.0/11.6/15.6|9.0/-13.9/-4.9|no|
|18|inner|17/6/6/12|181/55/71/126|1/1/0/1|26/8/7/15|4.9/-3.9/1.0|69.2/-26.9/42.3|no|
|18|outer|12/0/7/7|186/5/48/53|1/0/1/1|26/0/10/10|-2.7/32.5/29.8|0.0/61.5/61.5|no|
|19|inner|22/11/8/19|101/24/46/70|15/6/6/12|99/26/37/63|26.2/-9.2/17.1|13.7/2.6/16.4|yes|
|19|outer|14/1/3/4|109/5/25/30|12/2/4/6|102/4/29/33|2.6/-1.5/1.0|12.7/4.9/17.6|yes|
|21|inner|10/4/4/8|86/24/35/59|2/1/1/2|64/20/26/46|12.1/-0.7/11.4|18.8/9.4/28.1|no|
|21|outer|7/0/2/2|89/4/23/27|3/0/0/0|63/1/17/18|-4.5/2.7/-1.8|-1.6/-27.0/-28.6|no|
|23|inner|21/5/12/17|111/33/43/76|8/2/4/6|61/19/19/38|-5.9/18.4/12.5|-6.1/18.9/12.7|no|
|23|outer|10/0/5/5|122/6/28/34|4/0/1/1|65/2/22/24|-4.9/27.0/22.1|-3.1/-8.8/-11.9|no|
## Next gate
Preserve today's frozen unified selection. For the next stage obtain original predeadline all-six motor rates and exhibition observations on the SAME frozen races, date/venue/race/boat keyed with captured timestamps and verified grade only when present. Compare conditional rank models on later chronological blocks; avoid substituting retrospective official fields. Test race-selection endpoints (main10, upset10, separate research outside10) separately from payout labels. Report missingness, coverage, calibration and uncertainty; venue-specific coefficients not adopted on these results.
