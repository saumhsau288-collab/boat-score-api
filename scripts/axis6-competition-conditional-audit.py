#!/usr/bin/env python3
"""Retrospective diagnostic: conditional finish distributions, not ticket replay."""
import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path

START, SPLIT, END = "20261201", "20261216", "20261225"
PRIOR = 30  # predeclared smoothing strength, not tuned on holdout
GROUPS = ("SG_3plus", "SG_2", "SG_1", "G1_observed", "G2_G3_observed",
          "other_observed", "unknown")


def observed_group(rows, day):
    prior = [r for r in rows if r.get("verified") is True and r["date"] < day]
    sg = len({r["meetingId"] for r in prior if r["grade"] == "SG" and r.get("meetingId")})
    if sg:
        return "SG_3plus" if sg >= 3 else "SG_2" if sg == 2 else "SG_1"
    grades = {r["grade"] for r in prior}
    if grades & {"PG1", "G1"}:
        return "G1_observed"
    if grades & {"G2", "G3"}:
        return "G2_G3_observed"
    return "other_observed" if prior else "unknown"


def clean(rows, grade):
    return (len(rows) == 6 and len({r["id"] for r in rows}) == 6
            and {r["finish"] for r in rows} == set(range(1, 7))
            and len({r["date"] for r in rows}) == 1
            and all(r["grade"] == grade and r.get("verified") is True
                    and r.get("resultStatus") == str(r["finish"]).zfill(2)
                    and isinstance(r["ability"], (int, float))
                    and math.isfinite(r["ability"]) for r in rows))


def count(rows):
    out = {"starts": len(rows), "racers": len({r["id"] for r in rows})}
    for place in (1, 2, 3):
        out[f"finish{place}"] = sum(r["finish"] == place for r in rows)
    n = out["nonFirst"] = out["starts"] - out["finish1"]
    for key, hits in (("second", out["finish2"]), ("third", out["finish3"]),
                      ("secondOrThird", out["finish2"] + out["finish3"])):
        out[key+"GivenNotFirst"] = hits / n if n else None
    return out


