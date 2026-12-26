# AXIS6 — rank-band mixture with ten unique tickets

Source: same archive as 3284bc7, fixed six-place fusion and race selection. Early and late replays reproduce the previous selection hit counts. The saved category artifact 17920728597 has 100 distinct race keys with exactly one saved category each (34 main, 46 hole, 20 chaos); no same-race triple of independent predictions is available there. Thus this is a rank-band allocation experiment rather than a combination of three independently fitted methods.

Bands: main 1–10, hole 4–13, chaos 10–19. Take the requested number in band order, skipping duplicates from earlier bands, main then hole then chaos. Every tested allocation uses exactly 10 distinct orders. Identical rank sets are equivalent strategies. Selection cohort unchanged: daily top20 by mass10 and prior early-calibrated cutoff with minimum10 per day; also all usable races. No re-selection by actual result.

Late top20 / 200: 10+0+0 129, 8+1+1 129 (identical ranks), 6+2+2 126 (gain 1 loss 4), 5+3+2 126, 4+3+3 126 (gain 5 loss 8), 2+4+4 109, 0+5+5 74. Late floor10 / 121: respectively 78, 78, 76, 76, 76, 63, 44. Early top20 61 for baseline, 62 for 6+2+2, 56 for 4+3+3.

No payout information in archive used for these selected cohorts. This is retrospective, not an independently captured prospective result. Independent category prediction mixture still requires same-race candidate lists extracted from the existing app or an explicit separate replay. No deployment changes.
Reproduce via python3 scripts/axis6-position-rank-mix.py joined/start-tilt-joined.json rank-mix.json.
