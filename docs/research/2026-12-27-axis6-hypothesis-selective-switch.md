# Conditional hypothesis switch on the same selected races

Previously explored Dec16–26, predictions training through Dec15; initial paired calibration Dec11–15 from earlier predictions, then only past selected races update. Same disjoint per-day baseline selected races main>hole>rough as preceding replay. Main objective paired hit gain; hole/rough capped 8000 yen target-payout gain (2000–5999 / >=6000). Global 20 examples minimum, shrink 30, local 8 minimum and shrink 20, thresholds 0.02 main/0.05 target-return units per race. Context from pre-race group ability and mean-ST gaps, plus close overall ability and 3/4 ST; no current results in switches. Ten candidate orders, no deployment.

| Category | Daily cap | Base hit/return | All eligible hard hit/return | Global switch hit/return | Context switch hit/return (switch count) |
|---|---:|---|---|---|---|
|main|10|71/78.9%|72/82.8%|70/83.3%|71/80.1% (56/110)|
|main|15|105/77.3%|106/79.9%|102/76.7%|106/80.4% (95/165)|
|main|20|134/72.7%|138/79.2%|135/79.8%|135/75.4% (115/220)|
|hole|10|44/71.8%|43/78.6%|44/71.8%|45/81.9% (9/110)|
|hole|15|63/71.2%|68/91.4%|63/71.2%|64/75.6% (15/165)|
|hole|20|84/75.3%|82/87.5%|78/70.7%|82/77.5% (32/220)|
|rough|10|30/120.9%|26/112.2%|27/111.9%|28/114.8% (9/110)|
|rough|15|43/96.3%|39/95.1%|41/91.0%|41/98.8% (12/165)|
|rough|20|40/67.1%|40/73.1%|40/68.1%|40/72.8% (20/220)|

Context switch improves hole 10R returns but only nine switched, excludes largest 71.3%, Dec26 alone 41.3%. Main 15R +1 hit. Rough 15R +2.5 points returns but fewer hits, 10R baseline most favorable on this sample; exclude-largest 75.6%. No firm adoption. Preserve latest frozen Dec27 selection. Need fresh, independent forward evaluation; do not tune same past data.
Reproduce: `python3 scripts/axis6-hypothesis-selective-switch.py payout/payout-joined.json fresh26/holdout-joined.json hypothesis-selective-switch-report.json`.
