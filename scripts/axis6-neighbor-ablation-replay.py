"""Retrospective ability-only neighbor ablation; never a production prediction.
Usage: python3 scripts/axis6-neighbor-ablation-replay.py joined/matched.json report.json
"""
import itertools
import json
import math
import sys
from collections import Counter, defaultdict

ORDERS = list(itertools.permutations(range(6), 3))
ALL = (4, 5, 6)
# Freeze strengths from the earlier window of extended replay (1.0, 1.5).
MODES = {
    "baseline": ("both", (), (0, 0, 0)),
    "both_all": ("both", ALL, (0, 1, 1.5)),
    "inner_all": ("inner", ALL, (0, 1, 1.5)),
    "outer_all": ("outer", (4, 5), (0, 1, 1.5)),
    "both_2nd_only": ("both", ALL, (0, 1, 0)),
    "both_3rd_only": ("both", ALL, (0, 0, 1.5)),
}
for side in ("both", "inner", "outer"):
    for boat in ALL:
        if side != "outer" or boat != 6:
            MODES[f"{side}_{boat}"] = (side, (boat,), (0, 1, 1.5))

def gap(x):
    return "none" if x is None else "strong" if x >= 5 else "weak" if x <= -5 else "similar"

def base(r):
    return (r["boat"], r["band"], r["rank"], r["gap"])

def neighbor(r, side):
    ks = []
    if side in ("both", "inner"):
        ks.append(gap(r["innerGap"]))
    if side in ("both", "outer"):
        ks.append(gap(r["outerGap"]))
    return base(r) + tuple(ks)

def smooth(c, p):
    return [(c[i+1] + 30*p[i]) / (sum(c.values()) + 30) for i in range(4)]

def grade(r):
    return str(r.get("grade", "unknown"))

def load_races(path):
    data = json.load(open(path, encoding="utf-8"))
    races = defaultdict(list)
    for r in data:
        races[r["raceId"]].append(r)
    accepted, excluded = [], Counter()
    for rs in races.values():
        if len(rs) != 6 or sorted(r["boat"] for r in rs) != list(range(1, 7)):
            excluded["incomplete"] += 1
        elif len(set(r["date"] for r in rs)) != 1:
            excluded["date_mismatch"] += 1
        elif not all(r.get("verified") is True and type(r["finish"]) is int and
                     str(r.get("resultStatus")) == f'{r["finish"]:02d}' for r in rs):
            excluded["unverified_or_nonstandard_result"] += 1
        elif sorted(r["finish"] for r in rs) != list(range(1, 7)):
            excluded["invalid_finish"] += 1
        else:
            accepted.append(sorted(rs, key=lambda r: r["boat"]))
    return accepted, dict(excluded)

def train_model(races, cut):
    global_table, base_table = Counter(), defaultdict(Counter)
    near_tables = {s: defaultdict(Counter) for s in ("both", "inner", "outer")}
    for rs in races:
        if rs[0]["date"] >= cut:
            continue
        for r in rs:
            label = min(r["finish"], 4)
            global_table[label] += 1
            base_table[base(r)][label] += 1
            for side, tab in near_tables.items():
                tab[neighbor(r, side)][label] += 1
    assert global_table
    p = smooth(global_table, [.25]*4)
    def probs(r):
        a = smooth(base_table[base(r)], p)
        return a, {s: smooth(t[neighbor(r, s)], a) for s, t in near_tables.items()}
    return probs

def stat_update(c, rank, top, actual, base_rank):
    hit, old_hit = rank <= 10, base_rank <= 10
    c.update(n=1, hit10=int(hit), hit1=int(rank == 1), rankSum=rank,
             secondTop=int(top[1] == actual[1]), thirdTop=int(top[2] == actual[2]),
             gained=int(hit and not old_hit), lost=int(old_hit and not hit))

def pvalue(gained, lost):
    # Exact two-sided paired McNemar/sign test; nominal, unadjusted for multiple comparisons.
    n = gained + lost
    if not n:
        return 1.0
    return min(1.0, 2 * sum(math.comb(n, k) for k in range(min(gained, lost)+1)) / 2**n)

def summarize(c):
    n = c["n"]
    return dict(c, hitRate=c["hit10"]/n, meanRank=c["rankSum"]/n,
                deltaPP=100*(c["gained"]-c["lost"])/n,
                nominalPairedP=pvalue(c["gained"], c["lost"]))

def replay(races, cut, end):
    probs = train_model(races, cut)
    stats = {m: Counter() for m in MODES}
    days = {m: defaultdict(Counter) for m in MODES}
    # These are retrospective outcome slices, never used to select/score new races.
    third_boat = {m: defaultdict(Counter) for m in MODES}
    grades = Counter()
    for rs in races:
        date = rs[0]["date"]
        if not cut <= date < end:
            continue
        grades[grade(rs[0])] += 1
        ps = [probs(r) for r in rs]
        actual = tuple(next(i for i, r in enumerate(rs) if r["finish"] == j) for j in (1,2,3))
        base_rank = None
        for m, (side, boats, weights) in MODES.items():
            slot_scores = [
                [math.log(a[j]) + (
                    weights[j] * math.log(near[side][j] / a[j])
                    if r["boat"] in boats else 0
                ) for j in range(3)]
                for r, (a, near) in zip(rs, ps)
            ]
            # Identical deterministic tie-breaking and 120 orders as extended replay.
            def score(o):
                return sum(slot_scores[i][j] for j, i in enumerate(o))
            orders = sorted(ORDERS, key=lambda o: (-score(o), o))
            rank = orders.index(actual) + 1
            if m == "baseline":
                base_rank = rank
            for counter in (stats[m], days[m][date], third_boat[m][str(actual[2]+1)]):
                stat_update(counter, rank, orders[0], actual, base_rank)
    assert stats["baseline"]["n"] > 0
    return {
        "results": {k:summarize(v) for k,v in stats.items()},
        "byDate": {k:{d:summarize(c) for d,c in sorted(v.items())} for k,v in days.items()},
        "byActualThirdBoat": {k:{b:summarize(c) for b,c in sorted(v.items())} for k,v in third_boat.items()},
        "grades": dict(grades),
    }

def main():
    races, excluded = load_races(sys.argv[1])
    early = replay(races, "20261211", "20261216")
    late = replay(races, "20261216", "20261226")
    # Select only on the earlier period, preferring baseline on ties by insertion order.
    winner = max(MODES, key=lambda m: early["results"][m]["hit10"])
    out = dict(scope="Retrospective ability-only ablation, reused exploratory December split. "
                     "No actual course, race result, or retrospectively observed competition group used as input. "
                     "Not production replay. No payout data. Feature availability at prediction time not independently verified.",
               races=len(races), excluded=excluded, modes=MODES,
               earlier=early, later=late, earlierSelected=winner)
    with open(sys.argv[2],"w",encoding="utf-8") as f:
        json.dump(out,f,ensure_ascii=False,indent=2)
    print("ABLATION_SUMMARY",json.dumps({
        "races":len(races),"excluded":excluded,"earlierSelected":winner,
        "earlier":early["results"],"later":late["results"],
        "grades":late["grades"]},ensure_ascii=False))
if __name__ == "__main__":
    main()
