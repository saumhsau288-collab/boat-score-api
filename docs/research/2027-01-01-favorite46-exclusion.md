# Favorite four/six exclusion replay

Exact current favorite46Forecast source blob 46b65a3a5932fa9c16e27fd7ac61975d5b802e0b, thresholds .608 (fit4), .43 (mass6), daily top20 each. Historical joined 44,973 matched races; only 25,051 pass current raw field validation. Not full historical morning collection or actual saved selection. Dec-Mar train; Apr-May threshold calibration >=50 flags, at most 50% of selected rows flagged to avoid vacuous exclusion; Jun-Nov reused holdout. Six has just 26 calibration selected, insufficient for rule. Four has no 80% threshold, trio omission has weak calibration 57.14%. Both remain unmodified and no deployment. Historical return is simulated 100 yen per exact ticket.

```json
{
  "valid": 25051,
  "total": 44973,
  "groups": {
    "4": {
      "threshold": 0.608,
      "eligible": 910,
      "selected": 910,
      "split": {
        "training": 272,
        "calibration": 121,
        "test": 517
      },
      "baselineTest": {
        "selected": 517,
        "beforeHit": 200,
        "beforeRate": 38.68,
        "flag": 0,
        "flagMiss": 0,
        "flagHit": 0,
        "precision": null,
        "kept": 517,
        "afterHit": 200,
        "afterRate": 38.68,
        "beforeReturn": 82.2,
        "afterReturn": 82.2,
        "missRecall": 0.0
      },
      "trioOmit": {
        "cutoff": 0.37955303971216603,
        "qualified80": false,
        "calibration": {
          "selected": 121,
          "beforeHit": 47,
          "beforeRate": 38.84,
          "flag": 56,
          "flagMiss": 32,
          "flagHit": 24,
          "precision": 57.14,
          "kept": 65,
          "afterHit": 23,
          "afterRate": 35.38,
          "beforeReturn": 100.66,
          "afterReturn": 70.38,
          "missRecall": 43.24
        },
        "test": {
          "selected": 517,
          "beforeHit": 200,
          "beforeRate": 38.68,
          "flag": 216,
          "flagMiss": 152,
          "flagHit": 64,
          "precision": 70.37,
          "kept": 301,
          "afterHit": 136,
          "afterRate": 45.18,
          "beforeReturn": 82.2,
          "afterReturn": 93.87,
          "missRecall": 47.95
        },
        "auc": 0.6133
      },
      "oneAbsent": {
        "cutoff": 0.11237247788827398,
        "qualified80": false,
        "calibration": {
          "selected": 121,
          "beforeHit": 47,
          "beforeRate": 38.84,
          "flag": 54,
          "flagMiss": 34,
          "flagHit": 20,
          "precision": 62.96,
          "kept": 67,
          "afterHit": 27,
          "afterRate": 40.3,
          "beforeReturn": 100.66,
          "afterReturn": 85.52,
          "missRecall": 45.95
        },
        "test": {
          "selected": 517,
          "beforeHit": 200,
          "beforeRate": 38.68,
          "flag": 200,
          "flagMiss": 140,
          "flagHit": 60,
          "precision": 70.0,
          "kept": 317,
          "afterHit": 140,
          "afterRate": 44.16,
          "beforeReturn": 82.2,
          "afterReturn": 86.26,
          "missRecall": 44.16
        },
        "auc": 0.6141
      },
      "direct": {
        "cutoff": 0.6180717481279686,
        "qualified80": false,
        "calibration": {
          "selected": 121,
          "beforeHit": 47,
          "beforeRate": 38.84,
          "flag": 51,
          "flagMiss": 29,
          "flagHit": 22,
          "precision": 56.86,
          "kept": 70,
          "afterHit": 25,
          "afterRate": 35.71,
          "beforeReturn": 100.66,
          "afterReturn": 73.57,
          "missRecall": 39.19
        },
        "test": {
          "selected": 517,
          "beforeHit": 200,
          "beforeRate": 38.68,
          "flag": 215,
          "flagMiss": 133,
          "flagHit": 82,
          "precision": 61.86,
          "kept": 302,
          "afterHit": 118,
          "afterRate": 39.07,
          "beforeReturn": 82.2,
          "afterReturn": 84.1,
          "missRecall": 41.96
        },
        "auc": 0.5255
      }
    },
    "6": {
      "threshold": 0.43,
      "eligible": 277,
      "selected": 277,
      "split": {
        "training": 87,
        "calibration": 26,
        "test": 164
      },
      "baselineTest": {
        "selected": 164,
        "beforeHit": 85,
        "beforeRate": 51.83,
        "flag": 0,
        "flagMiss": 0,
        "flagHit": 0,
        "precision": null,
        "kept": 164,
        "afterHit": 85,
        "afterRate": 51.83,
        "beforeReturn": 74.58,
        "afterReturn": 74.58,
        "missRecall": 0.0
      },
      "trioOmit": {
        "status": "insufficient_calibration_support",
        "calibrationSelected": 26,
        "auc": 0.5772
      },
      "oneAbsent": {
        "status": "insufficient_calibration_support",
        "calibrationSelected": 26,
        "auc": 0.5854
      },
      "direct": {
        "status": "insufficient_calibration_support",
        "calibrationSelected": 26,
        "auc": 0.5
      }
    }
  }
}
```
