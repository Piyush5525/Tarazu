"""Makes the training voices with open text-to-speech models (sherpa-onnx). Nobody is recorded.
   python generate.py <models folder> <out folder> <worker> <workers>"""
import sys, os, json, random, hashlib
import numpy as np, sherpa_onnx as so
from scipy.signal import resample_poly
from phrases import *
M, OUT, W, N = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
def piper(d):
    p = f"{M}/vits-piper-{d}"; onnx = [f for f in os.listdir(p) if f.endswith('.onnx')][0]
    return lambda ns, nw: so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(vits=so.OfflineTtsVitsModelConfig(model=f"{p}/{onnx}", tokens=f"{p}/tokens.txt", data_dir=f"{p}/espeak-ng-data", noise_scale=ns, noise_scale_w=nw), num_threads=1)))
def kokoro(lang):
    p = f"{M}/kokoro-int8-multi-lang-v1_0"; lex = f"{p}/lexicon-us-en.txt,{p}/lexicon-zh.txt"
    return lambda ns, nw: so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=f"{p}/model.int8.onnx", voices=f"{p}/voices.bin", tokens=f"{p}/tokens.txt", data_dir=f"{p}/espeak-ng-data", lexicon=lex, lang=lang), num_threads=1)))
r = random.Random(100 + W)
# engine, loader, speaker ids, script, [positives, near misses, shop lines, sentences] per speaker
JOBS = [("libritts", piper("en_US-libritts_r-medium"), range(904), "en", (3, 4, 1, 1)), ("vctk", piper("en_GB-vctk-medium"), range(109), "en", (7, 8, 2, 2)), ("l2arctic", piper("en_US-l2arctic-medium"), range(24), "en", (30, 36, 12, 8)),
        ("pratham", piper("hi_IN-pratham-medium"), [0], "hi", (150, 150, 60, 0)), ("priyamvada", piper("hi_IN-priyamvada-medium"), [0], "hi", (150, 150, 60, 0)), ("rohan", piper("hi_IN-rohan-medium"), [0], "hi", (80, 90, 48, 0)),
        ("kokoro_hi", kokoro("hi"), [31, 32, 33, 34], "hi", (22, 24, 8, 0)), ("kokoro_en", kokoro("en-us"), range(0, 28), "en", (3, 4, 1, 0))]
def held_out(e, s): # voices the model never hears in training
    return e == "rohan" or (e == "kokoro_hi" and s in (32, 33)) or (e == "l2arctic" and s % 6 == 1) or (e in ("libritts", "vctk", "kokoro_en") and s % 8 == 0)
rows, k = [], 0
for e, load, sids, lang, cnt in JOBS:
    sets = [POS_EN, NEAR_EN, SHOP_EN] if lang == "en" else [POS_HI, NEAR_HI, SHOP_HI]
    todo = []
    for s in sids:
        for kind, c in zip(("pos", "near", "shop", "talk"), cnt):
            for i in range(c):
                k += 1
                if k % N == W: todo.append((s, kind, i))
    tts = None
    for n, (s, kind, i) in enumerate(todo):
        if n % max(1, len(todo) // (4 if not e.startswith("kokoro") else 1) + 1) == 0: tts = load(r.uniform(.5, .85), r.uniform(.6, 1.0))
        t = sentence(r) if kind == "talk" else r.choice(sets[("pos", "near", "shop").index(kind)])
        a = tts.generate(t, sid=s, speed=r.uniform(.78, 1.3)); x = np.asarray(a.samples, np.float32)
        if len(x) < 2000: continue
        x = resample_poly(x, 16000, a.sample_rate) if a.sample_rate != 16000 else x; x = x / (np.abs(x).max() + 1e-6) * .7
        f = f"{e}_{s}_{kind}_{W}_{n}.npy"; np.save(f"{OUT}/{f}", (x * 32767).astype(np.int16)); rows.append(dict(f=f, engine=e, spk=s, kind=kind, text=t, test=held_out(e, s)))
    print(e, len(todo), flush=True)
json.dump(rows, open(f"{OUT}/meta{W}.json", "w"), ensure_ascii=False)
