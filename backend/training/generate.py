"""Makes FICTIONAL shops. No real sales are used. The hidden demand is kept only
to judge the result; no forecast ever sees it."""
import os

import numpy as np

from common import DAYS, HOLIDAY_DAYS, OUT, SEED, weekday

FAMILIES = {  # shelf life in days, festival lift
    "staple": (240, 1.3), "biscuit": (150, 1.2), "drink": (120, 1.4), "dairy": (6, 1.3), "snack": (90, 1.5),
    "soap": (700, 1.0), "sweet": (60, 2.2), "spice": (360, 1.3), "stationery": (999, 0.9)}
KINDS = ["fast", "medium", "slow", "intermittent", "changing", "seasonal"]


def main():
    r = np.random.default_rng(SEED)
    rows, arr = [], {k: [] for k in ("units", "ok", "promo", "demand", "returns")}
    for shop in range(20):
        size, miss = np.exp(r.normal(0, 0.5)), r.choice([0.004, 0.012, 0.04])
        week = np.exp(r.normal(0, 0.13, 7)); week /= week.mean()
        closed = np.zeros(DAYS, bool)  # days the shop's records are missing
        t = 0
        while t < DAYS:
            if r.random() < miss:
                closed[t:t + r.integers(1, 4)] = True
            t += 1
        for i in range(36):
            fam = list(FAMILIES)[i % 9]
            life, lift = FAMILIES[fam]
            kind = r.choice(KINDS, p=[.2, .27, .18, .13, .12, .10])
            start = int(r.integers(120, 480)) if r.random() < .14 else 0
            base = {"fast": r.uniform(6, 22), "medium": r.uniform(1.8, 6), "slow": r.uniform(.25, 1.2), "intermittent": r.uniform(.3, 1),
                    "changing": r.uniform(2, 12), "seasonal": r.uniform(2, 10)}[kind] * size
            own = np.exp(r.normal(0, 0.12, 7)); own /= own.mean()
            mult, promo = np.ones(DAYS), np.zeros(DAYS, int)
            if kind == "changing":
                for _ in range(r.integers(1, 4)):
                    mult[r.integers(40, DAYS):] *= r.choice([.45, .65, 1.5, 2.0])
            if kind == "seasonal":
                mult *= 1 + .5 * np.sin(2 * np.pi * (np.arange(DAYS) + r.integers(0, 365)) / 365)
            for _ in range(r.poisson(2.5)):
                a = r.integers(0, DAYS); promo[a:a + r.integers(3, 9)] = 1
            drift = np.exp(np.cumsum(r.normal(0, .012, DAYS)))  # taste changes slowly
            size_i, p_i = r.integers(2, 7), r.uniform(.06, .22)
            demand = np.zeros(DAYS, int)
            for t in range(start, DAYS):
                lam = base * mult[t] * drift[t] * week[weekday(t)] * own[weekday(t)] * (1.6 if promo[t] else 1)
                if t in HOLIDAY_DAYS or t + 1 in HOLIDAY_DAYS:
                    lam *= lift
                if start and t - start < 25:
                    lam *= .4 + .6 * (t - start) / 25  # a new item is found slowly
                demand[t] = (r.poisson(size_i * size) if r.random() < p_i else 0) if kind == "intermittent" else r.poisson(lam * r.gamma(6, 1 / 6))
            # an ordinary shopkeeper: reorders by feel, sometimes too late
            lead, cover, late = int(r.integers(1, 7)), int(r.integers(8, 20)), r.uniform(.5, 1.6)
            stock, orders, units, ok, ret = int(base * cover) + 3, [], np.zeros(DAYS, int), np.ones(DAYS, int), np.zeros(DAYS, int)
            for t in range(DAYS):
                if t < start:
                    ok[t] = 0; continue
                stock += sum(q for d, q in orders if d == t); orders = [o for o in orders if o[0] > t]
                sold = min(demand[t], stock); stock -= sold; units[t] = sold
                if stock == 0:
                    ok[t] = 2  # someone may have asked in vain; unknown how many
                back = r.binomial(sold, .008); ret[t] = back; stock += back
                recent = units[max(start, t - 13):t + 1].mean()
                if not orders and stock <= recent * lead * late:
                    q = int(np.ceil(recent * min(cover, life * .7))) + 1
                    orders.append((t + lead + int(r.random() < .15) * 2, q))
                if life < 30 and r.random() < .02:
                    stock = int(stock * .6)  # spoiled and thrown away
            if True:
                units = np.where(closed, 0, units); ok = np.where(closed, 0, ok); promo_seen = np.where(closed, 0, promo)
            rows.append([shop, i, fam, kind, start, lead, life])
            for k, v in (("units", units), ("ok", ok), ("promo", promo_seen), ("demand", demand), ("returns", ret)):
                arr[k].append(v)
    os.makedirs(OUT, exist_ok=True)
    np.savez_compressed(os.path.join(OUT, "practice.npz"), meta=np.array(rows, dtype=object).astype(str), **{k: np.array(v) for k, v in arr.items()})
    u, o = np.array(arr["units"]), np.array(arr["ok"])
    print(f"{len(rows)} products in 20 fictional shops, {DAYS} days, {(o > 0).sum()} product-days, "
          f"{(o == 2).sum()} out of stock, {int(u.sum())} units sold")


main()
