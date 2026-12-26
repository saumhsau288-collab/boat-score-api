# AXIS6 — position contribution and marginal prediction (2026-12-27)

Source: same verified archive join and earlier-date fit as 6b912927d.
No changes to the scoring model, race filters, or ticket count. Individual and pair predictions use normalized-equivalent marginals from 720 assignments (each boat appears exactly once). Pair predictions are ordered and use the 30 possible two-boat assignments. This is retrospective, not point-in-time proof.

## Single exact position (top one)
| Finish | Early hits / 424 | Late hits / 976 |
|---|---:|---:|
| 1 | 231 | 572 |
| 2 | 103 | 286 |
| 3 | 85 | 223 |
| 4 | 92 | 233 |
| 5 | 123 | 276 |
| 6 | 160 | 370 |

## Ordered pairs
| Pair | Early top1 / top3 | Late top1 / top3 |
|---|---:|---:|
| 1–2 | 78 / 197 | 234 / 488 |
| 1–3 | 44 / 166 | 160 / 431 |
| 2–3 | 27 / 101 | 97 / 266 |

## Lower-place factors, ten distinct trifecta orders
Each configuration uses identical pooled probabilities for 1–3. Sum the included lower-position product over all six assignments of the remaining three boats. No lower factors gives the upper-only baseline (not the earlier simple baseline). Results are exact hit counts.
| Lower factors | Early / 424 | Late / 976 |
|---|---:|---:|
| none | 178 | 467 |
| 4 | 178 | 471 |
| 5 | 177 | 474 |
| 6 | 179 | 478 |
| 4+5 | 180 | 478 |
| 4+6 | 183 | 485 |
| 5+6 | 186 | 494 |
| 4+5+6 | 190 | 501 |

The full model reproduces previous replay counts. Lower factors contribute cumulatively in these windows; the 6th factor was strongest among single lower factors, but rank accuracy is not causal importance. No saved category or payout in joined input. Existing scripts/axis6-competition-saved-replay.mjs shows read-only saved main/hole/chaos and settlement access; a separate identity-checked join is required. No category statistics, ROI, or live change here.

Reproduce: `python3 scripts/axis6-position-contribution.py joined/start-tilt-joined.json report.json`.
