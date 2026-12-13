# Venue-specific method research phase 1 — 2026-12-14 JST
Sources: [paired audit](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865), jobs 151240546334 and 151240546606. 282 unique morning records, subset 119 matched frozen G2 and G2-kai. No live model, archive or deployment changes. Same existing research cohort, not new samples. Dec12 training 22 pairs, Dec13 chronological evaluation 97 pairs; previously observed days, so exploratory, not independent prospective confirmation. 

## Rule comparison
Each endpoint independently evaluated: main10, upset10, combined20. A national choice picks G2-kai only when its training hit count strictly exceeds G2, ties choose G2. Venue rule uses the venue training difference if minimum n met, otherwise national choice. Test outcomes never used to select the rule. The n1/n8/n30 variants are sensitivity tests, not validated thresholds. For combined20 the entire method is chosen together, not independent main and upset concatenation. "Changed" is method-choice difference versus national train rule. Hit improvements/losses are paired versus always G2. All test races retained including venues without training data.

### main
Train n=22, G2 hits 13, G2-kai 12; national choice G2.
Venue training n / before-minus-morning hits: 6: 7/-2; 17: 9/0; 18: 3/0; 19: 3/1.
|Policy|Test n|Hits|Before choices|Changed vs national|Gain vs G2|Loss vs G2|
|---|---:|---:|---:|---:|---:|---:|
|always_morning|97|42|0|0|0|0|
|always_before|97|41|97|97|3|4|
|national_train|97|42|0|0|0|0|
|venue_any|97|43|7|7|1|0|
|venue_n8|97|42|0|0|0|0|
|venue_n30|97|42|0|0|0|0|

### upset
Train n=22, G2 hits 2, G2-kai 3; national choice G2-kai.
Venue training n / before-minus-morning hits: 6: 7/1; 17: 9/0; 18: 3/-1; 19: 3/1.
|Policy|Test n|Hits|Before choices|Changed vs national|Gain vs G2|Loss vs G2|
|---|---:|---:|---:|---:|---:|---:|
|always_morning|97|16|0|97|0|0|
|always_before|97|18|97|0|5|3|
|national_train|97|18|97|0|5|3|
|venue_any|97|18|85|12|5|3|
|venue_n8|97|18|90|7|5|3|
|venue_n30|97|18|97|0|5|3|

### combined
Train n=22, G2 hits 15, G2-kai 15; national choice G2.
Venue training n / before-minus-morning hits: 6: 7/-1; 17: 9/0; 18: 3/-1; 19: 3/2.
|Policy|Test n|Hits|Before choices|Changed vs national|Gain vs G2|Loss vs G2|
|---|---:|---:|---:|---:|---:|---:|
|always_morning|97|58|0|0|0|0|
|always_before|97|59|97|97|4|3|
|national_train|97|58|0|0|0|0|
|venue_any|97|59|7|7|1|0|
|venue_n8|97|58|0|0|0|0|
|venue_n30|97|58|0|0|0|0|

## Morning venue inventory (24 venues)
Cells N/main hits/upset hits/payout>=3000; missing venues are zero coverage, not zero success rates.
|Venue|Dec11–12|Dec13|
|---|---|---|
|1|0/0/0/0|0/0/0/0|
|2|0/0/0/0|0/0/0/0|
|3|0/0/0/0|0/0/0/0|
|4|0/0/0/0|0/0/0/0|
|5|0/0/0/0|0/0/0/0|
|6|11/5/1/5|12/5/2/4|
|7|12/8/0/3|0/0/0/0|
|8|0/0/0/0|12/4/0/5|
|9|12/5/0/5|12/6/2/5|
|10|11/3/2/7|0/0/0/0|
|11|9/4/2/5|12/6/4/4|
|12|0/0/0/0|11/2/4/5|
|13|8/4/1/1|10/7/1/3|
|14|0/0/0/0|0/0/0/0|
|15|0/0/0/0|12/6/2/7|
|16|0/0/0/0|12/7/1/2|
|17|18/11/3/8|12/5/1/5|
|18|9/5/3/3|10/3/1/7|
|19|11/3/4/3|11/8/1/2|
|20|6/4/0/2|10/8/1/3|
|21|7/3/0/2|12/8/1/3|
|22|0/0/0/0|11/4/2/5|
|23|8/3/0/4|1/1/0/0|
|24|0/0/0/0|0/0/0/0|

## Protocol for next phases
Freeze today’s deployed unified coefficients. Collect chronological predeadline paired G2/G2-kai and unified legacy/new forecasts by venue, phase, endpoint and fixed category. Separate common nationwide base and venue deviations. Start with national fallback; a 30-pair venue threshold is a research screening minimum only, never enough by itself. Use at least two disjoint chronological blocks and evaluate later held-out dates, avoid selection on the evaluation dates. Record paired gain/loss, hit/payout coverage, and uncertainty. Main/upset category choice separate from combined20, never use actual payout, actual course, or actual ST as a prediction input. Motor/grade must have archived original timestamps; missing values separate. No coefficient promotion from this sample. Future stages: regularized venue-specific rank-stage offsets, then independent race-selection and order comparison, then blue-frame eligibility only if verified on independent dates. 
