# Second-place candidate omission analysis

Exploratory earlier Dec6–15 (817R, predictor trained Dec1–5): 223 cases where actual second never appeared as second in experimental hole model 10 orders; 72 already contained correct first/third pair. Strict lower-ability second rank>=4 (count strictly greater ability) subset 102, pair correct 43. Temporal test Dec16–26 (1084R reused, predictor through Dec15): 235 missing-second, only 60 (25.5%) had correct first-third pair. Of 235 actual missed second, boat1=95 (40.4%), boats4–6=121 (51.5%), strict ability rank>=4=112 (47.7%). This is not production forecast.

Among omitted candidate boats after excluding actual 1st/3rd boats (retrospective conditional analysis): adjacent to actual winner 72/111=64.9% vs other 163/341=47.8%; faster mean ST than outer neighbor >=.02 62/92=67.4% vs 136/228=59.6% (outer-neighbor available); faster vs any adjacent 88/160=55.0% vs147/292=50.3%. 1 boat 95/109=87.2%, but conditioning on actual first/third and omitted candidate set is not prospective. This supports examining 1st/3rd scenario first and second complement, not identifying race outcomes in advance.

Learn replacement scores only from missed second cases; test all eligible races, 10 unique orders. Candidate replacements preserve a baseline first/third pair, propose omitted second. Use prior boat/ability rank/ST differences and positional features. No actual current outcome used. Fixed baseline selector prior date calibration. 
| method | all hits/1084 | recovered missed seconds | return % | lost baseline hits |
|---|---:|---:|---:|---:|
|baseline|448|0|69.5|0|
|replace1|426|9|66.4|31|
|replace2|397|16|61.9|67|
|replace3|372|27|65.7|103|
|replace5|328|39|65.6|159|
|preserve pair3|379|27|64.2|96|
|strict train replace3|370|25|64.7|103|

Fixed selected top20 baseline 91/220 75.4%; replace3 75/220 73.7%; strict train replace3 same. Larger second coverage alone does not improve trifecta profitability or accuracy. Next: do not force omitted candidates; gate replacement by prior matched gain and test first/third pair uncertainty on fresh dates. No deployment or current forecast modifications. 
Reproduce: `python3 scripts/axis6-second-place-miss-recovery.py payout/payout-joined.json fresh26/holdout-joined.json second-place-miss-recovery-report.json`; optional fourth argument `strict` for lower-ranked second only.
