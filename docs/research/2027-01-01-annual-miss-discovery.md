# Annual non-hit discovery on 44,973 identity-matched races

Annual fixed Dec order model used to create predictions and all-miss labels; ability snapshot post-dates many rows. Retrospective stress test, not authentic historical forecasts or current V4. 158 pre-race features (six boat ability, national/local/motor rates, average ST, class code, predicted role coverage, ranking concentration, venue one-hot, race number). No outcome/actual/payout features. Train Dec2025–Mar2026 14,731; calibrate Apr–May 7,297; fixed holdout Jun–Nov 22,945. Tree, gradient boosting, logistic fit training only; thresholds selected calibration only. Minimum calibration support 50; target 80% all-miss precision not achieved in any model. Highest calibration precision threshold test: tree 375/591=63.45%, boost 629/962=65.38%, logistic 255/373=68.36%. Same test AB 779/1193=65.30%, AB+mass+outerST 347/508=68.31%. Boost broad top20%-cal threshold test 3061/4990=61.34%, retained hit rate 58.94% vs baseline 54.53%, but 1929 hit races excluded; not a deployment recommendation. No changes to live code. 

```json
{
  "splits": {
    "training": {
      "n": 14731,
      "miss": 6706
    },
    "calibration": {
      "n": 7297,
      "miss": 3297
    },
    "test": {
      "n": 22945,
      "miss": 10434
    }
  },
  "features": 158,
  "models": {
    "tree4": {
      "auc_cal": 0.626,
      "auc_test": 0.611,
      "thresholds": {
        "top1pct": {
          "threshold": 0.7450980392156863,
          "cal": {
            "n": 168,
            "miss": 128,
            "hit": 40,
            "precision": 76.19,
            "remainingHitRate": 55.55,
            "missCapture": 3.88
          },
          "test": {
            "n": 591,
            "miss": 375,
            "hit": 216,
            "precision": 63.45,
            "remainingHitRate": 55,
            "missCapture": 3.59
          },
          "monthly": {
            "202606": {
              "n": 95,
              "miss": 58,
              "hit": 37,
              "precision": 61.05,
              "remainingHitRate": 55.97,
              "missCapture": 3.68
            },
            "202607": {
              "n": 102,
              "miss": 57,
              "hit": 45,
              "precision": 55.88,
              "remainingHitRate": 53.79,
              "missCapture": 2.95
            },
            "202608": {
              "n": 108,
              "miss": 77,
              "hit": 31,
              "precision": 71.3,
              "remainingHitRate": 55.62,
              "missCapture": 4.15
            },
            "202609": {
              "n": 104,
              "miss": 67,
              "hit": 37,
              "precision": 64.42,
              "remainingHitRate": 55.93,
              "missCapture": 3.91
            },
            "202610": {
              "n": 85,
              "miss": 56,
              "hit": 29,
              "precision": 65.88,
              "remainingHitRate": 54.07,
              "missCapture": 3.17
            },
            "202611": {
              "n": 97,
              "miss": 60,
              "hit": 37,
              "precision": 61.86,
              "remainingHitRate": 54.73,
              "missCapture": 3.77
            }
          }
        },
        "top2pct": {
          "threshold": 0.7450980392156863,
          "cal": {
            "n": 168,
            "miss": 128,
            "hit": 40,
            "precision": 76.19,
            "remainingHitRate": 55.55,
            "missCapture": 3.88
          },
          "test": {
            "n": 591,
            "miss": 375,
            "hit": 216,
            "precision": 63.45,
            "remainingHitRate": 55,
            "missCapture": 3.59
          },
          "monthly": {
            "202606": {
              "n": 95,
              "miss": 58,
              "hit": 37,
              "precision": 61.05,
              "remainingHitRate": 55.97,
              "missCapture": 3.68
            },
            "202607": {
              "n": 102,
              "miss": 57,
              "hit": 45,
              "precision": 55.88,
              "remainingHitRate": 53.79,
              "missCapture": 2.95
            },
            "202608": {
              "n": 108,
              "miss": 77,
              "hit": 31,
              "precision": 71.3,
              "remainingHitRate": 55.62,
              "missCapture": 4.15
            },
            "202609": {
              "n": 104,
              "miss": 67,
              "hit": 37,
              "precision": 64.42,
              "remainingHitRate": 55.93,
              "missCapture": 3.91
            },
            "202610": {
              "n": 85,
              "miss": 56,
              "hit": 29,
              "precision": 65.88,
              "remainingHitRate": 54.07,
              "missCapture": 3.17
            },
            "202611": {
              "n": 97,
              "miss": 60,
              "hit": 37,
              "precision": 61.86,
              "remainingHitRate": 54.73,
              "missCapture": 3.77
            }
          }
        },
        "top5pct": {
          "threshold": 0.607565011820331,
          "cal": {
            "n": 392,
            "miss": 233,
            "hit": 159,
            "precision": 59.44,
            "remainingHitRate": 55.63,
            "missCapture": 7.07
          },
          "test": {
            "n": 1106,
            "miss": 621,
            "hit": 485,
            "precision": 56.15,
            "remainingHitRate": 55.07,
            "missCapture": 5.95
          },
          "monthly": {
            "202606": {
              "n": 209,
              "miss": 113,
              "hit": 96,
              "precision": 54.07,
              "remainingHitRate": 56.11,
              "missCapture": 7.18
            },
            "202607": {
              "n": 204,
              "miss": 108,
              "hit": 96,
              "precision": 52.94,
              "remainingHitRate": 53.89,
              "missCapture": 5.59
            },
            "202608": {
              "n": 210,
              "miss": 119,
              "hit": 91,
              "precision": 56.67,
              "remainingHitRate": 55.54,
              "missCapture": 6.41
            },
            "202609": {
              "n": 172,
              "miss": 96,
              "hit": 76,
              "precision": 55.81,
              "remainingHitRate": 55.9,
              "missCapture": 5.6
            },
            "202610": {
              "n": 162,
              "miss": 96,
              "hit": 66,
              "precision": 59.26,
              "remainingHitRate": 54.2,
              "missCapture": 5.44
            },
            "202611": {
              "n": 149,
              "miss": 89,
              "hit": 60,
              "precision": 59.73,
              "remainingHitRate": 54.89,
              "missCapture": 5.59
            }
          }
        },
        "top10pct": {
          "threshold": 0.5967058823529412,
          "cal": {
            "n": 1335,
            "miss": 802,
            "hit": 533,
            "precision": 60.07,
            "remainingHitRate": 58.15,
            "missCapture": 24.33
          },
          "test": {
            "n": 4402,
            "miss": 2621,
            "hit": 1781,
            "precision": 59.54,
            "remainingHitRate": 57.87,
            "missCapture": 25.12
          },
          "monthly": {
            "202606": {
              "n": 656,
              "miss": 386,
              "hit": 270,
              "precision": 58.84,
              "remainingHitRate": 58.78,
              "missCapture": 24.52
            },
            "202607": {
              "n": 805,
              "miss": 487,
              "hit": 318,
              "precision": 60.5,
              "remainingHitRate": 56.93,
              "missCapture": 25.19
            },
            "202608": {
              "n": 766,
              "miss": 454,
              "hit": 312,
              "precision": 59.27,
              "remainingHitRate": 58.16,
              "missCapture": 24.45
            },
            "202609": {
              "n": 729,
              "miss": 428,
              "hit": 301,
              "precision": 58.71,
              "remainingHitRate": 58.68,
              "missCapture": 24.97
            },
            "202610": {
              "n": 769,
              "miss": 466,
              "hit": 303,
              "precision": 60.6,
              "remainingHitRate": 57.23,
              "missCapture": 26.4
            },
            "202611": {
              "n": 677,
              "miss": 400,
              "hit": 277,
              "precision": 59.08,
              "remainingHitRate": 57.49,
              "missCapture": 25.14
            }
          }
        },
        "top20pct": {
          "threshold": 0.5718278367803242,
          "cal": {
            "n": 2259,
            "miss": 1319,
            "hit": 940,
            "precision": 58.39,
            "remainingHitRate": 60.74,
            "missCapture": 40.01
          },
          "test": {
            "n": 7067,
            "miss": 4091,
            "hit": 2976,
            "precision": 57.89,
            "remainingHitRate": 60.05,
            "missCapture": 39.21
          },
          "monthly": {
            "202606": {
              "n": 1062,
              "miss": 611,
              "hit": 451,
              "precision": 57.53,
              "remainingHitRate": 61.11,
              "missCapture": 38.82
            },
            "202607": {
              "n": 1305,
              "miss": 765,
              "hit": 540,
              "precision": 58.62,
              "remainingHitRate": 59.12,
              "missCapture": 39.58
            },
            "202608": {
              "n": 1279,
              "miss": 743,
              "hit": 536,
              "precision": 58.09,
              "remainingHitRate": 60.77,
              "missCapture": 40.01
            },
            "202609": {
              "n": 1137,
              "miss": 649,
              "hit": 488,
              "precision": 57.08,
              "remainingHitRate": 60.61,
              "missCapture": 37.86
            },
            "202610": {
              "n": 1225,
              "miss": 723,
              "hit": 502,
              "precision": 59.02,
              "remainingHitRate": 59.63,
              "missCapture": 40.96
            },
            "202611": {
              "n": 1059,
              "miss": 600,
              "hit": 459,
              "precision": 56.66,
              "remainingHitRate": 59.05,
              "missCapture": 37.71
            }
          }
        },
        "highest_precision_min50": {
          "threshold": 0.7450980392156863,
          "cal": {
            "n": 168,
            "miss": 128,
            "hit": 40,
            "precision": 76.19,
            "remainingHitRate": 55.55,
            "missCapture": 3.88
          },
          "test": {
            "n": 591,
            "miss": 375,
            "hit": 216,
            "precision": 63.45,
            "remainingHitRate": 55,
            "missCapture": 3.59
          },
          "monthly": {
            "202606": {
              "n": 95,
              "miss": 58,
              "hit": 37,
              "precision": 61.05,
              "remainingHitRate": 55.97,
              "missCapture": 3.68
            },
            "202607": {
              "n": 102,
              "miss": 57,
              "hit": 45,
              "precision": 55.88,
              "remainingHitRate": 53.79,
              "missCapture": 2.95
            },
            "202608": {
              "n": 108,
              "miss": 77,
              "hit": 31,
              "precision": 71.3,
              "remainingHitRate": 55.62,
              "missCapture": 4.15
            },
            "202609": {
              "n": 104,
              "miss": 67,
              "hit": 37,
              "precision": 64.42,
              "remainingHitRate": 55.93,
              "missCapture": 3.91
            },
            "202610": {
              "n": 85,
              "miss": 56,
              "hit": 29,
              "precision": 65.88,
              "remainingHitRate": 54.07,
              "missCapture": 3.17
            },
            "202611": {
              "n": 97,
              "miss": 60,
              "hit": 37,
              "precision": 61.86,
              "remainingHitRate": 54.73,
              "missCapture": 3.77
            }
          }
        }
      },
      "tree": "|--- nationalWin_1 <= 5.65\n|   |--- risk <= 0.50\n|   |   |--- nationalWin_1 <= 5.18\n|   |   |   |--- nationalWin_6 <= 4.72\n|   |   |   |   |--- class: False\n|   |   |   |--- nationalWin_6 >  4.72\n|   |   |   |   |--- class: True\n|   |   |--- nationalWin_1 >  5.18\n|   |   |   |--- motorThree_5 <= 52.65\n|   |   |   |   |--- class: False\n|   |   |   |--- motorThree_5 >  52.65\n|   |   |   |   |--- class: False\n|   |--- risk >  0.50\n|   |   |--- nationalTwo_1 <= 24.63\n|   |   |   |--- nationalTwo_5 <= 46.39\n|   |   |   |   |--- class: True\n|   |   |   |--- nationalTwo_5 >  46.39\n|   |   |   |   |--- class: True\n|   |   |--- nationalTwo_1 >  24.63\n|   |   |   |--- nationalWinOuterGap <= -0.00\n|   |   |   |   |--- class: False\n|   |   |   |--- nationalWinOuterGap >  -0.00\n|   |   |   |   |--- class: True\n|--- nationalWin_1 >  5.65\n|   |--- oneRank <= 1.50\n|   |   |--- nationalWinOuterGap <= -0.50\n|   |   |   |--- ability1 <= 54.50\n|   |   |   |   |--- class: False\n|   |   |   |--- ability1 >  54.50\n|   |   |   |   |--- class: False\n|   |   |--- nationalWinOuterGap >  -0.50\n|   |   |   |--- outerStrength <= -3.50\n|   |   |   |   |--- class: False\n|   |   |   |--- outerStrength >  -3.50\n|   |   |   |   |--- class: False\n|   |--- oneRank >  1.50\n|   |   |--- STOuterGap <= 0.00\n|   |   |   |--- nationalThree_6 <= 44.08\n|   |   |   |   |--- class: False\n|   |   |   |--- nationalThree_6 >  44.08\n|   |   |   |   |--- class: False\n|   |   |--- STOuterGap >  0.00\n|   |   |   |--- localTwoOuterGap <= -11.70\n|   |   |   |   |--- class: False\n|   |   |   |--- localTwoOuterGap >  -11.70\n|   |   |   |   |--- class: False\n"
    },
    "boost": {
      "auc_cal": 0.6455,
      "auc_test": 0.6296,
      "thresholds": {
        "top1pct": {
          "threshold": 0.6900100435698311,
          "cal": {
            "n": 73,
            "miss": 48,
            "hit": 25,
            "precision": 65.75,
            "remainingHitRate": 55.02,
            "missCapture": 1.46
          },
          "test": {
            "n": 333,
            "miss": 227,
            "hit": 106,
            "precision": 68.17,
            "remainingHitRate": 54.86,
            "missCapture": 2.18
          },
          "monthly": {
            "202606": {
              "n": 48,
              "miss": 35,
              "hit": 13,
              "precision": 72.92,
              "remainingHitRate": 55.9,
              "missCapture": 2.22
            },
            "202607": {
              "n": 53,
              "miss": 35,
              "hit": 18,
              "precision": 66.04,
              "remainingHitRate": 53.81,
              "missCapture": 1.81
            },
            "202608": {
              "n": 74,
              "miss": 55,
              "hit": 19,
              "precision": 74.32,
              "remainingHitRate": 55.45,
              "missCapture": 2.96
            },
            "202609": {
              "n": 45,
              "miss": 30,
              "hit": 15,
              "precision": 66.67,
              "remainingHitRate": 55.64,
              "missCapture": 1.75
            },
            "202610": {
              "n": 58,
              "miss": 40,
              "hit": 18,
              "precision": 68.97,
              "remainingHitRate": 53.98,
              "missCapture": 2.27
            },
            "202611": {
              "n": 55,
              "miss": 32,
              "hit": 23,
              "precision": 58.18,
              "remainingHitRate": 54.47,
              "missCapture": 2.01
            }
          }
        },
        "top2pct": {
          "threshold": 0.6714027182422703,
          "cal": {
            "n": 146,
            "miss": 103,
            "hit": 43,
            "precision": 70.55,
            "remainingHitRate": 55.33,
            "missCapture": 3.12
          },
          "test": {
            "n": 583,
            "miss": 388,
            "hit": 195,
            "precision": 66.55,
            "remainingHitRate": 55.08,
            "missCapture": 3.72
          },
          "monthly": {
            "202606": {
              "n": 80,
              "miss": 52,
              "hit": 28,
              "precision": 65,
              "remainingHitRate": 55.99,
              "missCapture": 3.3
            },
            "202607": {
              "n": 97,
              "miss": 65,
              "hit": 32,
              "precision": 67.01,
              "remainingHitRate": 54.05,
              "missCapture": 3.36
            },
            "202608": {
              "n": 124,
              "miss": 85,
              "hit": 39,
              "precision": 68.55,
              "remainingHitRate": 55.64,
              "missCapture": 4.58
            },
            "202609": {
              "n": 81,
              "miss": 55,
              "hit": 26,
              "precision": 67.9,
              "remainingHitRate": 55.88,
              "missCapture": 3.21
            },
            "202610": {
              "n": 102,
              "miss": 68,
              "hit": 34,
              "precision": 66.67,
              "remainingHitRate": 54.18,
              "missCapture": 3.85
            },
            "202611": {
              "n": 99,
              "miss": 63,
              "hit": 36,
              "precision": 63.64,
              "remainingHitRate": 54.79,
              "missCapture": 3.96
            }
          }
        },
        "top5pct": {
          "threshold": 0.6353953288617689,
          "cal": {
            "n": 365,
            "miss": 257,
            "hit": 108,
            "precision": 70.41,
            "remainingHitRate": 56.15,
            "missCapture": 7.79
          },
          "test": {
            "n": 1461,
            "miss": 961,
            "hit": 500,
            "precision": 65.78,
            "remainingHitRate": 55.91,
            "missCapture": 9.21
          },
          "monthly": {
            "202606": {
              "n": 209,
              "miss": 133,
              "hit": 76,
              "precision": 63.64,
              "remainingHitRate": 56.71,
              "missCapture": 8.45
            },
            "202607": {
              "n": 268,
              "miss": 170,
              "hit": 98,
              "precision": 63.43,
              "remainingHitRate": 54.73,
              "missCapture": 8.79
            },
            "202608": {
              "n": 264,
              "miss": 180,
              "hit": 84,
              "precision": 68.18,
              "remainingHitRate": 56.5,
              "missCapture": 9.69
            },
            "202609": {
              "n": 235,
              "miss": 165,
              "hit": 70,
              "precision": 70.21,
              "remainingHitRate": 57.04,
              "missCapture": 9.63
            },
            "202610": {
              "n": 262,
              "miss": 173,
              "hit": 89,
              "precision": 66.03,
              "remainingHitRate": 55.08,
              "missCapture": 9.8
            },
            "202611": {
              "n": 223,
              "miss": 140,
              "hit": 83,
              "precision": 62.78,
              "remainingHitRate": 55.44,
              "missCapture": 8.8
            }
          }
        },
        "top10pct": {
          "threshold": 0.6019002362583283,
          "cal": {
            "n": 730,
            "miss": 502,
            "hit": 228,
            "precision": 68.77,
            "remainingHitRate": 57.44,
            "missCapture": 15.23
          },
          "test": {
            "n": 2636,
            "miss": 1701,
            "hit": 935,
            "precision": 64.53,
            "remainingHitRate": 57,
            "missCapture": 16.3
          },
          "monthly": {
            "202606": {
              "n": 398,
              "miss": 258,
              "hit": 140,
              "precision": 64.82,
              "remainingHitRate": 58.09,
              "missCapture": 16.39
            },
            "202607": {
              "n": 491,
              "miss": 309,
              "hit": 182,
              "precision": 62.93,
              "remainingHitRate": 55.76,
              "missCapture": 15.99
            },
            "202608": {
              "n": 461,
              "miss": 309,
              "hit": 152,
              "precision": 67.03,
              "remainingHitRate": 57.68,
              "missCapture": 16.64
            },
            "202609": {
              "n": 435,
              "miss": 277,
              "hit": 158,
              "precision": 63.68,
              "remainingHitRate": 57.81,
              "missCapture": 16.16
            },
            "202610": {
              "n": 457,
              "miss": 303,
              "hit": 154,
              "precision": 66.3,
              "remainingHitRate": 56.35,
              "missCapture": 17.17
            },
            "202611": {
              "n": 394,
              "miss": 245,
              "hit": 149,
              "precision": 62.18,
              "remainingHitRate": 56.37,
              "missCapture": 15.4
            }
          }
        },
        "top20pct": {
          "threshold": 0.5514345365029917,
          "cal": {
            "n": 1460,
            "miss": 932,
            "hit": 528,
            "precision": 63.84,
            "remainingHitRate": 59.48,
            "missCapture": 28.27
          },
          "test": {
            "n": 4990,
            "miss": 3061,
            "hit": 1929,
            "precision": 61.34,
            "remainingHitRate": 58.94,
            "missCapture": 29.34
          },
          "monthly": {
            "202606": {
              "n": 738,
              "miss": 447,
              "hit": 291,
              "precision": 60.57,
              "remainingHitRate": 59.75,
              "missCapture": 28.4
            },
            "202607": {
              "n": 936,
              "miss": 579,
              "hit": 357,
              "precision": 61.86,
              "remainingHitRate": 58.03,
              "missCapture": 29.95
            },
            "202608": {
              "n": 904,
              "miss": 564,
              "hit": 340,
              "precision": 62.39,
              "remainingHitRate": 59.78,
              "missCapture": 30.37
            },
            "202609": {
              "n": 820,
              "miss": 501,
              "hit": 319,
              "precision": 61.1,
              "remainingHitRate": 59.85,
              "missCapture": 29.23
            },
            "202610": {
              "n": 863,
              "miss": 529,
              "hit": 334,
              "precision": 61.3,
              "remainingHitRate": 58,
              "missCapture": 29.97
            },
            "202611": {
              "n": 729,
              "miss": 441,
              "hit": 288,
              "precision": 60.49,
              "remainingHitRate": 58.18,
              "missCapture": 27.72
            }
          }
        },
        "highest_precision_min50": {
          "threshold": 0.6535378534789501,
          "cal": {
            "n": 251,
            "miss": 189,
            "hit": 62,
            "precision": 75.3,
            "remainingHitRate": 55.89,
            "missCapture": 5.73
          },
          "test": {
            "n": 962,
            "miss": 629,
            "hit": 333,
            "precision": 65.38,
            "remainingHitRate": 55.4,
            "missCapture": 6.03
          },
          "monthly": {
            "202606": {
              "n": 140,
              "miss": 96,
              "hit": 44,
              "precision": 68.57,
              "remainingHitRate": 56.5,
              "missCapture": 6.1
            },
            "202607": {
              "n": 161,
              "miss": 98,
              "hit": 63,
              "precision": 60.87,
              "remainingHitRate": 54.14,
              "missCapture": 5.07
            },
            "202608": {
              "n": 184,
              "miss": 127,
              "hit": 57,
              "precision": 69.02,
              "remainingHitRate": 56.04,
              "missCapture": 6.84
            },
            "202609": {
              "n": 155,
              "miss": 108,
              "hit": 47,
              "precision": 69.68,
              "remainingHitRate": 56.43,
              "missCapture": 6.3
            },
            "202610": {
              "n": 170,
              "miss": 105,
              "hit": 65,
              "precision": 61.76,
              "remainingHitRate": 54.35,
              "missCapture": 5.95
            },
            "202611": {
              "n": 152,
              "miss": 95,
              "hit": 57,
              "precision": 62.5,
              "remainingHitRate": 55.03,
              "missCapture": 5.97
            }
          }
        }
      }
    },
    "logit": {
      "auc_cal": 0.6492,
      "auc_test": 0.6352,
      "thresholds": {
        "top1pct": {
          "threshold": 0.7586529831788554,
          "cal": {
            "n": 73,
            "miss": 54,
            "hit": 19,
            "precision": 73.97,
            "remainingHitRate": 55.11,
            "missCapture": 1.64
          },
          "test": {
            "n": 278,
            "miss": 187,
            "hit": 91,
            "precision": 67.27,
            "remainingHitRate": 54.79,
            "missCapture": 1.79
          },
          "monthly": {
            "202606": {
              "n": 45,
              "miss": 32,
              "hit": 13,
              "precision": 71.11,
              "remainingHitRate": 55.85,
              "missCapture": 2.03
            },
            "202607": {
              "n": 52,
              "miss": 34,
              "hit": 18,
              "precision": 65.38,
              "remainingHitRate": 53.8,
              "missCapture": 1.76
            },
            "202608": {
              "n": 49,
              "miss": 28,
              "hit": 21,
              "precision": 57.14,
              "remainingHitRate": 55.06,
              "missCapture": 1.51
            },
            "202609": {
              "n": 56,
              "miss": 41,
              "hit": 15,
              "precision": 73.21,
              "remainingHitRate": 55.8,
              "missCapture": 2.39
            },
            "202610": {
              "n": 34,
              "miss": 24,
              "hit": 10,
              "precision": 70.59,
              "remainingHitRate": 53.84,
              "missCapture": 1.36
            },
            "202611": {
              "n": 42,
              "miss": 28,
              "hit": 14,
              "precision": 66.67,
              "remainingHitRate": 54.52,
              "missCapture": 1.76
            }
          }
        },
        "top2pct": {
          "threshold": 0.7388236060955432,
          "cal": {
            "n": 146,
            "miss": 109,
            "hit": 37,
            "precision": 74.66,
            "remainingHitRate": 55.42,
            "missCapture": 3.31
          },
          "test": {
            "n": 438,
            "miss": 296,
            "hit": 142,
            "precision": 67.58,
            "remainingHitRate": 54.96,
            "missCapture": 2.84
          },
          "monthly": {
            "202606": {
              "n": 67,
              "miss": 49,
              "hit": 18,
              "precision": 73.13,
              "remainingHitRate": 56.06,
              "missCapture": 3.11
            },
            "202607": {
              "n": 78,
              "miss": 50,
              "hit": 28,
              "precision": 64.1,
              "remainingHitRate": 53.89,
              "missCapture": 2.59
            },
            "202608": {
              "n": 73,
              "miss": 42,
              "hit": 31,
              "precision": 57.53,
              "remainingHitRate": 55.14,
              "missCapture": 2.26
            },
            "202609": {
              "n": 86,
              "miss": 62,
              "hit": 24,
              "precision": 72.09,
              "remainingHitRate": 56.01,
              "missCapture": 3.62
            },
            "202610": {
              "n": 57,
              "miss": 39,
              "hit": 18,
              "precision": 68.42,
              "remainingHitRate": 53.96,
              "missCapture": 2.21
            },
            "202611": {
              "n": 77,
              "miss": 54,
              "hit": 23,
              "precision": 70.13,
              "remainingHitRate": 54.82,
              "missCapture": 3.39
            }
          }
        },
        "top5pct": {
          "threshold": 0.6901252492131923,
          "cal": {
            "n": 365,
            "miss": 256,
            "hit": 109,
            "precision": 70.14,
            "remainingHitRate": 56.13,
            "missCapture": 7.76
          },
          "test": {
            "n": 1135,
            "miss": 774,
            "hit": 361,
            "precision": 68.19,
            "remainingHitRate": 55.71,
            "missCapture": 7.42
          },
          "monthly": {
            "202606": {
              "n": 171,
              "miss": 121,
              "hit": 50,
              "precision": 70.76,
              "remainingHitRate": 56.85,
              "missCapture": 7.69
            },
            "202607": {
              "n": 199,
              "miss": 138,
              "hit": 61,
              "precision": 69.35,
              "remainingHitRate": 54.71,
              "missCapture": 7.14
            },
            "202608": {
              "n": 208,
              "miss": 131,
              "hit": 77,
              "precision": 62.98,
              "remainingHitRate": 55.87,
              "missCapture": 7.05
            },
            "202609": {
              "n": 198,
              "miss": 138,
              "hit": 60,
              "precision": 69.7,
              "remainingHitRate": 56.74,
              "missCapture": 8.05
            },
            "202610": {
              "n": 163,
              "miss": 111,
              "hit": 52,
              "precision": 68.1,
              "remainingHitRate": 54.6,
              "missCapture": 6.29
            },
            "202611": {
              "n": 196,
              "miss": 135,
              "hit": 61,
              "precision": 68.88,
              "remainingHitRate": 55.65,
              "missCapture": 8.49
            }
          }
        },
        "top10pct": {
          "threshold": 0.6415782823349372,
          "cal": {
            "n": 730,
            "miss": 489,
            "hit": 241,
            "precision": 66.99,
            "remainingHitRate": 57.24,
            "missCapture": 14.83
          },
          "test": {
            "n": 2356,
            "miss": 1530,
            "hit": 826,
            "precision": 64.94,
            "remainingHitRate": 56.75,
            "missCapture": 14.66
          },
          "monthly": {
            "202606": {
              "n": 342,
              "miss": 216,
              "hit": 126,
              "precision": 63.16,
              "remainingHitRate": 57.51,
              "missCapture": 13.72
            },
            "202607": {
              "n": 417,
              "miss": 268,
              "hit": 149,
              "precision": 64.27,
              "remainingHitRate": 55.54,
              "missCapture": 13.86
            },
            "202608": {
              "n": 433,
              "miss": 279,
              "hit": 154,
              "precision": 64.43,
              "remainingHitRate": 57.19,
              "missCapture": 15.02
            },
            "202609": {
              "n": 399,
              "miss": 260,
              "hit": 139,
              "precision": 65.16,
              "remainingHitRate": 57.76,
              "missCapture": 15.17
            },
            "202610": {
              "n": 387,
              "miss": 255,
              "hit": 132,
              "precision": 65.89,
              "remainingHitRate": 55.84,
              "missCapture": 14.45
            },
            "202611": {
              "n": 378,
              "miss": 252,
              "hit": 126,
              "precision": 66.67,
              "remainingHitRate": 56.82,
              "missCapture": 15.84
            }
          }
        },
        "top20pct": {
          "threshold": 0.582513899949599,
          "cal": {
            "n": 1460,
            "miss": 919,
            "hit": 541,
            "precision": 62.95,
            "remainingHitRate": 59.26,
            "missCapture": 27.87
          },
          "test": {
            "n": 4425,
            "miss": 2763,
            "hit": 1662,
            "precision": 62.44,
            "remainingHitRate": 58.58,
            "missCapture": 26.48
          },
          "monthly": {
            "202606": {
              "n": 646,
              "miss": 394,
              "hit": 252,
              "precision": 60.99,
              "remainingHitRate": 59.2,
              "missCapture": 25.03
            },
            "202607": {
              "n": 812,
              "miss": 514,
              "hit": 298,
              "precision": 63.3,
              "remainingHitRate": 57.64,
              "missCapture": 26.59
            },
            "202608": {
              "n": 808,
              "miss": 511,
              "hit": 297,
              "precision": 63.24,
              "remainingHitRate": 59.35,
              "missCapture": 27.52
            },
            "202609": {
              "n": 737,
              "miss": 450,
              "hit": 287,
              "precision": 61.06,
              "remainingHitRate": 59.28,
              "missCapture": 26.25
            },
            "202610": {
              "n": 721,
              "miss": 462,
              "hit": 259,
              "precision": 64.08,
              "remainingHitRate": 57.76,
              "missCapture": 26.18
            },
            "202611": {
              "n": 701,
              "miss": 432,
              "hit": 269,
              "precision": 61.63,
              "remainingHitRate": 58.28,
              "missCapture": 27.15
            }
          }
        },
        "highest_precision_min50": {
          "threshold": 0.7455260518078466,
          "cal": {
            "n": 114,
            "miss": 88,
            "hit": 26,
            "precision": 77.19,
            "remainingHitRate": 55.33,
            "missCapture": 2.67
          },
          "test": {
            "n": 373,
            "miss": 255,
            "hit": 118,
            "precision": 68.36,
            "remainingHitRate": 54.9,
            "missCapture": 2.44
          },
          "monthly": {
            "202606": {
              "n": 61,
              "miss": 43,
              "hit": 18,
              "precision": 70.49,
              "remainingHitRate": 55.97,
              "missCapture": 2.73
            },
            "202607": {
              "n": 68,
              "miss": 45,
              "hit": 23,
              "precision": 66.18,
              "remainingHitRate": 53.88,
              "missCapture": 2.33
            },
            "202608": {
              "n": 63,
              "miss": 36,
              "hit": 27,
              "precision": 57.14,
              "remainingHitRate": 55.1,
              "missCapture": 1.94
            },
            "202609": {
              "n": 72,
              "miss": 53,
              "hit": 19,
              "precision": 73.61,
              "remainingHitRate": 55.93,
              "missCapture": 3.09
            },
            "202610": {
              "n": 46,
              "miss": 32,
              "hit": 14,
              "precision": 69.57,
              "remainingHitRate": 53.91,
              "missCapture": 1.81
            },
            "202611": {
              "n": 63,
              "miss": 46,
              "hit": 17,
              "precision": 73.02,
              "remainingHitRate": 54.77,
              "missCapture": 2.89
            }
          }
        }
      }
    }
  }
}
```
