// Runs the two models away from the page, so the page keeps answering.
import * as ort from "onnxruntime-web/wasm";
import { alphabet, readText } from "../../backend/labels/read.js";
ort.env.wasm.wasmPaths = { mjs: new URL("ort.mjs", self.location.href).href, wasm: new URL("ort.wasm", self.location.href).href };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, navigator.hardwareConcurrency >> 1)) : 1;
let ready;
let work = {}; // per model: how often and how long, for the results file
async function load() {
  const t = performance.now(), get = async (f) => { const r = await fetch(f); if (!r.ok) throw Error(f + " " + r.status); return r; };
  const model = async (f) => {
    const s = await ort.InferenceSession.create(new Uint8Array(await (await get(f)).arrayBuffer()), { executionProviders: ["wasm"] });
    return async (data, dims) => { const t = performance.now(), o = (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", data, dims) }))[s.outputNames[0]], w = (work[f] ??= { times: 0, ms: 0 }); w.times++; w.ms = Math.round(w.ms + performance.now() - t); return { data: o.data, dims: o.dims }; };
  };
  const table = alphabet(await (await get("letters.json")).json());
  const models = { find: await model("find.onnx"), read: await model("read.onnx") };
  return { models, table, loadMs: Math.round(performance.now() - t), threads: ort.env.wasm.numThreads };
}
self.onmessage = async ({ data: { id, pixels, w, h } }) => {
  try {
    const { models, table, loadMs, threads } = await (ready ??= load().catch((e) => { ready = undefined; throw e; }));
    if (!pixels) return self.postMessage({ id, ok: true, loadMs, threads });
    work = {};
    const t = performance.now(), r = await readText(new Uint8ClampedArray(pixels), w, h, models, table);
    self.postMessage({ id, ok: true, ...r, readMs: Math.round(performance.now() - t), work, threads });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message ?? e).slice(0, 300) });
  }
};
