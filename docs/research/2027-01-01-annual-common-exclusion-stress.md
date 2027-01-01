# Annual common exclusion stress test — 2027-01-01 JST

365 days 2025-12-01 through 2026-11-30. Existing cached Boatrace Open API cards (995 available dates; 365 in target period) contain registration IDs and average ST. Matched annual CSV on date/venue/race, deadline, full settled trifecta and payout, all six IDs mapped to same frozen official ability table and average ST cross-checked. Cards settled status derives from archived input/result and rider match and no-refund result checks. No new public data fetching. 56,892 total; 44,973 matched, 6,346 not input-eligible/settled, 4,663 missing/invalid ST, 910 missing ability ID, zero result/time/ST discrepancy among included. Ability snapshot period ended 2026-10-31 and assembled later; this is retrospective with potentially future ability values, not an authentic historical forecast.

Vectorized kernel verifies all three ordered lists and filter/hit flags exactly for 1,084 prior replay races (0 mismatches). Fixed Dec1–15 order model used for full-year backward stress test, not chronological annual forecasting: A∩B 1464/2267=64.58%; A∩B+mass 1231/1914=64.32%; A∩B+outer ST 759/1111=68.32%; combined 654/961=68.05%. Baseline misses 20437/44973=45.44%. As additional chronological order-model sensitivity, train on 41,494 preceding annual races, test November 3,479: A∩B 146/223=65.47%; outer ST with A∩B 81/115=70.43%. Ability snapshot availability still not verified, so not prospective. Neither test supports persisting 80% exclusion. No code/deployment change.

