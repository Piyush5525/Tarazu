"""A diagnostic of the forecasts AS THE LAB SERVES THEM NOW. Fits nothing and
changes nothing: it reads the saved records and the saved model file.

    python backend/training/audit.py <new folder for the result>

It is NOT a fresh test. The final period was seen before, and the rule "no 30-day
estimate for a new product" was made after seeing it. Estimates are compared with
RECORDED SALES. On days when the shelf was empty more might have been sold; how
much is not known in a real shop and is not guessed here."""
import hashlib
import os
import sys

import numpy as np

from common import *
from evaluate import model_value, score
from methods import baseline
from train import build

SAME = ("mae", "wape", "bias", "n")


def main():
    out_dir = sys.argv[1]
    if os.path.exists(out_dir):
        sys.exit("The folder exists already. Name a new one: old results are never overwritten.")
    sha = lambda f: hashlib.sha256(open(os.path.join(OUT, f), "rb").read()).hexdigest()
    before = {f: sha(f) for f in ("practice.npz", "model-final.json", "final-test.json")}
    m, old = load("model-final.json"), load("final-test.json")
    d, rows = build("test")
    U, K = d["units"], d["ok"]
    simple = {h: m["bestSimple"][str(h)] for h in HORIZONS}

    def predict(name, r):
        if name in ("tree", "boost"):
            return model_value(m, name, r["f"], r["h"])
        return baseline(name, U[r["i"]], K[r["i"]], r["t"], r["h"], m["tuned"].get(name))
    for r in rows:
        k = K[r["i"]][r["t"]:r["t"] + r["h"]]
        r["miss"], r["out"] = bool((k == 0).any()), bool((k == 2).any())
        r["why"] = "too little history" if not r["f"] else "new product, 30 days" if r["h"] == 30 and r["group"] == "new" else None
        if r["f"]:
            r["lab"], r["base"] = predict(m["use"][str(r["h"])][r["group"]], r), predict(simple[r["h"]], r)
            r["tsb"], r["boost"] = predict("tsb", r), predict("boost", r)

    # First prove that this recalculation is the same as the saved one.
    for h in HORIZONS:
        c = [r for r in rows if r["h"] == h and r["clean"] and r["f"]]
        for mine, theirs in (("lab", "used"), ("base", simple[h]), ("boost", "boost")):
            a, b = score(c, [r[mine] for r in c]), old["result"]["all"][str(h)][theirs]
            assert all(a[k] == b[k] for k in SAME), (h, mine, a, b)
    assert len(rows) == old["windows"] and sum(not r["f"] for r in rows) == old["abstained"]

    res = {}
    for h in HORIZONS:
        a = [r for r in rows if r["h"] == h]
        given = [r for r in a if not r["why"]]
        kind = lambda l: dict(clean=sum(r["clean"] for r in l), only_stockout=sum(r["out"] and not r["miss"] for r in l), only_missing=sum(r["miss"] and not r["out"] for r in l), both=sum(r["miss"] and r["out"] for r in l))
        c = [r for r in given if r["clean"]]
        cut = lambda l: {n: score(l, [r[n] for r in l]) for n in ("lab", "base", "boost")} | ({"tsb": score(l, [r["tsb"] for r in l])}) if l else None
        # Shelf empty on some days, no day missing. Recorded sales here are too low a target.
        e = [r for r in given if r["out"] and not r["miss"]]
        rec = [dict(y=float(U[r["i"]][r["t"]:r["t"] + h].sum())) for r in e]
        new = [r for r in a if r["f"] and r["clean"] and r["group"] == "new"]
        res[str(h)] = dict(eligible=len(a), kinds=kind(a), issued=len(given), issued_kinds=kind(given), declined={w: sum(r["why"] == w for r in a) for w in ("too little history", "new product, 30 days")},
                           declined_kinds=kind([r for r in a if r["why"]]), scored=len(c), not_scored=len(given) - len(c), baseline=simple[h], comparable=cut(c),
                           before_the_new_rule=cut([r for r in a if r["f"] and r["clean"]]), new_products=cut(new),
                           stockout_days_against_recorded_sales={n: score(rec, [r[n] for r in e]) for n in ("lab", "base")})

    # Does any window to be forecast cross day 340 or 430? Listed exactly as train.py lists them.
    span = {}
    for part, (a, b) in {"train": (0, TRAIN_END), "valid": (TRAIN_END, VALID_END), "test": (VALID_END, DAYS)}.items():
        q = []
        for i, z in enumerate(d["meta"]):
            if part != "test" and (int(z[0]) in HELD_SHOPS or z[2] in HELD_FAMILIES):
                continue
            for t in range(max(a, int(z[4]) + 1, 28 if part == "train" else a), b, 6 if part == "train" else 5):
                q += [(t, h) for h in HORIZONS if t + h <= b and (part != "train" or (K[i][t:t + h] == 1).sum() / h >= .8)]
        span[part] = dict(windows=len(q), first_forecast_day=min(t for t, _ in q), last_target_day=max(t + h - 1 for t, h in q), targets_crossing_340=sum(t < TRAIN_END < t + h for t, h in q), targets_crossing_430=sum(t < VALID_END < t + h for t, h in q))
    assert span["test"]["windows"] == len(rows)
    span["note"] = "Forecasts early in a part look back at sales of the part before (up to 180 days). That is the past, never the days to be forecast. Test windows start every 5 days, so 7, 15 and 30 day windows overlap each other inside the test part and are not independent."
    result = dict(label="post-change diagnostic on a previously seen test set; not fresh validation", target="recorded sales of made-up shops, days with stock and records only", inputs=before, recalculation_matches_saved=True, days=dict(train=[0, 339], valid=[340, 429], test=[430, 519]), horizons=res, windows=span)
    assert before == {f: sha(f) for f in before}
    os.makedirs(out_dir)
    json.dump(result, open(os.path.join(out_dir, "audit.json"), "w", encoding="utf-8"), indent=1)
    print(json.dumps(result, indent=1))


main()
