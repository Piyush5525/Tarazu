"""Second check, step 1: cuts a 2.4 s window at the moment the first model would fire, and stores what the real-speech model hears in it.
   python second.py <wav> <wav2> <speech model> <out> <train|test> <worker> <workers>"""
import sys, json, glob
import numpy as np
from audio import *
from verify import fbank, Verify
from people import people
WIN2 = 38400
def encode(v, xs): # many windows at once -> (n, 56, 320)
    F = np.stack([fbank(x.astype(np.float32) / 32768) for x in xs]); n = len(F); st = {k: np.zeros([n if d == 1 and i == ax else d for i, d in enumerate(a.shape)], a.dtype) for (k, a), ax in zip(v.init.items(), v.axes)}; out = []
    for i in range(0, 193, 32): r = v.enc.run(None, {"x": F[:, i:i + 45], **st}); out.append(r[0]); st = dict(zip(v.init, r[1:]))
    return np.concatenate(out, 1)
def load(folder):
    v = Verify(folder); v.axes = []
    for i in v.enc.get_inputs()[1:]: v.axes.append(next((k for k, d in enumerate(i.shape) if isinstance(d, str)), -1))
    return v
if __name__ == "__main__":
    WAV, NEW, KWS, OUT, PART, W, N = *sys.argv[1:6], int(sys.argv[6]), int(sys.argv[7]); tr = PART == "train"; r = np.random.default_rng(W + (90 if tr else 900)); v = load(KWS)
    old = sum((json.load(open(f)) for f in sorted(glob.glob(f"{WAV}/meta*.json"))), []); new = sum((json.load(open(f)) for f in sorted(glob.glob(f"{NEW}/meta*.json"))), [])
    babble = [np.load(f"{WAV}/{m['f']}") for m in old if m["kind"] in ("shop", "talk") and not m["test"]][::7]; tail = lambda n: babble[r.integers(len(babble))][:n].astype(np.float64)
    ends = lambda x: (lambda a: np.where(a > a.max() * .06)[0][[0, -1]])(np.convolve(np.abs(x.astype(np.float32)), np.ones(320) / 320, "same"))
    buf, Y, G, E = [], [], [], []
    def put(x, y, g):
        buf.append(x); Y.append(y); G.append(g)
        if len(buf) == 32: E.append(encode(v, buf).astype(np.float16)); buf.clear()
    def cut(x, before, after): # speech, maybe with other talk close before or after it
        late = int(r.uniform(800, 9000)); pre = np.concatenate([tail(24000)[-int(r.uniform(4000, 16000)):], np.zeros(int(r.uniform(800, 5000)))]) if before else np.zeros(0)
        post = np.concatenate([np.zeros(int(r.uniform(300, 3000))), tail(12000)]) if after else np.zeros(0); post = np.concatenate([post, np.zeros(late)])[:late]
        s = np.concatenate([np.zeros(WIN2), pre, x, post])[-WIN2:]; return s
    clips = [(f"{WAV}/{m['f']}", 0 if m["kind"] != "pos" and not m["text"].startswith("सुनो तारा") else 1 if m["kind"] == "pos" else 2, m["kind"], m) for m in old] + [(f"{NEW}/{m['f']}", 2 if m["kind"] == "suno" else 0, m["kind"], m) for m in new]
    clips = [c for i, c in enumerate(clips) if i % N == W and c[3]["test"] != tr]
    for n, (f, y, k, m) in enumerate(clips):
        if n % 1000 == 0: print(n, len(clips), len(Y), flush=True)
        x = np.load(f).astype(np.float64); a, b = ends(x); x = x[max(0, a - 400):b + 400]; hi = m["engine"] in ("pratham", "priyamvada", "kokoro_hi", "l2arctic", "rohan")
        for _ in range((3 if hi else 2) if y and tr else (2 if hi and tr else 1)):
            if y or k == "near": put(roughen(r, cut(x, r.random() < .25, r.random() < .25), babble), y, {1: "hello", 2: "suno"}.get(y, "near"))
            else: e = int(r.integers(min(6000, len(x) - 1), len(x) + 1)); put(roughen(r, cut(x[:e], False, False), babble), 0, "talk")
    for i, (x, g) in enumerate(people(PART)):
        if i % N != W: continue
        x = np.concatenate([np.zeros(WIN2), x.astype(np.float64) * 32767])
        for _ in range({"sentences": 24, "digits": 1, "words": 4}[g]): e = int(r.integers(WIN2 + 6000, len(x) + 4000)) if len(x) > WIN2 + 6000 else len(x); s = np.concatenate([x, np.zeros(4000)])[:e][-WIN2:]; put(roughen(r, s, babble, (12, 40)) if r.random() < .5 else s, 0, "real")
    for _ in range(300 // N): put(noise(r, WIN2, babble) * 10 ** r.uniform(0, 3.6), 0, "quiet")
    if buf: E.append(encode(v, buf).astype(np.float16))
    np.savez(f"{OUT}/two_{PART}{W}.npz", X=np.concatenate(E), Y=np.array(Y, np.int8), G=np.array(G)); print(PART, W, len(Y))
