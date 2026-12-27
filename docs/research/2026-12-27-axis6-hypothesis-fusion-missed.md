# Fusion of initial scenario hypotheses and missed-only hypotheses

Reused Dec16–26; early Dec11–15 forecasts trained on prior dates, late through Dec15. First scenario hard filter chosen from earlier-day fit. Later forecast templates trained exclusively on strict ability-upset misses Dec6–10 (early) and Dec6–15 (late). Fixed ten distinct orders, 7+3, 5+5, or up to 3 late candidates satisfying initial event constraint not already in first ten. No actual payout/result/couse/tilt/exhibition input. All selected races count. Matched comparisons use fixed disjoint baseline race selection main>hole>rough; independent fusion selector evaluated separately. Agreement features differ from earlier replay, so selected cohort varies between studies.

| Category, daily cap | Baseline hits/return | First only hits/return | First7+miss3 hits/return | First5+miss5 hits/return | Intersection hits/return |
|---|---|---|---|---|---|
|main10 (110)|69/83.3|70/84.6|63/77.4|48/57.3|70/84.6|
|hole10 (110)|38/63.2|39/72.7|34/75.4|26/59.1|37/69.1|
|rough10 (110)|33/137.3|27/124.0|23/89.7|22/65.6|27/124.0|
|main20 (220)|136/81.3|139/86.0|124/77.0|102/64.6|138/85.0|
|hole20 (220)|84/73.5|79/95.1|67/97.4|54/63.7|77/97.4|
|rough20 (220)|49/61.8|45/62.1|38/66.8|31/50.9|44/61.5|

Matched hole20 intersection 77/220 vs first 79, return 97.4 vs 95.1, ex-largest 74.8 vs 72.5. Both lower hit/return than desired. Independent hole10: first49/110 70.4%, intersection48/110 82.9%, late-only32/110 99.1% (ex-largest72.2%). Rough10 baseline remains stronger. Main initial scenario only, no useful later replacement. Neither old nor new missed template is ready for general replacement. Subsequent untouched dates and pre-registered gates needed; no deployment or alteration of frozen Dec27.

Reproduce: `python3 scripts/axis6-hypothesis-fusion-missed.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-fusion-missed-report.json`.
