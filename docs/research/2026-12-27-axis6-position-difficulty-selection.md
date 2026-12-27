# Forecast position difficulty and pair selection

Reused Dec16–26 1084 verified general races. Fixed ten candidate orders for each experimental category (main all payout, hole 2000–5999, rough >=4000 baseline), train through Dec15. Early calibration Dec11–15 predictions trained through Dec10; subsequent prior-day only. Nine separate ranking targets: exact slot coverage (any of ten), actual pair present in same ticket, or actual pair present and remaining slot absent from all tickets. Not exact single order hit or wagering return for a pair. Features: pre-race forecast coverage, ability, mean ST; no actual result/payout in current selection. Independent top10/15/20 daily, no disjoint restriction. No deployment.

| Category | full single coverage 1/2/3 % | full pair coverage 12/13/23 % | independent selected 10R single % | independent selected 10R pair % |
|---|---|---|---|---|
|main|66.1/75.7/87.4|56.5/59.4/57.4|80.0/87.3/92.7|71.8/66.4/69.1|
|hole|68.0/78.3/80.9|56.5/54.2/52.8|80.9/92.7/92.7|70.9/70.9/62.7|
|rough|75.0/71.1/72.0|51.6/48.2/33.7|80.0/91.8/89.1|72.7/63.6/53.6|

Miss-one event (other actual pair present, actual remaining slot entirely absent), full vs targeted 10R/day:
|cat|miss1|miss2|miss3|
|---|---|---|---|
|main|8.3→16.4|6.6→17.3|2.5→12.7|
|hole|10.1→11.8|5.5→16.4|6.4→18.2|
|rough|5.8→7.3|10.1→20.9|11.5→31.8|

Rough miss3 selector 35/110, versus full ~125/1084. These are post-race recognized events ranked using earlier predictions; event selection is enrichment, not certainty. Pair-focused selectors return indices differ: hole pair12 63/110 exact hits and 96.0% return; rough pair23 50/110 exact hits and 102.9% return, but pair23 coverage only 53.6%. Future test on untouched periods needed. Next: train targeted third-place recovery from prior miss3 only and assess paired gains/losses, not blanket replacement. 
Reproduce: `python3 scripts/axis6-position-difficulty-selection.py payout/payout-joined.json fresh26/holdout-joined.json position-difficulty-selection-report.json`.
