# Role coverage and common misses

Retrospective 44,973 races, three research variants as previous reports. Union of all exact tickets across all variants; exact hit parity confirmed on every race against stored results. Role omissions may overlap; unordered trio present but wrong order is retrospective description, not available before race. Model predicts finishing-role probabilities from race card fields and frozen eventual official abilities, products renormalized over 120 distinct triples; independence approximation, not calibrated true probabilities. Dec-Mar train, Apr-May cutoff calibration min 50, Jun-Nov evaluation previously inspected. No live production reproduction (main proxy and V4 q=null), historical as-of leakage from fixed abilities remains. No deployment.

```json
{
  "counts": {
    "all3": {
      "misses": 15836,
      "missing_by_role": [
        4316,
        1983,
        2224
      ],
      "pattern": {
        "000": 8311,
        "001": 1625,
        "010": 1528,
        "011": 56,
        "100": 3390,
        "101": 527,
        "110": 383,
        "111": 16
      },
      "same3_wrong_order": 12496,
      "all_roles_present_no_exact": 8311,
      "all_roles_present_other_trio": 1993
    },
    "changed": {
      "misses": 18509,
      "missing_by_role": [
        4866,
        4712,
        3342
      ],
      "pattern": {
        "000": 7617,
        "001": 2288,
        "010": 3561,
        "011": 177,
        "100": 3072,
        "101": 820,
        "110": 917,
        "111": 57
      },
      "same3_wrong_order": 13410,
      "all_roles_present_no_exact": 7617,
      "all_roles_present_other_trio": 2614
    }
  },
  "model": {
    "role1_missing_probability": {
      "qualified80": false,
      "cut": 0.2897535776425673,
      "calibration": {
        "n": 146,
        "commonMiss": 76,
        "commonPrecision": 52.05,
        "changedMiss": 80,
        "changedPrecision": 54.79,
        "changedHit": 66
      },
      "test": {
        "n": 448,
        "commonMiss": 232,
        "commonPrecision": 51.79,
        "changedMiss": 265,
        "changedPrecision": 59.15,
        "changedHit": 183
      },
      "auc": 0.5628
    },
    "role2_missing_probability": {
      "qualified80": false,
      "cut": 0.24284187898567347,
      "calibration": {
        "n": 88,
        "commonMiss": 40,
        "commonPrecision": 45.45,
        "changedMiss": 41,
        "changedPrecision": 46.59,
        "changedHit": 47
      },
      "test": {
        "n": 269,
        "commonMiss": 131,
        "commonPrecision": 48.7,
        "changedMiss": 144,
        "changedPrecision": 53.53,
        "changedHit": 125
      },
      "auc": 0.5127
    },
    "role3_missing_probability": {
      "qualified80": false,
      "cut": 0.19805527727187713,
      "calibration": {
        "n": 59,
        "commonMiss": 30,
        "commonPrecision": 50.85,
        "changedMiss": 34,
        "changedPrecision": 57.63,
        "changedHit": 25
      },
      "test": {
        "n": 202,
        "commonMiss": 91,
        "commonPrecision": 45.05,
        "changedMiss": 102,
        "changedPrecision": 50.5,
        "changedHit": 100
      },
      "auc": 0.5403
    },
    "max_role_missing": {
      "qualified80": false,
      "cut": 0.2885619296885868,
      "calibration": {
        "n": 176,
        "commonMiss": 86,
        "commonPrecision": 48.86,
        "changedMiss": 91,
        "changedPrecision": 51.7,
        "changedHit": 85
      },
      "test": {
        "n": 535,
        "commonMiss": 275,
        "commonPrecision": 51.4,
        "changedMiss": 311,
        "changedPrecision": 58.13,
        "changedHit": 224
      },
      "auc": 0.5726
    },
    "joint_any_role_missing": {
      "qualified80": false,
      "cut": 0.4275270258379487,
      "calibration": {
        "n": 59,
        "commonMiss": 31,
        "commonPrecision": 52.54,
        "changedMiss": 32,
        "changedPrecision": 54.24,
        "changedHit": 27
      },
      "test": {
        "n": 173,
        "commonMiss": 92,
        "commonPrecision": 53.18,
        "changedMiss": 105,
        "changedPrecision": 60.69,
        "changedHit": 68
      },
      "auc": 0.5868
    },
    "joint_ticket_missing": {
      "qualified80": false,
      "cut": 0.637482168801884,
      "calibration": {
        "n": 59,
        "commonMiss": 34,
        "commonPrecision": 57.63,
        "changedMiss": 34,
        "changedPrecision": 57.63,
        "changedHit": 25
      },
      "test": {
        "n": 176,
        "commonMiss": 103,
        "commonPrecision": 58.52,
        "changedMiss": 112,
        "changedPrecision": 63.64,
        "changedHit": 64
      },
      "auc": 0.6238
    }
  },
  "bins": {
    "joint_ticket_missing": [
      {
        "lo": 0,
        "hi": 0.3,
        "n": 8427,
        "commonMiss": 2115,
        "commonPrecision": 25.1,
        "changedMiss": 2599,
        "changedPrecision": 30.84,
        "changedHit": 5828
      },
      {
        "lo": 0.3,
        "hi": 0.4,
        "n": 6084,
        "commonMiss": 2084,
        "commonPrecision": 34.25,
        "changedMiss": 2431,
        "changedPrecision": 39.96,
        "changedHit": 3653
      },
      {
        "lo": 0.4,
        "hi": 0.5,
        "n": 5151,
        "commonMiss": 2181,
        "commonPrecision": 42.34,
        "changedMiss": 2512,
        "changedPrecision": 48.77,
        "changedHit": 2639
      },
      {
        "lo": 0.5,
        "hi": 0.6,
        "n": 2769,
        "commonMiss": 1399,
        "commonPrecision": 50.52,
        "changedMiss": 1556,
        "changedPrecision": 56.19,
        "changedHit": 1213
      },
      {
        "lo": 0.6,
        "hi": 0.7,
        "n": 496,
        "commonMiss": 289,
        "commonPrecision": 58.27,
        "changedMiss": 318,
        "changedPrecision": 64.11,
        "changedHit": 178
      },
      {
        "lo": 0.7,
        "hi": 1.01,
        "n": 18,
        "commonMiss": 13,
        "commonPrecision": 72.22,
        "changedMiss": 14,
        "changedPrecision": 77.78,
        "changedHit": 4
      }
    ]
  }
}
```
