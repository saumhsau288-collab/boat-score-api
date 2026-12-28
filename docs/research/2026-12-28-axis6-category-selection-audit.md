# AXIS6 category selection audit — 2026-12-28 JST

Evidence: [read-only replay](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/52286342595), commit `745051e6804e227116c76250f9e3b9803cb14f54`. [Isolated validation](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/52286342490) succeeded without deployment.

## Cohorts and safeguards

12/16–28, 1,900 unique non-pair-main candidates captured by fixed 09:10 JST; deadline greater than cutoff plus 8 min. No same-day outcomes in selection. Prior-day learning uses only settled records with recorded result capture by midnight. Ten distinct tickets. Refund/accident exclusion and pending results excluded from denominator. These are retrospective exploratory candidates, not actual saved predictions or prospective validation. Each category is independently selected; no combined cross-category performance claimed.

## Main outcomes

| Category / selection | Tickets | Settled | Hits | Hit rate | ROI | ROI minus greatest winning payout, cost unchanged |
|---|---|---:|---:|---:|---:|---:|
| Hole: fixed scenario mass-weighted top 20/day | G2 | 230 | 135 | 58.7% | 68.9% | 63.1% |
| Same | role | 230 | 146 | 63.5% | 87.7% | 80.1% |
| Same | exact third rate | 230 | 136 | 59.1% | 98.5% | 85.6% |
| Rough: prior-day learned top 20/day | exact third | 191 | 79 | 41.4% | 109.4% | 98.9% |
| Rough: prior-day learned top 20/day | adaptive attack/role-exact | 190 | 83 | 43.7% | 115.6% | 105.0% |

Rough adaptive: target payout >=8000 appeared in 42 of 190 settled races; 5 target hits. Late (12/26–28): 52 settled, 23 hits, 44.2%, ROI125%, trimmed99.6%. Hole exact late: 32/50, 64%, 185%, trimmed126%. Early results were variable.

The prior-day learned candidates were ranked **top 20, not a proven eligibility threshold**. The trial shrinkage gate (estimated target-hit probability >= prior pooled + 0.015) selected **zero rough candidates across all tested methods/days**. Hence do not adopt top-20 research as a real qualifying-only policy; next assess quantile/absolute probability gates and prospective performance. Strict rough order restriction generally reduced exact hit rate. No claim of guaranteed return.

## 12/28 rough-zero confirmed

Frozen `axis6_legacy_main_hole_new_rough_independent_v2` at 09:10:08 JST: collected180/180, gradeComplete=false, generalCount=0, eligible=0, main8/hole6/rough0, references0. Actual old assignment had seven verified rough ten-ticket sets. Input for v2 rough was restricted to verified GENERAL grade, and v2 rough did not use the legacy rough fallback. Exact reason for grade acquisition/verification failure itself remains unknown, not inferred.

Current branch already includes `axis6_four_category_unified_v3` from 12/29, which reads independent verified legacy rough and preserves wide or original orders even if new grade data unavailable. Worker loader supplies rough independently; mixed freeze allows final partial grade attempt. Deadlines, validated tickets, category cap and duplicate signature restrictions still apply. 12/29 live freeze/deployment has not been verified. Do not mutate 12/28 frozen data.

## Adoption

Keep favorite unchanged. Compare hole exact-third and role ranking, and rough prior-day ranked adaptive/exact-third as research only. Next test genuinely eligible-only thresholds, compare payout-band target hit counts, same-day matched baselines and later unseen dates. Separate missing-data diagnosis from forecast quality.
