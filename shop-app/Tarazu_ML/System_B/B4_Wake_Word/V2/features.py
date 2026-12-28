"""Roughens every clip and stores its feature windows.  python features.py <wav> <real recordings> <feature models> <out> <worker> <workers>"""
import sys, json, glob, zlib
import numpy as np, soundfile as sf
from audio import *
WAV, NEW, FEAT, OUT, W, N = *sys.argv[1:5], int(sys.argv[5]), int(sys.argv[6]) # NEW: the clips of "Suno Tara" and its near misses
ears = Ears(FEAT); meta = sum((json.load(open(f)) for f in sorted(glob.glob(f"{WAV}/meta*.json"))), [])
new = sum((json.load(open(f)) for f in sorted(glob.glob(f"{NEW}/meta*.json"))), [])
r = np.random.default_rng(W + 70); babble = [np.load(f"{WAV}/{m['f']}") for m in meta if m["kind"] in ("shop", "talk") and not m["test"]][::7]
X, Y, G = [], [], [] # windows, label, where it came from
def put(w, y, g): X.append(w.astype(np.float16)); Y.append(y); G.append(g)
def ends(x): # first and last loud sample
    a = np.convolve(np.abs(x.astype(np.float32)), np.ones(320) / 320, "same"); i = np.where(a > a.max() * .06)[0]; return i[0], i[-1]
def stream(x, lead, tail): return np.concatenate([np.zeros(lead), x, np.zeros(tail)])
from people import people
for i, (x, g) in enumerate(people("train")): # real people, never saying either phrase
    if i % N != W: continue
    s = stream(x * 32767, 1280 * 20, 6400); e = ears(roughen(r, s, babble, (12, 40)) if i % 2 else s + r.normal(size=len(s)) * 4)
    for t in range(ROWS, len(e) + 1):
        if r.random() < (.12 if g == "digits" else .5): put(e[t - ROWS:t], 0, "real")
LEAD = 1280 * 26
todo = [m for i, m in enumerate(new) if i % N == W and not m["test"]]
for n, m in enumerate(todo):
    if n % 500 == 0: print(n, len(todo), len(Y), flush=True)
    x = np.load(f"{NEW}/{m['f']}"); a, b = ends(x); x = x[max(0, a - 400):b + 800]; pos = m["kind"] == "suno"
    hi = m["engine"] in ("pratham", "priyamvada", "kokoro_hi", "l2arctic")
    for _ in range((5 if hi else 3) if pos else (2 if m["kind"] == "near" else 1)):
        before = babble[r.integers(len(babble))][:LEAD - 4000] if pos and r.random() < .35 else np.zeros(0) # someone was talking just before
        lead = np.zeros(LEAD); lead[:len(before)] = before; s = np.concatenate([lead, x, np.zeros(12800)]); e = ears(roughen(r, s, babble)); end = (LEAD + len(x) - 800) / HOP
        for t in range(ROWS, len(e) + 1): # row t-1 finishes at about (t-1)*8+76 mel frames
            at = ((t - 1) * 8 + 76) * 160 / HOP; d = at - end
            if pos:
                if .3 <= d <= 5.3: put(e[t - ROWS:t], 2, "suno")
                elif d < -len(x) / HOP * .42 and r.random() < .12: put(e[t - ROWS:t], 0, "before")
            elif at > LEAD / HOP + 2 and r.random() < (.75 if m["kind"] == "near" else .4): put(e[t - ROWS:t], 0, m["kind"])
for _ in range(500 // N): # rooms with nobody speaking
    e = ears(noise(r, 48000, babble) * 10 ** r.uniform(0, 3.6))
    for t in range(ROWS, len(e) + 1, 4): put(e[t - ROWS:t], 0, "quiet")
np.savez(f"{OUT}/feat{W}.npz", X=np.stack(X), Y=np.array(Y, np.int8), G=np.array(G)); print(W, len(Y), sum(Y))
