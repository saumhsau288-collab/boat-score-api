# Venue-specific research phase 2 — conditional rank calibration (2026-12-14 JST)
Research only; not deployed, not a betting recommendation. Source: [119 paired archived races](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865), jobs 151240546334/151240546606. 714 boats, 119 races, full six-boat validation of identities, exhibition courses and finishing order. Same cohort as phase 1, not 119 new races. Dec12 training 22 races, Dec13 evaluation 97 races. Only 26 evaluation races at previously seen venues; 71 fallback to national. Prior results already observed, not a prospective holdout. Motor and race grade unavailable, no imputation, no use of actual course or actual ST. 

## Experimental model
Separate conditional softmax for first, second and third positions. Features: exhibition course 1–5 dummies (6 reference), (3.5-scoreRank)/2, (3.5-averageSTRank)/2, (3.5-exhibitionRank)/2, (national-5)/2. All are recorded predeadline. Fit using 22 training races, L2=4, batch gradient descent 600 steps, step .025, zero initialization, sum conditional negative log likelihood plus lambda/2 times squared coefficients. Second/third condition on removal of actual prior finishers ONLY to fit and score conditional likelihood; for unconditional triples, enumerate all 120 possible distinct permutations with model probabilities, not using the actual earlier finish as a forecast input. Venue offsets on 5 course dummies only, stage-specific, national coefficients fixed. Primary shrinkage L2=12, exploratory sensitivity 4/30. Unseen venues zero offset. Do not select lambda on test. Tiny training cells, this is a diagnostic prototype distinct from existing G2/G2-kai/unified model, not a fitted operational replacement.

## Results
Lower log loss better; top conditional counts and top-ten exact coverage descriptive only.
|Subset|Venue lambda (0=national)|N|First loss|Second loss|Third loss|Joint loss|First top|Second conditional top|Third conditional top|Top10 exact|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|all|0|97|1.3050|1.5185|1.2948|4.1183|55|34|37|39|
|all|4|97|1.3056|1.5026|1.2944|4.1025|56|31|39|39|
|all|12|97|1.3043|1.5113|1.2940|4.1096|56|31|37|39|
|all|30|97|1.3045|1.5153|1.2944|4.1142|55|33|37|39|
|seen|0|26|1.3453|1.5765|1.3123|4.2341|15|9|8|11|
|seen|4|26|1.3475|1.5171|1.3107|4.1752|16|6|10|11|
|seen|12|26|1.3427|1.5495|1.3094|4.2016|16|6|8|11|
|seen|30|26|1.3435|1.5645|1.3107|4.2187|15|8|8|11|
|unseen|0|71|1.2902|1.4972|1.2884|4.0759|40|25|29|28|
|unseen|4|71|1.2902|1.4972|1.2884|4.0759|40|25|29|28|
|unseen|12|71|1.2902|1.4972|1.2884|4.0759|40|25|29|28|
|unseen|30|71|1.2902|1.4972|1.2884|4.0759|40|25|29|28|

## Seen venues (primary lambda 12)
|Venue|Training N|Evaluation N|National joint loss|Venue joint loss|National top10|Venue top10|
|---|---:|---:|---:|---:|---:|---:|
|6|7|7|4.0193|3.9587|3|3|
|17|9|7|4.3784|4.3084|2|2|
|18|3|5|4.7631|4.8040|2|2|
|19|3|7|3.9268|3.9074|4|4|

## Model coefficients for reproducibility (not approved for runtime)
National stage arrays: [[0.9261710905304757,-0.21722356965612727,0.20593739520653942,-0.1189850582754767,-0.3679386133065848,0.020737798098057553,0.3058747952599856,0.5578245246910895,0.1379900027239159],[0.18535883006628517,-0.011147993820153315,0.4101864706939202,-0.08756871756293762,0.14551869184272637,0.12834903509138043,0.39298381036886393,-0.019136393484893016,0.16420765693574],[0.12474966977913733,0.40052455156999833,0.05166051360394594,0.34072932343368256,-0.3334795540350684,0.15970528983288243,0.00016413446787382345,-0.008775255900512766,0.4000359495832456]]
Primary venue stage arrays: {"6":[[0.0024027676596965176,0.012863605021463484,0.01579465598556072,0.08656627240335678,-0.04675177149961563],[-0.07225760458705528,-0.013841861881393172,-0.04556022547730596,0.14256256736381218,-0.01471428316877905],[0.06872406099594487,0.02661857421789535,0.046975907560428555,0.011566887535402285,-0.059527348905249904]],"17":[[0.20602374478022123,-0.04604934814794653,-0.03771666370527868,-0.0780056071379144,-0.03345965804004761],[0.03037587617770471,0.021844301835140734,0.22749829750453798,-0.09691387128377421,-0.056470100147472266],[-0.030823158575950117,0.12149084278858242,-0.05046723531187774,-0.045760373617518224,-0.006132729039735441]],"18":[[0.03892022875223891,-0.013326345002718301,0.046585800729475824,-0.026646180032798512,-0.020807223981718588],[0.050602144713430774,0.03102253518559523,-0.03580151303444271,-0.029846076902786223,0.017045586611782283],[0,-0.03411327307649339,-0.024894832370890983,0.1468564474092792,-0.029099323906587003]],"19":[[0.018403675505881102,-0.01867800234947017,0.05528185579542232,-0.013740794623985236,-0.013534068603651226],[0.05527976324058945,-0.03890915337234627,-0.03389300289860457,-0.0405956483587511,0.1112542779022776],[0,0.003470945694273516,0.04618989875033296,0.0043505236937865,-0.008023736776399627]]}

## Next gate
No live adoption based on two observed days. Collect at least 30 paired races per venue as initial screening, later distinct dates and sufficient outcome coverage. Preserve nationwide fallback, use regularization, compare same-race independent endpoint metrics and coverage; keep research variants separate from today's frozen forecasts. Extend timestamp-verified motor and grade before testing interactions. No code, UI, archive, or deployment change.
