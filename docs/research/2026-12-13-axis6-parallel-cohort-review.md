# AXIS6 parallel cohort review, 2026-12-13

Research only; no application or prediction changes. Derived directly from existing completed logs: legacy 568 rows [run49109101419](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49109101419), job151064493095, AXIS_COMPLETE_FEATURE_ROW; morning_08 1095 unique date/venue/race rows from jobs150888396081 and150889578896 (AXIS_COVERAGE_ROW). Motor audit [run49113344316](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49113344316). No new official site requests. Legacy has mixed individual-page and daily-list/K evidence and is not an authenticated morning_08 capture. Cohorts are distinct dates, but reused exploratory datasets, not prospective independent validation.

Each cell n / payout>=3000 / >=5000 / >=10000. L=11/26–29 legacy, E=12/3–8, F=12/9–12 strict morning_08. O=at least two boats numbered 4–6 in top three ability ranks AND boat 1 absent from top three. Boat number is not actual course.

| Group | L | E | F |
|---|---|---|---|
| All |568/257/169/88|712/299/216/117|383/143/85/48|
| O |156/98/58/27|194/94/75/34|66/38/22/11|
| Not O |412/159/111/61|518/205/141/83|317/105/63/37|
| archived localDelta.lead >0 |331/150/98/60|389/155/111/61|210/90/55/29|
| archived localDelta.lead <=0 |205/91/61/25|295/132/95/51|150/49/26/17|
| O and lead >0 |97/63/35/19|114/51/40/19|33/20/11/6|
| O and lead <=0 |53/30/21/8|73/40/32/14|31/17/10/5|
| O and rank2-rank3 gap <5 |72/48/31/15|96/46/38/20|37/23/14/8|
| O and rank2-rank3 gap >=5 |84/50/27/12|98/48/37/14|29/15/8/3|
| wind>=5 |85/34/24/12|45/18/12/7|34/14/12/8|
| wind<5 |213/97/65/37|585/246/177/94|307/115/62/37|
| wave>=5 |57/23/18/9|47/18/13/6|25/10/8/6|
| wave<5 |241/108/71/40|583/246/176/95|316/119/66/39|

Missing values excluded from relevant comparison only. Legacy 568 separate split 11/26–27 vs 11/28–29: top score boat 4 high payout 10/43 vs 10/48; whole sample 48/288 vs 40/280. Exploratory same dataset split, no top-boat-4 confirmation in strict morning cohort. No venue has >=10 O and non-O races in BOTH strict periods, so no stable venue-by-O conclusion at even that low threshold. Weather fields require timing verification; no causal or pre-race performance inference. O association for >=3000 has same direction across these datasets, not proof of ability to forecast a particular payout or profit. LocalDelta.lead signs and weather comparisons inconsistent. No grade or motor3 verification, no actual G2/G2-kai output or 12/13 frozen cohort comparison in this step. No new selection rule, no coefficients, no app changes. Further analysis: provenance and coverage for grades and racer ability, larger venue strata and prospective comparison on genuinely frozen outputs; do not treat outcome-time ST/course/deciding method as predictors.
