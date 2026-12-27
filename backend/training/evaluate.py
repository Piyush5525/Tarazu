"""The final period. Rules were fixed before it was opened:
 - the trained model is accepted for a horizon only if it has a lower error than the
   simple method chosen on validation, overall AND on held-out shops, and is not more
   than 5% worse (relative) for any kind of product with at least 100 windows;
 - otherwise that horizon uses the simple method.
Nothing in training reads this file's result back except that yes/no."""
import json
import os
import subprocess
import time

import numpy as np

from common import *
from methods import baseline
from train import build, wape

NAMES = ["last", "ma7", "ma14", "ma28", "ma56", "weekday", "ses", "tsb"]


def tree_value(t, x):
    n = 0
    while len(t[n]) > 1:
        f, cut, a, b = t[n]
        n = a if np.float32(x[f]) <= cut else b
    return t[n][0]


def model_value(m, name, f, h):
    if not f["x"]:
        return f["a56"] * h
    z = tree_value(m["tree"]["trees"][0], f["x"]) if name == "tree" else m["boost"]["init"] + m["boost"]["rate"] * sum(tree_value(t, f["x"]) for t in m["boost"]["trees"])
    return max(0.0, float(z)) * f["level"] * h


def score(rows, p):
    y, p = np.array([r["y"] for r in rows]), np.array(p)
    return dict(n=len(rows), mae=round(float(np.abs(p - y).mean()), 3), wape=round(float(np.abs(p - y).sum() / y.sum()), 4) if y.sum() else None, bias=round(float((p - y).sum() / y.sum()), 4) if y.sum() else None)


