# AXIS6 統合基準着順固定・選定だけの再検証 2026-12-27

Exploratory previously viewed Dec16–26. Fixed integrated baseline orders for every race and category; no order correction or current result use for selection. Train through Dec15; early calibration Dec11–15 using prior Dec1–10 models, then prior-day updates. Historic verified result cohort only. Old group missing is neutral for soft modifiers, strict gate excludes. Target hole 2000–5999 rough >=6000; any score not a probability; 10/15/20 maximum, no backfill. Main unchanged, disjoint priority main>hole>rough. Actual payout for evaluation only. No live selection/app changes.

校正424R、照合1084R、12/16–26の11日。既使用データでの探索比較。目標配当は穴2000–5999円、荒れ6000円以上。回収率は全照合R各10点×100円の仮想集計。最大払戻除外は分母を維持。

## 1日10R上限の単独比較

|区分|方式|照合|的中|的中率|回収率|最大配当除外|目標的中|100%超の日|
|---|---|---:|---:|---:|---:|---:|---:|---:|
|main|target (10R)|110|69|62.7%|78.2%|75.0%|69|2/11|
|hole|target (10R)|110|41|37.3%|80.5%|69.9%|11|4/11|
|hole|any (10R)|110|56|50.9%|79.2%|71.9%|15|3/11|
|hole|balanced (10R)|110|52|47.3%|88.7%|78.2%|15|3/11|
|hole|legacy_conditional (10R)|110|57|51.8%|82.3%|71.7%|15|2/11|
|hole|target_legacy (10R)|110|44|40.0%|88.1%|77.6%|12|6/11|
|hole|legacy_gate (10R)|78|26|33.3%|41.6%|34.8%|3|1/11|
|hole|scenario_soft (10R)|110|32|29.1%|59.3%|48.7%|6|1/11|
|hole|risk_low (10R)|110|40|36.4%|63.9%|57.3%|11|2/11|
|rough|target (10R)|110|31|28.2%|132.6%|87.3%|5|2/11|
|rough|any (10R)|110|42|38.2%|148.5%|117.8%|7|7/11|
|rough|balanced (10R)|110|34|30.9%|95.0%|64.4%|4|3/11|
|rough|legacy_conditional (10R)|110|43|39.1%|152.4%|121.8%|7|7/11|
|rough|target_legacy (10R)|110|33|30.0%|132.6%|87.4%|5|2/11|
|rough|legacy_gate (10R)|110|26|23.6%|66.4%|46.3%|2|2/11|
|rough|scenario_soft (10R)|110|30|27.3%|78.6%|48.0%|3|2/11|
|rough|risk_low (10R)|110|35|31.8%|140.2%|94.9%|5|2/11|

## 区分別組合せと上限比較

|区分|方式|照合|的中|的中率|回収率|最大配当除外|目標的中|100%超の日|
|---|---|---:|---:|---:|---:|---:|---:|---:|
|hole|target (10R)|110|41|37.3%|80.5%|69.9%|11|4/11|
|rough|target (10R)|110|31|28.2%|132.6%|87.3%|5|2/11|
|hole|target (15R)|165|69|41.8%|81.5%|74.4%|15|2/11|
|rough|target (15R)|165|42|25.5%|94.3%|64.1%|4|2/11|
|hole|target (20R)|220|89|40.5%|79.7%|74.4%|22|2/11|
|rough|target (20R)|220|49|22.3%|75.8%|53.2%|4|1/11|
|hole|balanced_hole_legacy_rough (10R)|110|52|47.3%|88.7%|78.2%|15|3/11|
|rough|balanced_hole_legacy_rough (10R)|110|43|39.1%|155.4%|124.8%|7|6/11|
|hole|balanced_hole_legacy_rough (15R)|165|78|47.3%|84.7%|77.6%|19|4/11|
|rough|balanced_hole_legacy_rough (15R)|165|57|34.5%|110.1%|89.7%|6|5/11|
|hole|balanced_hole_legacy_rough (20R)|220|107|48.6%|91.4%|86.1%|25|4/11|
|rough|balanced_hole_legacy_rough (20R)|220|67|30.5%|95.4%|80.1%|7|4/11|
|hole|target_hole_legacy_rough (10R)|110|41|37.3%|80.5%|69.9%|11|4/11|
|rough|target_hole_legacy_rough (10R)|110|45|40.9%|154.7%|124.1%|7|5/11|
|hole|target_hole_legacy_rough (15R)|165|69|41.8%|81.5%|74.4%|15|2/11|
|rough|target_hole_legacy_rough (15R)|165|60|36.4%|119.4%|99.0%|7|7/11|
|hole|target_hole_legacy_rough (20R)|220|89|40.5%|79.7%|74.4%|22|2/11|
|rough|target_hole_legacy_rough (20R)|220|64|29.1%|90.1%|74.8%|7|3/11|
|hole|balanced_hole_any_rough (10R)|110|52|47.3%|88.7%|78.2%|15|3/11|
|rough|balanced_hole_any_rough (10R)|110|42|38.2%|150.8%|120.1%|7|6/11|
|hole|balanced_hole_any_rough (15R)|165|78|47.3%|84.7%|77.6%|19|4/11|
|rough|balanced_hole_any_rough (15R)|165|57|34.5%|114.2%|93.8%|7|6/11|
|hole|balanced_hole_any_rough (20R)|220|107|48.6%|91.4%|86.1%|25|4/11|
|rough|balanced_hole_any_rough (20R)|220|64|29.1%|91.1%|75.8%|6|4/11|

## 判断

- 本命は全政策で同じ69/110、62.7%、回収78.2%。今回は本命選定の変更なし。
- 穴は目標配当一致スコアと全配当一致スコアの幾何平均（balanced）が10Rで41→52的中、回収80.5→88.7%、最大除外69.9→78.2%。依然100%未満。20Rで91.4%だが上限の最適値は未確定。
- 荒れは穴の選定を固定した target_hole_legacy_rough でも31→45的中、132.6→154.7%、最大除外87.3→124.1%。旧配当条件の補助評価は有望、旧条件の強制は66.4%へ低下。
- balanced_hole_legacy_rough 案の荒れ10Rでは43/110、155.4%、最大除外124.8%、最悪1日除外115.0%、12/26単日5/10・149.5%。15Rで110.1%（最大除外89.7%）、20Rで95.4%。同じ11日を見て選んだ候補であり、未見の将来成績ではない。
- 上記では着順は完全固定、補正・初期仮説の着順変更・チルト・展示STは未介入。穴/荒れの選定間の影響を分離するため3通りの組合せを追加した。確率校正・最低閾値・実運用の全全国カードの件数は未検証。
- 新しい実戦予想、現行アプリ、既存事前固定予想、配備は変更していない。次は候補の固定と未使用日の検証。

再現: `python scripts/axis6-unified-selection-replay.py HISTORICAL_JSON DEC26_JSON SCORE_JOINED_JSON OUTPUT_JSON`。全日別指標・重複比較は出力JSONに記録。
