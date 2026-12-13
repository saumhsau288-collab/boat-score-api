# AXIS official motor coverage: missingness audit (2026-12-13 JST)

Source: successful read-only Actions run 49111287406, job 151071409432, commit 5c8a831d522645d64033499a8f4ec6aaeb48d2eb. The subsequent aggregate study run 49111635848 was in progress when audited.

- Strict settled morning cohort: 1,095 (Dec 3–12).
- Official B/K downloads decoded: 20/20.
- Strict matches: 963 (87.95%); all six positive motor 2-place rates: 872 (79.63% of strict cohort).
- Matched boats with positive motor 2-place rates: 5,325; zero/unavailable: 453. Do not impute zeros.
- Unmatched: 132. All six positive motor values missing in 91 additional matched races.
- By venue ID: 07=4, 18=6, 20=6, 21=54, 22=62. IDs 21/22 account for 116/132 (87.88%).
- Early (Dec 3–8): 712 strict, 584 complete motor races. Late (Dec 9–12): 383 strict, 288 complete motor races. Unequal coverage must be reported; do not extrapolate to all races or venues.

| Date | Strict | Matched | Six positive |
|---|---:|---:|---:|
| 03 |111|98|89|
| 04 |124|99|88|
| 05 |128|102|93|
| 06 |121|110|110|
| 07 |100|90|90|
| 08 |128|114|114|
| 09 |97|89|89|
| 10 |115|103|77|
| 11 |122|109|85|
| 12 |49|49|37|

Diagnosis: all daily B/K downloads succeeded. Program parser reported 74–147 bad rows per day across all official races (not just the strict cohort); result detail count/layout failures also present. Concentration in venues 21/22 suggests a format-specific parser issue; exact cause remains unproven. Do not loosen identity, refund, order, or payout validation. Next targeted diagnostic should emit per-venue counts and sanitized token-shape categories for unmatched strict keys, distinguishing missing B rows, missing K payout, malformed detail, identity disagreement, and verified result mismatch. No names, credentials, or raw rows in logs. Grade and motor 3-place rate remain unverified. Historical program data is not original timestamped morning evidence. Existing G2/G2-kai, application, and production remain unchanged.
