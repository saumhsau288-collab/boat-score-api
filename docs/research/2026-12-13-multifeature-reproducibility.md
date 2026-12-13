# AXIS cross-period multifeature descriptive audit — 2026-12-13
Sources: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49110283124 and https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49110184170.
Cohorts: historical legacy morning 165, Dec03–07 strict morning 338, Dec08–12 strict morning 244; 747 total, not prospective holdout. Complete-case coverage excludes unverified motor, grade and direction. F-only average-ST substitution is not measured exhibition ST.
One-boat first-place rate differences (condition yes minus no), percentage points:
|Factor|Historical|Dec03–07|Dec08–12|
|---|---:|---:|---:|
|national6|30.21|17.75|19.76|
|local6|19.35|10.72|18.59|
|average015|30.21|11.84|20.59|
|outerEx003|13.03|-14.18|-0.59|
|outerStart003|-3.31|-4.07|3.58|
|wind4|-15.73|0.76|-18.48|
|wave5|-4.43|-0.76|-19.31|
|observedOnly|-0.33|-0.14|-4.91|
|oneCourse1|insufficient|insufficient|insufficient|
National/local rate and average ST directions agree across three periods. Exhibition advantage and wind differ by period. Wave direction consistent but small exposed cells and uncertain. No causal or predictive inference; multiple comparisons, unadjusted approximate intervals, clustering and archive-selection bias. No coefficients or production changes. Minimum 10 observations per arm used solely to suppress very small comparisons.
Next: audit source provenance and complete-case selection by date and venue; compare raw numeric vs substituted ST distributions on matched records; investigate motor/grade field exposure without modifying production.
```json
{
  "sources": [
    49110283124,
    49110184170
  ],
  "cohorts": [
    165,
    338,
    244
  ],
  "comparison": {
    "national6": {
      "oneWon": [
        {
          "n": [
            73,
            92
          ],
          "differencePP": 30.21,
          "unadjustedApprox95CI": [
            15.84,
            44.59
          ]
        },
        {
          "n": [
            157,
            181
          ],
          "differencePP": 17.75,
          "unadjustedApprox95CI": [
            7.61,
            27.89
          ]
        },
        {
          "n": [
            118,
            126
          ],
          "differencePP": 19.76,
          "unadjustedApprox95CI": [
            7.98,
            31.54
          ]
        }
      ],
      "high": [
        {
          "n": [
            73,
            92
          ],
          "differencePP": -21.71,
          "unadjustedApprox95CI": [
            -36.67,
            -6.75
          ]
        },
        {
          "n": [
            157,
            181
          ],
          "differencePP": -15.24,
          "unadjustedApprox95CI": [
            -25.67,
            -4.82
          ]
        },
        {
          "n": [
            118,
            126
          ],
          "differencePP": -12.13,
          "unadjustedApprox95CI": [
            -24.33,
            0.06
          ]
        }
      ]
    },
    "local6": {
      "oneWon": [
        {
          "n": [
            72,
            93
          ],
          "differencePP": 19.35,
          "unadjustedApprox95CI": [
            4.47,
            34.24
          ]
        },
        {
          "n": [
            141,
            197
          ],
          "differencePP": 10.72,
          "unadjustedApprox95CI": [
            0.39,
            21.06
          ]
        },
        {
          "n": [
            116,
            128
          ],
          "differencePP": 18.59,
          "unadjustedApprox95CI": [
            6.79,
            30.39
          ]
        }
      ],
      "high": [
        {
          "n": [
            72,
            93
          ],
          "differencePP": -10.71,
          "unadjustedApprox95CI": [
            -25.99,
            4.57
          ]
        },
        {
          "n": [
            141,
            197
          ],
          "differencePP": -13.27,
          "unadjustedApprox95CI": [
            -23.81,
            -2.73
          ]
        },
        {
          "n": [
            116,
            128
          ],
          "differencePP": -12.47,
          "unadjustedApprox95CI": [
            -24.66,
            -0.29
          ]
        }
      ]
    },
    "average015": {
      "oneWon": [
        {
          "n": [
            73,
            92
          ],
          "differencePP": 30.21,
          "unadjustedApprox95CI": [
            15.84,
            44.59
          ]
        },
        {
          "n": [
            138,
            200
          ],
          "differencePP": 11.84,
          "unadjustedApprox95CI": [
            1.51,
            22.17
          ]
        },
        {
          "n": [
            99,
            145
          ],
          "differencePP": 20.59,
          "unadjustedApprox95CI": [
            8.89,
            32.28
          ]
        }
      ],
      "high": [
        {
          "n": [
            73,
            92
          ],
          "differencePP": -16.8,
          "unadjustedApprox95CI": [
            -31.92,
            -1.68
          ]
        },
        {
          "n": [
            138,
            200
          ],
          "differencePP": -10.54,
          "unadjustedApprox95CI": [
            -21.16,
            0.08
          ]
        },
        {
          "n": [
            99,
            145
          ],
          "differencePP": -16.59,
          "unadjustedApprox95CI": [
            -28.76,
            -4.43
          ]
        }
      ]
    },
    "outerEx003": {
      "oneWon": [
        {
          "n": [
            38,
            127
          ],
          "differencePP": 13.03,
          "unadjustedApprox95CI": [
            -4.37,
            30.44
          ]
        },
        {
          "n": [
            56,
            282
          ],
          "differencePP": -14.18,
          "unadjustedApprox95CI": [
            -28.43,
            0.06
          ]
        },
        {
          "n": [
            46,
            198
          ],
          "differencePP": -0.59,
          "unadjustedApprox95CI": [
            -16.07,
            14.88
          ]
        }
      ],
      "high": [
        {
          "n": [
            38,
            127
          ],
          "differencePP": 1.18,
          "unadjustedApprox95CI": [
            -16.94,
            19.3
          ]
        },
        {
          "n": [
            56,
            282
          ],
          "differencePP": 23.14,
          "unadjustedApprox95CI": [
            9.24,
            37.04
          ]
        },
        {
          "n": [
            46,
            198
          ],
          "differencePP": 12.12,
          "unadjustedApprox95CI": [
            -3.83,
            28.07
          ]
        }
      ]
    },
    "outerStart003": {
      "oneWon": [
        {
          "n": [
            56,
            109
          ],
          "differencePP": -3.31,
          "unadjustedApprox95CI": [
            -19.34,
            12.72
          ]
        },
        {
          "n": [
            110,
            228
          ],
          "differencePP": -4.07,
          "unadjustedApprox95CI": [
            -15.19,
            7.05
          ]
        },
        {
          "n": [
            65,
            179
          ],
          "differencePP": 3.58,
          "unadjustedApprox95CI": [
            -9.93,
            17.1
          ]
        }
      ],
      "high": [
        {
          "n": [
            56,
            109
          ],
          "differencePP": 6.78,
          "unadjustedApprox95CI": [
            -9.29,
            22.86
          ]
        },
        {
          "n": [
            110,
            228
          ],
          "differencePP": 0.65,
          "unadjustedApprox95CI": [
            -10.62,
            11.93
          ]
        },
        {
          "n": [
            65,
            179
          ],
          "differencePP": -8.61,
          "unadjustedApprox95CI": [
            -22.2,
            4.98
          ]
        }
      ]
    },
    "wind4": {
      "oneWon": [
        {
          "n": [
            63,
            102
          ],
          "differencePP": -15.73,
          "unadjustedApprox95CI": [
            -31.24,
            -0.23
          ]
        },
        {
          "n": [
            40,
            298
          ],
          "differencePP": 0.76,
          "unadjustedApprox95CI": [
            -15.23,
            16.74
          ]
        },
        {
          "n": [
            53,
            191
          ],
          "differencePP": -18.48,
          "unadjustedApprox95CI": [
            -33.49,
            -3.47
          ]
        }
      ],
      "high": [
        {
          "n": [
            63,
            102
          ],
          "differencePP": 2.75,
          "unadjustedApprox95CI": [
            -12.94,
            18.45
          ]
        },
        {
          "n": [
            40,
            298
          ],
          "differencePP": 7.72,
          "unadjustedApprox95CI": [
            -8.76,
            24.2
          ]
        },
        {
          "n": [
            53,
            191
          ],
          "differencePP": -3.1,
          "unadjustedApprox95CI": [
            -17.9,
            11.69
          ]
        }
      ]
    },
    "wave5": {
      "oneWon": [
        {
          "n": [
            25,
            140
          ],
          "differencePP": -4.43,
          "unadjustedApprox95CI": [
            -25.67,
            16.81
          ]
        },
        {
          "n": [
            18,
            320
          ],
          "differencePP": -0.76,
          "unadjustedApprox95CI": [
            -23.91,
            22.38
          ]
        },
        {
          "n": [
            28,
            216
          ],
          "differencePP": -19.31,
          "unadjustedApprox95CI": [
            -38.84,
            0.21
          ]
        }
      ],
      "high": [
        {
          "n": [
            25,
            140
          ],
          "differencePP": -1.29,
          "unadjustedApprox95CI": [
            -22.55,
            19.98
          ]
        },
        {
          "n": [
            18,
            320
          ],
          "differencePP": -4.55,
          "unadjustedApprox95CI": [
            -27.72,
            18.62
          ]
        },
        {
          "n": [
            28,
            216
          ],
          "differencePP": -5.03,
          "unadjustedApprox95CI": [
            -23.95,
            13.89
          ]
        }
      ]
    },
    "observedOnly": {
      "oneWon": [
        {
          "n": [
            63,
            102
          ],
          "differencePP": -0.33,
          "unadjustedApprox95CI": [
            -15.93,
            15.27
          ]
        },
        {
          "n": [
            115,
            223
          ],
          "differencePP": -0.14,
          "unadjustedApprox95CI": [
            -11.08,
            10.79
          ]
        },
        {
          "n": [
            99,
            145
          ],
          "differencePP": -4.91,
          "unadjustedApprox95CI": [
            -17.26,
            7.44
          ]
        }
      ],
      "high": [
        {
          "n": [
            63,
            102
          ],
          "differencePP": -7.52,
          "unadjustedApprox95CI": [
            -23.16,
            8.12
          ]
        },
        {
          "n": [
            115,
            223
          ],
          "differencePP": 1.75,
          "unadjustedApprox95CI": [
            -9.41,
            12.91
          ]
        },
        {
          "n": [
            99,
            145
          ],
          "differencePP": 0.4,
          "unadjustedApprox95CI": [
            -12.13,
            12.93
          ]
        }
      ]
    },
    "oneCourse1": {
      "oneWon": [
        null,
        null,
        null
      ],
      "high": [
        null,
        null,
        null
      ]
    }
  }
}
```
