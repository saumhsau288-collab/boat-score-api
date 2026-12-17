# Integrated first-second audit (2026-12-17)
Research only; promotionAllowed=false. Commit 82b76a87cb8f02878dfd51249f9fd9714679e940, run 50044251424 job 154274046684 succeeded. Training 541 through Dec10, test 192+226=418 reused Dec11–17 races, all payouts. Same five variants; no fitting changes. Archived exclusions and payout consistency; independent official verification pending.
|model|ordered1|ordered2|unordered1|unordered2|first marginal|exact ten|first-second covered by ten|unordered pair covered by ten|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|base|86|147|118|185|226|193|284|316|
|baseSetLayoutOrder|97|154|129|197|232|200|273|309|
|allLayout|97|158|131|206|244|193|278|313|
|headSpecificLayout|97|161|133|215|244|202|280|310|
|headSpecificCrossed|96|158|135|209|232|201|276|305|
Ordered pair probabilities marginalize third place; unordered sums both directions. One/two pair selections are distinct from coverage among existing ten exact orders, whose unique pair count varies by race. HeadSpecificLayout: 280/418 ordered pair covered, 202/418 exact; 78/418 pair covered but third absent for actual ordered pair. This is descriptive, not proof all misses recoverable under equal 10-order budget. Conditional exact hit given pair covered 202/280. Next: classify missed third by national/third-rate/motor rank and adjacency using existing data, avoid outcome-based routing or changes to forward frozen protocol. No runtime, KV or deployment changes.