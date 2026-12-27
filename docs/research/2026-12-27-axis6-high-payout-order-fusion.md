# AXIS6 fixed-ten order fusion (2026-12-27 JST)

Local compile and replay completed; scripts/axis6-high-payout-order-fusion.py, source join artifact 17947726638. 2,235 valid, 449 missing features. Early train/test 835/424 and later train/test 1259/976. Same already explored dates; not new independent evidence. Historical ability/ST availability unverified. Only ability/ST enters score; outcome and payout used for training/evaluation. No adoption, selection or deployment.

35 fusion configurations across 5 pairs, 2/4/5/6/8 fixed A quota with B filling to ten distinct orders, reciprocal rank and alternating. Mean overlap between A/B: 4000 same 4.54, 4000 pattern 4.41, 6000 same 4.45, cross 4.37, cross sequential 6.45. All candidate outputs exactly 10 distinct orders, asserted.

Early-selected variants and late comparisons:
| model | all hit | >=4000 hit | >=8000 hit | return % | high gained/lost vs 4000 marginal |
|---|---:|---:|---:|---:|---:|
|4000 marginal|254|40|16|76.0|0/0|
|4000 sequential|187|49|15|71.1|29/20|
|6000 sequential pattern|161|46|22|74.0|25/19|
|early selected >=4000: 6000_same quota4|174|40|19|69.8|19/19|
|early selected >=8000: cross quota5|193|40|21|68.2|15/15|
|early selected overall: 4000_same alternate|221|42|15|72.5|14/12|
|exploratory cross quota2|177|48|23|77.6|24/16|
|exploratory 4000_pattern alternate|230|47|16|76.9|17/10|
|exploratory 4000_pattern rrf|229|45|17|77.9|16/11|

Cross pair: 4000 marginal + 6000 sequential pattern. Early selected ratio 5:5 for >=8000 hits, improves 16 to 21 vs 4000 marginal but not 22 from 6000 sequential pattern alone. Early chosen >=4000 fusion has no net gain vs baseline. Late exploratory 2:8 cross increases >=8000 hits to 23, but not validated. All returns under 100%. No demonstrated consistent fusion dominance. Further research: paired errors, race-type dependent fusion rather than fixed ratios, freeze and test new dates when available. 
