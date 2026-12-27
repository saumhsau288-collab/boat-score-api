# Hypotheses mined only in strict ability-upset misses

Operational definition (not a causal claim): both 10-order ability+boat group model excluding ST and experimental ability+boat+averageST group model miss; actual winner strict ability rank >=4 OR all tied highest-ability boats absent from top3. Discovery Dec6–15 with model trained Dec1–5: 817R -> 476 ability misses -> 450 both misses -> 180 strict. Temporal confirmation Dec16–26 with training through Dec15: 1084R -> 584 -> 533 -> 219 strict, already explored dates. 147/219 returned >=6000, 152/219 winner adjacent boat in podium, 72/219 at least two outer 4–6 boats podium. Actual method known 198 of 219: 43 makuri, 46 makurizashi, 46 sashi, 50 nige, 13 nuki. Actual winner course changed 17/198. These are post-race descriptors; never predictive inputs.

Only non-max-ability candidate boats within 399 strict missed races (180+219) used for feature hypotheses. Per-feature complete-case denominators, no missing substitution. Ability rank uses strictly greater ability count; tied maxima excluded from non-max candidate analysis. Candidate outcomes within a race are correlated; rates descriptive, not a calibrated predictive model or evidence of causation.

| Candidate feature | discovery podium yes/no % | confirmation yes n | confirmation podium yes/no % | confirmation win yes/no % |
|---|---|---:|---|---|
| mean ST faster than inner neighbor >=.02 |58.9/46.4|240|55.8/48.2|22.9/17.2|
| mean ST faster than outer neighbor >=.02 |65.3/54.8|244|66.4/53.9|24.2/21.9|
| mean ST faster than either neighbor >=.02 |59.9/52.0|411|61.3/49.8|23.4/18.7|
| exhibition ST faster than inner neighbor >=.03 |51.6/48.0|175|57.7/45.7|20.6/17.7|
| fastest or tied exhibition ST (all six valid) |60.7/52.8|64|70.3/51.1|21.9/20.1|
| tilt >=.5 |55.1/54.7|35|60.0/53.9|22.9/20.4|

Hypothesize that relative ST advantage is more useful for recovering placed boats than winner prediction in this missed cohort. Exhibition fastest small n; tilt weak/uncertain. Exhibition ST or tilt timing prior to race deadline unverified in historical source and absent from Dec26 fresh rows; no morning use. Actual course from post-race data, no predictive use. Outcome-defined cohort cannot be identified ahead of race: test these corrections on all future eligible races including existing hits, with fixed 10 orders, paired gains/losses; no deployment and no modification of saved current forecasts.

Reproduce: `python3 scripts/axis6-missed-nonability-hypotheses.py payout/payout-joined.json fresh26/holdout-joined.json missed-nonability-hypotheses-report.json`.
