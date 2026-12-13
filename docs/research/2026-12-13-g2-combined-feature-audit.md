# Combined-feature retrospective audit (2026-12-13)
Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49118311192 jobs 151093587125, 151093586772. Same 122/160 retrospective rows as previous note, not independent prospective confirmation. No model or deployment change.

Definitions: r1 = boat 1 evaluation rank; outer = count of boat numbers 4–6 among top 3 evaluation ranks; nat = boat 1 national win rate; gap = top-two score gap; slow = boat 1 average ST at least 0.03 s slower than any boat 4–6; complete ST requires valid ST for all four. Boat number not actual entry course. 14/122 and 39/160 have incomplete ST. National rate for boat 1 available in all rows.

H1 r1>=4 AND outer>=2; H2 r1>=4 AND nat<5; H3 outer>=2 AND nat<5; H4 r1>=4 OR both top 2 outer; H5 complete ST and >=2 of r1>=4, outer>=2, nat<5, slow; H6 complete ST and r1>=4 and slow. M1 nat>=6 and r1<=2; M2 nat>=6 and r1=1 and gap>=10; M3 nat>=6 and complete ST and not slow; M4 nat>=6 and outer<=1; M5 nat>=6 OR (r1=1 and gap>=10).

Counts n/high>=3000/main hit/upset hit:
| condition | Dec11–12 | Dec13 |
|---|---|---|
| H1 | 21/13/9/4 | 27/12/11/4 |
| H2 | 25/13/8/5 | 33/14/15/7 |
| H3 | 15/10/5/2 | 22/11/10/3 |
| H4 | 46/22/19/8 | 53/23/25/9 |
| H5 complete ST | 41/23/13/8 | 43/23/16/10 |
| H6 complete ST | 16/10/6/2 | 16/5/8/4 |
| M1 | 37/9/25/2 | 48/11/31/6 |
| M2 | 12/2/8/1 | 22/4/14/1 |
| M3 complete ST | 39/11/26/3 | 42/12/24/6 |
| M4 | 30/8/19/1 | 49/13/30/6 |
| M5 | 55/15/36/3 | 69/22/38/8 |

Common venue codes 6, 9, 11, 13, 17, 18, 19, 20, 21, 23. Baseline 99/38/47/14 and 102/36/57/14. Pooled common venue subset only, not adjusted for changing venue weights.
- H3: 13/8/5/2 and 10/6/5/1
- M1: 30/6/22/2 and 32/6/22/5
- M2: 10/0/8/1 and 12/1/8/1

Limitations: multiple exploratory comparisons, small denominators, reused data, missing actual course, grade, motor, exhibition and weather. No confirmed predictive edge; high-payout occurrence distinct from ten-ticket outcome. Do not promote thresholds. Need future dated validation with frozen definitions and complete-case ST accounting.
