# AXIS6 conditional high-payout replay (2026-12-27 JST)

Research only. Source artifact: axis6-slow-dash-payout-join, Actions run 52039267997, artifact 17947726638. Local executable: scripts/axis6-high-payout-model-replay.py.

2,684 matched races, 449 excluded because morning fields missing, 2,235 valid. Ability and mean ST only; lanes assumed boat numbers, slow 1–3 / dash 4–6. Actual payout used only for historical training subset and evaluation. No actual course, tilt, exhibition or outcome prediction inputs. Time-of-availability of historical ability/ST not independently verified. Reused exploratory date split; no independent forward test. No race selection or deployment performed.

Early: train Dec 1–10 (835), validate Dec 11–15 (424). Early-selected high>=2000 group and high>=8000 group for count of corresponding high hits. Late train Dec 1–15 (1259), test Dec 16–25 (976). All models score same races, 10 distinct orders each. High models use 75% conditional estimate and 25% all-trained probability prior.

Late actual payout band denominators: 460 / 194 / 91 / 51 / 180.

| Model | all hits | <2000 | 2000–3999 | 4000–5999 | 6000–7999 | >=8000 | flat return index % |
|---|---:|---:|---:|---:|---:|---:|---:|
| all_group |473|374|73|14|6|6|75.9|
| all_whole |443|348|74|8|3|10|76.7|
| high2000_group |343|250|64|17|6|6|64.4|
| high2000_whole |356|264|65|12|4|11|72.6|
| high4000_group |254|161|53|14|10|16|76.0|
| high4000_whole |273|186|57|11|6|13|65.2|
| high6000_group |212|132|44|11|7|18|66.8|
| high6000_whole |241|159|50|13|7|12|57.8|
| high8000_group |186|122|34|13|4|13|52.4|
| high8000_whole |225|153|43|10|5|14|63.1|

Early-selected 2000 group failed to improve >=2000 hits (93 vs 99 baseline). Early-selected 8000 group improved >=8000 hits (13 vs 6 all_group; 10 all_whole) but low overall performance. The >=6000 group has highest late >=8000 hits (18); this is exploratory, not independently selected. No model approved for production. Next: characterize pre-race confidence and test selection with future chronological holdout, not actual payout or result in selection.
