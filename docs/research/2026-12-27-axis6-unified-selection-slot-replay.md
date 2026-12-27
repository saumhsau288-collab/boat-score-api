# AXIS6 選定方式固定・着別候補漏れの再検証 2026-12-27

Exploratory Dec16–26 previously seen. Selection-only policies fixed from preceding exploration; same selected race IDs for every order correction, all races in denominator, main unchanged. Base selection score and risk calibration only prior days. Ten unique orders, at most one exchange per changed race, up to 1/3 changes per category/day or main0 hole3 rough1. No live selection, no deployment. Actual payouts only evaluation. Not a prospective result.

基準選定と新選定2通り。12/16–26の1084通常Rから各日区分別で同一レースIDに10点固定。穴は2000–5999円、荒れは6000円以上を目標配当とする。既に使用した探索期間。

## 1日10R上限

|選定|区分|補正|照合|的中|回収率|最大配当除外|目標的中|増/減的中|補正数|
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
|target|hole|base (10R)|110|41|80.5%|69.9%|11|0/0|0|
|target|hole|adaptive1 (10R)|110|41|105.9%|72.9%|12|2/2|11|
|target|hole|adaptive3 (10R)|110|42|109.1%|76.1%|13|3/2|33|
|target|rough|base (10R)|110|31|132.6%|87.3%|5|0/0|0|
|target|rough|adaptive1 (10R)|110|32|133.7%|88.4%|5|1/0|11|
|target|rough|adaptive3 (10R)|110|32|133.7%|88.4%|5|1/0|33|
|balanced_hole_legacy_rough|hole|base (10R)|110|52|88.7%|78.2%|15|0/0|0|
|balanced_hole_legacy_rough|hole|adaptive1 (10R)|110|52|84.9%|78.3%|17|2/2|11|
|balanced_hole_legacy_rough|hole|adaptive3 (10R)|110|52|84.9%|78.3%|17|2/2|33|
|balanced_hole_legacy_rough|rough|base (10R)|110|43|155.4%|124.8%|7|0/0|0|
|balanced_hole_legacy_rough|rough|adaptive1 (10R)|110|43|155.4%|124.8%|7|0/0|11|
|balanced_hole_legacy_rough|rough|adaptive3 (10R)|110|43|157.5%|126.9%|7|1/1|33|
|target_hole_legacy_rough|hole|base (10R)|110|41|80.5%|69.9%|11|0/0|0|
|target_hole_legacy_rough|hole|adaptive1 (10R)|110|41|105.9%|72.9%|12|2/2|11|
|target_hole_legacy_rough|hole|adaptive3 (10R)|110|42|109.1%|76.1%|13|3/2|33|
|target_hole_legacy_rough|rough|base (10R)|110|45|154.7%|124.1%|7|0/0|0|
|target_hole_legacy_rough|rough|adaptive1 (10R)|110|45|154.7%|124.1%|7|0/0|11|
|target_hole_legacy_rough|rough|adaptive3 (10R)|110|45|156.8%|126.2%|7|1/1|33|

## 1日15・20R上限の比較

|選定|区分|補正|照合|的中|回収率|最大配当除外|目標的中|増/減的中|補正数|
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
|balanced_hole_legacy_rough|hole|base (15R)|165|78|84.7%|77.6%|19|0/0|0|
|balanced_hole_legacy_rough|hole|adaptive1 (15R)|165|78|102.0%|80.0%|20|2/2|11|
|balanced_hole_legacy_rough|hole|adaptive3 (15R)|165|78|103.5%|81.5%|21|3/3|33|
|balanced_hole_legacy_rough|hole|base (20R)|220|107|91.4%|86.1%|25|0/0|0|
|balanced_hole_legacy_rough|hole|adaptive1 (20R)|220|108|104.8%|88.3%|26|2/1|11|
|balanced_hole_legacy_rough|hole|adaptive3 (20R)|220|106|103.6%|87.1%|26|2/3|33|
|balanced_hole_legacy_rough|rough|base (15R)|165|57|110.1%|89.7%|6|0/0|0|
|balanced_hole_legacy_rough|rough|adaptive1 (15R)|165|57|110.1%|89.7%|6|0/0|11|
|balanced_hole_legacy_rough|rough|adaptive3 (15R)|165|57|110.1%|89.7%|6|0/0|33|
|balanced_hole_legacy_rough|rough|base (20R)|220|67|95.4%|80.1%|7|0/0|0|
|balanced_hole_legacy_rough|rough|adaptive1 (20R)|220|67|95.4%|80.1%|7|0/0|11|
|balanced_hole_legacy_rough|rough|adaptive3 (20R)|220|67|95.4%|80.1%|7|0/0|33|
|target_hole_legacy_rough|hole|base (15R)|165|69|81.5%|74.4%|15|0/0|0|
|target_hole_legacy_rough|hole|adaptive1 (15R)|165|70|97.4%|75.4%|15|2/1|11|
|target_hole_legacy_rough|hole|adaptive3 (15R)|165|69|100.4%|78.4%|17|4/4|33|
|target_hole_legacy_rough|hole|base (20R)|220|89|79.7%|74.4%|22|0/0|0|
|target_hole_legacy_rough|hole|adaptive1 (20R)|220|88|74.4%|71.0%|22|0/1|11|
|target_hole_legacy_rough|hole|adaptive3 (20R)|220|89|92.7%|76.2%|23|3/3|33|
|target_hole_legacy_rough|rough|base (15R)|165|60|119.4%|99.0%|7|0/0|0|
|target_hole_legacy_rough|rough|adaptive1 (15R)|165|60|119.4%|99.0%|7|0/0|11|
|target_hole_legacy_rough|rough|adaptive3 (15R)|165|60|119.4%|99.0%|7|0/0|33|
|target_hole_legacy_rough|rough|base (20R)|220|64|90.1%|74.8%|7|0/0|0|
|target_hole_legacy_rough|rough|adaptive1 (20R)|220|64|90.1%|74.8%|7|0/0|11|
|target_hole_legacy_rough|rough|adaptive3 (20R)|220|64|90.1%|74.8%|7|0/0|33|

## 判断

- 前段の選定のみ比較を再現（基準と新選定の10R、15R、20R）。本命は全比較で着順・選定を固定。
- 穴：高配当目標を優先した選定では10R/日の3R補正で41→42/110、80.5→109.1%、最大配当を除くと76.1%にとどまる。バランス選定10R/日は52/110維持だが88.7→84.9%に悪化。20R/日のバランス選定で1R補正なら107→108/220、91.4→104.8%、最大除外88.3%。いずれも未見日で未確認。
- 荒れ：旧高配当条件を補助評価する新選定では10R/日の1R補正で変化なし、3R補正で43/110維持（1増1減）、155.4→157.5%、最大除外126.9%。改善が組合せ1件の入れ替えに依存。15・20R/日は補正効果なし。基本方式を基準とする。
- 穴と荒れは同一の補正を重ねず、選定方式と補正の組合せを独立比較する。混合上限（穴20R・荒れ10Rなど）はこの比較では未検証。同一日に先に穴を選ぶことが荒れの対象へ影響する。
- 実戦固定済み16R、アプリ、配備に変更なし。統合後の新規成績ではなく、候補の探査結果。

再現: `python scripts/axis6-unified-selection-slot-replay.py HISTORICAL_JSON DEC26_JSON SCORE_JOINED_JSON OUTPUT_JSON`。日別比較・12/26単日・最大配当除外はJSONに保存。
