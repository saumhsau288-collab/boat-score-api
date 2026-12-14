# AXIS 6 期間固定研究・保存キー整理 2026-12-14
## 検証
fa79c185 の5件の隔離テスト (49196160265,49196160185,49196160241,49196160194,49196160207) 全成功。未配備。
## 旧Actions整理
- axis6-score-baseline-audit.yml: 12/3〜12/12固定、run 49112604009 success、結果 docs/research/2026-12-13-axis-score-baseline-results.md。
- axis6-g2-ten-endpoint-audit.yml: 12/3〜12/13固定、run 49118311192 success、結果 docs/research/2026-12-13-g2-ten-endpoint-temporal-audit.md。
両者とも read-only、schedule/workflow_callなし。主要配備・隔離検証workflowからファイル名参照なし。現在の方式判定・予想生成には使わない期間固定の研究。元YAMLを同一blobのまま docs/archive/workflows/ に移動し、必要なら元パスへ復元する。全外部手動起動リンク・他ブランチ依存は未調査。現行のデータ収集、照合、アクセス、バックアップ、未完了研究は残す。
## 保存キー（worker.js 静的棚卸し）
| 保存キー | 役割 | 方針 |
|---|---|---|
| morning: | 朝予想の元記録 | 保護 |
| g2-morning-selection:v1: | 朝の固定選定 | 保護 |
| g2-before-frozen:v1: | 締切前G2系固定予想 | 保護 |
| g2-supplement:v1: | 朝以降の補完選定 | 保護、朝に混ぜない |
| morning-recovery:v1: | 朝情報不足時の復旧資料 | 保護 |
| before-archive:v1: / before-audit:v1: | 直前の取得記録・監査 | 保護 |
| result-archive:v1: | 公式結果・除外 | 保護 |
| rank-audit:v1: | 照合可能性の証拠 | 保護 |
| four-final:v1: / four-fallback:v1: | 確定・代替の別記録、両方に読み取り参照あり | 保護 |
| yellow-final:v2: | 現行ペアと旧mode別互換読み取り | 保護 |
| research-g:v1: | G固定研究予想、DOからのミラーあり | 保護 |
| yellow-manual:v1: | 手動条件 | 保護 |
| recent50-evidence:v1: | TRACE証拠 | 保護 |
| verified-beforeinfo: | 短期キャッシュ TTL180秒 | 自然失効、手動削除不要 |
| display-timetable:v1: | 締切表示キャッシュ TTL7日 | 自然失効 |
| scheduler-health:v1: | スケジューラ診断 TTL30日 | 自然失効 |
| four-prediction-final:v4: | ブラウザlocalStorage | 現物と復習依存未確認、保留 |
1年TTLの記録が存在。似たキーは重複と断定しない。DOとKVのミラーは復旧設計。現在のKV実データ・件数・サイズ・TTL残日数は403/無効認証のため未確認。削除0、TTL変更0。日別選手履歴やバックアップを保護する。
## Git棚卸し
整理前の現行treeに同一blobの追跡ファイル重複0。129 active workflow YAMLのうち今回2件を保管へ移動し127件。過去の全履歴・研究集計の重複期間は削除しない。KV/D1/本番/Preview/worker.js変更なし。
