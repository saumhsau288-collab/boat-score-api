# Inner/outer comparison exclusion

44,973 retrospective races, same C and U masks. Four positive sign conditions: national win average, national top-three average, motor top-two average, faster mean ST, all outer vs inner. Different rule screens for exact C miss and common U miss. Thresholds screened Dec-Mar, selected Apr-May min 50 then evaluated Jun-Nov (reused holdout). Rule screening includes scores fitted on same training rows; calibration and test not used in those fit steps. Direct models use only gap fields, with and without frozen later-created abilities. Prior risk >=0.4 result 9/18 calibration vs 26/33 holdout, unstable. No production replay or deployment, frozen prediction masks have as-of limitations.

```json
{
  "baseline": {
    "n": 22945,
    "miss": 9430,
    "missPrecision": 41.1,
    "commonMiss": 8081,
    "commonPrecision": 35.22,
    "trioMiss": 2586,
    "trioPrecision": 11.27,
    "outer2": 5490,
    "outer2Rate": 23.93,
    "keptHitRate": null
  },
  "signCount": {
    "0": {
      "calibration": {
        "n": 1499,
        "miss": 523,
        "missPrecision": 34.89,
        "commonMiss": 439,
        "commonPrecision": 29.29,
        "trioMiss": 122,
        "trioPrecision": 8.14,
        "outer2": 208,
        "outer2Rate": 13.88,
        "keptHitRate": null
      },
      "test": {
        "n": 4760,
        "miss": 1644,
        "missPrecision": 34.54,
        "commonMiss": 1377,
        "commonPrecision": 28.93,
        "trioMiss": 433,
        "trioPrecision": 9.1,
        "outer2": 660,
        "outer2Rate": 13.87,
        "keptHitRate": 57.18
      }
    },
    "1": {
      "calibration": {
        "n": 2224,
        "miss": 818,
        "missPrecision": 36.78,
        "commonMiss": 676,
        "commonPrecision": 30.4,
        "trioMiss": 205,
        "trioPrecision": 9.22,
        "outer2": 374,
        "outer2Rate": 16.82,
        "keptHitRate": null
      },
      "test": {
        "n": 7175,
        "miss": 2742,
        "missPrecision": 38.22,
        "commonMiss": 2306,
        "commonPrecision": 32.14,
        "trioMiss": 725,
        "trioPrecision": 10.1,
        "outer2": 1283,
        "outer2Rate": 17.88,
        "keptHitRate": 57.59
      }
    },
    "2": {
      "calibration": {
        "n": 1419,
        "miss": 606,
        "missPrecision": 42.71,
        "commonMiss": 513,
        "commonPrecision": 36.15,
        "trioMiss": 190,
        "trioPrecision": 13.39,
        "outer2": 344,
        "outer2Rate": 24.24,
        "keptHitRate": null
      },
      "test": {
        "n": 4282,
        "miss": 1777,
        "missPrecision": 41.5,
        "commonMiss": 1535,
        "commonPrecision": 35.85,
        "trioMiss": 496,
        "trioPrecision": 11.58,
        "outer2": 1082,
        "outer2Rate": 25.27,
        "keptHitRate": 58.99
      }
    },
    "3": {
      "calibration": {
        "n": 1475,
        "miss": 697,
        "missPrecision": 47.25,
        "commonMiss": 610,
        "commonPrecision": 41.36,
        "trioMiss": 192,
        "trioPrecision": 13.02,
        "outer2": 489,
        "outer2Rate": 33.15,
        "keptHitRate": null
      },
      "test": {
        "n": 4447,
        "miss": 2120,
        "missPrecision": 47.67,
        "commonMiss": 1846,
        "commonPrecision": 41.51,
        "trioMiss": 587,
        "trioPrecision": 13.2,
        "outer2": 1551,
        "outer2Rate": 34.88,
        "keptHitRate": 60.48
      }
    },
    "4": {
      "calibration": {
        "n": 680,
        "miss": 364,
        "missPrecision": 53.53,
        "commonMiss": 330,
        "commonPrecision": 48.53,
        "trioMiss": 113,
        "trioPrecision": 16.62,
        "outer2": 263,
        "outer2Rate": 38.68,
        "keptHitRate": null
      },
      "test": {
        "n": 2281,
        "miss": 1147,
        "missPrecision": 50.28,
        "commonMiss": 1017,
        "commonPrecision": 44.59,
        "trioMiss": 345,
        "trioPrecision": 15.12,
        "outer2": 914,
        "outer2Rate": 40.07,
        "keptHitRate": 59.92
      }
    }
  },
  "rarePrior": {
    "calibration": {
      "n": 18,
      "miss": 9,
      "missPrecision": 50.0,
      "commonMiss": 9,
      "commonPrecision": 50.0,
      "trioMiss": 6,
      "trioPrecision": 33.33,
      "outer2": 9,
      "outer2Rate": 50.0,
      "keptHitRate": null
    },
    "test": {
      "n": 33,
      "miss": 26,
      "missPrecision": 78.79,
      "commonMiss": 26,
      "commonPrecision": 78.79,
      "trioMiss": 13,
      "trioPrecision": 39.39,
      "outer2": 18,
      "outer2Rate": 54.55,
      "keptHitRate": 58.96
    }
  },
  "rules": {
    "exactMiss": {
      "rule": "oneAbsentMass > 0.4298803 AND nationalTwo_pairWins > 7",
      "qualified80": false,
      "training": {
        "n": 134,
        "miss": 89,
        "missPrecision": 66.42,
        "commonMiss": 81,
        "commonPrecision": 60.45,
        "trioMiss": 34,
        "trioPrecision": 25.37,
        "outer2": 74,
        "outer2Rate": 55.22,
        "keptHitRate": null
      },
      "calibration": {
        "n": 52,
        "miss": 39,
        "missPrecision": 75.0,
        "commonMiss": 37,
        "commonPrecision": 71.15,
        "trioMiss": 12,
        "trioPrecision": 23.08,
        "outer2": 29,
        "outer2Rate": 55.77,
        "keptHitRate": null
      },
      "test": {
        "n": 197,
        "miss": 124,
        "missPrecision": 62.94,
        "commonMiss": 118,
        "commonPrecision": 59.9,
        "trioMiss": 40,
        "trioPrecision": 20.3,
        "outer2": 99,
        "outer2Rate": 50.25,
        "keptHitRate": 59.09
      }
    },
    "commonMiss": {
      "rule": "nationalTwo_pairWins > 8 AND oneAbsentMass > 0.3599572",
      "qualified80": false,
      "training": {
        "n": 116,
        "miss": 79,
        "missPrecision": 68.1,
        "commonMiss": 74,
        "commonPrecision": 63.79,
        "trioMiss": 21,
        "trioPrecision": 18.1,
        "outer2": 65,
        "outer2Rate": 56.03,
        "keptHitRate": null
      },
      "calibration": {
        "n": 52,
        "miss": 37,
        "missPrecision": 71.15,
        "commonMiss": 37,
        "commonPrecision": 71.15,
        "trioMiss": 14,
        "trioPrecision": 26.92,
        "outer2": 28,
        "outer2Rate": 53.85,
        "keptHitRate": null
      },
      "test": {
        "n": 164,
        "miss": 98,
        "missPrecision": 59.76,
        "commonMiss": 96,
        "commonPrecision": 58.54,
        "trioMiss": 35,
        "trioPrecision": 21.34,
        "outer2": 87,
        "outer2Rate": 53.05,
        "keptHitRate": 59.04
      }
    }
  },
  "models": {
    "raw_gap_exactMiss": {
      "qualified80": false,
      "threshold": 0.6000094384228849,
      "calibration": {
        "n": 161,
        "miss": 101,
        "missPrecision": 62.73,
        "commonMiss": 95,
        "commonPrecision": 59.01,
        "trioMiss": 41,
        "trioPrecision": 25.47,
        "outer2": 69,
        "outer2Rate": 42.86,
        "keptHitRate": null
      },
      "test": {
        "n": 399,
        "miss": 228,
        "missPrecision": 57.14,
        "commonMiss": 195,
        "commonPrecision": 48.87,
        "trioMiss": 77,
        "trioPrecision": 19.3,
        "outer2": 154,
        "outer2Rate": 38.6,
        "keptHitRate": 59.19
      },
      "auc": 0.6048
    },
    "raw_gap_commonMiss": {
      "qualified80": false,
      "threshold": 0.501406085284884,
      "calibration": {
        "n": 205,
        "miss": 118,
        "missPrecision": 57.56,
        "commonMiss": 111,
        "commonPrecision": 54.15,
        "trioMiss": 40,
        "trioPrecision": 19.51,
        "outer2": 85,
        "outer2Rate": 41.46,
        "keptHitRate": null
      },
      "test": {
        "n": 711,
        "miss": 405,
        "missPrecision": 56.96,
        "commonMiss": 358,
        "commonPrecision": 50.35,
        "trioMiss": 118,
        "trioPrecision": 16.6,
        "outer2": 273,
        "outer2Rate": 38.4,
        "keptHitRate": 59.41
      },
      "auc": 0.606
    },
    "ability_gap_exactMiss": {
      "qualified80": false,
      "threshold": 0.6185597202888448,
      "calibration": {
        "n": 59,
        "miss": 36,
        "missPrecision": 61.02,
        "commonMiss": 32,
        "commonPrecision": 54.24,
        "trioMiss": 9,
        "trioPrecision": 15.25,
        "outer2": 19,
        "outer2Rate": 32.2,
        "keptHitRate": null
      },
      "test": {
        "n": 163,
        "miss": 89,
        "missPrecision": 54.6,
        "commonMiss": 79,
        "commonPrecision": 48.47,
        "trioMiss": 31,
        "trioPrecision": 19.02,
        "outer2": 56,
        "outer2Rate": 34.36,
        "keptHitRate": 59.0
      },
      "auc": 0.6068
    },
    "ability_gap_commonMiss": {
      "qualified80": false,
      "threshold": 0.5569681088950559,
      "calibration": {
        "n": 117,
        "miss": 71,
        "missPrecision": 60.68,
        "commonMiss": 68,
        "commonPrecision": 58.12,
        "trioMiss": 24,
        "trioPrecision": 20.51,
        "outer2": 50,
        "outer2Rate": 42.74,
        "keptHitRate": null
      },
      "test": {
        "n": 372,
        "miss": 212,
        "missPrecision": 56.99,
        "commonMiss": 182,
        "commonPrecision": 48.92,
        "trioMiss": 69,
        "trioPrecision": 18.55,
        "outer2": 141,
        "outer2Rate": 37.9,
        "keptHitRate": 59.16
      },
      "auc": 0.6079
    }
  }
}
```
