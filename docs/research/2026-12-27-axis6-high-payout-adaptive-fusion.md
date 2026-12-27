# AXIS6 adaptive high-payout order fusion (2026-12-27 JST)

Local compile and replay passed; scripts/axis6-high-payout-adaptive-fusion.py. Source artifact 17947726638. 2235 valid, 449 missing fields. Calibration 424 (Dec 11–15), later evaluation 976 (Dec 16–25); order models trained on prior period 835/1259. Same previously explored dates, not independent. Historical feature availability unverified. Only ability and average ST used in prediction and routing; fixed ten distinct orders, no race selection/deployment.

Six existing candidate order models. Three predefined classifications: ability (tight spread <10, dash best >=5 over slow best, slow best >=5 over dash best, mixed); start (difference of fastest mean ST in each group >.02, <-.02, otherwise similar); angle (4 vs 3 ability >=5 and ST not slower, or 4 ST >.02 slower, otherwise ability classification). Method picked in each class using early high-hit rates shrunk with 50 pseudo-races toward method's global early rate; class support <20 uses global early winner.

|method|later overall hits|>=4000 hits|>=8000 hits|return %|
|---|---:|---:|---:|---:|
|4000 marginal|254|40|16|76.0|
|4000 sequential|187|49|15|71.1|
|4000 pattern alternate|230|47|16|76.9|
|6000 sequential pattern|161|46|22|74.0|
|cross quota5|193|40|21|68.2|
|cross quota2|177|48|23|77.6|
|adaptive >=4000 ability|199|46|22|72.3|
|adaptive >=4000 start|190|52|17|75.0|
|adaptive >=4000 angle|191|46|18|67.5|
|adaptive >=8000 ability|193|40|21|68.2|
|adaptive >=8000 start|190|52|17|75.0|
|adaptive >=8000 angle|191|46|18|67.5|

Both early targets selected angle classification (32 >=4000, 14 >=8000 early); later 46 and 18 respectively, below strongest fixed alternatives. Start classification is later exploratory best >=4000 (52 vs 40 baseline; 29 gained, 17 lost). Similar fastest mean ST in slow and dash (within .02): 744 races, uses 4000 sequential; 43 high hits vs 29 baseline. Dash faster 106 races: 5 vs 6, slow faster 126 races: 4 vs 5; both use cross quota5. This route was not early-best. High return not demonstrated, no promotion. Candidate to freeze and test on genuinely new dates, then study track/grade and direct course 3/4 matchup; avoid grading or course fields that leak race outcomes.