```json
{
  "join": {
    "counts": {
      "all": 56892,
      "joined": 44973,
      "ST missing": 4663,
      "not eligible settled": 6346,
      "identity missing": 910
    },
    "months": {
      "202512": {
        "all": 4800,
        "joined": 3449,
        "ST missing": 633,
        "not eligible settled": 535,
        "identity missing": 183
      },
      "202601": {
        "all": 5340,
        "joined": 4123,
        "ST missing": 328,
        "not eligible settled": 700,
        "identity missing": 189
      },
      "202602": {
        "all": 4200,
        "ST missing": 242,
        "joined": 3367,
        "identity missing": 152,
        "not eligible settled": 439
      },
      "202603": {
        "all": 4692,
        "joined": 3792,
        "ST missing": 299,
        "identity missing": 129,
        "not eligible settled": 472
      },
      "202604": {
        "all": 4380,
        "joined": 3532,
        "not eligible settled": 468,
        "ST missing": 291,
        "identity missing": 89
      },
      "202605": {
        "all": 4920,
        "joined": 3765,
        "not eligible settled": 752,
        "ST missing": 312,
        "identity missing": 91
      },
      "202606": {
        "all": 4692,
        "joined": 3538,
        "ST missing": 644,
        "not eligible settled": 481,
        "identity missing": 29
      },
      "202607": {
        "all": 4956,
        "joined": 4162,
        "ST missing": 349,
        "not eligible settled": 430,
        "identity missing": 15
      },
      "202608": {
        "all": 4944,
        "joined": 4119,
        "ST missing": 367,
        "not eligible settled": 447,
        "identity missing": 11
      },
      "202609": {
        "all": 4656,
        "joined": 3841,
        "not eligible settled": 439,
        "ST missing": 361,
        "identity missing": 15
      },
      "202610": {
        "all": 4752,
        "joined": 3806,
        "not eligible settled": 473,
        "ST missing": 466,
        "identity missing": 7
      },
      "202611": {
        "all": 4560,
        "joined": 3479,
        "not eligible settled": 710,
        "ST missing": 371
      }
    }
  },
  "replay": {
    "parityTicketMismatches": 0,
    "parityFlagHitMismatches": 0,
    "fixed_dec_model": {
      "all": {
        "n": 44973,
        "miss": 20437,
        "hit": 24536,
        "precision": 45.44
      },
      "AB": {
        "n": 2267,
        "miss": 1464,
        "hit": 803,
        "precision": 64.58
      },
      "AB_mass": {
        "n": 1914,
        "miss": 1231,
        "hit": 683,
        "precision": 64.32
      },
      "AB_outerST": {
        "n": 1111,
        "miss": 759,
        "hit": 352,
        "precision": 68.32
      },
      "AB_mass_outerST": {
        "n": 961,
        "miss": 654,
        "hit": 307,
        "precision": 68.05
      }
    },
    "monthly": {
      "202512": {
        "all": {
          "n": 3449,
          "miss": 1571,
          "hit": 1878,
          "precision": 45.55
        },
        "AB": {
          "n": 156,
          "miss": 84,
          "hit": 72,
          "precision": 53.85
        },
        "AB_mass": {
          "n": 129,
          "miss": 70,
          "hit": 59,
          "precision": 54.26
        },
        "AB_outerST": {
          "n": 69,
          "miss": 46,
          "hit": 23,
          "precision": 66.67
        },
        "AB_mass_outerST": {
          "n": 59,
          "miss": 39,
          "hit": 20,
          "precision": 66.1
        }
      },
      "202601": {
        "all": {
          "n": 4123,
          "miss": 1903,
          "hit": 2220,
          "precision": 46.16
        },
        "AB": {
          "n": 218,
          "miss": 139,
          "hit": 79,
          "precision": 63.76
        },
        "AB_mass": {
          "n": 192,
          "miss": 118,
          "hit": 74,
          "precision": 61.46
        },
        "AB_outerST": {
          "n": 120,
          "miss": 77,
          "hit": 43,
          "precision": 64.17
        },
        "AB_mass_outerST": {
          "n": 105,
          "miss": 66,
          "hit": 39,
          "precision": 62.86
        }
      },
      "202602": {
        "all": {
          "n": 3367,
          "miss": 1535,
          "hit": 1832,
          "precision": 45.59
        },
        "AB": {
          "n": 160,
          "miss": 100,
          "hit": 60,
          "precision": 62.5
        },
        "AB_mass": {
          "n": 134,
          "miss": 82,
          "hit": 52,
          "precision": 61.19
        },
        "AB_outerST": {
          "n": 75,
          "miss": 45,
          "hit": 30,
          "precision": 60
        },
        "AB_mass_outerST": {
          "n": 64,
          "miss": 37,
          "hit": 27,
          "precision": 57.81
        }
      },
      "202603": {
        "all": {
          "n": 3792,
          "miss": 1697,
          "hit": 2095,
          "precision": 44.75
        },
        "AB": {
          "n": 168,
          "miss": 111,
          "hit": 57,
          "precision": 66.07
        },
        "AB_mass": {
          "n": 144,
          "miss": 95,
          "hit": 49,
          "precision": 65.97
        },
        "AB_outerST": {
          "n": 73,
          "miss": 52,
          "hit": 21,
          "precision": 71.23
        },
        "AB_mass_outerST": {
          "n": 64,
          "miss": 43,
          "hit": 21,
          "precision": 67.19
        }
      },
      "202604": {
        "all": {
          "n": 3532,
          "miss": 1584,
          "hit": 1948,
          "precision": 44.85
        },
        "AB": {
          "n": 179,
          "miss": 116,
          "hit": 63,
          "precision": 64.8
        },
        "AB_mass": {
          "n": 155,
          "miss": 103,
          "hit": 52,
          "precision": 66.45
        },
        "AB_outerST": {
          "n": 94,
          "miss": 64,
          "hit": 30,
          "precision": 68.09
        },
        "AB_mass_outerST": {
          "n": 83,
          "miss": 58,
          "hit": 25,
          "precision": 69.88
        }
      },
      "202605": {
        "all": {
          "n": 3765,
          "miss": 1713,
          "hit": 2052,
          "precision": 45.5
        },
        "AB": {
          "n": 193,
          "miss": 135,
          "hit": 58,
          "precision": 69.95
        },
        "AB_mass": {
          "n": 152,
          "miss": 108,
          "hit": 44,
          "precision": 71.05
        },
        "AB_outerST": {
          "n": 93,
          "miss": 73,
          "hit": 20,
          "precision": 78.49
        },
        "AB_mass_outerST": {
          "n": 78,
          "miss": 64,
          "hit": 14,
          "precision": 82.05
        }
      },
      "202606": {
        "all": {
          "n": 3538,
          "miss": 1574,
          "hit": 1964,
          "precision": 44.49
        },
        "AB": {
          "n": 165,
          "miss": 108,
          "hit": 57,
          "precision": 65.45
        },
        "AB_mass": {
          "n": 153,
          "miss": 103,
          "hit": 50,
          "precision": 67.32
        },
        "AB_outerST": {
          "n": 86,
          "miss": 65,
          "hit": 21,
          "precision": 75.58
        },
        "AB_mass_outerST": {
          "n": 78,
          "miss": 61,
          "hit": 17,
          "precision": 78.21
        }
      },
      "202607": {
        "all": {
          "n": 4162,
          "miss": 1933,
          "hit": 2229,
          "precision": 46.44
        },
        "AB": {
          "n": 226,
          "miss": 149,
          "hit": 77,
          "precision": 65.93
        },
        "AB_mass": {
          "n": 189,
          "miss": 122,
          "hit": 67,
          "precision": 64.55
        },
        "AB_outerST": {
          "n": 117,
          "miss": 75,
          "hit": 42,
          "precision": 64.1
        },
        "AB_mass_outerST": {
          "n": 101,
          "miss": 63,
          "hit": 38,
          "precision": 62.38
        }
      },
      "202608": {
        "all": {
          "n": 4119,
          "miss": 1857,
          "hit": 2262,
          "precision": 45.08
        },
        "AB": {
          "n": 214,
          "miss": 140,
          "hit": 74,
          "precision": 65.42
        },
        "AB_mass": {
          "n": 181,
          "miss": 120,
          "hit": 61,
          "precision": 66.3
        },
        "AB_outerST": {
          "n": 104,
          "miss": 76,
          "hit": 28,
          "precision": 73.08
        },
        "AB_mass_outerST": {
          "n": 90,
          "miss": 67,
          "hit": 23,
          "precision": 74.44
        }
      },
      "202609": {
        "all": {
          "n": 3841,
          "miss": 1714,
          "hit": 2127,
          "precision": 44.62
        },
        "AB": {
          "n": 212,
          "miss": 138,
          "hit": 74,
          "precision": 65.09
        },
        "AB_mass": {
          "n": 173,
          "miss": 111,
          "hit": 62,
          "precision": 64.16
        },
        "AB_outerST": {
          "n": 89,
          "miss": 58,
          "hit": 31,
          "precision": 65.17
        },
        "AB_mass_outerST": {
          "n": 71,
          "miss": 45,
          "hit": 26,
          "precision": 63.38
        }
      },
      "202610": {
        "all": {
          "n": 3806,
          "miss": 1765,
          "hit": 2041,
          "precision": 46.37
        },
        "AB": {
          "n": 165,
          "miss": 107,
          "hit": 58,
          "precision": 64.85
        },
        "AB_mass": {
          "n": 135,
          "miss": 84,
          "hit": 51,
          "precision": 62.22
        },
        "AB_outerST": {
          "n": 78,
          "miss": 51,
          "hit": 27,
          "precision": 65.38
        },
        "AB_mass_outerST": {
          "n": 66,
          "miss": 42,
          "hit": 24,
          "precision": 63.64
        }
      },
      "202611": {
        "all": {
          "n": 3479,
          "miss": 1591,
          "hit": 1888,
          "precision": 45.73
        },
        "AB": {
          "n": 211,
          "miss": 137,
          "hit": 74,
          "precision": 64.93
        },
        "AB_mass": {
          "n": 177,
          "miss": 115,
          "hit": 62,
          "precision": 64.97
        },
        "AB_outerST": {
          "n": 113,
          "miss": 77,
          "hit": 36,
          "precision": 68.14
        },
        "AB_mass_outerST": {
          "n": 102,
          "miss": 69,
          "hit": 33,
          "precision": 67.65
        }
      }
    },
    "nov_chronological_order_model": {
      "train": 41494,
      "test": {
        "all": {
          "n": 3479,
          "miss": 1630,
          "hit": 1849,
          "precision": 46.85
        },
        "AB": {
          "n": 223,
          "miss": 146,
          "hit": 77,
          "precision": 65.47
        },
        "AB_mass": {
          "n": 222,
          "miss": 146,
          "hit": 76,
          "precision": 65.77
        },
        "AB_outerST": {
          "n": 115,
          "miss": 81,
          "hit": 34,
          "precision": 70.43
        },
        "AB_mass_outerST": {
          "n": 115,
          "miss": 81,
          "hit": 34,
          "precision": 70.43
        }
      }
    }
  }
}
```
