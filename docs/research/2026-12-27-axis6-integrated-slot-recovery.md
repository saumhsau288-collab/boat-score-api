# Integrated category and slot-specific recovery

Reused Dec16–26. All category/slot models trained exclusively earlier missed-slot outcomes (Dec6–10 early, Dec6–15 test; baseline for omission through Dec5). Current predictor through Dec15; prior-day selector and risk models. Fixed 10 distinct orders, one candidate replacement preserves other 2 predicted positions; no actual current data. Disjoint main>hole>rough baseline race selection. Compare fixed slot main1/hole2/rough3, adaptive highest risk, and prior gain gate. Exactly same selected races across policies; cohort differs from preceding older selectors due agreement feature family.

| category/cap | base hits/return | adaptive top3/day hits/return | ex-largest adjusted % |
|---|---|---|---:|
|main10|69/110 78.2%|69/110 78.2%|75.0|
|main15|97/165 74.8%|97/165 74.8%|72.6|
|main20|130/220 73.4%|130/220 73.4%|71.7|
|hole10|41/110 80.5%|42/110 109.1%|76.1|
|hole15|69/165 81.5%|69/165 100.4%|78.4|
|hole20|89/220 79.7%|89/220 92.7%|76.2|
|rough10|31/110 132.6%|32/110 133.7%|88.4|
|rough15|42/165 94.3%|45/165 95.8%|65.6|
|rough20|49/220 75.8%|50/220 76.1%|53.4|

Hole10 adaptive3 changed 33, slots 1=26,3=7,2=0; gained3/lost2, target hits 11->13. Biggest payout dominates: ex-largest76.1%, Dec26 36.8%. Rough10 gained1 lost0, slot3 26/33, slot2 7/33; ex-largest88.4%, Dec26 51.9%. Fixed slot and prior gain gate do not improve reliably. No production adoption; no changes to frozen Dec27 forecasts. Next independent forward test with preregistered top3/day policy; analysis should not further tune reused period.

Reproduce: `python3 scripts/axis6-integrated-slot-recovery.py payout/payout-joined.json fresh26/holdout-joined.json integrated-slot-recovery-report.json`.
