# G2 high payout retrospective miss decomposition 2026-12-13
Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49118311192. Same 282 verified morning rows, retrospective only. Boat numbers not actual entry courses. Counts below classify outcomes, not causal evidence or future predictions.

```json
{
  "bands": [
    {
      "k": "<3000",
      "n": 174,
      "main": 123,
      "upset": 26,
      "neither": 25,
      "oneFirst": 135,
      "oneSecond": 27,
      "oneThird": 3,
      "oneOutside": 9,
      "outerFirst": 10,
      "rank1First": 68,
      "rank4plusFirst": 31
    },
    {
      "k": "3000-9999",
      "n": 72,
      "main": 15,
      "upset": 6,
      "neither": 51,
      "oneFirst": 29,
      "oneSecond": 25,
      "oneThird": 5,
      "oneOutside": 13,
      "outerFirst": 14,
      "rank1First": 20,
      "rank4plusFirst": 26
    },
    {
      "k": "10000+",
      "n": 36,
      "main": 0,
      "upset": 7,
      "neither": 29,
      "oneFirst": 5,
      "oneSecond": 5,
      "oneThird": 10,
      "oneOutside": 16,
      "outerFirst": 17,
      "rank1First": 5,
      "rank4plusFirst": 17
    }
  ],
  "high": {
    "n": 108,
    "main": 15,
    "upset": 13,
    "neither": 80,
    "oneFirst": 34,
    "oneSecond": 30,
    "oneThird": 15,
    "oneOutside": 29,
    "outerFirst": 31,
    "rank1First": 25,
    "rank4plusFirst": 43
  },
  "bothMiss": {
    "n": 80,
    "main": 0,
    "upset": 0,
    "neither": 80,
    "oneFirst": 19,
    "oneSecond": 29,
    "oneThird": 15,
    "oneOutside": 17,
    "outerFirst": 24,
    "rank1First": 19,
    "rank4plusFirst": 36
  },
  "mainOnly": {
    "n": 15,
    "main": 15,
    "upset": 0,
    "neither": 0,
    "oneFirst": 15,
    "oneSecond": 0,
    "oneThird": 0,
    "oneOutside": 0,
    "outerFirst": 0,
    "rank1First": 1,
    "rank4plusFirst": 6
  },
  "upsetOnly": {
    "n": 13,
    "main": 0,
    "upset": 13,
    "neither": 0,
    "oneFirst": 0,
    "oneSecond": 1,
    "oneThird": 0,
    "oneOutside": 12,
    "outerFirst": 7,
    "rank1First": 5,
    "rank4plusFirst": 1
  }
}
```

Audit source does not retain actual 20 permutations, so exact reason for omissions cannot be inferred. Existing worker axisG2BeforeTenDisplay exposes g2BeforeTenRows and g2BeforeTenCoverage for date>=20261212, subset with frozen, validated before snapshot and tenTrial. Coverage must be checked; absence in that view does not prove no frozen snapshot. Need paired morning/before comparison with verified result and predeadline timestamps; no changes to worker or live model.
