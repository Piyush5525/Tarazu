"""Sound -> speech features, exactly as the browser and the server do it.
   80 ms of sound (1280 samples at 16 kHz) gives one row of 96 numbers. The model looks at the last 16 rows (about 2 seconds)."""
import numpy as np, onnxruntime as ort
from scipy.signal import fftconvolve, butter, sosfilt
ROWS, HOP = 16, 1280
class Ears:
    def __init__(self, folder, threads=1):
        o = ort.SessionOptions(); o.intra_op_num_threads = threads; o.inter_op_num_threads = 1
        self.mel = ort.InferenceSession(f"{folder}/melspectrogram.onnx", o, providers=["CPUExecutionProvider"]); self.emb = ort.InferenceSession(f"{folder}/embedding_model.onnx", o, providers=["CPUExecutionProvider"])
    def __call__(self, x): # x: float in int16 range
        m = np.squeeze(self.mel.run(None, {"input": x[None].astype(np.float32)})[0]) / 10 + 2
        w = np.stack([m[i:i + 76] for i in range(0, len(m) - 75, 8)])[..., None].astype(np.float32)
        return np.squeeze(self.emb.run(None, {"input_1": w})[0], (1, 2)).astype(np.float32)
def noise(r, n, babble):
    k = r.integers(0, 5)
    if k == 0: x = r.normal(size=n)
    elif k == 1: f = np.fft.rfft(r.normal(size=n)); f /= np.sqrt(np.arange(len(f)) + 1); x = np.fft.irfft(f, n) # pink
    elif k == 2: f = np.fft.rfft(r.normal(size=n)); f /= (np.arange(len(f)) + 20); x = np.fft.irfft(f, n) # traffic-like rumble
    elif k == 3: t = np.arange(n) / 16000; x = sum(np.sin(2 * np.pi * 50 * h * t + r.uniform(0, 6)) / h for h in (1, 2, 3, 5)) + .2 * r.normal(size=n) # fan / mains hum
    else: # people talking behind
        x = np.zeros(n)
        for _ in range(r.integers(2, 6)):
            b = babble[r.integers(len(babble))].astype(np.float64); s = r.integers(0, max(1, n - 100)); b = b[:n - s]; x[s:s + len(b)] += b / (np.abs(b).max() + 1)
        x += 1e-4 * r.normal(size=n)
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
def roughen(r, x, babble, snr=(4, 32), hard=True):
    """Room echo, cheap microphone, background noise, loud or quiet."""
    x = x.astype(np.float64)
    if hard and r.random() < .55:
        n = int(16000 * r.uniform(.06, .4)); h = r.normal(size=n) * np.exp(-6.9 * np.arange(n) / n) * r.uniform(.05, .35); h[0] = 1; x = fftconvolve(x, h)[:len(x)]
    if hard and r.random() < .4: x = sosfilt(butter(2, [r.uniform(80, 300), r.uniform(3200, 7500)], "band", fs=16000, output="sos"), x)
    p = np.sqrt(np.mean(x[np.abs(x) > np.abs(x).max() * .05] ** 2)) + 1e-6
    x = x + noise(r, len(x), babble) * p / 10 ** (r.uniform(*snr) / 20)
    return np.clip(x / (np.abs(x).max() + 1e-6) * 32767 * 10 ** (r.uniform(-28, -1) / 20), -32768, 32767)
