# AXIS ability overlap audit — 2026-12-13
Source: https://github.com/saumhsau288-collab/boat-score-api/actions/runs/49110467856 (job 151068800479).
Strict morning settled 1095; valid boat-1 national/local/average ST 1038; missing 57. Complete multifeature 582, incomplete 513. All figures descriptive, no predictive validation.
Bits in order national >=6, local >=6, average ST <=0.15.
|Bits|n|Boat 1 wins|Actual payout >=3000|
|---|---:|---:|---:|
|000|419|200|196|
|001|90|58|33|
|010|65|39|28|
|011|28|14|13|
|100|64|45|24|
|101|59|42|19|
|110|110|78|39|
|111|203|148|69|
National >=6 cell first-place rates 70.3–72.9%; conditional associations are not proof of independent effects. Rank and venue confounding, small cells, differing periods, and selection remain. Do not sum coefficients from marginal differences.
Complete versus incomplete boat 1 first-place rates 364/582 vs 285/513; payout >=3000 244/582 vs 198/513. Full feature coverage varies across venues. No production changes.
```json
{
  "conditional": [
    {
      "national": 0,
      "local": [
        {
          "n": 509,
          "oneWon": 258,
          "high": 229
        },
        {
          "n": 93,
          "oneWon": 53,
          "high": 41
        }
      ],
      "avg": [
        {
          "n": 484,
          "oneWon": 239,
          "high": 224
        },
        {
          "n": 118,
          "oneWon": 72,
          "high": 46
        }
      ]
    },
    {
      "national": 1,
      "local": [
        {
          "n": 123,
          "oneWon": 87,
          "high": 43
        },
        {
          "n": 313,
          "oneWon": 226,
          "high": 108
        }
      ],
      "avg": [
        {
          "n": 174,
          "oneWon": 123,
          "high": 63
        },
        {
          "n": 262,
          "oneWon": 190,
          "high": 88
        }
      ]
    }
  ],
  "split": [
    [
      {
        "national": 0,
        "local": [
          {
            "n": 273,
            "oneWon": 137,
            "high": 128
          },
          {
            "n": 43,
            "oneWon": 25,
            "high": 19
          }
        ],
        "avg": [
          {
            "n": 257,
            "oneWon": 124,
            "high": 124
          },
          {
            "n": 59,
            "oneWon": 38,
            "high": 23
          }
        ]
      },
      {
        "national": 1,
        "local": [
          {
            "n": 69,
            "oneWon": 53,
            "high": 23
          },
          {
            "n": 174,
            "oneWon": 115,
            "high": 66
          }
        ],
        "avg": [
          {
            "n": 88,
            "oneWon": 64,
            "high": 34
          },
          {
            "n": 155,
            "oneWon": 104,
            "high": 55
          }
        ]
      }
    ],
    [
      {
        "national": 0,
        "local": [
          {
            "n": 236,
            "oneWon": 121,
            "high": 101
          },
          {
            "n": 50,
            "oneWon": 28,
            "high": 22
          }
        ],
        "avg": [
          {
            "n": 227,
            "oneWon": 115,
            "high": 100
          },
          {
            "n": 59,
            "oneWon": 34,
            "high": 23
          }
        ]
      },
      {
        "national": 1,
        "local": [
          {
            "n": 54,
            "oneWon": 34,
            "high": 20
          },
          {
            "n": 139,
            "oneWon": 111,
            "high": 42
          }
        ],
        "avg": [
          {
            "n": 86,
            "oneWon": 59,
            "high": 29
          },
          {
            "n": 107,
            "oneWon": 86,
            "high": 33
          }
        ]
      }
    ]
  ],
  "rankGroups": [
    {
      "rank": 1,
      "n": 240,
      "cells": {
        "100": {
          "n": 17,
          "oneWon": 12,
          "high": 3,
          "mid": 3,
          "man": 3
        },
        "101": {
          "n": 13,
          "oneWon": 11,
          "high": 5,
          "mid": 3,
          "man": 0
        },
        "110": {
          "n": 44,
          "oneWon": 32,
          "high": 15,
          "mid": 10,
          "man": 4
        },
        "111": {
          "n": 87,
          "oneWon": 67,
          "high": 30,
          "mid": 21,
          "man": 17
        },
        "000": {
          "n": 28,
          "oneWon": 19,
          "high": 15,
          "mid": 11,
          "man": 6
        },
        "001": {
          "n": 10,
          "oneWon": 6,
          "high": 3,
          "mid": 1,
          "man": 1
        },
        "010": {
          "n": 29,
          "oneWon": 20,
          "high": 14,
          "mid": 9,
          "man": 3
        },
        "011": {
          "n": 12,
          "oneWon": 7,
          "high": 6,
          "mid": 5,
          "man": 3
        }
      }
    },
    {
      "rank": 2,
      "n": 234,
      "cells": {
        "100": {
          "n": 19,
          "oneWon": 15,
          "high": 8,
          "mid": 6,
          "man": 2
        },
        "101": {
          "n": 16,
          "oneWon": 13,
          "high": 3,
          "mid": 2,
          "man": 2
        },
        "110": {
          "n": 39,
          "oneWon": 27,
          "high": 13,
          "mid": 7,
          "man": 6
        },
        "111": {
          "n": 59,
          "oneWon": 41,
          "high": 22,
          "mid": 17,
          "man": 11
        },
        "000": {
          "n": 60,
          "oneWon": 38,
          "high": 21,
          "mid": 10,
          "man": 5
        },
        "001": {
          "n": 15,
          "oneWon": 10,
          "high": 6,
          "mid": 4,
          "man": 3
        },
        "010": {
          "n": 18,
          "oneWon": 12,
          "high": 5,
          "mid": 2,
          "man": 1
        },
        "011": {
          "n": 8,
          "oneWon": 5,
          "high": 2,
          "mid": 1,
          "man": 1
        }
      }
    },
    {
      "rank": 3,
      "n": 180,
      "cells": {
        "100": {
          "n": 15,
          "oneWon": 10,
          "high": 4,
          "mid": 4,
          "man": 1
        },
        "101": {
          "n": 11,
          "oneWon": 8,
          "high": 2,
          "mid": 2,
          "man": 2
        },
        "110": {
          "n": 16,
          "oneWon": 11,
          "high": 7,
          "mid": 5,
          "man": 3
        },
        "111": {
          "n": 29,
          "oneWon": 21,
          "high": 9,
          "mid": 5,
          "man": 4
        },
        "000": {
          "n": 71,
          "oneWon": 39,
          "high": 28,
          "mid": 19,
          "man": 10
        },
        "001": {
          "n": 21,
          "oneWon": 13,
          "high": 9,
          "mid": 5,
          "man": 2
        },
        "010": {
          "n": 14,
          "oneWon": 5,
          "high": 6,
          "mid": 4,
          "man": 2
        },
        "011": {
          "n": 3,
          "oneWon": 1,
          "high": 0,
          "mid": 0,
          "man": 0
        }
      }
    },
    {
      "rank": 4,
      "n": 384,
      "cells": {
        "100": {
          "n": 13,
          "oneWon": 8,
          "high": 9,
          "mid": 7,
          "man": 1
        },
        "101": {
          "n": 19,
          "oneWon": 10,
          "high": 9,
          "mid": 6,
          "man": 3
        },
        "110": {
          "n": 11,
          "oneWon": 8,
          "high": 4,
          "mid": 3,
          "man": 2
        },
        "111": {
          "n": 28,
          "oneWon": 19,
          "high": 8,
          "mid": 5,
          "man": 3
        },
        "000": {
          "n": 260,
          "oneWon": 104,
          "high": 132,
          "mid": 92,
          "man": 46
        },
        "001": {
          "n": 44,
          "oneWon": 29,
          "high": 15,
          "mid": 10,
          "man": 5
        },
        "010": {
          "n": 4,
          "oneWon": 2,
          "high": 3,
          "mid": 2,
          "man": 2
        },
        "011": {
          "n": 5,
          "oneWon": 1,
          "high": 5,
          "mid": 3,
          "man": 2
        }
      }
    }
  ],
  "date": [
    {
      "date": "20261203",
      "total": {
        "n": 111,
        "oneWon": 63,
        "high": 53,
        "mid": 37,
        "man": 24
      },
      "complete": {
        "n": 67,
        "oneWon": 38,
        "high": 32,
        "mid": 24,
        "man": 15
      },
      "incomplete": {
        "n": 44,
        "oneWon": 25,
        "high": 21,
        "mid": 13,
        "man": 9
      }
    },
    {
      "date": "20261204",
      "total": {
        "n": 124,
        "oneWon": 70,
        "high": 54,
        "mid": 43,
        "man": 19
      },
      "complete": {
        "n": 67,
        "oneWon": 41,
        "high": 28,
        "mid": 22,
        "man": 10
      },
      "incomplete": {
        "n": 57,
        "oneWon": 29,
        "high": 26,
        "mid": 21,
        "man": 9
      }
    },
    {
      "date": "20261205",
      "total": {
        "n": 128,
        "oneWon": 78,
        "high": 51,
        "mid": 38,
        "man": 25
      },
      "complete": {
        "n": 69,
        "oneWon": 46,
        "high": 28,
        "mid": 18,
        "man": 11
      },
      "incomplete": {
        "n": 59,
        "oneWon": 32,
        "high": 23,
        "mid": 20,
        "man": 14
      }
    },
    {
      "date": "20261206",
      "total": {
        "n": 121,
        "oneWon": 69,
        "high": 52,
        "mid": 39,
        "man": 20
      },
      "complete": {
        "n": 73,
        "oneWon": 41,
        "high": 34,
        "mid": 28,
        "man": 15
      },
      "incomplete": {
        "n": 48,
        "oneWon": 28,
        "high": 18,
        "mid": 11,
        "man": 5
      }
    },
    {
      "date": "20261207",
      "total": {
        "n": 100,
        "oneWon": 59,
        "high": 38,
        "mid": 28,
        "man": 17
      },
      "complete": {
        "n": 62,
        "oneWon": 43,
        "high": 24,
        "mid": 17,
        "man": 10
      },
      "incomplete": {
        "n": 38,
        "oneWon": 16,
        "high": 14,
        "mid": 11,
        "man": 7
      }
    },
    {
      "date": "20261208",
      "total": {
        "n": 128,
        "oneWon": 77,
        "high": 51,
        "mid": 31,
        "man": 12
      },
      "complete": {
        "n": 69,
        "oneWon": 46,
        "high": 24,
        "mid": 15,
        "man": 7
      },
      "incomplete": {
        "n": 59,
        "oneWon": 31,
        "high": 27,
        "mid": 16,
        "man": 5
      }
    },
    {
      "date": "20261209",
      "total": {
        "n": 97,
        "oneWon": 56,
        "high": 33,
        "mid": 23,
        "man": 15
      },
      "complete": {
        "n": 48,
        "oneWon": 26,
        "high": 20,
        "mid": 14,
        "man": 9
      },
      "incomplete": {
        "n": 49,
        "oneWon": 30,
        "high": 13,
        "mid": 9,
        "man": 6
      }
    },
    {
      "date": "20261210",
      "total": {
        "n": 115,
        "oneWon": 79,
        "high": 43,
        "mid": 24,
        "man": 13
      },
      "complete": {
        "n": 54,
        "oneWon": 41,
        "high": 25,
        "mid": 12,
        "man": 7
      },
      "incomplete": {
        "n": 61,
        "oneWon": 38,
        "high": 18,
        "mid": 12,
        "man": 6
      }
    },
    {
      "date": "20261211",
      "total": {
        "n": 122,
        "oneWon": 67,
        "high": 49,
        "mid": 30,
        "man": 16
      },
      "complete": {
        "n": 49,
        "oneWon": 27,
        "high": 18,
        "mid": 11,
        "man": 9
      },
      "incomplete": {
        "n": 73,
        "oneWon": 40,
        "high": 31,
        "mid": 19,
        "man": 7
      }
    },
    {
      "date": "20261212",
      "total": {
        "n": 49,
        "oneWon": 31,
        "high": 18,
        "mid": 8,
        "man": 4
      },
      "complete": {
        "n": 24,
        "oneWon": 15,
        "high": 11,
        "mid": 7,
        "man": 4
      },
      "incomplete": {
        "n": 25,
        "oneWon": 16,
        "high": 7,
        "mid": 1,
        "man": 0
      }
    }
  ]
}
```
