# Saved V4 category head-distribution audit — 2027-01-01 JST

Sources: local archived fusion-display-report.json e0.zip and today-display-st-fallback.json e3.zip. All 85 matched Dec29 records have identical saved current tickets, actual, payout and hit across artifacts. Dec28 13 matched records also included, different policy. Current means saved historical display tickets only, not generated role alternatives. Missing/excluded are not counted. Not all races, only matched selected entries; later production state not established.

Dec29 morning: main n7 head1 68/70 tickets, V4 hole n17 163/170, V4 rough n17 131/170. V4 rough only 35/170 tickets satisfy its own scenario predicate (winner !=1 AND (1 omitted OR >=2 outer boats)). Actual outcome satisfies rough scenario 4/17; one such hit. 11/17 selected rough races actually won by boat1; 5 total hits (four with boat1 winner). Before: rough 124/160 head1, 31/160 scenario tickets; actual rough scenario 3/16 and zero such hits. Hole h predicate allows boat1 winner with outer podium: 149/170 scenario tickets and 16/17 actual scenario. Hole first-place concentration is not automatically incompatible with its implemented definition. One matched cross-category pair morning and before, 7/10 common tickets, sample too small.

Source branch fix-boat-score-2-syntax-20261115 scripts/axis6-fit-live.mjs blob d8278b36156290ea03c5d9ebe706dd5eb2f83d6e, lines 70–78,126–127: scenario predicate controls selection score; exact and adaptive candidate arrays computed with list(exact) / list(union?attack:base) without predicate; strict variant already exists as list(base,fn), but not passed for selected hole/rough. Thus selection and tickets are not fully aligned. No code change/deployment. Need compare all-race strict generation and strict selection vs existing, not simply hard-filter rough tickets on existing poorly matched selected cohorts.

