# Six-head common context audit, 2026-12-17
Research only; promotionAllowed=false. Commit c3e09a6f2fefde0ded85c8ff9105fe49ef39d309; run 50041553986 job 154264732565 and isolated validation 50041553833 succeeded. Aggregate logs read. Complete 959, training 541 through Dec10, middle 192, late 226 (one more settled result). Test 418 reused dates; all payouts, 10 exact orders. Same grouping for all variants, base model marginal winner computed from predeadline inputs. Head means boat, not actual entry course.
| group | n | base | allLayout | baseSetLayoutOrder | headSpecificLayout | headSpecificCrossed |
|---|---:|---:|---:|---:|---:|---:|
|all|418|193|193|200|202|201|
|head1|299|152|152|155|151|153|
|head2|62|27|25|29|26|26|
|head3|33|8|9|8|14|12|
|head4|13|4|3|5|7|6|
|head5|9|2|3|3|3|3|
|head6|2|0|1|0|1|1|
|ST faster by >=.02|70|23|24|29|29|27|
|ST similar|41|17|14|15|19|18|
|ST slower by >=.02|8|1|3|1|3|3|
|payout <2000 POST|180|148|153|152|156|154|
|payout 2000–2999 POST|50|24|24|26|25|25|
|payout >=3000 POST|188|21|16|22|21|22|
Actual head matches baseline marginal head 226/418. Head3 base 5/11 and 3/22 vs headSpecificLayout 7/11 and 7/22. Head1 base 71/142 and 81/157 vs headSpecificLayout 71/142 and 80/157. Many subgroups, small outer samples and reused data; no subgroup routing or threshold selection. Payout is a retrospective outcome label, not a predeadline selector. National win rank differs from stored evaluation score. Head-specific aggregate gain is not a demonstrated improvement on >=3000 stratum. No new prediction method or application changes.
Next gate: freeze same 5 variants and grouping rules for independent later dates, with earlier fixed training through Dec10, paired gains/losses and coverage, no interim model tuning. Independent official result/accident corroboration and original capture-time evidence remain outstanding. No worker, KV, deployment changes.