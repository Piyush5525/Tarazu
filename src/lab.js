import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import {
  ScanGate,
  CHECK_TILTS,
  SEARCH_TILTS,
  readScan,
  options,
  tiltOptions,
  compare,
  assess,
} from "./core.js";
import { trainingPanel } from "./training.js";
const el = (id) => document.getElementById(id);
const video = document.querySelector("video"),
  canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const tilted = document
  .createElement("canvas")
  .getContext("2d", { willReadFrequently: true });
async function read(context, settings = options) {
  const { width, height } = context.canvas;
  const found = await readBarcodes(
    context.getImageData(0, 0, width, height),
    settings,
  );
  return found
    .filter((r) => r.isValid)
    .map((r) => ({ text: r.text, format: String(r.format) }));
}
/** Read the frame already in `canvas` again, turned by some degrees. */
function readTilted(degrees, settings) {
  const w = canvas.width,
    h = canvas.height;
  tilted.canvas.width = w; // also resets the transform
  tilted.canvas.height = h;
  tilted.fillStyle = "gray";
  tilted.fillRect(0, 0, w, h);
  tilted.translate(w / 2, h / 2);
  tilted.rotate((degrees * Math.PI) / 180);
  tilted.drawImage(canvas, -w / 2, -h / 2);
  return read(tilted, settings);
}
const status = (msg) => {
  el("status").textContent = msg;
};
let stream = null,
  opening = false,
  epoch = 0,
  active = false,
  ready = false;
const trials = [];
const training = trainingPanel(controls);
training.init();
// V2 product lookup: off by default, loaded only when switched on. It is given
// what the camera read, never the digits typed as the answer key.
let product = null;
el("lookup").checked = false;
el("lookup").onchange = async () => {
  el("lookup").disabled = true;
  try {
    product ??= (await import("./product.js")).productPanel(el("product"));
    product.show(el("lookup").checked);
  } catch {
    el("lookup").checked = false;
    status("Product lookup could not load. The barcode check still works.");
  }
  el("lookup").disabled = active;
};
function controls() {
  el("go").disabled = !stream || active || training.blocked();
  training.controls(active);
  el("open").disabled = !!stream || opening || !ready;
  el("stop").disabled = !stream && !opening;
  for (const id of ["expected", "scene", "lookup"]) el(id).disabled = active;
}
function stop() {
  product?.cancel();
  epoch++;
  active = false;
  opening = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  controls();
  status("Camera stopped. Incomplete attempts are excluded.");
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      el("cache").textContent = "Local cache ready";
    })
    .catch(() => {
      el("cache").textContent = "Offline restart unavailable";
    });
} else el("cache").textContent = "No offline restart support";
try {
  const res = await fetch("./reader.wasm");
  if (!res.ok) throw Error("Missing reader");
  await prepareZXingModule({
    overrides: { wasmBinary: await res.arrayBuffer() },
    fireImmediately: true,
  });
  ready = true;
  controls();
  status("Ready. Allow access to the rear camera.");
} catch {
  status("Reader unavailable. Run the baseline build and reload online.");
}
el("open").onclick = async () => {
  const id = ++epoch;
  opening = true;
  controls();
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    if (epoch !== id) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = media;
    video.srcObject = media;
    await video.play();
    if (epoch !== id) return;
    stream.getVideoTracks()[0].onended = () => {
      if (epoch === id) stop();
    };
    opening = false;
    controls();
    status("Hold one code in view. Tap Start when ready.");
  } catch (e) {
    if (epoch === id) {
      stop();
      status(
        "Camera unavailable: " +
          e.name +
          ". Check permission and use localhost or HTTPS.",
      );
    }
  }
};
el("stop").onclick = stop;
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (stream || opening)) stop();
});
window.addEventListener("pagehide", stop);
el("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ version: 1, build: "V1-baseline", trials }, null, 2)],
      { type: "application/json" },
    ),
  );
  a.download = "tarazu-attempts.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
el("go").onclick = async () => {
  if (active || !stream || training.blocked()) return;
  const scene = el("scene").value;
  const expected = ["No barcode", "Two packets"].includes(scene)
    ? "NONE"
    : el("expected").value.replace(/[ -]/g, "");
  if (
    expected &&
    expected !== "NONE" &&
    (!/^(?:\d{8}|\d{12,14})$/.test(expected) ||
      !readScan({ text: expected, format: "" })?.checked)
  ) {
    status(
      "Check the printed EAN, UPC-A or GTIN digits. Leave blank for UPC-E or shop labels.",
    );
    return;
  }
  const gate = new ScanGate(),
    id = ++epoch;
  stream.getVideoTracks()[0].onended = () => {
    if (id === epoch) stop();
  };
  const start = performance.now(),
    deadline = start + 2000;
  const stats = {},
    seen = [];
  product?.begin();
  let frames = 0,
    frameState = null,
    lastFrame = -1,
    turn = 0,
    candidate = null,
    ms = null;
  active = true;
  controls();
  status("Reading…");
  try {
    while (performance.now() < deadline && id === epoch) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (id !== epoch || performance.now() >= deadline) return finish();
      if (video.currentTime === lastFrame || video.readyState < 2) continue;
      lastFrame = video.currentTime;
      const w = video.videoWidth,
        h = video.videoHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.drawImage(video, 0, 0, w, h);
      const reads = await read(ctx);
      if (id !== epoch) return;
      if (!reads.length) {
        // Stay on the angle that works, otherwise try the next one.
        const degrees = SEARCH_TILTS[turn % SEARCH_TILTS.length];
        reads.push(...(await readTilted(degrees, options)));
        if (id !== epoch) return;
        if (!reads.length) turn++;
      }
      const now = performance.now();
      if (now <= deadline && gate.willAccept(reads, now))
        for (const degrees of CHECK_TILTS) {
          reads.push(...(await readTilted(degrees, tiltOptions)));
          if (id !== epoch) return;
        }
      frames++;
      const state = assess(reads);
      seen.push(...reads);
      frameState = state;
      stats[state] = (stats[state] || 0) + 1;
      if (now > deadline) break;
      const result = gate.push(reads, now);
      if (result.read) {
        candidate = result.read;
        ms = Math.round(performance.now() - start);
        break;
      }
      if (result.seen === "several") status("Show one packet at a time.");
    }
    finish();
  } catch (e) {
    if (id === epoch) {
      active = false;
      controls();
      status("Attempt interrupted: " + e.name + ". No result recorded. Retry.");
    }
  }
  function finish() {
    if (id !== epoch || !active) return;
    const result = compare(expected, candidate);
    const digits = candidate?.code ?? null;
    trials.push({
      attempt: trials.length + 1,
      scene,
      expected: expected || null,
      digits,
      gtin14: candidate?.gtin14 ?? null,
      result,
      ms,
      frames,
      stats,
      width: canvas.width,
      height: canvas.height,
      elapsedMs: Math.round(performance.now() - start),
    });
    status(
      (digits || "No accepted code") +
        " · " +
        result +
        (ms === null ? "" : " · " + ms + " ms"),
    );
    el("count").textContent = trials.length + " attempts";
    el("last").textContent =
      frames +
      " frames • " +
      Object.entries(stats)
        .map(([k, v]) => k + ": " + v)
        .join(", ");
    el("save").disabled = false;
    training.capture(canvas, trials.at(-1), frameState);
    active = false;
    controls();
    product?.finished({ code: candidate?.code ?? null, seen });
  }
};
