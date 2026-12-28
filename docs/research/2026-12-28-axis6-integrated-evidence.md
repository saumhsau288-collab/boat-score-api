# AXIS6 研究統合の監査と採否（2026-12-28 JST）

## 証拠
- [Read-only evidence audit](https://github.com/saumhsau288-collab/boat-score-api/actions/runs/52285648472)、実行成功。
- 対象コード: `9e053afef362fd22efab8a2f621a9ba15c190986`、`.github/workflows/axis6-integrated-evidence-audit.yml`。
- 12/16–28の締切前公式確認済み保存データ。3連単10点、1点100円相当、事故・未確定除外。G2の保存10点と各独立方式を同じ母集団で比較。
- 本命厳選ペア選定を除いた研究母集団は1,789R。選手6名の過去履歴各10走以上を確保した部分集合は483R。全国勝率ランキングで条件判定。先行日までに取得済みの履歴のみ。12/26–28も研究済みであり、新規前向き検証ではない。
- 本命の仕様変更、配備、KV書き込みは行わない。

## 重複排除済み非本命研究
条件 A: 全国勝率1位が3号艇。B: 全国勝率4位−5位が1.0以上。C: 全国勝率1位が3/4号艇かつ4位−5位が0.5以上。
Union=A OR B OR C。Narrow=A OR B。1レースは各集合で一回のみ計上。

| 期間 | 集合 | 方式 | 的中数/件数 | 的中率 | 回収率 | 最大的中払戻1件除外（投資額維持） |
|---|---|---|---:|---:|---:|---:|
| all | nonmain_profile | g2 | 232/483 | 48.0% | 67.8% | 65.1% |
| all | nonmain_profile | role | 237/483 | 49.1% | 82.9% | 78.3% |
| all | nonmain_profile | exact_third | 225/483 | 46.6% | 87.4% | 82.8% |
| all | nonmain_profile | attack_role | 251/483 | 52.0% | 91.5% | 88.4% |
| all | nonmain_profile | attack_fusion | 243/483 | 50.3% | 82.6% | 79.9% |
| all | union | g2 | 70/143 | 49.0% | 62.9% | 58.0% |
| all | union | role | 70/143 | 49.0% | 91.0% | 75.4% |
| all | union | exact_third | 64/143 | 44.8% | 84.0% | 68.3% |
| all | union | attack_role | 79/143 | 55.2% | 111.8% | 101.3% |
| all | union | attack_fusion | 76/143 | 53.1% | 97.0% | 87.7% |
| all | union_narrow | g2 | 62/126 | 49.2% | 63.7% | 58.2% |
| all | union_narrow | attack_role | 70/126 | 55.6% | 117.0% | 105.2% |
| late | union | g2 | 26/65 | 40.0% | 52.5% | 47.7% |
| late | union | attack_role | 32/65 | 49.2% | 130.1% | 109.8% |
| late | union_narrow | g2 | 24/61 | 39.3% | 52.4% | 47.3% |
| late | union_narrow | attack_role | 30/61 | 49.2% | 135.1% | 113.4% |

## 実際に保存されていた区分別の着順比較
同一レース同一点数。Wideが検証可能な集合は12/20–28の別部分集合。

| 期間 | 集合 | 方式 | 的中数/件数 | 的中率 | 回収率 | 最大的中払戻1件除外（投資額維持） |
|---|---|---|---:|---:|---:|---:|
| all | legacy_hole | saved | 56/145 | 38.6% | 76.1% | 70.5% |
| all | legacy_hole | role | 63/145 | 43.4% | 83.3% | 76.0% |
| all | legacy_hole | exact_third | 56/145 | 38.6% | 88.9% | 81.2% |
| all | legacy_hole | role_exact | 61/145 | 42.1% | 88.6% | 80.9% |
| all | legacy_hole | adaptive | 56/145 | 38.6% | 76.1% | 70.5% |
| all | legacy_rough | saved | 42/113 | 37.2% | 61.6% | 57.7% |
| all | legacy_rough | role | 44/113 | 38.9% | 81.5% | 66.0% |
| all | legacy_rough | exact_third | 39/113 | 34.5% | 83.6% | 73.7% |
| all | legacy_rough | role_exact | 45/113 | 39.8% | 84.5% | 74.6% |
| all | legacy_rough | adaptive | 42/113 | 37.2% | 61.6% | 57.7% |
| all | legacy_hole_wide | saved | 26/63 | 41.3% | 71.4% | 58.9% |
| all | legacy_hole_wide | wide | 29/63 | 46.0% | 55.8% | 47.4% |
| all | legacy_hole_wide | consensus | 27/63 | 42.9% | 62.2% | 49.6% |
| all | legacy_hole_wide | role | 32/63 | 50.8% | 81.5% | 64.5% |
| all | legacy_hole_wide | role_exact | 31/63 | 49.2% | 78.2% | 61.2% |
| all | legacy_rough_wide | saved | 11/32 | 34.4% | 74.3% | 60.6% |
| all | legacy_rough_wide | wide | 12/32 | 37.5% | 100.3% | 74.6% |
| all | legacy_rough_wide | consensus | 12/32 | 37.5% | 76.9% | 63.2% |
| all | legacy_rough_wide | role | 12/32 | 37.5% | 131.3% | 76.3% |
| all | legacy_rough_wide | role_exact | 13/32 | 40.6% | 105.1% | 79.5% |
| late | legacy_hole_wide | saved | 4/12 | 33.3% | 127.3% | 61.4% |
| late | legacy_hole_wide | wide | 3/12 | 25.0% | 61.4% | 17.7% |
| late | legacy_hole_wide | consensus | 4/12 | 33.3% | 127.3% | 61.4% |
| late | legacy_hole_wide | role | 3/12 | 25.0% | 61.4% | 17.7% |
| late | legacy_rough | saved | 2/12 | 16.7% | 53.4% | 16.8% |
| late | legacy_rough | role | 4/12 | 33.3% | 83.3% | 46.7% |
| late | legacy_rough | exact_third | 6/12 | 50.0% | 225.9% | 151.7% |
| late | legacy_rough | role_exact | 5/12 | 41.7% | 151.7% | 83.3% |
| all | mixed_hole | saved | 1/5 | 20.0% | 158.0% | 0.0% |
| all | mixed_hole | role | 0/5 | 0.0% | 0.0% | 0.0% |
| all | mixed_hole | exact_third | 1/5 | 20.0% | 158.0% | 0.0% |
| all | ichigeki_gate | strict_attack | 0/4 | 0.0% | 0.0% | 0.0% |
| all | ichigeki_gate | role | 2/4 | 50.0% | 146.8% | 71.5% |
| all | ichigeki_gate | attack_role | 2/4 | 50.0% | 146.8% | 71.5% |

## 採否・次の確認
- 本命: 現行の厳選選定・着順を固定。今回、本命85%の維持を再検証したわけではない。
- 穴: 凍結済みの採用方式維持。独立着順 `role` と `role_exact` を研究比較。役割方式は63R中32的中だが直近12Rで既存4的中、role3的中。即時置換はしない。
- 荒れ: 既存のwideを維持。役割通りの予測と実際の3着率（3連対率−2連対率）の併用を比較。全期間と直近の成績が異なり、採用確定しない。
- 新規候補: `attack_role`。143Rの結果は候補選定の探索的証拠。既存穴/荒れに当該条件で重なるのは3R/5Rのみで、区分別改善の根拠に不足。広い潜在候補と実際の区分を混同しない。
- 一撃: 現行厳格ゲートは4Rで0的中。既存区分を変更しない。サンプル不足。12/29以降の凍結データを確認。
- 12/28のmixed保存読取では本命8R、穴6R、荒れ0R（穴確定5R）。荒れ0Rの原因は今回未特定。取得タイミング/条件/保存診断が必要。
- レース数: Unionの当日選定数は12/25 21R、12/27 31R、12/28 29R。これは無上限研究集合。実運用の区分別最大20Rに移すには締切前の固定順位規則が必要。結果上位では切らない。
- 旧方式と新方式の候補は同じ10点・同じレース・事前固定データで継続比較し、複数日・十分な件数と最大払戻への依存を確認してから採用する。的中・回収を保証しない。
