"""Counts the exam for given settings.  python score.py <exam folder> [t1 t2 wait]"""
import sys, json, glob, collections
X = sys.argv[1]; idx = json.load(open(f"{X}/exam.json")); seen = {o["i"]: o["rows"] for f in glob.glob(f"{X}/seen*.json") for o in json.load(open(f))}
def opens(rows, t1, t2, wait):
    run = kind = rest = 0; last = -9; got = []
    for k, a, b, c, d in rows:
        if k < rest: continue
        kd = 1 if a > b else 2; p = max(a, b); q = c if kd == 1 else d
        if p < t1: run = 0; last = k; continue
        run = run + 1 if kd == kind and k == last + 1 else 1; kind, last = kd, k
        if run >= wait and q >= t2: got.append("hello" if kd == 1 else "suno"); rest = k + 21; run = 0
    return got
def table(t1, t2, wait):
    c = collections.defaultdict(lambda: [0, 0, 0, 0.]); bad = collections.Counter()
    for i, e in enumerate(idx):
        g = opens(seen[i], t1, t2, wait); s = c[e["group"]]; s[0] += 1; s[3] += e["n"] / 16000 / 3600; s[1] += (e["want"] in g) if e["want"] else len(g); s[2] += bool(g) and bool(e["want"]) and e["want"] not in g
        if not e["want"] and g: bad[e["text"] or e["group"]] += 1
    return c, bad
if __name__ == "__main__":
    if len(sys.argv) > 2:
        c, bad = table(float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]))
        for k, s in c.items(): print(f"{k:28} {s[1]:4}/{s[0]:<4} {100*s[1]/s[0]:5.1f}%  wrong phrase {s[2]}  {s[3]*60:.1f} min")
        print(bad.most_common(25))
    else:
        for w in (1, 2, 3, 4):
            for t1 in (.3, .5, .7, .85):
                for t2 in (.3, .5, .7, .85, .95): c, _ = table(t1, t2, w); g = lambda *k: 100 * sum(c[x][1] for x in c if any(x.startswith(y) for y in k)) / sum(c[x][0] for x in c if any(x.startswith(y) for y in k)); print(w, t1, t2, *(f"{v:6.1f}" for v in (g("hello en"), g("hello hi"), g("suno en"), g("suno hi"), g("close"))), sum(s[1] for k, s in c.items() if k.startswith(("shop", "real", "noises"))))
