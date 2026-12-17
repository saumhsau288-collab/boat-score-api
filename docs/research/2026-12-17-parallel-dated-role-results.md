# Parallel dated role research — 2026-12-17
Research only; promotionAllowed=false. Workflow commit 88606c51ef5a372f192570c920e2647ce1c3f4a3, run 50024299707, all eight jobs successful; isolated validation 50024299589 successful.

Collection Nov 14–23 1329, Nov 24–Dec 3 1399, Dec 4–13 1415, total 4143 joined races; 60/60 B/K archives decoded. Complete national and motor fields 3841 races, excluded for missing fields 302. Entrants 23046; prior racer/boat ST history >=5 observations 15453. Frozen history Sep15–Nov13 (60 dates), boat number as course proxy, shrink to course mean. Retrospective archives, not globally untouched; pre-race capture and independent refund absence unverified.

## Role diagnostics
Counts top1 / top3 of observed exact finish within independently ranked six entrants; n=3841. Not ordered trifecta accuracy.
| method | first | second | third |
|---|---|---|---|
| national | 1224/2716 | 874/2440 | 709/2240 |
| motor | 750/2089 | 706/2026 | 646/1954 |
| historyST | 1403/2907 | 719/2284 | 583/1898 |
| nationalMotor | 1169/2680 | 885/2395 | 708/2241 |
| nationalST | 1358/2831 | 863/2464 | 670/2198 |
| allThree | 1398/2855 | 885/2455 | 642/2227 |

Nov n=2194, Dec n=1647. First top3 historyST 1667/1240 vs national 1549/1167. Second nationalST 1398/1066 vs national 1382/1058. Third nationalMotor 1281/960 vs national 1283/957. Course-only ST baseline missing; historical ST blends course mean and individual history, so player-specific incremental value not isolated. No tuning from this cohort.

## Placement diagnostics
43 boundary ties excluded; n=3798. Counts n / top2 winner / both top2 in podium / winner boat4–6:
inner 924/690/569/76; split 2337/1212/952/387; outer 537/132/124/152.
Gap >=0.5 between second and third national rates: inner 321/253/204/21; split 864/494/428/149; outer 200/56/56/68.
Descriptive grouping, no payout or betting-performance claims.

## Next methodological gate
Compare course-only, course plus national/motor and course plus individual ST residuals, with paired race-level uncertainty and date strata. Check archived timing/refund proof before treating any result as app accuracy. Preserve runtime unchanged. No promotion, no prediction deployment.
