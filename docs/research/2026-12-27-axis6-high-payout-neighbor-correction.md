# AXIS6 high-payout neighbor correction (2026-12-27 JST)

Local syntax check and replay completed. Script scripts/axis6-high-payout-neighbor-correction.py. Source artifact 17947726638. 2235 valid, 449 excluded for missing morning fields. Early 835 train / 424 test, late 1259 train / 976 test. 296 and 744 similar-ST races, respectively; similar ST = fastest average ST difference between slow and dash <=.02. 4000+ sequential base, reproduces existing baseline exactly per race. All 120 orders re-ranked, fixed 10 unique orders. Ability and average ST only; course=boat and 4 corner assumption. No actual payout, course, or outcome enters scoring. Same previously explored dates, historical feature availability unverified, not fresh independent validation. No race selection/deployment.

24 correction variants: ST, ability, both, 3/4 boundary only; applied to first, second/third or all slots; strengths .5/1. Smoothed log ratio per historical slot and neighbor context relative to boat/group rank. For ST context, focal faster/slower by >=.02 is a distinct bin; ability difference >=5 distinct. Early-selected high4000 = both first 1; high8000 = ST first .5; overall hit = both all .5.

| mode | similar-ST late (744) total hit | >=4000 hits | >=8000 hits | return index % | all 976 >=4000 hits |
|---|---:|---:|---:|---:|---:|
|baseline|155|43|12|78.3|49|
|early high4000 selected both first 1|152|40|11|74.9|47|
|early high8000 selected ST first .5|158|42|11|77.7|49|
|early overall selected both all .5|154|39|10|73.4|44|
|ST second/third .5|159|44|14|81.7|50|
|ability second/third .5|162|45|13|81.0|51|
|3/4 boundary all 1|156|45|15|82.9|52|
|3/4 boundary second/third 1|157|45|14|82.9|52|

Boundary all 1: 6 gained and 4 lost high hits vs baseline in similar-ST. Early similar-ST high hits 15 vs 15 baseline, >=8000 6 vs 7, return 74.5% vs 89.3%. Late better candidate is exploratory, not early selected. Early-selected corrections fail to improve target. Descriptive narrower slice with group ST difference <=.02 and course3/4 mean ST difference strictly under .02: 298 races, baseline 23 >=4000 hits, 8 >=8000, 105.0% return index; boundary correction 24, 8, 105.9%. Selected descriptively on same dates; incremental improvement small and no promotion. Need fresh validation with frozen rules / larger sample before selecting live. 
