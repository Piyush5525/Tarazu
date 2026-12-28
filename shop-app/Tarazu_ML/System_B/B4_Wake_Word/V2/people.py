"""Real recorded people. Nobody here says "Hello Tara" or "Suno Tara", so she must stay shut for all of them.
   Training and test never share a word list, a sentence set or a digit speaker."""
import glob, os, zlib, numpy as np, soundfile as sf
from scipy.signal import resample_poly
ROOT = os.environ.get("TARA_REAL", "/home/claude/w")
def people(part):
    out, tr = [], part == "train"
    def add(f, g):
        try: x, sr = sf.read(f, dtype="float32")
        except sf.LibsndfileError: return
        x = x[:, 0] if x.ndim > 1 else x; x = x if sr == 16000 else resample_poly(x, 16000 // np.gcd(sr, 16000), sr // np.gcd(sr, 16000)).astype(np.float32); out.append((x, g))
    for w in ("alexa", "computer", "jarvis") if tr else ("smart mirror", "snowboy", "view glass"):
        for f in sorted(glob.glob(f"{ROOT}/pv/audio/{w}/*.*")): add(f, "words")
    for f in sorted(glob.glob(f"{ROOT}/timit/**/*.[wW][aA][vV]", recursive=True)):
        if (zlib.crc32(os.path.basename(os.path.dirname(f)).encode() + b"t") % 2 == 0) == tr: add(f, "sentences")
    for f in sorted(glob.glob(f"{ROOT}/fsdd/recordings/*.wav")):
        who = os.path.basename(f).split("_")[1]
        if (who not in ("theo", "yweweler")) == tr: add(f, "digits")
    return out
