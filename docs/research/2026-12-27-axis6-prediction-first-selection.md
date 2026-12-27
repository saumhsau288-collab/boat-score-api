# AXIS6 prediction-first race selection (2026-12-27 JST)

Local compile and replay passed, script scripts/axis6-prediction-first-race-selection.py. Source payout join artifact 17947726638. 2235 valid, 449 missing fields. All eligible races get ten orders from each model before any selection. Model training Dec 1–10, calibration Dec 11–15 (424), late order-model training Dec 1–15, evaluation Dec 16–25 (976). Seven order-specific features (rank bin, boat tuple, combined rank/tuple, ability ranks, context, group composition, agreement) estimate smoothed historical order match rates and sum over projected mutually exclusive orders. Score based on candidate order hit irrespective of payout ("any"), hit with >=4000 payout ("high"), and geometric mean ("balanced"). Actual test outcomes never enter scores. Scores uncalibrated. Feature historical availability unverified, same previously explored data, no independent future test or production deployment. Available matched subset, not full national race count.

Selected by any-hit score for each model, 10 orders per race:
|model|daily count|total matches|all hits|>=4000 hits|>=8000 hits|return %|return excluding biggest single payout %|positive days / 10|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|4000 marginal|10|100|38|7|3|141.69|108.01|3|
|4000 marginal|15|150|56|9|5|123.71|101.25|5|
|4000 marginal|20|200|70|10|5|107.59|90.75|3|
|6000 sequential pattern|10|100|22|9|4|88.15|77.31|3|
|6000 sequential pattern|15|150|33|13|5|117.53|77.11|3|
|6000 sequential pattern|20|200|46|18|6|111.98|81.66|3|

All 976: 4000 marginal 254 hits, 40 high hits, 16 >=8000, 75.99%; 6000 sequential pattern 161 hits, 46 high hits, 22 >=8000, 73.95%. 4000 marginal selected 10/day high-score alone 113.4%, balanced 110.5%; any-hit score 141.69%. 4000 sequential and adaptive ST do not improve return via this selection (all tested below 100%). Adaptive best forecast any-hit selects 4000 marginal on all selected races. No result-conditioned filters. Max payout 33680 for 4000 marginal selected sets; 60630 for 6000 sequential pattern 15/20. Even after largest payout removed 4000 marginal 10/15 remain above 100 on these data, but positive days only 3/10 and 5/10, and 45 selection combinations examined on reused dates. Freeze model, selector and daily limit before evaluating genuinely new race days and full race coverage. No future performance guarantee. 
