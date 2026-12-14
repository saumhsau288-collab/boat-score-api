# Venue research phase 20 — verified morning freeze, 2026-12-14 JST
Source: read-only service audit run [49183177888](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49183177888), job151300652536, 09:10:11 JST. Isolated validation run49183177889 passed. Fixed selection saved 09:00:08.784 JST, verification frozen_pool, eligible 106, all 106 valid original morning evidence. Both arms main/upset/research-chaos each 20 distinct selections, category overlap 14/8/11 respectively (33 same category slots; 27 replacements, not necessarily 27 distinct races changed across the union).
## Coverage
144 valid 08-hour baseline races, 107 new orders, 37 baseline-only: 16 motor-omission policy, 21 ST-omission policy (mutually exclusive priority labels). Original average ST missing in 22 races, one missing boat each, including 1 motor-omission race. 168 original returned records, 24 failed combined strict morning checks, not diagnosed individually. One new-order race excluded from freeze because deadline already passed (venue18). No other new orders outside frozen pool. At 09:10 all 106 result pending, 1 verified before snapshot, 105 not yet available; no conclusion on accuracy or final before coverage.
|Venue code|Baseline|New|Eligible|Old selected|New selected|
|---|---:|---:|---:|---:|---:|
|2|12|10|10|4|4|
|3|12|12|12|5|6|
|8|12|9|9|6|5|
|11|12|11|11|8|9|
|12|12|11|11|7|4|
|15|12|11|11|10|8|
|16|12|0|0|0|0|
|18|12|9|8|6|7|
|20|12|6|6|2|1|
|21|12|7|7|4|4|
|22|12|12|12|6|7|
|23|12|9|9|2|5|
Motor policy omission concentrated in venue16 (12) and venue20 (4); no original motor values exposed by current service; do not infer cause such as equipment replacement. Separate same-pool 106-race endpoint comparisons from each selected 60 and same-category overlaps. Research chaos10 distinct from UI upset10. Do not treat pending as misses. Do not reconstruct fixed selection. No worker, deployment or prediction changes.
