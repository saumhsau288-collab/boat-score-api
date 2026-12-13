# Venue-specific phase 6 — frozen endpoint calibration and feature access, 2026-12-14 JST
Read-only research, no live prediction or deployment changes. Sources: [all-six archived audit](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164430865), jobs 151240546334/151240546606. Same 282 unique morning outcomes; train Dec11–12 n122, chronological evaluation Dec13 n160; previously examined data, NOT independent prospective validation. No simulated new bets or selection quotas.

## Feature join access
Initial workflow run 49174486352 job151272707008 failed at raw KV GET with HTTP401. No successful motor join, no authentication bypass, no credential change. Existing authorized service endpoints expose national/local/average ST, exact frozen before projections, exhibition/start/weather, official result but not raw motor or grade. Revised workflow uses those endpoints only (commit 30737cc684efb74b6210cb4240c5e3fcbc4f3486), keeps motor null and reports race coverage. A boat-level join is not proof of racer-ID matching if IDs not exposed. Need approved read-only source for original motor rates later, not retrospective substitution or new app deployment during current comparison.

## Calibration of separate endpoints
Endpoint main10, upset10, outside20 (neither hit, not a dedicated chaos10 forecast). Pre-race O = at least two boat numbers 4–6 among archived top3 and no boat1 there; inner condition = boat1 national/local>=6 and avg ST<=.15, missing classified separately. Combine these into six possible strata. National baseline smoothed by two pseudo-observations at prior .5; condition shrunk 20 to national; venue shrunk 30 to national; venue-condition shrunk 30 to corresponding national condition. Fixed diagnostic parameters, no test fit. Outcomes solely labels. Model is calibration of archived endpoint hit/miss, not proof of a successful operational selection model.
### main
Train 58/122; evaluation 80/160.
|Method|Brier|Log loss|
|---|---:|---:|
|national|0.2506|0.6943|
|condition|0.2450|0.6831|
|venue|0.2528|0.6989|
|venue_condition|0.2478|0.6890|
|Stratum|Train hit/n|Test hit/n|
|---|---:|---:|
|notO:no|29/74|46/99|
|O:no|6/18|11/26|
|notO:yes|20/26|17/24|
|notO:unknown|0/1|6/10|
|O:unknown|1/1|0/1|
|O:yes|2/2|0/0|

### upset
Train 16/122; evaluation 23/160.
|Method|Brier|Log loss|
|---|---:|---:|
|national|0.1231|0.4119|
|condition|0.1239|0.4146|
|venue|0.1237|0.4140|
|venue_condition|0.1245|0.4169|
|Stratum|Train hit/n|Test hit/n|
|---|---:|---:|
|notO:no|9/74|18/99|
|O:no|4/18|4/26|
|notO:yes|2/26|1/24|
|notO:unknown|1/1|0/10|
|O:unknown|0/1|0/1|
|O:yes|0/2|0/0|

### outside20
Train 48/122; evaluation 57/160.
|Method|Brier|Log loss|
|---|---:|---:|
|national|0.2309|0.6544|
|condition|0.2347|0.6616|
|venue|0.2347|0.6627|
|venue_condition|0.2353|0.6630|
|Stratum|Train hit/n|Test hit/n|
|---|---:|---:|
|notO:no|36/74|35/99|
|O:no|8/18|11/26|
|notO:yes|4/26|6/24|
|notO:unknown|0/1|4/10|
|O:unknown|0/1|1/1|
|O:yes|0/2|0/0|

## Next
Do not adopt based on a single evaluation day. Distinguish outside20 risk from exact chaos10 endpoint, evaluate later frozen data. No additional runtime model changes; preserve 12/14 fixed forecasts. Check read-only service run and note any denied/unavailable data; do not claim motor coefficients until original evidence is available.
