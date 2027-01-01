# Common exclusion shadow v2 — 2027-01-01 JST

## Reproducible retrospective result
Historical files: payout-joined.json (Dec 1–25), holdout-joined.json (Dec 26), score-joined.json (identity join); use axis6-high-payout-model-replay.py load() and axis6-hypothesis-order-replay.py Replay.baseline(x, cat)[:10] for main/hole/rough. Training before Dec 16: 1,259 races. Test Dec 16–26: 1,084 races. Both the frozen ability table and historical ability values matched all 16,752 racer rows in score-joined.json. Data availability at historical prediction time is not established; this is not a prospective result.

Rule: use official ability from axis6-position-model-data.mjs (axis6_position_model_v1), not rankedScores. Missing or mismatched racer ID or ST -> unknown. Omitted boats = never first across the three ten-ticket sets. Compare to boat 1. R = count of: boat 1 ranked 4–6 by ability (tie boat ascending); outer max ability >= inner max +5; outer min ST at least .02 faster than inner min ST.
- Single: >=2 omitted boats ability +5 and ST faster >=.02.
- A: >=2 omitted boats ability +5 and ST at least as fast, OR R>=2 and boat4 qualifies under single per-boat condition.
- B: >=2 omitted boats ability +3 and ST faster >=.02, OR R=3.
- Flag A AND B only.
Result (n / all-miss / any-hit): all 1084/470/614; single 52/41/11; A 112/83/29; B 106/76/30; intersection 66/53/13. 53/66=80.30%; after exclusion 601/1018=59.04% vs 614/1084=56.64%. All-miss capture 53/470=11.28%. Dec16–20 25/28=89.29%, Dec21–26 28/38=73.68%. Both periods are reused exploratory samples; later period lower, do not assume 80% will hold.

JS parity verified for all 1,084 records against Python rule; malformed identities and missing ST reject; synthetic rankFit comparison verified unchanged selected groups and qualifiers. Current V4 ticket sets differ from the historical three replay models; current production performance remains unknown. No selection mutation, merge, or deployment. Candidate flags are diagnostics only. Commit: 1f71977710abdecfb59512e3e51ab3c456dd43e1.
