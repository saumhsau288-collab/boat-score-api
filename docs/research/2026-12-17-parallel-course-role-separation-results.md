# Course and individual feature separation — 2026-12-17
Research only, promotionAllowed=false. Workflow commit 92e85cf5c2509d118921ad71f40b6dfc41aff6b8; run 50025471988 five jobs successful; isolated validation 50025471910 successful. Same 3841 complete races from 4143 joined in run 50024299707, Nov14–Dec13. History Sep15–Nov13. No app changes.

## Top3 exact role coverage (n=3841)
| Method | First | Second | Third |
|---|---:|---:|---:|
| courseOnly | 3217 | 2474 | 2210 |
| courseST | 3014 | 2116 | 1865 |
| historicalST | 2907 | 2284 | 1898 |
| courseNational | 3303 | 2611 | 2334 |
| courseNationalMotor | 3301 | 2582 | 2359 |
| plusSTResidual | 3273 | 2615 | 2349 |
| plusFinishResidual | 3233 | 2606 | 2374 |
| plusBothResiduals | 3110 | 2567 | 2366 |

Baseline courseNationalMotor top1 1941/1011/822. First courseOnly top1 2201. No improvement from residual additions established; first finish residual and both residuals reduce top3 with date-block intervals below zero. Second ST residual paired gains 265 and losses 232 (net33); 95% descriptive date-block interval [-0.1552,+1.9457] pp. Third finish residual gain297 loss282, interval [-0.6810,+1.3446] pp. First ST residual gain156 loss184, interval [-1.7259,+0.2468] pp. Arbitrary fixed weights, no selection for deployment.

## Adjacency
41 rank3/4 ties excluded; prior ST minimum five starts for both neighbors. JointPlus/Minus same thresholds as earlier: national 0.5, motor2 5pp, ST 0.02s, at least two favorable/unfavorable differences and none opposite. Stratified own boat and national rank band; weighted by smaller arm.
| Side | minimum | strata | weight | first pp | second pp | third pp |
|---|---:|---:|---:|---:|---:|---:|
| inner | 10 | 8 | 381 | 9.86 | 3.94 | 0.54 |
| inner | 20 | 7 | 364 | 9.24 | 4.22 | -0.04 |
| outer | 10 | 8 | 380 | 5.81 | 3.37 | 2.27 |
| outer | 20 | 7 | 366 | 5.90 | 3.41 | 2.32 |
Different dates than earlier 405-race audit, though same cohort as current course diagnostics. Inner first association replicates direction; inner second reverses prior result, third negligible. Association not incremental model performance; correlated observations, no intervals for this association. Avoid causal interpretation.

## Historical ST change coverage
Both nonoverlapping 30-day periods >=5 observations: counts by boat 392,79,84,67,90,319 =1031 of 23046 entrant observations (not unique racers). Faster >=0.02s: 75,11,18,34,37,43 (218); slower:141,28,20,14,28,131 (362); stable:176,40,46,19,25,145 (451). Sparse coverage; do not extrapolate. Periods frozen Sep15–Oct14 and Oct15–Nov13.

## Next gate
Use an untouched later cohort with fixed baseline and one prespecified adjacency contrast; distinguish unconditional vs conditional second/third finish roles and verify archive timing and refund absence. No tuning from the current sample. Rank coverage is not exact ordered finish accuracy. Boat proxies course. No production or preview runtime changes.
