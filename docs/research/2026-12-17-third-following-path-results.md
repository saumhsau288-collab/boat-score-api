# Third following-path audit 2026-12-17
Research only, promotionAllowed=false. fc0087cb6c405cbeee80c788b4dbb172fd28d29e; run 50050259300 job 154294582426 and isolated validation 50050260344 succeeded. 541 training, 192+229=421 reused test races. 10 exact orders. Entire ordered first-second marginal preserved by each third-only replacement.
| model | exact10 | pair covered | third miss | conditional third top1 | conditional third top2 |
|---|---:|---:|---:|---:|---:|
|layout|194|279|85|160|271|
|history|200|279|79|156|269|
|head|203|281|78|159|270|
|headHistory|200|281|81|161|270|
|layoutPathOnly|190|245|55|146|248|
|layoutPathContext|192|248|56|148|251|
|historyPathOnly|192|245|53|146|248|
|historyPathContext|190|247|57|148|251|
|headPathOnly|199|248|49|146|248|
|headPathContext|200|250|50|148|251|
|headHistoryPathOnly|195|249|54|146|248|
|headHistoryPathContext|193|247|54|148|251|
Head baseline vs headPathContext: payout <2000 157/181 vs146/181; 2000–2999 25/50 vs25/50; >=3000 21/190 vs29/190. These are retrospective labels, not selection results. Pair coverage drops despite identical pair marginals because global ten-order allocation changes. Fewer third misses alone are not improvement. Conditional top1/top2 also decline; actual first-second conditioning is descriptive only. Actual first-second boat separation 1: head97/170 vs context105/170; gap2 52/119 vs48/119; gap3 29/73 vs26/73; gap4 19/39 vs14/39; gap5 6/20 vs7/20. Cannot use actual pair separation for prospective routing. Boat numbers proxy, no measured trajectories or wake/interference evidence. No causal conclusion. Next research: evaluate non-outcome-dependent pre-race context and evidence coverage; preserve frozen protocols. No runtime, KV or deployment modifications.