/* Plays the exam to the same code the app runs, and writes what both checks thought at every step.  node run_test.cjs <model folder> <exam folder> <worker> <workers> */
const fs = require('fs'), path = require('path'), [, , M, X, W, N] = process.argv, ort0 = require('onnxruntime-node'), ort = { ...ort0, Tensor: ort0.Tensor, InferenceSession: { create: b => ort0.InferenceSession.create(b, { intraOpNumThreads: 1, interOpNumThreads: 1 }) } }, { Detector } = require(path.resolve(M, 'tara-ear.js'));
(async () => {
  const idx = JSON.parse(fs.readFileSync(`${X}/exam.json`)), fd = fs.openSync(`${X}/exam.raw`), d = await Detector.load(ort, async f => fs.readFileSync(path.join(M, f)), JSON.parse(fs.readFileSync(path.join(M, 'wake.json')))), out = [];
  for (let i = +W; i < idx.length; i += +N) {
    const e = idx[i], b = Buffer.alloc(e.n * 2); fs.readSync(fd, b, 0, b.length, e.at * 2); const s = new Int16Array(b.buffer, b.byteOffset, e.n), rows = []; d.reset(); d.json.threshold = [2, 2]; let p; const run = d.one.run.bind(d.one); d.one.run = (...a) => p = run(...a);
    for (let k = 0; k + 1280 <= s.length; k += 1280) { p = null; await d.push(Float32Array.from(s.subarray(k, k + 1280))); if (p && Math.max(p[1], p[2]) > .15) { const q = await d.check(); rows.push([k / 1280, p[1], p[2], q[1], q[2]].map(v => +v.toFixed(4))); } }
    delete d.one.run; out.push({ i, rows }); if (out.length % 100 < 1) console.log(out.length, Math.round(process.uptime()));
  }
  fs.writeFileSync(`${X}/seen${W}.json`, JSON.stringify(out));
})();