def features(r, race):
    opponents = [o["ability"] for o in race if o["id"] != r["id"]]
    delta = r["ability"] - max(opponents)
    gap = (">=10" if delta >= 10 else "5_to_9" if delta >= 5 else "0_to_4" if delta >= 0
           else "-4_to_-1" if delta >= -4 else "-9_to_-5" if delta >= -9 else "<-9")
    return int(r["ability"] // 5) * 5, sum(a > r["ability"] for a in opponents)+1, gap


def audit(index):
    histories = {id_: p.get("competitionHistory", {}).get("rows", [])
                 for id_, p in index["racers"].items()}
    races = defaultdict(list)
    for id_, p in index["racers"].items():
        for row in histories[id_]:
            races[row["raceId"]].append({**row, "id": id_, "ability": p.get("ability")})
    general, sg_boats = [], []
    general_race_days = Counter()
    for race in races.values():
        day = race[0]["date"]
        if clean(race, "SG") and {r.get("boat") for r in race} == set(range(1, 7)):
            sg_boats.extend(race)
        if not (START <= day <= END and clean(race, "GENERAL")):
            continue
        general_race_days[day] += 1
        for r in race:
            general.append({**r, "group": observed_group(histories[r["id"]], day),
                            "features": features(r, race)})
    if not general:
        raise ValueError("no clean general races")
    train = [r for r in general if r["date"] < SPLIT and r["finish"] != 1]
    test = [r for r in general if r["date"] >= SPLIT and r["finish"] != 1]
    if not train or not test:
        raise ValueError("empty chronological split")
    # 3-class probability: second, third, other. All predictors are from before race.
    def label(r):
        return 0 if r["finish"] == 2 else 1 if r["finish"] == 3 else 2

    tables = [defaultdict(Counter) for _ in range(4)]
    for r in train:
        band, rank, gap = r["features"]
        for table, key in zip(tables, [(), (band,), (band, rank, gap),
                                        (r["group"], band, rank, gap)]):
            table[key][label(r)] += 1

    def smooth(counts, prior, strength):
        denom = sum(counts.values()) + strength
        return [(counts[c] + strength*prior[c])/denom for c in range(3)]

    def probs(r):
        band, rank, gap = r["features"]
        p = smooth(tables[0][()], [1/3]*3, PRIOR)
        p = smooth(tables[1][(band,)], p, PRIOR)
        base = smooth(tables[2][(band, rank, gap)], p, PRIOR)
        augmented = smooth(tables[3][(r["group"], band, rank, gap)], base, PRIOR)
        return base, augmented

    def score(rows):
        n = len(rows)
        if not n:
            return None
        values = [[0.0]*3 for _ in range(2)]
        support = 0
        for r in rows:
            y = label(r)
            support += int(sum(tables[3][(r["group"], *r["features"])].values()) >= 10)
            for i,p in enumerate(probs(r)):
                # multiclass Brier, log loss, and conditional top-3 binary Brier
                values[i][0] += sum((p[k] - (k == y))**2 for k in range(3))
                values[i][1] -= math.log(p[y])
                values[i][2] += (p[0]+p[1] - (y < 2))**2
        keys = ("brier3", "logLoss3", "brierSecondOrThird")
        return {"n": n, "racers": len({r["id"] for r in rows}), "groupCellTrainN10": support,
                "baseline": dict(zip(keys, (x/n for x in values[0]))),
                "augmented": dict(zip(keys, (x/n for x in values[1])))}

    # Descriptive, same ability band / opponent rank / gap comparison.
    # Report support and group-weighted comparison; no significance claim.
    cells = defaultdict(list)
    for r in general:
        if r["finish"] != 1:
            cells[r["features"]].append(r)
    matched = []
    for group in GROUPS[:4]:
        for f, rows in sorted(cells.items()):
            a = [r for r in rows if r["group"] == group]
            b = [r for r in rows if r["group"] == "other_observed"]
            if a and len(b) >= 10:
                matched.append({"group": group, "abilityBandStart": f[0],
                                "rank": f[1], "strongestOpponentGap": f[2],
                                "groupStats": count(a), "otherStats": count(b)})
    matched_summary = {}
    for group in GROUPS[:4]:
        sub = [r for r in matched if r["group"] == group]
        n = sum(r["groupStats"]["nonFirst"] for r in sub)
        matched_summary[group] = {
            "matchedNonFirst": n,
            "allNonFirst": sum(r["group"] == group for r in general if r["finish"] != 1),
            "matchedCells": len(sub),
            "groupTop3GivenNotFirst": sum(r["groupStats"]["finish2"]+r["groupStats"]["finish3"] for r in sub)/n if n else None,
            "weightedOtherTop3GivenNotFirst": sum(r["groupStats"]["nonFirst"]*r["otherStats"]["secondOrThirdGivenNotFirst"] for r in sub)/n if n else None,
        }
    return {
        "scope": "selected six SG events plus December combined history; group means observed, not exhaustive",
        "chronology": "reconstructed race-date history; source was retrieved later; not a historical live forecast",
        "split": {"train": [START, "20261215"], "test": [SPLIT, END], "priorStrength": PRIOR,
                  "exploratory": True},
        "generalRaces": sum(general_race_days.values()),
        "trainRaces": sum(n for d,n in general_race_days.items() if d < SPLIT),
        "testRaces": sum(n for d,n in general_race_days.items() if d >= SPLIT),
        "generalGroups": {g: count([r for r in general if r["group"] == g]) for g in GROUPS},
        "matchedSummary": matched_summary, "matchedCells": matched,
        "holdout": {"all": score(test), "groups": {g: score([r for r in test if r["group"] == g]) for g in GROUPS}},
        "sgBoatOnly": {"cleanRaces": len(sg_boats)//6, "boatStats": {str(b): count([r for r in sg_boats if r["boat"] == b]) for b in range(1,7)}},
        "limits": ["no general-race boat or actual course feature", "conditional on observed non-win; not a race-level hit rate",
                   "same racers may occur repeatedly; descriptive matching not independent inference", "no production prediction changes"]
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("index", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    report = audit(json.loads(args.index.read_text()))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n")
    print(json.dumps({k: v for k,v in report.items() if k != "matchedCells"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
