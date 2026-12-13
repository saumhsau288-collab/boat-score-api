# Individual prediction blue-frame validation — 2026-12-14 JST
Preview deployment: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49121027332. Source of outcome evidence: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49119236859 (both read-only jobs succeeded). 119 frozen matched G2/G2-before pairs, 22 on 12/12 and 97 on 12/13. Exhibition/start/weather exact timestamp joins 119/119; all-six numeric exhibition ST 45/119. No archived raw motor percentage in this audit. Exhibition course is not actual race course.
 
| Cohort | N | G2 20 hit | G2 before 20 hit | Winner exhibition rank <=2 | Winner rank >=4 | Winner exhibition course >=4 |
|---|---:|---:|---:|---:|---:|---:|
| Payout <3000 |67|60|58|48|8|3|
| Payout >=3000 |52|13|16|24|21|12|
| G2 miss / before hit |6|0|6|5|0|0|
| G2 hit / before miss |5|5|0|2|3|1|

High-payout before misses: first prefix present but first+second absent 15, of these second exhibition rank >=4 10, exhibition course >=4 10. First+second prefix present but third absent 7, of these third exhibition rank >=4 5, exhibition course >=4 6. These are outcome-conditioned descriptive counts, not predictive rules. No coefficient change or causal claim. Small samples and common archive cohort.
 
Blue-frame validation: existing venue table trained using 12/12–13; cannot evaluate independent predictive merit on these same dates. On 12/12 alone, venue counts 6:7,17:9,18:3,19:3. Only 17 reaches 8 observations; 20-ticket G2 and before are tied at 8/9 (this tie refers to combined 20, not individual category). Actual per-category markings require saved tenTrial category, not morning 60-list category. Existing archived audit row does not include tenTrial category, so no blue/white rates inferred from it. Prospective validation uses dates >=12/14, exact deployed helper, immutable predeadline saved inputs, verified results and exclusion flags; report marked/unmarked/unsupported separately and pair same category across methods. This is reconstructed display eligibility, not proof of actual user-visible frame or saved UI event. No new race outcomes are asserted at 06:06 JST. G/G+ needs per-race predeadline fit record and same-date historical conditioning, not transferred G2 metrics. Do not change worker or deploy for this study.
