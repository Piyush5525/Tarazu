"""Writes the exam: sounds the model never trained on, joined in one file.  python make_test.py <wav> <wav2> <noises> <out>"""
import sys, json, glob
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from audio import *
from people import people
WAV, NEW, NOISE, OUT = sys.argv[1:5]; r = np.random.default_rng(4242)
old = sum((json.load(open(f)) for f in sorted(glob.glob(f"{WAV}/meta*.json"))), []); new = sum((json.load(open(f)) for f in sorted(glob.glob(f"{NEW}/meta*.json"))), [])
babble = [np.load(f"{WAV}/{m['f']}") for m in old if m["kind"] in ("shop", "talk") and m["test"]][::3]; out = open(f"{OUT}/exam.raw", "wb"); idx = []; at = 0
def add(x, group, want, text="", engine=""):
    global at; x = np.clip(x, -32768, 32767).astype(np.int16); out.write(x.tobytes()); idx.append(dict(at=at, n=len(x), group=group, want=want, text=text, engine=engine)); at += len(x)
def frame(x): return np.concatenate([np.zeros(16000), x.astype(np.float64), np.zeros(14400)])
def some(l, n): return [l[i] for i in r.permutation(len(l))[:n]]
T = [(m, WAV) for m in old if m["test"] and not m["text"].startswith("सुनो तारा")] + [(m, NEW) for m in new if m["test"]]; hi = lambda m: any("\u0900" <= c <= "\u097f" for c in m["text"])
for want, kind in (("hello", "pos"), ("suno", "suno")):
    for h in (True, False):
        for m, d in some([c for c in T if c[0]["kind"] == kind and hi(c[0]) == h], 170):
            x = frame(np.load(f"{d}/{m['f']}")); lang = "hi" if h else "en"
            add(x + r.normal(size=len(x)) * 6, f"{want} {lang} clean", want, m["text"], m["engine"]); add(roughen(r, x, babble, (10, 20)), f"{want} {lang} noisy", want, m["text"], m["engine"])
for m, d in some([c for c in T if c[0]["kind"] == "near"], 900): x = frame(np.load(f"{d}/{m['f']}")); add(x + r.normal(size=len(x)) * 6 if r.random() < .5 else roughen(r, x, babble, (12, 30)), "close words", "", m["text"], m["engine"])
for m, d in some([c for c in T if c[0]["kind"] in ("shop", "talk")], 400): add(roughen(r, np.concatenate([np.zeros(8000), np.load(f"{d}/{m['f']}"), np.zeros(6000)]), babble, (12, 30)), "shop talk", "", m["text"], m["engine"])
g = {}
for x, k in people("test"): g.setdefault(k, []).append(x)
for k, l in g.items():
    s = np.concatenate([np.concatenate([x * 32767, np.zeros(4000)]) for x in l]); 
    for i in range(0, len(s), 16000 * 20): add(s[i:i + 16000 * 20], f"real people: {k}", "")
for f in some(sorted(glob.glob(f"{NOISE}/*.*")), 400):
    x, sr = sf.read(f, dtype="float32"); x = x[:, 0] if x.ndim > 1 else x; q = np.gcd(sr, 16000); add(resample_poly(x, 16000 // q, sr // q) * 32767, "noises", "")
json.dump(idx, open(f"{OUT}/exam.json", "w"), ensure_ascii=False); print(len(idx), at / 16000 / 60, "minutes")
