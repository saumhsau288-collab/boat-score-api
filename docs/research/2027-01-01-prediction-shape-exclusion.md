# Prediction-shape and score discordance exclusion audit — 2027-01-01 JST

Discovery Dec6–15 817R prior-only order training; validation Dec16–26 1084R; later 70 exact-ST plus 254 relative-ST invariant records. All retrospective, historical availability of ability values not proven, not deployed V4. No labels enter shape predictors; model and thresholds fitted only on discovery. 26 pre-specified simple rules, 3 classifiers (depth2 and depth3 trees, logistic); require discovery support>=20 and miss precision>=65% for simple rules, model threshold discovery precision>=70%, maximize support. No simple rule qualifies, depth2 no qualifying threshold. Depth3: 44/56, 45/61, 2/3, 3/6 misses; later combined 5/9. Outside A∩B: validation 18/29 misses, later 5/8. Logistic: 107/152, 122/200, 5/8, 28/43. Score vs ability 10 additional fixed rules using actual scores: 817+1084+70=1971 exact scores, no relative cohort. Top1 different 161/355,206/462,16/33. No stable improvement. Keep diagnostics only.

## Shape and classifier results
```json
{
  "baseline": {
    "discovery_06_15": {
      "n": 0,
      "miss": 0,
      "hit": 0,
      "precision": null,
      "remainingHitRate": 53.12,
      "extraOutsideAB": 0,
      "extraOutsideABMiss": 0
    },
    "validation_16_26": {
      "n": 0,
      "miss": 0,
      "hit": 0,
      "precision": null,
      "remainingHitRate": 56.64,
      "extraOutsideAB": 0,
      "extraOutsideABMiss": 0
    },
    "later_exact": {
      "n": 0,
      "miss": 0,
      "hit": 0,
      "precision": null,
      "remainingHitRate": 57.14,
      "extraOutsideAB": 0,
      "extraOutsideABMiss": 0
    },
    "later_relative": {
      "n": 0,
      "miss": 0,
      "hit": 0,
      "precision": null,
      "remainingHitRate": 50.79,
      "extraOutsideAB": 0,
      "extraOutsideABMiss": 0
    }
  },
  "chosen": [],
  "rules": {
    "head_union_1": {
      "discovery_06_15": {
        "n": 136,
        "miss": 58,
        "hit": 78,
        "precision": 42.65,
        "remainingHitRate": 52.28,
        "extraOutsideAB": 136,
        "extraOutsideABMiss": 58
      },
      "validation_16_26": {
        "n": 230,
        "miss": 86,
        "hit": 144,
        "precision": 37.39,
        "remainingHitRate": 55.04,
        "extraOutsideAB": 229,
        "extraOutsideABMiss": 85
      },
      "later_exact": {
        "n": 13,
        "miss": 3,
        "hit": 10,
        "precision": 23.08,
        "remainingHitRate": 52.63,
        "extraOutsideAB": 13,
        "extraOutsideABMiss": 3
      },
      "later_relative": {
        "n": 45,
        "miss": 16,
        "hit": 29,
        "precision": 35.56,
        "remainingHitRate": 47.85,
        "extraOutsideAB": 45,
        "extraOutsideABMiss": 16
      }
    },
    "head_union_2": {
      "discovery_06_15": {
        "n": 510,
        "miss": 225,
        "hit": 285,
        "precision": 44.12,
        "remainingHitRate": 48.53,
        "extraOutsideAB": 481,
        "extraOutsideABMiss": 203
      },
      "validation_16_26": {
        "n": 794,
        "miss": 332,
        "hit": 462,
        "precision": 41.81,
        "remainingHitRate": 52.41,
        "extraOutsideAB": 750,
        "extraOutsideABMiss": 298
      },
      "later_exact": {
        "n": 57,
        "miss": 22,
        "hit": 35,
        "precision": 38.6,
        "remainingHitRate": 38.46,
        "extraOutsideAB": 55,
        "extraOutsideABMiss": 22
      },
      "later_relative": {
        "n": 181,
        "miss": 83,
        "hit": 98,
        "precision": 45.86,
        "remainingHitRate": 42.47,
        "extraOutsideAB": 171,
        "extraOutsideABMiss": 76
      }
    },
    "head_disagree_no_common": {
      "discovery_06_15": {
        "n": 11,
        "miss": 3,
        "hit": 8,
        "precision": 27.27,
        "remainingHitRate": 52.85,
        "extraOutsideAB": 11,
        "extraOutsideABMiss": 3
      },
      "validation_16_26": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 56.64,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    },
    "head_top2_both_omitted": {
      "discovery_06_15": {
        "n": 78,
        "miss": 45,
        "hit": 33,
        "precision": 57.69,
        "remainingHitRate": 54.26,
        "extraOutsideAB": 63,
        "extraOutsideABMiss": 35
      },
      "validation_16_26": {
        "n": 81,
        "miss": 53,
        "hit": 28,
        "precision": 65.43,
        "remainingHitRate": 58.42,
        "extraOutsideAB": 62,
        "extraOutsideABMiss": 38
      },
      "later_exact": {
        "n": 7,
        "miss": 2,
        "hit": 5,
        "precision": 28.57,
        "remainingHitRate": 55.56,
        "extraOutsideAB": 5,
        "extraOutsideABMiss": 2
      },
      "later_relative": {
        "n": 21,
        "miss": 14,
        "hit": 7,
        "precision": 66.67,
        "remainingHitRate": 52.36,
        "extraOutsideAB": 17,
        "extraOutsideABMiss": 11
      }
    },
    "head_top2_one_omitted": {
      "discovery_06_15": {
        "n": 597,
        "miss": 285,
        "hit": 312,
        "precision": 47.74,
        "remainingHitRate": 55.45,
        "extraOutsideAB": 560,
        "extraOutsideABMiss": 258
      },
      "validation_16_26": {
        "n": 840,
        "miss": 381,
        "hit": 459,
        "precision": 45.36,
        "remainingHitRate": 63.52,
        "extraOutsideAB": 774,
        "extraOutsideABMiss": 328
      },
      "later_exact": {
        "n": 58,
        "miss": 26,
        "hit": 32,
        "precision": 44.83,
        "remainingHitRate": 66.67,
        "extraOutsideAB": 56,
        "extraOutsideABMiss": 26
      },
      "later_relative": {
        "n": 189,
        "miss": 96,
        "hit": 93,
        "precision": 50.79,
        "remainingHitRate": 55.38,
        "extraOutsideAB": 179,
        "extraOutsideABMiss": 89
      }
    },
    "head_gap_5": {
      "discovery_06_15": {
        "n": 88,
        "miss": 56,
        "hit": 32,
        "precision": 63.64,
        "remainingHitRate": 55.14,
        "extraOutsideAB": 73,
        "extraOutsideABMiss": 44
      },
      "validation_16_26": {
        "n": 133,
        "miss": 79,
        "hit": 54,
        "precision": 59.4,
        "remainingHitRate": 58.89,
        "extraOutsideAB": 112,
        "extraOutsideABMiss": 61
      },
      "later_exact": {
        "n": 8,
        "miss": 3,
        "hit": 5,
        "precision": 37.5,
        "remainingHitRate": 56.45,
        "extraOutsideAB": 7,
        "extraOutsideABMiss": 3
      },
      "later_relative": {
        "n": 32,
        "miss": 20,
        "hit": 12,
        "precision": 62.5,
        "remainingHitRate": 52.7,
        "extraOutsideAB": 26,
        "extraOutsideABMiss": 15
      }
    },
    "head_gap_10": {
      "discovery_06_15": {
        "n": 17,
        "miss": 10,
        "hit": 7,
        "precision": 58.82,
        "remainingHitRate": 53.37,
        "extraOutsideAB": 13,
        "extraOutsideABMiss": 6
      },
      "validation_16_26": {
        "n": 43,
        "miss": 26,
        "hit": 17,
        "precision": 60.47,
        "remainingHitRate": 57.35,
        "extraOutsideAB": 34,
        "extraOutsideABMiss": 19
      },
      "later_exact": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33,
        "remainingHitRate": 56.72,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 1
      },
      "later_relative": {
        "n": 6,
        "miss": 5,
        "hit": 1,
        "precision": 83.33,
        "remainingHitRate": 51.61,
        "extraOutsideAB": 4,
        "extraOutsideABMiss": 3
      }
    },
    "fast2_head_omitted": {
      "discovery_06_15": {
        "n": 173,
        "miss": 85,
        "hit": 88,
        "precision": 49.13,
        "remainingHitRate": 53.73,
        "extraOutsideAB": 153,
        "extraOutsideABMiss": 71
      },
      "validation_16_26": {
        "n": 220,
        "miss": 115,
        "hit": 105,
        "precision": 52.27,
        "remainingHitRate": 58.91,
        "extraOutsideAB": 197,
        "extraOutsideABMiss": 94
      },
      "later_exact": {
        "n": 11,
        "miss": 4,
        "hit": 7,
        "precision": 36.36,
        "remainingHitRate": 55.93,
        "extraOutsideAB": 10,
        "extraOutsideABMiss": 4
      },
      "later_relative": {
        "n": 46,
        "miss": 22,
        "hit": 24,
        "precision": 47.83,
        "remainingHitRate": 50.48,
        "extraOutsideAB": 40,
        "extraOutsideABMiss": 18
      }
    },
    "second_top3_2_omitted": {
      "discovery_06_15": {
        "n": 10,
        "miss": 6,
        "hit": 4,
        "precision": 60,
        "remainingHitRate": 53.28,
        "extraOutsideAB": 10,
        "extraOutsideABMiss": 6
      },
      "validation_16_26": {
        "n": 11,
        "miss": 3,
        "hit": 8,
        "precision": 27.27,
        "remainingHitRate": 56.48,
        "extraOutsideAB": 9,
        "extraOutsideABMiss": 2
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 2,
        "miss": 2,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 51.19,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 2
      }
    },
    "third_top3_2_omitted": {
      "discovery_06_15": {
        "n": 4,
        "miss": 2,
        "hit": 2,
        "precision": 50,
        "remainingHitRate": 53.14,
        "extraOutsideAB": 4,
        "extraOutsideABMiss": 2
      },
      "validation_16_26": {
        "n": 20,
        "miss": 10,
        "hit": 10,
        "precision": 50,
        "remainingHitRate": 56.77,
        "extraOutsideAB": 20,
        "extraOutsideABMiss": 10
      },
      "later_exact": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50,
        "remainingHitRate": 57.35,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 1
      },
      "later_relative": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80,
        "remainingHitRate": 51.41,
        "extraOutsideAB": 5,
        "extraOutsideABMiss": 4
      }
    },
    "second_union_3": {
      "discovery_06_15": {
        "n": 15,
        "miss": 7,
        "hit": 8,
        "precision": 46.67,
        "remainingHitRate": 53.12,
        "extraOutsideAB": 15,
        "extraOutsideABMiss": 7
      },
      "validation_16_26": {
        "n": 6,
        "miss": 1,
        "hit": 5,
        "precision": 16.67,
        "remainingHitRate": 56.49,
        "extraOutsideAB": 6,
        "extraOutsideABMiss": 1
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    },
    "third_union_3": {
      "discovery_06_15": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0,
        "remainingHitRate": 53.01,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 0
      },
      "validation_16_26": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50,
        "remainingHitRate": 56.65,
        "extraOutsideAB": 1,
        "extraOutsideABMiss": 1
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    },
    "common_7": {
      "discovery_06_15": {
        "n": 56,
        "miss": 27,
        "hit": 29,
        "precision": 48.21,
        "remainingHitRate": 53.22,
        "extraOutsideAB": 56,
        "extraOutsideABMiss": 27
      },
      "validation_16_26": {
        "n": 42,
        "miss": 15,
        "hit": 27,
        "precision": 35.71,
        "remainingHitRate": 56.33,
        "extraOutsideAB": 42,
        "extraOutsideABMiss": 15
      },
      "later_exact": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67,
        "remainingHitRate": 58.21,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 2
      },
      "later_relative": {
        "n": 8,
        "miss": 2,
        "hit": 6,
        "precision": 25,
        "remainingHitRate": 50,
        "extraOutsideAB": 8,
        "extraOutsideABMiss": 2
      }
    },
    "common_0": {
      "discovery_06_15": {
        "n": 40,
        "miss": 15,
        "hit": 25,
        "precision": 37.5,
        "remainingHitRate": 52.64,
        "extraOutsideAB": 37,
        "extraOutsideABMiss": 14
      },
      "validation_16_26": {
        "n": 15,
        "miss": 8,
        "hit": 7,
        "precision": 53.33,
        "remainingHitRate": 56.78,
        "extraOutsideAB": 14,
        "extraOutsideABMiss": 7
      },
      "later_exact": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67,
        "remainingHitRate": 58.21,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 2
      },
      "later_relative": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0,
        "remainingHitRate": 50.59,
        "extraOutsideAB": 1,
        "extraOutsideABMiss": 0
      }
    },
    "union_15": {
      "discovery_06_15": {
        "n": 236,
        "miss": 93,
        "hit": 143,
        "precision": 39.41,
        "remainingHitRate": 50.09,
        "extraOutsideAB": 235,
        "extraOutsideABMiss": 92
      },
      "validation_16_26": {
        "n": 309,
        "miss": 116,
        "hit": 193,
        "precision": 37.54,
        "remainingHitRate": 54.32,
        "extraOutsideAB": 301,
        "extraOutsideABMiss": 110
      },
      "later_exact": {
        "n": 21,
        "miss": 9,
        "hit": 12,
        "precision": 42.86,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 21,
        "extraOutsideABMiss": 9
      },
      "later_relative": {
        "n": 70,
        "miss": 36,
        "hit": 34,
        "precision": 51.43,
        "remainingHitRate": 51.63,
        "extraOutsideAB": 70,
        "extraOutsideABMiss": 36
      }
    },
    "union_24": {
      "discovery_06_15": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33,
        "remainingHitRate": 53.07,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 1
      },
      "validation_16_26": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 56.64,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    },
    "head_votes_28": {
      "discovery_06_15": {
        "n": 259,
        "miss": 108,
        "hit": 151,
        "precision": 41.7,
        "remainingHitRate": 50.72,
        "extraOutsideAB": 253,
        "extraOutsideABMiss": 103
      },
      "validation_16_26": {
        "n": 441,
        "miss": 175,
        "hit": 266,
        "precision": 39.68,
        "remainingHitRate": 54.12,
        "extraOutsideAB": 432,
        "extraOutsideABMiss": 167
      },
      "later_exact": {
        "n": 28,
        "miss": 9,
        "hit": 19,
        "precision": 32.14,
        "remainingHitRate": 50,
        "extraOutsideAB": 28,
        "extraOutsideABMiss": 9
      },
      "later_relative": {
        "n": 109,
        "miss": 45,
        "hit": 64,
        "precision": 41.28,
        "remainingHitRate": 44.83,
        "extraOutsideAB": 108,
        "extraOutsideABMiss": 44
      }
    },
    "second_votes_18": {
      "discovery_06_15": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0,
        "remainingHitRate": 53.06,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "validation_16_26": {
        "n": 2,
        "miss": 2,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 56.75,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 2
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    },
    "third_votes_18": {
      "discovery_06_15": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33,
        "remainingHitRate": 53.07,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 1
      },
      "validation_16_26": {
        "n": 1,
        "miss": 1,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 56.69,
        "extraOutsideAB": 1,
        "extraOutsideABMiss": 1
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 1,
        "miss": 1,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 50.99,
        "extraOutsideAB": 1,
        "extraOutsideABMiss": 1
      }
    },
    "head_1_and_rank4": {
      "discovery_06_15": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67,
        "remainingHitRate": 53.19,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 2
      },
      "validation_16_26": {
        "n": 5,
        "miss": 3,
        "hit": 2,
        "precision": 60,
        "remainingHitRate": 56.72,
        "extraOutsideAB": 4,
        "extraOutsideABMiss": 2
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 1,
        "miss": 1,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 50.99,
        "extraOutsideAB": 1,
        "extraOutsideABMiss": 1
      }
    },
    "head_gap5_fast2": {
      "discovery_06_15": {
        "n": 36,
        "miss": 23,
        "hit": 13,
        "precision": 63.89,
        "remainingHitRate": 53.91,
        "extraOutsideAB": 28,
        "extraOutsideABMiss": 17
      },
      "validation_16_26": {
        "n": 49,
        "miss": 32,
        "hit": 17,
        "precision": 65.31,
        "remainingHitRate": 57.68,
        "extraOutsideAB": 35,
        "extraOutsideABMiss": 20
      },
      "later_exact": {
        "n": 4,
        "miss": 2,
        "hit": 2,
        "precision": 50,
        "remainingHitRate": 57.58,
        "extraOutsideAB": 3,
        "extraOutsideABMiss": 2
      },
      "later_relative": {
        "n": 9,
        "miss": 5,
        "hit": 4,
        "precision": 55.56,
        "remainingHitRate": 51.02,
        "extraOutsideAB": 6,
        "extraOutsideABMiss": 3
      }
    },
    "head_top2_omission_and_concentration": {
      "discovery_06_15": {
        "n": 442,
        "miss": 200,
        "hit": 242,
        "precision": 45.25,
        "remainingHitRate": 51.2,
        "extraOutsideAB": 413,
        "extraOutsideABMiss": 178
      },
      "validation_16_26": {
        "n": 695,
        "miss": 301,
        "hit": 394,
        "precision": 43.31,
        "remainingHitRate": 56.56,
        "extraOutsideAB": 651,
        "extraOutsideABMiss": 267
      },
      "later_exact": {
        "n": 51,
        "miss": 21,
        "hit": 30,
        "precision": 41.18,
        "remainingHitRate": 52.63,
        "extraOutsideAB": 49,
        "extraOutsideABMiss": 21
      },
      "later_relative": {
        "n": 149,
        "miss": 72,
        "hit": 77,
        "precision": 48.32,
        "remainingHitRate": 49.52,
        "extraOutsideAB": 139,
        "extraOutsideABMiss": 65
      }
    },
    "omissions_multiple_slots": {
      "discovery_06_15": {
        "n": 334,
        "miss": 146,
        "hit": 188,
        "precision": 43.71,
        "remainingHitRate": 50.93,
        "extraOutsideAB": 328,
        "extraOutsideABMiss": 142
      },
      "validation_16_26": {
        "n": 529,
        "miss": 210,
        "hit": 319,
        "precision": 39.7,
        "remainingHitRate": 53.15,
        "extraOutsideAB": 504,
        "extraOutsideABMiss": 192
      },
      "later_exact": {
        "n": 34,
        "miss": 14,
        "hit": 20,
        "precision": 41.18,
        "remainingHitRate": 55.56,
        "extraOutsideAB": 34,
        "extraOutsideABMiss": 14
      },
      "later_relative": {
        "n": 126,
        "miss": 55,
        "hit": 71,
        "precision": 43.65,
        "remainingHitRate": 45.31,
        "extraOutsideAB": 123,
        "extraOutsideABMiss": 54
      }
    },
    "high_overlap_omission": {
      "discovery_06_15": {
        "n": 48,
        "miss": 25,
        "hit": 23,
        "precision": 52.08,
        "remainingHitRate": 53.45,
        "extraOutsideAB": 48,
        "extraOutsideABMiss": 25
      },
      "validation_16_26": {
        "n": 37,
        "miss": 12,
        "hit": 25,
        "precision": 32.43,
        "remainingHitRate": 56.26,
        "extraOutsideAB": 37,
        "extraOutsideABMiss": 12
      },
      "later_exact": {
        "n": 2,
        "miss": 2,
        "hit": 0,
        "precision": 100,
        "remainingHitRate": 58.82,
        "extraOutsideAB": 2,
        "extraOutsideABMiss": 2
      },
      "later_relative": {
        "n": 6,
        "miss": 2,
        "hit": 4,
        "precision": 33.33,
        "remainingHitRate": 50.4,
        "extraOutsideAB": 6,
        "extraOutsideABMiss": 2
      }
    },
    "disagree_outer": {
      "discovery_06_15": {
        "n": 93,
        "miss": 55,
        "hit": 38,
        "precision": 59.14,
        "remainingHitRate": 54.7,
        "extraOutsideAB": 78,
        "extraOutsideABMiss": 43
      },
      "validation_16_26": {
        "n": 137,
        "miss": 76,
        "hit": 61,
        "precision": 55.47,
        "remainingHitRate": 58.39,
        "extraOutsideAB": 114,
        "extraOutsideABMiss": 57
      },
      "later_exact": {
        "n": 8,
        "miss": 5,
        "hit": 3,
        "precision": 62.5,
        "remainingHitRate": 59.68,
        "extraOutsideAB": 8,
        "extraOutsideABMiss": 5
      },
      "later_relative": {
        "n": 33,
        "miss": 21,
        "hit": 12,
        "precision": 63.64,
        "remainingHitRate": 52.94,
        "extraOutsideAB": 30,
        "extraOutsideABMiss": 18
      }
    },
    "top3_absent": {
      "discovery_06_15": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 53.12,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "validation_16_26": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 56.64,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 57.14,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      },
      "later_relative": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null,
        "remainingHitRate": 50.79,
        "extraOutsideAB": 0,
        "extraOutsideABMiss": 0
      }
    }
  },
  "models": {
    "tree3": {
      "threshold": 0.7142857142857143,
      "stats": {
        "discovery_06_15": {
          "n": 56,
          "miss": 44,
          "hit": 12,
          "precision": 78.57,
          "remainingHitRate": 55.45,
          "extraOutsideAB": 27,
          "extraOutsideABMiss": 19
        },
        "validation_16_26": {
          "n": 61,
          "miss": 45,
          "hit": 16,
          "precision": 73.77,
          "remainingHitRate": 58.46,
          "extraOutsideAB": 29,
          "extraOutsideABMiss": 18
        },
        "later_exact": {
          "n": 3,
          "miss": 2,
          "hit": 1,
          "precision": 66.67,
          "remainingHitRate": 58.21,
          "extraOutsideAB": 3,
          "extraOutsideABMiss": 2
        },
        "later_relative": {
          "n": 6,
          "miss": 3,
          "hit": 3,
          "precision": 50,
          "remainingHitRate": 50.81,
          "extraOutsideAB": 5,
          "extraOutsideABMiss": 3
        }
      },
      "tree": "|--- oneRank <= 3.50\n|   |--- headGap <= 3.50\n|   |   |--- union <= 15.50\n|   |   |   |--- class: False\n|   |   |--- union >  15.50\n|   |   |   |--- class: False\n|   |--- headGap >  3.50\n|   |   |--- fastHeadOmit <= 1.50\n|   |   |   |--- class: False\n|   |   |--- fastHeadOmit >  1.50\n|   |   |   |--- class: True\n|--- oneRank >  3.50\n|   |--- headDisagree <= 0.50\n|   |   |--- thirdMaxVotes <= 10.50\n|   |   |   |--- class: False\n|   |   |--- thirdMaxVotes >  10.50\n|   |   |   |--- class: False\n|   |--- headDisagree >  0.50\n|   |   |--- twoFastStrongOmitted <= 1.50\n|   |   |   |--- class: True\n|   |   |--- twoFastStrongOmitted >  1.50\n|   |   |   |--- class: True\n"
    },
    "logistic": {
      "threshold": 0.5849469016590767,
      "stats": {
        "discovery_06_15": {
          "n": 152,
          "miss": 107,
          "hit": 45,
          "precision": 70.39,
          "remainingHitRate": 58.5,
          "extraOutsideAB": 115,
          "extraOutsideABMiss": 77
        },
        "validation_16_26": {
          "n": 200,
          "miss": 122,
          "hit": 78,
          "precision": 61,
          "remainingHitRate": 60.63,
          "extraOutsideAB": 145,
          "extraOutsideABMiss": 78
        },
        "later_exact": {
          "n": 8,
          "miss": 5,
          "hit": 3,
          "precision": 62.5,
          "remainingHitRate": 59.68,
          "extraOutsideAB": 6,
          "extraOutsideABMiss": 5
        },
        "later_relative": {
          "n": 43,
          "miss": 28,
          "hit": 15,
          "precision": 65.12,
          "remainingHitRate": 54.03,
          "extraOutsideAB": 32,
          "extraOutsideABMiss": 21
        }
      },
      "tree": null
    }
  }
}
```
## Score disagreement results
```json
{
  "early": {
    "skipped": 0,
    "rules": {
      "all": {
        "n": 817,
        "miss": 383
      },
      "top1_different": {
        "n": 355,
        "miss": 161
      },
      "score_top_ability_bottom3": {
        "n": 41,
        "miss": 17
      },
      "outer_score5_ability_inner5": {
        "n": 5,
        "miss": 1
      },
      "ability_top_score_bottom3": {
        "n": 53,
        "miss": 26
      },
      "top3_overlap_1": {
        "n": 35,
        "miss": 16
      },
      "rank_abs_sum12": {
        "n": 21,
        "miss": 11
      },
      "one_rank_difference3": {
        "n": 27,
        "miss": 16
      },
      "one_ability_top_score_bottom3": {
        "n": 14,
        "miss": 10
      },
      "outer_ability5_score_inner5": {
        "n": 6,
        "miss": 3
      },
      "one_score_top_ability_bottom3": {
        "n": 3,
        "miss": 2
      }
    }
  },
  "validation": {
    "skipped": 0,
    "rules": {
      "all": {
        "n": 1084,
        "miss": 470
      },
      "top1_different": {
        "n": 462,
        "miss": 206
      },
      "one_rank_difference3": {
        "n": 45,
        "miss": 17
      },
      "top3_overlap_1": {
        "n": 23,
        "miss": 10
      },
      "score_top_ability_bottom3": {
        "n": 49,
        "miss": 22
      },
      "rank_abs_sum12": {
        "n": 20,
        "miss": 10
      },
      "outer_ability5_score_inner5": {
        "n": 10,
        "miss": 5
      },
      "ability_top_score_bottom3": {
        "n": 55,
        "miss": 25
      },
      "one_ability_top_score_bottom3": {
        "n": 19,
        "miss": 5
      },
      "outer_score5_ability_inner5": {
        "n": 13,
        "miss": 5
      },
      "one_score_top_ability_bottom3": {
        "n": 3,
        "miss": 1
      }
    }
  },
  "later_exact": {
    "skipped": 0,
    "rules": {
      "all": {
        "n": 70,
        "miss": 30
      },
      "top1_different": {
        "n": 33,
        "miss": 16
      },
      "score_top_ability_bottom3": {
        "n": 7,
        "miss": 4
      },
      "one_rank_difference3": {
        "n": 3,
        "miss": 2
      },
      "top3_overlap_1": {
        "n": 2,
        "miss": 0
      },
      "rank_abs_sum12": {
        "n": 1,
        "miss": 0
      },
      "ability_top_score_bottom3": {
        "n": 5,
        "miss": 3
      },
      "one_ability_top_score_bottom3": {
        "n": 1,
        "miss": 0
      }
    }
  }
}
```
