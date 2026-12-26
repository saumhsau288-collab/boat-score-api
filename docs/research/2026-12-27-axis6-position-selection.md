# AXIS6 — six-place fusion race selection (2026-12-27)

Archive artifact 17906308260 / run 51934516023. 2,235 complete verified races. Same 10-order pooled six-place fusion as 6b912927d and 9d63570; model train strictly before 2026-12-11 for early (424 test races), before 2026-12-16 for late (976 test races). Reproduced 190 and 501 hits. Selection does not change ticket generation.

Compare eleven features built solely from model scores, ability and average ST. Pick feature by early daily top-20 hits (mass10, 61/100), then report held-out late results. Other features and quotas are exploratory. Model mass means normalized relative score, not calibrated true probability. Percentile cutoffs set from early data only. Ties sorted by race ID. No payout or saved categories in source. Minimum daily count 10 is evaluated with a fallback to next highest score, not guaranteed in production when input coverage is insufficient.

Late: all 501/976; daily top 10 63/100; 20 129/200; 30 191/300; 40 247/400. Early 29/50, 61/100, 90/150, 111/200 respectively.
Early 80th percentile score cutoff 0.7184663031762197: late 72/108, 2–16 races/day. With minimum 10 fallback, 78/121, 10–16/day. Early 60th percentile cutoff 0.6577824931736592: late 230/360, 27–47/day.
Combined mass10 times winner score: late top 20 132/200, but lower early hit count (59/100); exploratory only.

Limitations: later window used in previous research and is not a fresh prospective holdout; archive predictor timestamps not independently verified as pre-race; complete-race filter excludes unavailable/invalid records; no payouts, saved-category results, or actual deployment. No inference of future profitability. Reproduce: python3 scripts/axis6-position-selection.py joined/start-tilt-joined.json selection.json.

Detailed results in axis6-position-selection-20261227.json.
