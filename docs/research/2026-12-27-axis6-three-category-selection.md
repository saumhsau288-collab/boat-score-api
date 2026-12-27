# Three-category retrospective selection and partial-day shadow 2026-12-27

Historical evidence reviewed: docs/research/2026-12-20-axis6-focused-orders.md. Five of six earlier >100% score-gap candidates fell below 100% on Dec17–19; rough 2/3 8–10% rank-adjacentFinish remained 110.83%. Earlier production main 1/5, 2/5, D, venue-specific and all other historical branches have NOT been fully reconstructed here. Old hole and rough frozen focus order candidates and eligibility reproduced, not full original main-exclusion/deadline sort. Legacy aggregate historical returns differ in period/population and cannot be pooled directly.

New matched retrospective Dec16–26 (previously explored), independent daily caps. Seven candidates, ten orders each, morning ability, average ST, saved score eligibility, nominal assumed 4 corner; no tilt. Model training through Dec15, fit only prior days. New hole target 2000–5999; rough target >=6000 (differs from old >=3000); baseline main any hit. Historical 10R cap:
| model | n | hits | target hits | return % |
|---|---:|---:|---:|---:|
| all_group |110|69|69|75.7|
| split_both |110|58|58|92.7|
| hole_band |110|40|14|68.9|
| old_hole |86|24|3|56.2|
| high_marginal |110|31|6|141.7|
| high6000_pattern |110|10|1|29.9|
| old_rough |110|25|4|83.3|

Partial-day live research dated Dec27, forecast created 14:41:59 JST from earlier saved morning snapshot (80 original eligible races; 66 remain after cutoff), frozen in commit dd6d6652083b536bc69eb7a9db8ddf6a2c9d673c. Main all_group, hole hole_band, rough high_marginal; fixed main-first, hole-second, rough-third no overlaps, ten each (30 distinct). Earliest selected deadline 14:57 JST. No current result/payout read by this forecast; no deployment. Historical metrics above are independent selections, not performance of this disjoint 30-race allocation. Must evaluate fixed disjoint method separately, and collect untouched future outcomes. Prior immutable Dec27 forecast artifact unchanged.

Reproduce: `python3 scripts/axis6-three-category-selection.py payout/payout-joined.json fresh26/holdout-joined.json oldscore/score-joined.json shadow27/shadow-input.json three-category-selection-report.json`. Live selection changes only for new execution; preserve already frozen file for settlement.
