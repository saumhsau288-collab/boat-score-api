# Combined category exclusion gates

44,973 retrospective races; verify exact category-hit parity. Use earlier category-specific omitted trio probability scores and Apr-May thresholds (min 50, target 80), no refit. Compare suppressing individual category vs entirely skipping race based on 1/2/3 flags. Separate retained race denominator, all-race rate, hits lost, unique tickets and historical 100 yen per unique ticket return. Normalized score alternative thresholds chosen on Apr-May only, evaluated on previously examined Jun-Nov holdout, not external validation. Main historical proxy and V4 q=null fallback, frozen eventual abilities in ticket masks; not production replay, no deployment.

```json
{
  "cuts": [
    0.5479619244952078,
    0.5818113091043543,
    0.5200108194688366
  ],
  "perFlag": {
    "main": {
      "calibration": {
        "n": 249,
        "miss": 202,
        "lostCategoryHit": 47,
        "precision": 81.12,
        "unionMiss": 143,
        "unionPrecision": 57.43
      },
      "test": {
        "n": 643,
        "miss": 509,
        "lostCategoryHit": 134,
        "precision": 79.16,
        "unionMiss": 358,
        "unionPrecision": 55.68
      }
    },
    "hole": {
      "calibration": {
        "n": 161,
        "miss": 130,
        "lostCategoryHit": 31,
        "precision": 80.75,
        "unionMiss": 94,
        "unionPrecision": 58.39
      },
      "test": {
        "n": 395,
        "miss": 311,
        "lostCategoryHit": 84,
        "precision": 78.73,
        "unionMiss": 234,
        "unionPrecision": 59.24
      }
    },
    "rough": {
      "calibration": {
        "n": 861,
        "miss": 689,
        "lostCategoryHit": 172,
        "precision": 80.02,
        "unionMiss": 404,
        "unionPrecision": 46.92
      },
      "test": {
        "n": 2256,
        "miss": 1736,
        "lostCategoryHit": 520,
        "precision": 76.95,
        "unionMiss": 1025,
        "unionPrecision": 45.43
      }
    }
  },
  "votes": {
    "1": {
      "calibration": {
        "n": 1113,
        "miss": 545,
        "lostHit": 568,
        "precision": 48.97,
        "kept": 6184,
        "keptHitRate": 60.17,
        "missRecall": 18.12,
        "hitRetention": 86.76
      },
      "test": {
        "n": 2928,
        "miss": 1389,
        "lostHit": 1539,
        "precision": 47.44,
        "kept": 20017,
        "keptHitRate": 59.83,
        "missRecall": 14.73,
        "hitRetention": 88.61
      }
    },
    "2": {
      "calibration": {
        "n": 130,
        "miss": 77,
        "lostHit": 53,
        "precision": 59.23,
        "kept": 7167,
        "keptHitRate": 59.1,
        "missRecall": 2.56,
        "hitRetention": 98.76
      },
      "test": {
        "n": 318,
        "miss": 197,
        "lostHit": 121,
        "precision": 61.95,
        "kept": 22627,
        "keptHitRate": 59.19,
        "missRecall": 2.09,
        "hitRetention": 99.1
      }
    },
    "3": {
      "calibration": {
        "n": 28,
        "miss": 19,
        "lostHit": 9,
        "precision": 67.86,
        "kept": 7269,
        "keptHitRate": 58.88,
        "missRecall": 0.63,
        "hitRetention": 99.79
      },
      "test": {
        "n": 48,
        "miss": 31,
        "lostHit": 17,
        "precision": 64.58,
        "kept": 22897,
        "keptHitRate": 58.95,
        "missRecall": 0.33,
        "hitRetention": 99.87
      }
    }
  },
  "strategies": {
    "baseline": {
      "calibration": {
        "n": 7297,
        "kept": 7297,
        "removed": 0,
        "removedMiss": 0,
        "removedPrecision": null,
        "hits": 4289,
        "hitRateKept": 58.78,
        "hitRateAll": 58.78,
        "hitLost": 0,
        "uniqueAvgAll": 18.54,
        "uniqueAvgKept": 18.54,
        "ticketsSaved": 0,
        "ticketsSavedPct": 0.0,
        "historicalReturn": 71.06
      },
      "test": {
        "n": 22945,
        "kept": 22945,
        "removed": 0,
        "removedMiss": 0,
        "removedPrecision": null,
        "hits": 13515,
        "hitRateKept": 58.9,
        "hitRateAll": 58.9,
        "hitLost": 0,
        "uniqueAvgAll": 18.43,
        "uniqueAvgKept": 18.43,
        "ticketsSaved": 0,
        "ticketsSavedPct": 0.0,
        "historicalReturn": 76.09
      }
    },
    "stopFlaggedCategories": {
      "calibration": {
        "n": 7297,
        "kept": 7269,
        "removed": 28,
        "removedMiss": 19,
        "removedPrecision": 67.86,
        "hits": 4230,
        "hitRateKept": 58.19,
        "hitRateAll": 57.97,
        "hitLost": 59,
        "uniqueAvgAll": 17.62,
        "uniqueAvgKept": 17.69,
        "ticketsSaved": 6739,
        "ticketsSavedPct": 4.98,
        "historicalReturn": 72.13
      },
      "test": {
        "n": 22945,
        "kept": 22897,
        "removed": 48,
        "removedMiss": 31,
        "removedPrecision": 64.58,
        "hits": 13327,
        "hitRateKept": 58.2,
        "hitRateAll": 58.08,
        "hitLost": 188,
        "uniqueAvgAll": 17.67,
        "uniqueAvgKept": 17.7,
        "ticketsSaved": 17515,
        "ticketsSavedPct": 4.14,
        "historicalReturn": 75.69
      }
    },
    "skipIfAllFlag": {
      "calibration": {
        "n": 7297,
        "kept": 7269,
        "removed": 28,
        "removedMiss": 19,
        "removedPrecision": 67.86,
        "hits": 4280,
        "hitRateKept": 58.88,
        "hitRateAll": 58.65,
        "hitLost": 9,
        "uniqueAvgAll": 18.46,
        "uniqueAvgKept": 18.54,
        "ticketsSaved": 573,
        "ticketsSavedPct": 0.42,
        "historicalReturn": 71.12
      },
      "test": {
        "n": 22945,
        "kept": 22897,
        "removed": 48,
        "removedMiss": 31,
        "removedPrecision": 64.58,
        "hits": 13498,
        "hitRateKept": 58.95,
        "hitRateAll": 58.83,
        "hitLost": 17,
        "uniqueAvgAll": 18.39,
        "uniqueAvgKept": 18.42,
        "ticketsSaved": 1023,
        "ticketsSavedPct": 0.24,
        "historicalReturn": 76.09
      }
    },
    "skipIf2Flag": {
      "calibration": {
        "n": 7297,
        "kept": 7167,
        "removed": 130,
        "removedMiss": 77,
        "removedPrecision": 59.23,
        "hits": 4236,
        "hitRateKept": 59.1,
        "hitRateAll": 58.05,
        "hitLost": 53,
        "uniqueAvgAll": 18.18,
        "uniqueAvgKept": 18.51,
        "ticketsSaved": 2678,
        "ticketsSavedPct": 1.98,
        "historicalReturn": 71.23
      },
      "test": {
        "n": 22945,
        "kept": 22627,
        "removed": 318,
        "removedMiss": 197,
        "removedPrecision": 61.95,
        "hits": 13394,
        "hitRateKept": 59.19,
        "hitRateAll": 58.37,
        "hitLost": 121,
        "uniqueAvgAll": 18.14,
        "uniqueAvgKept": 18.4,
        "ticketsSaved": 6647,
        "ticketsSavedPct": 1.57,
        "historicalReturn": 76.13
      }
    },
    "skipIf1Flag": {
      "calibration": {
        "n": 7297,
        "kept": 6184,
        "removed": 1113,
        "removedMiss": 545,
        "removedPrecision": 48.97,
        "hits": 3721,
        "hitRateKept": 60.17,
        "hitRateAll": 50.99,
        "hitLost": 568,
        "uniqueAvgAll": 15.53,
        "uniqueAvgKept": 18.33,
        "ticketsSaved": 21956,
        "ticketsSavedPct": 16.23,
        "historicalReturn": 71.88
      },
      "test": {
        "n": 22945,
        "kept": 20017,
        "removed": 2928,
        "removedMiss": 1389,
        "removedPrecision": 47.44,
        "hits": 11976,
        "hitRateKept": 59.83,
        "hitRateAll": 52.19,
        "hitLost": 1539,
        "uniqueAvgAll": 15.91,
        "uniqueAvgKept": 18.24,
        "ticketsSaved": 57848,
        "ticketsSavedPct": 13.68,
        "historicalReturn": 75.84
      }
    }
  },
  "combinedScore": {
    "minNormalized": {
      "threshold": 0.8906414339509879,
      "qualified80": false,
      "calibration": {
        "n": 88,
        "miss": 57,
        "lostHit": 31,
        "precision": 64.77,
        "kept": 7209,
        "keptHitRate": 59.07,
        "missRecall": 1.89,
        "hitRetention": 99.28
      },
      "test": {
        "n": 209,
        "miss": 130,
        "lostHit": 79,
        "precision": 62.2,
        "kept": 22736,
        "keptHitRate": 59.1,
        "missRecall": 1.38,
        "hitRetention": 99.42
      },
      "auc": 0.5935
    },
    "meanNormalized": {
      "threshold": 1.0589355861252776,
      "qualified80": false,
      "calibration": {
        "n": 59,
        "miss": 37,
        "lostHit": 22,
        "precision": 62.71,
        "kept": 7238,
        "keptHitRate": 58.95,
        "missRecall": 1.23,
        "hitRetention": 99.49
      },
      "test": {
        "n": 100,
        "miss": 67,
        "lostHit": 33,
        "precision": 67.0,
        "kept": 22845,
        "keptHitRate": 59.02,
        "missRecall": 0.71,
        "hitRetention": 99.76
      },
      "auc": 0.5856
    },
    "medianNormalized": {
      "threshold": 1.0615743801557695,
      "qualified80": false,
      "calibration": {
        "n": 73,
        "miss": 44,
        "lostHit": 29,
        "precision": 60.27,
        "kept": 7224,
        "keptHitRate": 58.97,
        "missRecall": 1.46,
        "hitRetention": 99.32
      },
      "test": {
        "n": 133,
        "miss": 81,
        "lostHit": 52,
        "precision": 60.9,
        "kept": 22812,
        "keptHitRate": 59.02,
        "missRecall": 0.86,
        "hitRetention": 99.62
      },
      "auc": 0.5843
    }
  }
}
```
