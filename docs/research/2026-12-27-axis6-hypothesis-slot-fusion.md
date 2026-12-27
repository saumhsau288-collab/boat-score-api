# Position-level consensus and complement

Previously explored Dec16–26. Same exact disjoint baseline race selection as 06586e24567ac13544d8177e8cda11e54894af13. Initial scenario choice prior-day calibrated, missed template only strict historical misses. Six additional fusion modes: exact/partial rank consensus, 7 first + replacement of 2nd only, 3rd only, 2nd+3rd, 5 first + 2nd/3rd, and 7 first + joint positional support. First-event constraint preserved if active; candidates drawn from predicted orders only. Fixed 10 distinct orders. No current outcome or payout in forecasts, no deployment.

| Category/cap | baseline | initial hypothesis | 7+2nd-only complement | 7+3rd-only complement |
|---|---|---|---|---|
|main10|69/110 83.3%|70/110 84.6%|68/110 85.8%|68/110 84.3%|
|main20|136/220 81.3%|139/220 86.0%|130/220 80.2%|134/220 85.5%|
|hole10|38/110 63.2%|39/110 72.7%|38/110 93.4%|39/110 71.5%|
|hole15|65/165 73.1%|63/165 73.9%|59/165 87.0%|60/165 70.1%|
|hole20|84/220 73.5%|79/220 95.1%|72/220 99.8%|77/220 92.1%|
|rough10|33/110 137.3%|27/110 124.0%|25/110 115.5%|27/110 76.9%|
|rough20|49/220 61.8%|45/220 62.1%|44/220 62.0%|48/220 63.6%|

Hole 2nd-only complement ex-largest 80.8% (10R), 78.5% (15R), 77.1% (20R). Dec26 alone hole 2nd-only: 47.2%,23.8%,17.85% respectively. More favorable retrospective returns but fewer hits and no stable superiority. Independent selector hole10 first 70.4%, first intersection82.9%, second-only72.9%. No production adoption. Continue with untouched dates and targeted 2nd-place missing pattern analysis. Current frozen forecasts unchanged.
Reproduce: `python3 scripts/axis6-hypothesis-slot-fusion.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-slot-fusion-report.json`.
