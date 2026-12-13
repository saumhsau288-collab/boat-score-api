# AXIS historical feature evidence gap audit — 2026-12-13

Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49109101419 (job 151064493095).
Recomputed directly from 568 unique AXIS_COMPLETE_FEATURE_ROW records.

| JST date | Settled | Strict valid | Dual-deadline candidate | Still unavailable |
|---|---:|---:|---:|---:|
| 20261126 | 135 | 0 | 0 | 135 |
| 20261127 | 153 | 52 | 3 | 98 |
| 20261128 | 110 | 99 | 10 | 1 |
| 20261129 | 170 | 147 | 18 | 5 |
| Total | 568 | 298 | 31 | 239 |

Strict invalid = 270 (125 deadline mismatch, 145 absent or duplicate).
125 absolute deadline differences in minutes: <=5: 24; >5–15: 8; >15–60: 20; >60: 73.
31 have verified start/exhibition rows and capture before both deadlines within both 15-minute windows. They remain a separate sensitivity cohort, NOT validated deadline corrections. 94 other mismatches and 145 absent/duplicate are unavailable.
Wind/wave 298; wind direction, verified S/D style, motor field, grade field 0. National win rate six boats 561; local win rate six boats 333. Do not treat unavailable values as zero.
Historical morning phase is legacy time-based, not verified morning_08. T is exhibition-time advantage by observed course, not proof of valid numeric ST values.
Settlements: 290 individual page + 278 daily list/K; 257 >=3000, 169 >=5000, 88 >=10000. These are actual payouts, not predicted hits or ROI.
Missing source records: investigate before-archive:v1:YYYYMMDD, morning:YYYYMMDD and morning-recovery:v1:YYYYMMDD, full/partial/discovered deadlines and collection reason fields. Day 20261126 has no observations exposed; investigate existence rather than assume collection failure. Later archived dates are separate coverage candidates, not independent validation until timestamps and settlement evidence are checked.
No changes to G/G2/G2改, worker, deployment or live prediction records.
