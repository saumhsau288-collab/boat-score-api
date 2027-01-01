# Normalized order-score mass and common exclusion refinement — 2027-01-01 JST

All 120 orders scored with historical main/hole/rough role models using only input ability/ST. Normalize positive score mass; not calibrated actual probabilities. Model training through preceding cutoff (Dec5, Dec10 or Dec15); retrospective 817 discovery, 1084 validation, 70 exact later and 254 relative-ST invariant later. Frozen ability availability at historical start not proven. Relative ST checked across every feasible anchor context; ambiguous prediction flags are unknown. No current V4 validation and no deployment. Disjoint outcome causes: winner missing (514), winner present with correct unordered trio but order wrong (334), other miss (160), hit (1217). Among misses original unordered trio correct includes winner-missing overlaps; the 334 count uses winner-present restriction.

A∩B refinement: among 15 score-mass features and both threshold directions, select greatest early support at >=80% misses and >=15 flags. Chosen rough highest normalized order score <=0.0322580536740442 (not a probability). Counts 32/40 early, 47/55 validation, 0/2 later exact, 5/8 later relative. Combined 84/105=80.0%, later 5/10=50.0%. Strong historical aggregate but not stable. Keep shadow only.
```json
{
  "risk": {
    "counts": {
      "early": {
        "order": 144,
        "hit": 434,
        "other": 67,
        "winner": 172
      },
      "validation": {
        "winner": 264,
        "hit": 614,
        "other": 64,
        "order": 142
      },
      "later_exact": {
        "winner": 15,
        "hit": 40,
        "order": 12,
        "other": 3
      },
      "later_relative": {
        "hit": 129,
        "winner": 63,
        "other": 26,
        "order": 36
      }
    },
    "tests": {
      "winner/main_winner_risk": {
        "threshold": 0.1982149219256994,
        "results": {
          "early": {
            "n": 217,
            "miss": 112,
            "target": 76,
            "missRate": 51.6,
            "targetRate": 35,
            "unknown": 0,
            "auc": 0.65,
            "labels": {
              "order": 26,
              "hit": 105,
              "other": 10,
              "winner": 76
            }
          },
          "validation": {
            "n": 209,
            "miss": 109,
            "target": 80,
            "missRate": 52.2,
            "targetRate": 38.3,
            "unknown": 0,
            "auc": 0.626,
            "labels": {
              "hit": 100,
              "winner": 80,
              "other": 12,
              "order": 17
            }
          },
          "later_exact": {
            "n": 12,
            "miss": 4,
            "target": 2,
            "missRate": 33.3,
            "targetRate": 16.7,
            "unknown": 0,
            "auc": 0.589,
            "labels": {
              "hit": 8,
              "winner": 2,
              "order": 2
            }
          },
          "later_relative": {
            "n": 45,
            "miss": 19,
            "target": 14,
            "missRate": 42.2,
            "targetRate": 31.1,
            "unknown": 0,
            "auc": null,
            "labels": {
              "hit": 26,
              "winner": 14,
              "other": 3,
              "order": 2
            }
          }
        }
      },
      "winner/multivariate": {
        "threshold": 0.26002185743595646,
        "results": {
          "early": {
            "n": 237,
            "miss": 117,
            "target": 83,
            "missRate": 49.4,
            "targetRate": 35,
            "unknown": 0,
            "auc": 0.695,
            "labels": {
              "order": 23,
              "hit": 120,
              "other": 11,
              "winner": 83
            }
          },
          "validation": {
            "n": 275,
            "miss": 114,
            "target": 85,
            "missRate": 41.5,
            "targetRate": 30.9,
            "unknown": 0,
            "auc": 0.603,
            "labels": {
              "winner": 85,
              "hit": 161,
              "other": 12,
              "order": 17
            }
          },
          "later_exact": {
            "n": 17,
            "miss": 6,
            "target": 3,
            "missRate": 35.3,
            "targetRate": 17.6,
            "unknown": 0,
            "auc": 0.524,
            "labels": {
              "winner": 3,
              "hit": 11,
              "order": 3
            }
          },
          "later_relative": {
            "n": 53,
            "miss": 23,
            "target": 15,
            "missRate": 43.4,
            "targetRate": 28.3,
            "unknown": 0,
            "auc": null,
            "labels": {
              "hit": 30,
              "winner": 15,
              "other": 5,
              "order": 3
            }
          }
        }
      },
      "order/main_order_only_risk": {
        "threshold": null,
        "earlyAUC": 0.6422837213141819
      },
      "order/multivariate": {
        "threshold": 0.23593941601784701,
        "results": {
          "early": {
            "n": 174,
            "miss": 100,
            "target": 61,
            "missRate": 57.5,
            "targetRate": 35.1,
            "unknown": 0,
            "auc": 0.698,
            "labels": {
              "hit": 74,
              "order": 61,
              "winner": 19,
              "other": 20
            }
          },
          "validation": {
            "n": 203,
            "miss": 105,
            "target": 52,
            "missRate": 51.7,
            "targetRate": 25.6,
            "unknown": 0,
            "auc": 0.692,
            "labels": {
              "hit": 98,
              "other": 22,
              "order": 52,
              "winner": 31
            }
          },
          "later_exact": {
            "n": 14,
            "miss": 6,
            "target": 5,
            "missRate": 42.9,
            "targetRate": 35.7,
            "unknown": 0,
            "auc": 0.659,
            "labels": {
              "hit": 8,
              "order": 5,
              "winner": 1
            }
          },
          "later_relative": {
            "n": 54,
            "miss": 30,
            "target": 11,
            "missRate": 55.6,
            "targetRate": 20.4,
            "unknown": 0,
            "auc": null,
            "labels": {
              "winner": 11,
              "hit": 24,
              "order": 11,
              "other": 8
            }
          }
        }
      },
      "miss/main_miss_risk": {
        "threshold": null,
        "earlyAUC": 0.5777093284884071
      },
      "miss/multivariate": {
        "threshold": 0.5949650154079252,
        "results": {
          "early": {
            "n": 60,
            "miss": 42,
            "target": 42,
            "missRate": 70,
            "targetRate": 70,
            "unknown": 0,
            "auc": 0.615,
            "labels": {
              "hit": 18,
              "winner": 19,
              "order": 16,
              "other": 7
            }
          },
          "validation": {
            "n": 79,
            "miss": 45,
            "target": 45,
            "missRate": 57,
            "targetRate": 57,
            "unknown": 0,
            "auc": 0.587,
            "labels": {
              "other": 10,
              "order": 13,
              "winner": 22,
              "hit": 34
            }
          },
          "later_exact": {
            "n": 2,
            "miss": 1,
            "target": 1,
            "missRate": 50,
            "targetRate": 50,
            "unknown": 0,
            "auc": 0.632,
            "labels": {
              "order": 1,
              "hit": 1
            }
          },
          "later_relative": {
            "n": 13,
            "miss": 8,
            "target": 8,
            "missRate": 61.5,
            "targetRate": 61.5,
            "unknown": 0,
            "auc": null,
            "labels": {
              "order": 4,
              "winner": 2,
              "other": 2,
              "hit": 5
            }
          }
        }
      }
    }
  },
  "refinement": {
    "rule": "rough_top1",
    "direction": -1,
    "threshold": -0.0322580536740442,
    "discoveryCandidates": 159,
    "results": {
      "early": {
        "n": 40,
        "miss": 32,
        "precision": 80,
        "unknown": 0
      },
      "validation": {
        "n": 55,
        "miss": 47,
        "precision": 85.5,
        "unknown": 0
      },
      "later_exact": {
        "n": 2,
        "miss": 0,
        "precision": 0,
        "unknown": 0
      },
      "later_relative": {
        "n": 8,
        "miss": 5,
        "precision": 62.5,
        "unknown": 0
      }
    }
  }
}
```
