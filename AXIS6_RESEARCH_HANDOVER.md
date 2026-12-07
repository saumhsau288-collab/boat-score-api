# AXIS 6 研究・開発引継ぎ
更新: 2026-12-07 JST 21時台
目的: チャットを切り替えても既済研究をやり直さず、根拠・未完了項目・次の作業を引き継ぐ。

## 0. 絶対条件
- 作業対象: saumhsau288-collab/boat-score-api / fix-boat-score-2-syntax-20261115。main は変更しない。本番 https://boat-score.onrender.com/ にはアクセス・変更・デプロイしない。
- 開発プレビューのみ: https://boat-score-2-preview.saumh-sau-288.workers.dev/
- Android スマホ Chrome / PWA を想定。管理者版・公開版の整合性を保つ。
- 朝8時一斉予想は本命・穴・荒れ各20R、外部データ使用は朝イチのみ。通常予想とは区別。
- 返還・転覆・Fレースは的中率集計から除外。払戻記録は別管理。
- 旧保存データを上書きせず、締切後に予測順位を再構築して締切前の証跡とみなさない。
- 変更前に対象ブランチ・既存コード・保存内容を確認。重複修正不要。

## 1. 現在の研究目的（ユーザー指定）
本命以外が来そうなレースを対象とする。レースごとに無理に予想を合わせるのではなく、予想パターンに合うレースを選ぶ研究。評価点順位と実際の1〜3着との対応を集計し、頻度順、同率の場合は評価点上位を含む組合せを優先。10点候補を照合して最終6点構成を検証する。一斉予想の該当分類へ、管理者版と公開版で同一の方式を反映することが目標。艇番順位と評価点順位を混同しない。
※「本命以外」(評価点首位が1着でない、1号艇以外が勝つ、穴カテゴリ、通常本命買い目外)は別指標。正式な採用条件を復元し、混同しない。

## 2. 既済研究（ユーザー提供の12/7画像と過去会話の報告）
|項目|状態|
|---|---|
|評価点順位|解析済みとの報告|
|隣接艇評価点差|解析済みとの報告|
|全国・当地勝率差|解析済みとの報告|
|平均ST差|解析済みとの報告|
|艇番別|解析済みとの報告|
|開催場別|初回集計済み、標本不足で補正未確定|
|実進入|後続報告あり、下記参照|
|完全未使用データ検証|未確認|
|10点・6点構成および採用条件|具体的確定表の復元が必要|
|管理者版・公開版への反映|実装完了の証跡未確認|

過去会話から復元した数値（この引継ぎ作成時に原データを再集計していない。正式精度の証明ではない）:
- 11/30〜12/7 全951R（各日131/138/102/111/124/128/121/96）、荒れ・穴系対象150R（20/19/17/16/20/19/20/19、分類定義は原ログで要確認）。
- 11/30〜12/6 全855R、実進入確認538R (62.9%)、4号艇以外の4コース57/538 (10.6%)。評価点順位・着順整合855/855との報告。12/7込みの634Rという後続報告は原ログ未確認。
- 評価点順位別1着: 1位285、2位208、3位169、4位127、5位98、6位64（計951）。首位以外666R。非1位の3着以内率60.7%との報告は分母要確認。
- 研究606R、比較249Rとの報告。ただし完全未使用の独立検証とはいえない。
- 保存穴カテゴリ前半92R/後半58R、崩れ率83.7%/93.1%との報告。締切前の保存証跡不足のため正式精度に使用不可。
- 具体的な6点・10点の順位組合せ、各的中件数、条件別成績は復元できていない。推測で記入しない。ユーザーは反映直前まで進んだと申告しているため、先に既存記録を探す。

