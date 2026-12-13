# AXIS6 venue/date stratified sensitivity review

Source: same 1663 distinct races as b763cd19, legacy 568 (job151064493095), strict 1095 (jobs150888396081,150889578896). Split L=11/26–29, E=12/3–8, F=12/9–12. No new network requests to official race sources. Mantel-Haenszel descriptive odds ratios, stratified by date and venue; only strata with both exposure and outcome variation. No confidence intervals; repeated exploratory data, not prospective validation. Legacy cohort not authenticated morning_08. O=top three ability-ranked boats contain at least two boat numbers 4–6 and no boat 1. Boat numbers not actual courses.

Cells are OR (informative n / strata). Thresholds in yen.

| Contrast / threshold | L | E | F |
|---|---|---|---|
| O vs non-O >=3000 |2.947 (531/49)|1.424 (700/63)|3.518 (320/29)|
| O vs non-O >=5000 |1.812 (521/48)|1.615 (700/63)|2.782 (293/26)|
| O vs non-O >=10000 |1.298 (478/44)|1.138 (625/56)|1.825 (248/22)|
| Among O, gap23<5 vs >=5, >=10000 |0.899 (75/20)|1.431 (70/15)|0.857 (9/4)|
| localDelta.lead >0 vs <=0, >=10000 |1.629 (475/47)|0.907 (595/55)|1.129 (297/28)|
| Among O, localDelta.lead >0 vs <=0, >=10000 |1.299 (77/21)|1.165 (66/15)|3.750 (11/4)|

Last contrast especially sparse, cannot claim reproducible independent contribution. Gap23 unadjusted association reverses in two periods when stratified; not established. O direction remains positive but varies across periods; no causal, individual-race prediction, or return inference. Informative subsets vary by threshold; missing fields excluded only in relevant contrasts. No grade coverage or actual G2/G2-kai frozen outputs newly obtained. No coefficients, selection, worker, deployment, or production changes. Research record only.
