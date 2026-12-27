# AXIS6 independent high-payout selection strategies

Local compile and replay passed, script scripts/axis6-independent-high-payout-strategies.py. Sources: historical payout artifact 17947726638, Dec26 holdout 17954903562, archive score join artifact 17955512371. Old focus exact port verified in previous research. Each strategy generates ten orders and uses its own prior-day prediction-fit calibration. New modern fit unchanged. Old pool restricted by archived score share: rough 2/3 8–10 (priority), hole 3/4 6–8, outer top2 subset. Old main exclusion and original deadline ordering not restored. Legacy category-specific calibration uses prior eligible predicted orders only. Conditional fusion uses old hole focus or rough rank-adjacent 5 plus new sequential unique orders. Daily cap 10/15/20 with no backfill for standalone strict gate; portfolio reserves old-focus places then fills from new unique races; 25/50/75% quotas. No current payout/result in selection. Same previously explored Dec16–25 and Dec26 already examined, not independent. No deployment.

|method|daily cap|Dec16–25 n|overall hit|>=4000 hit|return %|ex-largest %|Dec26 n|hit|return %|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|new|10|100|44|9|165.8|132.2|10|5|73.4|
|new|15|150|57|11|128.3|105.9|15|8|136.2|
|new|20|200|75|14|115.0|98.1|20|9|107.3|
|old combined focus|10|100|30|2|48.8|31.8|10|3|135.9|
|old rough|10|100|27|3|76.6|53.1|10|4|140.3|
|old rough|15|143|35|4|70.8|54.3|15|7|121.7|
|old outer|10|87|22|1|52.8|37.7|8|4|183.0|
|old hole|10|79|23|2|54.1|32.6|7|1|15.0|
|conditional fusion|10|100|22|5|74.9|57.9|10|0|0.0|
|conditional fusion|15|150|34|9|83.5|71.8|15|1|2.9|
|portfolio old 25%|10|100|41|8|127.3|105.3|10|4|48.0|
|portfolio old 25%|20|200|72|10|102.5|85.6|20|9|112.2|
|portfolio old 50%|20|200|71|10|104.8|88.0|20|8|104.7|

Independent strategies have different strengths by date; neither fixed fusion nor fixed portfolio demonstrates stable superiority. Keep new 10/15 and old rough/outer separately as research comparisons; no adoption or retroactive primary change. To evaluate on new days, persist separate forecasts before actual outcomes and measure by method and day. 
