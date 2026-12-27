# AXIS6 新旧実戦比較方式の統合入口 2026-12-27

- `UnifiedMethod.rank_mixed(records, cutoff, plan, limits, partial)` を追加。既存 `rank()`、既存6プロファイルとデフォルトを変更しない。現行Worker・保存・配備も変更なし。
- reference: target各区分、本命→穴→荒れ、着順補正なし。candidate: 本命→荒れ→穴、荒れは基準10点の全配当一致スコア×過去的中時の目標配当率（保存朝点タグ別、25件縮約）の平方根。穴はtarget。選定後各最大3Rの末尾1点補正。朝点欠損は補助係数1、点数代用なし。
- 各区分10〜20上限。partial明示時だけ1〜9を許容する。締切まで8分超のスナップショットのみ、日付・時刻・重複の検査。選定後は他区分と重複しない。候補不足の強制補充なし。
- 既固定 [cc059fb9](https://github.com/saumhsau288-collab/boat-score-api/commit/cc059fb9dc7e862e9df489293a4f6750c6e3cffc) の予測専用入力（当日の結果未使用）で、reference 24R・candidate 24R、全レースID、10点、補正前10点、補正有無、選定スコア、補正リスク、一致を実測。候補重複と少数時の明示承認ルールも検査成功。過去のレース結果を新しい予想の変更に使用していない。
- 17:50:48 JST時点の新規比較：両24R未締切、照合成功、的中率未算出。17:51:06時点の別固定16R：1R除外、14R未締切、1Rは結果未確認（公式直取得でも未検証または返還の可能性、確定除外扱いはしない）。[新比較Actions](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/52083741951) / [別16R](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/52079348952)。
- 方式接続のみ。実測の優位性・日次の安定性は未検証。
