# Outcome-derived race-shape hypotheses

Verified ordinary races: Dec1–15 discovery 1259, Dec16–26 temporal confirmation 1084 (previously explored, not independent). Boat=course, 4 corner assumed; pre-race proxy ability & average ST only. Payout/finish used only as labels. Candidate trigger search: per event, top two training lifts with >=70 trigger races, >=15 event hits and >=5pp lift, multiple comparisons unadjusted. This is descriptive association, not proof of causality. No 10-order forecasts evaluated here.

## Actual payout slices (confirmation)

| event | <2000 (501R) | 2000–5999 (323R) | >=6000 (260R) |
|---|---:|---:|---:|
| 1 not win |15.77|55.11|79.23|
| 1 outside podium |5.79|17.96|37.69|
| dash win |4.79|20.12|40.77|
| >=2 dash podium |10.38|27.24|40.38|
| dash win with adjacent podium boat |3.39|10.84|26.92|
| ability top placed but not win |44.11|38.70|36.92|
| ability lower3 win |15.37|23.53|44.23|

## Pre-race-trigger hypotheses (confirmation rates)

| trigger | event | discovery n/rate | confirmation n/rate | unconditional confirmation | >=6000 and event / confirmation n |
|---|---|---|---|---:|---:|
| 1 ability tied/top | 1 wins |376/73.14%|320/75.94%|57.29%|14/320|
| slow top2 ability | both top2 podium |357/59.38%|286/64.69%|47.60%|15/286|
| 1 ability bottom3 | 1 not win |417/58.99%|363/58.95%|42.71%|75/363|
| dash best ability advantage>=5 and fastest mean ST advantage>=.02 | dash wins |81/27.16%|85/44.71%|17.99%|9/85|
| dash top2 ability | >=2 dash podium |148/36.49%|115/48.70%|22.60%|13/115|
| dash best ability advantage>=5 | dash winner adjacent podium |168/15.48%|196/21.94%|11.25%|13/196|
| 4 vs 3 ability advantage>=5 and ST advantage>=.02 | 4 win and 5/6 podium |159/13.84%|150/18.67%|6.64%|5/150|
| dash best ability advantage>=5 | ability top placed but not win |168/50.60%|196/48.98%|40.77%|15/196|

Ability ties: top includes all tied maxima; ordered top2/bottom3 break ties by boat number. Relative ability scores not external official win rate. Trigger prevalence differs across periods. High payout occurrence is a separate question; e.g. overall >=6000 260/1084 or 23.99%, dash strong and fast trigger >=6000 only 21/85=24.71%, despite much greater dash win. Do not interpret hypothesis rate as trifecta hit rate. No deployment. Next: convert each confirmed event to candidate order constraints; compare fixed 10 orders to existing baseline on same selected races, using separate held-out dates.

Reproduce: `python3 scripts/axis6-hypothesis-discovery.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-discovery-report.json`
