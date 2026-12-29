"""Trains both checks and writes wake.json.  python train.py <feat> <feat2> <two> <out>
   first:  small and always listening, on Google's open speech features
   second: only asked when the first one says yes, on a model that learned from 10,000 hours of real people"""
import sys, glob, json, base64
import numpy as np, jax, jax.numpy as jnp, optax
F, F2, TWO, OUT = sys.argv[1:5]
def load(fs): d = [np.load(f) for f in fs]; return [np.concatenate([z[k] for z in d]) for k in "XYG"]
def make(shape, convs, hidden):
    def init(k):
        p, c, T = [], shape[1], shape[0]
        for n, w, s in convs: k, a = jax.random.split(k); p += [jax.random.normal(a, (n, c, w)) * np.sqrt(2 / (n * c)), jnp.zeros(w)]; T, c = (T - n) // s + 1, w
        k, a, b = jax.random.split(k, 3); return p + [jax.random.normal(a, (T * c, hidden)) * np.sqrt(2 / (T * c)), jnp.zeros(hidden), jax.random.normal(b, (hidden, 3)) * .05, jnp.zeros(3)]
    def net(p, x, k=None):
        ks = [None] * 3 if k is None else jax.random.split(k, 3); drop = lambda x, k, q: x if k is None else x * jax.random.bernoulli(k, 1 - q, x.shape) / (1 - q)
        if k is not None: x = x + .15 * jax.random.normal(ks[2], x.shape)
        for i, (n, w, s) in enumerate(convs): x = jax.nn.relu(jax.lax.conv_general_dilated(x, p[2 * i], (s,), "VALID", dimension_numbers=("NWC", "WIO", "NWC")) + p[2 * i + 1])
        i = 2 * len(convs); h = jax.nn.relu(drop(x.reshape(len(x), -1), ks[0], .35) @ p[i] + p[i + 1]); return drop(h, ks[1], .2) @ p[i + 2] + p[i + 3]
    return init, net
def fit(X, Y, G, convs, hidden, share, steps, seed=3, B=512):
    s = X[np.sort(np.random.default_rng(1).choice(len(X), min(len(X), 20000), False))].astype(np.float32); mu, sd = s.mean((0, 1)), s.std((0, 1)) + 1e-3; init, net = make(X.shape[1:], convs, hidden); key = jax.random.PRNGKey(seed); p = init(key); opt = optax.adamw(optax.cosine_decay_schedule(2e-3, steps, .02), weight_decay=3e-3); st = opt.init(p)
    def loss(p, x, y, k): z = net(p, x, k); lp = jax.nn.log_softmax(z); t = jax.nn.one_hot(y, 3) * .97 + .01; pr = 1 - jnp.exp(lp[:, 0]); w = jnp.where(y > 0, 1., .5 + 3 * pr ** 2); return (-(lp * t).sum(1) * w).mean() # sounds that nearly fool her count more
    @jax.jit
    def step(p, st, x, y, k): v, g = jax.value_and_grad(loss)(p, (x - mu) / sd, y, k); u, st = opt.update(g, st, p); return optax.apply_updates(p, u), st, v
    r = np.random.default_rng(seed); pos = [np.where(Y == c)[0] for c in (1, 2)]; gr = {g: np.where((G == g) & (Y == 0))[0] for g in share}; run = 0; total = sum(w for g, w in share.items() if len(gr[g]))
    for i in range(steps):
        idx = np.concatenate([r.choice(q, B // 5) for q in pos] + [r.choice(gr[g], max(1, int(B * .6 * w / total))) for g, w in share.items() if len(gr[g])]); key, k = jax.random.split(key); p, st, v = step(p, st, X[idx].astype(np.float32), Y[idx], k); run = .99 * run + .01 * float(v) if i else float(v)
        if i % 2000 == 0 or i == steps - 1: print(i, round(run, 4), flush=True)
    P = jax.jit(lambda x: jax.nn.softmax(net(p, (x - mu) / sd))); pred = lambda X: np.concatenate([np.asarray(P(X[i:i + 4096].astype(np.float32))) for i in range(0, len(X), 4096)])
    e = lambda a: dict(s=list(np.shape(a)), b=base64.b64encode(np.asarray(a, np.float32).tobytes()).decode()); n = 2 * len(convs)
    return dict(mean=e(mu), std=e(sd), conv=[dict(w=e(p[2 * i]), b=e(p[2 * i + 1]), stride=c[2]) for i, c in enumerate(convs)], dense=[dict(w=e(p[n]), b=e(p[n + 1])), dict(w=e(p[n + 2]), b=e(p[n + 3]))]), pred
if __name__ == "__main__":
    X2, Y2, G2 = load(sorted(glob.glob(f"{F2}/feat*.npz"))); X1, Y1, G1 = load(sorted(glob.glob(f"{F}/feat*.npz"))); X, Y, G = np.concatenate([X1, X2]), np.concatenate([Y1, Y2]), np.concatenate([G1, G2]); del X1, X2
    sh = dict(near=.40, shop=.12, talk=.12, real=.22, before=.10, quiet=.06); conv1 = [(3, 32, 1), (3, 32, 1)]
    _, pred = fit(X, Y, G, conv1, 32, sh, 3000); old = np.arange(len(Y)) < len(Y1); s = pred(X); drop = old & (Y == 0) & (G == "near") & (s[:, 2] > .3); print("old 'suno tara' windows left out:", drop.sum()) # version 1 used that phrase as a wrong one
    G = G.astype('U8'); G[drop] = 'skip'; first, _ = fit(X, Y, G, conv1, 40, sh, 10000); del X, s
    X, Y, G = load(sorted(glob.glob(f"{TWO}/two_train*.npz"))); print(X.shape, {(g, int(y)): int(((G == g) & (Y == y)).sum()) for g in np.unique(G) for y in (0, 1, 2) if ((G == g) & (Y == y)).any()})
    second, _ = fit(X, Y, G, [(1, 48, 1), (5, 32, 2), (3, 32, 2)], 32, dict(near=.45, talk=.15, real=.32, quiet=.08), 7000)
    json.dump(dict(name="tara_wake", version=2, phrases=["Hello Tara", "Suno Tara"], rows=16, dims=96, frames=56, window=38400, threshold=[.5, .5], first=first, second=second), open(f"{OUT}/wake.json", "w"))
