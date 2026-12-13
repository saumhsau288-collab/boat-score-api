# AXIS6 — 2026-12-13 motor position and missingness review

Research only. Source: [completed audit run 49113344316](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49113344316), job 151077937819, commit 22a2ec56f3aea3211ad8757cef872e64ea015f4f. Derived from AXIS_PROGRAM_TOTAL, AXIS_MOTOR_STUDY_TOTAL, AXIS_MOTOR_POSITION_GROUP, AXIS_MOTOR_CONTROLLED_CONTRAST, AXIS_MOTOR_MISSINGNESS_GROUP, AXIS_SCORE_BASELINE_GROUP. No application changes.

## Coverage
- 2026-12-03–12: 1095/1095 matched; 999 complete positive six-boat motor 2-ren rates; 96 incomplete; 474 of 6570 boat values zero or unavailable. No identity, duplicate, score or outcome exclusions. Official historical program rates are retrospective, not proof of original capture. Grade verified 0; motor 3-ren rate unavailable.
- Early 03–08: 678 complete, 34 incomplete. Late 09–12: 321 complete, 62 incomplete.

## Position and score-gap marginal comparisons
Motor gap is best other motor 2-ren rate minus top ability-score boat's rate; side is boat number, not actual course. Outcome = payout >= 10000 yen. Fixed chronological split, exploratory, not causal.

| Condition | Early n / high | Late n / high |
|---|---:|---:|
| Other motor stronger by >0 and <10 pp, inner |149 / 27|50 / 8|
| Same gap, outer |152 / 19|69 / 6|
| Same gap, score gap >=5 |146 / 26|61 / 8|
| Same gap, score gap <5 |155 / 20|58 / 6|
| Other motor stronger by >=10 pp, inner |78 / 13|39 / 5|
| Same gap, outer |95 / 14|63 / 9|

Inner-vs-outer marginal difference under 10 pp repeats, but all exact-top-boat controlled contrasts are flagged small sample (one or both sides n<30); no adoption. Score gap under 5 is not a reliable indicator of higher payout in these marginal groups. No joint venue/side/score-gap inference from separate cross-tabs.

## Missingness
Venue IDs: 20 Wakamatsu 40 (34 early, 6 late), 9 Tsu 34 late, 16 Kojima 22 late. Total 96. Cause not established; do not infer motor replacement from zero alone. Keep all 1095 for score/outcome comparisons; exclude unknown motor values only from motor-specific comparisons, without imputation. All cohort high payout 165/1095; complete 151/999; incomplete 14/96. Period and venue composition differ, so these proportions do not establish missing-at-random.

## Venue baseline checks
Both periods n>=30 among complete rows: venue 10 Mikuni (35/35), 17 Miyajima (57/35), 19 Shimonoseki (41/38). Boat 1 win rates early/late: 54.3%/54.3%, 61.4%/68.6%, 48.8%/52.6% respectively. These are descriptions, not venue-specific validated coefficients.

## Next gates
Extend independently validated field coverage for grades and pre-race variables; increase exact-top-boat and venue-controlled sample counts; compare against actual frozen G2/G2-kai outputs and original 2026-12-13 morning rough-race cohort only when available. Do not substitute actual ST/course or reconstructed +18 reference for historical predictions. No selection rules or coefficients promoted; no worker.js, production, G2/G2-kai or deploy workflow changes.
