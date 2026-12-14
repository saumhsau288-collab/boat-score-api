# AXIS6 TRACE and omitted-input replay handover — 2026-12-14 JST

## Scope and confirmed evidence
Previous handover: 7b086e46. Read-only KV credential verified; no changes to deployed worker, production, saved archives or source authorization. Aggregate only.
- Run [49284360903](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49284360903): 768 morning rows, 577 eligible archive read candidates, 294 accepted, 119 baseline reconstruction exclusions, 164 invalid morning/result rows. Four and five native methods and separate official-only G+ compared on 83 earlier + 191 later common rows; original nine common cohort remains zero. G+ official-only must not be relabeled original G+.
- Later 191 rows native main10 hits: G2 77, G2 revised 78, weather 78, integrated 77, G 88, official-only G+ 87. G2 top-ranked three: 17 exact, 26 same boats wrong order, 148 different sets. Wrong order patterns: 132=14, 213=9, 231=2, 312=1, 321=0. Exploratory reused dates; no deployment decision.
- Run [49285133233](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49285133233): independent recent50-evidence keys directly checked for all 768 morning rows. Two keys on Dec 11, one predeadline but no matching before capture, one name/count mismatch under conservative normalized-name validation. Zero morning-hour supplement and zero valid-before-capture. No upstream permission or original TRACE prediction parity inferred.
- Run [49285679612](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49285679612): all 119 excluded reconstructions are intentional missing-input policies: ST-only 64, motor-only 44, both 11. Original saved G2 main10 hits 37/64, 22/44, 9/11 respectively, total 68/119; either20 79/119. Not compared with complete-input rows as if randomized. Remaining 164 invalid rows: 94 missing G2 prediction, 70 old/incomplete 20-order format (order/version/tickets flags overlap).
- Original G2 saved-only excluded group is not a recovered score cohort. No missing values are imputed from outcomes.

## Next active audit
Commit c21eb1824e8d83cd9f251df3629ddc1815a2ff9a, run [49286014706](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49286014706). Separate G2/G2 revised/weather/integrated missing-input replay, requiring saved method, timestamps, ordered tickets and exact policy flags/boat lists to match, with full120 ordering check. Earlier/later and policy-separated common cohorts; no admission to complete-input cohort. Offline fixture and isolated validation succeeded; actual replay was still running at last inspection. Read AXIS_POSITION_ARCHIVE_COVERAGE.omissionReplay from completed job before reporting counts.

## Remaining constraints
1. Inspect omissionReplay matched and commonFour by policy and period. If matched, preserve as distinct evidence; no mixing unless sufficient independent validation.
2. Original TRACE source explicitly not authorized in worker; no bypass, no retroactive replacement. Integrated TRACE original snapshots eligible from Dec 15 onward. Original nine real cohort cannot be claimed until legitimate predeadline inputs and all saved outputs exist.
3. Keep order diagnostics separate from three-place exact agreement and from main10/upset10 totals. Use fresh dates for selection confirmation. Existing work is retrospective and not an adoption decision.
4. Preserve F/capsize/refund exclusions, saved timestamps and immutable original predictions. No production deployment.
