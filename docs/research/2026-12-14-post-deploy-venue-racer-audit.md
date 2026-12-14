# AXIS 6 配備後監査 — 2026-12-14 JST

## 配備
- Run 49193523658 / commit bb15efdba8d372bc9ef0894fd9332be2df2ee0be: authenticated-deploy success. Live authentication scope and binding verification passed. Preview version dcea7aea-f12d-403f-8ab1-789efc54c893. No smartphone visual check.
- Existing read-only venue aggregate run 49191917050 attempt 3, job 151335535266: HTTP 403 after deployment. No alternative credential attempted. Earlier development token diagnostic inactive. Authorized administrator must verify existing read-only credential and approval. No venue rates or blue-frame winner certified.
- Ninth method's new frozen records begin 20261215; do not retroactively reconstruct or count ninth method in prior cohorts.

## Racer snapshot independent structural audit
Source docs/research/racer-profiles/20261114-20261213-v2.json blob 70751060d4172397c771ee661df4a5cd3ca9cadb, run 49186418932, artifact 16706446422. Requested 30 days, observed 14 dates 20261130–20261213. 1567 races, 9402 starts, 1426 registered IDs. 9402 known actual courses, 8988 exhibition courses, 9390 actual ST, 9169 average ST, 9330 relative ST, 1567 wins with known winner method. 4701 outer starts, 311 inward transitions (descriptive pooled historical count, not a prediction).

Recomputed across 1426 rows: duplicate IDs 0; mismatches in entry matrix totals 0, venue starts 0, course starts 0, win-method totals 0; outer and ST count bound violations 0. This is a structural audit, not validation against official raw race records. Number of racers with >=5/10/15/20 starts: 1021/251/7/0; >=5/10/15 outer actual starts: 319/8/0. Small-sample individual effects remain research only; winner method counts do not measure attempted moves. Do not add overlapping v1 and v2 windows.

## Outstanding
1. Resolve existing read-only authorization via authorized administrator; retain access restrictions. Verify historical cohorts and missing dates; ninth method independently after first actual saved observations.
2. Append-only source records and retention: current GitHub snapshot preserves aggregate only, not complete raw evidence. Confirm separate durable store and restore testing before claiming long-term loss prevention. Existing KV TTL 365 days; do not change live settings in this audit.
3. Independent date-ordered validation and sample coverage before enabling any player-specific correction or confidence probability. No worker, prediction, access, KV or production modifications in this audit.
