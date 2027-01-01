# Independent category-specific exclusion rules

Matched 44,973 races, 10 tickets each. C category masks historical main proxy, V4 q=null hole soft and rough hybrid5. Training-only shortlist thresholds/pairs, Apr-May choose highest count among precision >=80% with min 50, Jun-Nov reused holdout. Raw card/logistic trio scores fitted on Dec-Mar; scores not calibrated probabilities. Rule search on same training data, validation temporal but reused across research. Rough 949/1186=80.02%, captures only 6.07% of its misses. Union intersection 40/60=66.67%. No deployed prediction validation or app changes; frozen eventual abilities in category candidate masks remain historical availability limitation.

```json
{
  "main": {
    "rule": "oneNotInTrioScore > 0.42988031",
    "qualified80": true,
    "training": {
      "n": 737,
      "miss": 584,
      "hitLost": 153,
      "precision": 79.24,
      "baseHitRate": 44.59,
      "retainedHitRate": 45.85,
      "hitRetention": 97.67,
      "missRecall": 7.16,
      "kept": 13994,
      "historicalReturn": 78.45
    },
    "calibration": {
      "n": 395,
      "miss": 320,
      "hitLost": 75,
      "precision": 81.01,
      "baseHitRate": 44.98,
      "retainedHitRate": 46.46,
      "hitRetention": 97.71,
      "missRecall": 7.97,
      "kept": 6902,
      "historicalReturn": 76.62
    },
    "test": {
      "n": 1289,
      "miss": 1009,
      "hitLost": 280,
      "precision": 78.28,
      "baseHitRate": 44.27,
      "retainedHitRate": 45.61,
      "hitRetention": 97.24,
      "missRecall": 7.89,
      "kept": 21656,
      "historicalReturn": 76.72
    },
    "previousTrioOmit": {
      "n": 643,
      "miss": 509,
      "hitLost": 134,
      "precision": 79.16,
      "retainedHitRate": 44.94,
      "hitRetention": 98.68,
      "missRecall": 3.98
    },
    "previousDirect": {
      "n": 1055,
      "miss": 814,
      "hitLost": 241,
      "precision": 77.16,
      "retainedHitRate": 45.3,
      "hitRetention": 97.63,
      "missRecall": 6.37
    }
  },
  "hole": {
    "rule": "trioOmitScore > 0.51978336 AND nationalWin_oneVsBest <= -2.42",
    "qualified80": true,
    "training": {
      "n": 226,
      "miss": 182,
      "hitLost": 44,
      "precision": 80.53,
      "baseHitRate": 43.81,
      "retainedHitRate": 44.18,
      "hitRetention": 99.32,
      "missRecall": 2.2,
      "kept": 14505,
      "historicalReturn": 76.67
    },
    "calibration": {
      "n": 144,
      "miss": 116,
      "hitLost": 28,
      "precision": 80.56,
      "baseHitRate": 44.74,
      "retainedHitRate": 45.25,
      "hitRetention": 99.14,
      "missRecall": 2.88,
      "kept": 7153,
      "historicalReturn": 74.91
    },
    "test": {
      "n": 386,
      "miss": 300,
      "hitLost": 86,
      "precision": 77.72,
      "baseHitRate": 45.13,
      "retainedHitRate": 45.52,
      "hitRetention": 99.17,
      "missRecall": 2.38,
      "kept": 22559,
      "historicalReturn": 78.0
    },
    "previousTrioOmit": {
      "n": 395,
      "miss": 311,
      "hitLost": 84,
      "precision": 78.73,
      "retainedHitRate": 45.54,
      "hitRetention": 99.19,
      "missRecall": 2.47
    },
    "previousDirect": {
      "n": 904,
      "miss": 674,
      "hitLost": 230,
      "precision": 74.56,
      "retainedHitRate": 45.93,
      "hitRetention": 97.78,
      "missRecall": 5.35
    }
  },
  "rough": {
    "rule": "trioOmitScore > 0.56853637",
    "qualified80": true,
    "training": {
      "n": 737,
      "miss": 601,
      "hitLost": 136,
      "precision": 81.55,
      "baseHitRate": 31.49,
      "retainedHitRate": 32.18,
      "hitRetention": 97.07,
      "missRecall": 5.96,
      "kept": 13994,
      "historicalReturn": 73.87
    },
    "calibration": {
      "n": 476,
      "miss": 386,
      "hitLost": 90,
      "precision": 81.09,
      "baseHitRate": 31.9,
      "retainedHitRate": 32.81,
      "hitRetention": 96.13,
      "missRecall": 7.77,
      "kept": 6821,
      "historicalReturn": 70.51
    },
    "test": {
      "n": 1186,
      "miss": 949,
      "hitLost": 237,
      "precision": 80.02,
      "baseHitRate": 31.89,
      "retainedHitRate": 32.54,
      "hitRetention": 96.76,
      "missRecall": 6.07,
      "kept": 21759,
      "historicalReturn": 76.0
    },
    "previousTrioOmit": {
      "n": 2256,
      "miss": 1736,
      "hitLost": 520,
      "precision": 76.95,
      "retainedHitRate": 32.86,
      "hitRetention": 92.89,
      "missRecall": 11.11
    },
    "previousDirect": {
      "n": 2544,
      "miss": 1996,
      "hitLost": 548,
      "precision": 78.46,
      "retainedHitRate": 33.18,
      "hitRetention": 92.51,
      "missRecall": 12.77
    }
  },
  "union": {
    "calibration": {
      "n": 33,
      "miss": 22,
      "precision": 66.67,
      "hitLost": 11
    },
    "test": {
      "n": 60,
      "miss": 40,
      "precision": 66.67,
      "hitLost": 20
    }
  }
}
```
