# AXIS6 9方式・着順別研究 引継ぎ（2026-12-14 21:11 JST）

## 認証復旧
- 旧 AXIS6-DEV は非active、KV直接読み取り HTTP 401。
- ユーザーが Cloudflare で対象アカウントの Workers KV Storage 読み取り専用トークン AXIS6_POSITION_READ を作成。GitHub 環境 boat-score-2-preview のシークレット AXIS6_POSITION_READ_TOKEN に登録。既存トークンは変更しない。設定画面で有効期限1年を案内したが、実際の期限日は未確認。秘密値は記録しない。
- 監査コミット 690913387dc51010e9a62f6301d444a609807a07。実行 https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49281374580 の再実行は成功（job 151630693994）。
- user token verify HTTP 200 active、namespace read HTTP 200、archive value read HTTP 200。account token verify HTTP 401 は残るが、ユーザートークンによる必要な読み取りは成功。アプリ配備なし。

## 研究結果（保存予想との一致を条件とする過去データ再計算）
対象 12/10–14、12/10–12 選定期間、12/13–14 検証期間。768件の元レコード、577件読み取り候補、294件受理。除外54件、保留137件。受理外は morning_or_result_invalid 164件、baseline_parity_failed 119件。
- G2 294件、G2改・風波・統合 各274件、G 279件。
- G2＋TRACE、G2改＋TRACE、G2改・統合＋TRACE、G＋は各0件。9方式共通0件で729組合せの実レース検証は未成立。模擬データの動作試験は成功済み。
- G＋証拠不一致279件、legacy pairなし8件、時刻不適合7件。元データ不足・保存形式・判定条件を切り分けること。
- 4方式共通の83件（選定）と191件（検証）で64組合せを比較。選定された組合せ G2改-G2改-G2。検証期の本命10点は基準77/191、選定77/191、穴10点は25/191→27/191。着順完全一致17→14。採用判断は保留。
- 個別着順の選定結果（先行期間） ["G2","G2","G2改・統合"]。これは同一艇重複・着順間の関係を考慮しない診断であり、実運用の採用根拠ではない。
- 既存の認証済みサービスAPI比較（別監査 https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49280432398 ）ではG2 293件、G2改212件、共通212件。直接原本再計算の件数とは定義が異なるため混同しない。

## 再開時の優先事項
1. TRACE3方式とG＋の0件の原因を直接取得した原本の集計診断で確認。欠損を結果から逆算して補完しない。
2. 取得できた5方式について共通対象を精査し、方式・着順・上位3艇の順序不一致を区別して研究。3,000円以上の結果群と開催場別の比較は事後検証と明示する。
3. 9方式729組合せを同一レースで検証可能になった時点で、未使用期間でも再検証する。
4. F・転覆・返還など集計対象外を除き、締切前保存時刻・実着順の検証を維持する。生の過去スコアは保存されておらず、保存買い目との一致は元の数値スコア一致を証明しない。
5. 既存9方式、worker.js、公開アプリ、本番、保存原本を変更せず研究のみ。認証トークンは秘密として扱い、研究結果は集計値のみGitHubに保存する。

## 実行ログのカバレッジ（集計）
```json
{
  "days": [
    {
      "date": "20261210",
      "source": 120,
      "invalid": 0,
      "missingResultArchive": 0,
      "excluded": 5,
      "pending": 0,
      "readCandidates": 115,
      "beforePresent": 109,
      "snapshotPresent": 0,
      "legacyPairPresent": 111
    },
    {
      "date": "20261211",
      "source": 132,
      "invalid": 0,
      "missingResultArchive": 0,
      "excluded": 8,
      "pending": 2,
      "readCandidates": 122,
      "beforePresent": 109,
      "snapshotPresent": 61,
      "legacyPairPresent": 112
    },
    {
      "date": "20261212",
      "source": 144,
      "invalid": 0,
      "missingResultArchive": 0,
      "excluded": 18,
      "pending": 77,
      "readCandidates": 49,
      "beforePresent": 48,
      "snapshotPresent": 44,
      "legacyPairPresent": 49
    },
    {
      "date": "20261213",
      "source": 204,
      "invalid": 0,
      "missingResultArchive": 0,
      "excluded": 13,
      "pending": 31,
      "readCandidates": 160,
      "beforePresent": 158,
      "snapshotPresent": 156,
      "legacyPairPresent": 159
    },
    {
      "date": "20261214",
      "source": 168,
      "invalid": 0,
      "missingResultArchive": 0,
      "excluded": 10,
      "pending": 27,
      "readCandidates": 131,
      "beforePresent": 130,
      "snapshotPresent": 127,
      "legacyPairPresent": 130
    }
  ],
  "coverage": {
    "input": 577,
    "accepted": 294,
    "byReason": {
      "morning_or_result_invalid": 164,
      "baseline_parity_failed": 119
    },
    "legacyByReason": {
      "legacy_plus_evidence_mismatch": 279,
      "legacy_pair_missing": 8,
      "legacy_pair_timing": 7
    },
    "methods": {
      "G2": 294,
      "G2改": 274,
      "G2改・風波": 274,
      "G2改・統合": 274,
      "G2＋TRACE": 0,
      "G2改＋TRACE": 0,
      "G2改・統合＋TRACE": 0,
      "G": 279,
      "G＋": 0
    }
  },
  "cut": "20261213",
  "workerSha256": "630e75a192e5ee8118ab4f8bd2faeb1b15e064562326644c7bef1448730fef18",
  "limits": "No historical raw score persistence: matching saved tickets and timestamps is necessary, not proof of original numerical score identity. Source approval/provenance must be independently checked. Reused dates are not fresh validation. Legacy G/G+ require a matching predeadline archive pair with common evidence; original upset4 parity checked separately, research upset10 uses the first-ranked order leader for all methods. Raw and pooled-SD sensitivity experiments are separate; normalization is not probability calibration. Independent position rank diagnostics omit pair interactions and distinct-boat constraints. Position and mix selection use earlier dates only. No forecast advice."
}
```