```json
{
  "sources": [
    {
      "date": "20261221",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261222",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261223",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261224",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261225",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261226",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261227",
      "policy": null,
      "savedAt": null,
      "groups": {},
      "batchGroups": {}
    },
    {
      "date": "20261228",
      "policy": "axis6_legacy_main_hole_new_rough_independent_v2",
      "savedAt": "2026-12-28T00:10:08.652Z",
      "groups": {
        "main": 8,
        "hole": 6,
        "rough": 0
      },
      "batchGroups": {}
    },
    {
      "date": "20261229",
      "policy": "axis6_fit_threshold_v4",
      "savedAt": "2026-12-28T20:42:40.811Z",
      "groups": {
        "main": 7,
        "hole": 1,
        "rough": 0,
        "v4hole": 20,
        "v4rough": 20,
        "ichigeki": 2
      },
      "batchGroups": {
        "main": 7,
        "hole": 1,
        "v4hole": 18,
        "v4rough": 18,
        "ichigeki": 2
      }
    }
  ],
  "coverage": [
    {
      "date": "20261228",
      "phase": "morning",
      "category": "main",
      "selected": 8,
      "settled": 8,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 8,
      "imputed": 0
    },
    {
      "date": "20261228",
      "phase": "morning",
      "category": "hole",
      "selected": 6,
      "settled": 5,
      "excluded": 1,
      "pending": 0,
      "missing": 0,
      "matched": 5,
      "imputed": 1
    },
    {
      "date": "20261229",
      "phase": "morning",
      "category": "main",
      "selected": 7,
      "settled": 7,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 7,
      "imputed": 0
    },
    {
      "date": "20261229",
      "phase": "before",
      "category": "main",
      "selected": 7,
      "settled": 7,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 7,
      "imputed": 0
    },
    {
      "date": "20261229",
      "phase": "morning",
      "category": "hole",
      "selected": 1,
      "settled": 1,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 1,
      "imputed": 0
    },
    {
      "date": "20261229",
      "phase": "before",
      "category": "hole",
      "selected": 1,
      "settled": 1,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 1,
      "imputed": 0
    },
    {
      "date": "20261229",
      "phase": "morning",
      "category": "v4hole",
      "selected": 20,
      "settled": 19,
      "excluded": 1,
      "pending": 0,
      "missing": 2,
      "matched": 17,
      "imputed": 4
    },
    {
      "date": "20261229",
      "phase": "before",
      "category": "v4hole",
      "selected": 18,
      "settled": 17,
      "excluded": 1,
      "pending": 0,
      "missing": 2,
      "matched": 15,
      "imputed": 4
    },
    {
      "date": "20261229",
      "phase": "morning",
      "category": "v4rough",
      "selected": 20,
      "settled": 17,
      "excluded": 3,
      "pending": 0,
      "missing": 0,
      "matched": 17,
      "imputed": 2
    },
    {
      "date": "20261229",
      "phase": "before",
      "category": "v4rough",
      "selected": 18,
      "settled": 16,
      "excluded": 2,
      "pending": 0,
      "missing": 0,
      "matched": 16,
      "imputed": 2
    },
    {
      "date": "20261229",
      "phase": "morning",
      "category": "ichigeki",
      "selected": 2,
      "settled": 2,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 2,
      "imputed": 1
    },
    {
      "date": "20261229",
      "phase": "before",
      "category": "ichigeki",
      "selected": 2,
      "settled": 2,
      "excluded": 0,
      "pending": 0,
      "missing": 0,
      "matched": 2,
      "imputed": 1
    }
  ],
  "groups": {
    "20261228:morning:main": {
      "n": 8,
      "hit": 7,
      "winnerCovered": 8,
      "onlyHead1": 5,
      "head1Included": 8,
      "outerHeadIncluded": 0,
      "headCount": 11,
      "outerActual": 0,
      "outerActualCovered": 0,
      "headCountAvg": 1.38,
      "head1TicketPct": 95,
      "hitRate": 87.5,
      "winnerCoveredRate": 100,
      "headTickets": {
        "1": 76,
        "2": 4
      },
      "actualWinners": {
        "1": 8
      },
      "hitByWinner": {
        "1": 7
      }
    },
    "20261228:morning:hole": {
      "n": 5,
      "hit": 1,
      "winnerCovered": 3,
      "onlyHead1": 3,
      "head1Included": 5,
      "outerHeadIncluded": 2,
      "headCount": 7,
      "outerActual": 2,
      "outerActualCovered": 1,
      "headCountAvg": 1.4,
      "head1TicketPct": 92,
      "hitRate": 20,
      "winnerCoveredRate": 60,
      "headTickets": {
        "1": 46,
        "5": 1,
        "6": 3
      },
      "actualWinners": {
        "1": 2,
        "3": 1,
        "4": 1,
        "5": 1
      },
      "hitByWinner": {
        "1": 1,
        "3": 0,
        "4": 0,
        "5": 0
      }
    },
    "20261229:morning:main": {
      "n": 7,
      "hit": 4,
      "winnerCovered": 7,
      "onlyHead1": 5,
      "head1Included": 7,
      "outerHeadIncluded": 0,
      "headCount": 9,
      "outerActual": 0,
      "outerActualCovered": 0,
      "headCountAvg": 1.29,
      "head1TicketPct": 97.1,
      "hitRate": 57.1,
      "winnerCoveredRate": 100,
      "headTickets": {
        "1": 68,
        "2": 2
      },
      "actualWinners": {
        "1": 6,
        "2": 1
      },
      "hitByWinner": {
        "1": 4,
        "2": 0
      }
    },
    "20261229:before:main": {
      "n": 7,
      "hit": 5,
      "winnerCovered": 7,
      "onlyHead1": 6,
      "head1Included": 7,
      "outerHeadIncluded": 0,
      "headCount": 8,
      "outerActual": 0,
      "outerActualCovered": 0,
      "headCountAvg": 1.14,
      "head1TicketPct": 98.6,
      "hitRate": 71.4,
      "winnerCoveredRate": 100,
      "headTickets": {
        "1": 69,
        "2": 1
      },
      "actualWinners": {
        "1": 6,
        "2": 1
      },
      "hitByWinner": {
        "1": 5,
        "2": 0
      }
    },
    "20261229:morning:hole": {
      "n": 1,
      "hit": 0,
      "winnerCovered": 1,
      "onlyHead1": 0,
      "head1Included": 1,
      "outerHeadIncluded": 1,
      "headCount": 2,
      "outerActual": 1,
      "outerActualCovered": 1,
      "headCountAvg": 2,
      "head1TicketPct": 90,
      "hitRate": 0,
      "winnerCoveredRate": 100,
      "headTickets": {
        "1": 9,
        "5": 1
      },
      "actualWinners": {
        "5": 1
      },
      "hitByWinner": {
        "5": 0
      }
    },
    "20261229:before:hole": {
      "n": 1,
      "hit": 0,
      "winnerCovered": 1,
      "onlyHead1": 0,
      "head1Included": 1,
      "outerHeadIncluded": 1,
      "headCount": 2,
      "outerActual": 1,
      "outerActualCovered": 1,
      "headCountAvg": 2,
      "head1TicketPct": 90,
      "hitRate": 0,
      "winnerCoveredRate": 100,
      "headTickets": {
        "1": 9,
        "5": 1
      },
      "actualWinners": {
        "5": 1
      },
      "hitByWinner": {
        "5": 0
      }
    },
    "20261229:morning:v4hole": {
      "n": 17,
      "hit": 10,
      "winnerCovered": 15,
      "onlyHead1": 12,
      "head1Included": 17,
      "outerHeadIncluded": 3,
      "headCount": 23,
      "outerActual": 2,
      "outerActualCovered": 0,
      "headCountAvg": 1.35,
      "head1TicketPct": 95.9,
      "hitRate": 58.8,
      "winnerCoveredRate": 88.2,
      "headTickets": {
        "1": 163,
        "2": 2,
        "3": 1,
        "4": 4
      },
      "actualWinners": {
        "1": 15,
        "4": 1,
        "6": 1
      },
      "hitByWinner": {
        "1": 10,
        "4": 0,
        "6": 0
      }
    },
    "20261229:before:v4hole": {
      "n": 15,
      "hit": 8,
      "winnerCovered": 13,
      "onlyHead1": 10,
      "head1Included": 15,
      "outerHeadIncluded": 3,
      "headCount": 21,
      "outerActual": 2,
      "outerActualCovered": 0,
      "headCountAvg": 1.4,
      "head1TicketPct": 95.3,
      "hitRate": 53.3,
      "winnerCoveredRate": 86.7,
      "headTickets": {
        "1": 143,
        "2": 2,
        "3": 1,
        "4": 4
      },
      "actualWinners": {
        "1": 13,
        "4": 1,
        "6": 1
      },
      "hitByWinner": {
        "1": 8,
        "4": 0,
        "6": 0
      }
    },
    "20261229:morning:v4rough": {
      "n": 17,
      "hit": 5,
      "winnerCovered": 13,
      "onlyHead1": 5,
      "head1Included": 17,
      "outerHeadIncluded": 3,
      "headCount": 35,
      "outerActual": 2,
      "outerActualCovered": 0,
      "headCountAvg": 2.06,
      "head1TicketPct": 77.1,
      "hitRate": 29.4,
      "winnerCoveredRate": 76.5,
      "headTickets": {
        "1": 131,
        "2": 6,
        "3": 28,
        "4": 5
      },
      "actualWinners": {
        "1": 11,
        "2": 3,
        "3": 1,
        "4": 2
      },
      "hitByWinner": {
        "1": 4,
        "2": 1,
        "3": 0,
        "4": 0
      }
    },
    "20261229:before:v4rough": {
      "n": 16,
      "hit": 4,
      "winnerCovered": 12,
      "onlyHead1": 5,
      "head1Included": 16,
      "outerHeadIncluded": 2,
      "headCount": 31,
      "outerActual": 2,
      "outerActualCovered": 0,
      "headCountAvg": 1.94,
      "head1TicketPct": 77.5,
      "hitRate": 25,
      "winnerCoveredRate": 75,
      "headTickets": {
        "1": 124,
        "2": 5,
        "3": 29,
        "4": 2
      },
      "actualWinners": {
        "1": 11,
        "2": 2,
        "3": 1,
        "4": 2
      },
      "hitByWinner": {
        "1": 4,
        "2": 0,
        "3": 0,
        "4": 0
      }
    },
    "20261229:morning:ichigeki": {
      "n": 2,
      "hit": 0,
      "winnerCovered": 0,
      "onlyHead1": 0,
      "head1Included": 0,
      "outerHeadIncluded": 1,
      "headCount": 4,
      "outerActual": 0,
      "outerActualCovered": 0,
      "headCountAvg": 2,
      "head1TicketPct": 0,
      "hitRate": 0,
      "winnerCoveredRate": 0,
      "headTickets": {
        "2": 1,
        "3": 15,
        "4": 4
      },
      "actualWinners": {
        "1": 2
      },
      "hitByWinner": {
        "1": 0
      }
    },
    "20261229:before:ichigeki": {
      "n": 2,
      "hit": 0,
      "winnerCovered": 0,
      "onlyHead1": 0,
      "head1Included": 0,
      "outerHeadIncluded": 1,
      "headCount": 4,
      "outerActual": 0,
      "outerActualCovered": 0,
      "headCountAvg": 2,
      "head1TicketPct": 0,
      "hitRate": 0,
      "winnerCoveredRate": 0,
      "headTickets": {
        "2": 2,
        "3": 14,
        "4": 4
      },
      "actualWinners": {
        "1": 2
      },
      "hitByWinner": {
        "1": 0
      }
    }
  },
  "overlap": {
    "morning": {
      "sharedRaces": 1,
      "pairs": 1,
      "identicalHeadSets": 0,
      "identicalOrderSets": 0,
      "averageCommonTickets": 7,
      "bothHit": 0,
      "anyHit": 1,
      "detail": [
        {
          "categories": [
            "v4hole",
            "v4rough"
          ],
          "venue": 22,
          "race": 7,
          "heads1": [
            1,
            4
          ],
          "heads2": [
            1
          ],
          "sameTickets": 7,
          "hit1": false,
          "hit2": true
        }
      ]
    },
    "before": {
      "sharedRaces": 1,
      "pairs": 1,
      "identicalHeadSets": 0,
      "identicalOrderSets": 0,
      "averageCommonTickets": 7,
      "bothHit": 0,
      "anyHit": 1,
      "detail": [
        {
          "categories": [
            "v4hole",
            "v4rough"
          ],
          "venue": 22,
          "race": 7,
          "heads1": [
            1,
            4
          ],
          "heads2": [
            1
          ],
          "sameTickets": 7,
          "hit1": false,
          "hit2": true
        }
      ]
    }
  }
}
```
