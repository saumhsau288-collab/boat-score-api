# Selection for missed-only hypothesis forecasts

Reused Dec16–26. Early template calibration uses only strict Dec6–10 misses; late models only strict Dec6–15 misses. Earlier day calibration only, fixed 10 distinct orders. Fit target >=6000 hit, any hit, and high fit times sqrt of joint strict-upset+high-payout historical propensity. Legacy gates from verified saved morning score only, not full previous production rules. All selected races count regardless of actual payout; not current results. No deployment.

| Method (10 daily maximum) | R | Hits | >=6000 actual events | >=6000 hits | Return % |
|---|---:|---:|---:|---:|---:|
| high baseline high-target selector |110|31|28|5|135.7|
| new template10 high-target selector |110|7|22|1|18.5|
| template10 propensity blend |110|8|22|1|20.0|
| template10 on exact high baseline selected races |110|15|28|3|59.0|
| template10 old rough gate |110|9|26|2|39.8|
| template10 old hole gate |79|7|17|2|51.7|
| template10 old outer gate |91|10|20|2|75.4|
| high baseline old outer gate |95|21|23|0|37.0|

At template10 max20 high selector, 17/220 hits, 32.8% return; no strong improvement. Old outer gate relatively promising but different race counts due template eligibility and rankings; cannot claim same-race superiority. Ex-largest return 42.9%. Prior 224.2% was actual >=6000 outcome slice and unselectable directly; ex ante results fail to reproduce that. Preserve baseline; next investigate candidate-specific missed type and compare exact matched old outer cohort, fresh dates before any adoption. No live forecast change.
Reproduce: `python3 scripts/axis6-missed-template-selection.py payout/payout-joined.json fresh26/holdout-joined.json missed-template-selection-report.json oldscore/score-joined.json`.
