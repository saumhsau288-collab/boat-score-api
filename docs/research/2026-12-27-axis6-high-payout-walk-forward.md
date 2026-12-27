# AXIS6 high payout walk-forward (2026-12-27 JST)

Local syntax check and replay completed. Source: same verified payout join artifact 17947726638. Script: scripts/axis6-high-payout-walk-forward.py. 2,235 valid (449 missing morning fields). Each day from Dec 6 generates order predictions with a 4000+ conditional group model using strictly prior days. Selection models use only prior out-of-time predictions and their labels; Dec 16–25 evaluation, 976 candidates. Order training 1259–2113, selector calibration 817–1671. Same previously explored dates, not fresh independent data. Morning feature historical availability remains unverified. Daily top-k only from matched eligible sample. No deployment.

All 976: 286 overall hits, 33 >=4000 hits (3.38%), 13 >=8000 hits, flat return index 75.88%. Six selection methods, 10/15/20 per day. Results:
| selector | daily k | overall hits | >=4000 hits | >=8000 hits | return % | return excluding largest hit % | positive days / 10 |
|---|---:|---:|---:|---:|---:|---:|---:|
|payout_only|10|15|5|2|71.0|50.9|3|
|payout_only|15|28|6|3|69.2|55.8|3|
|payout_only|20|38|7|3|63.0|52.9|3|
|joint|10|16|2|1|63.7|30.1|2|
|joint|15|26|3|1|60.6|38.1|1|
|joint|20|35|4|2|55.8|39.0|1|
|two_stage|10|19|2|1|69.9|36.2|2|
|two_stage|15|28|4|1|65.3|42.9|2|
|two_stage|20|36|5|2|58.5|41.7|2|
|balanced|10|17|2|1|67.5|33.9|2|
|balanced|15|27|3|1|60.8|38.4|1|
|balanced|20|36|5|2|59.9|43.0|1|
|payout_x_any_hit|10|29|1|0|48.5|44.0|0|
|payout_x_any_hit|15|45|4|1|62.2|54.5|2|
|payout_x_any_hit|20|67|5|2|67.6|61.8|2|
|confidence|10|35|3|0|62.7|56.6|1|
|confidence|15|49|5|2|74.4|58.1|2|
|confidence|20|60|6|2|67.7|55.5|2|

Within-day random expected >=4000 hits: 3.3/5.0/6.7 for 10/15/20. None of 18 combinations reached 100%. Payout selection modestly enriches high outcomes (10/day: 43/100 vs 322/976 overall) but exact-order high hits only 5/100. Confidence 15/day has 49/150 overall hits but only 5 high hits; no improvement over random expectation. Previous fixed early-trained selector 116.3% and payout-only exploratory 135.2% not replicated under alternative rolling protocol, not a like-for-like rerun of frozen policies. No adoption. Next research should improve conditional order model itself (joint order patterns, first/second/third slot and dash/slow composition), then evaluate frozen candidates on new dates. No future performance guarantee.
