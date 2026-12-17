# Motor and national ability role-weight audit (2026-12-17)

Status: descriptive research only; promotionAllowed=false. No production changes.

## Evidence
Pinned source commit 7b9a25896c33f8eccbe26dbc439e62b219d18cec. For each date 2026-12-14 through 2026-12-16, join research-data/racer-features/v1/motor-join-2026-12-14_16/{date}.json with research-data/official-k-history/v1/daily/{date}/candidate.json using venue and race. Verified boat, racer ID and finish agree for six boats per race, and positive national and motor2 values. 405 races (126,124,155), 2430 boat observations. Same retrospective cohort as run 50003955574, not independent.

## Fixed descriptive comparison
For each race convert national win rate and motor two-place rate to within-race midranks on [0,1], larger better. Score = (1-w)*nationalRank + w*motorRank. Rank descending; resolve ties by lower boat number. No finish information used to form scores. Count observed first, second and third in top 1 and top 3. No course, historical ST or position corrections in this audit.

| motor weight | first top1 / top3 | second top1 / top3 | third top1 / top3 |
|---|---:|---:|---:|
| 0 | 133 / 296 | 85 / 259 | 73 / 225 |
| .3 | 126 / 300 | 81 / 253 | 74 / 226 |
| .5 | 123 / 302 | 73 / 244 | 77 / 226 |
| .7 | 91 / 239 | 72 / 204 | 78 / 215 |
| 1 | 71 / 219 | 74 / 189 | 74 / 209 |

Per-day top3 counts, order first/second/third:
- Dec 14 (126): w0 95/81/69; w.3 97/79/71; w.5 99/77/77; w.7 78/69/72; w1 73/67/66.
- Dec 15 (124): w0 93/84/68; w.3 93/83/70; w.5 90/79/67; w.7 67/68/61; w1 63/62/64.
- Dec 16 (155): w0 108/94/88; w.3 110/91/85; w.5 113/88/82; w.7 94/67/82; w1 83/60/79.

## Stratified association
Split by boat (1–6) and national rank band (top3/bottom3), then compare motor rank top3 vs bottom3. All 12 strata have at least 20 observations per arm. Weight each stratum by min(high.n,low.n), total weight 1171. Weighted high-minus-low finish-rate differences: first +2.8762 pp; second -2.4881 pp; third +0.9200 pp. These are descriptive associations, not causal effects. Exact ranks use boat-number tie breaking; no sensitivity to ties evaluated.

## Interpretation and limits
Increasing motor weight does not consistently improve second/third rank coverage. Do not select weights on this cohort or extrapolate to other dates. The archive is retrospective, pre-race capture timestamp and independent refund exclusions not verified. No payout, ordered trifecta, or live-app performance claim. Overlapping observations within a race; no uncertainty intervals estimated. Next research should distinguish unconditional finish rates from conditional finish distributions, verify historical information availability, and compare results on new dates without tuning on them. Preserve original application behavior.