def main():
    t0 = time.time()
    m = load("model.json")
    d, rows = build("test")
    U, K, P = d["units"], d["ok"], d["promo"]
    answered = [r for r in rows if r["f"]]
    clean = [r for r in answered if r["clean"]]
    pred = {n: [baseline(n, U[r["i"]], K[r["i"]], r["t"], r["h"], m["tuned"].get(n)) for r in clean] for n in NAMES}
    for n in ("tree", "boost"):
        pred[n] = [model_value(m, n, r["f"], r["h"]) for r in clean]
    pred["served"] = [pred[m["serve"][str(r["h"])][r["group"]]][k] for k, r in enumerate(clean)]

    def cut(name, test):
        out = {}
        for h in HORIZONS:
            j = [k for k, r in enumerate(clean) if r["h"] == h and test(r)]
            out[str(h)] = {n: score([clean[k] for k in j], [pred[n][k] for k in j]) for n in pred} if len(j) >= 30 else None
        return out
    res = {"all": cut("all", lambda r: True), "held_shops": cut("s", lambda r: r["held"] == "shop"), "held_families": cut("f", lambda r: r["held"] == "family")}
    for g in ("fast", "regular", "sparse", "new", "incomplete"):
        res["group_" + g] = cut(g, lambda r, g=g: r["group"] == g)
    accept, why = {}, {}
    for h in map(str, HORIZONS):
        s, bad = m["bestSimple"][h], []
        for part in ("all", "held_shops"):
            if res[part][h]["served"]["wape"] >= res[part][h][s]["wape"]:
                bad.append(f"not better on {part}")
        for g in ("fast", "regular", "sparse", "new", "incomplete"):
            c = res["group_" + g][h]
            if c and c["served"]["n"] >= 100 and c["served"]["wape"] > c[s]["wape"] * 1.05:
                bad.append(f"worse for {g}: {c['served']['wape']} against {c[s]['wape']}")
        accept[h], why[h] = not bad, bad
    for k, r in enumerate(clean):  # what the phone will really use
        pred.setdefault("used", []).append(pred["served" if accept[str(r["h"])] else m["bestSimple"][str(r["h"])]][k])
    use_ranges = {k: v for h in accept for k, v in m["ranges"]["served" if accept[h] else "simple"].items() if k.startswith(h + ":")}
    for name, test in {"all": lambda r: True, "held_shops": lambda r: r["held"] == "shop", "held_families": lambda r: r["held"] == "family", **{"group_" + g: (lambda r, g=g: r["group"] == g) for g in ("fast", "regular", "sparse", "new", "incomplete")}}.items():
        for h, c in cut("used", test).items():
            if c:
                res[name][h]["used"] = c["used"]
    # does the historical error range hold later?
    hit = {}
    for k, r in enumerate(clean):
        p = pred["used"][k]; q = use_ranges.get(f"{r['h']}:{int(np.searchsorted(m['edges'], p))}")
        if q:
            w = max(p, .5); hit.setdefault(str(r["h"]), []).append(max(0, p + q[0] * w) - 1e-9 <= r["y"] <= p + q[1] * w + 1e-9)
    # hidden demand is known only because the shops are invented
    hidden = {str(h): {n: round(float(sum(abs(p - r["hidden"]) for p, r in zip(pred[n], clean) if r["h"] == h) / sum(r["hidden"] for r in clean if r["h"] == h)), 4) for n in ("used", m["bestSimple"][str(h)])} for h in HORIZONS}
    # and with the windows in which the shop ran out, where recorded sales are too low
    every = [r for r in answered if not r["clean"]]
    for h in HORIZONS:
        e = [r for r in every if r["h"] == h]; n = m["serve"][str(h)] if accept[str(h)] else None; s = m["bestSimple"][str(h)]
        v = lambda name, r: model_value(m, name, r["f"], h) if name in ("tree", "boost") else baseline(name, U[r["i"]], K[r["i"]], r["t"], h, m["tuned"].get(name))
        tot = sum(r["hidden"] for r in e) or 1
        hidden[str(h)]["windows_with_stockouts"] = dict(n=len(e), used=round(sum(abs(v(n[r["group"]] if n else s, r) - r["hidden"]) for r in e) / tot, 4), simple=round(sum(abs(v(s, r) - r["hidden"]) for r in e) / tot, 4))
    zero = [k for k, r in enumerate(clean) if r["y"] == 0]
    out = dict(windows=len(rows), abstained=len(rows) - len(answered), abstained_share=round(1 - len(answered) / len(rows), 4), left_out_stockout_or_missing=len(answered) - len(clean), clean=len(clean), result=res,
               accepted=accept, why_not=why, range80_hit={h: round(float(np.mean(v)), 3) for h, v in hit.items()}, hidden_demand_wape=hidden,
               zero_sales_windows=dict(n=len(zero), used_mean_units=round(float(np.mean([pred["used"][k] for k in zero])), 2)))
    # the earlier Tarazu model, run from the old repository if it is there
    old = os.environ.get("TARAZU_SOURCE", r"E:\Project 2\Tarazu-Hackathon")
    cats = {"soap": 1, "stationery": 1}
    jobs = []
    for k, r in enumerate(clean):
        if r["t"] - r["first"] < 90:
            continue
        a, b = r["t"] - 90, r["t"]; ok = K[r["i"]][a:b]; u = U[r["i"]][a:b].astype(float); u[ok != 1] = u[ok == 1].mean() if (ok == 1).any() else 0
        jobs.append(dict(k=k, h=r["h"], u=u.tolist(), c=cats.get(str(d["meta"][r["i"]][2]), 0), day=str(DAY0 + dt.timedelta(days=r["t"]))))
    save("old-jobs.json", jobs)
    try:
        subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "old-model.mjs"), old, OUT], check=True, timeout=300)
        got = {j["k"]: v for j, v in zip(jobs, load("old-out.json")) if v is not None}
        out["earlier_tarazu_model"] = {str(h): (lambda ks: {"earlier": score([clean[k] for k in ks], [got[k] for k in ks]), "served": score([clean[k] for k in ks], [pred["served"][k] for k in ks]), "simple": score([clean[k] for k in ks], [pred[m["bestSimple"][str(h)]][k] for k in ks])})([k for k in got if clean[k]["h"] == h]) for h in HORIZONS}
    except Exception as e:
        out["earlier_tarazu_model"] = "not run: " + type(e).__name__
    # inputs for the browser code: held-out windows with Python's answers
    rng = np.random.default_rng(1); pick = sorted(rng.choice(len(clean), 1500, replace=False))
    save("parity-cases.json", [dict(units=U[r["i"]][max(r["first"], r["t"] - 180):r["t"]].tolist(), state=K[r["i"]][max(r["first"], r["t"] - 180):r["t"]].tolist(), promo=P[r["i"]][max(r["first"], r["t"] - 180):r["t"]].tolist(),
        date=str(DAY0 + dt.timedelta(days=r["t"])), h=r["h"], group=r["group"], x=r["f"]["x"], want={n: pred[n][k] for n in NAMES + ["tree", "boost", "used"]}) for k in pick for r in [clean[k]]])
    # held-out shops for the stock simulation
    L = [i for i, z in enumerate(d["meta"]) if int(z[0]) in HELD_SHOPS]
    save("simulation-input.json", dict(from_day=VALID_END, day0=str(DAY0), items=[dict(units=U[i].tolist(), state=K[i].tolist(), promo=P[i].tolist(), demand=d["demand"][i].tolist(), first=int(d["meta"][i][4]), lead=int(d["meta"][i][5]), life=int(d["meta"][i][6]), family=str(d["meta"][i][2])) for i in L]))
    m["accepted"] = accept
    m["ranges"] = use_ranges
    m["use"] = {h: (m["serve"][h] if accept[h] else {g: m["bestSimple"][h] for g in m["serve"][h]}) for h in accept}
    save("model-final.json", m)
    save("final-test.json", out)
    for h in map(str, HORIZONS):
        print(h, {n: res["all"][h][n]["wape"] for n in pred}, "accepted", accept[h], why[h])
    print({k: v for k, v in out.items() if k != "result"}); print(f"{time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
