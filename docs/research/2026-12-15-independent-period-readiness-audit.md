# 独立検証準備の確認記録（2026-12-15 JST）

## 確認済み
- 予定期間 2026-12-16〜22 は変更しない。12/15までのデータは探索・品質監査に使用済み。
- 開発ブランチ fix-boat-score-2-syntax-20261115 で以下を読み取り確認。
  - `worker.js` blob `1ceae40b872765dbd95bb86f00033bc9f546ed2c`
  - `.github/workflows/boat-score-2-preview-deploy.yml` blob `170fff79f85b6f181c23648b6988e0eec2a996d8`
  - `.github/workflows/axis6-morning-payout-prospective.yml` blob `aecfdebd496b5ad254bc0da50b37e9a4ff6e671b`
  - `scripts/axis6-morning-payout-prospective.mjs` blob `36312b12f334985739022c5838ef22e3086144c6`
- 過去監査の固定 worker.js blob `b50e3cefca5bc836dce7d09603fbf7d1cb2a1064` (commit bd2d51a9a3457b8a7bf8c42c81392b86d1ca85e1)。開発ブランチと不一致。これはファイル同一性だけの確認で、現在の配備版の証明ではない。
- 朝イチ80R workflow は capture / settle を親 workflow の手動入力から呼ぶ。capture スクリプトは対象日20261215、09:15〜09:29 JST限定。期間16〜22の専用実行設定として扱えない。
- 12/16〜22の比較条件に関する既存メモは確認できたが、対応する専用の実行設定・事前登録版は今回の検索で特定できなかった。存在しないとは断定しない。

## 検証記録に必要な条件（新方式の提案ではない）
- 開催日・場・R・取得時刻・締切時刻・保存元の記録、重複除外。
- 朝イチと直前・復旧記録を分離。確定着順、実進入、払戻は事後資料として区別。
- 事故・返還・不明結果・欠損の件数を分母と別に明示。
- 比較方法の事前登録と実行コードの版の確認。観測後の条件変更を独立比較に混入しない。
- 実施期間開始前のため実測値は未取得。専用設定の確認までは独立検証の準備完了・自動実行保証とはしない。

既存G方式、アプリ、KV、固定期間・条件を変更しない。この記録は研究用mainへの文書追加のみ。
