# Missed-only recovery: corrections versus standalone upset templates

Correction coefficients and exact boat/rank templates fitted exclusively to 180 strict misses (Dec6–15, historical ability model trained Dec1–5). Baseline trained through Dec15. Test 1084 verified general races Dec16–26 (previously explored), including baseline hits. No actual result/payout in candidate generation. Separate retrospective complete-case exhibition/tilt tests; their pre-deadline availability unverified. No deployment.

| Mode | all hits /1084 | all return % | strict misses recovered /219 | >=6000 hit /260 | >=6000 slice return % |
|---|---:|---:|---:|---:|---:|
| baseline |518|75.2|0|13|42.6|
| mean ST outer neighbor 2/3 log correction |518|76.2|1|14|not used for selection|
| missed template 2 + baseline fill |477|70.8|13|15|52.2|
| missed template 3 + baseline fill |471|71.4|18|16|55.6|
| missed template 5 + baseline fill |397|71.8|28|19|101.0|
| missed template 10 |107|70.2|48|26|224.2|

Template ranks historical strict missed boat and ability-rank orders, constrained to hypothetical ability upset (winner strict rank>=4 or all max ability missing) plus a non-max 2/3 candidate faster than at least one adjacent by mean ST >=.02. Ten unique orders; if fewer than 10 eligible fallback baseline. Across actual >=6000 outcomes, template10 excluding largest return gives 172.8%; across all races it gives just 70.2% and loses 462 baseline hits while gains 51. This is a post-outcome subset, cannot identify paying races ex ante. On actual strict misses template10 return 296.3%, inherently biased outcome-defined subset, not predictive ROI. Tilt complete-case +1 hit on 815, ex-fastest +1 net on 325, no convincing effect. No changes to saved Dec27 forecasts.

Next: separate high-payout race-selection model that predicts missed-template fit from only pre-race features, evaluated on every selected race regardless of outcome, with untouched future dates. Do not automatically replace main forecast. 
Reproduce: `python3 scripts/axis6-missed-neighbor-recovery.py payout/payout-joined.json fresh26/holdout-joined.json missed-neighbor-recovery-report.json`.
