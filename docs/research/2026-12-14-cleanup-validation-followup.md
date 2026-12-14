# 整理後の検証不具合と共通化候補 2026-12-14
- 4bcb78a7 の統合検証 run 49195013113/job151338781694: Worker構文、6艇表示、直前気象試験成功。旧 tests/parsers.test.mjs が worker.js を非モジュール vm.runInContext に渡し、先頭 import で SyntaxError。旧試験のアサーションは未実行、後続の現行試験もスキップされた。
- 旧試験を消さず、手動実行専用の legacy-parser-diagnostic に分離する。失敗を成功扱いしない。旧branch用の元YAMLはアーカイブ済み。現在の独立検証に元からあるパーサー診断・予想保存・履歴・権限試験は維持し、追加の6艇表示/直前気象/診断構文検査も維持。旧試験のESM対応は未完了。
- worker.js blob 362fdf031c14ff3530a0fb3a0f5b54516cb0a208: enumerateScenarioOrders と rankScenarioCombinations の二実装は本文が同一（管理/共通画面の別インラインスクリプト）。共通化候補。ただし生成HTML、esbuild keep-names、既存テストのソース抽出依存があるため、今回の修正では worker を変更しない。役割別ルート判定の重複は削除しない。
- 日別保存、既存予想、公開・管理画面、認証、KV、本番の変更なし。
