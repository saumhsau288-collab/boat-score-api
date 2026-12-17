# Prior dominance audit results — 2026-12-17
Research only, promotionAllowed=false. Commit 9dc030a649fff8d50f1263e0aa45eba36c046c69, run 50031487256 all three jobs successful; isolated validation 50031486912 successful. Same 3841 complete retrospective races Nov14–Dec13; prior frozen Sep15–Nov13, 8488 races. No score changes.

All four models selected boat 1 as first top1 in all 3841 races, verified at race level. Actual first counts boat1–6: 2201,531,485,328,199,97.
Global smoothed first prior: .555921827,.141040735,.126677655,.092535908,.058982811,.024841064. Log ratios boat1 against boats2–6: 1.371579,1.478982,1.793031,2.243382,3.108130. Common ability score contrast <=1; role contrast loose upper bound <=1.4 (boat1 adjacency state is zero, so against boat1 actual bound <=1.2). For global models these bounds imply no challenger can exceed boat1. Venue prior varies but empirically same top1. This is a structural limitation of these research variants, not evidence about every live app method.

## Joint diagnostics by observed winner
Entries exact ordered top10 count / actual winner represented as first in any of top10.
| model | boat1 n2201 | boats2–3 n1016 | boats4–6 n624 |
|---|---|---|---|
| boatPrior |1651/2201|0/0|0/0|
| ability |1718/2201|140/569|0/0|
| roleFeatures |1711/2201|148/584|0/2|
| venueRole |1675/2201|150/606|4/31|

## Calibration
Boat1 event actual 2201/3841; mean predicted probability sums by methods boatPrior,ability,roleFeatures,venueRole: 2135.295738,2173.028530,2171.457130,2200.395282. Brier sums 940.889625,894.888494,893.850495,882.185146.
Boat4–6 event actual624/3841; probability sums 677.397928,653.017016,654.989896,639.840862; Brier sums 523.368742,510.759941,510.383598,507.915808. Average calibration can improve while candidate diversity remains limited. No confidence intervals or independent validation.

## Decision
Preserve these findings without tuning. Outcome-based subgroups are retrospective diagnostic labels, not known before races. Do not infer causal effects, payout performance, or live prediction accuracy. Original archive capture time and independent refund absence remain unverified; new untouched dates required for validation. No application changes.
