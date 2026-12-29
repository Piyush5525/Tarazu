"""Second opinion: a small speech model trained on 10,000 hours of real speech (sherpa-onnx KWS zipformer, Apache-2.0).
   It is asked one question: how well does this sound fit the words "hello tara" / "suno tara"? Same sums as tara-ear.js."""
import glob, numpy as np, onnxruntime as ort
def mel_bank(n=80, nfft=512, sr=16000, lo=20., hi=7600.):
    m = lambda f: 1127 * np.log(1 + f / 700); pts = m(lo) + np.arange(n + 2) * (m(hi) - m(lo)) / (n + 1); f = m(np.arange(nfft // 2) * sr / nfft); w = np.zeros((n, nfft // 2 + 1), np.float32)
    for i in range(n): l, c, r = pts[i:i + 3]; up, dn = (f - l) / (c - l), (r - f) / (r - c); w[i, :-1] = np.where((f > l) & (f < r), np.where(f <= c, up, dn), 0)
    return w
WIN = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(400) / 399)) ** .85; BANK = mel_bank()
def fbank(x): # x in -1..1
    n = (len(x) + 80) // 160; i = (np.arange(n)[:, None] * 160 + 80 - 200) + np.arange(400); L = len(x); i = np.where(i < 0, -i - 1, i); i = np.where(i >= L, 2 * L - 1 - i, i); f = x[np.clip(i, 0, L - 1)].astype(np.float64)
    f -= f.mean(1, keepdims=True); f[:, 1:] -= .97 * f[:, :-1].copy(); f[:, 0] *= .03; p = np.abs(np.fft.rfft(f * WIN, 512)) ** 2; return np.log(np.maximum(p @ BANK.T, 1.1920929e-7)).astype(np.float32)
class Verify:
    def __init__(s, folder, threads=1):
        o = ort.SessionOptions(); o.intra_op_num_threads = threads; f = lambda k: ort.InferenceSession(glob.glob(f"{folder}/{k}-*.int8.onnx")[0], o, providers=["CPUExecutionProvider"]); s.enc, s.dec, s.joi = f("encoder"), f("decoder"), f("joiner")
        s.tok = {l.split()[0]: int(l.split()[1]) for l in open(f"{folder}/tokens.txt", encoding="utf8")}; s.id = {v: k for k, v in s.tok.items()}; s.init = {i.name: np.zeros([1 if isinstance(d, str) else d for d in i.shape], np.int64 if "int64" in i.type else np.float32) for i in s.enc.get_inputs()[1:]}
        s.cache = {}
    def encode(s, x):
        f = fbank(np.concatenate([x, np.zeros(4800)])); st, out = dict(s.init), []; names = [o.name for o in s.enc.get_outputs()]
        for i in range(0, max(1, len(f) - 44), 32):
            c = f[i:i + 45]
            if len(c) < 45: break
            r = s.enc.run(None, {"x": c[None], **st}); out.append(r[0][0]); st = {k: v for k, v in zip(s.init, r[1:])}
        return np.concatenate(out)
    def ctx(s, a, b):
        if (a, b) not in s.cache: s.cache[a, b] = s.dec.run(None, {s.dec.get_inputs()[0].name: np.array([[a, b]], np.int64)})[0]
        return s.cache[a, b]
    def logp(s, e, a, b): d = s.ctx(a, b); n = [i.name for i in s.joi.get_inputs()]; z = s.joi.run(None, {n[0]: e, n[1]: np.repeat(d, len(e), 0)})[0]; return z - np.logaddexp.reduce(z, 1, keepdims=True)
    def fit(s, e, words): # best place in the sound for these pieces, in order. 0 = perfect, more negative = worse
        y = [s.tok[w] for w in words]; h = [0, 0] + y; best = np.zeros(len(e) + 1)
        for u, k in enumerate(y): p = s.logp(e, h[u], h[u + 1])[:, k]; n = np.full(len(e) + 1, -1e9); n[1:] = np.maximum.accumulate(best[:-1] + p); best = n
        return best[-1] / len(y)
    def greedy(s, e):
        h = [0, 0]; o = []
        for t in range(len(e)):
            k = int(s.logp(e[t:t + 1], h[-2], h[-1])[0].argmax())
            if k > 2 or (k and k != s.tok.get("<unk>", -1)): h.append(k); o.append(s.id[k])
        return "".join(o).replace("▁", " ").strip()
