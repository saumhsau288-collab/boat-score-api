# Saved selection comparison — 2026-12-27

Compare frozen 1–6 finish fusion (weight 1, pooled estimator from 6b912927d) with actual saved ten orders on 2026-12-21–25. Train on complete verified archived races strictly before 2026-12-16.

The exporter reuses worker saved-prediction readers and settlement for main, hole and chaos and uses Cloudflare GET only. It outputs saved tickets, category, six racer IDs and settlement. No archive or forecast writes.

The Python comparator checks six racer IDs by boat, race identity, complete finish permutation, saved ten uniqueness, duplicates within category and podium agreement. It reports missing matches separately. Paired hit and ROI denominators use exactly the same matched races. Full settled saved hit counts are also provided to show matching attrition. Payout denominators include finite positive official payouts only. A 100-yen stake per ten tickets means ROI percent = paid / (n*10).

Validation before commit:
- Node syntax and Python compilation.
- Real 2,235-race archive: 976 later test races reproduce 501 fusion hits.
- Four fabricated saved-selection fixtures based on real race identities test successful joining, wrong racer ID, wrong result and duplicate rejection. These fixtures are tests, not actual saved selection performance.

Limitations: reconstructed archive predictor timestamps still need independent pre-race validation. The saved group reader depends on compatible frozen archive schemas. Missing/invalid data are counted, not substituted. The three categories retain their actual saved selections. This is a retrospective read-only study; no live forecast activation.
