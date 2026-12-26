# Saved selection comparison — 2026-12-27

Compare frozen 1–6 finish fusion (weight 1, pooled estimator from 6b912927d) with actual saved ten orders on 2026-12-21–25. Train on complete verified archived races strictly before 2026-12-16.

The exporter reuses worker saved-prediction readers and settlement for main, hole and chaos and uses Cloudflare GET only. It outputs saved tickets, category, six racer IDs and settlement. No archive or forecast writes.

The Python comparator checks six racer IDs by boat, race identity, complete finish permutation, saved ten uniqueness, duplicates within category and podium agreement. It reports missing matches separately. Paired hit and ROI denominators use exactly the same matched races. Full settled saved hit counts are also provided to show matching attrition. Payout denominators include finite positive official payouts only. A 100-yen stake per ten tickets means ROI percent = paid / (n*10).

Validation before commit:
- Node syntax and Python compilation.
- Real 2,235-race archive: 976 later test races reproduce 501 fusion hits.
- Four fabricated saved-selection fixtures based on real race identities test successful joining, wrong racer ID, wrong result and duplicate rejection. These fixtures are tests, not actual saved selection performance.

Limitations: reconstructed archive predictor timestamps still need independent pre-race validation. The saved group reader depends on compatible frozen archive schemas. Missing/invalid data are counted, not substituted. The three categories retain their actual saved selections. This is a retrospective read-only study; no live forecast activation.

## Observed execution

Actions run 51972495433 succeeded, along with isolated validation run 51972495323, at implementation commit 47bed8f51490ed839d38aa6bbeec7dc55c275a8f.

Read 100 saved category entries; 82 paired (34 main selected / 30 paired, 46 hole / 36, 20 chaos / 16). These are category entries and may overlap races across categories. Five excluded settlements, one pending, twelve missing or invalid join coverage. Zero identity/result mismatches reported among attempted usable joins.

| Category | Paired n | Saved hits | Fusion hits | Saved hit % | Fusion hit % | Saved return % | Fusion return % |
|---|---:|---:|---:|---:|---:|---:|---:|
| main | 30 | 17 | 15 | 56.7 | 50.0 | 87.5 | 67.6 |
| hole | 36 | 14 | 19 | 38.9 | 52.8 | 49.2 | 58.0 |
| chaos | 16 | 6 | 6 | 37.5 | 37.5 | 66.1 | 71.9 |

Hole gains 6, losses 1; main gains 1, losses 3; chaos gains 2, losses 2. All paired entries have valid payouts. The comparison is diagnostic and its sample is small. It does not establish future profitability: all paired returns remain below 100%. Do not replace all live prediction categories based on these results. No live integration performed.
