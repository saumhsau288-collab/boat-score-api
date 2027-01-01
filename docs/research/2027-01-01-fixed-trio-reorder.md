# Fixed unordered trio, identical count per trio

44,973 races using previous exact ticket masks; assert all original hits match. Reorder exactly existing number of tickets per unordered trio using frequency and conditional 6-order classifier; train Dec-Mar on historical actual entrant triples and order, score each existing candidate trio before outcome. Select bonus on Apr-May only, assess Jun-Nov reused holdout. Same unique counts per race and trio, not same per individual display category. Exclusion risk is average missing order mass across existing trios (not calibrated overall miss probability). Min 50 calibration samples. No advice, no deployment; retrospective later-created abilities and historical main proxy, V4 q=null fallback; not an as-of or production replay.

```json
{
  "changed": {
    "annual_unrecoverable": 5099,
    "annual_recoverable_misses": 13410,
    "test_unrecoverable": 2586,
    "test_recoverable_misses": 6844,
    "chosen": {
      "model": "conditional",
      "bonus": 0.02,
      "calibration": {
        "n": 7297,
        "before": 4289,
        "after": 4378,
        "beforeRate": 58.78,
        "afterRate": 60.0,
        "gain": 281,
        "loss": 192,
        "net": 89,
        "unchangedUnhit": 2727,
        "uniqueAvg": 18.54
      },
      "test": {
        "n": 22945,
        "before": 13515,
        "after": 13641,
        "beforeRate": 58.9,
        "afterRate": 59.45,
        "gain": 813,
        "loss": 687,
        "net": 126,
        "unchangedUnhit": 8617,
        "uniqueAvg": 18.43
      },
      "annual": {
        "n": 44973,
        "before": 26464,
        "after": 27222,
        "beforeRate": 58.84,
        "afterRate": 60.53,
        "gain": 1893,
        "loss": 1135,
        "net": 758,
        "unchangedUnhit": 16616,
        "uniqueAvg": 18.48
      }
    },
    "forced_conditional": {
      "calibration": {
        "n": 7297,
        "before": 4289,
        "after": 4376,
        "beforeRate": 58.78,
        "afterRate": 59.97,
        "gain": 330,
        "loss": 243,
        "net": 87,
        "unchangedUnhit": 2678,
        "uniqueAvg": 18.54
      },
      "test": {
        "n": 22945,
        "before": 13515,
        "after": 13608,
        "beforeRate": 58.9,
        "afterRate": 59.31,
        "gain": 973,
        "loss": 880,
        "net": 93,
        "unchangedUnhit": 8457,
        "uniqueAvg": 18.43
      }
    },
    "forced_frequency": {
      "calibration": {
        "n": 7297,
        "before": 4289,
        "after": 4279,
        "beforeRate": 58.78,
        "afterRate": 58.64,
        "gain": 222,
        "loss": 232,
        "net": -10,
        "unchangedUnhit": 2786,
        "uniqueAvg": 18.54
      },
      "test": {
        "n": 22945,
        "before": 13515,
        "after": 13424,
        "beforeRate": 58.9,
        "afterRate": 58.51,
        "gain": 709,
        "loss": 800,
        "net": -91,
        "unchangedUnhit": 8721,
        "uniqueAvg": 18.43
      }
    },
    "risk": {
      "cut": 0.6294987031300862,
      "qualified80": false,
      "calibration": {
        "n": 59,
        "miss": 35,
        "precision": 59.32,
        "unrecoverable": 13,
        "keptHitRate": 60.15
      },
      "test": {
        "n": 176,
        "miss": 111,
        "precision": 63.07,
        "unrecoverable": 17,
        "keptHitRate": 59.62
      },
      "auc": 0.6078
    }
  },
  "all3": {
    "annual_unrecoverable": 3340,
    "annual_recoverable_misses": 12496,
    "test_unrecoverable": 1701,
    "test_recoverable_misses": 6380,
    "chosen": {
      "model": "conditional",
      "bonus": 0,
      "calibration": {
        "n": 7297,
        "before": 4729,
        "after": 4831,
        "beforeRate": 64.81,
        "afterRate": 66.21,
        "gain": 363,
        "loss": 261,
        "net": 102,
        "unchangedUnhit": 2205,
        "uniqueAvg": 23.9
      },
      "test": {
        "n": 22945,
        "before": 14864,
        "after": 15059,
        "beforeRate": 64.78,
        "afterRate": 65.63,
        "gain": 1084,
        "loss": 889,
        "net": 195,
        "unchangedUnhit": 6997,
        "uniqueAvg": 23.73
      },
      "annual": {
        "n": 44973,
        "before": 29137,
        "after": 30177,
        "beforeRate": 64.79,
        "afterRate": 67.1,
        "gain": 2501,
        "loss": 1461,
        "net": 1040,
        "unchangedUnhit": 13335,
        "uniqueAvg": 23.82
      }
    },
    "forced_conditional": {
      "calibration": {
        "n": 7297,
        "before": 4729,
        "after": 4831,
        "beforeRate": 64.81,
        "afterRate": 66.21,
        "gain": 363,
        "loss": 261,
        "net": 102,
        "unchangedUnhit": 2205,
        "uniqueAvg": 23.9
      },
      "test": {
        "n": 22945,
        "before": 14864,
        "after": 15059,
        "beforeRate": 64.78,
        "afterRate": 65.63,
        "gain": 1084,
        "loss": 889,
        "net": 195,
        "unchangedUnhit": 6997,
        "uniqueAvg": 23.73
      }
    },
    "forced_frequency": {
      "calibration": {
        "n": 7297,
        "before": 4729,
        "after": 4735,
        "beforeRate": 64.81,
        "afterRate": 64.89,
        "gain": 355,
        "loss": 349,
        "net": 6,
        "unchangedUnhit": 2213,
        "uniqueAvg": 23.9
      },
      "test": {
        "n": 22945,
        "before": 14864,
        "after": 14792,
        "beforeRate": 64.78,
        "afterRate": 64.47,
        "gain": 1022,
        "loss": 1094,
        "net": -72,
        "unchangedUnhit": 7059,
        "uniqueAvg": 23.73
      }
    },
    "risk": {
      "cut": 0.5450794055645283,
      "qualified80": false,
      "calibration": {
        "n": 409,
        "miss": 209,
        "precision": 51.1,
        "unrecoverable": 44,
        "keptHitRate": 67.23
      },
      "test": {
        "n": 1236,
        "miss": 665,
        "precision": 53.8,
        "unrecoverable": 126,
        "keptHitRate": 66.74
      },
      "auc": 0.6048
    }
  }
}
```
