# Common misses across three retrospective prediction variants

Same 44,973 matched races and chronology as prior combined V4 fallback replay. Common miss = all three research variants miss (each variant union of its categories). No outcome/payout as predictor. Descriptive winner breakdown uses actual result and is not a live rule. Pre-race rule search uses training-only shortlist, calibration min 50 and 80% target, best calibration precision otherwise; holdout Jun-Nov evaluated without fitting. Reuses previously examined holdout, not fresh external validation. V4 q=null fallback and original main proxy, not production reproduction. Frozen player abilities postdate some races, so historical as-of leakage remains. No deployment. Outer win forecast trained on raw race-card fields and fixed later-created abilities; score computed from class probabilities or weighted by training winner-dependent common-miss fraction. All data and thresholds below are retrospective.

```
{
  "split": [
    {
      "n": 44973,
      "common3": 15836,
      "common2": 17966,
      "changedMiss": 18509,
      "hitPattern": {
        "000": 15836,
        "001": 1904,
        "010": 325,
        "011": 2372,
        "100": 2130,
        "101": 620,
        "110": 218,
        "111": 21568
      }
    },
    {
      "n": 14731,
      "common3": 5187,
      "common2": 5904,
      "changedMiss": 6071,
      "hitPattern": {
        "000": 5187,
        "001": 610,
        "010": 94,
        "011": 815,
        "100": 717,
        "101": 194,
        "110": 73,
        "111": 7041
      }
    },
    {
      "n": 7297,
      "common3": 2568,
      "common2": 2920,
      "changedMiss": 3008,
      "hitPattern": {
        "000": 2568,
        "001": 296,
        "010": 59,
        "011": 374,
        "100": 352,
        "101": 103,
        "110": 29,
        "111": 3516
      }
    },
    {
      "n": 22945,
      "common3": 8081,
      "common2": 9142,
      "changedMiss": 9430,
      "hitPattern": {
        "000": 8081,
        "001": 998,
        "010": 172,
        "011": 1183,
        "100": 1061,
        "101": 323,
        "110": 116,
        "111": 11011
      }
    }
  ],
  "winner": [
    {
      "winner": 1,
      "n": 25124,
      "commonMiss": 1661,
      "commonPrecision": 6.61,
      "changedMiss": 2954,
      "changedPrecision": 11.76,
      "changedHit": 22170
    },
    {
      "winner": 2,
      "n": 6047,
      "commonMiss": 3485,
      "commonPrecision": 57.63,
      "changedMiss": 4226,
      "changedPrecision": 69.89,
      "changedHit": 1821
    },
    {
      "winner": 3,
      "n": 5649,
      "commonMiss": 3637,
      "commonPrecision": 64.38,
      "changedMiss": 4149,
      "changedPrecision": 73.45,
      "changedHit": 1500
    },
    {
      "winner": 4,
      "n": 4286,
      "commonMiss": 3434,
      "commonPrecision": 80.12,
      "changedMiss": 3499,
      "changedPrecision": 81.64,
      "changedHit": 787
    },
    {
      "winner": 5,
      "n": 2634,
      "commonMiss": 2408,
      "commonPrecision": 91.42,
      "changedMiss": 2470,
      "changedPrecision": 93.77,
      "changedHit": 164
    },
    {
      "winner": 6,
      "n": 1233,
      "commonMiss": 1211,
      "commonPrecision": 98.22,
      "changedMiss": 1211,
      "changedPrecision": 98.22,
      "changedHit": 22
    }
  ],
  "profiles": {
    "headUnion": [
      {
        "meanCommon": 3.289,
        "meanOther": 3.267
      },
      {
        "meanCommon": 3.269,
        "meanOther": 3.272
      }
    ],
    "headIntersection": [
      {
        "meanCommon": 1.274,
        "meanOther": 1.232
      },
      {
        "meanCommon": 1.299,
        "meanOther": 1.244
      }
    ],
    "headTop2Omit": [
      {
        "meanCommon": 0.473,
        "meanOther": 0.404
      },
      {
        "meanCommon": 0.442,
        "meanOther": 0.347
      }
    ],
    "fastHeadOmit": [
      {
        "meanCommon": 0.489,
        "meanOther": 0.438
      },
      {
        "meanCommon": 0.494,
        "meanOther": 0.431
      }
    ],
    "headOneOnly": [
      {
        "meanCommon": 0.0,
        "meanOther": 0.0
      },
      {
        "meanCommon": 0.0,
        "meanOther": 0.0
      }
    ],
    "headOuter": [
      {
        "meanCommon": 0.768,
        "meanOther": 0.736
      },
      {
        "meanCommon": 0.772,
        "meanOther": 0.766
      }
    ],
    "twoFastStrongOmitted": [
      {
        "meanCommon": 0.159,
        "meanOther": 0.1
      },
      {
        "meanCommon": 0.161,
        "meanOther": 0.091
      }
    ],
    "oneRank": [
      {
        "meanCommon": 3.179,
        "meanOther": 2.715
      },
      {
        "meanCommon": 3.171,
        "meanOther": 2.615
      }
    ],
    "outerStrength": [
      {
        "meanCommon": 0.211,
        "meanOther": -1.175
      },
      {
        "meanCommon": 0.309,
        "meanOther": -1.164
      }
    ],
    "outerST": [
      {
        "meanCommon": 0.001,
        "meanOther": -0.003
      },
      {
        "meanCommon": 0.001,
        "meanOther": -0.003
      }
    ],
    "abilityRange": [
      {
        "meanCommon": 12.477,
        "meanOther": 12.947
      },
      {
        "meanCommon": 12.167,
        "meanOther": 12.742
      }
    ],
    "nationalWinOuterGap": [
      {
        "meanCommon": 0.043,
        "meanOther": -0.218
      },
      {
        "meanCommon": 0.052,
        "meanOther": -0.207
      }
    ],
    "STOuterGap": [
      {
        "meanCommon": 0.001,
        "meanOther": 0.005
      },
      {
        "meanCommon": 0.002,
        "meanOther": 0.005
      }
    ]
  },
  "rule": {
    "description": "nationalThree_1 <= 28.95 AND nationalTwoOuterGap > 8.57",
    "qualified80": false,
    "training": {
      "n": 242,
      "commonMiss": 130,
      "commonPrecision": 53.72,
      "changedMiss": 147,
      "changedPrecision": 60.74,
      "changedHit": 95
    },
    "calibration": {
      "n": 96,
      "commonMiss": 62,
      "commonPrecision": 64.58,
      "changedMiss": 68,
      "changedPrecision": 70.83,
      "changedHit": 28
    },
    "test": {
      "n": 385,
      "commonMiss": 199,
      "commonPrecision": 51.69,
      "changedMiss": 217,
      "changedPrecision": 56.36,
      "changedHit": 168
    },
    "screened": 285
  },
  "model": {
    "threshold": 0.5733107302279901,
    "qualified80": false,
    "calibration": {
      "n": 102,
      "commonMiss": 63,
      "commonPrecision": 61.76,
      "changedMiss": 69,
      "changedPrecision": 67.65,
      "changedHit": 33
    },
    "test": {
      "n": 318,
      "commonMiss": 162,
      "commonPrecision": 50.94,
      "changedMiss": 183,
      "changedPrecision": 57.55,
      "changedHit": 135
    },
    "auc": 0.6128
  }
}{
  "trainConditionalCommonMiss": [
    0.06668268653129882,
    0.5800933125972006,
    0.6572064552031163,
    0.8037974683544303,
    0.9287383177570093,
    0.9752475247524752
  ],
  "outerWinnerAll": {
    "n": 8153,
    "commonMiss": 7053,
    "commonPrecision": 86.51,
    "shareOfCommonMiss": 44.54
  },
  "outerProbability": {
    "qualified80": false,
    "cut": 0.49556450474483443,
    "calibration": {
      "n": 83,
      "commonMiss": 46,
      "commonPrecision": 55.42,
      "changedMiss": 51,
      "changedPrecision": 61.45,
      "outerWinner": 42,
      "outerWinRate": 50.6
    },
    "test": {
      "n": 338,
      "commonMiss": 168,
      "commonPrecision": 49.7,
      "changedMiss": 183,
      "changedPrecision": 54.14,
      "outerWinner": 145,
      "outerWinRate": 42.9
    },
    "outerAUC": 0.6691,
    "commonAUC": 0.5927
  },
  "weightedWinnerRisk": {
    "qualified80": false,
    "cut": 0.6123719832915904,
    "calibration": {
      "n": 56,
      "commonMiss": 34,
      "commonPrecision": 60.71,
      "changedMiss": 34,
      "changedPrecision": 60.71,
      "outerWinner": 26,
      "outerWinRate": 46.43
    },
    "test": {
      "n": 174,
      "commonMiss": 77,
      "commonPrecision": 44.25,
      "changedMiss": 88,
      "changedPrecision": 50.57,
      "outerWinner": 57,
      "outerWinRate": 32.76
    },
    "outerAUC": 0.6259,
    "commonAUC": 0.6084
  },
  "bins": [
    {
      "lo": 0,
      "hi": 0.1,
      "n": 4903,
      "commonMiss": 1253,
      "commonPrecision": 25.56,
      "changedMiss": 1527,
      "changedPrecision": 31.14,
      "outerWinner": 393,
      "outerWinRate": 8.02
    },
    {
      "lo": 0.1,
      "hi": 0.2,
      "n": 10583,
      "commonMiss": 3560,
      "commonPrecision": 33.64,
      "changedMiss": 4211,
      "changedPrecision": 39.79,
      "outerWinner": 1573,
      "outerWinRate": 14.86
    },
    {
      "lo": 0.2,
      "hi": 0.3,
      "n": 4347,
      "commonMiss": 1846,
      "commonPrecision": 42.47,
      "changedMiss": 2095,
      "changedPrecision": 48.19,
      "outerWinner": 1079,
      "outerWinRate": 24.82
    },
    {
      "lo": 0.3,
      "hi": 0.4,
      "n": 1986,
      "commonMiss": 876,
      "commonPrecision": 44.11,
      "changedMiss": 1002,
      "changedPrecision": 50.45,
      "outerWinner": 636,
      "outerWinRate": 32.02
    },
    {
      "lo": 0.4,
      "hi": 1.01,
      "n": 1126,
      "commonMiss": 546,
      "commonPrecision": 48.49,
      "changedMiss": 595,
      "changedPrecision": 52.84,
      "outerWinner": 464,
      "outerWinRate": 41.21
    }
  ]
}
```
