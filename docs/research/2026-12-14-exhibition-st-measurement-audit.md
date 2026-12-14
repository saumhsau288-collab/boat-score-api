# 保存展示STの測定監査 2026-12-14
- 49226019807成功、9153走同一比較。平均ST MAE0.05171747、個人履歴0.05044422、平均合成0.05050213秒。枠なり完全1118R、実外ST優勢135Rに対し個人履歴識別1R。採用保留。
- Worker既存before-audit:v1のGET /api/research/before-audit が start[].startTiming を返すことをコードで確認。before-archive GETは件数のみ。新規Worker変更不要。
- 11/30〜12/13のbefore-auditとracerHistoryを同一場R/艇/結果順/締切で照合する読み取り専用監査を追加。全艇数値ST一致サンプルで展示・平均・単純合成の実ST誤差を計測。F/Lや欠損は除外、欠損をゼロにしない。事後の実進入で層別した内外差は記述統計。予想入力化なし。
- CF Access既存service tokenのみ使用。401/403は失敗として停止、代替経路なし。実行結果未確認。原本や認証情報を公開せず集計のみartifact。予想、Worker、KV、本番変更なし。
