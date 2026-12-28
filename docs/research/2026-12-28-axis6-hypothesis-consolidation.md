# AXIS6 hypothesis consolidation — 2026-12-28

Status: research inventory and integration contract only; no runtime changes.

## Verified code entry points
- worker.js: axisPolicyOrders, axisPolicyMain, axisPolicyFocus, axisRerankV6, axisCategoryTickets, axisKeepFour, axisStAdjacentOrders, axisFusionOrders, axisFusionPlan, axisFocusChoose, axisUnifiedProfileReRank, axisNewResearchForecastCore, axisG2Projection, axisG2UnifiedSelect.
- scripts/axis6-ichigeki-selection.mjs: buildProfiles, pooledIndex, pooledEstimates, pooledPrediction, selectIchigeki.
- .github/workflows/axis6-ichigeki-neighbor-repeat-robustness.yml: research-only duplicate weighted scoring implementation; baseline parity assertion against pooledPrediction.

## Integration contract
Keep selection and order generation separate. Keep main, upset, chaos and ichigeki independent; preserve existing active policies, frozen predictions and storage keys until parity and forward evaluation pass. Do not deploy to production. Use preview only.
Group hypotheses into base ability (national/local/class/grade), course-specific finish probabilities, start (historical and exhibition separately), attack type and adjacent resistance/following, venue, and live-only features. Do not multiply correlated evidence twice. Treat keep-four and rank windows as candidate filtering, not independent evidence. Enumerate distinct valid triples; compare equal ticket counts. Keep actual results, actual current-day ST/course, and payouts out of prediction features.
First consolidate research implementations by extracting shared scoring with exact baseline parity; then run ablations of each feature group, not additive blanket boosts. Missing inputs must not be fabricated. Morning must not use exhibition. Exclude accident/refund records from metrics; retain saved results.

## Verified recent result
Run 52233930581, commit 4f2250ee843a2295693f37d7055739de2fbd523e, success. 12,515 source races, 4,251 initial training, 8,264 evaluation. Strict inner-weak baseline 33/160, ROI 99.62%; outer boost 35/160, ROI 101.26%; earlier 14/57 ROI 63.05%; December 21/103 ROI 122.41%. Removing largest payout while retaining stake gives 70.79%, top three 55.29%. Earlier cohort refund status unverified; retrospective reconstructed, not original as-of cards. Do not promote neighbor boost based on this evidence.

## Next gate
Inventory actual call sites and active policy dates; verify morning and individual routes independently. Compare existing baseline and grouped variants on identical race sets and date-separated evaluation, report selected counts, hits, accident exclusions, coverage and payout concentration. Preserve current behavior unless verified improvement generalizes. This document does not certify full inventory or deployment.
