# Payout bands and separate main selection

Exploratory reused Dec16–26 general verified races (1084), fixed 10 distinct orders. Predictors trained through Dec15, daily selection calibration on previous date predictions only. Assumed boat=course, 4 corner, tilt unavailable. All-payout group is an experimental unconditional predictor, not current production main forecast. Low payout (<2000) labels used only for earlier calibration. Payout band rows are outcome slices, not ex-ante selection.

| Actual payout | n | high baseline hit % | split both hit % | all payout group hit % |
|---|---:|---:|---:|---:|
|<2000|501|35.7|59.9|81.4|
|2000–3999|221|26.7|35.3|36.2|
|4000–5999|102|17.6|18.6|16.7|
|6000–7999|62|17.7|8.1|11.3|
|>=8000|198|9.1|5.1|3.0|

New split gains primarily on lower payout outcomes. Independent main selector by any-hit: all-payout group 70/110 (63.6%), split both 57/110 (51.8%). Low-payout-target selector: all-payout group 66/110 (60.0%), split both 64/110 (58.2%). At 20R, all-payout low target 136/220 (61.8%), any target 133/220 (60.5%); split low target 109/220 (49.5%). Same selected 110 races from all-payout any-hit selector: all-payout group 70, split both 45, high baseline 34. Selection fit here uses agreement among these four forecast models; therefore high-baseline independent selector is not identical to previous study. Actual payout is not known in advance.

Next: test group relative order trained on all payouts rather than only high payouts plus separate main ranking; compare fixed prior baseline on truly untouched dates. No deployment or changes to fixed Dec27 shadow forecast.

Reproduce: `python3 scripts/axis6-split-main-selection-replay.py payout/payout-joined.json fresh26/holdout-joined.json split-main-selection-report.json`