## 3. 保存不備と現行コード（GitHubで確認）
引継ぎ直前の開発コミット: 38c460319d48960b2fbdc6a9b64877d532cc80ad
https://github.com/saumhsau288-collab/boat-score-api/commit/38c460319d48960b2fbdc6a9b64877d532cc80ad
コミット内容: 保存済み朝カテゴリのフィールド充足状況診断。変更は .github/workflows/boat-score-2-preview-deploy.yml のみ。
直近 Actions: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47809393794
access-probe success、7日分＋当日の穴カテゴリ読取監査 success、deploy-preview skipped。成果物一覧は空。ジョブ成功は保存内容の合格を意味しない。
過去会話では12/7の穴カテゴリ20Rの capturedAt/deadlineAt/rankedScores/predictedOrder/rankingMethod が各0件との報告。原ログ再確認が必要。

現行 worker.js 7025–7045行付近を読み取り確認:
- item に capturedAt, deadlineAt, rankedScores (6艇の艇番・評価点), predictedOrder, 条件付き rankingMethod を持たせる。
- innerTopTwoCount, innerTopThreeCount, innerTopScore, outerTopScore, innerTopTwoBoats も保持。
- 現行分類: lead>=3 && ordered[0].boat<=3 → main; それ以外で outer>=inner → upset; 残り chaos。各20件まで。method: unvalidated_two_factor_screening / verifiedProbability:false。これは現行暫定式であり研究の最終採用条件とは断定しない。
- 過去会話で保存箇所541–548行、整合検査217–227行、過去参照2919–2936行との報告（行番号は変更されるため再確認）。
- workflow 1800–1837行付近を読み取り確認: pickFieldCoverage、persistenceAudit、firstPickKeys を出力。時刻・順位・評価点の一致、重複、元データ不備、結果照合を監査する。保存データの書換えなし。

## 4. 次に行う工程（上から、必要なものは並行）
1. 直近のActions 47805819224 / 47808788751 / 47809393794、関連コミット・研究メモから確定候補表と実測集計を復元。既済研究はむやみに繰り返さない。
2. 新規保存データで5項目の保存充足と元データ一致、締切前の取得を確認。過去保存は改変しない。管理者版・公開版の同一レース・同一条件の一致を確認。開発環境のみ。
3. 復元した順位組合せ・選別条件を固定し、未使用の時系列データで独立検証する。未取得、除外、照合済みの母数を明示する。正式な成績と参考集計を混同しない。
4. 実装済みの範囲を点検し、必要な変更だけ開発ブランチに反映。反映後に構文検査、保存・表示・回帰検証。未実施は未実施と記載。
5. このファイルを実作業ごとに更新。確定表は具体的な組合せ・条件・対象期間・分母・件数・出典（コミット/Actions）を追記。更新日時・最新SHA・次の1手を記録。

## 5. 引継ぎ時の指示
新しいチャットでは「AXIS6_RESEARCH_HANDOVER.md を読んで続けて」と指示。必ず上記開発ブランチを明示してファイルを読み、最新コミットを照合してから作業する。このファイル自体は研究結果の保全用であり、作成だけで予測ロジックを変更したことにはならない。

## 6. 2026-12-07 21時台追記：原ログの復元と検算
出典: [Actions 47809393794 / access-probe job](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47809393794/job/146595592044)。ログ AXIS_RANK_TRIPLE_ROW を951件抽出し、日・場・Rの一意性 951/951 を確認。AXIS_UPSET_AUDIT は8日×20件=160件すべて invalid、正式 matched=0。5項目の充足は全日0件。旧カテゴリキーは category,date,lead,outerGap,race,score,spread,status,venue のみ。150件は別の reference 照合であり、正式保存証跡を満たしたサンプルではない。
評価点順位別1着件数（原ログで再計算）: 227 / 210 / 183 / 123 / 132 / 76。実進入確認 634/951。
参考カテゴリ selectedReference=true 150件で、実着順を rankOrder に対応させた順位3連組合せの頻度を再計算。以下は過去データの記述統計で、以前確定した採用表ではない。同率は今回の暫定規則として3順位の和が小さい順、次に辞書順。

