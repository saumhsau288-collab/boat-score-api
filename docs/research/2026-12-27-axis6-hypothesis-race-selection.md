# Hypothesis-specific race selection vs baseline cohort with order adjustment

Reused Dec16–26. Early calibration Dec11–15 predictions trained Dec1–10; later order models train through Dec15. Fit only earlier days. Hypothesis-specific score shrunk toward category fit with 50 race pseudo-count. 10 distinct orders, once per race per category. Main any-hit, hole hit 2000–5999, rough hit >=6000. Disjoint priority main>hole>rough. No backfill for short hypothesis cohorts. No live forecast change or deployment. New agreement features differ from earlier three-category replay, so baseline metrics differ slightly.

Independent 10R/day: base vs adaptive hypotheses: main 71/110 78.9% vs 63/110 71.0%; hole 38/110 66.0% vs29/110 58.3%; rough31/110 141.2% vs22/110 40.5%. Rough hard hypothesis selector 16/110 106.4% (same selected race baseline 37.8%; ex-largest 79.7%) still below unrestricted baseline. Preserve baseline race selection and apply hard hypothesis order filter only if eligible:

| category | daily cap | baseline hits -> hybrid-policy hits | baseline return -> hybrid-policy return % | ex-largest % |
|---|---:|---|---|---:|
| main |10|71->72 /110|78.9->82.8|77.4|
| main |20|134->138 /220|72.7->79.2|76.5|
| hole |10|44->43 /110|71.8->78.6|68.5|
| hole |15|63->68 /165|71.2->91.4|79.8|
| hole |20|84->82 /220|75.3->87.5|78.8|
| rough |10|30->26 /110|120.9->112.2|66.9|
| rough |15|43->39 /165|96.3->95.1|64.9|
| rough |20|40->40 /220|67.1->73.1|50.4|

Table is disjoint; main then hole then rough, exact same selected races per matched comparison. No stable superiority; hole still <100% and rough 10R worse. Main slightly improves hit rate. Dec26 alone for disjoint 15R hole adjusted returns 35.7%. Do not adopt based on reused data. Next test constrained orders only for selected validated scenario with prior-day rule & untouched dates. Current fixed Dec27 forecast unmodified.

Reproduce: `python3 scripts/axis6-hypothesis-race-selection.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-race-selection-report.json`.
