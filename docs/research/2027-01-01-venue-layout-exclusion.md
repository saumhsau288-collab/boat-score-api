# Venue / race number / layout exclusion audit — 2027-01-01 JST

Retrospective 2225R as in earlier audit: 817 prior-trained discovery, 1084 validation, later 70 exact ST and 254 relative-ST invariant. Venue/race number/ability layout statistics never use current outcomes in predictors; venue risk calibrated only on early data, smoothed toward overall prevalence. Not current live V4, ability availability at historical prediction times not established. No merge/deployment.

Fixed conditions tested with and without A∩B and A∩B+mass. Outer=4–6, inner=1–3, best ST=min. A∩B+mass plus inner minST − outer minST >=0.02: 17/21 discovery, 26/28 validation, 0 flags exact later, 3/4 relative later -> 46/53 =86.79%. A∩B plus ST alone 49/58=84.48%. A∩B plus both outer ability gap>=5 and ST>=.02:29/34=85.29%, no exact later flags. A∩B plus outer ability gap>=5 chosen from fixed A∩B rules for >=15 support and >=80% discovery: 43/53=81.13%, 5/7 later (0/1 exact,5/6 relative). A∩B race 1–4:42/53=79.25%. Latest samples tiny; no evidence of stable prospective 80%; additional exploration across correlated rules. Do not enable hard exclusion. Annual CSV has ST and national win rates but no registration IDs, so cannot apply exact same official ability rule without verified join.
```json
{
  "tests": {
    "race_1_4/alone": {
      "early": {
        "n": 248,
        "miss": 121,
        "hit": 127,
        "precision": 48.79
      },
      "validation": {
        "n": 338,
        "miss": 159,
        "hit": 179,
        "precision": 47.04
      },
      "later_exact": {
        "n": 13,
        "miss": 8,
        "hit": 5,
        "precision": 61.54
      },
      "later_relative": {
        "n": 89,
        "miss": 43,
        "hit": 46,
        "precision": 48.31
      }
    },
    "race_1_4/AB": {
      "early": {
        "n": 23,
        "miss": 18,
        "hit": 5,
        "precision": 78.26
      },
      "validation": {
        "n": 25,
        "miss": 20,
        "hit": 5,
        "precision": 80
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80
      }
    },
    "race_1_4/AB_mass": {
      "early": {
        "n": 23,
        "miss": 18,
        "hit": 5,
        "precision": 78.26
      },
      "validation": {
        "n": 21,
        "miss": 18,
        "hit": 3,
        "precision": 85.71
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67
      }
    },
    "race_5_8/alone": {
      "early": {
        "n": 259,
        "miss": 126,
        "hit": 133,
        "precision": 48.65
      },
      "validation": {
        "n": 340,
        "miss": 169,
        "hit": 171,
        "precision": 49.71
      },
      "later_exact": {
        "n": 13,
        "miss": 9,
        "hit": 4,
        "precision": 69.23
      },
      "later_relative": {
        "n": 83,
        "miss": 43,
        "hit": 40,
        "precision": 51.81
      }
    },
    "race_5_8/AB": {
      "early": {
        "n": 17,
        "miss": 13,
        "hit": 4,
        "precision": 76.47
      },
      "validation": {
        "n": 34,
        "miss": 28,
        "hit": 6,
        "precision": 82.35
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33
      }
    },
    "race_5_8/AB_mass": {
      "early": {
        "n": 15,
        "miss": 13,
        "hit": 2,
        "precision": 86.67
      },
      "validation": {
        "n": 27,
        "miss": 24,
        "hit": 3,
        "precision": 88.89
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33
      }
    },
    "race_9_12/alone": {
      "early": {
        "n": 310,
        "miss": 136,
        "hit": 174,
        "precision": 43.87
      },
      "validation": {
        "n": 406,
        "miss": 142,
        "hit": 264,
        "precision": 34.98
      },
      "later_exact": {
        "n": 44,
        "miss": 13,
        "hit": 31,
        "precision": 29.55
      },
      "later_relative": {
        "n": 82,
        "miss": 39,
        "hit": 43,
        "precision": 47.56
      }
    },
    "race_9_12/AB": {
      "early": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      },
      "validation": {
        "n": 7,
        "miss": 5,
        "hit": 2,
        "precision": 71.43
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67
      }
    },
    "race_9_12/AB_mass": {
      "early": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      },
      "validation": {
        "n": 7,
        "miss": 5,
        "hit": 2,
        "precision": 71.43
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 2,
        "miss": 2,
        "hit": 0,
        "precision": 100
      }
    },
    "one_bottom3/alone": {
      "early": {
        "n": 275,
        "miss": 161,
        "hit": 114,
        "precision": 58.55
      },
      "validation": {
        "n": 363,
        "miss": 203,
        "hit": 160,
        "precision": 55.92
      },
      "later_exact": {
        "n": 19,
        "miss": 10,
        "hit": 9,
        "precision": 52.63
      },
      "later_relative": {
        "n": 83,
        "miss": 52,
        "hit": 31,
        "precision": 62.65
      }
    },
    "one_bottom3/AB": {
      "early": {
        "n": 41,
        "miss": 31,
        "hit": 10,
        "precision": 75.61
      },
      "validation": {
        "n": 65,
        "miss": 52,
        "hit": 13,
        "precision": 80
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 11,
        "miss": 7,
        "hit": 4,
        "precision": 63.64
      }
    },
    "one_bottom3/AB_mass": {
      "early": {
        "n": 39,
        "miss": 31,
        "hit": 8,
        "precision": 79.49
      },
      "validation": {
        "n": 55,
        "miss": 47,
        "hit": 8,
        "precision": 85.45
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 8,
        "miss": 5,
        "hit": 3,
        "precision": 62.5
      }
    },
    "top2_outer_both/alone": {
      "early": {
        "n": 100,
        "miss": 55,
        "hit": 45,
        "precision": 55
      },
      "validation": {
        "n": 115,
        "miss": 76,
        "hit": 39,
        "precision": 66.09
      },
      "later_exact": {
        "n": 10,
        "miss": 4,
        "hit": 6,
        "precision": 40
      },
      "later_relative": {
        "n": 30,
        "miss": 20,
        "hit": 10,
        "precision": 66.67
      }
    },
    "top2_outer_both/AB": {
      "early": {
        "n": 14,
        "miss": 9,
        "hit": 5,
        "precision": 64.29
      },
      "validation": {
        "n": 29,
        "miss": 23,
        "hit": 6,
        "precision": 79.31
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 4,
        "miss": 3,
        "hit": 1,
        "precision": 75
      }
    },
    "top2_outer_both/AB_mass": {
      "early": {
        "n": 12,
        "miss": 9,
        "hit": 3,
        "precision": 75
      },
      "validation": {
        "n": 24,
        "miss": 20,
        "hit": 4,
        "precision": 83.33
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      }
    },
    "top2_outer_any/alone": {
      "early": {
        "n": 581,
        "miss": 276,
        "hit": 305,
        "precision": 47.5
      },
      "validation": {
        "n": 798,
        "miss": 365,
        "hit": 433,
        "precision": 45.74
      },
      "later_exact": {
        "n": 44,
        "miss": 18,
        "hit": 26,
        "precision": 40.91
      },
      "later_relative": {
        "n": 175,
        "miss": 87,
        "hit": 88,
        "precision": 49.71
      }
    },
    "top2_outer_any/AB": {
      "early": {
        "n": 39,
        "miss": 29,
        "hit": 10,
        "precision": 74.36
      },
      "validation": {
        "n": 61,
        "miss": 48,
        "hit": 13,
        "precision": 78.69
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 10,
        "miss": 7,
        "hit": 3,
        "precision": 70
      }
    },
    "top2_outer_any/AB_mass": {
      "early": {
        "n": 37,
        "miss": 29,
        "hit": 8,
        "precision": 78.38
      },
      "validation": {
        "n": 50,
        "miss": 42,
        "hit": 8,
        "precision": 84
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 8,
        "miss": 5,
        "hit": 3,
        "precision": 62.5
      }
    },
    "outer_gap5/alone": {
      "early": {
        "n": 119,
        "miss": 70,
        "hit": 49,
        "precision": 58.82
      },
      "validation": {
        "n": 196,
        "miss": 114,
        "hit": 82,
        "precision": 58.16
      },
      "later_exact": {
        "n": 12,
        "miss": 6,
        "hit": 6,
        "precision": 50
      },
      "later_relative": {
        "n": 43,
        "miss": 26,
        "hit": 17,
        "precision": 60.47
      }
    },
    "outer_gap5/AB": {
      "early": {
        "n": 15,
        "miss": 12,
        "hit": 3,
        "precision": 80
      },
      "validation": {
        "n": 31,
        "miss": 26,
        "hit": 5,
        "precision": 83.87
      },
      "later_exact": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0
      },
      "later_relative": {
        "n": 6,
        "miss": 5,
        "hit": 1,
        "precision": 83.33
      }
    },
    "outer_gap5/AB_mass": {
      "early": {
        "n": 15,
        "miss": 12,
        "hit": 3,
        "precision": 80
      },
      "validation": {
        "n": 27,
        "miss": 23,
        "hit": 4,
        "precision": 85.19
      },
      "later_exact": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0
      },
      "later_relative": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80
      }
    },
    "outer_st2/alone": {
      "early": {
        "n": 206,
        "miss": 107,
        "hit": 99,
        "precision": 51.94
      },
      "validation": {
        "n": 241,
        "miss": 136,
        "hit": 105,
        "precision": 56.43
      },
      "later_exact": {
        "n": 15,
        "miss": 9,
        "hit": 6,
        "precision": 60
      },
      "later_relative": {
        "n": 32,
        "miss": 22,
        "hit": 10,
        "precision": 68.75
      }
    },
    "outer_st2/AB": {
      "early": {
        "n": 23,
        "miss": 17,
        "hit": 6,
        "precision": 73.91
      },
      "validation": {
        "n": 30,
        "miss": 28,
        "hit": 2,
        "precision": 93.33
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80
      }
    },
    "outer_st2/AB_mass": {
      "early": {
        "n": 21,
        "miss": 17,
        "hit": 4,
        "precision": 80.95
      },
      "validation": {
        "n": 28,
        "miss": 26,
        "hit": 2,
        "precision": 92.86
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 4,
        "miss": 3,
        "hit": 1,
        "precision": 75
      }
    },
    "corner_both/alone": {
      "early": {
        "n": 111,
        "miss": 55,
        "hit": 56,
        "precision": 49.55
      },
      "validation": {
        "n": 150,
        "miss": 71,
        "hit": 79,
        "precision": 47.33
      },
      "later_exact": {
        "n": 3,
        "miss": 1,
        "hit": 2,
        "precision": 33.33
      },
      "later_relative": {
        "n": 36,
        "miss": 20,
        "hit": 16,
        "precision": 55.56
      }
    },
    "corner_both/AB": {
      "early": {
        "n": 9,
        "miss": 6,
        "hit": 3,
        "precision": 66.67
      },
      "validation": {
        "n": 14,
        "miss": 12,
        "hit": 2,
        "precision": 85.71
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      }
    },
    "corner_both/AB_mass": {
      "early": {
        "n": 7,
        "miss": 6,
        "hit": 1,
        "precision": 85.71
      },
      "validation": {
        "n": 11,
        "miss": 10,
        "hit": 1,
        "precision": 90.91
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      }
    },
    "outer_both/alone": {
      "early": {
        "n": 59,
        "miss": 32,
        "hit": 27,
        "precision": 54.24
      },
      "validation": {
        "n": 85,
        "miss": 56,
        "hit": 29,
        "precision": 65.88
      },
      "later_exact": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80
      },
      "later_relative": {
        "n": 13,
        "miss": 11,
        "hit": 2,
        "precision": 84.62
      }
    },
    "outer_both/AB": {
      "early": {
        "n": 11,
        "miss": 8,
        "hit": 3,
        "precision": 72.73
      },
      "validation": {
        "n": 19,
        "miss": 17,
        "hit": 2,
        "precision": 89.47
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 4,
        "miss": 4,
        "hit": 0,
        "precision": 100
      }
    },
    "outer_both/AB_mass": {
      "early": {
        "n": 11,
        "miss": 8,
        "hit": 3,
        "precision": 72.73
      },
      "validation": {
        "n": 17,
        "miss": 15,
        "hit": 2,
        "precision": 88.24
      },
      "later_exact": {
        "n": 0,
        "miss": 0,
        "hit": 0,
        "precision": null
      },
      "later_relative": {
        "n": 3,
        "miss": 3,
        "hit": 0,
        "precision": 100
      }
    },
    "one_st_slow/alone": {
      "early": {
        "n": 238,
        "miss": 124,
        "hit": 114,
        "precision": 52.1
      },
      "validation": {
        "n": 271,
        "miss": 154,
        "hit": 117,
        "precision": 56.83
      },
      "later_exact": {
        "n": 19,
        "miss": 9,
        "hit": 10,
        "precision": 47.37
      },
      "later_relative": {
        "n": 69,
        "miss": 38,
        "hit": 31,
        "precision": 55.07
      }
    },
    "one_st_slow/AB": {
      "early": {
        "n": 35,
        "miss": 27,
        "hit": 8,
        "precision": 77.14
      },
      "validation": {
        "n": 52,
        "miss": 41,
        "hit": 11,
        "precision": 78.85
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 8,
        "miss": 6,
        "hit": 2,
        "precision": 75
      }
    },
    "one_st_slow/AB_mass": {
      "early": {
        "n": 34,
        "miss": 27,
        "hit": 7,
        "precision": 79.41
      },
      "validation": {
        "n": 43,
        "miss": 36,
        "hit": 7,
        "precision": 83.72
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 5,
        "miss": 4,
        "hit": 1,
        "precision": 80
      }
    },
    "venue_risk50/alone": {
      "early": {
        "n": 232,
        "miss": 129,
        "hit": 103,
        "precision": 55.6
      },
      "validation": {
        "n": 218,
        "miss": 98,
        "hit": 120,
        "precision": 44.95
      },
      "later_exact": {
        "n": 13,
        "miss": 3,
        "hit": 10,
        "precision": 23.08
      },
      "later_relative": {
        "n": 52,
        "miss": 26,
        "hit": 26,
        "precision": 50
      }
    },
    "venue_risk50/AB": {
      "early": {
        "n": 12,
        "miss": 11,
        "hit": 1,
        "precision": 91.67
      },
      "validation": {
        "n": 21,
        "miss": 17,
        "hit": 4,
        "precision": 80.95
      },
      "later_exact": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0
      },
      "later_relative": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67
      }
    },
    "venue_risk50/AB_mass": {
      "early": {
        "n": 11,
        "miss": 11,
        "hit": 0,
        "precision": 100
      },
      "validation": {
        "n": 18,
        "miss": 16,
        "hit": 2,
        "precision": 88.89
      },
      "later_exact": {
        "n": 1,
        "miss": 0,
        "hit": 1,
        "precision": 0
      },
      "later_relative": {
        "n": 3,
        "miss": 2,
        "hit": 1,
        "precision": 66.67
      }
    },
    "venue_ab_risk80/alone": {
      "early": {
        "n": 221,
        "miss": 112,
        "hit": 109,
        "precision": 50.68
      },
      "validation": {
        "n": 229,
        "miss": 110,
        "hit": 119,
        "precision": 48.03
      },
      "later_exact": {
        "n": 18,
        "miss": 5,
        "hit": 13,
        "precision": 27.78
      },
      "later_relative": {
        "n": 30,
        "miss": 13,
        "hit": 17,
        "precision": 43.33
      }
    },
    "venue_ab_risk80/AB": {
      "early": {
        "n": 14,
        "miss": 14,
        "hit": 0,
        "precision": 100
      },
      "validation": {
        "n": 23,
        "miss": 18,
        "hit": 5,
        "precision": 78.26
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      }
    },
    "venue_ab_risk80/AB_mass": {
      "early": {
        "n": 14,
        "miss": 14,
        "hit": 0,
        "precision": 100
      },
      "validation": {
        "n": 18,
        "miss": 16,
        "hit": 2,
        "precision": 88.89
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "later_relative": {
        "n": 2,
        "miss": 1,
        "hit": 1,
        "precision": 50
      }
    }
  },
  "chosen": [
    "outer_gap5/AB"
  ],
  "baseline": {
    "early": {
      "all": {
        "n": 817,
        "miss": 383,
        "hit": 434,
        "precision": 46.88
      },
      "AB": {
        "n": 42,
        "miss": 32,
        "hit": 10,
        "precision": 76.19
      },
      "AB_mass": {
        "n": 40,
        "miss": 32,
        "hit": 8,
        "precision": 80
      }
    },
    "validation": {
      "all": {
        "n": 1084,
        "miss": 470,
        "hit": 614,
        "precision": 43.36
      },
      "AB": {
        "n": 66,
        "miss": 53,
        "hit": 13,
        "precision": 80.3
      },
      "AB_mass": {
        "n": 55,
        "miss": 47,
        "hit": 8,
        "precision": 85.45
      }
    },
    "later_exact": {
      "all": {
        "n": 70,
        "miss": 30,
        "hit": 40,
        "precision": 42.86
      },
      "AB": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      },
      "AB_mass": {
        "n": 2,
        "miss": 0,
        "hit": 2,
        "precision": 0
      }
    },
    "later_relative": {
      "all": {
        "n": 254,
        "miss": 125,
        "hit": 129,
        "precision": 49.21
      },
      "AB": {
        "n": 11,
        "miss": 7,
        "hit": 4,
        "precision": 63.64
      },
      "AB_mass": {
        "n": 8,
        "miss": 5,
        "hit": 3,
        "precision": 62.5
      }
    }
  }
}
```
