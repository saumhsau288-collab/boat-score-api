# Legacy eligibility as a conditional payout modifier

Exploratory 2026-12-16–26, already visited dates. Exact fixed 4000 marginal 10 orders. Matched saved morning-score data only. Each day calibrated only previous race days; fixed cap 8000 and shrinkage 25 earlier hits. Predictive fit × smoothed capped payout conditional on past hits (not general payout occurrence); actual uncapped payout for evaluation. Other variants weak/half, and high payout hit probability half/full. No changes to app or today's frozen shadow forecast.

| Daily limit | Method | R | Hits | >=4000 hits | return % | ex-largest % | >100 days /11 |
|---|---|---:|---:|---:|---:|---:|---:|
|10|base|110|49|9|157.45|126.83|6|
|10|capped_pay_full|110|48|9|159.94|129.32|7|
|10|high_hit_half|110|49|9|159.37|128.75|6|
|15|base|165|65|13|129.03|108.62|7|
|15|capped_pay_full|165|66|10|124.33|103.92|6|
|20|base|220|84|16|114.26|98.95|5|
|20|capped_pay_full|220|87|15|115.67|100.36|6|

Dec26 alone return base vs capped full: 10R 73.4 vs 48.0; 15R 136.2 vs 73.87; 20R 107.35 vs 121.35. No clear superiority; retain unmodified baseline and test these fixed alternatives on untouched subsequent dates. Full old selector was not reproduced. Return index assumes equal 100 yen per order, no real transactions.

Reproduce: `python3 scripts/axis6-legacy-conditional-payout-bonus.py payout/payout-joined.json fresh26/holdout-joined.json oldscore/score-joined.json legacy-conditional-payout-bonus-report.json`
