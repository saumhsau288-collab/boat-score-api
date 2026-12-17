# Finish relationship audit — 2026-12-17
Research only; promotionAllowed=false. Workflow 6270438a01bc5b10f39f4b97bc284f865f43300e, run 50033317294 all four jobs successful; isolated validation 50033317043 successful. Same two previously studied disjoint cohorts: 3841 complete of 4143 joined Nov14–Dec13, 405 complete Dec14–16. Frozen history through Nov13.

## Boat1 conditional finishes
When boat1 is not winner, counts n / boat1 second / third / fourth or worse:
Earlier all 1640/617/357/666; later all 174/66/34/74.
Boat1 national rate at least 0.5 below maximum other: earlier 1194/409/251/534, later 129/46/25/58.
Conditioning on actual results is retrospective only.

## Outer top-two national-rate entrant and immediately inner neighbor
Counts n / outer podium / both podium / outer not podium but neighbor podium. Excludes boundary ties (43 and 3 races), entrant observations not independent races.
| group | earlier | later |
|---|---|---|
| all |3411/1868/598/785|372/207/51/81|
| boat4 |1193/745/291/319|124/84/20/32|
| boat5 |1080/597/179/240|125/65/20/25|
| boat6 |1138/526/128/226|123/58/11/24|

Conditional neighbor podium rates all: earlier 598/1868=32.01% when outer podium vs 785/1543=50.87% when outer not podium; later 51/207=24.64% vs 81/165=49.09%. Negative association, not evidence of neighbor benefit; fixed three podium slots induce dependence. No causal inference.

## Defect and correction
Placement subgroups used same key suffix 'near' for two distinct dimensions (top-two gap and boat1 margin); some observations were double counted. Do not use any placement /near results from run 50033317294. Corrected workflow commit f42d6a9fd99ddce7ea81ccb194b2716ef2afa93f namespaces gapStatus and margin separately. Boat1 and outerNeighbor jobs unaffected. Venue job 96 and 68 venue/margin groups recorded; detailed venue comparisons not yet reviewed. Corrected run not confirmed at writing.

## Limits
No independent untouched cohort, pre-race archive capture proof or independent refund absence verification. Boat number proxies course. No runtime changes, no model tuning or promotion. 
