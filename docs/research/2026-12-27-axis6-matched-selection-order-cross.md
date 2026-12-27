# AXIS6 matched selection/order cross — 2026-12-27 JST

Research only; no deployment. 2026-12-16–26 previously explored verified retrospective sample. Selector calibration only earlier days; 10 distinct orders each. Historical old eligibility = saved morning-score 2/3 gap 8–10% (rough priority) or 3/4 gap 6–8% (hole). Old full main exclusion/deadline sorting not reconstructed. Each selector chooses from exactly the same legacy-eligible population, each chosen race is scored by both fixed order methods. New selector = prior-day fit of fixed 4000 marginal forecast; old selector = prior-day fit of fixed old focus forecast, not original selector in full. Return index at 100 yen per order, not real transactions.

| Selector | Orders | R | Hits | >=4000 hits | return % | excluding largest return % |
|---|---|---:|---:|---:|---:|---:|
| new | new | 110 | 43 | 6 | 101.33 | 81.31 |
| new | old | 110 | 31 | 0 | 41.88 | 38.45 |
| old | new | 110 | 26 | 4 | 50.20 | 37.77 |
| old | old | 110 | 33 | 4 | 56.74 | 41.28 |

New/new max 15: 165R 55 hits 78.25%; max 20: 219R 68 hits 77.83%. Rough-only new/new 110R 40 hits 100.81%, ex-largest 80.79%. The new/new 10R highest return is 22,020 yen; Dec26 alone 4/10 60.7%. Previously computed independent unrestricted new/new on same dates: 49/110, 9 >=4000 hits, 157.45% (sum of period returns), 126.84% excluding largest (33,680 yen). Hard legacy eligibility therefore reduced this retrospective result. Do not infer prospective performance; Dec27 immutable shadow forecast remains separate and unmodified.

Reproduce locally:
`python3 scripts/axis6-matched-selection-order-cross.py payout/payout-joined.json fresh26/holdout-joined.json oldscore/score-joined.json matched-selection-order-cross-report.json`

Next: pre-register a separate legacy soft-feature test on subsequent untouched dates; do not tune using same retrospective sample.
