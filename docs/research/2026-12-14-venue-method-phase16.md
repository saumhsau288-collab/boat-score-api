# Venue method phase 16 — replay reproducibility and readiness, 2026-12-14 JST
Research only; no operational changes. Locked workflow commit a8e06aa6f134294aa1193519971ba35616e33e59, run [49178565591](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49178565591), job151285726533 completed success, including synthetic forecast fixtures. Isolated validation run49178565530 also succeeded.
Current new-date coverage: {"date":"20261214","source":96,"matched":0,"byReason":{"pending_deadline":96},"byVenue":{"2":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"3":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"8":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"11":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"12":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"16":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"18":{"source":12,"matched":0,"byReason":{"pending_deadline":12}},"21":{"source":12,"matched":0,"byReason":{"pending_deadline":12}}},"motorKnown":0,"gradeVerified":0}. All 96 source races pending deadline; zero result-matched. No new-day accuracy claim. No motor or grade evidence. Current source count is not daily total or confirmed unified selection size.
## Exact replay reproducibility
Executed the actual locked workflow's feature and forecast functions against the prior authorized join log (job151275929558). Same 97 evaluation races from 20261213; not new evidence. All four hit counts and mean joint log loss reproduced phase14 within 1e-10, no retraining.
|Model|N|Top10 exact|Joint log loss|
|---|---:|---:|---:|
|equal|97|39|4.081024572226|
|equal_venue|97|38|4.072483352807|
|stage_prior|97|37|4.094612535263|
|stage_prior_venue|97|36|4.085899213770|
## Locked evaluation protocol
Primary pair equal vs equal_venue; secondary stage_prior vs stage_prior_venue. Existing G2kai main10 saved baseline separately. Exact top10, joint log loss, matched denominators, gain/loss and venue coverage; treat no matched rows as no evaluation. Only original predeadline timestamp-matched fields and officially verified refund-free results. Exclude missing evidence, not fabricate; track excluded reason. Replay is not a saved pre-race prediction. No new fitting on Dec14, and no adjustment of current live forecast. One day is not sufficient for venue adoption. The existing four fitted venue offsets (6,17,18,19) do not establish all 24 venue methods; others use national fallback. Need additional dates and approved original motor evidence.
