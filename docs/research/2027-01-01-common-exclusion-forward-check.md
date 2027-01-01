# Common exclusion v2 — later-date audit

2027-01-01 JST. Same frozen training model and thresholds as original 1,084-race replay. Dates Dec27–29, 468 archived result rows, 324 usable. 70 exact saved morning ST rows (Dec27 shadow-input, six racer IDs and ability joined), 254 using archived adjacent ST differences plus linked-racer-profiles.json identities, retained only where all feasible hundredth-second anchors produce identical model candidates and filter verdict. 144 excluded (82 anchor ambiguities, 33 imputed ST, 29 identity unavailable). This is retrospective research, not current live V4 and not proof of actual forecast timing. Combined numbers are an exploratory sensitivity check, not an exact-ST-only validation.

Exact 70: 40 hits, 30 misses; A∩B flagged 2, both hit. Relative-only 254: 129 hits, 125 misses; intersection 11, 7 misses, 4 hits. Combined 324: 169 hits, 155 misses; intersection 13, 7 misses, 6 hits (53.85%); retained 163/311=52.41% vs 169/324=52.16%. A alone 14/21 misses; B alone 16/25; single 2/8. A-only (A and not B) 7/8 misses, exploratory tiny sample; do not adopt based on this. Do not enable hard exclusion. No deployment.

Data source: archived 20261227 shadow-input.json; AXIS6_all_race_research_data_20270101.zip recent_research_full.json; linked-racer-profiles.json from artifact 18154072979; frozen official ability module and Dec1–15 training from payout-joined.json. All exact ST and relative reconstruction cohorts separately reported.

## Per-date and per-method counts

```json
{
  "stats": {
    "exact:all": {
      "n": 70,
      "hit": 40,
      "miss": 30
    },
    "exact:A": {
      "n": 4,
      "hit": 2,
      "miss": 2
    },
    "20261227 exact:all": {
      "n": 70,
      "hit": 40,
      "miss": 30
    },
    "20261227 exact:A": {
      "n": 4,
      "hit": 2,
      "miss": 2
    },
    "relative invariant:all": {
      "n": 254,
      "hit": 129,
      "miss": 125
    },
    "20261227 relative:all": {
      "n": 45,
      "hit": 25,
      "miss": 20
    },
    "relative invariant:intersection": {
      "n": 11,
      "hit": 4,
      "miss": 7
    },
    "relative invariant:base": {
      "n": 6,
      "hit": 4,
      "miss": 2
    },
    "relative invariant:A": {
      "n": 17,
      "hit": 5,
      "miss": 12
    },
    "relative invariant:B": {
      "n": 21,
      "hit": 7,
      "miss": 14
    },
    "20261227 relative:intersection": {
      "n": 4,
      "hit": 1,
      "miss": 3
    },
    "20261227 relative:base": {
      "n": 3,
      "hit": 1,
      "miss": 2
    },
    "20261227 relative:A": {
      "n": 5,
      "hit": 1,
      "miss": 4
    },
    "20261227 relative:B": {
      "n": 8,
      "hit": 3,
      "miss": 5
    },
    "exact:B": {
      "n": 4,
      "hit": 2,
      "miss": 2
    },
    "20261227 exact:B": {
      "n": 4,
      "hit": 2,
      "miss": 2
    },
    "exact:intersection": {
      "n": 2,
      "hit": 2,
      "miss": 0
    },
    "exact:base": {
      "n": 2,
      "hit": 2,
      "miss": 0
    },
    "20261227 exact:intersection": {
      "n": 2,
      "hit": 2,
      "miss": 0
    },
    "20261227 exact:base": {
      "n": 2,
      "hit": 2,
      "miss": 0
    },
    "20261228 relative:all": {
      "n": 99,
      "hit": 51,
      "miss": 48
    },
    "20261228 relative:A": {
      "n": 5,
      "hit": 0,
      "miss": 5
    },
    "20261228 relative:B": {
      "n": 7,
      "hit": 1,
      "miss": 6
    },
    "20261228 relative:intersection": {
      "n": 3,
      "hit": 0,
      "miss": 3
    },
    "20261229 relative:all": {
      "n": 110,
      "hit": 53,
      "miss": 57
    },
    "20261229 relative:B": {
      "n": 6,
      "hit": 3,
      "miss": 3
    },
    "20261229 relative:intersection": {
      "n": 4,
      "hit": 3,
      "miss": 1
    },
    "20261229 relative:base": {
      "n": 3,
      "hit": 3,
      "miss": 0
    },
    "20261229 relative:A": {
      "n": 7,
      "hit": 4,
      "miss": 3
    }
  },
  "excluded": {
    "20261227:ambiguous boundary": 17,
    "20261227:no identity": 12,
    "20261228:ambiguous boundary": 30,
    "20261228:imputed": 13,
    "20261228:no identity": 5,
    "20261229:ambiguous boundary": 35,
    "20261229:imputed": 20,
    "20261229:no identity": 12
  },
  "flagged": [
    {
      "id": "20261227:04:2",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261227:08:10",
      "source": "exact",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261227:10:8",
      "source": "relative invariant",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261227:10:10",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": false
    },
    {
      "id": "20261227:13:5",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261227:15:10",
      "source": "exact",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261228:07:3",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": false
    },
    {
      "id": "20261228:16:3",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": false
    },
    {
      "id": "20261228:16:4",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": false
    },
    {
      "id": "20261229:05:2",
      "source": "relative invariant",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261229:06:12",
      "source": "relative invariant",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261229:07:8",
      "source": "relative invariant",
      "hit": true,
      "A": true,
      "B": true,
      "base": true
    },
    {
      "id": "20261229:14:10",
      "source": "relative invariant",
      "hit": false,
      "A": true,
      "B": true,
      "base": false
    }
  ]
}
```
