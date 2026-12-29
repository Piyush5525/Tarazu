/* Opens for two phrases only: "Hello Tara" and "Suno Tara". Everything runs on this device; sound never leaves it.
   check 1, always on:   sound -> melspectrogram.onnx -> embedding_model.onnx -> wake.json "first"
   check 2, only if 1 says yes: the last 2.4 s -> speech_encoder.onnx (learned from 10,000 hours of real people) -> wake.json "second"
   Both must agree on the same phrase. The same file runs in the browser and, through tara-wake.mjs, on the shop computer. */
(function (g) {
  const HOP = 1280, ROWS = 16, D = 96;
  const bytes = b64 => { const s = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary'), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };
  const arr = x => ({ s: x.s, v: bytes(x.b) });
  class Net { // the trained part: a few filters over time, then two sums
    constructor(j) { this.mean = arr(j.mean).v; this.std = arr(j.std).v; this.conv = j.conv.map(c => ({ w: arr(c.w), b: arr(c.b).v, st: c.stride })); this.dense = j.dense.map(c => ({ w: arr(c.w), b: arr(c.b).v })); }
    run(x0, T) {
      let C = this.mean.length, x = new Float32Array(T * C); for (let i = 0; i < x.length; i++) x[i] = (x0[i] - this.mean[i % C]) / this.std[i % C];
      for (const { w, b, st } of this.conv) { const [k, , c] = w.s, N = Math.floor((T - k) / st) + 1, o = new Float32Array(N * c); for (let t = 0; t < N; t++) { const at = t * c; for (let j = 0; j < c; j++) o[at + j] = b[j]; for (let i = 0; i < k * C; i++) { const v = x[t * st * C + i]; if (v) for (let j = 0, r = i * c; j < c; j++) o[at + j] += v * w.v[r + j]; } for (let j = 0; j < c; j++) if (o[at + j] < 0) o[at + j] = 0; } x = o; T = N; C = c; }
      this.dense.forEach(({ w, b }, n) => { const c = w.s[1], o = Float32Array.from(b); for (let i = 0; i < x.length; i++) if (x[i]) for (let j = 0; j < c; j++) o[j] += x[i] * w.v[i * c + j]; if (!n) for (let j = 0; j < c; j++) if (o[j] < 0) o[j] = 0; x = o; });
      const m = Math.max(...x), e = [...x].map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b); return e.map(v => v / s); // [nothing, Hello Tara, Suno Tara]
    }
  }
  /* 80 sound bands every 10 ms, the way the speech model was taught */
  const melOf = f => 1127 * Math.log(1 + f / 700), WIN = Float64Array.from({ length: 400 }, (_, i) => (.5 - .5 * Math.cos(2 * Math.PI * i / 399)) ** .85), COS = Float64Array.from({ length: 256 }, (_, i) => Math.cos(2 * Math.PI * i / 512)), SIN = Float64Array.from({ length: 256 }, (_, i) => -Math.sin(2 * Math.PI * i / 512));
  const BANK = (() => { const lo = melOf(20), st = (melOf(7600) - lo) / 81; return Array.from({ length: 80 }, (_, i) => { const l = lo + i * st, c = l + st, r = c + st, o = []; for (let k = 0; k < 256; k++) { const f = melOf(k * 31.25); if (f > l && f < r) o.push([k, f <= c ? (f - l) / st : (r - f) / st]); } return o; }); })();
  const REV = Uint16Array.from({ length: 512 }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= (i >> b & 1) << (8 - b); return r; });
  function fbank(x) { // x in -1..1
    const n = Math.floor((x.length + 80) / 160), L = x.length, out = new Float32Array(n * 80), re = new Float64Array(512), im = new Float64Array(512), f = new Float64Array(400);
    for (let t = 0; t < n; t++) {
      let m = 0; for (let i = 0; i < 400; i++) { let k = t * 160 - 120 + i; if (k < 0) k = -k - 1; if (k >= L) k = 2 * L - 1 - k; f[i] = x[k]; m += f[i]; } m /= 400; for (let i = 0; i < 400; i++) f[i] -= m;
      for (let i = 399; i > 0; i--) f[i] -= .97 * f[i - 1]; f[0] *= .03; re.fill(0); im.fill(0); for (let i = 0; i < 400; i++) re[REV[i]] = f[i] * WIN[i];
      for (let s = 2; s <= 512; s <<= 1) { const h = s >> 1, q = 512 / s; for (let a = 0; a < 512; a += s) for (let j = 0; j < h; j++) { const c = COS[j * q], d = SIN[j * q], u = a + j, v = u + h, p = re[v] * c - im[v] * d, r = re[v] * d + im[v] * c; re[v] = re[u] - p; im[v] = im[u] - r; re[u] += p; im[u] += r; } }
      for (let b = 0; b < 80; b++) { let s = 0; for (const [k, w] of BANK[b]) s += w * (re[k] * re[k] + im[k] * im[k]); out[t * 80 + b] = Math.log(Math.max(s, 1.1920929e-7)); }
    }
    return out;
  }
  class Detector {
    static async load(ort, read, json) {
      const d = new Detector(), web = typeof window !== 'undefined', o = web ? { executionProviders: ['wasm'] } : {}, make = async f => ort.InferenceSession.create(await read(f), o); d.ort = ort; d.json = json;
      d.mel = await make('melspectrogram.onnx'); d.emb = await make('embedding_model.onnx'); d.enc = await make('speech_encoder.onnx'); d.one = new Net(json.first); d.two = new Net(json.second); d.reset(); await d.check(); return d; // one dry run, so the first real call is quick
    }
    reset() { this.tail = new Float32Array(480); this.mels = new Float32Array(76 * 32).fill(1); this.rows = new Float32Array(ROWS * D); this.sound = new Float32Array(this.json.window); this.seen = this.run = this.kind = this.rest = 0; }
    async check() { // second opinion on the last 2.4 seconds
      const { ort, json, enc } = this, f = fbank(this.sound.map(v => v / 32768)), out = new Float32Array(json.frames * 320); let at = 0, st = Object.fromEntries(json.memory.map(([n, dims, big]) => { const c = dims.reduce((a, b) => a * b, 1); return [n, big ? new ort.Tensor('int64', new BigInt64Array(c), dims) : new ort.Tensor('float32', new Float32Array(c), dims)]; }));
      for (let i = 0; i <= 192; i += 32) { const r = await enc.run({ x: new ort.Tensor('float32', f.slice(i * 80, (i + 45) * 80), [1, 45, 80]), ...st }); const e = r[enc.outputNames[0]]; out.set(e.data, at); at += e.data.length; st = Object.fromEntries(json.memory.map(([n], j) => [n, r[enc.outputNames[j + 1]]])); }
      return this.two.run(out, json.frames);
    }
    async push(pcm) { // 1280 numbers in the 16-bit range
      this.sound.copyWithin(0, HOP); this.sound.set(pcm, this.sound.length - HOP); const x = new Float32Array(480 + HOP); x.set(this.tail); x.set(pcm, 480); this.tail = x.slice(HOP);
      const m = (await this.mel.run({ [this.mel.inputNames[0]]: new this.ort.Tensor('float32', x, [1, x.length]) }))[this.mel.outputNames[0]].data;
      this.mels.copyWithin(0, 8 * 32); for (let i = 0; i < 256; i++) this.mels[68 * 32 + i] = m[i] / 10 + 2;
      const e = (await this.emb.run({ [this.emb.inputNames[0]]: new this.ort.Tensor('float32', this.mels.slice(), [1, 76, 32, 1]) }))[this.emb.outputNames[0]].data;
      this.rows.copyWithin(0, D); this.rows.set(e, (ROWS - 1) * D); this.seen++;
      let v = 0; for (const s of pcm) v += s * s; const out = { level: Math.sqrt(v / HOP), score: 0, second: null, woke: false, phrase: null };
      if (this.seen < 10) return out; if (this.rest > 0) { this.rest--; return out; }
      const p = this.one.run(this.rows, ROWS), kind = p[1] > p[2] ? 1 : 2; out.score = p[kind]; const [t1, t2] = this.json.threshold;
      if (out.score < t1) { this.run = 0; return out; } this.run = kind === this.kind ? this.run + 1 : 1; this.kind = kind;
      if (this.run < this.json.wait) return out; // hear the whole word first: "Hello Tarun" starts like "Hello Tara"
      const q = await this.check(); out.second = q[kind]; if (q[kind] >= t2) { out.woke = true; out.phrase = kind === 2 ? 'suno' : 'hello'; this.rest = 20; this.run = 0; } // quiet for 1.6 s, then ready again
      return out;
    }
  }
  /* browser microphone */
  class Ear {
    constructor(base = 'ear/') { this.base = base; this.on = false; this.muted = false; this.onwake = this.onlevel = this.onrow = () => { }; }
    async prepare() {
      return this._p ||= (async () => {
        const b = new URL(this.base, document.baseURI).href;
        if (!g.ort) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = b + 'ort.wasm.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
        const get = f => fetch(b + f).then(r => { if (!r.ok) throw Error(f); return r; }), w = g.ort.env.wasm; w.numThreads = 1; w.proxy = false; w.wasmPaths = { mjs: b + 'ort-wasm-simd-threaded.mjs', wasm: b + 'ort-wasm-simd-threaded.wasm' };
        this.det = await Detector.load(g.ort, async f => new Uint8Array(await (await get(f)).arrayBuffer()), await (await get('wake.json')).json()); return this.det;
      })().catch(e => { this._p = null; throw e; });
    }
    async start() { // call from a click the first time, so the browser can ask for the microphone
      if (this.on) return; const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, autoGainControl: true, noiseSuppression: false, channelCount: 1 } });
      try {
        await this.prepare(); const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }); await c.audioWorklet.addModule(new URL(this.base + 'worklet.js', document.baseURI)); if (c.state === 'suspended') await c.resume();
        const low = new BiquadFilterNode(c, { type: 'lowpass', frequency: 7000 }), n = new AudioWorkletNode(c, 'tara-ear', { numberOfOutputs: 0 }), mic = c.createMediaStreamSource(stream); c.sampleRate > 16000 ? mic.connect(low).connect(n) : mic.connect(n);
        this.stream = stream; this.det.reset(); this.on = true; const q = []; let busy = false, off = false;
        n.port.onmessage = async ({ data }) => { q.push(data); if (q.length > 40) q.splice(0, q.length - 2); if (busy) return; busy = true; try { while (q.length && this.on) { const d = q.shift(); if (this.muted) { off = true; let v = 0; for (const s of d) v += s * s; this.onlevel(Math.sqrt(v / d.length)); continue; } if (off) { this.det.reset(); off = false; } const r = await this.det.push(d); this.onlevel(r.level); this.onrow(r); if (r.woke) this.onwake(r); } } finally { busy = false; } }; // nothing heard while she talks is kept
        stream.getAudioTracks()[0].onended = () => { this.stop(); this.onlost?.(); };
      } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
    }
    stop() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close().catch(() => { }); this.stream = this.ctx = null; }
  }
  const api = { Net, Detector, Ear, fbank }; if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.TaraEar = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
