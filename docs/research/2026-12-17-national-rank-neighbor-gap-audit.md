# National rank position and neighbor gap audit — 2026-12-17

Status: descriptive research only. promotionAllowed=false. No runtime changes.

Sources: pinned commit 7b9a25896c33f8eccbe26dbc439e62b219d18cec, research-data/racer-features/v1/motor-join-2026-12-14_16/{date}.json and research-data/official-k-history/v1/daily/{date}/candidate.json, Dec 14–16. Join by venue/race; verified six rows with same boat, racer ID and finish, positive national and motor2. 405 races. Reused cohort, not a new holdout.

## Top-two national win rate placement
Sort by national descending, boat ascending. Exclude 3 races tied at rank 2/3 boundary. Classify both top-two boats in 1–3 (inner), both in 4–6 (outer), otherwise split. Gap subset: second minus third national win rate >=0.5. Counts below are n / actual winner boat>=4 / winner belongs to top two / both top two finish <=3.

| placement | all | gap subset |
|---|---|---|
| inner | 89 / 4 / 74 / 55 | 36 / 1 / 32 / 24 |
| split | 254 / 35 / 136 / 107 | 91 / 10 / 49 / 42 |
| outer | 59 / 12 / 11 / 16 | 14 / 3 / 3 / 4 |

## Adjacent ability differences
Exclude 6 races tied at rank 3/4 boundary; 399 races, 3990 directed adjacent observations (five each direction per race). National rank band top3/bottom3. Neighbor national minus own national >=0.5 strong, <=-0.5 weak, otherwise similar (epsilon 1e-9). Inner and outer refer to boat number, not actual course. Stratify within side and band by own boat number. Strong-minus-weak exact finish rate difference weighted by smaller arm n. Each tuple below is n / first / second / third counts, then adjusted difference in percentage points at minimum arm 10 and 20; weight and strata retained.

| side/band | strong | similar | weak | min10: weight,strata,delta1/2/3 | min20: weight,strata,delta1/2/3 |
|---|---|---|---|---|---|
| inner/top3 | 106/7/23/21 | 243/19/63/59 | 616/102/137/129 | 97,4,-13.89/-3.50/+1.50 | 82,3,-16.66/-1.02/+3.59 |
| inner/bottom3 | 693/22/70/97 | 232/17/25/41 | 105/4/17/18 | 105,5,-0.85/-7.05/-3.40 | 58,2,+2.04/-6.34/+6.25 |
| outer/top3 | 106/28/22/14 | 258/67/53/41 | 654/186/152/131 | 106,5,-0.77/-3.22/-7.06 | 54,2,-4.29/-5.67/-4.63 |
| outer/bottom3 | 615/61/75/83 | 217/32/30/33 | 145/15/30/28 | 145,5,-1.89/-9.41/-5.24 | 127,4,-2.62/-8.85/-1.94 |

Limitations: overlapping observations, no uncertainty intervals, no control of continuous own ability within rank band, no verified pre-race capture timestamp or independent refund exclusion. No payout or ordered prediction claims. Do not treat these descriptive effects as causal or fixed scoring weights. No app deployment or changes. Future work: independent dates, compare joint rank placement and neighbor differences with historical ST/motor while separating post-race data from inputs.
