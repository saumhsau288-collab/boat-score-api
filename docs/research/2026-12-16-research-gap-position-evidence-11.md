# 研究不足項目 G04/G01/G08 — 90日個人別集計の復旧 第11回
2026-12-16 JST。c589b249追補。評価方式・係数・選定・予想・アプリ・worker・KV・配備・本番変更なし。

既存集計workflow 452918201 (AXIS 6 compare 30 and 90 day racer histories) はactive。run49200279306の旧失敗job151360360959のログで、当時90日のうち56日/7460R/44760出走しかなく、34日欠落のため AssertionError: 90 day archive incomplete; rerun after backfill succeeds で停止したことを確認。この旧値は90日完成値として採用しない。
その後run49209503438のbackfill成功および60日分manifestを前回確認済み。保存範囲は90日、候補12257R/73542出走。集計成果物 audits/2026-12-14-90day-profiles-v1.json は再実行前404。
今回run49200279306の失敗jobの再実行を要求し成功応答を確認。attempt3/job153112114700がin_progress、checkout中であることを確認。workflowは専用research/official-k-archiveをcheckoutし、LZH/TXTハッシュ検査、サービス履歴検査、日場R重複検査、30/90/前60日の選手別プロフィールを集計する構成。再実行の成功・集計数値・成果物保存は別途確認が必要。既存コードや保存原本の変更なし。今回新規予測性能検証は行っていない。
