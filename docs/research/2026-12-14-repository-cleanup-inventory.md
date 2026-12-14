# AXIS 6 repository cleanup and inventory — 2026-12-14
Scope: fix-boat-score-2-syntax-20261115 at 9c2d3737aada92baf192045931c506fe921ba2f4. 375 tracked blobs, tree not truncated. Branch protection reports no required status checks.
## Inventory before cleanup
| Area | Files | Bytes |
|---|---:|---:|
| .github/workflows | 130 | 2198020 |
| root | 13 | 1725504 |
| docs | 62 | 1347998 |
| research-historical | 1 | 2724 |
| research | 12 | 2945978 |
| scripts | 155 | 795692 |
| tests | 2 | 60711 |
## Changes
- Move old-branch validation and overlapping preview syntax workflows out of active Actions to docs/archive/workflows/*.yml.txt; retain the exact contents for restoration. The old branch itself is unchanged.
- Main isolated validation already checks worker syntax and runs on all pushes to the active branch. Add six-boat display, beforeinfo weather, official parser regression and live diagnostic syntax checks from the retired workflows. Live connectivity diagnostic remains separately runnable via boat-score-2-live-diagnostics.yml (not merged into offline CI). No workflow_call on either retired file; their old named Actions entries will no longer be active on this branch. Historical runs remain.
- No worker.js, axis6-public.js, deployed environment, credentials, archive branch, KV, D1 or saved predictions changed.
## Keep / investigate / archive
- KEEP: current deployment, access tests, morning persistence, settlement, venue comparison, daily history archive, recovery and backup; all frozen predictions, official evidence, dated daily versions and racer IDs. Overlapping 7/14-day aggregates are not additive; preserve as evidence.
- INVESTIGATE: 130 workflows before cleanup; dated Dec11/13 one-off research may be retired only after results, dependencies, unresolved issues and reproducibility are confirmed. Legacy main.yml manually targets boat-score-api-v2, not the isolated Preview; do not execute or modify it in this cleanup.
- UI: text scan finds repeated enumerateScenarioOrders and rankScenarioCombinations in separate inline page implementations, and repeated route checks across auth roles. They are not proven dead code. Preserve role guards and both screens; test parity before sharing helpers. worker.js tracked size 1078999 bytes. No app performance claim from repo cleanup.
- Root handover 609418 bytes: retain the full history; prefer latest dated handover and this index for daily work. Do not delete old audit evidence just because newer data overlaps.
- Daily archive backup run 49194722298 succeeded; independent permanent storage and daily automatic collection remain unfinished. Live KV content was not inspected: previous venue API 403 and dev credential invalid. Do not guess which live keys can be deleted.
## Restore
Restore exact archived YAML text to original .github/workflows/<filename>. Revert the validation consolidation only if needed; preserve all research history. No force-push.