|順位組合せ|件数|
|---|---:|
|5-3-1|6|
|3-4-5|6|
|2-3-1|4|
|2-4-5|4|
|2-5-6|4|
|2-1-3|3|
|2-1-4|3|
|3-4-1|3|
|3-5-2|3|
|3-6-1|3|
|4-1-5|3|
|2-6-4|3|
|4-5-3|3|
|4-6-2|3|
|5-3-4|3|

全期間の上位6組合せの事後カバー 27/150、10組合せ 39/150。過去データを使った選択であり将来精度ではない。
時系列参考比較: 11/30〜12/4 92件で頻度順を固定、12/5〜12/7 58件に照合。6組合せ 3/58、10組合せ 4/58。既に研究に使った期間なので完全独立検証ではない。参考カテゴリの証跡欠落のため運用成績・反映根拠に使用しない。
次工程: 新規保存データの5項目・締切前時刻・元データ一致と公開版/管理者版の整合を確認する。以前決定した採用条件・組合せの原記録は未復元。予想ロジック変更なし。

## 7. 2026-12-07 21時台追記：保存経路と最小修正
- worker.js 217–240行 buildVerifiedMorningCategories は締切前の有効な原記録のみ使用し、取得時刻、締切、順位、評価点の一致を検査。457–466行、541–548行で categoryEvidenceVersion=2 を設定し persistMorningState を呼ぶ。258–276行で保存前の再計算・JSON一致を検証し KV に保存、読み戻しを確認する。
- 旧データの読み取りは2919–2936行で derivedCategories を使う場合がある。再構成された表示と実際に当日保存されたカテゴリは区別する。旧データは正式検証に含めない。
- Actions 47809393794 の AXIS_MORNING_BINDINGS は管理者 boat-score-2-preview と公開 axis6 の KV が期待する同一保存先と一致したことを確認。公開版は cron なし、管理者側の workflow 設定に cron あり。稼働中のコードが現ブランチと一致するかは未確認。過去8日分160件の categoryEvidence 欠落だけでは原因をデプロイ差分と断定できない。
- 追加修正コミット [8ed1b63c](https://github.com/saumhsau288-collab/boat-score-api/commit/8ed1b63c2f0c7e2e036f84d342d4a098b29c2c0c): worker.js 211行 morningRankingRows で新方式でない行にも rankingMethod:'legacy' を明示。分類しきい値、評価点、順位、買い目ロジック変更なし。旧保存データの変更なし。1行差分を確認。構文・実行テスト、デプロイは未実施。
- 次工程: 開発環境限定で構文検査と保存テスト、実際のスケジューラの稼働版を照合する。新規保存で5項目充足と categoryEvidenceVersion=2 を検査してから正式な結果照合へ進む。手動Actionsの実行を開始する接続機能は現時点で見つからない。

## 8. 2026-12-07 追記：保存の回帰検査
- 修正後の worker.js (blob f09ad03d554ca7676cd25b882edadd50cf8ed64d) から本物の保存・分類関数を抽出し、メモリ内KVの架空データで10項目を実行、全合格。従来方式/新方式の識別、順位、締切前証跡、無効3件の除外、原入力不変、JSON保存、監査件数、改変検出時の書込み拒否。実データやネットワークへの書込みなし。
- 同じ趣旨の自動回帰テストを既存 scripts/test-morning-ranking-persistence.mjs に追記。コミット [39c5dfee](https://github.com/saumhsau288-collab/boat-score-api/commit/39c5dfee68c264f83a53ebe3b9e3b9a2137461c3)。既存 workflow は同テストを呼ぶ。追加テストファイル全体のActions実行、worker.js 全体構文検査、実環境反映は未確認。
- 次工程: 開発ブランチ限定のActionsで全体テストを確認し、稼働版と保存証跡を照合する。採用済み予想方式の復元と独立検証は引き続き未完了。予想ロジック変更なし。本番・main・旧保存データを変更しない。

## 9. 2026-12-07 追記：独立したオフラインCI
- 開発ブランチ限定の .github/workflows/axis6-morning-persistence-check.yml を作成。コミット [b52297a7](https://github.com/saumhsau288-collab/boat-score-api/commit/b52297a73053fbc81febe6652cbead4d90faeae4)。worker.js と保存テストの構文検査および既存回帰テストをNode 22で実行する。push の対象パス限定、手動実行にも対応、contents: read、認証情報保存なし、Cloudflare接続・デプロイ・KV実データ操作なし。
- 作成コミットのpush起動照合: [{"id":47818772977,"name":"Boat Score 2 isolated validation","status":"in_progress","conclusion":null},{"id":47818773150,"name":"AXIS 6 offline morning persistence check","status":"completed","conclusion":"failure"}]。結果未取得の場合は未実行または反映待ちとして扱い、合格と断定しない。
- 過去会話の追加検索では11/30〜12/6の荒れ選定131Rの事後上位6件組合せ27/131、10件39/131との報告、および暫定分類条件（内側首位かつ2位差3点以上が本命、それ以外で外側最高点>=内側最高点が穴）を確認。ただし19〜21時の最終採用条件や確定組合せの原記録は取得できていない。暫定式を最終決定とはみなさない。
- 次: オフラインCI結果を確認後、稼働版と実保存証跡を確認。以前の確定研究結果は追加の原記録が必要。main・本番・予想ロジックは今回変更なし。

## 10. 2026-12-07 追記：CI初回結果と表示テスト修正
- オフラインCI [47818773150](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47818773150) が実際に起動。worker.js とテストの構文検査は通過。保存テストの382行で旧表示形式を期待するassertionが失敗。原因: 現行UIは的中/払戻を morningSettlementLabel、実際/予想着順を adminMorningRowsLabel で別々に描画している。管理者画面の描画呼出し両方を確認。
- [f5b7f5f1](https://github.com/saumhsau288-collab/boat-score-api/commit/f5b7f5f10a247d8b22af414ba7ba2094ab89e33f) でテストのみ修正。的中・ハズレ、実着順、予想着順、払戻、異常着順の未確認表示、実際の描画呼出しを検査する。worker.jsや予想方式に変更なし。
- 修正コミットのpush実行一覧は取得時点で空。再検査合格はまだ未確認。次は同コミットのCI結果確認。main・本番・過去KV変更なし。

## 11. 2026-12-07 追記：並行作業と再検査合格
- ユーザー希望: 時間短縮のため、独立した研究・コード検査・保存監査を並行する。同一ファイルへの競合書込みは直列化。途中結果も記録し、既済解析を繰り返さない。
- 修正コミット f5b7f5f1 の push Actions が両方成功: [独立総合検査 47818964032](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47818964032)、[オフライン保存検査 47818964044](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47818964044)。構文と回帰検査の段階を完了。実データの新形式保存・デプロイは未確認。
- 過去ログの稼働版情報: 管理者 247aeb86-d770-407a-bdd8-db17dedfb81b (12/7 11:16 JST 作成)、公開 6733fbef-feab-4b7e-8378-e387e4707dc7。両方のKV一致。これは47809393794時点の情報で、現在の稼働版は再照合が必要。
- 研究条件の過去会話検索では最終確定表を復元できず。今後は保存監査と並行して、原記録の所在を特定し、既済の検査を繰り返さない。今回予想ロジック変更、main変更、実データ書込み、デプロイなし。

## 12. 2026-12-07 追記：重要な集計訂正（第6節の順位集計を無効とする）
90a17f56 は当日を監査対象に追加するだけのコミットで、最終採用実装ではない。workflow の rankTripleAudit を直接確認した結果、AXIS_RANK_TRIPLE_ROW.rankOrder は艇番の予測順位リストではなく、実着順の各艇が評価点何位だったかを表す6要素の配列である。第6節はこの配列を艇番順と誤認し、着順を二重変換したため誤り。以後使用しない。正しくは rankOrder[0] が勝者の評価順位、先頭3要素が実着順に対応する評価順位。byBoat の降順と finishOrder から再構成して全951/951件一致、日別AXIS_RANK_TRIPLE_AUDIT の全体・参考穴集計とも8/8日一致。
正しい評価点順位別1着件数: 285 / 208 / 169 / 127 / 98 / 64。穴参考150件の首位以外1着: 131/150。参考集計には保存証跡欠落があり正式成績ではない。過去の最終採用条件は未復元。修正後の回帰検査ログでも Actual morning category provenance, evidence serialization and tamper rejection passed を確認。
今後 rankOrder の意味を明示し、二重変換を防ぐこと。既存の予想ロジックには変更なし。

## 13. 2026-12-07 追記：訂正後の参考集計と比較
出典は Actions 47809393794 の AXIS_RANK_TRIPLE_ROW（951件）。第12節で確認した rankOrder の定義を使用。旧保存穴カテゴリとのID照合150件は正式保存証跡を満たさない参考群。残り801件と比較。評価点1位敗北・1号艇敗北・4〜6号艇勝利は別指標。

|期間|群|照合数|評価点1位敗北|1号艇敗北|4〜6号艇勝利|評価点1位が3着以内|
|---|---|---:|---:|---:|---:|---:|
|all|reference|150|131|76|37|88|
|all|other|801|535|314|113|601|
|all|all|951|666|390|150|689|
|early|reference|92|77|45|27|57|
|early|other|514|326|203|68|395|
|early|all|606|403|248|95|452|
|late|reference|58|54|31|10|31|
|late|other|287|209|111|45|206|
|late|all|345|263|142|55|237|

all=11/30〜12/7、early=11/30〜12/4、late=12/5〜12/7。上記は過去記録の記述比較で、未来の成績ではない。第6節の誤った組合せ集計は使用禁止。訂正後の事後カバー6件 30/150、10件 43/150、期間分割の照合6件 7/58、10件 11/58（既使用期間であり独立検証ではない）。最終採用条件ではない。過去会話再検索でも12/7夜の確定条件の原記録は未取得。
次: 新形式の保存が実環境で稼働することを確認する。既存CIの合格を繰り返さず、確定条件の原記録の復元を継続。今回デプロイ・予想ロジック・main・過去KV変更なし。

## 14. 2026-12-07 追記：稼働版と保存の読み取り専用検査
- 過去会話の12/7夜の追加検索でも最終採用条件は確認できなかった。以前の決定を推測で置換しない。
- [fb7e91ab](https://github.com/saumhsau288-collab/boat-score-api/commit/fb7e91ab332cba8b08c030dade673b74ce986a8b) で .github/workflows/axis6-preview-storage-readiness.yml を追加。開発ブランチ限定、対象ファイルpushまたは手動起動。管理者・公開版の稼働version/KV一致、当日の3分類各5項目充足、スケジューラ状態を並列GETで取得。認証値を出力せず、デプロイ・KV書込み・本番URLアクセスなし。Cloudflareのバージョン日時だけではソース一致を証明できない。
- 作成時のpush実行一覧: [{"id":47820248272,"name":"Boat Score 2 isolated validation","status":"in_progress","conclusion":null},{"id":47820248405,"name":"AXIS 6 preview storage readiness (read only)","status":"completed","conclusion":"success"}]。実行結果が取れない場合は未確認。次の工程はこのActions結果の確認と、必要なら開発環境のみへの修正版反映。予想ロジック変更なし。

## 15. 2026-12-07 21:27 JST 読み取り専用稼働検査結果
- [Actions 47820248405](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47820248405) 成功。worker.js の最新変更 8ed1b63c は12/7 21:14:06 JST。稼働中管理者 247aeb86 は11:16:29 JST作成、公開6733fbefは11:38:40 JST作成。双方100%かつKV一致。少なくとも21:14の変更より前の稼働版であり、最新変更は未反映。
- 12/7 11:50 JST更新の朝保存: status incomplete、原記録108、categoryEvidenceVersion=2、本命20/穴20/荒れ13。全53件の capturedAt/deadlineAt/rankedScores/predictedOrder/rankingMethod は各0件。バージョン番号だけでは証跡保存を証明できない。以前の20/20/14とは異なる読み取り結果で、検査日時を区別する。スケジューラ状態 finished (08:55:55 JST起動、08:55:56終了) も保存の完全性を意味しない。
- 次: 開発環境の修正版反映を既存の安全なデプロイ経路で行い、次回の新規保存を監査。旧保存を書き換えない。最終採用条件の原記録未復元。今回は読み取り専用でデプロイ・予想ロジック・main変更なし。

## 16. 2026-12-07 追記：安全な反映経路の確定
- 既存 .github/workflows/boat-score-2-preview-deploy.yml の authenticated-deploy ジョブ（314行付近）は authenticated_deploy_enable と authenticated_deploy_prepare_only の2項目だけONで起動。他8項目はOFF。checkoutは固定開発ブランチ。720行付近で Worker 名 boat-score-2-preview、認証・ディレクトリ必須を検証し、デプロイ後に保存先・認証・アクセス範囲を再検証する。通常 deploy-preview は凍結中なので解除しない。
- 接続機能に手動workflow起動がないため、ユーザーの手動Run workflowが必要。管理者開発プレビューのみ。公開版の変更はこの工程では行わない。旧保存は書き換えない。
- 過去会話の検索で12/7 10時台に公開版を変更しないという研究条件、15時台に131Rの参考組合せ集計、20時台に855Rの集計を確認したが、19〜21時の最終採用条件原記録は未取得。推測で採用しない。
- 今回は反映経路の確認と記録のみ。デプロイ・main・本番・公開版・予想ロジック変更なし。次は手動起動後のActions結果と新規保存の照合。

## 17. 2026-12-07 追記：管理者開発プレビュー反映成功
- ユーザー起動 [Actions 47820868786](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/47820868786) の authenticated-deploy ジョブ 146634718040 は全体success。認証ライフサイクル、直前情報検査、設定確認、ロールバック先確認、デプロイ、稼働版の認証/保存バインディング、アクセス制限検証がすべて合格。ロールバックは不要でスキップ。公開版ジョブはスキップ。
- ログ抜粋（確認済み）:
  - 2026-12-07T12:31:10.8539767Z AXIS_ROLLBACK_SERVICE_HTTP attempt=1 status=200
  - 2026-12-07T12:31:11.1741427Z AXIS_ROLLBACK_TARGET verified 247aeb86-d770-407a-bdd8-db17dedfb81b
  - 2026-12-07T12:31:35.3264422Z AXIS_AUTH_DEPLOY uploaded
  - 2026-12-07T12:31:35.8821701Z AXIS_DEPLOY_BINDINGS verified 7e3b576e-a3f5-4af3-81d1-578c0e082d3d
  - 2026-12-07T12:31:36.4897659Z AXIS_AUTH_DEPLOY_PROBE {"anonymous":{"status":302,"json":false},"service":{"status":200,"json":true},"admin":{"status":403,"json":true},"users":{"status":403,"json":true}}
  - 2026-12-07T12:31:36.5307124Z AXIS_BEFORE_OBSERVATIONS_LIVE_SCOPE passed; invalid date rejected before KV access
  - 2026-12-07T12:31:36.5766029Z AXIS_G_STORAGE_LIVE_SCOPE passed; invalid date rejected before storage access
  - 2026-12-07T12:31:36.5767085Z AXIS_AUTH_DEPLOY_PROBE passed
- 新しい朝保存の5項目充足は未確認。次回の12/8朝8時の一斉保存後に読み取り専用検査で確認する。12/7以前のデータは書き換えない。公開版へのコード反映は別工程。最終研究条件の復元は未完了。本番・mainへの変更なし。
