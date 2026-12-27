"""Fits on the first period, chooses on the second. Never opens the final period."""
import json
import os
import sys
import time
import warnings

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.tree import DecisionTreeRegressor

from common import *
from methods import TUNE, baseline

warnings.filterwarnings("error", category=RuntimeWarning)


def build(part):
    d = np.load(os.path.join(OUT, "practice.npz"))
    a, b = {"train": (0, TRAIN_END), "valid": (TRAIN_END, VALID_END), "test": (VALID_END, DAYS)}[part]
    rows = []
    for i, meta in enumerate(d["meta"]):
        shop, fam, first = int(meta[0]), meta[2], int(meta[4])
        held = "shop" if shop in HELD_SHOPS else "family" if fam in HELD_FAMILIES else ""
        if part != "test" and held:
            continue  # held-out shops and families are never seen while building
        U, K, P, D = d["units"][i], d["ok"][i], d["promo"][i], d["demand"][i]
        for t in range(max(a, first + 1, 28 if part == "train" else a), b, 6 if part == "train" else 5):
            for h in HORIZONS:
                if t + h > b:
                    continue
                k = K[t:t + h]
                good = int((k == 1).sum())
                if good / h < (.8 if part == "train" else 0):
                    continue
                f = features(U, K, P, t, h)
                rows.append(dict(i=i, shop=shop, held=held, t=t, h=h, f=f, first=first, group=group_of(U, K, t, first),
                                 y=float(U[t:t + h][k == 1].sum()) * h / good if good else None, clean=good == h,
                                 hidden=float(D[t:t + h].sum())))
    return d, rows


def trees_json(model, one=False):
    out = []
    for e in ([model] if one else [m[0] for m in model.estimators_]):
        s = e.tree_
        out.append([[int(s.feature[n]), float(s.threshold[n]), int(s.children_left[n]), int(s.children_right[n])] if s.children_left[n] >= 0
                    else [float(s.value[n][0][0])] for n in range(s.node_count)])
    return out


def wape(rows, p):
    y = np.array([r["y"] for r in rows])
    return float(np.abs(np.array(p) - y).sum() / y.sum())


def main():
    t0 = time.time()
    d, tr = build("train")
    _, va = build("valid")
    use = [r for r in tr if r["f"] and r["f"]["x"]]
    X = np.array([r["f"]["x"] for r in use]); L = np.array([r["f"]["level"] * r["h"] for r in use])
    y = np.minimum(np.array([r["y"] for r in use]) / L, 6)
    print(f"training rows {len(use)}, validation rows {len(va)}, prepared in {time.time() - t0:.0f} s", flush=True)
    models, fit = {}, {}
    for name, m in {
        "tree": DecisionTreeRegressor(max_depth=6, min_samples_leaf=150, random_state=SEED),
        "boost": GradientBoostingRegressor(n_estimators=90, max_depth=3, learning_rate=.07, subsample=.7, min_samples_leaf=80, random_state=SEED),
    }.items():
        t = time.time(); m.fit(X.astype(np.float32), y, sample_weight=L); fit[name] = round(time.time() - t, 2)
        models[name] = m
        print(f"fitted {name} in {fit[name]} s", flush=True)
    clean = [r for r in va if r["clean"] and r["f"]]
    U, K = d["units"], d["ok"]

    # settings of the simple methods are chosen on the validation period too
    tuned = {}
    for name, grid in TUNE.items():
        tuned[name] = min(grid, key=lambda g: wape(clean, [baseline(name, U[r["i"]], K[r["i"]], r["t"], r["h"], g) for r in clean]))
    names = ["last", "ma7", "ma14", "ma28", "ma56", "weekday", "ses", "tsb"]
    pred = {n: [baseline(n, U[r["i"]], K[r["i"]], r["t"], r["h"], tuned.get(n)) for r in clean] for n in names}
    for n, m in models.items():
        q = m.predict(np.array([r["f"]["x"] or [0] * len(FEATURES) for r in clean], dtype=np.float32))
        pred[n] = [max(0, float(z)) * r["f"]["level"] * r["h"] if r["f"]["x"] else r["f"]["a56"] * r["h"] for z, r in zip(q, clean)]
    table = {str(h): {n: wape([r for r in clean if r["h"] == h], [p for p, r in zip(pred[n], clean) if r["h"] == h]) for n in pred} for h in HORIZONS}
    # The rule, fixed before looking: per horizon the lowest validation error wins.
    chosen = {h: min(t, key=t.get) for h, t in table.items()}
    simple = {h: min(names, key=t.get) for h, t in table.items()}
    # Per kind of product: the simple method is used where it did better, also only judged here.
    groups = ["fast", "regular", "sparse", "new", "incomplete"]
    by_group, serve = {}, {}
    for h in chosen:
        serve[h] = {}
        for g in groups:
            j = [k for k, r in enumerate(clean) if r["h"] == int(h) and r["group"] == g]
            by_group[f"{h}:{g}"] = {n: wape([clean[k] for k in j], [pred[n][k] for k in j]) for n in pred} if len(j) >= 40 else None
            w = by_group[f"{h}:{g}"]
            serve[h][g] = min((chosen[h], simple[h]), key=w.get) if w else simple[h]
    pred["served"] = [pred[serve[str(r["h"])][r["group"]]][k] for k, r in enumerate(clean)]
    # historical error range: how real totals compared with the forecast, by size of forecast
    edges, ranges = [2, 6, 15, 40, 120], {"served": {}, "simple": {}}
    for h in HORIZONS:
        for kind, n in (("served", "served"), ("simple", simple[str(h)])):
            for b in range(len(edges) + 1):
                j = [k for k, r in enumerate(clean) if r["h"] == h and np.searchsorted(edges, pred[n][k]) == b]
                if len(j) >= 40:
                    q = np.array([(clean[k]["y"] - pred[n][k]) / max(pred[n][k], .5) for k in j])
                    ranges[kind][f"{h}:{b}"] = [float(np.quantile(q, .1)), float(np.quantile(q, .9)), len(j)]
    import sklearn
    bundle = {"schema": "tarazu.demand-model/1", "version": "a1-practice-1", "trainedOn": "fictional practice shops only", "seed": SEED, "features": FEATURES,
              "minDays": MIN_DAYS, "chosen": chosen, "serve": serve, "bestSimple": simple, "tuned": tuned, "edges": edges, "ranges": ranges,
              "tree": {"trees": trees_json(models["tree"], True)},
              "boost": {"init": float(models["boost"].init_.constant_[0][0]), "rate": .07, "trees": trees_json(models["boost"])}}
    save("model.json", bundle)
    save("validation.json", dict(by_group=by_group, serve=serve, rows=len(clean), training_rows=len(use), wape=table, fit_seconds=fit, tuned=tuned, chosen=chosen, best_simple=simple,
                                 python=sys.version.split()[0], numpy=np.__version__, sklearn=sklearn.__version__, train_days=[0, TRAIN_END], valid_days=[TRAIN_END, VALID_END], test_days=[VALID_END, DAYS]))
    print(json.dumps(table, indent=1)); print("chosen", chosen, "best simple", simple, "tuned", tuned, "serve", serve)


if __name__ == "__main__":
    main()
