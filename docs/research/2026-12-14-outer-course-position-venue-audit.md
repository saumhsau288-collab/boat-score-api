# Outer exhibition course position audit — 2026-12-14
Sources: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49119236859 (119 verified paired races on Dec 12–13 with timestamp-matched exhibition, start and weather); prospective blue-frame run https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49164099555 succeeded at 06:08 JST with 0 original records and 0 settled; no blue/white accuracy yet.
 
Outer means exhibition course 4–6, NOT actual race course. Denominator is races, not boats. Rank ties use competition rank. Outcome-conditioned descriptive findings; no betting/model recommendation, no worker or production change.
 
| Group | N | Outer second | Outer third | Either second/third outer | Both outer |
|---|---:|---:|---:|---:|---:|
| All |119|37|62|85|14|
| Payout >=3000 |52|20|29|40|9|
| Payout <3000 |67|17|33|45|5|
| Wind <3 m/s |92|22|52|63|11|
| Wind >=3 m/s |27|15|10|22|3|
| Wave <3 cm |105|29|55|72|12|
| Wave >=3 cm |14|8|7|13|2|
| >=2 outer boat numbers among morning top3 scores |44|17|25|34|8|
| <2 outer boat numbers among morning top3 scores |75|20|37|51|6|
 
Day split wind <3: Dec12 second 3/14, third 8/14; Dec13 second 19/78, third 44/78. Wind >=3: Dec12 second 6/8, third 2/8; Dec13 second 9/19, third 8/19. Excluding Hamanako: second 17/84 vs 11/21. Wave <3 second 5/17 vs 24/88 by date; wave >=3 second 4/5 vs 4/9; excluding Hamanako 22/93 vs 6/12. Wind/wave are correlated and thresholds exploratory, not independently validated.
 
| Venue code | N | Outer second | Outer third | Either outer |
|---|---:|---:|---:|---:|
|6 Hamanako|14|9|6|13|
|8 Tokoname|9|4|5|7|
|11 Biwako|11|1|7|8|
|12 Suminoe|9|3|6|6|
|13 Amagasaki|9|4|2|6|
|15 Marugame|10|3|4|7|
|17 Miyajima|16|2|9|10|
|18 Tokuyama|8|2|5|6|
|19 Shimonoseki|10|5|4|7|
|20 Wakamatsu|5|2|3|4|
|21 Ashiya|6|1|5|5|
|22 Fukuoka|11|1|5|5|
|23 Karatsu|1|0|1|1|
 
Among outer seconds (37): 23 top3 morning evaluation; 9 top2 exhibition; 20 rank4+ exhibition; 20 top2 average ST. Among outer thirds (62): 39 top3 morning evaluation; 17 top2 exhibition; 32 rank4+ exhibition; 28 top2 average ST. All six average ST known for these subsets. These counts describe finishers only; no control group of nonfinishers in archived observation output, so no feature-specific probability or performance improvement inferred. For next audit obtain all-six archived exhibition rows and actual validated race entry if available, predeclare conditions and independent date blocks, compare against same-race baseline; keep grade/motor unknown until verified. No changes to app or prediction model.
