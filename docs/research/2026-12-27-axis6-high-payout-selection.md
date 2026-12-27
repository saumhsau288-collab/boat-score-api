# AXIS6 high-payout selection replay (2026-12-27 JST)
Source: artifact 17947726638 from run 52039267997; scripts/axis6-high-payout-selection-replay.py plus conditional model script. Local execution and syntax check passed. 2,235 races with complete feature fields, 449 excluded. 835 training / 424 calibration / 1259 later order-model training / 976 later evaluation. Dates and features as previous report. Daily top 10,15,20 from available matched sample only. No claim of national coverage.

Six selectors compared: top-ten score concentration, high-payout likelihood, joint >=4000 payout and exact-order hit, combined, dash strength, weak inner. Logistic fits use only Dec 11–15 calibration cases. Early fitted scores are in-sample; selected joint high hit at 15/day for all three models; later dates are reused exploratory data, not independent. Score concentration is not a calibrated probability.

## Later results for early-selected joint-high-hit selector
| Training threshold | daily limit | races | all hit | actual >=4000 | >=4000 hit | >=8000 hit | flat return index % |
|---|---:|---:|---:|---:|---:|---:|---:|
|4000|10|100|11|41|5|3|89.2|
|4000|15|150|21|66|10|6|116.3|
|4000|20|200|29|85|11|6|96.6|
|6000|10|100|18|39|5|3|62.6|
|6000|15|150|30|56|5|3|53.9|
|6000|20|200|39|74|8|5|60.6|
|8000|10|100|16|39|6|1|57.6|
|8000|15|150|21|60|7|2|50.9|
|8000|20|200|30|78|7|2|45.1|

4000 model, no selection: 976 races, 254 overall hits, 322 >=4000 outcomes, 40 >=4000 hits (4.10% per race), 16 >=8000 hits, return index 76.0%. Joint 15/day: 10/150 high hits (6.67% per race), 21/150 overall hits (14%), 66/150 actual high payout (44% vs 33.0% unselected). Random within-day 15/day expectation 5.997 high hits, not a guarantee. Exploratory alternative 4000 model with payout-likelihood selection, 10/day: 100 races, 16 overall hits, 41 >=4000 outcomes, 10 >=4000 hits, 5 >=8000 hits, return index 135.2%; this rule is not the early-selected rule. Small counts, potentially dominated by high payouts.

Early 4000 model high-hit profile (18/424) versus all: ability spread 9.72 vs 11.88, dash best minus slow best 0.50 vs -0.63, 1 boat minus best other -4.22 vs -3.64, 4 vs 3 ability difference 1.00 vs -0.35, fastest dash ST advantage .0028 vs -.0013. Descriptive only. No production or UI changes. Historical feature availability remains unverified. Freeze candidates and evaluate new dates before adoption. 
