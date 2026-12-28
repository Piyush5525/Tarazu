"""The trained parts in plain numpy, the same sums as tara-ear.js. Three answers: 0 nothing, 1 Hello Tara, 2 Suno Tara."""
import json, base64, numpy as np
class Net:
    def __init__(self, j): a = lambda x: np.frombuffer(base64.b64decode(x["b"]), np.float32).reshape(x["s"]); self.mean, self.std = a(j["mean"]), a(j["std"]); self.conv = [(a(c["w"]), a(c["b"]), c["stride"]) for c in j["conv"]]; self.dense = [(a(c["w"]), a(c["b"])) for c in j["dense"]]
    def __call__(self, x): # (n, time, numbers) -> (n, 3), adding up to 1
        h = (x.astype(np.float32) - self.mean) / self.std
        for w, b, s in self.conv: k = len(w); T = (h.shape[1] - k) // s + 1; h = np.maximum(0, sum(h[:, i:i + (T - 1) * s + 1:s] @ w[i] for i in range(k)) + b)
        h = np.maximum(0, h.reshape(len(h), -1) @ self.dense[0][0] + self.dense[0][1]); z = h @ self.dense[1][0] + self.dense[1][1]; z = np.exp(z - z.max(1, keepdims=True)); return z / z.sum(1, keepdims=True)
class Wake:
    def __init__(self, f): self.j = json.load(open(f)); self.first, self.second = Net(self.j["first"]), Net(self.j["second"])
