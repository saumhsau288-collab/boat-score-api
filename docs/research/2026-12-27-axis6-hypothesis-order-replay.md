# Hypothesis to ten candidate orders

Train Dec1–15 (1259), test Dec16–26 (1084, previously explored). Eight hypotheses evaluated on own trigger-matched races, same 10 orders, baseline (category marginal), hard event filter, scenario-only historical boat/rank templates, 5 scenario + 5 baseline fill, 5 template + baseline fill. No inputs from current outcomes. Ability ties for relative ranks use boat number. Main all prior payouts, hole 2000–5999, rough baseline >=4000/templates >=6000. Micro comparisons overlap; do not pool or claim independent. No deployment.

| scenario | n | baseline hits/return% | example scenario mode hits/return% | ex-largest % |
|---|---:|---|---|---:|
| main 1 ability top -> 1 wins |320|195/79.3|hard 195/79.3|76.2|
| main slow top2 -> both podium |286|156/78.4|template5 161/81.8|78.3|
| hole 1 ability bottom3 -> 1 not win |363|97/64.2|hard 70/91.1|77.4|
| hole dash best ability +5 -> ability top placed not win |196|59/58.8|hard 68/82.1|73.1|
| same hole |196|59/58.8|scenario only 43/105.9|76.7|
| rough dash best ability +5 and best mean ST .02 faster -> dash wins |85|14/51.0|hard 21/132.9|99.6|
| rough dash top2 -> >=2 dash podium |115|25/58.3|hard 22/59.0|48.8|
| rough dash best ability +5 -> dash win and adjacent podium |196|41/51.9|hybrid5 45/89.8|75.4|
| rough 4 vs3 ability +5 ST .02 faster -> 4 win and 5/6 podium |150|41/51.4|scenario only 22/76.1|56.6|

Best illustrative variants after inspection; not validated on independent dates. The rough dash-win hard filter improved 16.5% to 24.7% hit rate and >=6000 hits 2 to 4; still only 85 races, ex-largest below 100%. Hole scenario-only return >100% depends on one high payout and fewer hits. Hypothesis success is not sufficient, selection still needs testing. Next: prior-only selection of variant and race, compare fixed daily caps and untouched dates; retain original frozen Dec27 forecast.

Reproduce: `python3 scripts/axis6-hypothesis-order-replay.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-order-replay-report.json`.
