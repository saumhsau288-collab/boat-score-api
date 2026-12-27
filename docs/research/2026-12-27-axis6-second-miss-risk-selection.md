# Selective second-place omission recovery

Reused Dec16–26 (1084) temporal replay. Target = actual 1/3 pair exists in 10-order hole marginal forecast but actual second absent from all second positions. 60/1084 (5.54%) events. Prior-date risk calibration from pre-race coverage/ability/mean-ST features; no current results, payout, exhibition, tilt or actual course. Initial forecasts through Dec15, early calibration Dec11–15 from earlier predictors. Fixed ten orders. Compare risk-only daily selector and identical original hole selector with selective replacements. No production deployment.

| selection | n | risk event count | base hits/return | replace1 hits/return |
|---|---:|---:|---|---|
| risk-only 10/day |110|15 (13.6%)|29/58.7%|32/67.5%|
| risk-only 15/day |165|23 (13.9%)|56/67.8%|58/73.3%|
| risk-only 20/day |220|27 (12.3%)|78/66.8%|79/72.6%|

Risk score enriches rare event retrospectively, but 95/110 risk-only 10R selections do not exhibit target event. Risk-only 10R replace1 recovers 4 baseline misses and loses 1; return still below original unrestricted hole selector.

Matched baseline 10/day: 40/110 75.3%; top1 risk/day replace1 41/110 77.1%, one recovery zero lost; ex-largest 66.5%. 15/day baseline 63/165 72.8%; top3 risk/day replace1 64/165 74.1%; 20/day baseline91/220 75.4%; top3 risk/day replace1 92/220 76.3%. Broader replacement or prior-gain gate underperformed. No stable superiority; one net gain per cap. Dec26 risk-only 15R had 1 event; replace1 35.9% vs 40.0%. Due reused dates and sparse observed events, no adoption. Next: evaluate risk model on untouched dates or derive first/third pair quality jointly with second miss; avoid treating event label as prospective fact. Saved Dec27 forecasts unchanged.

Reproduce: `python3 scripts/axis6-second-miss-risk-selection.py payout/payout-joined.json fresh26/holdout-joined.json second-miss-risk-selection-report.json`.
