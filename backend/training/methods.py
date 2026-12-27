"""The simple methods every trained model has to beat. All of them leave out
missing and out-of-stock days, so the comparison is fair."""
from common import mean, weekday

TUNE = {"ses": [.02, .03, .05, .1, .2, .3], "tsb": [(.05, .02), (.05, .05), (.1, .05), (.1, .1), (.2, .1), (.2, .2)]}


def baseline(name, units, ok, t, h, setting=None):
    known = [i for i in range(max(0, t - 180), t) if ok[i] == 1]
    val = lambda w: [float(units[i]) for i in known if i >= t - w]
    if name == "last":
        a = val(h) or val(56)
        return mean(a) * h
    if name.startswith("ma"):
        a = val(int(name[2:])) or val(56)
        return mean(a) * h
    if name == "weekday":
        s = 0.0
        for j in range(h):
            same = [float(units[i]) for i in known if i >= t - 28 and weekday(i) == weekday(t + j)]
            s += mean(same) if same else mean(val(56))
        return s
    if name == "ses":
        a = [float(units[i]) for i in known]
        s = mean(a[:14])
        for z in a[14:]:
            s += setting * (z - s)
        return s * h
    if name == "tsb":  # Teunter-Syntetos-Babai: chance of a sale times its size
        a = [float(units[i]) for i in known]
        head = [z for z in a[:14] if z > 0]
        p, q = len(head) / max(1, len(a[:14])), mean(head) if head else 1.0
        for z in a[14:]:
            if z > 0:
                p += setting[1] * (1 - p); q += setting[0] * (z - q)
            else:
                p += setting[1] * (0 - p)
        return p * q * h
    raise ValueError(name)
