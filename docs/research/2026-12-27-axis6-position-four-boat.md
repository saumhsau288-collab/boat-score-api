# AXIS6 — position model and four-boat restriction (2026-12-27)

Source: Actions run 51934516023, artifact 17906308260 (axis6-start-tilt-archive-join), SHA256 74bf8fd90a4a85737f8600b18f4c186dc983dbc3f57a78c4f17057f3c25a2752.

Model: same prior and position-pooled estimator as scripts/axis6-reverse-grade-position.py at 574d45a; six-place fusion weight 1.0. No experience-group correction. All methods have exactly 10 distinct ordered podiums. Train strictly earlier than test windows, early 2026-12-11–15, late 2026-12-16–25. Verified six-boat races with finite ability/ST and complete finish permutation only.

| Method | Early (424) | Late (976) |
|---|---:|---:|
| Baseline | 167 | 461 |
| Pooled six-place fusion | 190 | 501 |
| Sequential 6th then 5th exclusion | 182 | 430 |
| Joint bottom-two exclusion | 184 | 422 |
| Max predicted podium coverage (4 boats) | 186 | 429 |
| Max predicted top-10 mass (4 boats) | 189 | 429 |
| One exclusion | 189 | 490 |
| Adaptive threshold 0.8 | 188 | 499 |

All results are hit counts. At threshold 0.8, no races used four boats in either window; 317 early / 635 late used five boats. Threshold is modeled mass, not a calibrated probability. Sequential exclusion retained all actual podium boats in 526/976 late, both actual bottom two in 234/976 late. Mixed ability spread <10: late six-boat 144/274, adaptive 145/274; spread >=10: 357/702 vs 354/702. This does not establish any advantage of adaptive prediction and thresholds are exploratory.

Limitations: archive input does not include morning shortlist category or payout; no honmei/upset/chaos or ROI results. Archived predictor timestamps require independent as-of verification for prospective use. The model's 6-place fusion includes 4th as well as 5th/6th. No app deployment or runtime modifications. Reproduce with:

```sh
python3 scripts/axis6-position-four-boat.py joined/start-tilt-joined.json report.json
```

