# Cause-separated exclusion audit — 2027-01-01 JST

2,225 retrospective races, 817 discovery Dec6–15, 1084 reused validation Dec16–26, 70 exact morning ST Dec27 and 254 relative invariant Dec27–29. Not deployed V4; availability of frozen official ability snapshot on historical dates unestablished. Causes use union of three 10-ticket methods: mutually exclusive priority earliest missing actual slot, else all actual position candidates present but no correct triple. Correct unordered trio but wrong order is overlapping diagnostic, not a separate mutually exclusive category. Outcomes only label training and evaluation. Total 1008 misses: winner missing 514, second missing (winner present) 108, third missing (winner/second present) 66, combination missing 320. Correct unordered trio but wrong ordered ticket 662. A∩B all-miss 92 with causes 52/7/8/25.

Multi-class logistic and tree models trained only on early sample, cutoff chosen only from early sample with >=20 flagged and >=70% total miss rate (maximum support). No stable improvement: tree all-miss 47/59 early, 33/56 validation, 1/2 exact and 7/8 relative later. Winner-risk tree 21/26 early, 17/29 validation, no flags exact, 3/4 relative. No deployment/changes to exclusion policy.

```json
{
  "counts": {
    "early": {
      "n": 817,
      "miss": 383,
      "exclusive": {
        "second_missing": 49,
        "hit": 434,
        "combination_missing": 141,
        "winner_missing": 172,
        "third_missing": 21
      },
      "multi": {
        "slot1": 172,
        "slot2": 95,
        "slot3": 41
      },
      "correctTrioWrongOrder": 251,
      "allThreeInPositionButNoCombination": 141,
      "missesAB": {
        "winner_missing": 23,
        "hit": 10,
        "third_missing": 2,
        "combination_missing": 6,
        "second_missing": 1
      }
    },
    "validation": {
      "n": 1084,
      "miss": 470,
      "exclusive": {
        "winner_missing": 264,
        "hit": 614,
        "third_missing": 34,
        "combination_missing": 133,
        "second_missing": 39
      },
      "multi": {
        "slot1": 264,
        "slot2": 96,
        "slot3": 83
      },
      "correctTrioWrongOrder": 312,
      "allThreeInPositionButNoCombination": 133,
      "missesAB": {
        "winner_missing": 25,
        "combination_missing": 17,
        "third_missing": 6,
        "hit": 13,
        "second_missing": 5
      }
    },
    "later_exact": {
      "n": 70,
      "miss": 30,
      "exclusive": {
        "winner_missing": 15,
        "hit": 40,
        "combination_missing": 9,
        "third_missing": 5,
        "second_missing": 1
      },
      "multi": {
        "slot1": 15,
        "slot2": 4,
        "slot3": 10
      },
      "correctTrioWrongOrder": 25,
      "allThreeInPositionButNoCombination": 9,
      "missesAB": {
        "hit": 2
      }
    },
    "later_relative": {
      "n": 254,
      "miss": 125,
      "exclusive": {
        "hit": 129,
        "winner_missing": 63,
        "combination_missing": 37,
        "third_missing": 6,
        "second_missing": 19
      },
      "multi": {
        "slot1": 63,
        "slot2": 28,
        "slot3": 14
      },
      "correctTrioWrongOrder": 74,
      "allThreeInPositionButNoCombination": 37,
      "missesAB": {
        "winner_missing": 4,
        "hit": 4,
        "second_missing": 1,
        "combination_missing": 2
      }
    }
  },
  "models": {
    "multiclass_logit/all_miss": {
      "threshold": 0.5687954697121056,
      "results": {
        "early": {
          "n": 202,
          "miss": 142,
          "hit": 60,
          "missRate": 70.3,
          "retainedHitRate": 60.81,
          "causes": {
            "second_missing": 18,
            "combination_missing": 43,
            "winner_missing": 74,
            "hit": 60,
            "third_missing": 7
          },
          "extraOutsideAB": 165,
          "extraOutsideABMiss": 112
        },
        "validation": {
          "n": 249,
          "miss": 150,
          "hit": 99,
          "missRate": 60.24,
          "retainedHitRate": 61.68,
          "causes": {
            "hit": 99,
            "third_missing": 15,
            "winner_missing": 79,
            "second_missing": 12,
            "combination_missing": 44
          },
          "extraOutsideAB": 196,
          "extraOutsideABMiss": 108
        },
        "later_exact": {
          "n": 14,
          "miss": 9,
          "hit": 5,
          "missRate": 64.29,
          "retainedHitRate": 62.5,
          "causes": {
            "winner_missing": 3,
            "hit": 5,
            "combination_missing": 3,
            "third_missing": 3
          },
          "extraOutsideAB": 12,
          "extraOutsideABMiss": 9
        },
        "later_relative": {
          "n": 48,
          "miss": 28,
          "hit": 20,
          "missRate": 58.33,
          "retainedHitRate": 52.91,
          "causes": {
            "hit": 20,
            "third_missing": 1,
            "winner_missing": 17,
            "combination_missing": 10
          },
          "extraOutsideAB": 39,
          "extraOutsideABMiss": 23
        }
      }
    },
    "multiclass_logit/winner_missing": {
      "threshold": 0.37099140199960284,
      "results": {
        "early": {
          "n": 120,
          "miss": 84,
          "hit": 36,
          "missRate": 70,
          "retainedHitRate": 57.1,
          "causes": {
            "second_missing": 5,
            "winner_missing": 66,
            "hit": 36,
            "third_missing": 3,
            "combination_missing": 10
          },
          "extraOutsideAB": 88,
          "extraOutsideABMiss": 57
        },
        "validation": {
          "n": 175,
          "miss": 103,
          "hit": 72,
          "missRate": 58.86,
          "retainedHitRate": 59.63,
          "causes": {
            "hit": 72,
            "winner_missing": 73,
            "combination_missing": 15,
            "second_missing": 8,
            "third_missing": 7
          },
          "extraOutsideAB": 138,
          "extraOutsideABMiss": 72
        },
        "later_exact": {
          "n": 9,
          "miss": 4,
          "hit": 5,
          "missRate": 44.44,
          "retainedHitRate": 57.38,
          "causes": {
            "winner_missing": 3,
            "hit": 5,
            "third_missing": 1
          },
          "extraOutsideAB": 7,
          "extraOutsideABMiss": 4
        },
        "later_relative": {
          "n": 31,
          "miss": 16,
          "hit": 15,
          "missRate": 51.61,
          "retainedHitRate": 51.12,
          "causes": {
            "hit": 15,
            "winner_missing": 8,
            "combination_missing": 8
          },
          "extraOutsideAB": 26,
          "extraOutsideABMiss": 12
        }
      }
    },
    "multiclass_logit/third_missing": {
      "threshold": 0.09709349306623216,
      "results": {
        "early": {
          "n": 52,
          "miss": 37,
          "hit": 15,
          "missRate": 71.15,
          "retainedHitRate": 54.77,
          "causes": {
            "hit": 15,
            "third_missing": 10,
            "combination_missing": 12,
            "winner_missing": 11,
            "second_missing": 4
          },
          "extraOutsideAB": 44,
          "extraOutsideABMiss": 29
        },
        "validation": {
          "n": 106,
          "miss": 55,
          "hit": 51,
          "missRate": 51.89,
          "retainedHitRate": 57.57,
          "causes": {
            "hit": 51,
            "third_missing": 15,
            "winner_missing": 22,
            "combination_missing": 14,
            "second_missing": 4
          },
          "extraOutsideAB": 88,
          "extraOutsideABMiss": 41
        },
        "later_exact": {
          "n": 4,
          "miss": 2,
          "hit": 2,
          "missRate": 50,
          "retainedHitRate": 57.58,
          "causes": {
            "hit": 2,
            "winner_missing": 1,
            "combination_missing": 1
          },
          "extraOutsideAB": 4,
          "extraOutsideABMiss": 2
        },
        "later_relative": {
          "n": 24,
          "miss": 9,
          "hit": 15,
          "missRate": 37.5,
          "retainedHitRate": 49.57,
          "causes": {
            "hit": 15,
            "third_missing": 2,
            "winner_missing": 3,
            "combination_missing": 2,
            "second_missing": 2
          },
          "extraOutsideAB": 22,
          "extraOutsideABMiss": 9
        }
      }
    },
    "multiclass_tree3/all_miss": {
      "threshold": 0.7878787878787878,
      "results": {
        "early": {
          "n": 59,
          "miss": 47,
          "hit": 12,
          "missRate": 79.66,
          "retainedHitRate": 55.67,
          "causes": {
            "combination_missing": 21,
            "winner_missing": 21,
            "hit": 12,
            "third_missing": 2,
            "second_missing": 3
          },
          "extraOutsideAB": 49,
          "extraOutsideABMiss": 38
        },
        "validation": {
          "n": 56,
          "miss": 33,
          "hit": 23,
          "missRate": 58.93,
          "retainedHitRate": 57.49,
          "causes": {
            "winner_missing": 13,
            "combination_missing": 11,
            "hit": 23,
            "second_missing": 5,
            "third_missing": 4
          },
          "extraOutsideAB": 47,
          "extraOutsideABMiss": 26
        },
        "later_exact": {
          "n": 2,
          "miss": 1,
          "hit": 1,
          "missRate": 50,
          "retainedHitRate": 57.35,
          "causes": {
            "hit": 1,
            "third_missing": 1
          },
          "extraOutsideAB": 2,
          "extraOutsideABMiss": 1
        },
        "later_relative": {
          "n": 8,
          "miss": 7,
          "hit": 1,
          "missRate": 87.5,
          "retainedHitRate": 52.03,
          "causes": {
            "hit": 1,
            "second_missing": 2,
            "combination_missing": 5
          },
          "extraOutsideAB": 7,
          "extraOutsideABMiss": 6
        }
      }
    },
    "multiclass_tree3/winner_missing": {
      "threshold": 0.6153846153846154,
      "results": {
        "early": {
          "n": 26,
          "miss": 21,
          "hit": 5,
          "missRate": 80.77,
          "retainedHitRate": 54.24,
          "causes": {
            "combination_missing": 4,
            "winner_missing": 16,
            "hit": 5,
            "second_missing": 1
          },
          "extraOutsideAB": 21,
          "extraOutsideABMiss": 16
        },
        "validation": {
          "n": 29,
          "miss": 17,
          "hit": 12,
          "missRate": 58.62,
          "retainedHitRate": 57.06,
          "causes": {
            "winner_missing": 8,
            "hit": 12,
            "second_missing": 5,
            "combination_missing": 3,
            "third_missing": 1
          },
          "extraOutsideAB": 23,
          "extraOutsideABMiss": 13
        },
        "later_exact": {
          "n": 0,
          "miss": 0,
          "hit": 0,
          "missRate": null,
          "retainedHitRate": 57.14,
          "causes": {},
          "extraOutsideAB": 0,
          "extraOutsideABMiss": 0
        },
        "later_relative": {
          "n": 4,
          "miss": 3,
          "hit": 1,
          "missRate": 75,
          "retainedHitRate": 51.2,
          "causes": {
            "hit": 1,
            "second_missing": 2,
            "combination_missing": 1
          },
          "extraOutsideAB": 3,
          "extraOutsideABMiss": 2
        }
      }
    },
    "multiclass_tree3/third_missing": {
      "threshold": 0.06060606060606061,
      "results": {
        "early": {
          "n": 33,
          "miss": 26,
          "hit": 7,
          "missRate": 78.79,
          "retainedHitRate": 54.46,
          "causes": {
            "hit": 7,
            "combination_missing": 17,
            "winner_missing": 5,
            "third_missing": 2,
            "second_missing": 2
          },
          "extraOutsideAB": 28,
          "extraOutsideABMiss": 22
        },
        "validation": {
          "n": 27,
          "miss": 16,
          "hit": 11,
          "missRate": 59.26,
          "retainedHitRate": 57.05,
          "causes": {
            "combination_missing": 8,
            "winner_missing": 5,
            "hit": 11,
            "third_missing": 3
          },
          "extraOutsideAB": 24,
          "extraOutsideABMiss": 13
        },
        "later_exact": {
          "n": 2,
          "miss": 1,
          "hit": 1,
          "missRate": 50,
          "retainedHitRate": 57.35,
          "causes": {
            "hit": 1,
            "third_missing": 1
          },
          "extraOutsideAB": 2,
          "extraOutsideABMiss": 1
        },
        "later_relative": {
          "n": 4,
          "miss": 4,
          "hit": 0,
          "missRate": 100,
          "retainedHitRate": 51.6,
          "causes": {
            "combination_missing": 4
          },
          "extraOutsideAB": 4,
          "extraOutsideABMiss": 4
        }
      }
    },
    "multiclass_tree3/combination_missing": {
      "threshold": 0.5151515151515151,
      "results": {
        "early": {
          "n": 33,
          "miss": 26,
          "hit": 7,
          "missRate": 78.79,
          "retainedHitRate": 54.46,
          "causes": {
            "hit": 7,
            "combination_missing": 17,
            "winner_missing": 5,
            "third_missing": 2,
            "second_missing": 2
          },
          "extraOutsideAB": 28,
          "extraOutsideABMiss": 22
        },
        "validation": {
          "n": 27,
          "miss": 16,
          "hit": 11,
          "missRate": 59.26,
          "retainedHitRate": 57.05,
          "causes": {
            "combination_missing": 8,
            "winner_missing": 5,
            "hit": 11,
            "third_missing": 3
          },
          "extraOutsideAB": 24,
          "extraOutsideABMiss": 13
        },
        "later_exact": {
          "n": 2,
          "miss": 1,
          "hit": 1,
          "missRate": 50,
          "retainedHitRate": 57.35,
          "causes": {
            "hit": 1,
            "third_missing": 1
          },
          "extraOutsideAB": 2,
          "extraOutsideABMiss": 1
        },
        "later_relative": {
          "n": 4,
          "miss": 4,
          "hit": 0,
          "missRate": 100,
          "retainedHitRate": 51.6,
          "causes": {
            "combination_missing": 4
          },
          "extraOutsideAB": 4,
          "extraOutsideABMiss": 4
        }
      }
    }
  }
}
```
