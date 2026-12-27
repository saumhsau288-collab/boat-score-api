# AXIS6 prediction-first walk-forward (2026-12-27 JST)

Local syntax and replay complete. Script scripts/axis6-prediction-first-walk-forward.py. Source artifact 17947726638, 2235 eligible, 449 missing features. Same previously explored Dec 16–25 (976) evaluation days; not independent. Candidate 4000 marginal and 6000 sequential pattern. Any-hit order match fit only, 10/15/20 per day; prior dates used in all training; no same-day results in scores. Fixed order model trained through Dec 15; fixed selector uses Dec 11–15 predictions (from pre-Dec11 order train). Rolling selector expands with prior days' predicted orders and realized labels only after each day. Rolling order variant retrains before each day; rolling both uses out-of-time calibration predictions from Dec 6 onward. Morning feature timestamp not independently verified. No deployment. Flat 100 yen each of 10 distinct orders, matched subset only.

|4000 model policy|daily count|hits|>=4000 hits|>=8000 hits|return %|ex-largest %|positive days / 10|min leave-one-day-out %|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|frozen both|10|38|7|3|141.7|108.0|3|98.3|
|frozen both|15|56|9|5|123.7|101.3|5|96.9|
|frozen both|20|70|10|5|107.6|90.8|3|87.8|
|fixed orders rolling fit|10|44|9|4|165.8|132.2|6|121.0|
|fixed orders rolling fit|15|57|11|5|128.3|105.9|6|100.4|
|fixed orders rolling fit|20|75|14|5|115.0|98.1|4|95.8|
|rolling orders fixed fit|10|41|2|0|71.7|63.8|2|61.7|
|rolling orders fixed fit|15|56|5|0|67.1|61.8|3|59.9|
|rolling orders fixed fit|20|75|6|1|80.0|63.2|3|67.9|
|rolling both|10|47|4|0|84.7|76.7|4|78.4|
|rolling both|15|63|5|0|75.3|70.0|4|71.1|
|rolling both|20|85|9|2|101.1|84.3|3|87.2|

6000 model returns by daily 10/15/20: frozen both 88.2/117.5/112.0; fixed orders rolling fit 68.5/111.6/99.8; rolling orders fixed fit 58.0/91.5/87.1; rolling both 126.5/97.8/95.7. 6000 rolling both 10/day 126.5 falls to 65.8 excluding largest. 4000 fixed order rolling fit 10/day strongest exploratory observation, including leave-one-day-out. 100 races/44 hits, 9 >=4000, 6 >=6000, 4 >=8000. 10/15 alternatives retain >100 after removing single biggest payout and any one day separately; these are descriptive robustness checks, not prospective guarantees. Because results examined across all four policies on already reused dates, freeze policy before testing truly new data and national race coverage. No production approval.
