# Independent slow/dash full relative orders + adjacent ST

Exploratory Dec16–26, 1084 verified general races from reused data. Train through Dec15; 4 corner assumed, boat=course, tilt unavailable. Predict separate three-boat relative full-order distributions from prior normal verified results, then interleave using prior group patterns. ST pairwise correction compares smoothed relative finish likelihood with/without mean ST gap, conditioned on ability gap. Fixed 10 distinct orders, no current results as inputs. Fixed original baseline selector for top 10/15/20, no reranking. No deployment.

| Method | all hits /1084 | >=4000 hits | return % | fixed top10 hits /110 | >=4000 hits | return % |
|---|---:|---:|---:|---:|---:|---:|
| baseline |285|47|76.3|49|9|157.4|
| split |404|35|70.4|40|2|83.8|
| split inside ST |400|32|69.3|40|2|81.1|
| split boundary ST |406|37|70.3|39|2|80.2|
| split both ST |412|34|71.9|40|2|81.1|
| 5 baseline + 5 split both |362|41|73.7|42|5|99.3|

Full sample split both gains 239 misses-to-hits and loses 112 baseline hits; overall hit rate improves but high-paying hit count and simulated return decline. Fixed top10 split both gains 12 and loses 21. Fixed top20 split both 85/220 vs 84/220 but >=4000 hits 6 vs16 and return 72.5% vs114.3%. The new group relative model appears to favor low payout results; do not use it as replacement high payout method. Evaluate separately on future untouched dates and for main forecast, with a separate selection model only if preregistered. No change to Dec27 immutable forecast.

Reproduce: `python3 scripts/axis6-split-order-neighbor-pair.py payout/payout-joined.json fresh26/holdout-joined.json split-order-neighbor-pair-report.json`
