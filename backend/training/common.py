"""Shared by all training steps. The feature code here has a twin in
backend/forecast/model.js; parity.mjs compares the two on held-out inputs."""
import datetime as dt
import json
import math
import os

import numpy as np

SEED = 20261225
OUT = os.environ.get("TARAZU_A1_OUT", r"E:\Tarazu-private\t1-a1\training")
HORIZONS = (7, 15, 30)
DAY0 = dt.date(2025, 7, 1)
DAYS = 520
# Days are counted from DAY0. A target window must END before the next part begins.
TRAIN_END, VALID_END = 340, 430  # the final period is 430..519
HELD_SHOPS = (16, 17, 18, 19)
HELD_FAMILIES = ("spice", "stationery")
# Festivals are printed in every calendar, so they are known when forecasting.
HOLIDAYS = ["2025-08-15", "2025-08-27", "2025-10-02", "2025-10-20", "2025-10-21", "2025-12-25", "2026-01-14",
            "2026-01-26", "2026-03-04", "2026-03-21", "2026-08-15", "2026-08-28", "2026-10-02", "2026-11-08", "2026-11-09"]
HOLIDAY_DAYS = {(dt.date.fromisoformat(d) - DAY0).days for d in HOLIDAYS}
FEATURES = ["m7", "m14", "m56", "sd28", "zero28", "max28", "logLevel", "known56", "out28", "trend14", "weekdayMix",
            "sinceSale", "promo14", "promo28", "holidays", "horizon"]
MIN_DAYS = 14  # fewer known days than this: no forecast


def weekday(t):
    return (DAY0.weekday() + t) % 7  # Monday = 0


def mean(a):
    # a running sum in the same order as JavaScript, so both give the same number
    s = 0.0
    for x in a:
        s += float(x)
    return s / len(a) if len(a) else 0.0


def features(units, ok, promo, t, h):
    """Only days before t are used. ok: 1 normal, 0 day missing, 2 out of stock.
    Missing and out-of-stock days are left out, never taken as zero demand."""
    lo = max(0, t - 56)
    u, k, p = units[lo:t], ok[lo:t], promo[lo:t]
    n = len(u)
    idx = [i for i in range(n) if k[i] == 1]
    known = lambda w: [float(u[i]) for i in idx if i >= n - w]
    a28, a56 = known(28), known(56)
    if len(a56) < MIN_DAYS or not a28:
        return None
    level = mean(a28)
    if level <= 0:
        return {"level": 0.0, "x": None, "a56": mean(a56)}
    m = lambda w: mean(known(w)) / level if known(w) else 1.0
    prev = [float(u[i]) for i in idx if n - 28 <= i < n - 14]
    last14 = known(14)
    base56 = mean(a56)
    mix = 0.0
    for j in range(h):
        d = weekday(t + j)
        same = [float(u[i]) for i in idx if weekday(lo + i) == d]
        # pulled towards 1 while there are few such days
        mix += (mean(same) / base56 * len(same) + 3.0) / (len(same) + 3.0) if same and base56 > 0 else 1.0
    since = 56
    for i in range(n - 1, -1, -1):
        if u[i] > 0:
            since = n - 1 - i
            break
    w28 = range(max(0, n - 28), n)
    var = mean([(z - level) ** 2 for z in a28])
    x = [m(7), m(14), base56 / level, math.sqrt(var) / level, sum(z == 0 for z in a28) / len(a28), max(a28) / level,
         math.log1p(level), len(a56) / 56, sum(k[i] == 2 for i in w28) / len(w28),
         (mean(last14) - mean(prev)) / level if last14 and prev else 0.0, mix / h, min(since, 30) / 30,
         sum(p[i] > 0 for i in range(max(0, n - 14), n)) / 14, sum(p[i] > 0 for i in w28) / 28,
         sum((t + j) in HOLIDAY_DAYS for j in range(h)), float(h)]
    return {"level": level, "x": x, "a56": base56}


def group_of(units, ok, t, first):
    """What kind of product this looks like from its history alone."""
    if t - first < 56:
        return "new"
    k = ok[t - 56:t]
    if sum(k == 1) / 56 < 0.85:
        return "incomplete"
    a = [float(units[i]) for i in range(t - 28, t) if ok[i] == 1]
    if not a or sum(z == 0 for z in a) / len(a) > 0.5:
        return "sparse"
    return "fast" if mean(a) >= 5 else "regular"


def save(name, obj):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"))


def load(name):
    with open(os.path.join(OUT, name), encoding="utf-8") as f:
        return json.load(f)
