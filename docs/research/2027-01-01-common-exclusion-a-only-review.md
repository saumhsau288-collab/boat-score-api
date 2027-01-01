# A-only common exclusion review — 2027-01-01 JST

A∩not B was 7/8 in Dec27–29 combined exact/relative evidence. Added prior Dec6–10 (442 training, 393 held out) and Dec11–15 (835 training, 424 held out); each order model trained only on preceding dates, existing thresholds unchanged. Dec16–26 previously examined with fixed 1259 training races. Dec27–29: 70 verified exact-ST rows plus 254 relative-ST invariant cases from earlier audit. All cohorts are retrospective and rule exploration may reuse them. Official ability snapshot timing is not proven historical, so not a prospective prediction result. Not current V4. Total 2225 races (includes 254 relative-ST cases). A-only 53/77 all-miss =68.83%, A∩B 92/121=76.03%. A-only 87.5% latest small sample is not stable. No hard exclusion enabled.

A1: >=2 omitted first-place boats with ability >= boat1 +5 and average ST no slower. A2: >=2 legacy risk flags and boat4 omitted, ability >= boat1+5, ST >=.02 quicker. A-only subgroup checks: A1 alone, A2 alone, both, boat1 rank>=4, only one predicted winning boat. No subgroup reliably supports 80%.

No prediction modifications, merge or deployment.

```json
{
  "periods": {
    "06–10": {
      "all": {
        "n": 393,
        "miss": 185
      },
      "Aonly": {
        "n": 12,
        "miss": 8
      },
      "A1_only": {
        "n": 8,
        "miss": 5
      },
      "A2_only": {
        "n": 3,
        "miss": 2
      },
      "A1_and_A2": {
        "n": 1,
        "miss": 1
      },
      "AB": {
        "n": 20,
        "miss": 18
      },
      "Bonly": {
        "n": 19,
        "miss": 9
      },
      "Aonly_rank1bottom3": {
        "n": 10,
        "miss": 6
      },
      "Aonly_head1": {
        "n": 0,
        "miss": 0
      }
    },
    "11–15": {
      "all": {
        "n": 424,
        "miss": 198
      },
      "Aonly": {
        "n": 11,
        "miss": 8
      },
      "A1_only": {
        "n": 5,
        "miss": 4
      },
      "A2_only": {
        "n": 6,
        "miss": 4
      },
      "A1_and_A2": {
        "n": 0,
        "miss": 0
      },
      "AB": {
        "n": 22,
        "miss": 14
      },
      "Bonly": {
        "n": 19,
        "miss": 11
      },
      "Aonly_rank1bottom3": {
        "n": 8,
        "miss": 5
      },
      "Aonly_head1": {
        "n": 2,
        "miss": 1
      }
    },
    "16–20": {
      "all": {
        "n": 454,
        "miss": 195
      },
      "Aonly": {
        "n": 17,
        "miss": 13
      },
      "A1_only": {
        "n": 12,
        "miss": 9
      },
      "A2_only": {
        "n": 5,
        "miss": 4
      },
      "A1_and_A2": {
        "n": 0,
        "miss": 0
      },
      "AB": {
        "n": 28,
        "miss": 25
      },
      "Bonly": {
        "n": 21,
        "miss": 10
      },
      "Aonly_rank1bottom3": {
        "n": 17,
        "miss": 13
      },
      "Aonly_head1": {
        "n": 0,
        "miss": 0
      }
    },
    "21–26": {
      "all": {
        "n": 630,
        "miss": 275
      },
      "Aonly": {
        "n": 29,
        "miss": 17
      },
      "A1_only": {
        "n": 15,
        "miss": 10
      },
      "A2_only": {
        "n": 11,
        "miss": 6
      },
      "A1_and_A2": {
        "n": 3,
        "miss": 1
      },
      "AB": {
        "n": 38,
        "miss": 28
      },
      "Bonly": {
        "n": 19,
        "miss": 13
      },
      "Aonly_rank1bottom3": {
        "n": 24,
        "miss": 15
      },
      "Aonly_head1": {
        "n": 3,
        "miss": 2
      }
    },
    "27–29 exact": {
      "all": {
        "n": 70,
        "miss": 30
      },
      "Aonly": {
        "n": 2,
        "miss": 2
      },
      "A1_only": {
        "n": 2,
        "miss": 2
      },
      "A2_only": {
        "n": 0,
        "miss": 0
      },
      "A1_and_A2": {
        "n": 0,
        "miss": 0
      },
      "AB": {
        "n": 2,
        "miss": 0
      },
      "Bonly": {
        "n": 2,
        "miss": 2
      },
      "Aonly_rank1bottom3": {
        "n": 2,
        "miss": 2
      },
      "Aonly_head1": {
        "n": 0,
        "miss": 0
      }
    },
    "27–29 relative": {
      "all": {
        "n": 254,
        "miss": 125
      },
      "Aonly": {
        "n": 6,
        "miss": 5
      },
      "A1_only": {
        "n": 3,
        "miss": 2
      },
      "A2_only": {
        "n": 2,
        "miss": 2
      },
      "A1_and_A2": {
        "n": 1,
        "miss": 1
      },
      "AB": {
        "n": 11,
        "miss": 7
      },
      "Bonly": {
        "n": 10,
        "miss": 7
      },
      "Aonly_rank1bottom3": {
        "n": 5,
        "miss": 4
      },
      "Aonly_head1": {
        "n": 0,
        "miss": 0
      }
    }
  },
  "total": {
    "all": {
      "n": 2225,
      "miss": 1008
    },
    "Aonly": {
      "n": 77,
      "miss": 53
    },
    "A1_only": {
      "n": 45,
      "miss": 32
    },
    "A2_only": {
      "n": 27,
      "miss": 18
    },
    "A1_and_A2": {
      "n": 5,
      "miss": 3
    },
    "AB": {
      "n": 121,
      "miss": 92
    },
    "Bonly": {
      "n": 90,
      "miss": 52
    },
    "Aonly_rank1bottom3": {
      "n": 66,
      "miss": 45
    },
    "Aonly_head1": {
      "n": 5,
      "miss": 3
    }
  }
}
```
