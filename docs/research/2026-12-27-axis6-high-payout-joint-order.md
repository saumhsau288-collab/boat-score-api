# AXIS6 high-payout joint order replay (2026-12-27 JST)

Local syntax check and replay completed, script scripts/axis6-high-payout-joint-order.py, same join artifact 17947726638. 2235 eligible, 449 missing features. Early train 835/test 424, late train 1259/test 976. Same dates already explored, not independent. Historical feature availability not verified. No current payout/outcome/course enters prediction; candidate prefix used to predict later positions, historical actual prefix only in training. Fixed 10 unique orders. No race selection or deployment.

Models use baseline conditional marginal, normalized slow/dash pattern, sequential order model (course-prefix conditional distribution smoothed to individual marginal and context), sequential with normalized composition, and additional composition context. Thresholds 4000/6000/8000. Early selection: 4000_sequential_pattern for >=4000 hits, 4000_sequential for >=8000 hits. These late results are not substantially better under both metrics; best late choices are exploratory.

| model | late total hits | >=4000 hits | >=8000 hits | return index % |
|---|---:|---:|---:|---:|
|4000 marginal|254|40|16|76.0|
|4000 pattern normalized|285|34|14|70.4|
|4000 sequential|187|49|15|71.1|
|4000 sequential pattern|186|42|12|65.7|
|4000 sequential context pattern|188|47|16|70.5|
|6000 marginal|212|36|18|66.8|
|6000 pattern normalized|227|36|17|66.7|
|6000 sequential|153|44|21|72.6|
|6000 sequential pattern|161|46|22|74.0|
|6000 sequential context pattern|156|46|21|74.4|
|8000 marginal|186|30|13|52.4|
|8000 pattern normalized|186|30|12|51.4|
|8000 sequential|123|35|15|47.7|
|8000 sequential pattern|116|34|16|56.5|
|8000 sequential context pattern|117|33|16|56.2|

Band counts: 460/194/91/51/180. 4000 marginal hits 161/53/14/10/16 vs sequential 93/45/24/10/15. 6000 marginal 132/44/11/7/18 vs sequential pattern 81/34/13/11/22. Overall hit rate and flat return index do not consistently improve. Early-selected 4000 sequential pattern yields 42 vs baseline 40 high hits; early-selected 4000 sequential has 15 vs baseline 16 >=8000 hits. Late-best improvements not independently confirmed. Next: combine conditional and marginal orders with fixed 10 unique candidates, measure paired gains/losses on chronological validation and genuinely new dates when available. 
